/**
 * Demo Scenario Route — One-Click Emergency Ocean Scenario
 * ========================================================
 *
 * This endpoint triggers the REAL production pipeline with a controlled,
 * deterministic sensor anomaly. It does NOT create a fake simulation.
 *
 * Flow:
 *   POST /api/demo/emergency-scenario
 *     → Validate drone eligibility
 *     → Inject known anomalous sensor reading via EventBus
 *     → Existing pipeline: ML → Alert → Drone → Inspection → Evidence
 *     → Return immediately (async pipeline runs in background)
 */
import { Router } from "express";
import { eventBus, TOPICS, SensorReadingEvent } from "../lib/eventBus";
import { dbQuery, dbQueryOne, parseJsonField } from "../db/adapter";
import { selectDrone, MIN_BATTERY_PCT, formatEta } from "../lib/droneSelection";
import { requireAuth } from "../lib/authMiddleware";
import { getDroneDispatcher } from "../lib/sensorPipeline";
import { mlWorker } from "../lib/mlWorker";

const router = Router();

// ─── Scenario → inspection linkage ───────────────────────────────────────────
// The pipeline runs async: the inspection row is created ~100–500ms AFTER the
// scenario is accepted, so the scenarioId can never be embedded in the
// inspection id. Instead we record each accepted scenario's start time and
// target sensor, then resolve the first matching inspection at/after it.
// (Matching by ID prefix is broken: millisecond timestamps differ between
// the accept call and the dispatch — the old LIKE lookup could never match.)
type ScenarioStart = { startedAtMs: number; sensorId: string };
const scenarioStarts = new Map<string, ScenarioStart>();

function rememberScenario(scenarioId: string, startedAtMs: number, sensorId: string): void {
  scenarioStarts.set(scenarioId, { startedAtMs, sensorId });
  // Bounded: drop entries older than 10 minutes.
  const cutoff = Date.now() - 10 * 60_000;
  for (const [key, entry] of scenarioStarts) {
    if (entry.startedAtMs < cutoff) scenarioStarts.delete(key);
  }
}

async function findInspectionForScenario(scenarioId: string): Promise<any | null> {
  const registered = scenarioStarts.get(scenarioId);
  if (registered) {
    const sinceIso = new Date(registered.startedAtMs).toISOString();
    return (await dbQueryOne<any>(
      ***REMOVED***SELECT * FROM drone_inspections
       WHERE sensor_id = $1 AND started_at >= $2
       ORDER BY started_at ASC LIMIT 1***REMOVED***,
      [registered.sensorId, sinceIso]
    )) ?? null;
  }
  const m = /^scenario-(\d{10,})-/.exec(String(scenarioId));
  if (!m) return null;
  const sinceIso = new Date(Number(m[1]) - 10_000).toISOString();
  return (await dbQueryOne<any>(
    ***REMOVED***SELECT * FROM drone_inspections
     WHERE sensor_id = $1 AND started_at >= $2
     ORDER BY started_at ASC LIMIT 1***REMOVED***,
    [LEGACY_DEMO_SENSOR_ID, sinceIso]
  )) ?? null;
}

async function buildScenarioStatus(inspection: any, scenarioId: string) {
  const row = await dbQueryOne<any>(
    "SELECT COUNT(*) as count FROM inspection_evidence WHERE inspection_id = $1",
    [inspection.id]
  );
  const evidenceCount = Number(row?.count ?? 0);

  return {
    scenarioId,
    inspection: {
      id: inspection.id,
      drone_name: inspection.drone_name,
      sensor_name: inspection.sensor_name,
      phase: inspection.phase,
      progress: inspection.progress,
      severity: inspection.severity,
      summary: inspection.summary,
      startedAt: inspection.started_at,
      completedAt: inspection.completed_at,
    },
    evidenceCount,
  };
}

// ─── Deterministic Sensor Fixture ────────────────────────────────────────────
// Scenario IDs minted before multi-target selection always targeted this sensor.
const LEGACY_DEMO_SENSOR_ID = "sensor_001";
const DEMO_ANOMALY_READING = {
  temperature: 3.1,
  ph: 5.8,
  salinity: 34.5,
  oxygen: 1.5,
  turbidity: 18.0,
};

/**
 * Pick a target sensor that is different from the most recent inspection.
 * The scenario injects the same anomaly values into whichever station is
 * chosen, so each completed run leaves the fleet at a different place.
 */
