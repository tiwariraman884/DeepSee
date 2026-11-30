/**
 * Sensors API Routes
 * ===================
 *
 *   POST /api/sensors/ingest  → EventBus mein publish karo
 *   POST /api/sensors/predict → RAM-loaded ML model se instant prediction
 *   GET  /api/sensors/stream  → SSE real-time stream
 *   GET  /api/sensors         → All sensors from DB
 */
import { Router } from "express";
import crypto from "crypto";
import {
  dbQuery,
  dbQueryOne,
  withDbTransaction,
  isPostgresEnabled,
  parseJsonField,
  toBool,
} from "../db/adapter";
import { enqueueOutboxEvent } from "../db/outbox";
import { eventBus, TOPICS, SensorReadingEvent } from "../lib/eventBus";
import { mlWorker } from "../lib/mlWorker";
import { sseManager } from "../lib/sseManager";
import { requireAuth } from "../lib/authMiddleware";
import { deviceAuth, DeviceIdentity } from "../lib/deviceAuth";
import { rateLimit } from "../lib/rateLimit";
import { validate } from "../lib/validate";
import { sensorPredictSchema, sensorIngestSchema, deviceDiagnosticsSchema } from "../lib/validation";
import { recordMlInferenceLatency, recordNotApplicableOutcome } from "../lib/runtimeMetrics";
import { recordDeviceDiagnostics } from "../lib/deviceRegistry";
import { missingMlFeatures } from "../lib/pipeline/sensorConsumer";
import { isSensorPipelineActive, kickOutboxWorker } from "../lib/sensorPipeline";
import { internalServerError } from "../lib/httpErrors";

const router = Router();

// ─── GET /api/sensors — All sensors from database ────────────────────────────
router.get("/", requireAuth, async (req, res) => {
  const status = req.query.status as string;
  const limit = Math.min(Number(req.query.limit) || 200, 1000);

  let query = ***REMOVED***SELECT * FROM sensors WHERE 1=1***REMOVED***;
  const params: any[] = [];
  let idx = 1;

  if (status && status !== "all") {
    query ***REMOVED***= ***REMOVED*** AND status = $${idx***REMOVED******REMOVED***}***REMOVED***;
    params.push(status);
  }

  query ***REMOVED***= ***REMOVED*** ORDER BY updated_at DESC LIMIT $${idx***REMOVED******REMOVED***}***REMOVED***;
  params.push(limit);

  try {
    const rows = await dbQuery<any>(query, params);
    let provenance = new Map<string, any>();
    try {
      const prov = await dbQuery<any>(
        ***REMOVED***SELECT DISTINCT ON (sensor_id)
           sensor_id, source, device_id, recorded_at AS last_at,
           source_origin, acquisition_mode, source_provider, dataset_id,
           observed_at, replayed_at, ml_ready, missing_features
         FROM sensor_readings ORDER BY sensor_id, recorded_at DESC***REMOVED***
      );
      provenance = new Map(prov.map((p) => [p.sensor_id, p]));
    } catch {
      try {
        const prov = await dbQuery<any>(
          ***REMOVED***SELECT sensor_id, source, device_id, MAX(recorded_at) AS last_at
           FROM sensor_readings GROUP BY sensor_id***REMOVED***
        );
        provenance = new Map(prov.map((p) => [p.sensor_id, p]));
      } catch { /* readings table unavailable */ }
    }
    const mapped = rows.map(r => {
      const p = provenance.get(r.id);
      return {
        id: r.id, name: r.name, type: r.type, status: r.status,
        coordinates: { lat: r.lat, lng: r.lng },
        online: toBool(r.online),
        updatedAt: r.updated_at,
        lastReading: parseJsonField(r.last_reading_json, {}),
        ...(p?.source ? { source: p.source } : {}),
        ...(p?.device_id ? { deviceId: p.device_id } : {}),
        ...(p?.last_at ? { lastReadingAt: p.last_at } : {}),
        ...(p?.source_origin ? { sourceOrigin: p.source_origin } : {}),
        ...(p?.acquisition_mode ? { acquisitionMode: p.acquisition_mode } : {}),
        ...(p?.source_provider ? { sourceProvider: p.source_provider } : {}),
        ...(p?.dataset_id ? { datasetId: p.dataset_id } : {}),
        ...(p?.observed_at ? { observedAt: p.observed_at } : {}),
        ...(p?.replayed_at ? { replayedAt: p.replayed_at } : {}),
        ...(p?.ml_ready !== undefined ? { mlReady: toBool(p.ml_ready) } : {}),
        ...(p?.missing_features ? { missingFeatures: parseJsonField(p.missing_features, []) } : {}),
      };
    });
    return res.json({ sensors: mapped, total: mapped.length });
  } catch (err: any) {
    return internalServerError(res, err);
  }
});

