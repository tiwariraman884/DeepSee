/**
 * Authentication / authorisation regression suite.
 *
 * Every case here corresponds to a defect that existed in this codebase or to a
 * control that was added in response. They are written against the REAL
 * middleware and routes (no mocks of the security logic itself), using locally
 * minted tokens so no test depends on ambient session state.
 *
 * Note: jest.setup.ts enables ALLOW_TEST_AUTH_BYPASS, which short-circuits
 * requireAuth. `withBypassDisabled()` temporarily removes that opt-in so the
 * genuine verification path is exercised, then restores it in `finally` so later
 * suites are unaffected.
 */
import request from "supertest";
import express from "express";
import cookieParser from "cookie-parser";
import crypto from "crypto";

import authRoutes from "../routes/auth";
import settingsRoutes from "../routes/settings";
import sensorsRoutes from "../routes/sensors";
import { verifyToken, requireAuth } from "../lib/authMiddleware";
import { dbExecute, dbQueryOne } from "../db/adapter";

const SECRET = process.env.AUTH_SECRET!;

const app = express();
app.use(express.json());
app.use(cookieParser());
app.use("/api/auth", authRoutes);
app.use("/api/settings", settingsRoutes);
app.use("/api/sensors", sensorsRoutes);

/** Mint an HS256 token the way routes/auth.ts does.
 *  A unique `jti` is required (an unrevocable token is rejected) and `ver`
 *  defaults to 0, matching a user whose session version was never bumped.
 */
function mint(payload: Record<string, unknown>, secret = SECRET): string {
  const full = { jti: crypto.randomBytes(16).toString("base64url"), ver: 0, ...payload };
  const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
  const body = Buffer.from(JSON.stringify(full)).toString("base64url");
  const sig = crypto.createHmac("sha256", secret).update(`${header}.${body}`).digest("base64url");
  return `${header}.${body}.${sig}`;
}

const future = () => Math.floor(Date.now() / 1000) + 3600;
const past = () => Math.floor(Date.now() / 1000) - 60;

/** Run `fn` with the test-only auth bypass disabled (real verification path). */
async function withBypassDisabled<T>(fn: () => Promise<T>): Promise<T> {
  const previous = process.env.ALLOW_TEST_AUTH_BYPASS;
  process.env.ALLOW_TEST_AUTH_BYPASS = "false";
  try {
    return await fn();
  } finally {
    process.env.ALLOW_TEST_AUTH_BYPASS = previous;
  }
}

beforeAll(async () => {
  await dbExecute(`
    INSERT INTO users (id, name, email, password, role, created_at)
    VALUES ('u-sec-alice', 'Alice', 'alice@example.test', '', 'user', now())
    ON CONFLICT(id) DO UPDATE SET name = EXCLUDED.name, role = EXCLUDED.role
  `);
  await dbExecute(`
    INSERT INTO users (id, name, email, password, role, created_at)
    VALUES ('u-sec-bob', 'Bob', 'bob@example.test', '', 'user', now())
    ON CONFLICT(id) DO UPDATE SET name = EXCLUDED.name, role = EXCLUDED.role
  `);
});