async function pickScenarioSensor(): Promise<{ id: string; name: string; lat: number; lng: number } | null> {
  const last = await dbQueryOne<{ sensor_id?: string }>(
    "SELECT sensor_id FROM drone_inspections ORDER BY started_at DESC LIMIT 1"
  );
  const lastId = last?.sensor_id ?? "";

  const next = await dbQueryOne<any>(
    ***REMOVED***SELECT id, name, lat, lng FROM sensors
     WHERE id != $1 AND online = TRUE AND lat IS NOT NULL AND lng IS NOT NULL
     ORDER BY RANDOM() LIMIT 1***REMOVED***,
    [lastId]
  );
  if (next) return next;

  return (await dbQueryOne<any>(
    ***REMOVED***SELECT id, name, lat, lng FROM sensors
     WHERE id != $1 AND lat IS NOT NULL AND lng IS NOT NULL
     ORDER BY RANDOM() LIMIT 1***REMOVED***,
    [lastId]
  )) ?? null;
}

router.post("/emergency-scenario", requireAuth, async (req, res) => {
  console.log("[Demo] Emergency scenario request received");
  try {
  if (!mlWorker.isReady()) {
    console.log("[Demo] Emergency scenario failed: ml_worker_not_ready");
    return res.status(503).json({
      status: "unavailable",
      success: false,
      code: "ML_WORKER_NOT_READY",
      reason: "ml_worker_not_ready",
      message: "Scenario failed — anomaly inference unavailable.",
    });
  }

  const dispatcher = getDroneDispatcher();
  if (dispatcher?.isInspectionActive()) {
    console.log("[Demo] Emergency scenario failed: inspection_in_progress");
    return res.status(409).json({
      status: "busy",
      success: false,
      code: "INSPECTION_BUSY",
      reason: "inspection_in_progress",
      message: "Another inspection is currently active.",
    });
  }

  const sensor = await pickScenarioSensor();
  if (!sensor) {
    console.log("[Demo] Emergency scenario failed: no sensor location available");
    return res.status(500).json({
      status: "error",
      success: false,
      code: "SCENARIO_START_FAILED",
      reason: "sensor_not_found",
      message: "No sensor location is available for the scenario.",
    });
  }

  const candidates = await dbQuery<any>("SELECT id, name, lat, lng, battery, status FROM drones");
  const selection = selectDrone(candidates, { targetLat: sensor.lat, targetLng: sensor.lng });

  if (!selection) {
    const idleCount = candidates.filter((d) => d.status === "idle").length;
    console.log("[Demo] Emergency scenario failed: no_eligible_drone");
    return res.status(409).json({
      status: "unavailable",
      success: false,
      code: "NO_DRONE_AVAILABLE",
      reason: "no_eligible_drone",
      message: idleCount === 0
        ? "Scenario cannot start — no eligible drone available. Fleet fully engaged."
        : ***REMOVED***Scenario cannot start — no eligible drone. Drones below ${MIN_BATTERY_PCT}% battery.***REMOVED***,
    });
  }

  // ── 4. Generate scenario ID and inject sensor reading via EventBus ───────
  const scenarioId = ***REMOVED***scenario-${Date.now()}-${Math.random().toString(36).slice(2, 7)}***REMOVED***;
  const timestamp = new Date().toISOString();

  console.log(***REMOVED***[Demo] Sensor input prepared: ${sensor.id} (${sensor.name})***REMOVED***);

  const sensorEvent: SensorReadingEvent = {
    sensorId: sensor.id,
    sensorName: sensor.name,
    ...DEMO_ANOMALY_READING,
    timestamp,
    source: "simulated",
  };

  // Publish to EventBus — this triggers the REAL pipeline:
  // sensor.reading → ML predict → anomaly → alert → drone dispatch → inspection
  console.log("[Demo] Scenario sensor ingest triggered — waiting for anomaly pipeline");
  eventBus.publish<SensorReadingEvent>(TOPICS.SENSOR_READING, sensorEvent);

  // ── 5. Return immediately (async pipeline runs in background) ───────────
  console.log(***REMOVED***[Demo] Emergency scenario accepted: ${scenarioId} (drone ${selection.selected.name})***REMOVED***);
  rememberScenario(scenarioId, Date.now(), sensor.id);
  return res.status(202).json({
    status: "started",
    scenarioId,
    message: "Emergency ocean scenario started",
    sensor: {
      id: sensor.id,
      name: sensor.name,
    },
    drone: {
      name: selection.selected.name,
      battery: selection.selected.battery,
      distanceKm: selection.distanceKm,
    },
    timestamp,
  });
  } catch (err: any) {
    console.log(***REMOVED***[Demo] Emergency scenario failed: ${err?.message ?? "unknown error"}***REMOVED***);
    return res.status(500).json({
      status: "error",
      success: false,
      code: "SCENARIO_START_FAILED",
      reason: "internal_error",
      message: "Internal scenario error.",
    });
  }
});

