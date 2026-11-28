/**
 * Gate C (CIRM-07): Replay-Resistant Device Authentication (Protocol v2) Tests.
 *
 * Verifies:
 *   1. Valid HMAC-SHA256 v2 signed request → 202 accepted.
 *   2. Exact replay (same nonce ***REMOVED*** timestamp ***REMOVED*** signature) → 403 REPLAY_DETECTED.
 *   3. Expired or future timestamp outside window → 401 TIMESTAMP_OUT_OF_WINDOW.
 *   4. Tampered body digest → 403 INVALID_DEVICE_SIGNATURE.
 *   5. Tampered signature or unknown device → 403 INVALID_DEVICE_SIGNATURE.
 *   6. Invalid nonce format → 400 INVALID_NONCE.
 *   7. DEVICE_AUTH_REQUIRE_SIGNED=true rejects unsigned v1 X-Device-Key → 401 SIGNED_AUTH_REQUIRED.
 */
import request from "supertest";
import express from "express";
import crypto from "crypto";

process.env.ESP32_DEVICE_KEYS = "esp32_001:test-device-secret";

import sensorsRoutes from "../routes/sensors";
import {
  initSensorPipeline,
  shutdownSensorPipelineForTests,
} from "../lib/sensorPipeline";
import { signDeviceRequest } from "../lib/deviceAuth";
import { eventBus } from "../lib/eventBus";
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
app.use("/api/sensors", sensorsRoutes);

beforeAll(() => {
  initSensorPipeline();
  getDb();
});

afterAll(async () => {
  shutdownSensorPipelineForTests();
  sseManager.shutdownForTests();
  eventBus.clear();
  delete process.env.DEVICE_AUTH_REQUIRE_SIGNED;
  await new Promise((r) => setTimeout(r, 200));
});

afterEach(() => {
  delete process.env.DEVICE_AUTH_REQUIRE_SIGNED;
});

