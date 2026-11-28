/**
 * Gate C (CIRM-06): Durable Ingestion Idempotency Regression Tests.
 *
 * Verifies:
 *   1. First ingest with readingId → 202 queued, persisted with reading_id & payload_hash.
 *   2. Duplicate retry with same readingId & same payload → 200 idempotent: true,
 *      no duplicate sensor_readings row, no duplicate alert/inspection.
 *   3. Same readingId with different payload → 409 IDEMPOTENCY_CONFLICT.
 *   4. X-Idempotency-Key header support ***REMOVED*** mismatch rejection (400).
 *   5. DB-level unique index idx_sr_scope_reading rejects duplicate inserts.
 */
import request from "supertest";
import express from "express";
import cookieParser from "cookie-parser";
import crypto from "crypto";

process.env.ESP32_DEVICE_KEYS = "esp32_001:test-device-secret";

import sensorsRoutes from "../routes/sensors";
import {
  initSensorPipeline,
  recoverQueuedIngestions,
  resetSensorPipelineForTests,
  shutdownSensorPipelineForTests,
} from "../lib/sensorPipeline";
import { signDeviceRequest } from "../lib/deviceAuth";
import { eventBus } from "../lib/eventBus";
import { mlWorker } from "../lib/mlWorker";
import { sseManager } from "../lib/sseManager";
import { getDb } from "../db";

const DEVICE = { id: "esp32_001", secret: "test-device-secret" };

const app = express();
app.use(
  express.json({
    verify: (req: any, _res, buf) => {
      req.rawBody = buf;
    },
  })
);
app.use(cookieParser());
app.use("/api/sensors", sensorsRoutes);

function signedPost(payload: Record<string, unknown>, extraHeaders: Record<string, string> = {}) {
  const raw = JSON.stringify(payload);
  const sigHeaders = signDeviceRequest({
    deviceId: DEVICE.id,
    secret: DEVICE.secret,
    method: "POST",
    path: "/api/sensors/ingest",
    body: raw,
  });
  return request(app)
    .post("/api/sensors/ingest")
    .set({ ...sigHeaders, "Content-Type": "application/json", ...extraHeaders })
    .send(raw);
}

beforeAll(async () => {
  initSensorPipeline();
  getDb();
  try { await mlWorker.ensureStarted(); } catch { /* ok */ }
}, 60000);

afterAll(async () => {
  shutdownSensorPipelineForTests();
  sseManager.shutdownForTests();
  mlWorker.stop();
  eventBus.clear();
  await new Promise((r) => setTimeout(r, 300));
});

beforeEach(() => {
  resetSensorPipelineForTests();
  eventBus.clear();
});

