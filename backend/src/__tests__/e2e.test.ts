/**
 * FULL WORKFLOW — end-to-end integration test.
 *
 * sensor ingestion → DB persistence → anomaly inference → alert generation →
 * drone selection → simulated inspection (real timers) → incident report.
 *
 * Unlike pipeline.test.ts (which asserts the synchronous part of the chain), this
 * test drives the REAL pipeline all the way to the completed inspection and the
 * generated incident report. Nothing about the workflow is stubbed:
 *
 *   POST /api/sensors/ingest  (authenticated)
 *     → EventBus sensor.reading
 *     → SensorConsumer → mlWorker.predict  (resident Python process)
 *     → anomaly → DroneDispatcher (selection ***REMOVED*** alert ***REMOVED*** inspection row)
 *     → 15-step flight simulation (2 s per step)
 *     → InspectionSimulator (real timers, SIMULATED vision source)
 *     → inspection_completed → GET /api/reports/incidents/:inspectionId
 *
 * Timing budget: 15 steps × 2 s = 30 s flight, then (findings × 3 s ***REMOVED*** 6 s)
 * inspection. Findings count is 2-4, so completion lands at roughly 42-48 s plus
 * model latency. The test polls the database rather than sleeping a fixed time,
 * and fails with a precise diagnostic when a phase is never reached.
 */
import request from "supertest";
import express from "express";
import cookieParser from "cookie-parser";
import crypto from "crypto";

import sensorsRoutes from "../routes/sensors";
import reportsRoutes from "../routes/reports";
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
import { getDb } from "../db";

const SENSOR_ID = "sensor_001";
const SENSOR_NAME = "Temp Station Alpha";

const SECRET = process.env.AUTH_SECRET!;
/** Real session token — ingestion goes through requireAuth, not the test bypass. */
function sessionToken(): string {
  const now = Math.floor(Date.now() / 1000);
  const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
  const body = Buffer.from(JSON.stringify({ id: "u-e2e", role: "user", exp: now ***REMOVED*** 3600 })).toString("base64url");
  const sig = crypto.createHmac("sha256", SECRET).update(***REMOVED***${header}.${body}***REMOVED***).digest("base64url");
  return ***REMOVED***${header}.${body}.${sig}***REMOVED***;
}

const app = express();
app.use(express.json());
app.use(cookieParser());
app.use("/api/sensors", sensorsRoutes);
app.use("/api/reports", reportsRoutes);

const db = () => getDb();

beforeAll(async () => {
  initSensorPipeline();
  try {
    await mlWorker.ensureStarted();
  } catch {
    /* the first assertion below will fail with a clear message */
  }
}, 60_000);

afterAll(async () => {
  shutdownSensorPipelineForTests();
  sseManager.shutdownForTests();
  mlWorker.stop();
  eventBus.clear();
  await new Promise((r) => setTimeout(r, 500));
});

