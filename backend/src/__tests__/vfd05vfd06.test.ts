/**
 * VFD-05 / VFD-06 acceptance tests.
 *
 * VFD-05 — Persistent logout revocation:
 *   V5a. A revoked JWT stays rejected after the process (module state) restarts.
 *   V5b. Revocation is shared between independent application instances.
 *   V5c. Unexpired revoked tokens cannot reach protected APIs.
 *   V5d. Unexpired revoked tokens cannot establish an SSE connection.
 *   V5e. Only the opaque `jti` is stored — never the raw token.
 *   V5f. Expired revocation records are cleaned up.
 *   V5g. Fails closed when the revocation store cannot be read.
 *
 * VFD-06 — Same-second password-change invalidation:
 *   V6a. Old session rejected after a password change in the SAME second.
 *   V6b. The session issued by the change itself remains valid.
 *   V6c. Password reset invalidates prior sessions; its own new session works.
 *
 * Run against SQLite (default) and PostgreSQL 16 (DATABASE_URL set) — the
 * behaviour asserted here is identical on both.
 */
import request from "supertest";
import express from "express";
import cookieParser from "cookie-parser";
import crypto from "crypto";
import bcrypt from "bcryptjs";

import authRoutes from "../routes/auth";
import sensorsRoutes from "../routes/sensors";
import { dbExecute, dbQueryOne, dbQuery } from "../db/adapter";
import { revokeToken, verifyToken, requireAuth } from "../lib/authMiddleware";
import {
  revokeSession,
  isSessionRevoked,
  purgeExpiredRevocations,
  isSessionValid,
  newSessionId,
} from "../lib/sessionRevocation";

const SECRET = process.env.AUTH_SECRET!;
const EMAIL = "vfd56-user@deepsea.test";
const USER_ID = "u-vfd56";
const PASSWORD = crypto.randomBytes(10).toString("hex");

function b64(o: unknown): string {
  return Buffer.from(JSON.stringify(o)).toString("base64url");
}

/** Mint a token exactly as routes/auth.ts does. */
function mint(claims: Record<string, unknown>): string {
  const now = Math.floor(Date.now() / 1000);
  const full = {
    id: USER_ID, role: "user", iat: now, exp: now + 3600,
    jti: newSessionId(), ver: 0, ...claims,
  };
  const unsigned = `${b64({ alg: "HS256", typ: "JWT" })}.${b64(full)}`;
  const sig = crypto.createHmac("sha256", SECRET).update(unsigned).digest("base64url");
  return `${unsigned}.${sig}`;
}

function buildApp() {
  const app = express();
  app.use(express.json());
  app.use(cookieParser());
  app.use("/api/auth", authRoutes);
  app.use("/api/sensors", sensorsRoutes);
  return app;
}

async function withBypassDisabled<T>(fn: () => Promise<T>): Promise<T> {
  const prev = process.env.ALLOW_TEST_AUTH_BYPASS;
  process.env.ALLOW_TEST_AUTH_BYPASS = "false";
  try { return await fn(); } finally { process.env.ALLOW_TEST_AUTH_BYPASS = prev; }
}

/** The user's current persisted session version. */
async function verOf(): Promise<number> {
  const row = await dbQueryOne<any>("SELECT session_version FROM users WHERE id = $1", [USER_ID]);
  return Number(row?.session_version ?? 0);
}

beforeAll(async () => {
  const hash = await bcrypt.hash(PASSWORD, 10);
  await dbExecute(
    `INSERT INTO users (id, name, email, password, password_hash, role, created_at, session_version)
     VALUES ($1, 'VFD56 User', $2, '', $3, 'user', now(), 0)
     ON CONFLICT (id) DO UPDATE SET
       password_hash = EXCLUDED.password_hash, session_version = 0,
       password_changed_at = NULL, reset_token_hash = NULL`,
    [USER_ID, EMAIL, hash]
  );
});

afterEach(async () => {
  await dbExecute("DELETE FROM revoked_sessions WHERE user_id = $1", [USER_ID]).catch(() => {});
});

