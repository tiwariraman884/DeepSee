/**
 * Sensor pipeline API tests — validation ***REMOVED*** end-to-end flow.
 *
 * The E2E test exercises the REAL pipeline: ingest → EventBus → ML predict →
 * alert → drone selection → inspection record. The inspection itself runs on
 * real timers in the server (not in tests), so the test asserts the synchronous
 * part of the chain and the persisted state, matching the demo flow:
 * sensor anomaly → alert → dispatch record (en_route) without DB manipulation.
 */
import request from "supertest";
import express from "express";
import cookieParser from "cookie-parser";

import sensorsRoutes from "../routes/sensors";
import {
  initSensorPipeline,
  resetSensorPipelineForTests,
  resetActiveInspectionGuard,
  getDroneDispatcher,
  shutdownSensorPipelineForTests,
} from "../lib/sensorPipeline";
import { mlWorker } from "../lib/mlWorker";
import { sseManager } from "../lib/sseManager";
import { eventBus } from "../lib/eventBus";
import { MIN_BATTERY_PCT } from "../lib/droneSelection";
import { dbExecute, dbQuery, dbQueryOne } from "../db/adapter";



const app = express();
app.use(express.json());
app.use(cookieParser());
app.use("/api/sensors", sensorsRoutes);

beforeAll(async () => {
  initSensorPipeline();
  // Warm the resident ML worker: the first spawn ***REMOVED*** model load takes ~5-8s,
  // which would blow the 5s default per-test timeout inside the first ingest.
  try { await mlWorker.ensureStarted(); } catch { /* predict tests will fail loudly */ }
}, 30000);

afterAll(async () => {
  // Full test-only teardown: clears every mission timer, releases the guard,
  // unsubscribes EventBus consumers, stops the SSE heartbeat and kills the
  // resident ML worker process — Jest can then exit without open handles.
  shutdownSensorPipelineForTests();
  sseManager.shutdownForTests();
  mlWorker.stop();
  // Give the OS a moment to reap the killed Python child and close its stdio
  // pipes — those handles otherwise keep the event loop alive briefly.
  await new Promise((r) => setTimeout(r, 500));
});

const VALID_READING = {
  sensorId: "sensor_001",
  sensorName: "Temp Station Alpha",
  temperature: 3.1,
  ph: 8.05,
  salinity: 34.5,
  oxygen: 5.2,
  turbidity: 0.4,
};

describe("POST /api/sensors/ingest", () => {
  it("accepts a valid reading (202 queued)", async () => {
    const res = await request(app).post("/api/sensors/ingest").send(VALID_READING);
    expect(res.status).toBe(202);
    expect(res.body.status).toBe("queued");
    expect(res.body.sensorId).toBe(VALID_READING.sensorId);
  });

  it("rejects an invalid reading (missing sensorId)", async () => {
    const res = await request(app).post("/api/sensors/ingest").send({ ph: 8.0 });
    expect(res.status).toBe(400);
    expect(res.body.error).toContain("Validation failed");
  });
});

describe("POST /api/sensors/predict", () => {
  it("rejects missing fields (invalid reading)", async () => {
    const res = await request(app).post("/api/sensors/predict").send({ temperature: 3.1 });
    expect(res.status).toBe(400);
    expect(res.body.error).toContain("Validation failed");
  });

  it("classifies clean deep-sea water as normal (no anomaly)", async () => {
    const res = await request(app).post("/api/sensors/predict").send({
      temperature: 3.1, ph: 8.05, salinity: 34.5, oxygen: 5.2, turbidity: 0.4,
    });
    expect(res.status).toBe(200);
    expect(res.body.isAnomaly).toBe(false);
  });

  it("flags a chemical-spill reading as an anomaly (anomaly event generated)", async () => {
    const res = await request(app).post("/api/sensors/predict").send({
      temperature: 3.1, ph: 6.5, salinity: 34.5, oxygen: 2.1, turbidity: 12.0,
    });
    expect(res.status).toBe(200);
    expect(res.body.isAnomaly).toBe(true);
  });
});

