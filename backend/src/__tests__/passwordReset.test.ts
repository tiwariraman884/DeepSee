/**
 * Password-reset security regression tests (VFD-08).
 *
 * Covers every acceptance criterion from the VFD-08 fix specification:
 *   1. No reset token exposed in HTTP response body.
 *   2. Existing and non-existent accounts receive identical public responses.
 *   3. Excessive requests are rate-limited (429).
 *   4. Expired, invalid and already-consumed tokens are rejected.
 *   5. Concurrent reuse cannot succeed twice.
 *   6. Valid reset works via the RESET_TOKEN_DELIVERY=log test channel.
 *   7. Old sessions are rejected after a successful reset.
 *
 * Token delivery: RESET_TOKEN_DELIVERY=log is set for the test run only.
 * The raw token is captured by spying on process.stderr.write — it is never
 * in the HTTP response.
 */
import request from "supertest";
import express from "express";
import cookieParser from "cookie-parser";
import crypto from "crypto";
import bcrypt from "bcryptjs";

import authRoutes from "../routes/auth";
import { dbExecute, dbQueryOne } from "../db/adapter";
import { clearDenylistForTests, verifyToken } from "../lib/authMiddleware";

const SECRET = process.env.AUTH_SECRET!;

function mintToken(payload: Record<string, unknown>, secret = SECRET): string {
  // Add the claims the real issuer always sets: a unique `jti` (required — an
  // unrevocable token is rejected) and `ver` (session version at mint time).
  const full = { jti: crypto.randomBytes(16).toString("base64url"), ver: 0, ...payload };
  const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
  const body   = Buffer.from(JSON.stringify(full)).toString("base64url");
  const sig    = crypto.createHmac("sha256", secret).update(`${header}.${body}`).digest("base64url");
  return `${header}.${body}.${sig}`;
}

function buildApp() {
  const app = express();
  app.use(express.json());
  app.use(cookieParser());
  app.use("/api/auth", authRoutes);
  return app;
}

/** Intercept process.stderr.write for the duration of `fn`. */
async function captureStderr(fn: () => Promise<void>): Promise<string> {
  let captured = "";
  const original = process.stderr.write.bind(process.stderr);
  (process.stderr as any).write = (chunk: string | Buffer, ...args: any[]) => {
    captured += typeof chunk === "string" ? chunk : chunk.toString();
    return true;
  };
  try {
    await fn();
  } finally {
    (process.stderr as any).write = original;
  }
  return captured;
}

/** Request a reset token and extract it from the stderr log line.
 *  Each call spawns a fresh app instance with a unique IP to avoid exhausting
 *  the shared rate-limiter state set by other tests.
 */
async function getResetToken(email: string): Promise<string> {
  let rawToken = "";
  const stderr = await captureStderr(async () => {
    const uniqueIp = `10.tok.${Date.now()}.${Math.floor(Math.random() * 255)}`;
    const localApp = express();
    localApp.set("trust proxy", 1);
    localApp.use(express.json());
    localApp.use(cookieParser());
    localApp.use("/api/auth", authRoutes);
    await request(localApp)
      .post("/api/auth/forgot-password")
      .set("X-Forwarded-For", uniqueIp)
      .send({ email });
  });
  const m = stderr.match(/token=([0-9a-f]{64})/);
  if (m) rawToken = m[1];
  return rawToken;
}

/** POST /api/auth/reset-password on a fresh app instance with a unique IP. */
async function resetPassword(email: string, token: string, newPassword: string) {
  const uniqueIp = `10.rst.${Date.now()}.${Math.floor(Math.random() * 255)}`;
  const localApp = express();
  localApp.set("trust proxy", 1);
  localApp.use(express.json());
  localApp.use(cookieParser());
  localApp.use("/api/auth", authRoutes);
  return request(localApp)
    .post("/api/auth/reset-password")
    .set("X-Forwarded-For", uniqueIp)
    .send({ email, token, newPassword });
}