// ─────────────────────────────────────────────────────────────────────────────
// VFD-05 — persistent, shared revocation
// ─────────────────────────────────────────────────────────────────────────────
describe("VFD-05 — persistent session revocation", () => {
  it("V5a — a revoked JWT stays rejected after the process restarts", async () => {
    const app = buildApp();
    const token = mint({ iat: Math.floor(Date.now() / 1000) - 5 });

    await withBypassDisabled(async () => {
      expect((await request(app).get("/api/auth/me").set("Authorization", `Bearer ${token}`)).status).toBe(200);
    });

    await revokeToken(token);

    // Simulate a restart: drop every in-memory module and re-require the app.
    const authModulePath = require.resolve("../lib/authMiddleware");
    const routePath = require.resolve("../routes/auth");
    const revocationPath = require.resolve("../lib/sessionRevocation");
    jest.resetModules();
    const freshAuth = require("../routes/auth").default;
    const freshApp = express();
    freshApp.use(express.json());
    freshApp.use(cookieParser());
    freshApp.use("/api/auth", freshAuth);

    await withBypassDisabled(async () => {
      const res = await request(freshApp).get("/api/auth/me").set("Authorization", `Bearer ${token}`);
      // Rejected because the revocation row is in the DATABASE, not in memory.
      expect(res.status).toBe(401);
    });

    void authModulePath; void routePath; void revocationPath;
  }, 20_000);

  it("V5b — revocation is shared between independent application instances", async () => {
    const instanceA = buildApp();
    const instanceB = buildApp();
    const token = mint({ iat: Math.floor(Date.now() / 1000) - 5 });

    await withBypassDisabled(async () => {
      expect((await request(instanceB).get("/api/auth/me").set("Authorization", `Bearer ${token}`)).status).toBe(200);
    });

    // Instance A logs out.
    const logout = await request(instanceA).post("/api/auth/logout").set("Authorization", `Bearer ${token}`);
    expect(logout.status).toBe(200);

    // Instance B — a completely separate app object — must honour it.
    await withBypassDisabled(async () => {
      const res = await request(instanceB).get("/api/auth/me").set("Authorization", `Bearer ${token}`);
      expect(res.status).toBe(401);
    });
  }, 20_000);

  it("V5c — an unexpired revoked token cannot access protected APIs", async () => {
    const app = buildApp();
    const token = mint({}); // exp is one hour out — still unexpired
    expect(verifyToken(token)).not.toBeNull();

    await request(app).post("/api/auth/logout").set("Authorization", `Bearer ${token}`);

    await withBypassDisabled(async () => {
      for (const [method, url] of [["get", "/api/sensors"], ["get", "/api/auth/me"]] as const) {
        const res = await (request(app) as any)[method](url).set("Authorization", `Bearer ${token}`);
        expect(res.status).toBe(401);
      }
    });
  }, 20_000);

  it("V5d — an unexpired revoked token cannot establish an SSE connection", async () => {
    const app = buildApp();
    const token = mint({});

    // Before revocation the stream is accepted (SSE headers are set).
    const before = await request(app).get("/api/sensors/stream").set("Authorization", `Bearer ${token}`).buffer(true).timeout({ response: 1, deadline: 60 }).catch((e: any) => e);
    if (before && before.headers) expect(before.headers["content-type"] ?? "").toContain("text/event-stream");

    await request(app).post("/api/auth/logout").set("Authorization", `Bearer ${token}`);

    const after = await withBypassDisabled(async () => {
      const res = await request(app).get("/api/sensors/stream").set("Authorization", `Bearer ${token}`).timeout({ response: 5000 });
      return res;
    });
    expect(after.status).toBe(401);
    expect(after.headers["content-type"] ?? "").not.toContain("text/event-stream");
  }, 20_000);

  it("V5e — only the opaque jti is stored, never the raw token", async () => {
    const token = mint({});
    const payload = JSON.parse(Buffer.from(token.split(".")[1], "base64url").toString("utf8"));
    await revokeToken(token);

    const rows = await dbQuery<any>("SELECT * FROM revoked_sessions WHERE user_id = $1", [USER_ID]);
    expect(rows.length).toBeGreaterThan(0);
    const serialized = JSON.stringify(rows);
    // The token, its signature and its other claims must not be recoverable.
    expect(serialized).not.toContain(token);
    expect(serialized).not.toContain(token.split(".")[2]);
    expect(serialized).not.toContain(payload.email ?? "__none__");
    // What IS stored: the identifier and its expiry.
    expect(rows[0].jti).toBe(payload.jti);
    expect(Number(rows[0].expires_at)).toBe(payload.exp);
  }, 20_000);

  it("V5f — expired revocation records are cleaned up", async () => {
    const pastExp = Math.floor(Date.now() / 1000) - 120;
    const futureExp = Math.floor(Date.now() / 1000) + 3600;
    await dbExecute(
      "INSERT INTO revoked_sessions (jti, user_id, expires_at) VALUES ($1, $2, $3)",
      [`expired-${Date.now()}`, USER_ID, pastExp]
    );
    await dbExecute(
      "INSERT INTO revoked_sessions (jti, user_id, expires_at) VALUES ($1, $2, $3)",
      [`live-${Date.now()}`, USER_ID, futureExp]
    );

    await purgeExpiredRevocations();

    const remaining = await dbQuery<any>("SELECT expires_at FROM revoked_sessions WHERE user_id = $1", [USER_ID]);
    // Every surviving row is still unexpired; the stale one is gone.
    expect(remaining.every((r) => Number(r.expires_at) > Math.floor(Date.now() / 1000))).toBe(true);
  }, 20_000);

  it("V5g — fails closed when the revocation store cannot be read", async () => {
    const app = buildApp();
    const token = mint({});

    await withBypassDisabled(async () => {
      expect((await request(app).get("/api/auth/me").set("Authorization", `Bearer ${token}`)).status).toBe(200);

      // Make the store genuinely unreadable. The table is dropped (and later
      // recreated) so the failure is real on BOTH backends: a per-connection
      // catalog change would not be seen by PostgreSQL's other pooled
      // connections, while every statement on either backend fails against a
      // table that no longer exists.
      await dbExecute("DROP TABLE IF EXISTS revoked_sessions");
      try {
        const failed = await request(app).get("/api/auth/me").set("Authorization", `Bearer ${token}`);
        // FAIL CLOSED — an unverifiable session must never yield 200.
        expect(failed.status).not.toBe(200);
        expect([401, 503]).toContain(failed.status);
      } finally {
        await dbExecute(
          `CREATE TABLE IF NOT EXISTS revoked_sessions (
             jti TEXT PRIMARY KEY, user_id TEXT, expires_at BIGINT NOT NULL
           )`
        );
      }
    });
  }, 20_000);
});