describe("verifyToken — JWT verification", () => {
  it("accepts a correctly signed, unexpired token", () => {
    const t = mint({ id: "u-sec-alice", role: "user", exp: future() });
    expect(verifyToken(t)).toMatchObject({ id: "u-sec-alice", role: "user" });
  });

  it("rejects a payload tampered with after signing", () => {
    const t = mint({ id: "u-sec-alice", role: "user", exp: future() });
    const [h, , s] = t.split(".");
    const evilBody = Buffer.from(JSON.stringify({ id: "u-sec-bob", role: "admin", exp: future(), jti: "x", ver: 0 })).toString("base64url");
    expect(verifyToken(`${h}.${evilBody}.${s}`)).toBeNull();
  });

  it("rejects a token signed with a different secret", () => {
    const t = mint({ id: "u-sec-alice", role: "user", exp: future() }, "some-other-secret-value");
    expect(verifyToken(t)).toBeNull();
  });

  it("rejects an expired token", () => {
    expect(verifyToken(mint({ id: "u-sec-alice", role: "user", exp: past() }))).toBeNull();
  });

  it("rejects a token with NO exp claim (previously honoured forever)", () => {
    expect(verifyToken(mint({ id: "u-sec-alice", role: "user" }))).toBeNull();
  });

  it("rejects a token with missing identity claims", () => {
    expect(verifyToken(mint({ role: "user", exp: future() }))).toBeNull();
    expect(verifyToken(mint({ id: "u-sec-alice", exp: future() }))).toBeNull();
    expect(verifyToken(mint({ id: "", role: "user", exp: future() }))).toBeNull();
  });

  it("rejects a token with no jti (unrevocable tokens are not accepted)", () => {
    // `mint` always adds a jti; strip it to simulate a pre-revocation token.
    const t = mint({ id: "u-sec-alice", role: "user", exp: future() });
    const [h, , s] = t.split(".");
    const body = Buffer.from(JSON.stringify({ id: "u-sec-alice", role: "user", exp: future(), ver: 0 })).toString("base64url");
    const sig = crypto.createHmac("sha256", SECRET).update(`${h}.${body}`).digest("base64url");
    expect(verifyToken(`${h}.${body}.${sig}`)).toBeNull();
    void s;
  });

  it("rejects an alg=none token (algorithm confusion)", () => {
    const header = Buffer.from(JSON.stringify({ alg: "none", typ: "JWT" })).toString("base64url");
    const body = Buffer.from(JSON.stringify({ id: "u-sec-alice", role: "admin", exp: future() })).toString("base64url");
    expect(verifyToken(`${header}.${body}.`)).toBeNull();
    expect(verifyToken(`${header}.${body}`)).toBeNull();
  });

  it("rejects malformed tokens", () => {
    expect(verifyToken("not.a.jwt")).toBeNull();
    expect(verifyToken("")).toBeNull();
    expect(verifyToken("a.b.c.d")).toBeNull();
  });
});

describe("requireAuth — enforced on real routes", () => {
  it("returns 401 with no credentials", async () => {
    await withBypassDisabled(async () => {
      const res = await request(app).get("/api/settings");
      expect(res.status).toBe(401);
    });
  });

  it("returns 401 for a forged Bearer token", async () => {
    await withBypassDisabled(async () => {
      const res = await request(app)
        .get("/api/settings")
        .set("Authorization", `Bearer ${mint({ id: "u-sec-alice", role: "admin", exp: future() }, "wrong")}`);
      expect(res.status).toBe(401);
    });
  });

  it("accepts a genuine Bearer token", async () => {
    await withBypassDisabled(async () => {
      const res = await request(app)
        .get("/api/settings")
        .set("Authorization", `Bearer ${mint({ id: "u-sec-alice", role: "user", exp: future() })}`);
      expect(res.status).toBe(200);
    });
  });

  it("does not authenticate from X-API-Key when API_KEY is unset", async () => {
    await withBypassDisabled(async () => {
      const previous = process.env.API_KEY;
      delete process.env.API_KEY;
      try {
        for (const value of ["undefined", "null", "", "anything"]) {
          const res = await request(app).get("/api/settings").set("X-API-Key", value);
          expect(res.status).toBe(401);
        }
      } finally {
        if (previous !== undefined) process.env.API_KEY = previous;
      }
    });
  });

  it("exports requireAuth as a function (route wiring sanity)", () => {
    expect(typeof requireAuth).toBe("function");
  });
});

describe("settings — identity is never fabricated or borrowed", () => {
  it("returns the caller's own identity, not the administrator's", async () => {
    await withBypassDisabled(async () => {
      // Bob has no saved settings row; the old merge returned the admin profile.
      await dbExecute("DELETE FROM user_settings WHERE user_id = 'u-sec-bob'");
      const res = await request(app)
        .get("/api/settings")
        .set("Authorization", `Bearer ${mint({ id: "u-sec-bob", role: "user", exp: future() })}`);
      expect(res.status).toBe(200);
      expect(res.body.profile.fullName).toBe("Bob");
      expect(res.body.profile.email).toBe("bob@example.test");
      expect(JSON.stringify(res.body)).not.toContain("admin@deepsea.io");
      expect(JSON.stringify(res.body)).not.toContain("DeepSea Admin");
    });
  });

  it("does not honour an unsigned session cookie selecting another user", async () => {
    await withBypassDisabled(async () => {
      const forgedBody = Buffer.from(JSON.stringify({ id: "u-sec-bob", role: "admin" })).toString("base64url");
      const res = await request(app)
        .get("/api/settings")
        .set("Cookie", `auth-token=eyJhbGciOiJIUzI1NiJ9.${forgedBody}.forged`);
      expect(res.status).toBe(401);
    });
  });
});

