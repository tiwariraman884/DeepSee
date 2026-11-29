/**
 * System Intelligence API (Step 5).
 * ============================================================
 * Authenticated observability snapshot built ONLY from real runtime state:
 *
 *   services   — process.uptime, SELECT 1 timing, mlWorker lifecycle,
 *                eventBus.getStats(), sseManager.getStats()
 *   operations — COUNT(*) over SQLite (sensors/drones/inspections/alerts/evidence)
 *   performance— bounded in-memory rolling latency telemetry (runtimeMetrics)
 *   models     — documented validation artifacts (ml/*.json), never live claims
 *   lastIncident — most recent completed inspection ***REMOVED*** evidence count
 *
 * No Math.random(), no static runtime numbers, no composite health scores.
 */
import { Router } from "express";
import fs from "fs";
import path from "path";
import { dbQuery, dbQueryOne, isPostgresEnabled } from "../db/adapter";
import { requireAuth, requireAdmin } from "../lib/authMiddleware";
import { eventBus } from "../lib/eventBus";
import { sseManager } from "../lib/sseManager";
import { mlWorker } from "../lib/mlWorker";
import { getMlInferenceStats, getPipelineStats, getMlMonitoringStats } from "../lib/runtimeMetrics";
import { getDroneDispatcher, getPipelineBackpressureStats, isSensorPipelineActive, kickOutboxWorker } from "../lib/sensorPipeline";
import { getOutboxStats, redriveDeadOutboxEvent } from "../db/outbox";
import { listAuditEvents, recordAuditEvent } from "../lib/auditLog";
import { revokeDeviceCredential, rotateDeviceCredential, listDeviceCredentialStates, sha256Hex } from "../lib/deviceAuth";
import { loadAndVerifyModelRegistry } from "../lib/mlRegistry";
import { getDeviceDiagnostics } from "../lib/deviceRegistry";
import { visionPipeline } from "../lib/vision/pipeline";
import { collectInfrastructureSnapshot } from "../lib/metrics";
import { getRecentSpans } from "../lib/logger";

const router = Router();

const ML_DIR = path.join(__dirname, "..", "..", "..", "ml");

