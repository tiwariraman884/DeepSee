/**
 * Demo Scenario API tests — emergency scenario endpoint.
 *
 * Tests verify:
 *   - Scenario starts successfully (202)
 *   - Correct fixture sensor used
 *   - Active inspection guard works (409 busy)
 *   - No eligible drone returns unavailable (409)
 *   - Full workflow: scenario → anomaly → alert → dispatch → inspection
 *
 * Test isolation: uses resetSensorPipelineForTests() to cancel pending
 * timers and clear mission state between tests — no waiting for completion.
 */
import request from "supertest";
import express from "express";
import cookieParser from "cookie-parser";

import demoRoutes from "../routes/demo";
import {
  initSensorPipeline,
  getDroneDispatcher,
  resetSensorPipelineForTests,
  shutdownSensorPipelineForTests,
} from "../lib/sensorPipeline";
import { eventBus, TOPICS, InspectionCompletedEvent } from "../lib/eventBus";
import { mlWorker } from "../lib/mlWorker";
import { sseManager } from "../lib/sseManager";
import { dbExecute, dbQuery, dbQueryOne } from "../db/adapter";

const app = express();
app.use(express.json());
app.use(cookieParser());
app.use("/api/demo", demoRoutes);

beforeAll(async () => {
  initSensorPipeline();
  try { await mlWorker.ensureStarted(); } catch { /* predict tests will fail loudly */ }
}, 30000);

afterAll(async () => {
  shutdownSensorPipelineForTests();
  sseManager.shutdownForTests();
  mlWorker.stop();
  await new Promise((r) => setTimeout(r, 500));
});

beforeEach(async () => {
  await new Promise((r) => setTimeout(r, 1200));
  resetSensorPipelineForTests();
  eventBus.clear();
  try {
    await dbExecute("UPDATE drones SET status = 'idle', battery = 100");
    await dbExecute("DELETE FROM drone_inspections WHERE sensor_id = 'sensor_001'");
  } catch {}
  resetSensorPipelineForTests();

  // Drain the previous test's chain before starting the next one.
  //
  // The scenario route publishes to the EventBus and returns immediately; the
  // anomaly → dispatch leg then runs asynchronously and re-arms the
  // single-mission guard AFTER the reset above. Without draining, the next test's
  // FIRST request can answer 409 (busy) even though no mission was started in
  // that test. Poll until the guard stays clear across a quiet interval, then
  // clear it one last time.
  const dispatcher = getDroneDispatcher();
  for (let i = 0; i < 40; i++) {
    resetSensorPipelineForTests();
    await new Promise((r) => setTimeout(r, 150));
    if (!dispatcher?.isInspectionActive()) return;
  }
  throw new Error("pipeline did not quiesce between demo tests — a mission is still armed");
});

afterEach(() => {
  // Cancel any timers started by this test
  resetSensorPipelineForTests();
  eventBus.clear();
});