// ─── GET /api/sensors/stream — SSE real-time stream ──────────────────────────
router.get("/stream", (req, res) => {
  const clientId = sseManager.addClient(res);
  if (!clientId) {
    return res.status(503).json({
      error: "Live stream at capacity",
      code: "SSE_CAPACITY",
      message: "Too many concurrent live-stream clients. Retry later.",
    });
  }
  req.on("close", () => sseManager.removeClient(clientId));
});

// ─── GET /api/sensors/live — Legacy SSE (backwards compatible) ────────────────
router.get("/live", (req, res) => {
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");

  const sendSensors = async () => {
    try {
      const rows = await dbQuery<any>(
        ***REMOVED***SELECT * FROM sensors WHERE online = TRUE ORDER BY updated_at DESC LIMIT 100***REMOVED***
      );
      const mapped = rows.map(r => ({
        id: r.id, name: r.name, type: r.type, status: r.status,
        coordinates: { lat: r.lat, lng: r.lng },
        online: toBool(r.online),
        updatedAt: r.updated_at,
        lastReading: parseJsonField(r.last_reading_json, {})
      }));
      res.write(***REMOVED***data: ${JSON.stringify(mapped)}\n\n***REMOVED***);
    } catch (err) {
      console.error("[SSE-Legacy] Error:", err);
    }
  };

  void sendSensors();
  const interval = setInterval(() => { void sendSensors(); }, 5000);
  req.on("close", () => clearInterval(interval));
});

// ─── GET /api/sensors/readings/:id — Time-series data for a sensor ────────────
router.get("/readings/:id", requireAuth, async (req, res) => {
  const { id } = req.params;
  const limit = Math.min(Number(req.query.limit) || 100, 1000);

  try {
    const rows = await dbQuery<any>(
      ***REMOVED***SELECT * FROM sensor_readings WHERE sensor_id = $1 ORDER BY recorded_at DESC LIMIT $2***REMOVED***,
      [id, limit]
    );

    return res.json({ sensorId: id, readings: rows.reverse(), total: rows.length });
  } catch (err: any) {
    return internalServerError(res, err);
  }
});

// ─── POST /api/sensors/ingest — MQTT-like sensor data ingestion ───────────────
// ONE endpoint, ONE pipeline. Browser/API clients authenticate via requireAuth
// (source "manual"); hardware devices via deviceAuth (source "hardware").
// Both reach the same handler below — no second ingestion path exists.
function ingestAuth(req: any, res: any, next: any): void {
  if (req.headers["x-device-id"]) {
    void deviceAuth(req, res, next);
    return;
  }
  requireAuth(req, res, next);
}

const ingestIdentityLimiter = rateLimit(
  60,
  60_000,
  "ingest-identity",
  (req: any) => (req.device?.deviceId ? ***REMOVED***device:${req.device.deviceId}***REMOVED*** : ***REMOVED***user:${req.user?.id ?? req.ip ?? "anon"}***REMOVED***)
);