const TEST_EMAIL = "pr-test@deepsea.test";
const TEST_EMAIL_MISSING = "pr-nobody@deepsea.test";
const TEST_PW_INITIAL = crypto.randomBytes(10).toString("hex");
const TEST_PW_NEW = crypto.randomBytes(10).toString("hex") + "A1";

const app = buildApp();

beforeAll(async () => {
  // Set delivery channel for all tests in this suite.
  process.env.RESET_TOKEN_DELIVERY = "log";

  // Ensure the additive reset-token columns exist before seeding the user.
  // The route creates them lazily on first request; in tests we seed first.
  try { await dbExecute("ALTER TABLE users ADD COLUMN reset_token_hash TEXT", []); } catch { /* exists */ }
  try { await dbExecute("ALTER TABLE users ADD COLUMN reset_token_expires_at TEXT", []); } catch { /* exists */ }

  const hash = await bcrypt.hash(TEST_PW_INITIAL, 10);
  await dbExecute(
    `INSERT INTO users (id, name, email, password, password_hash, role, created_at)
     VALUES ($1, 'PR Test User', $2, '', $3, 'user', now())
     ON CONFLICT (id) DO UPDATE SET
       password_hash = EXCLUDED.password_hash,
       password_changed_at = NULL,
       reset_token_hash = NULL,
       reset_token_expires_at = NULL`,
    ["u-pr-test", TEST_EMAIL, hash]
  );
});

afterAll(async () => {
  delete process.env.RESET_TOKEN_DELIVERY;
  await clearDenylistForTests();
});

// ── 1. No token in response body ─────────────────────────────────────────────
describe("1 — No token in HTTP response", () => {
  it("forgot-password does not include a token in the response body", async () => {
    const res = await request(app)
      .post("/api/auth/forgot-password")
      .send({ email: TEST_EMAIL });
    expect(res.status).toBe(200);
    const body = JSON.stringify(res.body);
    expect(body).not.toMatch(/_devResetToken/);
    expect(body).not.toMatch(/_devNote/);
    // No 64-hex-char token value present
    expect(body).not.toMatch(/[0-9a-f]{64}/);
  });
});

// ── 2. Account enumeration prevention ────────────────────────────────────────
describe("2 — Identical responses for existing and missing accounts", () => {
  it("existing account returns 200 with canonical message", async () => {
    const res = await request(app)
      .post("/api/auth/forgot-password")
      .send({ email: TEST_EMAIL });
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(typeof res.body.message).toBe("string");
  });

  it("non-existent account returns identical 200 with identical message", async () => {
    const resExisting = await request(app)
      .post("/api/auth/forgot-password")
      .send({ email: TEST_EMAIL });
    const resMissing = await request(app)
      .post("/api/auth/forgot-password")
      .send({ email: TEST_EMAIL_MISSING });
    expect(resMissing.status).toBe(resExisting.status);
    expect(resMissing.body.message).toBe(resExisting.body.message);
    expect(resMissing.body.success).toBe(resExisting.body.success);
    // Missing account must not return any extra fields
    expect(Object.keys(resMissing.body).sort()).toEqual(Object.keys(resExisting.body).sort());
  });
});

// ── 3. Rate limiting ──────────────────────────────────────────────────────────
describe("3 — Rate limiting", () => {
  it("forgot-password returns 429 after 5 requests from the same IP", async () => {
    // Use a unique IP-like header to avoid colliding with other test counters.
    // Express uses req.ip; in supertest this resolves to ::1 / 127.0.0.1.
    // We override via X-Forwarded-For after enabling trust proxy on a local copy.
    const localApp = express();
    localApp.set("trust proxy", 1);
    localApp.use(express.json());
    localApp.use(cookieParser());
    localApp.use("/api/auth", authRoutes);

    const fakeIp = `10.rl.${Date.now()}.1`;
    let lastStatus = 0;
    for (let i = 0; i < 7; i++) {
      const res = await request(localApp)
        .post("/api/auth/forgot-password")
        .set("X-Forwarded-For", fakeIp)
        .send({ email: TEST_EMAIL });
      lastStatus = res.status;
    }
    expect(lastStatus).toBe(429);
  }, 30_000);

  it("reset-password returns 429 after 10 requests from the same IP", async () => {
    const localApp = express();
    localApp.set("trust proxy", 1);
    localApp.use(express.json());
    localApp.use(cookieParser());
    localApp.use("/api/auth", authRoutes);

    const fakeIp = `10.rl.${Date.now()}.2`;
    let lastStatus = 0;
    for (let i = 0; i < 12; i++) {
      const res = await request(localApp)
        .post("/api/auth/reset-password")
        .set("X-Forwarded-For", fakeIp)
        .send({ email: TEST_EMAIL, token: "badtoken", newPassword: "whatever123" });
      lastStatus = res.status;
    }
    expect(lastStatus).toBe(429);
  }, 30_000);
});

