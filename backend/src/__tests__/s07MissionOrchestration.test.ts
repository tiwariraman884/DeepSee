import request from "supertest";
import crypto from "crypto";
import app from "../app";
import { dbExecute, dbQueryOne } from "../db/adapter";
import {
  reserveDroneAtomic,
  releaseDroneReservation,
  transitionMissionState,
  recoverInterruptedMissions,
  InvalidMissionTransitionError,
} from "../lib/missionLifecycle";
import { persistVisionEvidence } from "../lib/vision/pipeline";
import { VisionSourceType } from "../lib/vision/types";
import { getOrCreateIncidentReport } from "../lib/incidentReport";
import { buildIncidentReportPdf } from "../lib/incidentReportPdf";

const TEST_SECRET = process.env.AUTH_SECRET || "dev-secret-key-at-least-32-bytes-long-for-tests";

function signUser(role: "admin" | "operator" | "viewer", id = ***REMOVED***u-${role}-s07***REMOVED***) {
  const hdr = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
  const now = Math.floor(Date.now() / 1000);
  const pay = Buffer.from(JSON.stringify({ id, role, email: ***REMOVED***${role}@deepsea.test***REMOVED***, iat: now, exp: now ***REMOVED*** 900 })).toString("base64url");
  const sig = crypto.createHmac("sha256", TEST_SECRET).update(***REMOVED***${hdr}.${pay}***REMOVED***).digest("base64url");
  return ***REMOVED***${hdr}.${pay}.${sig}***REMOVED***;
}