router.post("/ingest", ingestAuth, ingestIdentityLimiter, validate(sensorIngestSchema), async (req, res) => {
  const { sensorId, sensorName, readingId: bodyReadingId, ...readings } = req.body;
  const headerReadingId = String(req.headers["x-idempotency-key"] ?? "").trim() || undefined;
  if (bodyReadingId && headerReadingId && bodyReadingId !== headerReadingId) {
    return res.status(400).json({
      error: "Conflicting readingId in body and X-Idempotency-Key header",
      code: "READING_ID_MISMATCH",
    });
  }
  const readingId = bodyReadingId ?? headerReadingId;
  const device = (req as any).device as DeviceIdentity | undefined;

  if (device && sensorId !== device.sensorId) {
    return res.status(403).json({
      error: "Device not authorised for this sensor",
      code: "SENSOR_SCOPE_DENIED",
      deviceId: device.deviceId,
    });
  }

  const testMode =
    !!device && String(req.headers["x-device-mode"] ?? "").toLowerCase() === "test";
  const source = device ? (testMode ? "hardware_test" : "hardware") : "manual";
  const deviceId = device?.deviceId;
  const missing = missingMlFeatures(readings);

  if (!isSensorPipelineActive()) {
    return res.status(503).json({
      error: "Sensor pipeline unavailable",
      code: "INGEST_UNAVAILABLE",
      message:
        "The sensor pipeline is not running on this instance; the reading was neither stored nor queued.",
    });
  }

  const payloadHash = crypto
    .createHash("sha256")
    .update(
      JSON.stringify({
        sensorId,
        temperature: readings.temperature ?? null,
        ph: readings.ph ?? null,
        salinity: readings.salinity ?? null,
        oxygen: readings.oxygen ?? null,
        turbidity: readings.turbidity ?? null,
      })
    )
    .digest("hex");

  const nowIso = new Date().toISOString();
  const responseBody = {
    status: "queued",
    message: "Sensor data queued for ML processing",
    sensorId,
    source,
    ...(deviceId ? { deviceId } : {}),
    ...(readingId ? { readingId } : {}),
    mlReady: missing.length === 0,
    missingFeatures: missing,
    timestamp: nowIso,
  };

  const event: SensorReadingEvent = {
    sensorId,
    sensorName: sensorName || sensorId,
    temperature: readings.temperature,
    ph: readings.ph,
    salinity: readings.salinity,
    oxygen: readings.oxygen,
    turbidity: readings.turbidity,
    timestamp: nowIso,
    source,
    ...(deviceId ? { deviceId } : {}),
    ...(readingId ? { readingId, payloadHash } : {}),
  };

  const usePg = isPostgresEnabled();

  // Atomic ingestion transaction:
  // 1) Reserve deferred v2 nonce (if present)
  // 2) Reserve ingestion_records (if readingId present)
  // 3) Enqueue outbox_events (when PostgreSQL is enabled)
  try {
    const outcome = await withDbTransaction(async (tx) => {
      if (device?.pendingNonce) {
        const pn = device.pendingNonce;
        await tx.execute("DELETE FROM device_nonces WHERE expires_at < $1", [pn.nowSec - 60]);
        try {
          await tx.execute(
            "INSERT INTO device_nonces (device_id, nonce, created_at, expires_at) VALUES ($1, $2, $3, $4)",
            [pn.deviceId, pn.nonce, pn.nowSec, pn.expiresAt]
          );
        } catch (err: any) {
          if (/UNIQUE|PRIMARY KEY|CONSTRAINT|23505|duplicate key/i.test(err?.message ?? "") || err?.code === "23505") {
            return { kind: "replay" as const };
          }
          throw err;
        }
      }

      if (readingId) {
        const scopeId = deviceId ?? sensorId;
        const inserted = await tx.queryOne<{ reading_id: string }>(
          usePg
            ? ***REMOVED***INSERT INTO ingestion_records
                 (scope_id, reading_id, sensor_id, payload_hash, status, ml_ready, source, payload_json, response_json)
               VALUES ($1, $2, $3, $4, 'queued', $5, $6, $7::jsonb, $8::jsonb)
               ON CONFLICT (scope_id, reading_id) DO NOTHING
               RETURNING reading_id***REMOVED***
            : ***REMOVED***INSERT OR IGNORE INTO ingestion_records
                 (scope_id, reading_id, sensor_id, payload_hash, status, ml_ready, source, payload_json, response_json)
               VALUES ($1, $2, $3, $4, 'queued', $5, $6, $7, $8)***REMOVED***,
          [
            scopeId,
            readingId,
            sensorId,
            payloadHash,
            missing.length === 0,
            source,
            JSON.stringify(event),
            JSON.stringify(responseBody),
          ]
        );

        let wasInserted = Boolean(inserted);
        if (!usePg && !wasInserted) {
          const check = await tx.queryOne<{ payload_hash: string; response_json: any; status: string }>(
            "SELECT payload_hash, response_json, status FROM ingestion_records WHERE scope_id = $1 AND reading_id = $2",
            [scopeId, readingId]
          );
          if (check && check.payload_hash !== payloadHash) {
            return { kind: "conflict" as const };
          }
          // In SQLite INSERT OR IGNORE returns no row; check if we just inserted it by comparing timestamp or response
          if (check && parseJsonField<any>(check.response_json, {}).timestamp === nowIso) {
            wasInserted = true;
          } else if (check) {
            const cached = parseJsonField<any>(check.response_json, responseBody);
            return {
              kind: "duplicate" as const,
              body: { ...cached, status: "duplicate", idempotent: true, persistedStatus: check.status ?? "queued" },
            };
          }
        } else if (usePg && !wasInserted) {
          const existing = await tx.queryOne<{ payload_hash: string; response_json: any; status: string }>(
            "SELECT payload_hash, response_json, status FROM ingestion_records WHERE scope_id = $1 AND reading_id = $2",
            [scopeId, readingId]
          );
          if (existing && existing.payload_hash !== payloadHash) {
            return { kind: "conflict" as const };
          }
          const cached = parseJsonField<any>(existing?.response_json, responseBody);
          return {
            kind: "duplicate" as const,
            body: { ...cached, status: "duplicate", idempotent: true, persistedStatus: existing?.status ?? "queued" },
          };
        }
      }

      if (usePg && tx.rawPgClient) {
        const eventKey = readingId
          ? ***REMOVED***ingest:${deviceId ?? sensorId}:${readingId}***REMOVED***
          : ***REMOVED***ingest:${deviceId ?? sensorId}:${crypto.randomUUID()}***REMOVED***;
        await enqueueOutboxEvent(tx.rawPgClient, {
          eventKey,
          topic: TOPICS.SENSOR_READING,
          scopeId: deviceId ?? sensorId,
          readingId,
          payload: event,
        });
      }

      return { kind: "accepted" as const };
    });

    if (outcome.kind === "replay") {
      return res.status(403).json({
        error: "Replay detected: nonce has already been used",
        code: "REPLAY_DETECTED",
      });
    }
    if (outcome.kind === "conflict") {
      return res.status(409).json({
        error: "Idempotency conflict: readingId already used with a different payload",
        code: "IDEMPOTENCY_CONFLICT",
        readingId,
      });
    }
    if (outcome.kind === "duplicate") {
      return res.status(200).json(outcome.body);
    }
  } catch (err: any) {
    return internalServerError(res, err, "Failed to record ingestion state");
  }

  if (device) {
    console.log(***REMOVED***[Device] ESP32 ${deviceId} authenticated***REMOVED***);
    console.log(
      ***REMOVED***[Device] Telemetry received — temperature=${readings.temperature ?? "n/a"}°C***REMOVED*** ***REMOVED***
      (missing.length > 0 ? " — ML status: waiting_for_features" : " — ML-ready vector")
    );
  }

  if (usePg) {
    kickOutboxWorker();
  } else {
    eventBus.publish<SensorReadingEvent>(TOPICS.SENSOR_READING, event);
  }

  return res.status(202).json(responseBody);
});