function readArtifact(fileName: string): any | null {
  try {
    const raw = fs.readFileSync(path.join(ML_DIR, fileName), "utf8");
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

async function count(sql: string, ...params: any[]): Promise<number> {
  try {
    const row = await dbQueryOne<any>(sql, params);
    return Number(row?.c ?? 0);
  } catch {
    return 0;
  }
}

router.get("/intelligence", requireAuth, async (_req, res) => {
  const t0 = Date.now();
  try {
    const dbT0 = Date.now();
    await dbQueryOne("SELECT 1 AS ok");
    const dbLatencyMs = Date.now() - dbT0;

    const bus = eventBus.getStats();
    const sse = sseManager.getStats();
    const mlLifecycle = mlWorker.getLifecycleState();
    const busStatus = bus.failed === 0 && bus.deadLettered === 0 ? "healthy" : "degraded";

    const sensorsTotal = await count("SELECT COUNT(*) c FROM sensors");
    const sensorsOnline = await count("SELECT COUNT(*) c FROM sensors WHERE online = TRUE");

    const droneRows = await (async () => {
      try {
        return await dbQuery<any>("SELECT status, COUNT(*) c FROM drones GROUP BY status");
      } catch {
        return [];
      }
    })();
    const drones: Record<string, number> = { total: 0, active: 0, idle: 0, offline: 0, charging: 0, returning: 0 };
    for (const row of droneRows) {
      const cnt = Number(row.c);
      drones.total ***REMOVED***= cnt;
      if (row.status in drones) drones[row.status] = cnt;
    }

    const startOfDayExpr = isPostgresEnabled()
      ? "date_trunc('day', now())"
      : "datetime('now','start of day')";

    const inspectionsActive = await count(
      "SELECT COUNT(*) c FROM drone_inspections WHERE phase IN ('en_route','arrived','inspecting')"
    );
    const inspectionsCompletedToday = await count(
      ***REMOVED***SELECT COUNT(*) c FROM drone_inspections WHERE phase = 'complete' AND completed_at >= ${startOfDayExpr}***REMOVED***
    );
    const inspectionsTotal = await count("SELECT COUNT(*) c FROM drone_inspections");

    const alertsToday = await count(***REMOVED***SELECT COUNT(*) c FROM alerts WHERE timestamp >= ${startOfDayExpr}***REMOVED***);
    const alertsCritical = await count("SELECT COUNT(*) c FROM alerts WHERE type = 'critical' AND resolved = FALSE");
    const alertsUnresolved = await count("SELECT COUNT(*) c FROM alerts WHERE resolved = FALSE");

    const evidenceToday = await count(***REMOVED***SELECT COUNT(*) c FROM inspection_evidence WHERE captured_at >= ${startOfDayExpr}***REMOVED***);
    const evidenceTotal = await count("SELECT COUNT(*) c FROM inspection_evidence");

    let lastIncident: any = null;
    try {
      const row = await dbQueryOne<any>(
        ***REMOVED***SELECT i.id, i.severity, i.sensor_name, i.drone_name, i.started_at, i.completed_at,
                (SELECT COUNT(*) FROM inspection_evidence e WHERE e.inspection_id = i.id) AS evidence_count
         FROM drone_inspections i
         WHERE i.phase = 'complete'
         ORDER BY i.completed_at DESC
         LIMIT 1***REMOVED***
      );
      if (row) {
        const dur =
          row.started_at && row.completed_at &&
          Number.isFinite(Date.parse(row.completed_at) - Date.parse(row.started_at))
            ? Math.round((Date.parse(row.completed_at) - Date.parse(row.started_at)) / 1000)
            : null;
        lastIncident = {
          inspectionId: row.id,
          severity: row.severity,
          sensorName: row.sensor_name,
          droneName: row.drone_name,
          evidenceCount: Number(row.evidence_count),
          durationSeconds: dur,
          completedAt: row.completed_at,
        };
      }
    } catch { /* lastIncident stays null */ }

    const anomalyArtifact = readArtifact("anomaly_validation_metrics.json");
    const speciesArtifact = readArtifact("species_classifier_metrics.json");

    const dispatcher = getDroneDispatcher();
    const vision = visionPipeline.getCounters();
    const visionSource = visionPipeline.getActiveSource()?.getStatus() ?? null;
    const visionCaptureAvg = (visionSource as any)?.captureStats?.avgCaptureMs ?? null;

    const OFFLINE_AFTER_SECONDS = Math.max(
      10, Number(process.env.OFFLINE_AFTER_SECONDS ?? 90) || 90
    );
    let hardware: any = { registered: false };
    try {
      const hwSensor = await dbQueryOne<any>("SELECT * FROM sensors WHERE id = 'esp32_001'");
      if (hwSensor) {
        const last = await dbQueryOne<any>(
          ***REMOVED***SELECT temp, ph, salinity, oxygen, turbidity, recorded_at, source, device_id
           FROM sensor_readings WHERE sensor_id = 'esp32_001' AND source = 'hardware'
           ORDER BY recorded_at DESC LIMIT 1***REMOVED***
        );
        const lastSeen = last?.recorded_at ?? hwSensor.updated_at ?? null;
        const ageSec = lastSeen && Number.isFinite(Date.parse(lastSeen))
          ? Math.max(0, Math.round((Date.now() - Date.parse(lastSeen)) / 1000))
          : null;
        const feats = last
          ? (["temperature", "ph", "salinity", "oxygen", "turbidity"] as const).map((f) => ({
              name: f,
              value: f === "temperature" ? last.temp : (last as any)[f],
            }))
          : [];
        // Registered but silent: every required feature is still missing.
        const missing = last
          ? feats.filter((f) => typeof f.value !== "number" || !Number.isFinite(f.value)).map((f) => f.name)
          : ["temperature", "ph", "salinity", "oxygen", "turbidity"];
        hardware = {
          registered: true,
          deviceId: "esp32_001",
          name: hwSensor.name,
          online: ageSec !== null && ageSec <= OFFLINE_AFTER_SECONDS,
          lastSeen,
          ageSeconds: ageSec,
          offlineAfterSeconds: OFFLINE_AFTER_SECONDS,
          lastReading: last
            ? {
                temperature: last.temp ?? null,
                ph: last.ph ?? null,
                salinity: last.salinity ?? null,
                oxygen: last.oxygen ?? null,
                turbidity: last.turbidity ?? null,
                recordedAt: last.recorded_at,
                source: last.source ?? null,
                deviceId: last.device_id ?? null,
              }
            : null,
          mlReady: last ? missing.length === 0 : false,
          missingFeatures: missing,
          coordinates:
            hwSensor.lat !== null && hwSensor.lng !== null
              ? { lat: hwSensor.lat, lng: hwSensor.lng }
              : null,
          // Self-reported by the device (session-scoped, may be absent).
          diagnostics: getDeviceDiagnostics("esp32_001"),
        };
      }
    } catch { /* hardware stays { registered: false } */ }

    return res.json({
      generatedAt: new Date().toISOString(),
      services: {
        api: { status: "healthy", uptimeSeconds: Math.round(process.uptime()) },
        database: { status: "healthy", latencyMs: dbLatencyMs },
        mlWorker: { status: mlLifecycle, ready: mlWorker.isReady() },
        eventBus: {
          status: busStatus,
          published: bus.published,
          delivered: bus.delivered,
          failed: bus.failed,
          retried: bus.retried,
          deadLettered: bus.deadLettered,
          queueSize: bus.queueSize,
        },
        sse: {
          status: "live",
          clients: sse.activeClients,
          eventsBroadcast: (sse as any).eventsBroadcast ?? 0,
        },
      },
      operations: {
        sensors: { total: sensorsTotal, online: sensorsOnline, offline: sensorsTotal - sensorsOnline },
        drones,
        inspections: { active: inspectionsActive, completedToday: inspectionsCompletedToday, total: inspectionsTotal },
        alerts: { today: alertsToday, critical: alertsCritical, unresolved: alertsUnresolved },
        evidence: { today: evidenceToday, total: evidenceTotal },
      },
      pipeline: {
        ingestion: { active: isSensorPipelineActive() },
        mlInference: getMlInferenceStats(),
        sensorToAlert: getPipelineStats(),
        dispatcher: { missionActive: dispatcher?.isInspectionActive() ?? false },
      },
      performance: {
        // Honestly labeled: assembly time of THIS endpoint, not global API latency.
        intelligenceEndpointMs: Date.now() - t0,
        database: { queryLatencyMs: dbLatencyMs },
        mlMonitoring: getMlMonitoringStats(),
      },
      models: {
        anomaly: anomalyArtifact
          ? {
              available: true,
              model: anomalyArtifact.model ?? null,
              evaluationType: anomalyArtifact.evaluationType ?? "synthetic-validation",
              precision: anomalyArtifact.precision ?? null,
              recall: anomalyArtifact.recall ?? null,
              f1: anomalyArtifact.f1 ?? null,
              falsePositiveRate: anomalyArtifact.falsePositiveRate ?? null,
              falseNegativeRate: anomalyArtifact.falseNegativeRate ?? null,
              confusionMatrix: anomalyArtifact.confusionMatrix ?? null,
              dataset: anomalyArtifact.dataset ?? null,
              disclaimer: anomalyArtifact.disclaimer ?? null,
            }
          : { available: false },
        species: speciesArtifact
          ? {
              available: true,
              model: speciesArtifact.approach ?? null,
              evaluationType: "hold-out validation",
              validationSamples: speciesArtifact.validationSamples ?? null,
              validationAccuracy: speciesArtifact.validationAccuracy ?? null,
              macroF1: speciesArtifact.macroF1 ?? null,
              weightedF1: speciesArtifact.weightedF1 ?? null,
              classCount: speciesArtifact.classCount ?? null,
              dataset: speciesArtifact.dataset ?? null,
            }
          : { available: false },
      },
      lastIncident,
      hardware,
      // Session/runtime vision telemetry only (counters reset on restart).
      vision: {
        sourceType: visionSource?.sourceType ?? null,
        state: visionSource?.state ?? "DISABLED",
        cameraId: visionSource?.cameraId ?? null,
        connected: visionSource?.connected ?? false,
        framesCaptured: vision.framesCaptured,
        framesProcessed: vision.framesProcessed,
        framesDropped: vision.framesDropped,
        queueDepth: vision.queueDepth,
        avgInferenceMs: vision.avgInferenceMs,
        avgCaptureLatencyMs: visionCaptureAvg,
        deviceInfo: (visionSource as any)?.deviceInfo ?? null,
        captureStats: (visionSource as any)?.captureStats ?? null,
        lastFrameAt: vision.lastFrameAt,
        lastFrameId: vision.lastFrameId,
        lastQualityStatus: vision.lastQualityStatus,
        measuredFps: vision.measuredFps,
        cameraConnected: visionSource?.connected ?? false,
        rovTelemetryAvailable: false,
      },
    });
  } catch (err: any) {
    return res.status(500).json({ error: "Failed to assemble system intelligence" });
  }
});

router.get("/outbox", requireAdmin, async (_req, res) => {
  try {
    const backpressure = getPipelineBackpressureStats();
    if (!isPostgresEnabled()) {
      return res.json({ driver: "sqlite", backpressure, outbox: null });
    }
    const outbox = await getOutboxStats();
    const deadEvents = await dbQuery<any>(
      ***REMOVED***SELECT id, event_key, topic, scope_id, reading_id, correlation_id, attempts, max_attempts, error_class, last_error, last_attempt_at, created_at
       FROM outbox_events WHERE status = 'dead' ORDER BY id DESC LIMIT 25***REMOVED***
    );
    return res.json({ driver: "postgres", backpressure, outbox, deadEvents });
  } catch (err: any) {
    return res.status(500).json({ error: "Failed to inspect outbox status" });
  }
});

router.post("/outbox/:id/redrive", requireAdmin, async (req, res) => {
  if (!isPostgresEnabled()) {
    return res.status(400).json({ error: "Outbox redrive requires PostgreSQL mode" });
  }
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ error: "Invalid outbox event id" });
  }
  const ok = await redriveDeadOutboxEvent(id);
  if (!ok) {
    return res.status(404).json({ error: "Dead outbox event not found" });
  }
  kickOutboxWorker();
  await recordAuditEvent({
    actorId: (req as any).user?.id,
    actorType: "admin",
    action: "outbox.redrive",
    targetType: "outbox_event",
    targetId: String(id),
    outcome: "success",
  });
  return res.json({ status: "requeued", id });
});

