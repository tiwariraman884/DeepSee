/**
 * Sensor Consumer — subscribes to EventBus sensor readings, runs ML inference,
 * persists to SQLite, and broadcasts via SSE.
 *
 * Extracted from the monolithic sensorPipeline.ts for testability and clarity.
 */
import { eventBus, TOPICS, SensorReadingEvent, AnomalyEvent } from "../eventBus";
import { mlWorker } from "../mlWorker";
import {
  recordMlInferenceLatency,
  recordPipelineLatency,
  recordMlOutcome,
  recordMissingFeatureEvent,
  recordNotApplicableOutcome,
} from "../runtimeMetrics";
import { sseManager } from "../sseManager";
import { dbExecute, dbQueryOne } from "../../db/adapter";
import { normalizeProvenance } from "../provenance";
import { logStructured, newSpanId, newTraceId, recordSpan } from "../logger";

/**
 * Features the trained Isolation Forest requires. A reading missing any of
 * these is persisted as telemetry but NEVER fed to the model (Phase 6A:
 * temperature-only hardware must not produce fake anomaly vectors).
 */
export const ML_REQUIRED_FEATURES = ["temperature", "ph", "salinity", "oxygen", "turbidity"] as const;

export function missingMlFeatures(reading: {
  temperature?: unknown; ph?: unknown; salinity?: unknown; oxygen?: unknown; turbidity?: unknown;
}): string[] {
  return (ML_REQUIRED_FEATURES as readonly string[]).filter((f) => {
    const v = (reading as Record<string, unknown>)[f];
    return typeof v !== "number" || !Number.isFinite(v);
  });
}

export interface SensorConsumerOptions {
  onAnomaly?: (event: AnomalyEvent) => void;
  throwOnMlUnavailable?: boolean;
}

export class SensorConsumer {
  private unsubscribe: (() => void) | null = null;

  start(options: SensorConsumerOptions = {}): void {
    this.unsubscribe = eventBus.subscribe<SensorReadingEvent>(
      TOPICS.SENSOR_READING,
      (reading) => {
        void this.handleReading(reading, options);
      }
    );

    console.log("[Pipeline] Sensor consumer started");
  }

