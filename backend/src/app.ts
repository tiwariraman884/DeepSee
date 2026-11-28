/**
 * Express app factory — the single source of middleware and routes.
 *
 * Two entrypoints consume it:
 *   - src/server.ts  — the long-running server (***REMOVED***npm run dev***REMOVED***, Docker). It adds
 *     listen() plus the background pipeline (ML workers, species classifier,
 *     sensor pipeline).
 *   - this file's default export — the Vercel ***REMOVED***backend***REMOVED*** service. Vercel's
 *     Express preset loads ***REMOVED***src/app.ts***REMOVED*** and expects a default export of the app
 *     (or an ***REMOVED***app.listen***REMOVED*** call); server.ts calls listen() and exports nothing,
 *     so it cannot be the service entrypoint.
 *
 * What a serverless function cannot own, and where it lives instead:
 *   - the ML models: the ***REMOVED***ml***REMOVED*** service, reached over the ML_URL binding (see
 *     lib/mlService.ts). mlWorker/speciesWorker/routes switch to HTTP when set.
 *   - the ESP32 → EventBus → drone pipeline: the backend function is stateless
 *     and scaled to zero, so there is no single process to feed. Sensor data
 *     reaches it through POST /api/sensors/ingest.
 */
import express from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import path from "path";

import helmet from "helmet";

// Loads the repo-root .env first (see src/server.ts for why this import order matters).
import "./lib/env";

import { assertSafeProductionAuth } from "./lib/authMiddleware";
import { rateLimit } from "./lib/rateLimit";

import authRoutes from "./routes/auth";
import dashboardRoutes from "./routes/dashboard";
import analyticsRoutes from "./routes/analytics";
import dronesRoutes from "./routes/drones";
import pollutionRoutes from "./routes/pollution";
import speciesRoutes from "./routes/species";
import sensorsRoutes from "./routes/sensors";
import missionsRoutes from "./routes/missions";
import reportsRoutes from "./routes/reports";
import settingsRoutes from "./routes/settings";
import alertsRoutes from "./routes/alerts";
import demoRoutes from "./routes/demo";
import systemRoutes from "./routes/system";
import visionRoutes from "./routes/vision";