router.get("/audit-logs", requireAdmin, async (req, res) => {
  try {
    const limit = Number(req.query.limit ?? 50) || 50;
    const logs = await listAuditEvents(limit);
    return res.json({ logs });
  } catch {
    return res.status(500).json({ error: "Failed to load audit logs" });
  }
});

router.get("/devices", requireAdmin, async (_req, res) => {
  const devices = await listDeviceCredentialStates();
  return res.json({ devices });
});

router.post("/devices/:id/revoke", requireAdmin, async (req, res) => {
  const deviceId = String(req.params.id ?? "").trim();
  if (!deviceId) return res.status(400).json({ error: "deviceId required" });
  await revokeDeviceCredential(deviceId);
  await recordAuditEvent({
    actorId: (req as any).user?.id,
    actorType: "admin",
    action: "device.revoke",
    targetType: "device",
    targetId: deviceId,
    outcome: "success",
  });
  return res.json({ status: "revoked", deviceId });
});

router.post("/devices/:id/rotate", requireAdmin, async (req, res) => {
  const deviceId = String(req.params.id ?? "").trim();
  const newKey = typeof req.body?.newKey === "string" ? req.body.newKey.trim() : "";
  const oldKey = typeof req.body?.oldKey === "string" ? req.body.oldKey.trim() : "";
  const graceSeconds = Number(req.body?.graceSeconds ?? 300) || 300;
  if (!deviceId || newKey.length < 8) {
    return res.status(400).json({ error: "deviceId and newKey (min 8 chars) required" });
  }
  await rotateDeviceCredential({
    deviceId,
    newKeyHash: sha256Hex(newKey),
    previousKeyHash: oldKey ? sha256Hex(oldKey) : null,
    graceSeconds,
  });
  await recordAuditEvent({
    actorId: (req as any).user?.id,
    actorType: "admin",
    action: "device.rotate",
    targetType: "device",
    targetId: deviceId,
    outcome: "success",
    metadata: { graceSeconds },
  });
  return res.json({ status: "rotated", deviceId, graceSeconds });
});

router.get("/ml-registry", requireAuth, (_req, res) => {
  try {
    return res.json(loadAndVerifyModelRegistry());
  } catch (err) {
    return res.status(500).json({ error: "Failed to load model registry" });
  }
});

router.get("/observability", requireAuth, async (req, res) => {
  try {
    const correlationId = typeof req.query.correlationId === "string" ? req.query.correlationId : undefined;
    const snapshot = await collectInfrastructureSnapshot();
    const traces = getRecentSpans(correlationId).slice(-40);
    return res.json({ snapshot, traces });
  } catch (err) {
    return res.status(500).json({ error: "Failed to collect observability snapshot" });
  }
});

export default router;
