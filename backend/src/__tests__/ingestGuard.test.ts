/**
 * Ingestion must never acknowledge data it cannot process.
 *
 * POST /api/sensors/ingest publishes to the in-process EventBus. The only
 * subscriber that persists readings is SensorConsumer, which is started by
 * initSensorPipeline() — called from src/server.ts and nowhere else. On an
 * entrypoint that never calls it, the publish reached zero subscribers and the
 * reading was silently dropped, while the handler still answered
 * 202 {"status":"queued"}.
 *
 * This suite deliberately does NOT start the pipeline, which is exactly the
 * state of the Vercel ***REMOVED***backend***REMOVED*** entrypoint (src/app.ts).
 */
import request from "supertest";
import express from "express";

import sensorsRoutes from "../routes/sensors";
import { isSensorPipelineActive } from "../lib/sensorPipeline";

const app = express();
app.use(express.json());
app.use("/api/sensors", sensorsRoutes);

describe("POST /api/sensors/ingest with no running pipeline", () => {
  it("has no active consumer (precondition)", () => {
    // If this ever fails, another suite leaked pipeline state into this file
    // and the assertions below would be meaningless.
    expect(isSensorPipelineActive()).toBe(false);
  });

  it("returns 503 instead of a misleading 202", async () => {
    const res = await request(app)
      .post("/api/sensors/ingest")
      .send({ sensorId: "sns-test-1", temperature: 3.2 });

    expect(res.status).toBe(503);
    expect(res.status).not.toBe(202);
    expect(res.body.code).toBe("INGEST_UNAVAILABLE");

    // The 202 "queued" contract must be absent entirely, not merely reworded:
    // no status:"queued", no mlReady flag, no missingFeatures list. (A blunt
    // /queued/i regex is wrong here — the explanatory message says the reading
    // was "neither stored nor queued", which is a negation, not a claim.)
    expect(res.body.status).toBeUndefined();
    expect(res.body).not.toHaveProperty("mlReady");
    expect(res.body).not.toHaveProperty("missingFeatures");
  });

  it("still rejects an invalid payload before considering pipeline state", async () => {
    const res = await request(app)
      .post("/api/sensors/ingest")
      .send({ sensorId: "" });

    expect(res.status).toBe(400);
  });
});