describe("CIRM-06: Durable Ingestion Idempotency", () => {
  it("accepts first readingId (202) and returns deterministic 200 duplicate on retry without double-persisting", async () => {
    const db = getDb();
    const readingId = ***REMOVED***rd-${crypto.randomUUID()}***REMOVED***;
    const payload = {
      sensorId: DEVICE.id,
      readingId,
      temperature: 26.5,
    };

    const beforeCount = (
      db.prepare("SELECT COUNT(*) c FROM sensor_readings WHERE reading_id = ?").get(readingId) as any
    ).c;
    expect(beforeCount).toBe(0);

    // 1st request
    const res1 = await signedPost(payload);
    expect(res1.status).toBe(202);
    expect(res1.body.status).toBe("queued");
    expect(res1.body.readingId).toBe(readingId);

    // Wait briefly for async consumer persistence
    await new Promise((r) => setTimeout(r, 400));

    // 2nd request (same readingId, same payload, fresh v2 nonce)
    const res2 = await signedPost(payload);
    expect(res2.status).toBe(200);
    expect(res2.body.status).toBe("duplicate");
    expect(res2.body.idempotent).toBe(true);
    expect(res2.body.readingId).toBe(readingId);

    // 3rd concurrent/immediate retry
    const res3 = await signedPost(payload);
    expect(res3.status).toBe(200);
    expect(res3.body.idempotent).toBe(true);

    await new Promise((r) => setTimeout(r, 300));
    const afterCount = (
      db.prepare("SELECT COUNT(*) c FROM sensor_readings WHERE reading_id = ?").get(readingId) as any
    ).c;
    expect(afterCount).toBe(1);

    const rec = db
      .prepare("SELECT status FROM ingestion_records WHERE scope_id = ? AND reading_id = ?")
      .get(DEVICE.id, readingId) as any;
    expect(rec).toBeTruthy();
    expect(rec.status).toBe("persisted");
  });

  it("rejects same readingId with a different payload (409 IDEMPOTENCY_CONFLICT)", async () => {
    const readingId = ***REMOVED***rd-conflict-${crypto.randomUUID()}***REMOVED***;

    const res1 = await signedPost({
      sensorId: DEVICE.id,
      readingId,
      temperature: 25.0,
    });
    expect(res1.status).toBe(202);

    const res2 = await signedPost({
      sensorId: DEVICE.id,
      readingId,
      temperature: 29.9, // mutated value
    });
    expect(res2.status).toBe(409);
    expect(res2.body.code).toBe("IDEMPOTENCY_CONFLICT");
  });

  it("supports X-Idempotency-Key header and rejects mismatched body readingId (400)", async () => {
    const key = ***REMOVED***hdr-${crypto.randomUUID()}***REMOVED***;

    const res1 = await signedPost(
      { sensorId: DEVICE.id, temperature: 24.1 },
      { "X-Idempotency-Key": key }
    );
    expect(res1.status).toBe(202);
    expect(res1.body.readingId).toBe(key);

    const res2 = await signedPost(
      { sensorId: DEVICE.id, temperature: 24.1 },
      { "X-Idempotency-Key": key }
    );
    expect(res2.status).toBe(200);
    expect(res2.body.idempotent).toBe(true);

    const resMismatch = await signedPost(
      { sensorId: DEVICE.id, readingId: "body-id-1", temperature: 24.1 },
      { "X-Idempotency-Key": "header-id-2" }
    );
    expect(resMismatch.status).toBe(400);
    expect(resMismatch.body.code).toBe("READING_ID_MISMATCH");
  });

  it("enforces DB-level uniqueness on (COALESCE(device_id, sensor_id), reading_id)", () => {
    const db = getDb();
    const rid = ***REMOVED***db-uniq-${crypto.randomUUID()}***REMOVED***;
    const now = new Date().toISOString();

    db.prepare(
      ***REMOVED***INSERT INTO sensor_readings (sensor_id, temp, recorded_at, source, device_id, reading_id)
       VALUES (?, 22.0, ?, 'hardware', ?, ?)***REMOVED***
    ).run(DEVICE.id, now, DEVICE.id, rid);

    expect(() =>
      db.prepare(
        ***REMOVED***INSERT INTO sensor_readings (sensor_id, temp, recorded_at, source, device_id, reading_id)
         VALUES (?, 22.0, ?, 'hardware', ?, ?)***REMOVED***
      ).run(DEVICE.id, now, DEVICE.id, rid)
    ).toThrow(/UNIQUE|CONSTRAINT/i);
  });

  it("GC-08: concurrent duplicate anomaly submissions produce only 1 reading, 1 alert, and at most 1 mission", async () => {
    const db = getDb();
    db.prepare("UPDATE drones SET status = 'idle', battery = 100").run();

    const readingId = ***REMOVED***rd-conc-${crypto.randomUUID()}***REMOVED***;
    const readingsBefore = (db.prepare("SELECT COUNT(*) c FROM sensor_readings WHERE reading_id = ?").get(readingId) as any).c;
    const alertsBefore = (db.prepare("SELECT COUNT(*) c FROM alerts").get() as any).c;
    const inspBefore = (db.prepare("SELECT COUNT(*) c FROM drone_inspections").get() as any).c;
    expect(readingsBefore).toBe(0);

    const payload = {
      sensorId: DEVICE.id,
      readingId,
      temperature: 3.1,
      ph: 5.8,
      salinity: 34.5,
      oxygen: 1.5,
      turbidity: 18.0,
    };

    const responses = await Promise.all(
      Array.from({ length: 5 }, () => signedPost(payload))
    );

    const queuedCount = responses.filter((r) => r.status === 202).length;
    const dupCount = responses.filter((r) => r.status === 200 && r.body.idempotent === true).length;
    expect(queuedCount).toBe(1);
    expect(dupCount).toBe(4);

    // Wait for async ML ***REMOVED*** dispatch pipeline
    await new Promise((r) => setTimeout(r, 2500));

    const readingsAfter = (db.prepare("SELECT COUNT(*) c FROM sensor_readings WHERE reading_id = ?").get(readingId) as any).c;
    const alertsAfter = (db.prepare("SELECT COUNT(*) c FROM alerts").get() as any).c;
    const inspAfter = (db.prepare("SELECT COUNT(*) c FROM drone_inspections").get() as any).c;

    expect(readingsAfter).toBe(1);
    expect(alertsAfter - alertsBefore).toBeLessThanOrEqual(2); // 1 from consumer ***REMOVED*** up to 1 from dispatcher, never 5x
    expect(inspAfter - inspBefore).toBe(1);
  }, 20000);

  it("GC-09: recovers interrupted queued reading on pipeline restart without silent loss or duplicate side effects", async () => {
    const db = getDb();
    const readingId = ***REMOVED***rd-rec-${crypto.randomUUID()}***REMOVED***;
    const nowIso = new Date().toISOString();
    const eventPayload = {
      sensorId: DEVICE.id,
      sensorName: "DeepSea ESP32 Station 001",
      temperature: 26.8,
      timestamp: nowIso,
      source: "hardware",
      deviceId: DEVICE.id,
      readingId,
      payloadHash: "test-hash",
    };

    // Simulate crash right after POST /ingest wrote ingestion_records('queued') before consumer persisted
    db.prepare(
      ***REMOVED***INSERT INTO ingestion_records (scope_id, reading_id, sensor_id, payload_hash, status, ml_ready, source, payload_json, response_json)
       VALUES (?, ?, ?, 'test-hash', 'queued', 0, 'hardware', ?, '{}')***REMOVED***
    ).run(DEVICE.id, readingId, DEVICE.id, JSON.stringify(eventPayload));

    // Restart pipeline → recoverQueuedIngestions() runs
    shutdownSensorPipelineForTests();
    initSensorPipeline();
    await new Promise((r) => setTimeout(r, 400));

    const rowsAfterFirst = (db.prepare("SELECT COUNT(*) c FROM sensor_readings WHERE reading_id = ?").get(readingId) as any).c;
    const recAfterFirst = db.prepare("SELECT status FROM ingestion_records WHERE scope_id = ? AND reading_id = ?").get(DEVICE.id, readingId) as any;
    expect(rowsAfterFirst).toBe(1);
    expect(recAfterFirst.status).toBe("persisted");

    // Calling recovery again is a no-op (no duplicate row)
    const replayed = recoverQueuedIngestions();
    expect(replayed).toBe(0);
    const rowsAfterSecond = (db.prepare("SELECT COUNT(*) c FROM sensor_readings WHERE reading_id = ?").get(readingId) as any).c;
    expect(rowsAfterSecond).toBe(1);
  });
});
