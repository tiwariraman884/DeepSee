import request from "supertest";
import express from "express";
import cors from "cors";
import cookieParser from "cookie-parser";

// ── Build a minimal Express app for testing ──────────────────────────────────
// (avoids starting the actual server on a port)
import authRoutes from "../routes/auth";
import sensorsRoutes from "../routes/sensors";
import pollutionRoutes from "../routes/pollution";
import dashboardRoutes from "../routes/dashboard";
import dronesRoutes from "../routes/drones";
import { mlWorker } from "../lib/mlWorker";
import bcrypt from "bcryptjs";
import { dbExecute } from "../db/adapter";

const app = express();
app.use(cors());
app.use(express.json());
app.use(cookieParser());
app.get("/api/health", (_req, res) => res.json({ status: "ok" }));
app.use("/api/auth", authRoutes);
app.use("/api/sensors", sensorsRoutes);
app.use("/api/pollution", pollutionRoutes);
app.use("/api/dashboard", dashboardRoutes);
app.use("/api/drones", dronesRoutes);

// Warm the resident ML worker BEFORE any test starts: the first spawn ***REMOVED*** model
// load takes ~5-8s, which blows the 5s default per-test timeout if it happens
// inside the first predict call.
// Provision our own admin row rather than relying on whatever the ambient
// development database happens to contain. The password comes from
// ADMIN_PASSWORD (set in jest.setup.ts) and there is deliberately no hardcoded
// fallback — an absent ADMIN_PASSWORD must fail loudly, not become a known secret.
beforeAll(async () => {
  try {
    const hash = bcrypt.hashSync(process.env.ADMIN_PASSWORD!, 10);
    await dbExecute(***REMOVED***
      INSERT INTO users (id, name, email, password, password_hash, role, created_at)
      VALUES ($1, $2, $3, $4, $5, $6, $7)
      ON CONFLICT(id) DO UPDATE SET password = EXCLUDED.password, password_hash = EXCLUDED.password_hash
    ***REMOVED***, [
      "u-test-admin", "Test Admin", "admin@deepsea.io", hash, hash, "admin",
      new Date().toISOString()
    ]);
  } catch (err) {
    throw new Error(
      ***REMOVED***Could not provision the test admin fixture: ${(err as Error).message}. ***REMOVED*** ***REMOVED***
      "ADMIN_PASSWORD must be set."
    );
  }
  try { await mlWorker.ensureStarted(); } catch { /* predict tests will fail loudly */ }
}, 30000);

afterAll(async () => {
  // Kill the resident Python process so Jest exits without open handles and
  // without late stderr logs firing after the test environment is torn down.
  mlWorker.stop();
  // Give the OS a moment to reap the killed child and close its stdio pipes —
  // those pipe handles otherwise keep the event loop alive briefly.
  await new Promise((r) => setTimeout(r, 500));
});

// ── HEALTH ───────────────────────────────────────────────────────────────────
describe("GET /api/health", () => {
  it("returns status ok", async () => {
    const res = await request(app).get("/api/health");
    expect(res.status).toBe(200);
    expect(res.body.status).toBe("ok");
  });
});

// ── AUTH ─────────────────────────────────────────────────────────────────────
describe("POST /api/auth/login", () => {
  it("rejects missing credentials", async () => {
    const res = await request(app).post("/api/auth/login").send({});
    expect(res.status).toBe(400);
    expect(res.body.error).toContain("Validation failed");
  });

  it("rejects wrong password", async () => {
    const res = await request(app)
      .post("/api/auth/login")
      .send({ email: "admin@deepsea.io", password: "wrongpassword" });
    expect(res.status).toBe(401);
  });

  it("logs in successfully with admin credentials", async () => {
    const res = await request(app)
      .post("/api/auth/login")
      .send({ email: "admin@deepsea.io", password: process.env.ADMIN_PASSWORD! });
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.user.email).toBe("admin@deepsea.io");
    expect(res.body.user.role).toBe("admin");
  });
});

// ── SENSORS ──────────────────────────────────────────────────────────────────
describe("GET /api/sensors", () => {
  it("returns sensors array", async () => {
    const res = await request(app).get("/api/sensors");
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.sensors)).toBe(true);
  });
});

describe("POST /api/sensors/predict", () => {
  it("returns Normal for clean ocean data", async () => {
    const res = await request(app)
      .post("/api/sensors/predict")
      .send({ temperature: 3.1, ph: 8.05, salinity: 34.5, oxygen: 5.2, turbidity: 0.4 });
    expect(res.status).toBe(200);
    expect(res.body.status).toBe("success");
    expect(res.body.isAnomaly).toBe(false);
  });

  it("rejects missing fields (invalid reading)", async () => {
    const res = await request(app).post("/api/sensors/predict").send({ temperature: 3.1 });
    expect(res.status).toBe(400);
    expect(res.body.error).toBeTruthy();
  });

  it("returns Anomaly for chemical spill data", async () => {
    const res = await request(app)
      .post("/api/sensors/predict")
      .send({ temperature: 3.1, ph: 6.5, salinity: 34.5, oxygen: 2.1, turbidity: 12.0 });
    expect(res.status).toBe(200);
    expect(res.body.status).toBe("success");
    expect(res.body.isAnomaly).toBe(true);
  });

  it("returns 400 if fields are missing", async () => {
    const res = await request(app)
      .post("/api/sensors/predict")
      .send({ temperature: 3.1 }); // missing ph, salinity, oxygen, turbidity
    expect(res.status).toBe(400);
    expect(res.body.error).toBeTruthy();
  });
});

// ── POLLUTION ────────────────────────────────────────────────────────────────
describe("GET /api/pollution", () => {
  it("returns pollution events array", async () => {
    const res = await request(app).get("/api/pollution");
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.pollution)).toBe(true);
  });
});

// ── DRONES ───────────────────────────────────────────────────────────────────
describe("GET /api/drones", () => {
  it("returns drones array", async () => {
    const res = await request(app).get("/api/drones");
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.drones)).toBe(true);
  });
});