// ── 4. Token validation ───────────────────────────────────────────────────────
describe("4 — Token validation", () => {
  it("rejects an invalid token", async () => {
    const res = await request(app)
      .post("/api/auth/reset-password")
      .send({ email: TEST_EMAIL, token: "0".repeat(64), newPassword: "newPassw0rd" });
    expect(res.status).toBe(400);
  });

  it("rejects a missing token", async () => {
    const res = await request(app)
      .post("/api/auth/reset-password")
      .send({ email: TEST_EMAIL, token: "", newPassword: "newPassw0rd" });
    expect(res.status).toBe(400);
  });

  it("rejects a token for a non-existent account without leaking account existence", async () => {
    const res = await request(app)
      .post("/api/auth/reset-password")
      .send({ email: TEST_EMAIL_MISSING, token: "a".repeat(64), newPassword: "newPassw0rd" });
    expect(res.status).toBe(400);
    expect(res.body.error.message).toBe("Invalid or expired reset token.");
  });

  it("rejects an expired token", async () => {
    const expiredHash = await bcrypt.hash("expiredtoken", 10);
    const pastExpiry = new Date(Date.now() - 1000).toISOString();
    await dbExecute(
      "UPDATE users SET reset_token_hash = $1, reset_token_expires_at = $2 WHERE id = $3",
      [expiredHash, pastExpiry, "u-pr-test"]
    );
    const res = await request(app)
      .post("/api/auth/reset-password")
      .send({ email: TEST_EMAIL, token: "expiredtoken", newPassword: "newPassw0rd" });
    expect(res.status).toBe(400);
    expect(res.body.error.message).toBe("Invalid or expired reset token.");
    // Clean up
    await dbExecute(
      "UPDATE users SET reset_token_hash = NULL, reset_token_expires_at = NULL WHERE id = $1",
      ["u-pr-test"]
    );
  });

  it("rejects a short new password", async () => {
    const rawToken = await getResetToken(TEST_EMAIL);
    expect(rawToken).toHaveLength(64);
    const res = await request(app)
      .post("/api/auth/reset-password")
      .send({ email: TEST_EMAIL, token: rawToken, newPassword: "short" });
    expect(res.status).toBe(400);
    // Token still valid — clean up
    await dbExecute(
      "UPDATE users SET reset_token_hash = NULL, reset_token_expires_at = NULL WHERE id = $1",
      ["u-pr-test"]
    );
  });
});

// ── 5. Concurrent reuse prevention ───────────────────────────────────────────
describe("5 — Concurrent reuse", () => {
  it("only one of two concurrent resets with the same token succeeds", async () => {
    const rawToken = await getResetToken(TEST_EMAIL);
    expect(rawToken).toHaveLength(64);

    const pw1 = crypto.randomBytes(8).toString("hex") + "A1";
    const pw2 = crypto.randomBytes(8).toString("hex") + "A2";

    // Fire both requests in parallel.
    const [r1, r2] = await Promise.all([
      request(app)
        .post("/api/auth/reset-password")
        .send({ email: TEST_EMAIL, token: rawToken, newPassword: pw1 }),
      request(app)
        .post("/api/auth/reset-password")
        .send({ email: TEST_EMAIL, token: rawToken, newPassword: pw2 }),
    ]);

    const statuses = [r1.status, r2.status].sort();
    // One succeeds (200), the other is rejected (400 — token already consumed).
    expect(statuses).toEqual([200, 400]);
  }, 20_000);
});