export function createApp() {
  // Fail fast if the process was pointed at test mode outside a real Jest run —
  // see assertSafeProductionAuth(). A startup guard, not a per-request check.
  assertSafeProductionAuth();

  const app = express();

  // ─── Trusted proxy ───────────────────────────────────────────────────────────
  // The rate limiter keys on req.ip. Behind a proxy without ***REMOVED***trust proxy***REMOVED***,
  // req.ip is the proxy address, so every client shares one bucket (limiter
  // useless); with ***REMOVED***trust proxy***REMOVED*** enabled blindly, any client can spoof
  // X-Forwarded-For and escape the limiter entirely.
  //
  // Neither default is safe for every topology, so it is explicit:
  //   TRUST_PROXY unset/"false"  → no proxy in front (local, tests, direct
  //                                container port). Spoofed XFF is ignored.
  //   TRUST_PROXY=1              → exactly one hop (nginx, Traefik, compose
  //                                reverse proxy). XFF trusted only from that
  //                                hop.
  //   TRUST_PROXY=<ip|cidr,...>  → trust a specific proxy list only.
  // Docker compose in this repo publishes port 5000 directly (no proxy), so it
  // leaves this unset — which is what makes the XFF-spoofing test pass.
  const trustProxy = process.env.TRUST_PROXY?.trim();
  if (trustProxy && trustProxy !== "false" && trustProxy !== "0") {
    const value = /^\d***REMOVED***$/.test(trustProxy) ? Number(trustProxy) : trustProxy;
    app.set("trust proxy", value);
    console.log(***REMOVED***[Boot] trust proxy enabled: ${String(value)}***REMOVED***);
  } else if (process.env.NODE_ENV === "production" && !trustProxy) {
    console.log("[Boot] trust proxy disabled — rate limiting uses the socket peer address");
  }

  app.use(helmet());
  // Same-origin: the frontend is served from the same domain and proxies /api here.
  const allowedOrigin = process.env.CORS_ORIGIN || "http://localhost:3000";
  app.use(cors({ origin: allowedOrigin, credentials: true }));
  app.use(express.json({
    limit: "10mb",
    verify: (req: any, _res, buf) => {
      req.rawBody = buf;
    },
  }));
  app.use(cookieParser());
  app.use(express.static(path.join(__dirname, "../public")));

  // API responses are live data; no-store stops the browser revalidating to 304,
  // which client fetches treat as a failure and leave the dashboard stale.
  app.use("/api", (_req, res, next) => {
    res.setHeader("Cache-Control", "no-store");
    next();
  });

  // ─── Rate Limiting ─────────────────────────────────────────────────────────
  const apiLimiter = rateLimit(100, 60_000); // 100 requests per minute per IP
  app.use("/api/", (req, res, next) => {
    // Long-lived SSE streams hold one connection open for minutes; counting
    // every (re)connect against the shared per-IP budget lets a reconnect burst
    // starve real API calls (e.g. demo scenario start → 429). Exempt them.
    if (req.path === "/sensors/stream" || req.path === "/sensors/live") return next();
    return apiLimiter(req, res, next);
  });

  // Distinct window name: a serverless instance boots on demand, so without it
  // the auth limiter's fresh counter would share the general API namespace (or,
  // worse, a call-order-dependent id) and be exhausted by the dashboard's own
  // requests. /me is fetched by both profile cards (twice more under StrictMode)
  // and /logout is not a guessing surface; limiting them at 5/min made normal
  // navigation answer 429 and look logged out.
  const authLimiter = rateLimit(5, 60_000, "auth"); // 5 requests per minute
  app.use(
    "/api/auth",
    (req, res, next) => {
      if (req.path === "/me" || req.path === "/logout") return next();
      return authLimiter(req, res, next);
    },
    authRoutes
  );
  app.use("/api/dashboard", dashboardRoutes);
  app.use("/api/analytics", analyticsRoutes);
  app.use("/api/drones", dronesRoutes);
  app.use("/api/pollution", pollutionRoutes);
  app.use("/api/species", speciesRoutes);
  app.use("/api/sensors", sensorsRoutes);
  app.use("/api/missions", missionsRoutes);
  app.use("/api/reports", reportsRoutes);
  app.use("/api/settings", settingsRoutes);
  app.use("/api/alerts", alertsRoutes);
  app.use("/api/demo", demoRoutes);
  app.use("/api/system", systemRoutes);
  app.use("/api/vision", visionRoutes);

  // ─── Health checks ────────────────────────────────────────────────────────
  // Two different questions, deliberately separate:
  //
  //   GET /api/health   — liveness. Is this process alive and serving? Cheap,
  //                       always 200 while the event loop runs. A container
  //                       restart policy should key off this.
  //   GET /api/ready    — readiness. Can it actually do its job? 200 only when
  //                       the database answers a real query AND the anomaly
  //                       model is loaded (or, for the HTTP ML transport, the
  //                       remote model reports available). 503 otherwise.
  //   GET /api/health   — kept for backwards compatibility, but it now reports
  //                       the same component checks (and does not claim
  //                       "status: ok" when the database is unreachable).
  //
  // A liveness probe that reports the model is fine when the model is broken is
  // the exact failure mode that hides outages, so these never do that.
  const componentChecks = () => {
    const { mlWorker } = require("./lib/mlWorker");
    const { isSensorPipelineActive } = require("./lib/sensorPipeline");

    const { checkStorageHealth } = require("./lib/storageHealth");
    const { resolveDataDir } = require("./db");
    let dbOk = false;
    let dbLatencyMs: number | null = null;
    let dbError: string | null = null;
    let dbInstance: any = null;
    try {
      const { getDb } = require("./db");
      dbInstance = getDb();
      const t0 = process.hrtime.bigint();
      dbInstance.prepare("SELECT 1 AS ok").get();
      dbLatencyMs = Math.round(Number(process.hrtime.bigint() - t0) / 1e6 * 100) / 100;
      dbOk = true;
    } catch (err: any) {
      dbError = err?.message ?? "database unavailable";
    }
    const storage = checkStorageHealth(resolveDataDir(), dbInstance);

    return {
      database: { ok: dbOk, latencyMs: dbLatencyMs, ...(dbError ? { error: dbError } : {}) },
      storage,
      ml: {
        ok: mlWorker.isReady(),
        state: mlWorker.getLifecycleState(),
        transport: process.env.ML_SERVICE_URL ? "http" : "in-process",
      },
      sensorPipeline: { active: isSensorPipelineActive() },
    };
  };

  app.get("/api/health", (_req, res) => {
    const { sseManager } = require("./lib/sseManager");
    const { eventBus } = require("./lib/eventBus");
    const checks = componentChecks();
    // Liveness: the process is up and the database (the only hard dependency
    // for every route) responds. ML degradation is reported, not fatal, because
    // telemetry is still stored without a verdict (see sensorConsumer).
    res.status(checks.database.ok ? 200 : 503).json({
      status: checks.database.ok ? "ok" : "degraded",
      uptime: process.uptime(),
      checks,
      mlWorker: { ready: checks.ml.ok },
      sse: sseManager.getStats(),
      eventBus: eventBus.getStats(),
    });
  });

  app.get("/api/ready", (_req, res) => {
    const checks = componentChecks();
    const ready = checks.database.ok && checks.ml.ok && checks.storage.ok;
    res.status(ready ? 200 : 503).json({
      status: ready ? "ready" : "not_ready",
      uptime: process.uptime(),
      checks,
    });
  });

  // ─── 404 Handler ────────────────────────────────────────────────────────────
  app.use("/api", (_req, res) => {
    res.status(404).json({ error: "Not found" });
  });

  // ─── Error Handler ──────────────────────────────────────────────────────────
  app.use((err: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    console.error("[Server Error]", err);
    res.status(500).json({ error: "Internal server error" });
  });

  return app;
}

// Vercel's Express preset: the default export is the function handler.
export default createApp();
