# DeepSea Guardian — Deployment Architecture

**Date:** 2026-11-28  
**Public Deployment Status:** `BLOCKED` on Gate D (`CIRM-03` external credential rotation + remote Git history remediation + infrastructure approval).

---

## 1. Environment Matrix

| Environment | Purpose | Persistence | Device Auth Mode |
|---|---|---|---|
| **Local Development** | Feature work (`npm run dev` / `tsx`) | `<repo>/.data/deepsea.db` (SQLite WAL) | `v2` signed supported; `v1` allowed only when `NODE_ENV !== production` |
| **Automated Testing (Jest)** | CI & regression (`193` backend tests) | Isolated `os.tmpdir()/deepsea-jest-*` (fail-closed guard in `jest.setup.ts`) | Both `v2` and `v1` unit-tested; `GC-10` tests `NODE_ENV=production` strict mode |
| **Staging (Post-S02)** | Pre-release soak (72h) & DR drills | Dedicated PostgreSQL 16 + staging volume/bucket | `DEVICE_AUTH_REQUIRE_SIGNED=true` (`NODE_ENV=production`) |
| **Production Software (Gate D)** | Live virtual/external-dataset platform | Managed/dedicated PostgreSQL 16 + encrypted off-site backups | `DEVICE_AUTH_REQUIRE_SIGNED=true` mandatory |

---

## 2. Hosting Compatibility & Runtime Requirements
- **Why Serverless (`vercel.json`) is Incompatible for Full Stack:** DeepSea Guardian requires:
  1. Long-lived resident Python ML processes (`mlWorker`, `speciesWorker`) or dedicated private ML service.
  2. Continuous SSE connections (`/api/sensors/stream`).
  3. Background pipeline worker (`SensorConsumer` -> `DroneDispatcher` -> `InspectionSimulator` / future PostgreSQL outbox poller).
  4. Persistent database connectivity without cold-start connection storms.
- **Recommended Topology:** Long-lived container host (Docker Compose or managed container service with persistent storage and `min-instances >= 1`) behind an HTTPS reverse proxy (Nginx/Caddy/ALB) with `X-Accel-Buffering: no` and idle timeout `> 60s` for SSE.

---

## 3. Container Topology, Health & Shutdown
- **Containers:** `frontend` (port 3000), `backend` (port 5000), `postgres` (S02, internal network only), optional `ml` FastAPI service (internal network only).
- **Required Env Vars (never committed):** `AUTH_SECRET` (>= 32 chars), `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `ESP32_DEVICE_KEYS`, `DEVICE_AUTH_REQUIRE_SIGNED=true`, `DATABASE_URL` (S02), `CORS_ORIGIN`.
- **Probes:**
  - Liveness: `GET /api/health` (200 while process + DB respond).
  - Readiness: `GET /api/ready` (200 only when DB, ML worker, and storage health are OK; 503 otherwise).
- **Graceful Shutdown:** On `SIGTERM`, stop accepting new HTTP requests, drain SSE clients, finish in-flight outbox batch, stop Python child processes, and close DB pool.
