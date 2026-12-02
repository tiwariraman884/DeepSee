/**
 * S05 — Production Security Engineering Tests (PostgreSQL 16 + SQLite)
 */
import crypto from "crypto";
import bcrypt from "bcryptjs";
import request from "supertest";
import express from "express";
import cookieParser from "cookie-parser";

import authRoutes from "../routes/auth";
import systemRoutes from "../routes/system";
import datasetsRoutes from "../routes/datasets";
import sensorsRoutes from "../routes/sensors";
import { dbExecute, dbQueryOne } from "../db/adapter";
import { signDeviceRequest } from "../lib/deviceAuth";
import { redactAuditMetadata, recordAuditEvent } from "../lib/auditLog";
import { normalizeProvenance } from "../lib/provenance";
import { initSensorPipeline, shutdownSensorPipelineAsync } from "../lib/sensorPipeline";

const SECRET = process.env.AUTH_SECRET!;

function makeJwt(payload: { id: string; role: string; email?: string; iat?: number; exp?: number; ver?: number }): string {
  const now = Math.floor(Date.now() / 1000);
  // Mint with a unique `jti` and the user's CURRENT session version, exactly as
  // routes/auth.ts does. Without a `jti` the token is unrevocable and rejected.
  const full = { iat: now, exp: now + 3600, jti: crypto.randomBytes(16).toString("base64url"), ver: 0, ...payload };
  const h = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
  const p = Buffer.from(JSON.stringify(full)).toString("base64url");
  const sig = crypto.createHmac("sha256", SECRET).update(`${h}.${p}`).digest("base64url");
  return `${h}.${p}.${sig}`;
}

/** Current persisted session version for a user (0 when never bumped). */
async function verOf(userId: string): Promise<number> {
  const row = await dbQueryOne<any>("SELECT session_version FROM users WHERE id = $1", [userId]);
  return Number(row?.session_version ?? 0);
}

function buildStrictApp() {
  const app = express();
  app.use(express.json({
    verify: (req: any, _res, buf) => {
      req.rawBody = buf;
    },
  }));
  app.use(cookieParser());
  app.use("/api/auth", authRoutes);
  app.use("/api/system", systemRoutes);
  app.use("/api/datasets", datasetsRoutes);
  app.use("/api/sensors", sensorsRoutes);
  return app;
}