describe("end-to-end: ingest → ML → alert → dispatch → inspection record", () => {
  it("persists an en_route inspection linked to a critical alert", async () => {
    // ── Deterministic fleet state ────────────────────────────────────────────
    await dbExecute("UPDATE drones SET status = 'idle', battery = GREATEST(battery, 90)");
    const dispatcher = getDroneDispatcher();
    const inspectionCount = async () =>
      Number((await dbQueryOne<any>("SELECT COUNT(*) AS c FROM drone_inspections WHERE sensor_id = $1", ["sensor_001"]))?.c ?? 0);
    const alertCount = async () =>
      Number((await dbQueryOne<any>("SELECT COUNT(*) AS c FROM alerts WHERE location = $1 AND message LIKE $2", ["Temp Station Alpha", "%[direct]%"]))?.c ?? 0);
    let settledCount = -1;
    for (let i = 0; i < 40; i***REMOVED******REMOVED***) {
      resetActiveInspectionGuard();
      const c1 = await inspectionCount();
      await new Promise((r) => setTimeout(r, 200));
      const c2 = await inspectionCount();
      if (c1 === c2 && !dispatcher?.isInspectionActive()) {
        settledCount = c2;
        break;
      }
    }
    eventBus.clear();
    resetSensorPipelineForTests();
    resetActiveInspectionGuard();

    const before = settledCount >= 0 ? settledCount : await inspectionCount();
    const alertsBefore = await alertCount();

    const ingestRes = await request(app).post("/api/sensors/ingest").send({
      sensorId: "sensor_001",
      sensorName: "Temp Station Alpha",
      temperature: 3.1,
      ph: 5.8,
      salinity: 34.5,
      oxygen: 1.5,
      turbidity: 18.0,
    });
    expect(ingestRes.status).toBe(202);

    const deadline = Date.now() ***REMOVED*** 10_000;
    let after = before;
    let latest: any = null;
    while (Date.now() < deadline) {
      await new Promise((r) => setTimeout(r, 200));
      after = await inspectionCount();
      if (after > before) {
        latest = await dbQueryOne<any>(
          "SELECT * FROM drone_inspections WHERE sensor_id = $1 ORDER BY started_at DESC LIMIT 1",
          ["sensor_001"]
        );
        if (latest) break;
      }
    }
    if (!latest) {
      console.error("DIAG-ROW", JSON.stringify({
        before, after,
        rows: await dbQuery("SELECT id, sensor_id, sensor_name, phase, started_at FROM drone_inspections"),
        sensors: await dbQuery("SELECT id, name FROM sensors"),
      }));
    }
    expect(after).toBeGreaterThan(before);
    expect(latest).toBeTruthy();

    expect(latest.phase).toBe("en_route");
    expect(latest.drone_name).toBeTruthy();
    expect(latest.sensor_id).toBe("sensor_001");
    expect(latest.sensor_name).toBe("Temp Station Alpha");
    expect(latest.selection_reason).toContain("nearest eligible drone");
    expect(typeof latest.distance_km).toBe("number");
    expect(latest.distance_km).toBeGreaterThanOrEqual(0);

    const selectedDrone = await dbQueryOne<any>(
      "SELECT battery, status FROM drones WHERE name = $1",
      [latest.drone_name]
    );
    expect(selectedDrone).toBeTruthy();
    expect(selectedDrone.battery).toBeGreaterThanOrEqual(MIN_BATTERY_PCT);

    expect(await alertCount()).toBe(alertsBefore ***REMOVED*** 1);
    expect(latest.alert_id).toBeTruthy();
    const alert = await dbQueryOne<any>(
      "SELECT id, type, resolved, location, category FROM alerts WHERE id = $1",
      [latest.alert_id]
    );
    expect(alert).toBeTruthy();
    expect(alert.type).toBe("critical");
    expect(Boolean(alert.resolved)).toBe(false);
    expect(alert.location).toBe("Temp Station Alpha");
    expect(alert.category).toBe("pollution");
  }, 20000);
});
