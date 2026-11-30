/**
 * DeepSea Sensor Data Pipeline
 * =============================
 * Orchestrates the three pipeline stages:
 *   1. SensorConsumer      — ingests readings, runs ML, persists, broadcasts
 *   2. DroneDispatcher     — selects and dispatches drones on anomaly
 *   3. InspectionSimulator — runs on-site inspection and streams findings
 *
 * When PostgreSQL is enabled (S02-03, S04), accepted readings are durably written to
 * ***REMOVED***outbox_events***REMOVED*** and claimed by a concurrency-safe worker (***REMOVED***FOR UPDATE SKIP LOCKED***REMOVED***)
 * with bounded concurrency, per-event timeout, error classification, and graceful shutdown.
 */
import { SensorConsumer } from "./pipeline/sensorConsumer";
import { DroneDispatcher } from "./pipeline/droneDispatcher";
import { InspectionSimulator } from "./pipeline/inspectionSimulator";
import { visionPipeline } from "./vision/pipeline";
import { eventBus, TOPICS, SensorReadingEvent } from "./eventBus";
import { dbQuery, isPostgresEnabled, parseJsonField } from "../db/adapter";
import {
  claimOutboxBatch,
  classifyOutboxError,
  markOutboxDone,
  markOutboxRetryOrDead,
  PermanentOutboxError,
} from "../db/outbox";

let isInitialized = false;
let sensorConsumer: SensorConsumer | null = null;
let droneDispatcher: DroneDispatcher | null = null;
let inspectionSimulator: InspectionSimulator | null = null;
let outboxTimer: NodeJS.Timeout | null = null;
let outboxDraining = false;
let activeDrainPromise: Promise<number> | null = null;
let inFlightCount = 0;

function getOutboxConfig() {
  return {
    batchSize: Math.max(1, Math.min(100, Number(process.env.OUTBOX_BATCH_SIZE ?? 10) || 10)),
    concurrency: Math.max(1, Math.min(16, Number(process.env.OUTBOX_CONCURRENCY ?? 2) || 2)),
    pollMs: Math.max(50, Number(process.env.OUTBOX_POLL_MS ?? 250) || 250),
    leaseSeconds: Math.max(10, Number(process.env.OUTBOX_LEASE_SECONDS ?? 60) || 60),
    processingTimeoutMs: Math.max(1000, Number(process.env.OUTBOX_PROCESSING_TIMEOUT_MS ?? 15000) || 15000),
  };
}

export function getPipelineBackpressureStats() {
  const cfg = getOutboxConfig();
  return {
    active: isSensorPipelineActive(),
    outboxDraining,
    inFlightCount,
    ...cfg,
  };
}

async function runWithTimeout<T>(promise: Promise<T>, timeoutMs: number, label: string): Promise<T> {
  let timer: NodeJS.Timeout | null = null;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error(***REMOVED***${label} timed out after ${timeoutMs}ms***REMOVED***)), timeoutMs);
        timer.unref?.();
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/**
 * Drain claimable outbox_events in short transactions (locks released before ML)
 * with bounded worker concurrency.
 */
export async function processOutboxOnce(): Promise<number> {
  if (!isInitialized || !sensorConsumer || !isPostgresEnabled()) return 0;
  if (outboxDraining) return activeDrainPromise ?? 0;
  outboxDraining = true;

  const run = async (): Promise<number> => {
    const cfg = getOutboxConfig();
    let processed = 0;

    try {
      while (isInitialized && sensorConsumer) {
        const { claimToken, events } = await claimOutboxBatch(cfg.batchSize, cfg.leaseSeconds);
        if (events.length === 0) break;

        let cursor = 0;
        const workerCount = Math.min(cfg.concurrency, events.length);
        const workers = Array.from({ length: workerCount }, async () => {
          while (isInitialized && sensorConsumer) {
            const idx = cursor***REMOVED******REMOVED***;
            if (idx >= events.length) break;
            const ev = events[idx];
            inFlightCount***REMOVED******REMOVED***;
            try {
              const payload = parseJsonField<SensorReadingEvent>(ev.payload, ev.payload);
              if (!payload || typeof payload.sensorId !== "string" || !payload.sensorId) {
                throw new PermanentOutboxError("Malformed outbox payload: missing sensorId");
              }
              await runWithTimeout(
                sensorConsumer.handleReading(payload, { throwOnMlUnavailable: true }),
                cfg.processingTimeoutMs,
                ***REMOVED***outbox event ${ev.id}***REMOVED***
              );
              await markOutboxDone(ev.id, claimToken);
              processed***REMOVED******REMOVED***;
            } catch (err: any) {
              const errClass = classifyOutboxError(err);
              await markOutboxRetryOrDead(
                ev.id,
                claimToken,
                err?.message ?? "outbox processing error",
                ev.attempts,
                ev.max_attempts,
                errClass
              );
            } finally {
              inFlightCount = Math.max(0, inFlightCount - 1);
            }
          }
        });

        await Promise.all(workers);
      }
    } catch (err: any) {
      if (isInitialized) {
        console.error("[Outbox] Poll error:", err?.message ?? err);
      }
    } finally {
      outboxDraining = false;
      activeDrainPromise = null;
    }
    return processed;
  };

  activeDrainPromise = run();
  return activeDrainPromise;
}