describe("S05 Production Security Engineering", () => {
  const app = buildStrictApp();
  const prevBypass = process.env.ALLOW_TEST_AUTH_BYPASS;
  const prevKeys = process.env.ESP32_DEVICE_KEYS;
  const prevRot = process.env.ESP32_ROTATING_KEYS;
  const prevRev = process.env.ESP32_REVOKED_DEVICES;
  const prevReqSigned = process.env.DEVICE_AUTH_REQUIRE_SIGNED;
  const TEST_NEW_KEY = crypto.randomBytes(16).toString("hex");
  const TEST_OLD_KEY = crypto.randomBytes(16).toString("hex");
  const TEST_ADMIN_PW = crypto.randomBytes(12).toString("hex");
  const TEST_USER_PW = crypto.randomBytes(12).toString("hex");
  const TEST_NEW_USER_PW = crypto.randomBytes(12).toString("hex");

  beforeAll(async () => {
    initSensorPipeline();
    process.env.ALLOW_TEST_AUTH_BYPASS = "false"; // Exercise real JWT & RBAC!
    process.env.DEVICE_AUTH_REQUIRE_SIGNED = "true";
    process.env.ESP32_DEVICE_KEYS = `esp32_s05:${TEST_NEW_KEY}:sensor_001`;
    process.env.ESP32_ROTATING_KEYS = `esp32_s05:${TEST_OLD_KEY}`;
    process.env.ESP32_REVOKED_DEVICES = "";

    const adminHash = await bcrypt.hash(TEST_ADMIN_PW, 10);
    const userHash = await bcrypt.hash(TEST_USER_PW, 10);
    await dbExecute(
      `INSERT INTO users (id, name, email, password, password_hash, role, created_at)
       VALUES ($1, 'S05 Admin', 's05-admin@deepsea.test', '', $2, 'admin', now())
       ON CONFLICT (id) DO UPDATE SET password_hash = EXCLUDED.password_hash, password_changed_at = NULL`,
      ["u-s05-admin", adminHash]
    );
    await dbExecute(
      `INSERT INTO users (id, name, email, password, password_hash, role, created_at)
       VALUES ($1, 'S05 User', 's05-user@deepsea.test', '', $2, 'user', now())
       ON CONFLICT (id) DO UPDATE SET password_hash = EXCLUDED.password_hash, password_changed_at = NULL`,
      ["u-s05-user", userHash]
    );
  });

  afterAll(async () => {
    await shutdownSensorPipelineAsync();
    process.env.ALLOW_TEST_AUTH_BYPASS = prevBypass;
    process.env.ESP32_DEVICE_KEYS = prevKeys;
    process.env.ESP32_ROTATING_KEYS = prevRot;
    process.env.ESP32_REVOKED_DEVICES = prevRev;
    process.env.DEVICE_AUTH_REQUIRE_SIGNED = prevReqSigned;
  });

  it("S05-01: password change invalidates prior JWTs and issues fresh valid session", async () => {
    const oldToken = makeJwt({ id: "u-s05-user", role: "user", iat: Math.floor(Date.now() / 1000) - 30, ver: await verOf("u-s05-user") });
    const meBefore = await request(app).get("/api/auth/me").set("Authorization", `Bearer ${oldToken}`);
    expect(meBefore.status).toBe(200);

    const badChange = await request(app)
      .post("/api/auth/change-password")
      .set("Authorization", `Bearer ${oldToken}`)
      .send({ currentPassword: "WrongPassword", newPassword: TEST_NEW_USER_PW });
    expect(badChange.status).toBe(401);

    const changeRes = await request(app)
      .post("/api/auth/change-password")
      .set("Authorization", `Bearer ${oldToken}`)
      .send({ currentPassword: TEST_USER_PW, newPassword: TEST_NEW_USER_PW });
    expect(changeRes.status).toBe(200);

    // Old token minted at the PREVIOUS session version must now be rejected.
    const meOldAfter = await request(app).get("/api/auth/me").set("Authorization", `Bearer ${oldToken}`);
    expect(meOldAfter.status).toBe(401);

    // Login with new password works
    const loginNew = await request(app)
      .post("/api/auth/login")
      .send({ email: "s05-user@deepsea.test", password: TEST_NEW_USER_PW });
    expect(loginNew.status).toBe(200);
  }, 15_000);

  it("S05-02: enforces RBAC across outbox, audit-logs, device lifecycle, and dataset imports", async () => {
    const userToken = makeJwt({ id: "u-s05-user", role: "user", ver: await verOf("u-s05-user") });
    const adminToken = makeJwt({ id: "u-s05-admin", role: "admin", ver: await verOf("u-s05-admin") });

    for (const [method, url] of [
      ["get", "/api/system/outbox"],
      ["post", "/api/system/outbox/1/redrive"],
      ["get", "/api/system/audit-logs"],
      ["post", "/api/system/devices/esp32_s05/revoke"],
      ["post", "/api/datasets/import/argo"],
    ] as const) {
      const unauth = await (request(app) as any)[method](url).send({});
      expect(unauth.status).toBe(401);

      const forbidden = await (request(app) as any)[method](url).set("Authorization", `Bearer ${userToken}`).send({});
      expect(forbidden.status).toBe(403);
    }

    const adminOutbox = await request(app).get("/api/system/outbox").set("Authorization", `Bearer ${adminToken}`);
    expect(adminOutbox.status).toBe(200);

    const adminAudit = await request(app).get("/api/system/audit-logs").set("Authorization", `Bearer ${adminToken}`);
    expect(adminAudit.status).toBe(200);
    expect(Array.isArray(adminAudit.body.logs)).toBe(true);
  });

  it("S05-03: supports rotating grace key and blocks revoked device credentials", async () => {
    const adminToken = makeJwt({ id: "u-s05-admin", role: "admin", ver: await verOf("u-s05-admin") });
    const body = JSON.stringify({ readingId: `s05-rot-${Date.now()}`, sensorId: "sensor_001", temperature: 4.2 });

    // Rotating old key works during grace period
    const rotHeaders = signDeviceRequest({
      deviceId: "esp32_s05",
      secret: TEST_OLD_KEY,
      method: "POST",
      path: "/api/sensors/ingest",
      body,
    });
    const rotRes = await request(app)
      .post("/api/sensors/ingest")
      .set({ ...rotHeaders, "Content-Type": "application/json" })
      .send(body);
    expect(rotRes.status).toBe(202);

    // Revoke device via admin API -> subsequent signed request rejected (403 DEVICE_REVOKED)
    const revApi = await request(app)
      .post("/api/system/devices/esp32_s05/revoke")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({});
    expect(revApi.status).toBe(200);

    const body2 = JSON.stringify({ readingId: `s05-rev-${Date.now()}`, sensorId: "sensor_001", temperature: 4.3 });
    const revHeaders = signDeviceRequest({
      deviceId: "esp32_s05",
      secret: TEST_NEW_KEY,
      method: "POST",
      path: "/api/sensors/ingest",
      body: body2,
    });
    const blocked = await request(app)
      .post("/api/sensors/ingest")
      .set({ ...revHeaders, "Content-Type": "application/json" })
      .send(body2);
    expect(blocked.status).toBe(403);
    expect(blocked.body.code).toBe("DEVICE_REVOKED");
  });

  it("S05-04: rejects untrusted dataset sourceUrl (SSRF guard) and oversized imports", async () => {
    const adminToken = makeJwt({ id: "u-s05-admin", role: "admin", ver: await verOf("u-s05-admin") });

    const ssrfRes = await request(app)
      .post("/api/datasets/import/argo")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ csvText: "a,b\n1,2", sourceUrl: "http://169.254.169.254/latest/meta-data/" });
    expect(ssrfRes.status).toBe(400);

    const huge = "a".repeat(2_000_050);
    const bigRes = await request(app)
      .post("/api/datasets/import/argo")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ csvText: huge });
    expect(bigRes.status).toBe(413);
  });

  it("S05-05 & S05-06: prevents provenance elevation and redacts secrets in audit logs", async () => {
    const elevated = normalizeProvenance({
      sensorId: "sensor_001",
      sourceOrigin: "PHYSICAL",
      acquisitionMode: "VIRTUAL_SIMULATION",
    });
    expect(elevated.sourceOrigin).toBe("SYNTHETIC");

    const redacted = redactAuditMetadata({
      password: "x",
      apiKey: "y",
      note: "failed postgresql://user:x@db:5432/deepsea",
    });
    expect(redacted.password).toBe("[REDACTED]");
    expect(redacted.apiKey).toBe("[REDACTED]");
    expect(redacted.note).not.toContain(":x@");

    await recordAuditEvent({
      actorId: "u-s05-admin",
      actorType: "admin",
      action: "s05.test.audit",
      targetType: "test",
      targetId: "t1",
      outcome: "success",
      metadata: { password: "leak" },
    });
    const row = await dbQueryOne<any>(`SELECT metadata FROM audit_logs WHERE action = 's05.test.audit' ORDER BY id DESC LIMIT 1`);
    expect(row).toBeTruthy();
    expect(JSON.stringify(row.metadata)).not.toContain("leak");
  });
});