// ── 6. Successful reset via test delivery channel ────────────────────────────
describe("6 — Valid reset via RESET_TOKEN_DELIVERY=log", () => {
  it("full flow: request → capture token from stderr → reset password → new login works", async () => {
    // Re-seed user with known password so we can re-login after reset.
    const initHash = await bcrypt.hash(TEST_PW_INITIAL, 10);
    await dbExecute(
      `UPDATE users SET password_hash = $1, password = '', password_changed_at = NULL,
       reset_token_hash = NULL, reset_token_expires_at = NULL WHERE id = $2`,
      [initHash, "u-pr-test"]
    );

    const rawToken = await getResetToken(TEST_EMAIL);
    expect(rawToken).toHaveLength(64);

    const resetRes = await request(app)
      .post("/api/auth/reset-password")
      .send({ email: TEST_EMAIL, token: rawToken, newPassword: TEST_PW_NEW });
    expect(resetRes.status).toBe(200);
    expect(resetRes.body.success).toBe(true);

    // New password works at login.
    const loginRes = await request(app)
      .post("/api/auth/login")
      .send({ email: TEST_EMAIL, password: TEST_PW_NEW });
    expect(loginRes.status).toBe(200);
    expect(loginRes.body.user.email).toBe(TEST_EMAIL);

    // Old password no longer works.
    const oldLoginRes = await request(app)
      .post("/api/auth/login")
      .send({ email: TEST_EMAIL, password: TEST_PW_INITIAL });
    expect(oldLoginRes.status).toBe(401);
  }, 20_000);
});

// ── 8. Delivery guard — RESET_TOKEN_DELIVERY=log blocked in production ────────
describe("8 — Delivery guard", () => {
  it("does not write token to stderr when NODE_ENV=production, even with RESET_TOKEN_DELIVERY=log", async () => {
    const origEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = "production";
    try {
      let stderrOutput = "";
      const originalWrite = process.stderr.write.bind(process.stderr);
      (process.stderr as any).write = (chunk: string | Buffer, ...args: any[]) => {
        stderrOutput += typeof chunk === "string" ? chunk : chunk.toString();
        return true;
      };
      try {
        const uniqueIp = `10.guard.${Date.now()}.1`;
        const localApp = express();
        localApp.set("trust proxy", 1);
        localApp.use(express.json());
        localApp.use(cookieParser());
        localApp.use("/api/auth", authRoutes);
        await request(localApp)
          .post("/api/auth/forgot-password")
          .set("X-Forwarded-For", uniqueIp)
          .send({ email: TEST_EMAIL });
      } finally {
        (process.stderr as any).write = originalWrite;
      }
      // No token must appear in stderr output even when RESET_TOKEN_DELIVERY=log
      expect(stderrOutput).not.toMatch(/\[Auth:dev\] reset-token/);
      expect(stderrOutput).not.toMatch(/token=[0-9a-f]{64}/);
    } finally {
      process.env.NODE_ENV = origEnv;
    }
  });
});

