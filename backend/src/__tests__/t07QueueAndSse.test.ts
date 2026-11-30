import request from "supertest";
import express from "express";
import cookieParser from "cookie-parser";
import datasetsRoutes from "../routes/datasets";
import { getOutboxRetentionConfig, pruneCompletedOutboxEvents } from "../db/outbox";
import { dbExecute, dbQuery } from "../db/adapter";
import { renderPrometheusMetrics } from "../lib/metrics";
import { recordNotApplicableOutcome } from "../lib/runtimeMetrics";
import { sseManager, MAX_SSE_CLIENTS } from "../lib/sseManager";

const app = express();
app.use(express.json());
app.use(cookieParser());
app.use("/api/datasets", datasetsRoutes);

describe("T07 Queue Retention, SSE Reliability, Metrics & Geo Stations", () => {
  it("exposes bounded outbox retention config and safely prunes only old done events", async () => {
    const cfg = getOutboxRetentionConfig();
    expect(cfg.doneRetentionDays).toBeGreaterThanOrEqual(1);
    expect(cfg.deadRetentionPolicy).toBe("indefinite_until_admin_redrive");

    const ts = Date.now();
    await dbExecute(
      ***REMOVED***INSERT INTO outbox_events (event_key, topic, payload, status, completed_at)
       VALUES ($1, 'sensor.reading.accepted', '{"sensorId":"s1"}'::jsonb, 'done', now() - interval '30 days'),
              ($2, 'sensor.reading.accepted', '{"sensorId":"s2"}'::jsonb, 'pending', NULL),
              ($3, 'sensor.reading.accepted', '{"sensorId":"s3"}'::jsonb, 'dead', NULL)***REMOVED***,
      [***REMOVED***t07-old-done-${ts}***REMOVED***, ***REMOVED***t07-pending-${ts}***REMOVED***, ***REMOVED***t07-dead-${ts}***REMOVED***]
    );

    const pruned = await pruneCompletedOutboxEvents(14);
    expect(pruned).toBeGreaterThanOrEqual(1);

    const remaining = await dbQuery<{ event_key: string; status: string }>(
      ***REMOVED***SELECT event_key, status FROM outbox_events WHERE event_key LIKE $1***REMOVED***,
      [***REMOVED***t07-%-${ts}***REMOVED***]
    );
    const keys = remaining.map((r) => r.event_key);
    expect(keys).not.toContain(***REMOVED***t07-old-done-${ts}***REMOVED***);
    expect(keys).toContain(***REMOVED***t07-pending-${ts}***REMOVED***);
    expect(keys).toContain(***REMOVED***t07-dead-${ts}***REMOVED***);
  });

  it("exports Prometheus not_applicable ML counter and SSE client stats", async () => {
    recordNotApplicableOutcome();
    const text = await renderPrometheusMetrics();
    expect(text).toContain('deepsea_ml_inferences_total{outcome="not_applicable"}');
    expect(text).toContain("deepsea_sse_clients_active");
    expect(MAX_SSE_CLIENTS).toBe(200);
    expect(typeof sseManager.getStats().activeClients).toBe("number");
  });

  it("serves scientific geo stations endpoint with provenance and units", async () => {
    const res = await request(app).get("/api/datasets/stations/geo");
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.stations)).toBe(true);
    expect(res.body.stations.length).toBeGreaterThanOrEqual(1);
    expect(res.body.stations[0]).toHaveProperty("acquisitionMode", "HISTORICAL_OBSERVATION");
    expect(res.body.stations[0]).toHaveProperty("units");
  });
});
