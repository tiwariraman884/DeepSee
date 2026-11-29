/**
 * S04 — Durable Event Processing, Concurrency, Retries, Crash Recovery & Idempotency Tests
 */
import request from "supertest";
import express from "express";
import cookieParser from "cookie-parser";
import systemRoutes from "../routes/system";
import { isPostgresEnabled, dbExecute, dbQueryOne } from "../db/adapter";
import { withPgTransaction, pgExecute, pgQueryOne } from "../db/pg";
import {
  enqueueOutboxEvent,
  claimOutboxBatch,
  renewOutboxLease,
  markOutboxDone,
  markOutboxRetryOrDead,
  redriveDeadOutboxEvent,
  getOutboxStats,
  classifyOutboxError,
  PermanentOutboxError,
  computeBackoffSeconds,
} from "../db/outbox";
import { SensorConsumer } from "../lib/pipeline/sensorConsumer";
import {
  initSensorPipeline,
  processOutboxOnce,
  shutdownSensorPipelineAsync,
  getPipelineBackpressureStats,
} from "../lib/sensorPipeline";
import { mlWorker } from "../lib/mlWorker";
import { eventBus } from "../lib/eventBus";

const app = express();
app.use(express.json());
app.use(cookieParser());
app.use("/api/system", systemRoutes);

const describePg = isPostgresEnabled() ? describe : describe.skip;