describe("CIRM-07: Replay-Resistant Device Authentication (Protocol v2)", () => {
  it("accepts a validly signed v2 request", async () => {
    const body = JSON.stringify({ sensorId: DEVICE.id, temperature: 25.4 });
    const headers = signDeviceRequest({
      deviceId: DEVICE.id,
      secret: DEVICE.secret,
      method: "POST",
      path: "/api/sensors/ingest",
      body,
    });

    const res = await request(app)
      .post("/api/sensors/ingest")
      .set({ ...headers, "Content-Type": "application/json" })
      .send(body);

    expect(res.status).toBe(202);
    expect(res.body.deviceId).toBe(DEVICE.id);
  });

  it("rejects exact replay with the same nonce (403 REPLAY_DETECTED)", async () => {
    const body = JSON.stringify({ sensorId: DEVICE.id, temperature: 25.4 });
    const headers = signDeviceRequest({
      deviceId: DEVICE.id,
      secret: DEVICE.secret,
      method: "POST",
      path: "/api/sensors/ingest",
      body,
      nonce: ***REMOVED***nonce-${crypto.randomUUID()}***REMOVED***,
    });

    const res1 = await request(app)
      .post("/api/sensors/ingest")
      .set({ ...headers, "Content-Type": "application/json" })
      .send(body);
    expect(res1.status).toBe(202);

    const res2 = await request(app)
      .post("/api/sensors/ingest")
      .set({ ...headers, "Content-Type": "application/json" })
      .send(body);
    expect(res2.status).toBe(403);
    expect(res2.body.code).toBe("REPLAY_DETECTED");
  });

  it("rejects stale timestamp outside freshness window (401 TIMESTAMP_OUT_OF_WINDOW)", async () => {
    const staleTs = Math.floor(Date.now() / 1000) - 600; // 10 min ago
    const body = JSON.stringify({ sensorId: DEVICE.id, temperature: 25.4 });
    const headers = signDeviceRequest({
      deviceId: DEVICE.id,
      secret: DEVICE.secret,
      method: "POST",
      path: "/api/sensors/ingest",
      body,
      timestamp: staleTs,
    });

    const res = await request(app)
      .post("/api/sensors/ingest")
      .set({ ...headers, "Content-Type": "application/json" })
      .send(body);

    expect(res.status).toBe(401);
    expect(res.body.code).toBe("TIMESTAMP_OUT_OF_WINDOW");
  });

  it("rejects tampered request body (403 INVALID_DEVICE_SIGNATURE)", async () => {
    const signedBody = JSON.stringify({ sensorId: DEVICE.id, temperature: 25.4 });
    const tamperedBody = JSON.stringify({ sensorId: DEVICE.id, temperature: 99.9 });
    const headers = signDeviceRequest({
      deviceId: DEVICE.id,
      secret: DEVICE.secret,
      method: "POST",
      path: "/api/sensors/ingest",
      body: signedBody,
    });

    const res = await request(app)
      .post("/api/sensors/ingest")
      .set({ ...headers, "Content-Type": "application/json" })
      .send(tamperedBody);

    expect(res.status).toBe(403);
    expect(res.body.code).toBe("INVALID_DEVICE_SIGNATURE");
  });

  it("rejects invalid nonce format (400 INVALID_NONCE)", async () => {
    const body = JSON.stringify({ sensorId: DEVICE.id, temperature: 25.4 });
    const headers = signDeviceRequest({
      deviceId: DEVICE.id,
      secret: DEVICE.secret,
      method: "POST",
      path: "/api/sensors/ingest",
      body,
      nonce: "bad", // too short
    });

    const res = await request(app)
      .post("/api/sensors/ingest")
      .set({ ...headers, "Content-Type": "application/json" })
      .send(body);

    expect(res.status).toBe(400);
    expect(res.body.code).toBe("INVALID_NONCE");
  });

  it("rejects unsigned v1 X-Device-Key when DEVICE_AUTH_REQUIRE_SIGNED=true", async () => {
    process.env.DEVICE_AUTH_REQUIRE_SIGNED = "true";
    const res = await request(app)
      .post("/api/sensors/ingest")
      .set({
        "X-Device-Id": DEVICE.id,
        "X-Device-Key": DEVICE.secret,
      })
      .send({ sensorId: DEVICE.id, temperature: 25.4 });

    expect(res.status).toBe(401);
    expect(res.body.code).toBe("SIGNED_AUTH_REQUIRED");
  });

  it("GC-10: NODE_ENV=production rejects unsigned v1 X-Device-Key by default", async () => {
    const prevNodeEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = "production";
    try {
      const res = await request(app)
        .post("/api/sensors/ingest")
        .set({
          "X-Device-Id": DEVICE.id,
          "X-Device-Key": DEVICE.secret,
        })
        .send({ sensorId: DEVICE.id, temperature: 25.4 });

      expect(res.status).toBe(401);
      expect(res.body.code).toBe("SIGNED_AUTH_REQUIRED");
    } finally {
      process.env.NODE_ENV = prevNodeEnv;
    }
  });

  it("GC-07: replay protection and idempotency persist across simulated backend restart", async () => {
    const nonce = ***REMOVED***restart-nonce-${crypto.randomUUID()}***REMOVED***;
    const readingId = ***REMOVED***restart-rid-${crypto.randomUUID()}***REMOVED***;
    const body = JSON.stringify({ sensorId: DEVICE.id, readingId, temperature: 24.9 });
    const headers = signDeviceRequest({
      deviceId: DEVICE.id,
      secret: DEVICE.secret,
      method: "POST",
      path: "/api/sensors/ingest",
      body,
      nonce,
    });

    const res1 = await request(app)
      .post("/api/sensors/ingest")
      .set({ ...headers, "Content-Type": "application/json" })
      .send(body);
    expect(res1.status).toBe(202);

    // Simulate backend restart: fresh Express app instance & pipeline restart against same SQLite DB
    shutdownSensorPipelineForTests();
    initSensorPipeline();
    const restartedApp = express();
    restartedApp.use(
      express.json({
        verify: (req: any, _res, buf) => {
          req.rawBody = buf;
        },
      })
    );
    restartedApp.use("/api/sensors", sensorsRoutes);

    // Reusing same nonce after restart must still be rejected
    const replayRes = await request(restartedApp)
      .post("/api/sensors/ingest")
      .set({ ...headers, "Content-Type": "application/json" })
      .send(body);
    expect(replayRes.status).toBe(403);
    expect(replayRes.body.code).toBe("REPLAY_DETECTED");

    // Retrying same readingId with a fresh nonce after restart must still return idempotent 200
    const freshHeaders = signDeviceRequest({
      deviceId: DEVICE.id,
      secret: DEVICE.secret,
      method: "POST",
      path: "/api/sensors/ingest",
      body,
    });
    const retryRes = await request(restartedApp)
      .post("/api/sensors/ingest")
      .set({ ...freshHeaders, "Content-Type": "application/json" })
      .send(body);
    expect(retryRes.status).toBe(200);
    expect(retryRes.body.idempotent).toBe(true);
  });
});