async function waitFor<T>(label: string, fn: () => T | null, timeoutMs: number): Promise<T> {
  const deadline = Date.now() ***REMOVED*** timeoutMs;
  while (Date.now() < deadline) {
    const value = fn();
    if (value) return value;
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(***REMOVED***Timed out after ${timeoutMs}ms waiting for: ${label}***REMOVED***);
}

describe("end-to-end incident workflow", () => {
  it("runs ingestion → persistence → inference → alert → dispatch → inspection → report", async () => {
    // ── Preconditions ───────────────────────────────────────────────────────
    expect(mlWorker.isReady()).toBe(true);

    // Clean, deterministic starting state (test DB is isolated per worker).
    db().prepare("DELETE FROM incident_reports").run();
    db().prepare("DELETE FROM inspection_evidence").run();
    db().prepare("DELETE FROM drone_inspections").run();
    db().prepare("DELETE FROM alerts").run();
    db().prepare("DELETE FROM sensor_readings").run();
    db().prepare("UPDATE drones SET status = 'idle', battery = 100").run();
    eventBus.clear();
    resetSensorPipelineForTests();
    resetActiveInspectionGuard();

    // ── 1. Sensor ingestion (authenticated) ─────────────────────────────────
    const reading = {
      sensorId: SENSOR_ID,
      sensorName: SENSOR_NAME,
      temperature: 3.1,
      ph: 5.6,          // acidic
      salinity: 34.5,
      oxygen: 1.2,      // depleted
      turbidity: 22.0,  // turbid — a chemical-spill signature
    };

    const ingest = await request(app)
      .post("/api/sensors/ingest")
      .set("Authorization", ***REMOVED***Bearer ${sessionToken()}***REMOVED***)
      .send(reading);

    expect(ingest.status).toBe(202);
    expect(ingest.body.status).toBe("queued");
    expect(ingest.body.mlReady).toBe(true);
    expect(ingest.body.source).toBe("manual");
    const ingestedAt = ingest.body.timestamp as string;

    // ── 2. Database persistence ─────────────────────────────────────────────
    const persisted = await waitFor(
      "sensor reading persisted",
      () =>
        db().prepare(
          "SELECT ph, temp, oxygen, turbidity, source, recorded_at FROM sensor_readings WHERE sensor_id = ? ORDER BY id DESC LIMIT 1"
        ).get(SENSOR_ID) as any,
      10_000
    );
    expect(persisted.ph).toBeCloseTo(reading.ph, 3);
    expect(persisted.temp).toBeCloseTo(reading.temperature, 3);
    expect(persisted.oxygen).toBeCloseTo(reading.oxygen, 3);
    expect(persisted.source).toBe("manual");

    // ── 3. Anomaly inference → 4. alert → 5. drone selection ***REMOVED*** dispatch ─────
    const inspection = await waitFor(
      "drone dispatch (inspection row)",
      () =>
        db().prepare(
          "SELECT * FROM drone_inspections WHERE sensor_id = ? ORDER BY started_at DESC LIMIT 1"
        ).get(SENSOR_ID) as any,
      20_000
    );
    expect(inspection.phase).toBe("en_route");
    expect(inspection.sensor_name).toBe(SENSOR_NAME);

    // The alert is linked by id, and the link is genuine (not name-matched).
    expect(inspection.alert_id).toBeTruthy();
    const alert = db().prepare("SELECT * FROM alerts WHERE id = ?").get(inspection.alert_id) as any;
    expect(alert).toBeTruthy();
    expect(alert.type).toBe("critical");
    expect(alert.location).toBe(SENSOR_NAME);
    expect(alert.category).toBe("pollution");
    expect(alert.related_entity).toBe(inspection.id);

    // Drone selection is explainable and the chosen unit was eligible.
    expect(inspection.drone_name).toBeTruthy();
    expect(inspection.selection_reason).toContain("nearest eligible drone");
    const drone = db()
      .prepare("SELECT status, battery FROM drones WHERE id = ?")
      .get(inspection.drone_id) as any;
    expect(drone).toBeTruthy();
    expect(drone.battery).toBeGreaterThanOrEqual(35);
    expect(drone.status).toBe("active");

    // ── 6. Simulated inspection (real timers) ───────────────────────────────
    const inspecting = await waitFor(
      "inspection phase = inspecting",
      () =>
        (db().prepare("SELECT phase FROM drone_inspections WHERE id = ?").get(inspection.id) as any)
          ?.phase === "inspecting"
          ? true
          : null,
      45_000
    );
    expect(inspecting).toBe(true);

    const completed = await waitFor(
      "inspection phase = complete",
      () =>
        (db().prepare("SELECT * FROM drone_inspections WHERE id = ?").get(inspection.id) as any)
          ?.phase === "complete"
          ? (db().prepare("SELECT * FROM drone_inspections WHERE id = ?").get(inspection.id) as any)
          : null,
      90_000
    );
    expect(completed.completed_at).toBeTruthy();
    expect(["low", "medium", "high", "critical"]).toContain(completed.severity);

    // Evidence was recorded and is explicitly marked as SIMULATED.
    const evidence = db()
      .prepare("SELECT kind, label, confidence, source_type FROM inspection_evidence WHERE inspection_id = ?")
      .all(inspection.id) as any[];
    expect(evidence.length).toBeGreaterThan(0);
    for (const ev of evidence) {
      expect(ev.source_type).toBe("SIMULATED");
      expect(typeof ev.confidence).toBe("number");
    }

    // ── 7. Incident report ──────────────────────────────────────────────────
    const reportRes = await request(app).get(***REMOVED***/api/reports/incidents/${inspection.id}***REMOVED***);
    expect(reportRes.status).toBe(200);
    const { report } = reportRes.body;
    expect(report).toBeTruthy();
    expect(report.reportId).toBe(***REMOVED***INC-${inspection.id}***REMOVED***);

    // The report must trace back to the exact chain this test drove.
    const serialized = JSON.stringify(report);
    expect(serialized).toContain(inspection.id);
    expect(serialized).toContain(SENSOR_NAME);
    expect(report.disclaimer ?? report.inspection?.disclaimer ?? "").toBeDefined();

    // Persisted once and only once (UNIQUE(inspection_id)).
    const rows = db()
      .prepare("SELECT COUNT(*) c FROM incident_reports WHERE inspection_id = ?")
      .get(inspection.id) as any;
    expect(rows.c).toBe(1);

    // ── 8. Guard release — the fleet is available again ─────────────────────
    expect(getDroneDispatcher()?.isInspectionActive()).toBe(false);

    // Recorded provenance for the audit trail.
    console.log(
      ***REMOVED***[E2E] workflow complete · inspection=${inspection.id} drone=${inspection.drone_name} ***REMOVED*** ***REMOVED***
        ***REMOVED***severity=${completed.severity} evidence=${evidence.length} ingestedAt=${ingestedAt}***REMOVED***
    );
  }, 180_000);
});
