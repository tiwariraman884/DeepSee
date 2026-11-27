/**
 * Authentication / authorisation regression suite.
 *
 * Every case here corresponds to a defect that existed in this codebase or to a
 * control that was added in response. They are written against the REAL
 * middleware and routes (no mocks of the security logic itself), using locally
 * minted tokens so no test depends on ambient session state.
 *
 * Note: jest.setup.ts enables ALLOW_TEST_AUTH_BYPASS, which short-circuits
 * requireAuth. ***REMOVED***withBypassDisabled()***REMOVED*** temporarily removes that opt-in so the
 * genuine verification path is exercised, then restores it in ***REMOVED***finally***REMOVED*** so later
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
import { getDb } from "../db";

const SECRET = process.env.AUTH_SECRET!;

const app = express();
app.use(express.json());
app.use(cookieParser());
app.use("/api/auth", authRoutes);
app.use("/api/settings", settingsRoutes);
app.use("/api/sensors", sensorsRoutes);

/** Mint an HS256 token the way routes/auth.ts does. */
function mint(payload: Record<string, unknown>, secret = SECRET): string {
  const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const sig = crypto.createHmac("sha256", secret).update(***REMOVED***${header}.${body}***REMOVED***).digest("base64url");
  return ***REMOVED***${header}.${body}.${sig}***REMOVED***;
}

const future = () => Math.floor(Date.now() / 1000) ***REMOVED*** 3600;
const past = () => Math.floor(Date.now() / 1000) - 60;

/** Run ***REMOVED***fn***REMOVED*** with the test-only auth bypass disabled (real verification path). */
async function withBypassDisabled<T>(fn: () => Promise<T>): Promise<T> {
  const previous = process.env.ALLOW_TEST_AUTH_BYPASS;
  process.env.ALLOW_TEST_AUTH_BYPASS = "false";
  try {
    return await fn();
  } finally {
    process.env.ALLOW_TEST_AUTH_BYPASS = previous;
  }
}

beforeAll(() => {
  const db = getDb();
  // Two ordinary users so horizontal-access cases are meaningful.
  db.prepare(***REMOVED***
    INSERT INTO users (id, name, email, password, role, created_at)
    VALUES ('u-sec-alice', 'Alice', 'alice@example.test', '', 'user', datetime('now'))
    ON CONFLICT(email) DO UPDATE SET name = excluded.name, role = excluded.role
  ***REMOVED***).run();
  db.prepare(***REMOVED***
    INSERT INTO users (id, name, email, password, role, created_at)
    VALUES ('u-sec-bob', 'Bob', 'bob@example.test', '', 'user', datetime('now'))
    ON CONFLICT(email) DO UPDATE SET name = excluded.name, role = excluded.role
  ***REMOVED***).run();
});

describe("verifyToken — JWT verification", () => {
  it("accepts a correctly signed, unexpired token", () => {
    const t = mint({ id: "u-sec-alice", role: "user", exp: future() });
    expect(verifyToken(t)).toMatchObject({ id: "u-sec-alice", role: "user" });
  });

  it("rejects a payload tampered with after signing", () => {
    const t = mint({ id: "u-sec-alice", role: "user", exp: future() });
    const [h, , s] = t.split(".");
    const evilBody = Buffer.from(JSON.stringify({ id: "u-sec-bob", role: "admin", exp: future() })).toString("base64url");
    expect(verifyToken(***REMOVED***${h}.${evilBody}.${s}***REMOVED***)).toBeNull();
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

  it("rejects an alg=none token (algorithm confusion)", () => {
    const header = Buffer.from(JSON.stringify({ alg: "none", typ: "JWT" })).toString("base64url");
    const body = Buffer.from(JSON.stringify({ id: "u-sec-alice", role: "admin", exp: future() })).toString("base64url");
    expect(verifyToken(***REMOVED***${header}.${body}.***REMOVED***)).toBeNull();
    expect(verifyToken(***REMOVED***${header}.${body}***REMOVED***)).toBeNull();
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
        .set("Authorization", ***REMOVED***Bearer ${mint({ id: "u-sec-alice", role: "admin", exp: future() }, "wrong")}***REMOVED***);
      expect(res.status).toBe(401);
    });
  });

  it("accepts a genuine Bearer token", async () => {
    await withBypassDisabled(async () => {
      const res = await request(app)
        .get("/api/settings")
        .set("Authorization", ***REMOVED***Bearer ${mint({ id: "u-sec-alice", role: "user", exp: future() })}***REMOVED***);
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
      getDb().prepare("DELETE FROM user_settings WHERE user_id = 'u-sec-bob'").run();
      const res = await request(app)
        .get("/api/settings")
        .set("Authorization", ***REMOVED***Bearer ${mint({ id: "u-sec-bob", role: "user", exp: future() })}***REMOVED***);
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
        .set("Cookie", ***REMOVED***auth-token=eyJhbGciOiJIUzI1NiJ9.${forgedBody}.forged***REMOVED***);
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
        .set("Authorization", ***REMOVED***Bearer ${alice()}***REMOVED***)
        .send({ fullName: { $ne: null } });
      expect(res.status).toBe(400);
      expect(res.body.error).toBe("Validation failed");
    });
  });

  it("rejects an invalid email", async () => {
    await withBypassDisabled(async () => {
      const res = await request(app)
        .patch("/api/auth/profile")
        .set("Authorization", ***REMOVED***Bearer ${alice()}***REMOVED***)
        .send({ email: "not-an-email" });
      expect(res.status).toBe(400);
    });
  });

  it("rejects a privilege-escalation attempt (role is not a profile field)", async () => {
    await withBypassDisabled(async () => {
      const res = await request(app)
        .patch("/api/auth/profile")
        .set("Authorization", ***REMOVED***Bearer ${alice()}***REMOVED***)
        .send({ role: "admin" });
      expect(res.status).toBe(400);
      const row = getDb().prepare("SELECT role FROM users WHERE id = 'u-sec-alice'").get() as any;
      expect(row.role).toBe("user");
    });
  });

  it("cannot target another user via body id, and does not leak internals on failure", async () => {
    await withBypassDisabled(async () => {
      const res = await request(app)
        .patch("/api/auth/profile")
        .set("Authorization", ***REMOVED***Bearer ${alice()}***REMOVED***)
        .send({ id: "u-sec-bob", userId: "u-sec-bob", fullName: "Hacked" });
      // Unknown keys are rejected outright now.
      expect(res.status).toBe(400);
      const bob = getDb().prepare("SELECT name FROM users WHERE id = 'u-sec-bob'").get() as any;
      expect(bob.name).toBe("Bob");
      expect(res.body.error).not.toMatch(/SQLITE|stack|at Object/i);
    });
  });

  it("accepts a valid update on the caller's own row", async () => {
    await withBypassDisabled(async () => {
      const res = await request(app)
        .patch("/api/auth/profile")
        .set("Authorization", ***REMOVED***Bearer ${alice()}***REMOVED***)
        .send({ fullName: "Alice Updated" });
      expect(res.status).toBe(200);
      expect(res.body.user.name).toBe("Alice Updated");
    });
  });
});

describe("device ingest — sensors are bound to the authenticated device", () => {
  const DEVICE = { id: "esp32_001", key: "test-device-secret" };

  beforeAll(() => {
    process.env.ESP32_DEVICE_KEYS = ***REMOVED***esp32_001:${DEVICE.key}***REMOVED***;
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