describe("POST /api/demo/emergency-scenario", () => {
  /**
   * The scenario deliberately targets a RANDOM online sensor other than the
   * last inspected one (pickScenarioSensor → ORDER BY RANDOM()), so tests must
   * assert the CONTRACT — the response sensor is a real station, differs from
   * the previous target, and the inspection row matches it — never a hardcoded
   * "sensor_001". Pinning a random outcome made these tests fail by design
   * (sensor_009 vs sensor_001), independently of any code change.
   */
  async function previousSensorId(): Promise<string> {
    const row = await dbQueryOne<{ sensor_id?: string }>(
      "SELECT sensor_id FROM drone_inspections ORDER BY started_at DESC LIMIT 1"
    );
    return row?.sensor_id ?? "";
  }

  /** Look up a station by id so assertions use its own metadata. */
  async function station(id: string): Promise<{ id: string; name: string }> {
    return (await dbQueryOne<any>("SELECT id, name FROM sensors WHERE id = $1", [id])) as any;
  }

  it("starts a scenario successfully (202) with a real target station", async () => {
    await dbExecute("UPDATE drones SET status = 'idle', battery = CASE WHEN battery < 90 THEN 90 ELSE battery END");
    expect(getDroneDispatcher()?.isInspectionActive()).toBe(false);

    const before = await previousSensorId();
    const res = await request(app).post("/api/demo/emergency-scenario").send({});

    expect(res.status).toBe(202);
    expect(res.body.status).toBe("started");
    expect(res.body.scenarioId).toBeTruthy();

    // The chosen station is a real row in the sensor registry…
    const chosen = await station(res.body.sensor.id);
    expect(chosen).toBeTruthy();
    expect(res.body.sensor.name).toBe(chosen.name);
    // …and the scenario avoids repeating the previous target.
    if (before) expect(res.body.sensor.id).not.toBe(before);

    expect(res.body.drone.name).toBeTruthy();
    expect(res.body.drone.battery).toBeGreaterThanOrEqual(35);
  }, 15000);

  it("returns busy (409) when an inspection is already active", async () => {
    await dbExecute("UPDATE drones SET status = 'idle', battery = CASE WHEN battery < 90 THEN 90 ELSE battery END");
    resetSensorPipelineForTests();
    expect(getDroneDispatcher()?.isInspectionActive()).toBe(false);

    const first = await request(app).post("/api/demo/emergency-scenario").send({});
    expect(first.status).toBe(202);

    const deadline = Date.now() + 15_000;
    while (Date.now() < deadline) {
      if (getDroneDispatcher()?.isInspectionActive()) break;
      await new Promise((r) => setTimeout(r, 50));
    }
    if (!getDroneDispatcher()?.isInspectionActive()) {
      throw new Error("dispatch guard never armed — ML/dispatch chain did not run");
    }

    const second = await request(app).post("/api/demo/emergency-scenario").send({});
    expect(second.status).toBe(409);
    expect(second.body.status).toBe("busy");
    expect(second.body.reason).toBe("inspection_in_progress");
  }, 40000);

  it("returns unavailable (409) when no eligible drone exists", async () => {
    await dbExecute("UPDATE drones SET status = 'active', battery = 10");

    const res = await request(app).post("/api/demo/emergency-scenario").send({});
    expect(res.status).toBe(409);
    expect(res.body.status).toBe("unavailable");
    expect(res.body.reason).toBe("no_eligible_drone");

    await dbExecute("UPDATE drones SET status = 'idle', battery = CASE WHEN battery < 90 THEN 90 ELSE battery END");
  }, 15000);

  it("accepts a second scenario immediately after the first inspection completes (no 120s wait)", async () => {
    await dbExecute("UPDATE drones SET status = 'idle', battery = CASE WHEN battery < 90 THEN 90 ELSE battery END");

    const first = await request(app).post("/api/demo/emergency-scenario").send({});
    expect(first.status).toBe(202);

    const deadline = Date.now() + 10_000;
    let firstInspection: any = null;
    while (Date.now() < deadline) {
      await new Promise((r) => setTimeout(r, 200));
      firstInspection = await dbQueryOne<any>(
        "SELECT * FROM drone_inspections ORDER BY started_at DESC LIMIT 1"
      );
      if (firstInspection) break;
    }
    expect(firstInspection).toBeTruthy();

    eventBus.publish<InspectionCompletedEvent>(TOPICS.DRONE_INSPECTION_COMPLETED, {
      inspectionId: firstInspection.id,
      droneId: firstInspection.drone_id,
      timestamp: new Date().toISOString(),
    });

    await new Promise((r) => setTimeout(r, 1500));
    resetSensorPipelineForTests();
    eventBus.clear();

    const second = await request(app).post("/api/demo/emergency-scenario").send({});
    expect(second.status).toBe(202);
    expect(second.body.status).toBe("started");
    expect(second.body.scenarioId).toBeTruthy();
  }, 20000);

  it("exposes the active mission with the decided searoute for late joiners", async () => {
    await dbExecute("UPDATE drones SET status = 'idle', battery = CASE WHEN battery < 90 THEN 90 ELSE battery END");
    const knownIds = new Set(
      (await dbQuery<any>("SELECT id FROM drone_inspections")).map((r) => r.id)
    );

    const started = await request(app).post("/api/demo/emergency-scenario").send({});
    expect(started.status).toBe(202);
    const targetSensorId = started.body.sensor.id as string;

    const deadline = Date.now() + 10_000;
    let inspection: any = null;
    while (Date.now() < deadline) {
      await new Promise((r) => setTimeout(r, 200));
      const candidate = await dbQueryOne<any>(
        "SELECT * FROM drone_inspections WHERE sensor_id = $1 ORDER BY started_at DESC LIMIT 1",
        [targetSensorId]
      );
      if (candidate && !knownIds.has(candidate.id)) {
        inspection = candidate;
        break;
      }
    }
    expect(inspection).toBeTruthy();

    const res = await request(app).get("/api/demo/active-mission");
    expect(res.status).toBe(200);
    expect(res.body.active).toBe(true);
    expect(res.body.inspection.id).toBe(inspection.id);
    expect(res.body.dispatch.droneId).toBe(inspection.drone_id);
    expect(Array.isArray(res.body.dispatch.path)).toBe(true);
    expect(res.body.dispatch.path.length).toBeGreaterThanOrEqual(2);
    expect(res.body.dispatch.targetLat).toBe(inspection.target_lat);
  }, 20000);

  it("resolves the scenario status deterministically (no ID-prefix matching)", async () => {
    await dbExecute("UPDATE drones SET status = 'idle', battery = CASE WHEN battery < 90 THEN 90 ELSE battery END");

    const started = await request(app).post("/api/demo/emergency-scenario").send({});
    expect(started.status).toBe(202);
    const scenarioId = started.body.scenarioId as string;
    const targetSensorId = started.body.sensor.id as string;
    const targetSensorName = started.body.sensor.name as string;

    const knownIds = new Set(
      (await dbQuery<any>("SELECT id FROM drone_inspections")).map((r) => r.id)
    );
    const deadline = Date.now() + 10_000;
    let inspection: any = null;
    while (Date.now() < deadline) {
      await new Promise((r) => setTimeout(r, 200));
      const candidate = await dbQueryOne<any>(
        "SELECT * FROM drone_inspections WHERE sensor_id = $1 ORDER BY started_at DESC LIMIT 1",
        [targetSensorId]
      );
      if (candidate && !knownIds.has(candidate.id)) {
        inspection = candidate;
        break;
      }
    }
    expect(inspection).toBeTruthy();

    const viaScenario = await request(app).get(`/api/demo/scenario/${scenarioId}`);
    expect(viaScenario.status).toBe(200);
    expect(viaScenario.body.inspection.id).toBe(inspection.id);
    expect(viaScenario.body.inspection.drone_name).toBeTruthy();
    expect(viaScenario.body.inspection.sensor_name).toBe(targetSensorName);

    const viaInspection = await request(app).get(`/api/demo/inspection/${inspection.id}`);
    expect(viaInspection.status).toBe(200);
    expect(viaInspection.body.inspection.id).toBe(inspection.id);

    const missing = await request(app).get("/api/demo/inspection/insp-does-not-exist");
    expect(missing.status).toBe(404);
  }, 20000);
});

