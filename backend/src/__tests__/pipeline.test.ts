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
import { getDb } from "../db";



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
    const db = getDb();

    // ── Deterministic fleet state ────────────────────────────────────────────
    // Prior live sessions can leave every drone 'active', which suppresses
    // dispatch; ensure idle ***REMOVED*** eligible battery before the run.
    db.prepare("UPDATE drones SET status = 'idle', battery = MAX(battery, 90)").run();
    // An anomaly-predict in an earlier test starts a mission whose guard would
    // suppress this test's dispatch. That chain is asynchronous (SensorConsumer
    // awaits the ML worker, then publishes ml.anomaly, then the dispatcher sets
    // the guard), so clearing the guard once can be UNDONE by a publish that
    // lands immediately afterwards.
    //
    // The loop below therefore drains first and only then settles: each round
    // clears the guard, waits, and accepts the state only if nothing new
    // arrived. ***REMOVED***resetActiveInspectionGuard()***REMOVED*** is called at the START of a round
    // (not the end), so an in-flight anomaly that re-arms the guard inside the
    // quiet window forces another round instead of being missed. This is the
    // exact race that made the test flake intermittently.
    const dispatcher = getDroneDispatcher();
    // Scope every count/lookup to sensor_001. A previous suite's straggler can
    // insert an inspection for a DIFFERENT sensor inside the polling window; an
    // unscoped COUNT(*) then reports "new row" while the sensor_001 query
    // returns nothing, and the test fails with a null row for no good reason.
    const inspectionCount = () =>
      (db.prepare("SELECT COUNT(*) c FROM drone_inspections WHERE sensor_id = ?")
        .get("sensor_001") as any).c;
    // Alerts are matched on the "direct" source marker so unrelated alerts from
    // earlier suites (same location text) are never mistaken for this one.
    const alertCount = () =>
      (db.prepare("SELECT COUNT(*) c FROM alerts WHERE location = ? AND message LIKE ?")
        .get("Temp Station Alpha", "%[direct]%") as any).c;
    let settledCount = -1;
    for (let i = 0; i < 40; i***REMOVED******REMOVED***) {
      resetActiveInspectionGuard();
      const c1 = inspectionCount();
      await new Promise((r) => setTimeout(r, 200));
      const c2 = inspectionCount();
      if (c1 === c2 && !dispatcher?.isInspectionActive()) {
        settledCount = c2;
        break;
      }
    }
    // Drain queued EventBus redeliveries without touching subscribers, cancel
    // pending mission timers, and clear the guard so this ingest is next.
    eventBus.clear();
    resetSensorPipelineForTests();
    resetActiveInspectionGuard();

    const before = settledCount >= 0
      ? settledCount
      : inspectionCount();
    const alertsBefore = alertCount();

    // ── Trigger the REAL chain through sensor ingestion ───────────────────
    // ingest → EventBus(sensor.reading) → mlWorker.predict → anomaly →
    // alert INSERT ***REMOVED*** EventBus(ml.anomaly) → drone selection → inspection INSERT.
    // sensor_001 / "Temp Station Alpha" is a known DB fixture, so the anomaly
    // location is deterministic (unlike /predict which picks a random sensor).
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

    // ── Robust wait: poll until a NEW inspection row appears ──────────────
    // (first call may cold-start the Python ML worker, so budget generously)
    const deadline = Date.now() ***REMOVED*** 10_000;
    let after = before;
    let latest: any = null;
    while (Date.now() < deadline) {
      await new Promise((r) => setTimeout(r, 200));
      after = inspectionCount();
      if (after > before) {
        // Select the row for THIS workflow: the newest inspection targeting
        // sensor_001. "ORDER BY started_at DESC LIMIT 1" over the whole table
        // can return an unrelated straggler dispatch (e.g. one left over from
        // the /predict test) and compare its alert/location instead.
        latest = db.prepare(
          "SELECT * FROM drone_inspections WHERE sensor_id = ? ORDER BY started_at DESC LIMIT 1"
        ).get("sensor_001") as any;
        if (latest) break;
      }
    }
    if (!latest) {
      console.error("DIAG-ROW", JSON.stringify({
        before, after,
        rows: db.prepare("SELECT id, sensor_id, sensor_name, phase, started_at FROM drone_inspections").all(),
        sensors: db.prepare("SELECT id, name FROM sensors").all(),
      }));
    }
    expect(after).toBeGreaterThan(before); // fails with count if never created
    expect(latest).toBeTruthy();

    // ── Inspection assertions (selection semantics, no name hardcoding) ───
    expect(latest.phase).toBe("en_route");
    expect(latest.drone_name).toBeTruthy();
    expect(latest.sensor_id).toBe("sensor_001");
    expect(latest.sensor_name).toBe("Temp Station Alpha");
    expect(latest.selection_reason).toContain("nearest eligible drone");
    expect(typeof latest.distance_km).toBe("number");
    // NOTE: the nearest eligible drone may be co-located with the sensor
    // (0 km is legitimate — see droneSelection distanceKm tests), so >= 0.
    expect(latest.distance_km).toBeGreaterThanOrEqual(0);

    // The selected drone must satisfy the eligibility battery threshold.
    const selectedDrone = db.prepare(
      "SELECT battery, status FROM drones WHERE name = ?"
    ).get(latest.drone_name) as any;
    expect(selectedDrone).toBeTruthy();
    expect(selectedDrone.battery).toBeGreaterThanOrEqual(MIN_BATTERY_PCT);

    // ── Alert assertions — resolve the alert the inspection is LINKED to, ────
    // not "newest by timestamp" (a concurrently-running dev server shares this
    // DB and can insert a newer alert for the same sensor between our ingest
    // and the assertion). Production links the inspection to the alert it
    // created, synchronously, so alert_id is deterministic here.
    //
    // The link is established by id: the dispatcher now inserts the alert row
    // itself (see DroneDispatcher.dispatchDrone), so it cannot attach a stale
    // unresolved alert for the same location text left by an earlier suite.
    expect(alertCount()).toBe(alertsBefore ***REMOVED*** 1);
    expect(latest.alert_id).toBeTruthy();
    const alert = db.prepare(
      "SELECT id, type, resolved, location, category FROM alerts WHERE id = ?"
    ).get(latest.alert_id) as any;
    expect(alert).toBeTruthy();
    expect(alert.type).toBe("critical");
    expect(alert.resolved).toBe(0);
    expect(alert.location).toBe("Temp Station Alpha");
    expect(alert.category).toBe("pollution");
  }, 20000);
});
