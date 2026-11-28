/**
 * Automated Incident Report API tests (Step 4).
 *
 *   A. Completed inspection → 200 with all report sections
 *   B. Unknown inspection → 404
 *   C. Incomplete (en_route) inspection → 409, no misleading final report
 *   D. PDF export → 200 application/pdf, non-empty
 *   E. Repeat generation → same snapshot, no duplicate rows
 *   F. Unauthenticated request → 401
 *
 * Fixtures are inserted directly (deterministic, no 50s pipeline wait) and
 * removed in afterAll. No pipeline/ML handles are opened by this suite.
 */
import request from "supertest";
import express from "express";
import cookieParser from "cookie-parser";

import reportsRoutes from "../routes/reports";
import { dbExecute, dbQueryOne } from "../db/adapter";

const app = express();
app.use(express.json());
app.use(cookieParser());
app.use("/api/reports", reportsRoutes);

const FIX = {
  sensorId: "sensor_ir_001",
  alertId: "alert-ir-001",
  inspectionId: "insp-ir-001",
  incompleteId: "insp-ir-002",
};

async function seedFixtures(): Promise<void> {
  const now = Date.now();
  const iso = (ms: number) => new Date(ms).toISOString();
  const started = iso(now - 60_000);
  const detected = iso(now - 55_000);
  const completed = iso(now);

  await dbExecute(
    ***REMOVED***INSERT INTO sensors (id, name, type, lat, lng, online, status, updated_at, last_reading_json)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
     ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, updated_at = EXCLUDED.updated_at***REMOVED***,
    [FIX.sensorId, "Incident Test Station", "temperature", 6.9, 73.1, true, "online", detected, "{}"]
  );

  await dbExecute(
    ***REMOVED***INSERT INTO sensor_readings (sensor_id, ph, temp, salinity, oxygen, turbidity, recorded_at, source, device_id)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)***REMOVED***,
    [FIX.sensorId, 5.8, 3.1, 34.5, 1.5, 18.0, detected, "manual", null]
  );

  await dbExecute(
    ***REMOVED***INSERT INTO alerts (id, type, message, location, timestamp, read, resolved, category)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
     ON CONFLICT (id) DO NOTHING***REMOVED***,
    [
      FIX.alertId, "critical",
      "AI Anomaly Detected — pH 5.80, Turbidity 18.0 NTU",
      "Incident Test Station", detected, false, false, "pollution",
    ]
  );

  const threatJson = JSON.stringify([
    { kind: "oil_film", label: "Oil/Chemical Film", confidence: 0.91, detail: "Sheen consistent with hydrocarbons" },
    { kind: "marine_species", label: "Otter", confidence: 97.7, detail: "Resident classifier detection" },
  ]);

  await dbExecute(
    ***REMOVED***INSERT INTO drone_inspections
       (id, drone_id, drone_name, alert_id, sensor_id, sensor_name, phase,
        eta_seconds, progress, target_lat, target_lng, origin_lat, origin_lng,
        route_json, severity, threat_json, summary, started_at, completed_at,
        selection_reason, distance_km)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21)
     ON CONFLICT (id) DO NOTHING***REMOVED***,
    [
      FIX.inspectionId, "drone_ir_01", "TestDrone-01", FIX.alertId, FIX.sensorId,
      "Incident Test Station", "complete",
      45, 100, 6.9, 73.1, 6.8, 73.0, "[]",
      "critical", threatJson,
      "2 threats identified at Incident Test Station: Oil/Chemical Film, Otter. ML anomaly score 0.770 — severity classified as critical.",
      started, completed,
      "nearest eligible drone (test)", 12.5,
    ]
  );

  await dbExecute(
    ***REMOVED***INSERT INTO inspection_evidence (id, inspection_id, kind, label, confidence, detail, captured_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7) ON CONFLICT (id) DO NOTHING***REMOVED***,
    ["ev-ir-001", FIX.inspectionId, "oil_film", "Oil/Chemical Film", 0.91, "Sheen consistent with hydrocarbons", iso(now - 30_000)]
  );
  await dbExecute(
    ***REMOVED***INSERT INTO inspection_evidence (id, inspection_id, kind, label, confidence, detail, captured_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7) ON CONFLICT (id) DO NOTHING***REMOVED***,
    ["ev-ir-002", FIX.inspectionId, "marine_species", "Otter", 97.7, "Resident classifier detection", iso(now - 20_000)]
  );

  // Incomplete fixture for the 409 case.
  await dbExecute(
    ***REMOVED***INSERT INTO drone_inspections
       (id, drone_id, drone_name, sensor_id, sensor_name, phase,
        eta_seconds, progress, target_lat, target_lng, origin_lat, origin_lng,
        route_json, started_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
     ON CONFLICT (id) DO NOTHING***REMOVED***,
    [
      FIX.incompleteId, "drone_ir_01", "TestDrone-01", FIX.sensorId,
      "Incident Test Station", "en_route",
      45, 10, 6.9, 73.1, 6.8, 73.0, "[]", iso(now - 10_000),
    ]
  );
}

async function removeFixtures(): Promise<void> {
  try {
    await dbExecute("DELETE FROM incident_reports WHERE inspection_id IN ($1, $2)", [FIX.inspectionId, FIX.incompleteId]);
    await dbExecute("DELETE FROM inspection_evidence WHERE inspection_id IN ($1, $2)", [FIX.inspectionId, FIX.incompleteId]);
    await dbExecute("DELETE FROM drone_inspections WHERE id IN ($1, $2)", [FIX.inspectionId, FIX.incompleteId]);
    await dbExecute("DELETE FROM alerts WHERE id = $1", [FIX.alertId]);
    await dbExecute("DELETE FROM sensor_readings WHERE sensor_id = $1", [FIX.sensorId]);
    await dbExecute("DELETE FROM sensors WHERE id = $1", [FIX.sensorId]);
  } catch { /* best-effort test cleanup */ }
}