// ── 9. Hash-bound atomic consumption ─────────────────────────────────────────
describe("9 — Hash-bound atomic consumption", () => {
  it("rejects reset-password when a newer forgot-password overwrote the hash between verify and consume", async () => {
    // Seed a valid token for the user.
    const rawToken1 = await getResetToken(TEST_EMAIL);
    expect(rawToken1).toHaveLength(64);

    // Read the hash that was just stored.
    const userRow = await dbQueryOne<any>(
      "SELECT reset_token_hash FROM users WHERE id = $1",
      ["u-pr-test"]
    );
    expect(userRow?.reset_token_hash).toBeTruthy();

    // Simulate a concurrent forgot-password overwriting the hash AFTER bcrypt.compare
    // but BEFORE the UPDATE in reset-password — by directly writing a new hash.
    const rawToken2 = crypto.randomBytes(32).toString("hex");
    const hash2 = await bcrypt.hash(rawToken2, 10);
    const futureExpiry = new Date(Date.now() + 3600_000).toISOString();
    await dbExecute(
      "UPDATE users SET reset_token_hash = $1, reset_token_expires_at = $2 WHERE id = $3",
      [hash2, futureExpiry, "u-pr-test"]
    );

    // Now attempt to consume rawToken1 — the stored hash no longer matches.
    const res = await resetPassword(TEST_EMAIL, rawToken1, "secureNewPw1!");
    expect(res.status).toBe(400);
    expect(res.body.error.message).toBe("Invalid or expired reset token.");

    // rawToken2 (the replacement) should still work.
    const res2 = await resetPassword(TEST_EMAIL, rawToken2, "secureNewPw2!");
    expect(res2.status).toBe(200);
  }, 20_000);

  it("rejects reset-password when token expires between SELECT and UPDATE", async () => {
    // Directly plant a token that is already expired.
    const rawToken = crypto.randomBytes(32).toString("hex");
    const tokenHash = await bcrypt.hash(rawToken, 10);
    // expires_at is in the past — the UPDATE's `reset_token_expires_at > now()` guard
    // will return rowCount=0 even though bcrypt.compare would succeed.
    const pastExpiry = new Date(Date.now() - 500).toISOString();
    await dbExecute(
      "UPDATE users SET reset_token_hash = $1, reset_token_expires_at = $2 WHERE id = $3",
      [tokenHash, pastExpiry, "u-pr-test"]
    );

    const res = await resetPassword(TEST_EMAIL, rawToken, "secureNewPw3!");
    expect(res.status).toBe(400);
    expect(res.body.error.message).toBe("Invalid or expired reset token.");

    // Clean up
    await dbExecute(
      "UPDATE users SET reset_token_hash = NULL, reset_token_expires_at = NULL WHERE id = $1",
      ["u-pr-test"]
    );
  }, 20_000);
});
describe("7 — Old sessions rejected after reset", () => {
  it("a session issued before reset-password is rejected afterwards", async () => {
    // Re-seed the user.
    const initHash = await bcrypt.hash(TEST_PW_INITIAL, 10);
    await dbExecute(
      `UPDATE users SET password_hash = $1, password = '', password_changed_at = NULL,
       reset_token_hash = NULL, reset_token_expires_at = NULL WHERE id = $2`,
      [initHash, "u-pr-test"]
    );

    // Mint a session token backdated 60 s (simulates pre-reset session).
    const preResetIat = Math.floor(Date.now() / 1000) - 60;
    const oldToken = mintToken({ id: "u-pr-test", role: "user", iat: preResetIat, exp: preResetIat + 3600 });

    // Verify the token is structurally valid before the reset.
    const beforeReset = verifyToken(oldToken);
    expect(beforeReset).not.toBeNull();

    // Perform the reset.
    const rawToken = await getResetToken(TEST_EMAIL);
    expect(rawToken).toHaveLength(64);
    const resetRes = await resetPassword(TEST_EMAIL, rawToken, TEST_PW_NEW);
    expect(resetRes.status).toBe(200);

    // The old session token is now invalidated by the bumped session version
    // (VFD-06). Exercise the real JWT path via /me — no test-auth bypass.
    // We need an app WITHOUT the test-auth bypass so the real JWT path is exercised.
    const noBypassEnv = process.env.ALLOW_TEST_AUTH_BYPASS;
    delete process.env.ALLOW_TEST_AUTH_BYPASS;
    try {
      const meRes = await request(app)
        .get("/api/auth/me")
        .set("Authorization", `Bearer ${oldToken}`);
      expect(meRes.status).toBe(401);
    } finally {
      if (noBypassEnv !== undefined) process.env.ALLOW_TEST_AUTH_BYPASS = noBypassEnv;
    }
  }, 20_000);
});