/** Trigger an immediate non-blocking outbox drain after HTTP 202 commit. */
export function kickOutboxWorker(): void {
  if (!isInitialized || !isPostgresEnabled()) return;
  setImmediate(() => {
    void processOutboxOnce();
  });
}

// ─── Retention sweep ──────────────────────────────────────────────────────────
// Prunes sensor_readings older than READINGS_RETENTION_DAYS (default 90).
// Runs once 60 s after startup (so boot noise settles) and then every 24 h.
// unref'd so it never prevents a clean Jest exit.
let retentionTimer: NodeJS.Timeout | null = null;

async function pruneOldReadings(): Promise<void> {
  const days = Math.max(1, Number(process.env.READINGS_RETENTION_DAYS ?? 90) || 90);
  try {
    const result = await dbQuery<{ pruned: number }>(
      isPostgresEnabled()
        ? ***REMOVED***WITH deleted AS (DELETE FROM sensor_readings WHERE recorded_at < NOW() - INTERVAL '1 day' * $1 RETURNING id) SELECT COUNT(*)::int AS pruned FROM deleted***REMOVED***
        : ***REMOVED***SELECT changes() AS pruned FROM (SELECT 1) WHERE (DELETE FROM sensor_readings WHERE recorded_at < datetime('now', '-' || $1 || ' days'))***REMOVED***,
      [days]
    ).catch(() => []);
    const pruned = (result[0] as any)?.pruned ?? 0;
    if (pruned > 0) {
      console.log(***REMOVED***[Retention] Pruned ${pruned} sensor_readings older than ${days} days***REMOVED***);
    }
  } catch (err) {
    console.warn("[Retention] Prune failed:", err instanceof Error ? err.message : String(err));
  }
}

function startRetentionSweep(): void {
  const MS_24H = 24 * 60 * 60 * 1000;
  const initial = setTimeout(() => {
    void pruneOldReadings();
    retentionTimer = setInterval(() => { void pruneOldReadings(); }, MS_24H);
    retentionTimer.unref?.();
  }, 60_000);
  initial.unref?.();
}

/**
 * Replay any accepted ingestion_records still in 'queued' state (SQLite fallback)
 * or drain pending outbox events (PostgreSQL).
 */
export async function recoverQueuedIngestions(): Promise<number> {
  if (!isSensorPipelineActive()) return 0;
  if (isPostgresEnabled()) {
    return processOutboxOnce();
  }
  try {
    const rows = await dbQuery<{ reading_id: string; payload_json: unknown }>(
      ***REMOVED***SELECT reading_id, payload_json FROM ingestion_records
       WHERE status = 'queued' AND payload_json IS NOT NULL
       ORDER BY created_at ASC***REMOVED***
    );
    let replayed = 0;
    for (const row of rows) {
      try {
        const event = parseJsonField<SensorReadingEvent | null>(row.payload_json, null);
        if (event) {
          eventBus.publish<SensorReadingEvent>(TOPICS.SENSOR_READING, event);
          replayed***REMOVED******REMOVED***;
        }
      } catch { /* skip malformed record */ }
    }
    if (replayed > 0) {
      console.log(***REMOVED***[Pipeline] Recovered ${replayed} queued ingestion record(s)***REMOVED***);
    }
    return replayed;
  } catch {
    return 0;
  }
}

export function initSensorPipeline(): void {
  if (isInitialized) return;
  isInitialized = true;

  console.log("[Pipeline] Sensor data pipeline worker starting...");

  sensorConsumer = new SensorConsumer();
  sensorConsumer.start();

  droneDispatcher = new DroneDispatcher();
  droneDispatcher.start();

  inspectionSimulator = new InspectionSimulator();
  inspectionSimulator.start();

  if (isPostgresEnabled()) {
    const { pollMs } = getOutboxConfig();
    outboxTimer = setInterval(() => {
      void processOutboxOnce();
    }, pollMs);
    outboxTimer.unref?.();
    setImmediate(() => {
      void processOutboxOnce();
    });
  } else {
    void recoverQueuedIngestions();
  }

  console.log("[Pipeline] Sensor pipeline active — Consumer → Dispatcher → Inspector");
  startRetentionSweep();
}

export function getDroneDispatcher(): DroneDispatcher | null {
  return droneDispatcher;
}

export function isSensorPipelineActive(): boolean {
  return isInitialized && sensorConsumer !== null && droneDispatcher !== null && inspectionSimulator !== null;
}

export function shutdownSensorPipelineForTests(): void {
  isInitialized = false;
  if (outboxTimer) {
    clearInterval(outboxTimer);
    outboxTimer = null;
  }
  if (retentionTimer) {
    clearInterval(retentionTimer);
    retentionTimer = null;
  }
  sensorConsumer?.stop();
  droneDispatcher?.stop();
  inspectionSimulator?.stop();
  sensorConsumer = null;
  droneDispatcher = null;
  inspectionSimulator = null;
}

export async function shutdownSensorPipelineAsync(): Promise<void> {
  shutdownSensorPipelineForTests();
  if (activeDrainPromise) {
    try {
      await activeDrainPromise;
    } catch { /* ignore */ }
  }
  outboxDraining = false;
  inFlightCount = 0;
}

export function resetActiveInspectionGuard(): void {
  droneDispatcher?.resetGuard();
}

export function resetSensorPipelineForTests(): void {
  droneDispatcher?.resetForTests();
  inspectionSimulator?.resetForTests();
  visionPipeline.resetForTests();
}
