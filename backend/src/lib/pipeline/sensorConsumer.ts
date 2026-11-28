/**
 * Sensor Consumer — subscribes to EventBus sensor readings, runs ML inference,
 * persists to SQLite, and broadcasts via SSE.
 *
 * Extracted from the monolithic sensorPipeline.ts for testability and clarity.
 */
import { eventBus, TOPICS, SensorReadingEvent, AnomalyEvent } from "../eventBus";
import { mlWorker } from "../mlWorker";
import { recordMlInferenceLatency, recordPipelineLatency } from "../runtimeMetrics";
import { sseManager } from "../sseManager";
import { getDb } from "../../db";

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
}

export class SensorConsumer {
  private unsubscribe: (() => void) | null = null;

  start(options: SensorConsumerOptions = {}): void {
    this.unsubscribe = eventBus.subscribe<SensorReadingEvent>(
      TOPICS.SENSOR_READING,
      async (reading) => {
        const t0 = Date.now();
        try {
          // Phase 6A honesty gate: incomplete physical vectors (e.g.
          // temperature-only ESP32 telemetry) are persisted and streamed as
          // telemetry but NEVER enter the Isolation Forest. No defaults, no
          // substitution — missing features are reported, not fabricated.
          const missing = missingMlFeatures(reading);
          if (missing.length > 0) {
            this.persistReading(reading);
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

          const mlResult = await mlWorker.predict({
            temperature: reading.temperature ?? 3.5,
            ph: reading.ph ?? 8.1,
            salinity: reading.salinity ?? 34.5,
            oxygen: reading.oxygen ?? 5.0,
            turbidity: reading.turbidity ?? 0.5,
          });

          // A failed inference is not evidence of normal water conditions.
          if (mlResult.status !== "success") {
            this.persistReading(reading);
            sseManager.broadcast("sensor_update", {
              sensorId: reading.sensorId, sensorName: reading.sensorName, reading,
              mlReady: false, modelStatus: "unavailable",
              source: reading.source ?? null,
              deviceId: reading.deviceId ?? null,
              ts: reading.timestamp,
            });
            console.warn("[Pipeline] ML inference unavailable; telemetry stored without verdict");
            return;
          }

          const totalMs = Date.now() - t0;

          // Runtime telemetry (bounded, in-memory): model round-trip vs.
          // end-to-end pipeline pass are tracked as separate series.
          recordMlInferenceLatency(mlResult.latency_ms);
          recordPipelineLatency(totalMs);

          // Persist to SQLite
          const isNew = this.persistReading(reading);
          if (!isNew) {
            return;
          }

          // Broadcast sensor update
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

          // Handle anomaly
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
            this.persistAlert(reading, mlResult);
            this.broadcastAnomaly(reading, mlResult);

            options.onAnomaly?.(anomalyEvent);

            console.log(
              ***REMOVED***[Pipeline] ANOMALY on ${reading.sensorName} — score=${mlResult.score.toFixed(3)}, total=${totalMs}ms***REMOVED***
            );
          }
        } catch (err: any) {
          console.error("[Pipeline] Worker error:", err.message);
        }
      }
    );

    console.log("[Pipeline] Sensor consumer started");
  }

  stop(): void {
    this.unsubscribe?.();
    this.unsubscribe = null;
  }

  private persistReading(reading: SensorReadingEvent): boolean {
    try {
      const db = getDb();
      db.prepare(
        ***REMOVED***INSERT INTO sensor_readings (sensor_id, ph, temp, salinity, oxygen, turbidity, recorded_at, source, device_id, reading_id, payload_hash)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)***REMOVED***
      ).run(
        reading.sensorId,
        reading.ph ?? null,
        reading.temperature ?? null,
        reading.salinity ?? null,
        reading.oxygen ?? null,
        reading.turbidity ?? null,
        reading.timestamp,
        reading.source ?? null,
        reading.deviceId ?? null,
        reading.readingId ?? null,
        reading.payloadHash ?? null
      );

      if (reading.readingId) {
        try {
          const scopeId = reading.deviceId ?? reading.sensorId;
          db.prepare(
            "UPDATE ingestion_records SET status = 'persisted' WHERE scope_id = ? AND reading_id = ?"
          ).run(scopeId, reading.readingId);
        } catch { /* non-fatal */ }
      }

      db.prepare(
        ***REMOVED***UPDATE sensors SET last_reading_json = ?, updated_at = ? WHERE id = ?***REMOVED***
      ).run(
        JSON.stringify({
          ph: reading.ph,
          temp: reading.temperature,
          salinity: reading.salinity,
          oxygen: reading.oxygen,
          turbidity: reading.turbidity,
        }),
        reading.timestamp,
        reading.sensorId
      );

      // Hardware heartbeat: fresh device telemetry marks the sensor online.
      // Simulated/manual ingests leave the stored flag untouched.
      if (reading.source === "hardware") {
        try {
          db.prepare(***REMOVED***UPDATE sensors SET online = 1 WHERE id = ?***REMOVED***).run(reading.sensorId);
        } catch { /* ignore */ }
      }
      return true;
    } catch (dbErr: any) {
      const msg = dbErr?.message ?? "";
      if (msg.includes("idx_sr_scope_reading")) {
        if (reading.readingId) {
          try {
            const scopeId = reading.deviceId ?? reading.sensorId;
            getDb()
              .prepare("UPDATE ingestion_records SET status = 'persisted' WHERE scope_id = ? AND reading_id = ?")
              .run(scopeId, reading.readingId);
          } catch { /* non-fatal */ }
        }
        return false;
      }
      if (!msg.includes("FOREIGN KEY")) {
        console.error("[Pipeline] DB error:", msg);
      }
      return true;
    }
  }

  /**
   * Best-effort anomaly notification. The authoritative, id-linked alert for a
   * dispatch is written by DroneDispatcher.dispatchDrone — this row is the
   * notification-only copy and may be dropped (FK / stale-sensor cases) without
   * breaking the incident record, which is why a failed insert is swallowed.
   */
  private persistAlert(reading: SensorReadingEvent, mlResult: { score: number }): void {
    const alertId = ***REMOVED***alert-${Date.now()}-${Math.random().toString(36).slice(2, 7)}***REMOVED***;
    try {
      const db = getDb();
      db.prepare(
        ***REMOVED***INSERT INTO alerts (id, type, message, location, timestamp, read, resolved, category)
         VALUES (?, ?, ?, ?, ?, 0, 0, ?)***REMOVED***
      ).run(
        alertId,
        "critical",
        ***REMOVED***AI Anomaly Detected — pH ${reading.ph?.toFixed(2)}, Turbidity ${reading.turbidity?.toFixed(1)} NTU***REMOVED***,
        reading.sensorName,
        reading.timestamp,
        "pollution"
      );
    } catch { /* ignore */ }
  }

  private broadcastAnomaly(
    reading: SensorReadingEvent,
    mlResult: { score: number; latency_ms: number }
  ): void {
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