/**
 * GET /api/demo/scenario/:id
 *
 * Get the current status of a running scenario. Resolves the inspection
 * deterministically via the recorded scenario start time (see above) —
 * never by millisecond ID-prefix matching.
 */
router.get("/scenario/:id", requireAuth, async (req, res) => {
  const { id } = req.params;
  const inspection = await findInspectionForScenario(String(id));
  if (!inspection) {
    return res.status(404).json({ error: "Scenario not found" });
  }

  return res.json(await buildScenarioStatus(inspection, String(id)));
});

router.get("/active-mission", requireAuth, async (_req, res) => {
  try {
    const cutoff = new Date(Date.now() - 30 * 60_000).toISOString();
    const inspection = await dbQueryOne<any>(
      ***REMOVED***SELECT * FROM drone_inspections
       WHERE (phase IN ('en_route', 'arrived', 'inspecting') AND started_at >= $1)
          OR (phase IN ('complete', 'aborted') AND completed_at >= $2)
       ORDER BY started_at DESC LIMIT 1***REMOVED***,
      [cutoff, cutoff]
    );
    if (!inspection) {
      return res.json({ active: false });
    }

    let path: { lat: number; lng: number }[] = [];
    const parsedPath = parseJsonField<any[]>(inspection.route_json, []);
    if (Array.isArray(parsedPath)) {
      path = parsedPath.filter(
        (p: any) => p && Number.isFinite(p.lat) && Number.isFinite(p.lng)
      );
    }

    let findings: { kind: string; label: string; confidence: number; detail: string }[] = [];
    const parsedFindings = parseJsonField<any[]>(inspection.threat_json, []);
    if (Array.isArray(parsedFindings)) {
      findings = parsedFindings.filter(
        (f: any) =>
          f &&
          typeof f.kind === "string" &&
          typeof f.label === "string" &&
          typeof f.confidence === "number" &&
          typeof f.detail === "string"
      );
    }

    const drone = await dbQueryOne<any>(
      "SELECT id, name, status, battery, lat, lng FROM drones WHERE id = $1",
      [inspection.drone_id]
    );
    const etaSeconds = Number(inspection.eta_seconds);
    const etaDisplay = Number.isFinite(etaSeconds) ? formatEta(etaSeconds) : null;
    const active = ["en_route", "arrived", "inspecting"].includes(inspection.phase);

    return res.json({
      active,
      inspection: {
        id: inspection.id,
        phase: inspection.phase,
        progress: inspection.phase === "complete" ? 100 : inspection.progress,
        progressLabel: inspection.progress_label,
        droneId: inspection.drone_id,
        droneName: inspection.drone_name,
        sensorId: inspection.sensor_id,
        sensorName: inspection.sensor_name,
        startedAt: inspection.started_at,
        completedAt: inspection.completed_at,
        severity: inspection.severity,
        summary: inspection.summary,
        findings,
        selection: {
          distanceKm: inspection.distance_km,
          etaDisplay,
          reason: inspection.selection_reason,
        },
      },
      dispatch: {
        reason: "anomaly_detected",
        targetSensor: inspection.sensor_id,
        location: inspection.sensor_name,
        droneId: inspection.drone_id,
        droneName: inspection.drone_name,
        eta_seconds: etaSeconds,
        eta_display: etaDisplay,
        distance_km: inspection.distance_km,
        selection_reason: inspection.selection_reason,
        timestamp: inspection.started_at,
        targetLat: inspection.target_lat,
        targetLng: inspection.target_lng,
        originLat: inspection.origin_lat,
        originLng: inspection.origin_lng,
        path,
      },
      drone: drone
        ? {
            id: drone.id,
            name: drone.name,
            status: drone.status,
            battery: drone.battery,
            lat: drone.lat,
            lng: drone.lng,
          }
        : null,
    });
  } catch (err: any) {
    return res.status(500).json({ error: "Failed to read active mission" });
  }
});

/**
 * GET /api/demo/inspection/:inspectionId
 *
 * Direct deterministic lookup preferred by the frontend once the
 * ***REMOVED***inspection_completed***REMOVED*** SSE event (which carries the inspectionId) arrives.
 */
router.get("/inspection/:inspectionId", requireAuth, async (req, res) => {
  const inspectionId = String(req.params.inspectionId ?? "");
  if (!/^[A-Za-z0-9_-]{1,128}$/.test(inspectionId)) {
    return res.status(400).json({ error: "Invalid inspection ID." });
  }
  const inspection = await dbQueryOne<any>(
    "SELECT * FROM drone_inspections WHERE id = $1",
    [inspectionId]
  );
  if (!inspection) {
    return res.status(404).json({ error: "Inspection not found" });
  }
  return res.json(await buildScenarioStatus(inspection, inspectionId));
});

export default router;
