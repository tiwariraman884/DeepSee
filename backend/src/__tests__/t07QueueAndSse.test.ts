import request from "supertest";
import express from "express";
import cookieParser from "cookie-parser";
import datasetsRoutes from "../routes/datasets";
import { getOutboxRetentionConfig, pruneCompletedOutboxEvents } from "../db/outbox";
import { dbExecute, dbQuery, isPostgresEnabled } from "../db/adapter";
import { renderPrometheusMetrics } from "../lib/metrics";
import { recordNotApplicableOutcome } from "../lib/runtimeMetrics";
import { sseManager, MAX_SSE_CLIENTS } from "../lib/sseManager";

const app = express();
app.use(express.json());
app.use(cookieParser());
app.use("/api/datasets", datasetsRoutes);

// The outbox is a PostgreSQL-only subsystem by design: db/outbox.ts uses
// `FOR UPDATE SKIP LOCKED` and `::jsonb`, and outbox_events is created only by
// the PostgreSQL migration (001_initial.sql). SQLite has no such table or
// functions, so the retention case is genuinely inapplicable there — gated, not
// weakened. The assertions below are unchanged and run in full on PostgreSQL.
const describeOutbox = isPostgresEnabled() ? describe : describe.skip;

describe("T07 Queue Retention, SSE Reliability, Metrics & Geo Stations", () => {
  describeOutbox("outbox retention (PostgreSQL only)", () => {
    it("exposes bounded outbox retention config and safely prunes only old done events", async () => {
    const cfg = getOutboxRetentionConfig();
    expect(cfg.doneRetentionDays).toBeGreaterThanOrEqual(1);
    expect(cfg.deadRetentionPolicy).toBe("indefinite_until_admin_redrive");

    const ts = Date.now();
    await dbExecute(
      `INSERT INTO outbox_events (event_key, topic, payload, status, completed_at)
       VALUES ($1, 'sensor.reading.accepted', '{"sensorId":"s1"}'::jsonb, 'done', now() - interval '30 days'),
              ($2, 'sensor.reading.accepted', '{"sensorId":"s2"}'::jsonb, 'pending', NULL),
              ($3, 'sensor.reading.accepted', '{"sensorId":"s3"}'::jsonb, 'dead', NULL)`,
      [`t07-old-done-${ts}`, `t07-pending-${ts}`, `t07-dead-${ts}`]
    );

    const pruned = await pruneCompletedOutboxEvents(14);
    expect(pruned).toBeGreaterThanOrEqual(1);

    const remaining = await dbQuery<{ event_key: string; status: string }>(
      `SELECT event_key, status FROM outbox_events WHERE event_key LIKE $1`,
      [`t07-%-${ts}`]
    );
    const keys = remaining.map((r) => r.event_key);
    expect(keys).not.toContain(`t07-old-done-${ts}`);
    expect(keys).toContain(`t07-pending-${ts}`);
    expect(keys).toContain(`t07-dead-${ts}`);
    });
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
