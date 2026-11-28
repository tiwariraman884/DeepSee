/**
 * DeepSea Sensor Data Pipeline
 * =============================
 * Orchestrates the three pipeline stages:
 *   1. SensorConsumer     — ingests readings, runs ML, persists, broadcasts
 *   2. DroneDispatcher    — selects and dispatches drones on anomaly
 *   3. InspectionSimulator — runs on-site inspection and streams findings
 *
 * This module is now a thin orchestrator — each stage is independently testable.
 */
import { SensorConsumer } from "./pipeline/sensorConsumer";
import { DroneDispatcher } from "./pipeline/droneDispatcher";
import { InspectionSimulator } from "./pipeline/inspectionSimulator";
import { visionPipeline } from "./vision/pipeline";
import { sseManager } from "./sseManager";
import { eventBus, TOPICS, SensorReadingEvent } from "./eventBus";
import { getDb } from "../db";

let isInitialized = false;
let sensorConsumer: SensorConsumer | null = null;
let droneDispatcher: DroneDispatcher | null = null;
let inspectionSimulator: InspectionSimulator | null = null;

/**
 * Replay any accepted ingestion_records still in 'queued' state (e.g. after an
 * interrupted process restart) so no acknowledged reading is silently lost.
 */
export function recoverQueuedIngestions(): number {
  if (!isSensorPipelineActive()) return 0;
  try {
    const db = getDb();
    const rows = db
      .prepare(
        ***REMOVED***SELECT reading_id, payload_json FROM ingestion_records
         WHERE status = 'queued' AND payload_json IS NOT NULL
         ORDER BY created_at ASC***REMOVED***
      )
      .all() as Array<{ reading_id: string; payload_json: string }>;
    let replayed = 0;
    for (const row of rows) {
      try {
        const event = JSON.parse(row.payload_json) as SensorReadingEvent;
        eventBus.publish<SensorReadingEvent>(TOPICS.SENSOR_READING, event);
        replayed***REMOVED******REMOVED***;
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

  // Stage 1: Consume sensor readings
  sensorConsumer = new SensorConsumer();
  sensorConsumer.start();

  // Stage 2: Dispatch drones on anomaly
  droneDispatcher = new DroneDispatcher();
  droneDispatcher.start();

  // Stage 3: Simulate on-site inspections
  inspectionSimulator = new InspectionSimulator();
  inspectionSimulator.start();

  console.log("[Pipeline] Sensor pipeline active — Consumer → Dispatcher → Inspector");
  recoverQueuedIngestions();
}

/** Get the drone dispatcher instance (for demo scenario checks). */
export function getDroneDispatcher(): DroneDispatcher | null {
  return droneDispatcher;
}

/** Telemetry: is the three-stage pipeline currently initialized and subscribed? */
export function isSensorPipelineActive(): boolean {
  return isInitialized && sensorConsumer !== null && droneDispatcher !== null && inspectionSimulator !== null;
}

/** Test/QA hook: full teardown of the pipeline worker. */
export function shutdownSensorPipelineForTests(): void {
  sensorConsumer?.stop();
  droneDispatcher?.stop();
  inspectionSimulator?.stop();
  sensorConsumer = null;
  droneDispatcher = null;
  inspectionSimulator = null;
  isInitialized = false;
}

/** Test/QA hook: release the single-mission guard. */
export function resetActiveInspectionGuard(): void {
  droneDispatcher?.resetGuard();
}

/**
 * Test-only: reset active mission state and cancel all pending timers
 * across DroneDispatcher and InspectionSimulator. Does NOT shut down the
 * pipeline — just clears mission lifecycle state so the next test starts clean.
 */
export function resetSensorPipelineForTests(): void {
  droneDispatcher?.resetForTests();
  inspectionSimulator?.resetForTests();
  visionPipeline.resetForTests();
}