  async handleReading(
    reading: SensorReadingEvent,
    options: SensorConsumerOptions = {}
  ): Promise<void> {
    const t0 = Date.now();
    try {
      const missing = missingMlFeatures(reading);
      const origin = reading.provenance?.sourceOrigin ?? reading.source ?? "unknown";
      if (missing.length > 0) {
        recordMissingFeatureEvent(origin);
        await this.persistReading(reading);
        sseManager.broadcast("sensor_update", {
          sensorId: reading.sensorId,
          sensorName: reading.sensorName,
          reading,
          isAnomaly: false,
          mlReady: false,
          missingFeatures: missing,
          source: reading.source ?? null,
          deviceId: reading.deviceId ?? null,
          latency_ms: Date.now() - t0,
          ts: reading.timestamp,
        });
        console.log(
          ***REMOVED***[Pipeline] Telemetry from ${reading.sensorName} persisted (source=${reading.source ?? "unknown"}) — ML waiting for features: ${missing.join(", ")}***REMOVED***
        );
        return;
      }

      const trustedSensor = await dbQueryOne<{ id: string }>(
        "SELECT id FROM sensors WHERE id = $1",
        [reading.sensorId]
      );
      const mlResult = await mlWorker.predict({
        temperature: reading.temperature ?? 3.5,
        ph: reading.ph ?? 8.1,
        salinity: reading.salinity ?? 34.5,
        oxygen: reading.oxygen ?? 5.0,
        turbidity: reading.turbidity ?? 0.5,
        stationId: trustedSensor?.id ?? reading.sensorId,
        ...(reading.source ? { source: reading.source } : {}),
        ...((reading as any).provider ? { provider: (reading as any).provider } : {}),
      });

      if (mlResult.status === "not_applicable" || mlResult.applicability === "MODEL_NOT_APPLICABLE") {
        recordNotApplicableOutcome();
        await this.persistReading(reading);
        sseManager.broadcast("sensor_update", {
          sensorId: reading.sensorId, sensorName: reading.sensorName, reading,
          mlReady: false, modelStatus: "not_applicable",
          applicability: "MODEL_NOT_APPLICABLE",
          domain: mlResult.domain ?? "unsupported",
          reason: mlResult.reason ?? "Input outside supported model environmental domain",
          source: reading.source ?? null,
          deviceId: reading.deviceId ?? null,
          ts: reading.timestamp,
        });
        return;
      }

      if (mlResult.status !== "success") {
        recordMlOutcome({ success: false, sourceOrigin: origin });
        await this.persistReading(reading);
        sseManager.broadcast("sensor_update", {
          sensorId: reading.sensorId, sensorName: reading.sensorName, reading,
          mlReady: false, modelStatus: "unavailable",
          source: reading.source ?? null,
          deviceId: reading.deviceId ?? null,
          ts: reading.timestamp,
        });
        console.warn("[Pipeline] ML inference unavailable; telemetry stored without verdict");
        if (options.throwOnMlUnavailable) {
          throw new Error("ML inference unavailable — outbox retry scheduled");
        }
        return;
      }

      const totalMs = Date.now() - t0;

      recordMlOutcome({ success: true, score: mlResult.score, sourceOrigin: origin });
      recordMlInferenceLatency(mlResult.latency_ms);
      recordPipelineLatency(totalMs);

      const isNew = await this.persistReading(reading);
      if (!isNew) {
        // Retry recovery: if telemetry was already persisted on an earlier interrupted
        // attempt, still complete missing downstream alert/dispatch if anomaly occurred.
        if (!mlResult.isAnomaly || !reading.readingId) return;
        const existingAlert = await dbQueryOne<{ id: string }>(
          ***REMOVED***SELECT id FROM alerts WHERE source_reading_id = $1***REMOVED***,
          [reading.readingId]
        );
        if (existingAlert) return;
      }

      sseManager.broadcast("sensor_update", {
        sensorId: reading.sensorId,
        sensorName: reading.sensorName,
        reading,
        isAnomaly: mlResult.isAnomaly,
        mlReady: true,
        missingFeatures: [],
        source: reading.source ?? null,
        deviceId: reading.deviceId ?? null,
        mlScore: mlResult.score,
        latency_ms: totalMs,
        ts: reading.timestamp,
      });

      if (mlResult.isAnomaly) {
        const anomalyEvent: AnomalyEvent = {
          sensorId: reading.sensorId,
          sensorName: reading.sensorName,
          isAnomaly: true,
          score: mlResult.score,
          latency_ms: mlResult.latency_ms,
          reading,
          timestamp: reading.timestamp,
        };

        eventBus.publish<AnomalyEvent>(TOPICS.ML_ANOMALY, anomalyEvent);
        await this.persistAlert(reading, mlResult);
        this.broadcastAnomaly(reading, mlResult);

        options.onAnomaly?.(anomalyEvent);

        console.log(
          ***REMOVED***[Pipeline] ANOMALY on ${reading.sensorName} — score=${mlResult.score.toFixed(3)}, total=${totalMs}ms***REMOVED***
        );
      }
    } catch (err: any) {
      console.error("[Pipeline] Worker error:", err.message);
      throw err;
    }
  }

  stop(): void {
    this.unsubscribe?.();
    this.unsubscribe = null;
  }