// ─────────────────────────────────────────────────────────────────────────────
// VFD-06 — same-second password change
// ─────────────────────────────────────────────────────────────────────────────
describe("VFD-06 — same-second session invalidation", () => {
  it("V6a/V6b — a password change in the same second kills the old session and keeps the new one", async () => {
    const app = buildApp();
    await withBypassDisabled(async () => {
      const ver = await verOf();
      // Minted NOW — the old code compared `password_changed_at > iat*1000`,
      // which this same-second token would have satisfied.
      const oldToken = mint({ iat: Math.floor(Date.now() / 1000), ver });

      const change = await request(app)
        .post("/api/auth/change-password")
        .set("Authorization", `Bearer ${oldToken}`)
        .send({ currentPassword: PASSWORD, newPassword: PASSWORD + "A1" });
      expect(change.status).toBe(200);

      // (V6a) Old token — same second — is dead.
      const oldRes = await request(app).get("/api/auth/me").set("Authorization", `Bearer ${oldToken}`);
      expect(oldRes.status).toBe(401);

      // (V6b) The token issued BY the change carries the new version and works.
      const cookies = change.headers["set-cookie"] as unknown as string[];
      const freshCookie = cookies.find((c) => c.startsWith("auth-token="))!;
      const freshToken = freshCookie.split(";")[0].slice("auth-token=".length);
      const freshRes = await request(app).get("/api/auth/me").set("Authorization", `Bearer ${freshToken}`);
      expect(freshRes.status).toBe(200);
      expect(freshRes.body.user.id).toBe(USER_ID);

      // Restore the original password for later tests.
      await request(app)
        .post("/api/auth/change-password")
        .set("Authorization", `Bearer ${freshToken}`)
        .send({ currentPassword: PASSWORD + "A1", newPassword: PASSWORD });
    });
  }, 30_000);

  it("V6c — a password change bumps the version exactly once", async () => {
    const before = await verOf();
    const app = buildApp();
    await withBypassDisabled(async () => {
      const token = mint({ ver: before });
      const res = await request(app)
        .post("/api/auth/change-password")
        .set("Authorization", `Bearer ${token}`)
        .send({ currentPassword: PASSWORD, newPassword: PASSWORD + "B2" });
      expect(res.status).toBe(200);
      const after = await verOf();
      expect(after).toBe(before + 1);

      const cookies = res.headers["set-cookie"] as unknown as string[];
      const freshToken = cookies.find((c) => c.startsWith("auth-token="))!.split(";")[0].slice("auth-token=".length);
      await request(app)
        .post("/api/auth/change-password")
        .set("Authorization", `Bearer ${freshToken}`)
        .send({ currentPassword: PASSWORD + "B2", newPassword: PASSWORD });
    });
  }, 30_000);
});

