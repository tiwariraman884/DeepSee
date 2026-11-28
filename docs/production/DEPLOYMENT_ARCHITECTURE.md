# DeepSea Guardian — Deployment Architecture

**Date:** 2026-11-28  
**Public Deployment Status:** ***REMOVED***BLOCKED***REMOVED*** on Gate D (***REMOVED***CIRM-03***REMOVED*** external credential rotation ***REMOVED*** remote Git history remediation ***REMOVED*** infrastructure approval).

---

## 1. Environment Matrix

| Environment | Purpose | Persistence | Device Auth Mode |
|---|---|---|---|
| **Local Development** | Feature work (***REMOVED***npm run dev***REMOVED*** / ***REMOVED***tsx***REMOVED***) | ***REMOVED***<repo>/.data/deepsea.db***REMOVED*** (SQLite WAL) | ***REMOVED***v2***REMOVED*** signed supported; ***REMOVED***v1***REMOVED*** allowed only when ***REMOVED***NODE_ENV !== production***REMOVED*** |
| **Automated Testing (Jest)** | CI & regression (***REMOVED***193***REMOVED*** backend tests) | Isolated ***REMOVED***os.tmpdir()/deepsea-jest-****REMOVED*** (fail-closed guard in ***REMOVED***jest.setup.ts***REMOVED***) | Both ***REMOVED***v2***REMOVED*** and ***REMOVED***v1***REMOVED*** unit-tested; ***REMOVED***GC-10***REMOVED*** tests ***REMOVED***NODE_ENV=production***REMOVED*** strict mode |
| **Staging (Post-S02)** | Pre-release soak (72h) & DR drills | Dedicated PostgreSQL 16 ***REMOVED*** staging volume/bucket | ***REMOVED***DEVICE_AUTH_REQUIRE_SIGNED=true***REMOVED*** (***REMOVED***NODE_ENV=production***REMOVED***) |
| **Production Software (Gate D)** | Live virtual/external-dataset platform | Managed/dedicated PostgreSQL 16 ***REMOVED*** encrypted off-site backups | ***REMOVED***DEVICE_AUTH_REQUIRE_SIGNED=true***REMOVED*** mandatory |

---

## 2. Hosting Compatibility & Runtime Requirements
- **Why Serverless (***REMOVED***vercel.json***REMOVED***) is Incompatible for Full Stack:** DeepSea Guardian requires:
  1. Long-lived resident Python ML processes (***REMOVED***mlWorker***REMOVED***, ***REMOVED***speciesWorker***REMOVED***) or dedicated private ML service.
  2. Continuous SSE connections (***REMOVED***/api/sensors/stream***REMOVED***).
  3. Background pipeline worker (***REMOVED***SensorConsumer***REMOVED*** -> ***REMOVED***DroneDispatcher***REMOVED*** -> ***REMOVED***InspectionSimulator***REMOVED*** / future PostgreSQL outbox poller).
  4. Persistent database connectivity without cold-start connection storms.
- **Recommended Topology:** Long-lived container host (Docker Compose or managed container service with persistent storage and ***REMOVED***min-instances >= 1***REMOVED***) behind an HTTPS reverse proxy (Nginx/Caddy/ALB) with ***REMOVED***X-Accel-Buffering: no***REMOVED*** and idle timeout ***REMOVED***> 60s***REMOVED*** for SSE.

---

## 3. Container Topology, Health & Shutdown
- **Containers:** ***REMOVED***frontend***REMOVED*** (port 3000), ***REMOVED***backend***REMOVED*** (port 5000), ***REMOVED***postgres***REMOVED*** (S02, internal network only), optional ***REMOVED***ml***REMOVED*** FastAPI service (internal network only).
- **Required Env Vars (never committed):** ***REMOVED***AUTH_SECRET***REMOVED*** (>= 32 chars), ***REMOVED***ADMIN_EMAIL***REMOVED***, ***REMOVED***ADMIN_PASSWORD***REMOVED***, ***REMOVED***ESP32_DEVICE_KEYS***REMOVED***, ***REMOVED***DEVICE_AUTH_REQUIRE_SIGNED=true***REMOVED***, ***REMOVED***DATABASE_URL***REMOVED*** (S02), ***REMOVED***CORS_ORIGIN***REMOVED***.
- **Probes:**
  - Liveness: ***REMOVED***GET /api/health***REMOVED*** (200 while process ***REMOVED*** DB respond).
  - Readiness: ***REMOVED***GET /api/ready***REMOVED*** (200 only when DB, ML worker, and storage health are OK; 503 otherwise).
- **Graceful Shutdown:** On ***REMOVED***SIGTERM***REMOVED***, stop accepting new HTTP requests, drain SSE clients, finish in-flight outbox batch, stop Python child processes, and close DB pool.
