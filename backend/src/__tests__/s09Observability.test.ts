import request from "supertest";
import crypto from "crypto";
import app from "../app";
import { buildLogRecord, recordSpan, getRecentSpans, clearRecentSpansForTests } from "../lib/logger";
import { normalizeRouteTemplate } from "../lib/metrics";
import { checkStorageHealth } from "../lib/storageHealth";
import { isPostgresEnabled } from "../db/adapter";

const TEST_SECRET = process.env.AUTH_SECRET || "dev-secret-key-at-least-32-bytes-long-for-tests";

function signAdmin() {
  const hdr = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
  const now = Math.floor(Date.now() / 1000);
  const pay = Buffer.from(JSON.stringify({ id: "u-admin-s09", role: "admin", email: "admin@deepsea.test", iat: now, exp: now + 900 })).toString("base64url");
  const sig = crypto.createHmac("sha256", TEST_SECRET).update(`${hdr}.${pay}`).digest("base64url");
  return `${hdr}.${pay}.${sig}`;
}

describe("S09 Production Observability & Monitoring", () => {
  beforeEach(() => {
    clearRecentSpansForTests();
  });

  it("S09-01: redacts passwords, tokens, signatures, and DSNs in structured logs", () => {
    const rec = buildLogRecord("info", "test.redaction", {
      password: "SuperSecretPassword123",
      authorization: "Bearer eyJhbGciOiJIUzI1NiJ9.abc.def",
      deviceSignature: "deadbeef1234",
      errorMessage: "connect postgresql://deepsea:secretpass@pg.internal:5432/deepsea",
      safeField: "ok-value",
    });
    expect(rec.password).toBe("[REDACTED]");
    expect(rec.authorization).toBe("[REDACTED]");
    expect(rec.deviceSignature).toBe("[REDACTED]");
    expect(rec.errorMessage).toBe("connect postgresql://***:***@pg.internal:5432/deepsea");
    expect(rec.safeField).toBe("ok-value");
  });

  it("S09-02: normalizes high-cardinality route templates and serves protected Prometheus /api/metrics", async () => {
    expect(normalizeRouteTemplate("/api/missions/insp-12345-abc/cancel")).toBe("/api/missions/:id/cancel");
    expect(normalizeRouteTemplate("/api/system/outbox/42/redrive")).toBe("/api/system/outbox/:num/redrive");

    const prevBypass = process.env.ALLOW_TEST_AUTH_BYPASS;
    process.env.ALLOW_TEST_AUTH_BYPASS = "false";
    try {
      const unauth = await request(app).get("/api/metrics");
      expect(unauth.status).toBe(401);
    } finally {
      process.env.ALLOW_TEST_AUTH_BYPASS = prevBypass;
    }

    const token = signAdmin();
    const res = await request(app)
      .get("/api/metrics")
      .set("Authorization", `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.headers["content-type"]).toContain("text/plain");
    // Driver-independent metrics must always be present.
    expect(res.text).toContain("deepsea_pg_pool_connections");
    expect(res.text).toContain("deepsea_outbox_events");
    expect(res.text).toContain("deepsea_missions_total");
    expect(res.text).toContain("deepsea_sse_clients_active");
    // `deepsea_pg_up 1` can only be TRUE when a live PostgreSQL is connected.
    // Asserting it under SQLite would fail for an environmental reason, not a
    // product defect, so it is asserted in the PostgreSQL-gated case below and
    // the gauge is still required to be exported here.
    expect(res.text).toContain(`deepsea_pg_up ${isPostgresEnabled() ? 1 : 0}`);
  });

  (isPostgresEnabled() ? it : it.skip)(
    "S09-02b: reports PostgreSQL connectivity as up when a live PostgreSQL is connected",
    async () => {
      const token = signAdmin();
      const res = await request(app).get("/api/metrics").set("Authorization", `Bearer ${token}`);
      expect(res.status).toBe(200);
      expect(res.text).toContain("deepsea_pg_up 1");
    }
  );

  it("S09-03: reports storage scope honestly and handles valid, low, and unknown filesystem stats", () => {
    const ok = checkStorageHealth(".", undefined, () => ({ bsize: 4096, blocks: 1_000_000, bavail: 800_000 } as any));
    expect(ok.scope).toBe("backend_container_fs");
    expect(ok.status).toBe("ok");
    expect(ok.diskFreePct).toBe(80);

    const low = checkStorageHealth(".", undefined, () => ({ bsize: 4096, blocks: 1_000_000, bavail: 100_000 } as any));
    expect(low.status).toBe("low");
    expect(low.warn).toBe(true);

    const unknown = checkStorageHealth(".", undefined, () => { throw new Error("statfs unsupported"); });
    expect(unknown.scope).toBe("backend_container_fs");
    expect(unknown.status).toBe("unknown");
    expect(unknown.diskFreePct).toBeNull();
  });

  it("S09-05: propagates correlation IDs and exposes trace spans via /api/system/observability", async () => {
    recordSpan({
      traceId: "0123456789abcdef0123456789abcdef",
      spanId: "0123456789abcdef",
      name: "outbox.ml_anomaly_broadcast",
      service: "deepsea-worker",
      correlationId: "corr-s09-trace",
      startedAt: new Date().toISOString(),
      durationMs: 14,
      status: "ok",
      attributes: { sensorId: "esp32_001" },
    });

    const token = signAdmin();
    const res = await request(app)
      .get("/api/system/observability?correlationId=corr-s09-trace")
      .set("Authorization", `Bearer ${token}`)
      .set("X-Correlation-Id", "corr-s09-trace");

    expect(res.status).toBe(200);
    expect(res.headers["x-correlation-id"]).toBe("corr-s09-trace");
    expect(res.headers["x-trace-id"]).toMatch(/^[0-9a-f]{32}$/);
    expect(res.body.snapshot.storage.scope).toBe("backend_container_fs");
    expect(res.body.traces.some((t: any) => t.correlationId === "corr-s09-trace")).toBe(true);
    expect(getRecentSpans("corr-s09-trace").length).toBeGreaterThanOrEqual(1);
    // snapshot.postgres.ok reflects a LIVE PostgreSQL connection. Asserting it
    // without one would fail for an environmental reason, so the connectivity
    // claim is verified in the PostgreSQL-gated case; the snapshot shape is
    // still required here on every driver.
    expect(res.body.snapshot.postgres.ok).toBe(isPostgresEnabled());
  });

  (isPostgresEnabled() ? it : it.skip)(
    "S09-05b: reports snapshot.postgres.ok true when a live PostgreSQL is connected",
    async () => {
      const token = signAdmin();
      const res = await request(app)
        .get("/api/system/observability")
        .set("Authorization", `Bearer ${token}`);
      expect(res.status).toBe(200);
      expect(res.body.snapshot.postgres.ok).toBe(true);
    }
  );
});
