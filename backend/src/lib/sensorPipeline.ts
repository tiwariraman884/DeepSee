/**
 * DeepSea Sensor Data Pipeline
 * =============================
 * Orchestrates the three pipeline stages:
 *   1. SensorConsumer     — ingests readings, runs ML, persists, broadcasts
 *   2. DroneDispatcher    — selects and dispatches drones on anomaly
 *   3. InspectionSimulator — runs on-site inspection and streams findings
 *
 * When PostgreSQL is enabled (S02-03), accepted readings are durably written to
 * ***REMOVED***outbox_events***REMOVED*** and claimed by a concurrency-safe worker (***REMOVED***FOR UPDATE SKIP LOCKED***REMOVED***)
 * rather than relying solely on the in-memory EventBus.
 */
import { SensorConsumer } from "./pipeline/sensorConsumer";
import { DroneDispatcher } from "./pipeline/droneDispatcher";
import { InspectionSimulator } from "./pipeline/inspectionSimulator";
import { visionPipeline } from "./vision/pipeline";
import { eventBus, TOPICS, SensorReadingEvent } from "./eventBus";
import { dbQuery, isPostgresEnabled, parseJsonField } from "../db/adapter";
import {
  claimOutboxBatch,
  markOutboxDone,
  markOutboxRetryOrDead,
} from "../db/outbox";

let isInitialized = false;
let sensorConsumer: SensorConsumer | null = null;
let droneDispatcher: DroneDispatcher | null = null;
let inspectionSimulator: InspectionSimulator | null = null;
let outboxTimer: NodeJS.Timeout | null = null;
let outboxDraining = false;

/**
 * Drain claimable outbox_events in short transactions (locks released before ML).
 */
export async function processOutboxOnce(): Promise<number> {
  if (!isInitialized || !sensorConsumer || !isPostgresEnabled()) return 0;
  if (outboxDraining) return 0;
  outboxDraining = true;
  let processed = 0;

  try {
    while (isInitialized && sensorConsumer) {
      const { claimToken, events } = await claimOutboxBatch(10, 60);
      if (events.length === 0) break;

      for (const ev of events) {
        if (!isInitialized || !sensorConsumer) break;
        try {
          const payload = parseJsonField<SensorReadingEvent>(ev.payload, ev.payload);
          await sensorConsumer.handleReading(payload);
          await markOutboxDone(ev.id, claimToken);
          processed***REMOVED******REMOVED***;
        } catch (err: any) {
          await markOutboxRetryOrDead(
            ev.id,
            claimToken,
            err?.message ?? "outbox processing error",
            ev.attempts,
            ev.max_attempts
          );
        }
      }
    }
  } catch (err: any) {
    console.error("[Outbox] Poll error:", err?.message ?? err);
  } finally {
    outboxDraining = false;
  }
  return processed;
}

/** Trigger an immediate non-blocking outbox drain after HTTP 202 commit. */
export function kickOutboxWorker(): void {
  if (!isInitialized || !isPostgresEnabled()) return;
  setImmediate(() => {
    void processOutboxOnce();
  });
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
    const pollMs = Math.max(50, Number(process.env.OUTBOX_POLL_MS ?? 250) || 250);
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
}

export function getDroneDispatcher(): DroneDispatcher | null {
  return droneDispatcher;
}

export function isSensorPipelineActive(): boolean {
  return isInitialized && sensorConsumer !== null && droneDispatcher !== null && inspectionSimulator !== null;
}

export function shutdownSensorPipelineForTests(): void {
  if (outboxTimer) {
    clearInterval(outboxTimer);
    outboxTimer = null;
  }
  outboxDraining = false;
  sensorConsumer?.stop();
  droneDispatcher?.stop();
  inspectionSimulator?.stop();
  sensorConsumer = null;
  droneDispatcher = null;
  inspectionSimulator = null;
  isInitialized = false;
}

export function resetActiveInspectionGuard(): void {
  droneDispatcher?.resetGuard();
}

export function resetSensorPipelineForTests(): void {
  droneDispatcher?.resetForTests();
  inspectionSimulator?.resetForTests();
  visionPipeline.resetForTests();
}