describe("S07 Production Mission Orchestration", () => {
  const droneId = "drone-s07-test";
  const sensorId = "sensor-s07-test";

  beforeAll(async () => {
    await dbExecute(
      ***REMOVED***INSERT INTO sensors (id, name, type, lat, lng, status, updated_at)
       VALUES ($1, 'S07 Test Sensor', 'pollution', 12.5, -75.2, 'online', $2)
       ON CONFLICT (id) DO NOTHING***REMOVED***,
      [sensorId, new Date().toISOString()]
    );
    await dbExecute(
      ***REMOVED***INSERT INTO drones (id, name, status, battery, lat, lng, depth, speed, region, last_update)
       VALUES ($1, 'Sentinel-S07', 'idle', 92, 12.4, -75.1, 0, 14, 'Pacific', $2)
       ON CONFLICT (id) DO UPDATE SET status = 'idle', current_mission_id = NULL, battery = 92***REMOVED***,
      [droneId, new Date().toISOString()]
    );
  });

  afterEach(async () => {
    await releaseDroneReservation(droneId);
  });

  it("S07-02: prevents concurrent reservation of the same simulated drone", async () => {
    const [r1, r2] = await Promise.all([
      reserveDroneAtomic(droneId, "insp-s07-conc-1"),
      reserveDroneAtomic(droneId, "insp-s07-conc-2"),
    ]);
    expect([r1, r2].filter(Boolean).length).toBe(1);
    const drone = await dbQueryOne<any>("SELECT status, current_mission_id FROM drones WHERE id = $1", [droneId]);
    expect(drone.status).toBe("active");
    expect(["insp-s07-conc-1", "insp-s07-conc-2"]).toContain(drone.current_mission_id);
  });

  it("S07-01 & S07-06: enforces mission state transitions, RBAC, audit logs, and cancellation drone release", async () => {
    const inspId = ***REMOVED***insp-s07-rbac-${Date.now()}***REMOVED***;
    await reserveDroneAtomic(droneId, inspId);
    await dbExecute(
      ***REMOVED***INSERT INTO drone_inspections
         (id, drone_id, drone_name, sensor_id, sensor_name, phase, lifecycle_state, progress, target_lat, target_lng, origin_lat, origin_lng, started_at)
       VALUES ($1, $2, 'Sentinel-S07', $3, 'S07 Test Sensor', 'en_route', 'en_route', 25, 12.5, -75.2, 12.4, -75.1, $4)***REMOVED***,
      [inspId, droneId, sensorId, new Date().toISOString()]
    );

    const viewerToken = signUser("viewer");
    const opToken = signUser("operator");

    const prevBypass = process.env.ALLOW_TEST_AUTH_BYPASS;
    process.env.ALLOW_TEST_AUTH_BYPASS = "false";
    try {
      const denied = await request(app)
        .post(***REMOVED***/api/missions/${inspId}/cancel***REMOVED***)
        .set("Authorization", ***REMOVED***Bearer ${viewerToken}***REMOVED***)
        .send({ reason: "Viewer attempt" });
      expect(denied.status).toBe(403);
    } finally {
      process.env.ALLOW_TEST_AUTH_BYPASS = prevBypass;
    }

    const cancelled = await request(app)
      .post(***REMOVED***/api/missions/${inspId}/cancel***REMOVED***)
      .set("Authorization", ***REMOVED***Bearer ${opToken}***REMOVED***)
      .send({ reason: "Operator abort", correlationId: "corr-s07-1" });
    expect(cancelled.status).toBe(200);
    expect(cancelled.body.toState).toBe("cancelled");

    // Duplicate cancel is idempotent
    const dupCancel = await request(app)
      .post(***REMOVED***/api/missions/${inspId}/cancel***REMOVED***)
      .set("Authorization", ***REMOVED***Bearer ${opToken}***REMOVED***)
      .send({ reason: "Repeat" });
    expect(dupCancel.status).toBe(200);
    expect(dupCancel.body.duplicate).toBe(true);

    // Invalid transition from terminal cancelled -> complete is rejected
    await expect(
      transitionMissionState({ inspectionId: inspId, toState: "complete", actorId: "system" })
    ).rejects.toThrow(InvalidMissionTransitionError);

    // Drone reservation released
    const drone = await dbQueryOne<any>("SELECT status, current_mission_id FROM drones WHERE id = $1", [droneId]);
    expect(drone.status).toBe("idle");
    expect(drone.current_mission_id).toBeNull();

    // Inspection endpoint returns transition log
    const detail = await request(app)
      .get(***REMOVED***/api/missions/inspections/${inspId}***REMOVED***)
      .set("Authorization", ***REMOVED***Bearer ${opToken}***REMOVED***);
    expect(detail.status).toBe(200);
    expect(detail.body.inspection.lifecycleState).toBe("cancelled");
    expect(detail.body.inspection.cancelReason).toBe("Operator abort");
    expect(detail.body.inspection.transitionLog.length).toBeGreaterThanOrEqual(1);
  });

  it("S07-03: recovers interrupted active missions on restart and frees reserved drones", async () => {
    const inspId = ***REMOVED***insp-s07-recover-${Date.now()}***REMOVED***;
    await reserveDroneAtomic(droneId, inspId);
    await dbExecute(
      ***REMOVED***INSERT INTO drone_inspections
         (id, drone_id, drone_name, sensor_id, sensor_name, phase, lifecycle_state, progress, target_lat, target_lng, origin_lat, origin_lng, started_at)
       VALUES ($1, $2, 'Sentinel-S07', $3, 'S07 Test Sensor', 'inspecting', 'inspecting', 60, 12.5, -75.2, 12.4, -75.1, $4)***REMOVED***,
      [inspId, droneId, sensorId, new Date().toISOString()]
    );

    const res = await recoverInterruptedMissions();
    expect(res.inspectionIds).toContain(inspId);

    const insp = await dbQueryOne<any>("SELECT lifecycle_state, failure_reason FROM drone_inspections WHERE id = $1", [inspId]);
    expect(insp.lifecycle_state).toBe("failed");
    expect(insp.failure_reason).toContain("backend restart");

    const drone = await dbQueryOne<any>("SELECT status, current_mission_id FROM drones WHERE id = $1", [droneId]);
    expect(drone.status).toBe("idle");
  });

  it("S07-04 & S07-05: persists species model identity/fallback in evidence and surfaces it in JSON ***REMOVED*** PDF reports", async () => {
    const inspId = ***REMOVED***insp-s07-rep-${Date.now()}***REMOVED***;
    const now = new Date().toISOString();
    await dbExecute(
      ***REMOVED***INSERT INTO drone_inspections
         (id, drone_id, drone_name, sensor_id, sensor_name, phase, lifecycle_state, progress, severity, summary, target_lat, target_lng, origin_lat, origin_lng, started_at, completed_at)
       VALUES ($1, $2, 'Sentinel-S07', $3, 'S07 Test Sensor', 'complete', 'complete', 100, 'high', '1 threat identified. ML anomaly score 0.771', 12.5, -75.2, 12.4, -75.1, $4, $4)***REMOVED***,
      [inspId, droneId, sensorId, now]
    );

    const frameId = ***REMOVED***frame-s07-${Date.now()}***REMOVED***;
    await dbExecute(
      ***REMOVED***INSERT INTO vision_frames (id, inspection_id, source_type, camera_id, sequence_number, captured_at, width, height, mime_type, processing_status, created_at)
       VALUES ($1, $2, 'SIMULATED', 'sim-cam-01', 1, $3, 32, 32, 'image/bmp', 'PROCESSED', $3)***REMOVED***,
      [frameId, inspId, now]
    );

    const evId = await persistVisionEvidence({
      inspectionId: inspId,
      droneId,
      detection: {
        kind: "marine_species",
        label: "Shrimp",
        confidence: 0.345,
        detail: "Simulated sample frame species classification",
        simulation: true,
        modelId: "species-classifier-rf-fallback",
        modelVersion: "1.0.0",
        actualModel: "random_forest_classifier",
        modelFallback: true,
        limitation: "Primary MobileNetV3-Small unavailable (PyTorch absent); Random Forest fallback active.",
      },
      frame: {
        frameId,
        inspectionId: inspId,
        sourceType: VisionSourceType.SIMULATED,
        sourceDeviceId: null,
        cameraId: "sim-cam-01",
        sequenceNumber: 1,
        capturedAt: now,
        width: 32,
        height: 32,
        mimeType: "image/bmp",
        bytes: Buffer.from("BM"),
        quality: { qualityStatus: "OK", brightness: 120, sharpness: 50, acceptable: true },
        inferenceMs: 12,
      } as any,
    });
    expect(evId).toBeTruthy();

    const { report } = await getOrCreateIncidentReport(inspId, "u-op-s07");
    expect(report.evidence.length).toBeGreaterThanOrEqual(1);
    const ev = report.evidence.find((e) => e.id === evId);
    expect(ev?.modelId).toBe("species-classifier-rf-fallback");
    expect(ev?.actualModel).toBe("random_forest_classifier");
    expect(ev?.modelFallback).toBe(true);
    expect(report.disclosure).toContain("synthetic baselines");

    const pdf = await buildIncidentReportPdf(report);
    expect(pdf.subarray(0, 5).toString("ascii")).toBe("%PDF-");
  });
});