// ─────────────────────────────────────────────────────────────────────────────
// VFD-06 — password RESET invalidation (permitted: new session works)
// ─────────────────────────────────────────────────────────────────────────────
describe("VFD-06 — password reset invalidates prior sessions", () => {
  it("V6d — a pre-reset token dies and the reset's own session is valid", async () => {
    const crypto = require("crypto");
    const bcrypt = require("bcryptjs");
    delete process.env.RESET_TOKEN_DELIVERY; // exercise the real (failing-closed) path

    // Plant a known reset token directly so the delivery channel is irrelevant.
    const rawToken = crypto.randomBytes(32).toString("hex");
    const tokenHash = await bcrypt.hash(rawToken, 10);
    await dbExecute(
      "UPDATE users SET reset_token_hash = $1, reset_token_expires_at = $2 WHERE id = $3",
      [tokenHash, new Date(Date.now() + 3600_000).toISOString(), USER_ID]
    );

    const app = buildApp();
    await withBypassDisabled(async () => {
      const ver = await verOf();
      const oldToken = mint({ ver, iat: Math.floor(Date.now() / 1000) });
      expect((await request(app).get("/api/auth/me").set("Authorization", `Bearer ${oldToken}`)).status).toBe(200);

      const res = await request(app)
        .post("/api/auth/reset-password")
        .send({ email: EMAIL, token: rawToken, newPassword: PASSWORD + "R3" });
      expect(res.status).toBe(200);

      // Pre-reset session rejected.
      expect((await request(app).get("/api/auth/me").set("Authorization", `Bearer ${oldToken}`)).status).toBe(401);

      // The reset minted a NEW session carrying the bumped version — it works.
      const cookies = res.headers["set-cookie"] as unknown as string[];
      const freshToken = cookies.find((c) => c.startsWith("auth-token="))!.split(";")[0].slice("auth-token=".length);
      const meRes = await request(app).get("/api/auth/me").set("Authorization", `Bearer ${freshToken}`);
      expect(meRes.status).toBe(200);
      expect(meRes.body.user.id).toBe(USER_ID);
    });
  }, 30_000);
});

// ─────────────────────────────────────────────────────────────────────────────
// Shared store sanity — the pieces the routes depend on
// ─────────────────────────────────────────────────────────────────────────────
describe("session revocation store", () => {
  it("revokes idempotently and reports state", async () => {
    const jti = newSessionId();
    const exp = Math.floor(Date.now() / 1000) + 600;
    await revokeSession({ jti, ver: 0, id: USER_ID, exp });
    await revokeSession({ jti, ver: 0, id: USER_ID, exp }); // second call must not throw
    expect(await isSessionRevoked(jti)).toBe(true);
    expect(await isSessionValid({ jti, ver: 0, id: USER_ID, exp })).toBe(false);
  }, 20_000);

  it("does not store a record for an already-expired token", async () => {
    const jti = newSessionId();
    await revokeSession({ jti, ver: 0, id: USER_ID, exp: Math.floor(Date.now() / 1000) - 10 });
    expect(await isSessionRevoked(jti)).toBe(false);
  }, 20_000);
});

// Keep the imported symbol referenced for the auth regression suite.
void requireAuth;
