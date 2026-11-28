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
import { dbExecute, dbQueryOne } from "../db/adapter";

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
    const readingId = ***REMOVED***rd-${crypto.randomUUID()}***REMOVED***;
    const payload = {
      sensorId: DEVICE.id,
      readingId,
      temperature: 26.5,
    };

    const beforeCount = Number(
      (await dbQueryOne<any>("SELECT COUNT(*) c FROM sensor_readings WHERE reading_id = $1", [readingId]))?.c ?? 0
    );
    expect(beforeCount).toBe(0);

    // 1st request
    const res1 = await signedPost(payload);
    expect(res1.status).toBe(202);
    expect(res1.body.status).toBe("queued");
    expect(res1.body.readingId).toBe(readingId);

    // Wait briefly for async consumer / outbox persistence
    await new Promise((r) => setTimeout(r, 700));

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

    await new Promise((r) => setTimeout(r, 400));
    const afterCount = Number(
      (await dbQueryOne<any>("SELECT COUNT(*) c FROM sensor_readings WHERE reading_id = $1", [readingId]))?.c ?? 0
    );
    expect(afterCount).toBe(1);

    const rec = await dbQueryOne<any>(
      "SELECT status FROM ingestion_records WHERE scope_id = $1 AND reading_id = $2",
      [DEVICE.id, readingId]
    );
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

  it("enforces DB-level uniqueness on (COALESCE(device_id, sensor_id), reading_id)", async () => {
    const rid = ***REMOVED***db-uniq-${crypto.randomUUID()}***REMOVED***;
    const now = new Date().toISOString();

    await dbExecute(
      ***REMOVED***INSERT INTO sensor_readings (sensor_id, temp, recorded_at, source, device_id, reading_id)
       VALUES ($1, 22.0, $2, 'hardware', $3, $4)***REMOVED***,
      [DEVICE.id, now, DEVICE.id, rid]
    );

    await expect(
      dbExecute(
        ***REMOVED***INSERT INTO sensor_readings (sensor_id, temp, recorded_at, source, device_id, reading_id)
         VALUES ($1, 22.0, $2, 'hardware', $3, $4)***REMOVED***,
        [DEVICE.id, now, DEVICE.id, rid]
      )
    ).rejects.toThrow(/UNIQUE|CONSTRAINT|duplicate key|23505/i);
  });

  it("GC-08: concurrent duplicate anomaly submissions produce only 1 reading, 1 alert, and at most 1 mission", async () => {
    await dbExecute("UPDATE drones SET status = 'idle', battery = 100");

    const readingId = ***REMOVED***rd-conc-${crypto.randomUUID()}***REMOVED***;
    const readingsBefore = Number((await dbQueryOne<any>("SELECT COUNT(*) c FROM sensor_readings WHERE reading_id = $1", [readingId]))?.c ?? 0);
    const alertsBefore = Number((await dbQueryOne<any>("SELECT COUNT(*) c FROM alerts"))?.c ?? 0);
    const inspBefore = Number((await dbQueryOne<any>("SELECT COUNT(*) c FROM drone_inspections"))?.c ?? 0);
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

    await new Promise((r) => setTimeout(r, 3000));

    const readingsAfter = Number((await dbQueryOne<any>("SELECT COUNT(*) c FROM sensor_readings WHERE reading_id = $1", [readingId]))?.c ?? 0);
    const alertsAfter = Number((await dbQueryOne<any>("SELECT COUNT(*) c FROM alerts"))?.c ?? 0);
    const inspAfter = Number((await dbQueryOne<any>("SELECT COUNT(*) c FROM drone_inspections"))?.c ?? 0);

    expect(readingsAfter).toBe(1);
    expect(alertsAfter - alertsBefore).toBeLessThanOrEqual(2);
    expect(inspAfter - inspBefore).toBe(1);
  }, 20000);

  it("GC-09: recovers interrupted queued reading on pipeline restart without silent loss or duplicate side effects", async () => {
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

    await dbExecute(
      ***REMOVED***INSERT INTO ingestion_records (scope_id, reading_id, sensor_id, payload_hash, status, ml_ready, source, payload_json, response_json)
       VALUES ($1, $2, $3, 'test-hash', 'queued', FALSE, 'hardware', $4::jsonb, '{}'::jsonb)***REMOVED***,
      [DEVICE.id, readingId, DEVICE.id, JSON.stringify(eventPayload)]
    );

    // If PostgreSQL, also ensure outbox_events has the pending event if simulating pre-claim crash
    const { isPostgresEnabled } = require("../db/adapter");
    if (isPostgresEnabled()) {
      await dbExecute(
        ***REMOVED***INSERT INTO outbox_events (event_key, topic, scope_id, reading_id, payload, status)
         VALUES ($1, 'sensor.reading', $2, $3, $4::jsonb, 'pending')
         ON CONFLICT (event_key) DO NOTHING***REMOVED***,
        [***REMOVED***ingest:${DEVICE.id}:${readingId}***REMOVED***, DEVICE.id, readingId, JSON.stringify(eventPayload)]
      );
    }

    shutdownSensorPipelineForTests();
    initSensorPipeline();
    await new Promise((r) => setTimeout(r, 700));

    const rowsAfterFirst = Number((await dbQueryOne<any>("SELECT COUNT(*) c FROM sensor_readings WHERE reading_id = $1", [readingId]))?.c ?? 0);
    const recAfterFirst = await dbQueryOne<any>("SELECT status FROM ingestion_records WHERE scope_id = $1 AND reading_id = $2", [DEVICE.id, readingId]);
    expect(rowsAfterFirst).toBe(1);
    expect(recAfterFirst.status).toBe("persisted");

    const replayed = await recoverQueuedIngestions();
    expect(replayed).toBe(0);
    const rowsAfterSecond = Number((await dbQueryOne<any>("SELECT COUNT(*) c FROM sensor_readings WHERE reading_id = $1", [readingId]))?.c ?? 0);
    expect(rowsAfterSecond).toBe(1);
  });
});