describePg("S04 Durable Event Processing (PostgreSQL 16)", () => {
  afterAll(async () => {
    await shutdownSensorPipelineAsync();
    mlWorker.stop();
    eventBus.clear();
  });

  it("S04-02: concurrent workers claim disjoint batches and stale workers cannot overwrite ownership", async () => {
    await pgExecute("DELETE FROM outbox_events");

    await withPgTransaction(async (client) => {
      for (let i = 0; i < 12; i***REMOVED******REMOVED***) {
        await enqueueOutboxEvent(client, {
          eventKey: ***REMOVED***s04-conc-${i}***REMOVED***,
          topic: "sensor.reading",
          scopeId: "sensor_001",
          readingId: ***REMOVED***r-conc-${i}***REMOVED***,
          payload: { sensorId: "sensor_001", sensorName: "Temp Station Alpha", temperature: 3.1, timestamp: new Date().toISOString() },
        });
      }
    });

    // 4 workers race for 12 jobs in batch size 4
    const claims = await Promise.all([
      claimOutboxBatch(4, 30, "worker-1"),
      claimOutboxBatch(4, 30, "worker-2"),
      claimOutboxBatch(4, 30, "worker-3"),
      claimOutboxBatch(4, 30, "worker-4"),
    ]);

    const seenIds = new Set<number>();
    for (const c of claims) {
      for (const ev of c.events) {
        expect(seenIds.has(ev.id)).toBe(false);
        seenIds.add(ev.id);
      }
    }
    expect(seenIds.size).toBe(12);

    // Lease renewal succeeds for valid owner
    const target = claims.find((c) => c.events.length > 0)!;
    const ev0 = target.events[0];
    expect(await renewOutboxLease(ev0.id, target.claimToken, 60)).toBe(true);
    expect(await renewOutboxLease(ev0.id, "wrong-token", 60)).toBe(false);

    // Simulate lease expiry -> worker-reclaim takes over -> stale worker cannot ack
    await pgExecute(***REMOVED***UPDATE outbox_events SET claim_expires_at = now() - interval '5 seconds' WHERE id = $1***REMOVED***, [ev0.id]);
    const reclaimed = await claimOutboxBatch(1, 30, "worker-reclaim");
    expect(reclaimed.events.some((e) => e.id === ev0.id)).toBe(true);

    const staleAck = await markOutboxDone(ev0.id, target.claimToken);
    expect(staleAck).toBe(false);

    const validAck = await markOutboxDone(ev0.id, reclaimed.claimToken);
    expect(validAck).toBe(true);
  });

  it("S04-03: classifies transient vs permanent errors, redacts credentials, and supports dead-letter redrive", async () => {
    await pgExecute("DELETE FROM outbox_events");

    expect(classifyOutboxError(new PermanentOutboxError("bad schema"))).toBe("permanent");
    expect(classifyOutboxError(new Error("ML inference unavailable"))).toBe("transient");
    const backoff = computeBackoffSeconds(2, 0.2);
    expect(backoff).toBeGreaterThanOrEqual(16);
    expect(backoff).toBeLessThanOrEqual(24);

    await withPgTransaction(async (client) => {
      await enqueueOutboxEvent(client, {
        eventKey: "s04-transient-1",
        topic: "sensor.reading",
        payload: { sensorId: "sensor_001", timestamp: new Date().toISOString() },
      });
      await enqueueOutboxEvent(client, {
        eventKey: "s04-perm-1",
        topic: "sensor.reading",
        payload: { bad: true },
      });
    });

    const batch = await claimOutboxBatch(10, 30, "worker-retry");
    const transEv = batch.events.find((e) => e.event_key === "s04-transient-1")!;
    const permEv = batch.events.find((e) => e.event_key === "s04-perm-1")!;

    const tRes = await markOutboxRetryOrDead(
      transEv.id,
      batch.claimToken,
      "Connection failed to postgresql://admin:supersecret@db:5432/deepsea",
      transEv.attempts,
      transEv.max_attempts,
      "transient"
    );
    expect(tRes.status).toBe("pending");
    expect(tRes.errorClass).toBe("transient");

    const rowTrans = await pgQueryOne<any>(***REMOVED***SELECT last_error, status FROM outbox_events WHERE id = $1***REMOVED***, [transEv.id]);
    expect(rowTrans.status).toBe("pending");
    expect(rowTrans.last_error).not.toContain("supersecret");
    expect(rowTrans.last_error).toContain("postgresql://***:***@");

    const pRes = await markOutboxRetryOrDead(
      permEv.id,
      batch.claimToken,
      "Malformed payload",
      permEv.attempts,
      permEv.max_attempts,
      "permanent"
    );
    expect(pRes.status).toBe("dead");
    expect(pRes.errorClass).toBe("permanent");

    // Inspect via /api/system/outbox and redrive via POST /api/system/outbox/:id/redrive
    const statusRes = await request(app).get("/api/system/outbox");
    expect(statusRes.status).toBe(200);
    expect(statusRes.body.outbox.dead).toBe(1);
    expect(statusRes.body.deadEvents[0].id).toBe(permEv.id);

    const redriveRes = await request(app).post(***REMOVED***/api/system/outbox/${permEv.id}/redrive***REMOVED***);
    expect(redriveRes.status).toBe(200);
    expect(redriveRes.body.status).toBe("requeued");
    expect(await redriveDeadOutboxEvent(permEv.id)).toBe(false); // no longer dead
  });

  it("S04-04 & S04-05: crash recovery after reading persistence completes downstream alert without duplicating rows", async () => {
    await pgExecute("DELETE FROM outbox_events");
    await dbExecute("DELETE FROM alerts WHERE source_reading_id = 's04-crash-rec-1'");
    await dbExecute("DELETE FROM sensor_readings WHERE reading_id = 's04-crash-rec-1'");

    await mlWorker.ensureStarted();
    initSensorPipeline();

    const reading = {
      readingId: "s04-crash-rec-1",
      sensorId: "sensor_001",
      sensorName: "Temp Station Alpha",
      temperature: 3.1,
      ph: 5.6,
      salinity: 34.5,
      oxygen: 1.2,
      turbidity: 22.0,
      timestamp: new Date().toISOString(),
      source: "simulated" as const,
    };

    // Simulate partial crash: reading row persisted, outbox row stuck in expired 'processing'
    await dbExecute(
      ***REMOVED***INSERT INTO sensor_readings (sensor_id, ph, temp, salinity, oxygen, turbidity, recorded_at, source, reading_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7, 'simulated', $8)***REMOVED***,
      [reading.sensorId, reading.ph, reading.temperature, reading.salinity, reading.oxygen, reading.turbidity, reading.timestamp, reading.readingId]
    );

    await withPgTransaction(async (client) => {
      await enqueueOutboxEvent(client, {
        eventKey: "s04-crash-evt-1",
        topic: "sensor.reading",
        scopeId: "sensor_001",
        readingId: reading.readingId,
        payload: reading,
      });
    });
    await pgExecute(
      ***REMOVED***UPDATE outbox_events SET status = 'processing', claim_token = 'crashed-worker', claim_expires_at = now() - interval '10 seconds' WHERE event_key = 's04-crash-evt-1'***REMOVED***
    );

    // Recovery pass reclaims expired job and completes downstream alert
    await processOutboxOnce();
    await new Promise((r) => setTimeout(r, 300));

    const srCount = await dbQueryOne<any>(***REMOVED***SELECT COUNT(*)::int AS c FROM sensor_readings WHERE reading_id = $1***REMOVED***, [reading.readingId]);
    const alCount = await dbQueryOne<any>(***REMOVED***SELECT COUNT(*)::int AS c FROM alerts WHERE source_reading_id = $1***REMOVED***, [reading.readingId]);
    const obRow = await pgQueryOne<any>(***REMOVED***SELECT status FROM outbox_events WHERE event_key = 's04-crash-evt-1'***REMOVED***);

    expect(Number(srCount.c)).toBe(1);
    expect(Number(alCount.c)).toBe(1);
    expect(obRow.status).toBe("done");

    // Re-running consumer with same readingId produces 0 duplicate alerts
    const consumer = new SensorConsumer();
    await consumer.handleReading(reading);
    const alCountAfter = await dbQueryOne<any>(***REMOVED***SELECT COUNT(*)::int AS c FROM alerts WHERE source_reading_id = $1***REMOVED***, [reading.readingId]);
    expect(Number(alCountAfter.c)).toBe(1);

    // S04-06: Backpressure stats & graceful async shutdown
    const bp = getPipelineBackpressureStats();
    expect(bp.active).toBe(true);
    expect(bp.concurrency).toBeGreaterThanOrEqual(1);
    const stats = await getOutboxStats();
    expect(stats.done).toBeGreaterThanOrEqual(1);

    await shutdownSensorPipelineAsync();
    expect(getPipelineBackpressureStats().active).toBe(false);
  }, 30_000);

  it("S04-03b: temporary ML unavailability schedules retry and recovers without data loss", async () => {
    await pgExecute("DELETE FROM outbox_events");
    await dbExecute("DELETE FROM sensor_readings WHERE reading_id = 's04-ml-retry-1'");

    const reading = {
      readingId: "s04-ml-retry-1",
      sensorId: "sensor_001",
      sensorName: "Temp Station Alpha",
      temperature: 3.1,
      ph: 8.05,
      salinity: 34.5,
      oxygen: 5.2,
      turbidity: 0.4,
      timestamp: new Date().toISOString(),
      source: "simulated" as const,
    };

    // Enqueue before starting pipeline so setImmediate drain processes it cleanly
    await withPgTransaction(async (client) => {
      await enqueueOutboxEvent(client, {
        eventKey: "s04-ml-retry-evt-1",
        topic: "sensor.reading",
        scopeId: "sensor_001",
        readingId: reading.readingId,
        payload: reading,
      });
    });

    // Simulate temporary ML outage via spy
    const spy = jest.spyOn(mlWorker, "predict").mockResolvedValueOnce({
      isAnomaly: false,
      score: 0,
      status: "error",
      latency_ms: 5,
      message: "simulated transient ML outage",
    });

    initSensorPipeline();
    await new Promise((r) => setTimeout(r, 100));
    await processOutboxOnce();
    spy.mockRestore();

    const afterFail = await pgQueryOne<any>(
      ***REMOVED***SELECT status, attempts, error_class, last_error FROM outbox_events WHERE event_key = 's04-ml-retry-evt-1'***REMOVED***
    );
    expect(afterFail.status).toBe("pending");
    expect(afterFail.attempts).toBe(1);
    expect(afterFail.error_class).toBe("transient");
    expect(afterFail.last_error).toContain("ML inference unavailable");

    // Make next_attempt_at immediate and recover with real ML worker
    await pgExecute(***REMOVED***UPDATE outbox_events SET next_attempt_at = now() - interval '1 second' WHERE event_key = 's04-ml-retry-evt-1'***REMOVED***);
    await mlWorker.ensureStarted();
    await processOutboxOnce();

    const afterRecover = await pgQueryOne<any>(
      ***REMOVED***SELECT status, attempts, last_error FROM outbox_events WHERE event_key = 's04-ml-retry-evt-1'***REMOVED***
    );
    expect(afterRecover.status).toBe("done");
    expect(afterRecover.attempts).toBe(2);
    expect(afterRecover.last_error).toBeNull();

    const srCount = await dbQueryOne<any>(***REMOVED***SELECT COUNT(*)::int AS c FROM sensor_readings WHERE reading_id = $1***REMOVED***, [reading.readingId]);
    expect(Number(srCount.c)).toBe(1);

    await shutdownSensorPipelineAsync();
  }, 30_000);
});