describe("PATCH /api/auth/profile — validation", () => {
  const alice = () => mint({ id: "u-sec-alice", role: "user", exp: future() });

  it("rejects a non-string name", async () => {
    await withBypassDisabled(async () => {
      const res = await request(app)
        .patch("/api/auth/profile")
        .set("Authorization", `Bearer ${alice()}`)
        .send({ fullName: { $ne: null } });
      expect(res.status).toBe(400);
      expect(res.body.error).toBe("Validation failed");
    });
  });

  it("rejects an invalid email", async () => {
    await withBypassDisabled(async () => {
      const res = await request(app)
        .patch("/api/auth/profile")
        .set("Authorization", `Bearer ${alice()}`)
        .send({ email: "not-an-email" });
      expect(res.status).toBe(400);
    });
  });

  it("rejects a privilege-escalation attempt (role is not a profile field)", async () => {
    await withBypassDisabled(async () => {
      const res = await request(app)
        .patch("/api/auth/profile")
        .set("Authorization", `Bearer ${alice()}`)
        .send({ role: "admin" });
      expect(res.status).toBe(400);
      const row = await dbQueryOne<any>("SELECT role FROM users WHERE id = 'u-sec-alice'");
      expect(row.role).toBe("user");
    });
  });

  it("cannot target another user via body id, and does not leak internals on failure", async () => {
    await withBypassDisabled(async () => {
      const res = await request(app)
        .patch("/api/auth/profile")
        .set("Authorization", `Bearer ${alice()}`)
        .send({ id: "u-sec-bob", userId: "u-sec-bob", fullName: "Hacked" });
      // Unknown keys are rejected outright now.
      expect(res.status).toBe(400);
      const bob = await dbQueryOne<any>("SELECT name FROM users WHERE id = 'u-sec-bob'");
      expect(bob.name).toBe("Bob");
      expect(res.body.error).not.toMatch(/SQLITE|stack|at Object/i);
    });
  });

  it("accepts a valid update on the caller's own row", async () => {
    await withBypassDisabled(async () => {
      const res = await request(app)
        .patch("/api/auth/profile")
        .set("Authorization", `Bearer ${alice()}`)
        .send({ fullName: "Alice Updated" });
      expect(res.status).toBe(200);
      expect(res.body.user.name).toBe("Alice Updated");
    });
  });
});

describe("device ingest — sensors are bound to the authenticated device", () => {
  const DEVICE = { id: "esp32_001", key: "test-device-secret" };

  beforeAll(() => {
    process.env.ESP32_DEVICE_KEYS = `esp32_001:${DEVICE.key}`;
  });

  it("rejects telemetry claiming another sensor's id (403 SENSOR_SCOPE_DENIED)", async () => {
    await withBypassDisabled(async () => {
      const res = await request(app)
        .post("/api/sensors/ingest")
        .set({ "X-Device-Id": DEVICE.id, "X-Device-Key": DEVICE.key })
        .send({ sensorId: "sensor-001", temperature: 3.1 });
      expect(res.status).toBe(403);
      expect(res.body.code).toBe("SENSOR_SCOPE_DENIED");
    });
  });

  it("accepts telemetry for its own authorised sensor id", async () => {
    await withBypassDisabled(async () => {
      const res = await request(app)
        .post("/api/sensors/ingest")
        .set({ "X-Device-Id": DEVICE.id, "X-Device-Key": DEVICE.key })
        .send({ sensorId: DEVICE.id, temperature: 3.1 });
      // 202 when the pipeline is up, 503 when it is not — either way the request
      // was AUTHORISED (not 403), which is what this case asserts.
      expect([202, 503]).toContain(res.status);
      expect(res.status).not.toBe(403);
    });
  });
});