beforeAll(async () => {
  await removeFixtures();
  await seedFixtures();
});

afterAll(async () => {
  await removeFixtures();
});

describe("GET /api/reports/incidents/:inspectionId", () => {
  it("A. returns 200 with all report sections for a completed inspection", async () => {
    const res = await request(app).get(***REMOVED***/api/reports/incidents/${FIX.inspectionId}***REMOVED***);
    expect(res.status).toBe(200);
    const { report } = res.body;
    expect(report).toBeTruthy();

    // All required top-level sections.
    for (const key of ["incident", "detection", "sensorReadings", "response", "inspection", "evidence", "timeline", "finalAssessment", "vision"]) {
      expect(report[key]).toBeTruthy();
    }

    // Identity ***REMOVED*** traceability.
    expect(report.reportId).toBe(***REMOVED***INC-${FIX.inspectionId}***REMOVED***);
    expect(report.inspectionId).toBe(FIX.inspectionId);
    expect(report.generatedAt).toBeTruthy();
    expect(report.incident.alertId).toBe(FIX.alertId);
    expect(report.incident.sensorId).toBe(FIX.sensorId);
    expect(report.incident.severity).toBe("critical");
    expect(report.incident.dataSource).toBe("manual");
    expect(report.response.droneName).toBe("TestDrone-01");

    // Real trigger reading (note: DB column ***REMOVED***temp***REMOVED*** → report ***REMOVED***temperature***REMOVED***).
    expect(report.sensorReadings.temperature).toBe(3.1);
    expect(report.sensorReadings.ph).toBe(5.8);
    expect(report.sensorReadings.turbidity).toBe(18.0);

    // Anomaly score parsed from the persisted summary (not fabricated).
    expect(report.detection.anomalyScore).toBeCloseTo(0.77, 2);

    // Evidence chronological, confidence normalized (0.91 → "91%", 97.7 → "98%").
    expect(report.evidence).toHaveLength(2);
    expect(report.evidence[0].id).toBe("ev-ir-001");
    expect(report.evidence[0].confidenceDisplay).toBe("91%");
    expect(report.evidence[1].confidenceDisplay).toBe("98%");

    // Duration from persisted timestamps.
    expect(report.inspection.durationSeconds).toBe(60);

    // Timeline has no fabricated entries — every timestamp is persisted.
    expect(report.timeline.length).toBeGreaterThanOrEqual(5);
    const events = report.timeline.map((t: any) => t.event);
    expect(events).toContain("Inspection completed");

    // Disclosure present.
    expect(report.disclosure).toContain("simulated");
  });

  it("B. returns 404 for an unknown inspection", async () => {
    const res = await request(app).get("/api/reports/incidents/insp-does-not-exist");
    expect(res.status).toBe(404);
    expect(res.body.error).toBeTruthy();
  });

  it("C. returns 409 for an incomplete inspection", async () => {
    const res = await request(app).get(***REMOVED***/api/reports/incidents/${FIX.incompleteId}***REMOVED***);
    expect(res.status).toBe(409);
    expect(res.body.error).toBeTruthy();
  });

  it("D. returns a non-empty PDF", async () => {
    const res = await request(app).get(***REMOVED***/api/reports/incidents/${FIX.inspectionId}/pdf***REMOVED***);
    expect(res.status).toBe(200);
    expect(res.headers["content-type"]).toContain("application/pdf");
    const size = Number(res.headers["content-length"]) || (res.text?.length ?? 0);
    expect(size).toBeGreaterThan(1000);
  });

  it("E. repeat generation returns the same snapshot without duplicates", async () => {
    const first = await request(app).get(***REMOVED***/api/reports/incidents/${FIX.inspectionId}***REMOVED***);
    expect(first.status).toBe(200);
    const second = await request(app).get(***REMOVED***/api/reports/incidents/${FIX.inspectionId}***REMOVED***);
    expect(second.status).toBe(200);
    expect(second.body.report.reportId).toBe(first.body.report.reportId);
    expect(second.body.report.generatedAt).toBe(first.body.report.generatedAt);

    const row = await dbQueryOne<any>(
      "SELECT COUNT(*) AS c FROM incident_reports WHERE inspection_id = $1",
      [FIX.inspectionId]
    );
    expect(Number(row.c)).toBe(1);
  });

  it("F. rejects unauthenticated requests", async () => {
    const prev = process.env.NODE_ENV;
    process.env.NODE_ENV = "development"; // enforce real auth for this check
    try {
      const res = await request(app).get(***REMOVED***/api/reports/incidents/${FIX.inspectionId}***REMOVED***);
      expect(res.status).toBe(401);
    } finally {
      process.env.NODE_ENV = prev;
    }
  });
});

describe("GET /api/reports/incidents", () => {
  it("lists persisted incident snapshots", async () => {
    // Ensure at least one snapshot exists.
    await request(app).get(***REMOVED***/api/reports/incidents/${FIX.inspectionId}***REMOVED***);
    const res = await request(app).get("/api/reports/incidents?severity=critical");
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.reports)).toBe(true);
    const found = res.body.reports.find((r: any) => r.inspectionId === FIX.inspectionId);
    expect(found).toBeTruthy();
    expect(found.severity).toBe("critical");
  });
});
