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
import { getDb } from "../db";
import { eventBus, TOPICS, SensorReadingEvent } from "../lib/eventBus";
import { mlWorker } from "../lib/mlWorker";
import { sseManager } from "../lib/sseManager";
import { requireAuth } from "../lib/authMiddleware";
import { validate } from "../lib/validate";
import { sensorPredictSchema, sensorIngestSchema } from "../lib/validation";

const router = Router();

// ─── GET /api/sensors — All sensors from database ────────────────────────────
router.get("/", requireAuth, (req, res) => {
  const status = req.query.status as string;
  const limit = Math.min(Number(req.query.limit) || 200, 1000);

  let query = ***REMOVED***SELECT * FROM sensors WHERE 1=1***REMOVED***;
  const params: any[] = [];

  if (status && status !== "all") {
    query ***REMOVED***= ***REMOVED*** AND status = ?***REMOVED***;
    params.push(status);
  }

  query ***REMOVED***= ***REMOVED*** ORDER BY updated_at DESC LIMIT ?***REMOVED***;
  params.push(limit);

  try {
    const db = getDb();
    const rows = db.prepare(query).all(...params) as any[];
    const mapped = rows.map(r => ({
      id: r.id, name: r.name, type: r.type, status: r.status,
      coordinates: { lat: r.lat, lng: r.lng },
      online: r.online === 1,
      updatedAt: r.updated_at,
      lastReading: r.last_reading_json ? JSON.parse(r.last_reading_json) : {}
    }));
    return res.json({ sensors: mapped, total: mapped.length });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ─── GET /api/sensors/stream — SSE real-time stream ──────────────────────────
router.get("/stream", requireAuth, (req, res) => {
  const clientId = sseManager.addClient(res);
  req.on("close", () => sseManager.removeClient(clientId));
});

// ─── GET /api/sensors/live — Legacy SSE (backwards compatible) ────────────────
router.get("/live", requireAuth, (req, res) => {
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");

  const sendSensors = () => {
    try {
      const db = getDb();
      const rows = db.prepare(***REMOVED***SELECT * FROM sensors WHERE online=1 ORDER BY updated_at DESC LIMIT 100***REMOVED***).all() as any[];
      const mapped = rows.map(r => ({
        id: r.id, name: r.name, type: r.type, status: r.status,
        coordinates: { lat: r.lat, lng: r.lng },
        online: r.online === 1,
        updatedAt: r.updated_at,
        lastReading: r.last_reading_json ? JSON.parse(r.last_reading_json) : {}
      }));
      res.write(***REMOVED***data: ${JSON.stringify(mapped)}\n\n***REMOVED***);
    } catch (err) {
      console.error("[SSE-Legacy] Error:", err);
    }
  };

  sendSensors();
  const interval = setInterval(sendSensors, 5000);
  req.on("close", () => clearInterval(interval));
});

// ─── GET /api/sensors/readings/:id — Time-series data for a sensor ────────────
router.get("/readings/:id", requireAuth, (req, res) => {
  const { id } = req.params;
  const limit = Math.min(Number(req.query.limit) || 100, 1000);

  try {
    const db = getDb();
    const rows = db.prepare(
      ***REMOVED***SELECT * FROM sensor_readings WHERE sensor_id = ? ORDER BY recorded_at DESC LIMIT ?***REMOVED***
    ).all(id, limit) as any[];

    return res.json({ sensorId: id, readings: rows.reverse(), total: rows.length });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ─── POST /api/sensors/ingest — MQTT-like sensor data ingestion ───────────────
router.post("/ingest", requireAuth, validate(sensorIngestSchema), (req, res) => {
  const { sensorId, sensorName, ...readings } = req.body;

  const event: SensorReadingEvent = {
    sensorId,
    sensorName: sensorName || sensorId,
    temperature: readings.temperature,
    ph: readings.ph,
    salinity: readings.salinity,
    oxygen: readings.oxygen,
    turbidity: readings.turbidity,
    timestamp: new Date().toISOString(),
  };

  eventBus.publish<SensorReadingEvent>(TOPICS.SENSOR_READING, event);

  return res.status(202).json({
    status: "queued",
    message: "Sensor data queued for ML processing",
    sensorId,
    timestamp: event.timestamp,
  });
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
    });

    // If anomaly detected → fire drone dispatch via EventBus
    if (result.isAnomaly) {
      try {
        const db = getDb();
        const sensor = db.prepare(
          "SELECT id, name FROM sensors WHERE online = 1 ORDER BY RANDOM() LIMIT 1"
        ).get() as any;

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
  } catch (err: any) {
    return res.status(500).json({ error: "ML prediction failed", detail: err.message });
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