// ─── POST /api/sensors/diagnostics — device self-report (Phase 6B) ───────────
// Throttled by the firmware (~1/min). Accepted ***REMOVED*** logged, never persisted as
// readings. Surfaced in System Intelligence exactly as reported.
router.post("/diagnostics", deviceAuth, validate(deviceDiagnosticsSchema), (req, res) => {
  const device = (req as any).device as { deviceId: string };
  const record = recordDeviceDiagnostics(device.deviceId, req.body ?? {});
  console.log(
    ***REMOVED***[Device] Diagnostics from ${device.deviceId} (fw=${record.firmwareVersion ?? "?"}, rssi=${record.wifiRssi ?? "?"})***REMOVED***
  );
  return res.status(202).json({ status: "accepted", deviceId: device.deviceId });
});

// ─── POST /api/sensors/predict — Direct ML prediction (interactive use) ───────
router.post("/predict", requireAuth, validate(sensorPredictSchema), async (req, res) => {
  const data = req.body;

  try {
    const result = await mlWorker.predict({
      temperature: data.temperature,
      ph: data.ph,
      salinity: data.salinity,
      oxygen: data.oxygen,
      turbidity: data.turbidity,
      ...(typeof data.domain === "string" ? { domain: data.domain } : {}),
    });
    if (result.status === "not_applicable" || result.applicability === "MODEL_NOT_APPLICABLE") {
      recordNotApplicableOutcome();
      return res.json({
        isAnomaly: false,
        score: result.score ?? 0,
        status: "not_applicable",
        applicability: "MODEL_NOT_APPLICABLE",
        domain: result.domain ?? "unsupported",
        modelId: result.modelId ?? "none",
        reason: result.reason ?? "Input outside supported model environmental domain",
        latency_ms: result.latency_ms,
      });
    }
    if (result.status !== "success") {
      return res.status(503).json({ error: "ML inference unavailable" });
    }
    recordMlInferenceLatency(result.latency_ms);

    // If anomaly detected → fire drone dispatch via EventBus
    if (result.isAnomaly) {
      try {
        const sensor = await dbQueryOne<any>(
          "SELECT id, name FROM sensors WHERE online = TRUE ORDER BY RANDOM() LIMIT 1"
        );

        const sensorId = sensor?.id ?? "sensor-manual";
        const sensorName = sensor?.name ?? "Manual Detection — AI Center";

        const anomalyEvent = {
          sensorId, sensorName,
          isAnomaly: true,
          score: result.score,
          latency_ms: result.latency_ms,
          reading: {
            sensorId, sensorName,
            temperature: data.temperature, ph: data.ph,
            salinity: data.salinity, oxygen: data.oxygen,
            turbidity: data.turbidity,
            timestamp: new Date().toISOString(),
          },
          timestamp: new Date().toISOString(),
        };

        eventBus.publish(TOPICS.ML_ANOMALY, anomalyEvent);
        console.log(***REMOVED***[Predict] Anomaly from AI Center → EventBus published, drone dispatch triggered***REMOVED***);
      } catch (dispatchErr: any) {
        console.warn("[Predict] Could not trigger drone dispatch:", dispatchErr.message);
      }
    }

    return res.json(result);
  } catch (err) {
    return internalServerError(res, err, "ML prediction failed");
  }
});

// ─── GET /api/sensors/pipeline-stats — Pipeline health & metrics ──────────────
router.get("/pipeline-stats", requireAuth, (req, res) => {
  return res.json({
    mlWorker: {
      ready: mlWorker.isReady(),
      status: mlWorker.isReady() ? "model_in_ram" : "loading",
    },
    eventBus: eventBus.getStats(),
    sse: sseManager.getStats(),
  });
});

export default router;
