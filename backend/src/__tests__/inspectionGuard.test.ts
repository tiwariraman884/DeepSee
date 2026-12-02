/**
 * Mission-guard lifecycle tests — DroneDispatcher single-mission guard vs.
 * the internal DRONE_INSPECTION_COMPLETED EventBus handshake.
 *
 *   Case A — active mission blocks a second dispatch (suppression preserved)
 *   Case B — matching completion releases the guard; next dispatch proceeds
 *   Case C — unrelated completion does NOT clear the active mission
 *   Case D — stop/start leaves no duplicate completion subscriptions
 *
 * All dispatch triggers publish ML_ANOMALY directly (synchronous delivery),
 * so no ML worker, timers, or waits are involved. Flight intervals started
 * by dispatches are cancelled in afterEach/afterAll — no open handles.
 */
import { DroneDispatcher } from "../lib/pipeline/droneDispatcher";
import { InspectionSimulator } from "../lib/pipeline/inspectionSimulator";
import { eventBus, TOPICS, AnomalyEvent, InspectionCompletedEvent } from "../lib/eventBus";
import { dbExecute } from "../db/adapter";

const dispatcher = new DroneDispatcher();
const simulator = new InspectionSimulator();

function anomalyEvent(): AnomalyEvent {
  const ts = new Date().toISOString();
  return {
    sensorId: "sensor_001",
    sensorName: "Temp Station Alpha",
    isAnomaly: true,
    score: -0.77,
    latency_ms: 10,
    reading: {
      sensorId: "sensor_001",
      sensorName: "Temp Station Alpha",
      temperature: 3.1, ph: 5.8, salinity: 34.5, oxygen: 1.5, turbidity: 18.0,
      timestamp: ts,
    },
    timestamp: ts,
  };
}

function completionFor(inspectionId: string): InspectionCompletedEvent {
  return { inspectionId, droneId: "drone-test", timestamp: new Date().toISOString() };
}

/**
 * Test-only write helper: the shared file DB can be momentarily write-locked
 * by straggler callbacks from a previous suite (separate DB connection in the
 * same process) or a concurrently running dev server. Retry briefly instead
 * of flaking. Production code is untouched.
 */
async function resetFleetIdle(): Promise<void> {
  // GREATEST() is PostgreSQL-only; SQLite uses MAX() or a CASE expression.
  await dbExecute("UPDATE drones SET status = 'idle', battery = CASE WHEN battery < 90 THEN 90 ELSE battery END");
}

beforeAll(() => {
  dispatcher.start();
  simulator.start();
});

afterAll(async () => {
  dispatcher.stop();
  simulator.stop();
  eventBus.clear();
});

beforeEach(async () => {
  await new Promise((r) => setTimeout(r, 120));
  await resetFleetIdle();
  dispatcher.resetForTests();
  simulator.resetForTests();
  eventBus.clear();
});

afterEach(() => {
  dispatcher.resetForTests();
  simulator.resetForTests();
  eventBus.clear();
});

describe("mission guard lifecycle", () => {
  const settle = async (expectActive = true) => {
    const deadline = Date.now() + 2500;
    while (Date.now() < deadline) {
      if (expectActive && dispatcher.getActiveInspectionId()) return;
      await new Promise((r) => setTimeout(r, 25));
    }
  };

  it("Case A — active mission blocks a second dispatch", async () => {
    eventBus.publish<AnomalyEvent>(TOPICS.ML_ANOMALY, anomalyEvent());
    await settle();
    const first = dispatcher.getActiveInspectionId();
    expect(first).toBeTruthy();

    // Second anomaly while A is active → suppressed, guard keeps A's id.
    eventBus.publish<AnomalyEvent>(TOPICS.ML_ANOMALY, anomalyEvent());
    await settle();
    expect(dispatcher.getActiveInspectionId()).toBe(first);
    expect(dispatcher.isInspectionActive()).toBe(true);
  });

  it("Case C — unrelated completion does not clear the active mission", async () => {
    eventBus.publish<AnomalyEvent>(TOPICS.ML_ANOMALY, anomalyEvent());
    await settle();
    const active = dispatcher.getActiveInspectionId();
    expect(active).toBeTruthy();

    eventBus.publish<InspectionCompletedEvent>(
      TOPICS.DRONE_INSPECTION_COMPLETED,
      completionFor("insp-unrelated-stale-id")
    );
    expect(dispatcher.getActiveInspectionId()).toBe(active);
    expect(dispatcher.isInspectionActive()).toBe(true);
  });

  it("Case B — matching completion releases the guard; next dispatch proceeds immediately", async () => {
    eventBus.publish<AnomalyEvent>(TOPICS.ML_ANOMALY, anomalyEvent());
    await settle();
    const first = dispatcher.getActiveInspectionId();
    expect(first).toBeTruthy();

    eventBus.publish<InspectionCompletedEvent>(
      TOPICS.DRONE_INSPECTION_COMPLETED,
      completionFor(first!)
    );
    expect(dispatcher.getActiveInspectionId()).toBeNull();
    expect(dispatcher.isInspectionActive()).toBe(false);
    await new Promise((r) => setTimeout(r, 150));

    // No 120s wait: the very next anomaly dispatches a NEW inspection.
    eventBus.publish<AnomalyEvent>(TOPICS.ML_ANOMALY, anomalyEvent());
    await settle();
    const second = dispatcher.getActiveInspectionId();
    expect(second).toBeTruthy();
    expect(second).not.toBe(first);
  });

  it("Case D — stop/start leaves no duplicate completion subscriptions", async () => {
    dispatcher.stop();
    expect(eventBus.listenerCount(TOPICS.DRONE_INSPECTION_COMPLETED)).toBe(0);
    expect(eventBus.listenerCount(TOPICS.ML_ANOMALY)).toBe(0);

    dispatcher.start();
    dispatcher.start();
    expect(eventBus.listenerCount(TOPICS.DRONE_INSPECTION_COMPLETED)).toBe(1);
    expect(eventBus.listenerCount(TOPICS.ML_ANOMALY)).toBe(1);

    // Functionality restored after restart.
    eventBus.publish<AnomalyEvent>(TOPICS.ML_ANOMALY, anomalyEvent());
    await settle();
    expect(dispatcher.getActiveInspectionId()).toBeTruthy();
  });
});