describe("end-to-end: scenario → anomaly → alert → dispatch → inspection", () => {
  it("creates a full inspection record through the real pipeline", async () => {
    await dbExecute("UPDATE drones SET status = 'idle', battery = CASE WHEN battery < 90 THEN 90 ELSE battery END");

    const before = Number((await dbQueryOne<any>("SELECT COUNT(*) AS c FROM drone_inspections"))?.c ?? 0);

    const res = await request(app).post("/api/demo/emergency-scenario").send({});
    expect(res.status).toBe(202);
    const targetSensorId = res.body.sensor.id as string;
    const targetSensorName = res.body.sensor.name as string;

    const deadline = Date.now() + 10_000;
    let after = before;
    let latest: any = null;
    while (Date.now() < deadline) {
      await new Promise((r) => setTimeout(r, 200));
      after = Number((await dbQueryOne<any>("SELECT COUNT(*) AS c FROM drone_inspections"))?.c ?? 0);
      if (after > before) {
        latest = await dbQueryOne<any>(
          "SELECT * FROM drone_inspections ORDER BY started_at DESC LIMIT 1"
        );
        break;
      }
    }

    expect(after).toBeGreaterThan(before);
    expect(latest.phase).toBe("en_route");
    expect(latest.sensor_id).toBe(targetSensorId);
    expect(latest.sensor_name).toBe(targetSensorName);
    expect(latest.drone_name).toBeTruthy();
    expect(latest.selection_reason).toContain("nearest eligible drone");

    expect(latest.alert_id).toBeTruthy();
    const alert = await dbQueryOne<any>(
      "SELECT id, type, resolved, location, category FROM alerts WHERE id = $1",
      [latest.alert_id]
    );
    expect(alert).toBeTruthy();
    expect(alert.type).toBe("critical");
    expect(alert.location).toBe(targetSensorName);
    expect(alert.category).toBe("pollution");
  }, 20000);
});