  private async persistReading(reading: SensorReadingEvent): Promise<boolean> {
    const missing = missingMlFeatures(reading);
    const prov = reading.provenance ?? normalizeProvenance({
      sensorId: reading.sensorId,
      source: reading.source,
      deviceId: reading.deviceId,
      readingId: reading.readingId,
      observedAt: reading.timestamp,
      qualityFlags: {
        mlReady: missing.length === 0,
        missingFeatures: missing,
      },
    });

    try {
      await dbExecute(
        ***REMOVED***INSERT INTO sensor_readings (
           sensor_id, ph, temp, salinity, oxygen, turbidity, recorded_at,
           source, device_id, reading_id, payload_hash,
           source_origin, acquisition_mode, source_provider, dataset_id, dataset_version,
           scenario_id, replay_session_id, observed_at, replayed_at, ingested_at,
           lat, lng, depth_m, unit_system, quality_flags, schema_version,
           ml_ready, missing_features
         )
         VALUES (
           $1, $2, $3, $4, $5, $6, $7,
           $8, $9, $10, $11,
           $12, $13, $14, $15, $16,
           $17, $18, $19, $20, $21,
           $22, $23, $24, $25, $26, $27,
           $28, $29
         )***REMOVED***,
        [
          reading.sensorId,
          reading.ph ?? null,
          reading.temperature ?? null,
          reading.salinity ?? null,
          reading.oxygen ?? null,
          reading.turbidity ?? null,
          reading.timestamp,
          reading.source ?? prov.legacySource,
          reading.deviceId ?? null,
          reading.readingId ?? null,
          reading.payloadHash ?? null,
          prov.sourceOrigin,
          prov.acquisitionMode,
          prov.sourceProvider,
          prov.datasetId,
          prov.datasetVersion,
          prov.scenarioId,
          prov.replaySessionId,
          prov.observedAt,
          prov.replayedAt,
          prov.ingestedAt,
          prov.lat,
          prov.lng,
          prov.depthM,
          prov.unitSystem,
          prov.qualityFlags,
          prov.schemaVersion,
          prov.qualityFlags.mlReady,
          prov.qualityFlags.missingFeatures,
        ]
      );

      if (reading.readingId) {
        try {
          const scopeId = reading.deviceId ?? reading.sensorId;
          await dbExecute(
            "UPDATE ingestion_records SET status = 'persisted' WHERE scope_id = $1 AND reading_id = $2",
            [scopeId, reading.readingId]
          );
        } catch { /* non-fatal */ }
      }

      await dbExecute(
        ***REMOVED***UPDATE sensors SET last_reading_json = $1, updated_at = $2 WHERE id = $3***REMOVED***,
        [
          JSON.stringify({
            ph: reading.ph,
            temp: reading.temperature,
            salinity: reading.salinity,
            oxygen: reading.oxygen,
            turbidity: reading.turbidity,
          }),
          reading.timestamp,
          reading.sensorId,
        ]
      );

      if (reading.source === "hardware") {
        try {
          await dbExecute(***REMOVED***UPDATE sensors SET online = TRUE WHERE id = $1***REMOVED***, [reading.sensorId]);
        } catch { /* ignore */ }
      }
      return true;
    } catch (dbErr: any) {
      const msg = dbErr?.message ?? "";
      if (msg.includes("idx_sr_scope_reading") || dbErr?.code === "23505") {
        if (reading.readingId) {
          try {
            const scopeId = reading.deviceId ?? reading.sensorId;
            await dbExecute(
              "UPDATE ingestion_records SET status = 'persisted' WHERE scope_id = $1 AND reading_id = $2",
              [scopeId, reading.readingId]
            );
          } catch { /* non-fatal */ }
        }
        return false;
      }
      if (!msg.includes("FOREIGN KEY") && dbErr?.code !== "23503") {
        console.error("[Pipeline] DB error:", msg);
      }
      return true;
    }
  }

  private async persistAlert(reading: SensorReadingEvent, _mlResult: { score: number }): Promise<void> {
    const alertId = ***REMOVED***alert-${Date.now()}-${Math.random().toString(36).slice(2, 7)}***REMOVED***;
    try {
      await dbExecute(
        ***REMOVED***INSERT INTO alerts (id, type, message, location, timestamp, read, resolved, category, source_reading_id)
         VALUES ($1, $2, $3, $4, $5, FALSE, FALSE, $6, $7)
         ON CONFLICT DO NOTHING***REMOVED***,
        [
          alertId,
          "critical",
          ***REMOVED***AI Anomaly Detected — pH ${reading.ph?.toFixed(2)}, Turbidity ${reading.turbidity?.toFixed(1)} NTU***REMOVED***,
          reading.sensorName,
          reading.timestamp,
          "pollution",
          reading.readingId ?? null,
        ]
      );
    } catch { /* ignore */ }
  }

  private broadcastAnomaly(
    reading: SensorReadingEvent,
    mlResult: { score: number; latency_ms: number }
  ): void {
    const corrId = reading.readingId ?? reading.sensorId;
    recordSpan({
      traceId: newTraceId(),
      spanId: newSpanId(),
      name: "outbox.ml_anomaly_broadcast",
      service: "deepsea-worker",
      correlationId: corrId,
      startedAt: new Date().toISOString(),
      durationMs: Math.round(mlResult.latency_ms ?? 0),
      status: "ok",
      attributes: { sensorId: reading.sensorId, score: mlResult.score, readingId: reading.readingId ?? null },
    });
    logStructured("info", "pipeline.anomaly_broadcast", {
      correlationId: corrId,
      sensorId: reading.sensorId,
      readingId: reading.readingId ?? null,
      latencyMs: mlResult.latency_ms,
    });
    sseManager.broadcast("anomaly_alert", {
      id: ***REMOVED***alert-${Date.now()}***REMOVED***,
      sensorId: reading.sensorId,
      sensorName: reading.sensorName,
      type: "critical",
      message: ***REMOVED***CHEMICAL SPILL DETECTED — ${reading.sensorName}***REMOVED***,
      detail: ***REMOVED***pH=${reading.ph?.toFixed(2)}, O₂=${reading.oxygen?.toFixed(1)} mg/L, Turbidity=${reading.turbidity?.toFixed(1)} NTU***REMOVED***,
      score: mlResult.score,
      latency_ms: mlResult.latency_ms,
      timestamp: reading.timestamp,
    });
  }
}
