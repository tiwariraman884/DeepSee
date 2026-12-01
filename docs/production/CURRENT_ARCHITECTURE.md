# DeepSea Guardian — Current Architecture (As-Is)

**Date:** 2026-11-28  
**Branch / Baseline:** `fix/critical-stabilization` (Gate C closed at `0a1e868`, 21/21 Jest suites, 193/193 tests)  
**Purpose:** Factual inventory of the implemented system as of Gate C closure. Planned features are explicitly excluded or marked as absent.

---

## 1. As-Is Architecture Diagram

```mermaid
flowchart LR
    subgraph Clients["Clients & Virtual Devices"]
        Browser["Next.js 15 / React 19 UI<br/>(Port 3000)"]
        Sim["Virtual Simulator<br/>(ml/simulate_live_data.py)<br/>HMAC-SHA256 v2 + readingId"]
        HW["ESP32 Firmware (Deferred)<br/>hardware/esp32 (v1 key only)"]
    end

    subgraph Frontend["frontend/ (Next.js 15)"]
        FEProxy["Next.js Rewrites /api/* -> Backend"]
        NextAuth["next-auth v5 + Zustand"]
    end

    subgraph Backend["backend/ (Express 5 / Node 22)"]
        AuthMW["authMiddleware (HS256 cookie/API key)"]
        DevAuth["deviceAuth (v2 HMAC + Nonce, v1 fallback in dev)"]
        Routes["14 Express Routers<br/>(sensors, alerts, drones, vision, reports...)"]
        EventBus["In-Process EventBus<br/>(EventEmitter + retry/DLQ)"]
        Consumer["SensorConsumer"]
        Dispatcher["DroneDispatcher<br/>(searoute-js + single-mission guard)"]
        Inspector["InspectionSimulator<br/>+ VisionPipeline"]
        SSE["SSEManager<br/>(MAX_SSE_CLIENTS=200)"]
        DBLayer["backend/src/db/index.ts<br/>(node:sqlite / better-sqlite3)"]
    end

    subgraph ML["ml/ (Python 3.11)"]
        MLWorker["predict_server.py<br/>NDJSON stdin/stdout<br/>IsolationForest (150 trees)"]
        SpWorker["classify_species_server.py<br/>NDJSON stdin/stdout<br/>PyTorch 23 classes"]
        FastAPI["ml/main.py (FastAPI adapter)<br/>used when ML_SERVICE_URL is set"]
    end

    subgraph Storage["Local Persistence (.data/ or Docker volume)"]
        SQLite[("deepsea.db (SQLite WAL)<br/>14+ tables, ingestion_records,<br/>device_nonces")]
        VisionFS["Vision Frames (.bin) +<br/>On-demand PDFs (pdfkit)"]
    end

    Browser --> Frontend -->|"HTTP / SSE"| Routes
    Sim -->|"POST /api/sensors/ingest (v2 signed)"| DevAuth --> Routes
    HW -.->|"Deferred Stage II"| DevAuth
    Routes --> AuthMW
    Routes -->|"atomic reserve"| SQLite
    Routes -->|"publish"| EventBus
    EventBus --> Consumer -->|"NDJSON"| MLWorker
    Consumer -->|"persist + SSE"| DBLayer
    Consumer -->|"ML_ANOMALY"| EventBus --> Dispatcher -->|"DRONE_INSPECTION_READY"| EventBus --> Inspector
    Inspector --> SSE
    Routes -->|"classify"| SpWorker
    DBLayer --> SQLite
    Inspector --> VisionFS
```

---

## 2. Component Inventory (Implemented)

| Layer | Technology / Entrypoint | Implemented Responsibilities |
|---|---|---|
| **Frontend** | Next.js `^15.5.27`, React `19.0.0`, TypeScript `5.7.3`, Tailwind, Leaflet, Recharts, Zustand `5.0.2`, `next-auth` v5 beta | 40+ routes (`dashboard`, `map`, `sensors`, `alerts`, `drones`, `mission`, `incident-reports`, `ai-center`, `species`, `system-intelligence`), proxies `/api/*` to backend. |
| **Backend API** | Express `^5.2.1`, Node 22, TypeScript `6.0.3`, Zod `^4.6.5`, Helmet, CORS | `src/app.ts` (factory + Vercel export) and `src/server.ts` (long-lived HTTP server + pipeline boot). 14 route modules under `backend/src/routes/`. |
| **Authentication** | `backend/src/lib/authMiddleware.ts`, `backend/src/lib/deviceAuth.ts` | Human/API auth via HS256 cookie/token (`AUTH_SECRET`, constant-time verify, mandatory `exp`). Device auth via Protocol v2 (HMAC-SHA256, `±120s` window, atomic `device_nonces` table); `NODE_ENV=production` rejects v1 downgrade by default. |
| **Ingestion & Recovery** | `backend/src/routes/sensors.ts`, `sensorPipeline.ts`, `sensorConsumer.ts` | Single `POST /api/sensors/ingest` path; atomic `ingestion_records` idempotency (`202 queued`, `200 duplicate`, `409 IDEMPOTENCY_CONFLICT`); `recoverQueuedIngestions()` replays `queued` records on startup; `persistReading(): boolean` prevents duplicate anomaly side effects. |
| **Event & Mission Pipeline** | `eventBus.ts`, `droneDispatcher.ts`, `inspectionSimulator.ts`, `vision/pipeline.ts` | In-memory `EventEmitter` with retry/DLQ; `searoute-js` maritime routing; single-active-mission guard; simulated inspection phases (`en_route` -> `arrived` -> `inspecting` -> `complete`) and evidence capture. |
| **Real-Time Streaming** | `backend/src/lib/sseManager.ts` | Server-Sent Events (`/api/sensors/stream`, `/api/sensors/live`) with 15s heartbeat and `MAX_SSE_CLIENTS=200` cap. |
| **Reporting** | `backend/src/lib/incidentReport.ts`, `incidentReportPdf.ts`, `pdfkit` | JSON snapshot persisted in `incident_reports` (unique `inspection_id`); PDF rendered via `pdfkit`. |
| **ML Workers** | `ml/predict_server.py`, `classify_species_server.py`, `forecast_spread.py`, `ml/main.py` | Resident Python child processes over NDJSON stdin/stdout (IsolationForest `anomaly_model.pkl` with 150 trees; PyTorch 23-class species classifier `species_classifier.pt`); optional FastAPI HTTP adapter (`ML_SERVICE_URL`). |
| **Database** | `backend/src/db/index.ts` | `node:sqlite` (`DatabaseSync`) with `better-sqlite3` fallback; SQLite WAL mode (`deepsea.db`), inline DDL/ALTER migrations in `runMigrations()`. |
| **Operations & Backup** | `scripts/db-maintenance.js`, `scripts/secret-scan.js` | `VACUUM INTO` atomic backup + SHA-256 `.manifest.json`, 7d/4w retention, `--restore-from`/`--restore-dir` isolated restore, provenance-aware pruning (`--prune-readings`), working-tree/history secret scanning. |
| **Docker & CI** | `docker-compose.yml`, `backend/Dockerfile`, `frontend/Dockerfile`, `.github/workflows/ci.yml` | 2-service Compose (`backend` on `node:22-bookworm`, `frontend`, `ops` maintenance profile, named volume `backend-data`). GitHub Actions runs backend, frontend, ML HTTP, Vercel config, and secret-scan jobs. |
| **Testing** | Jest `30.5.2` + `esbuild-jest`, Supertest, `node --test`, Python `unittest` | 21 backend Jest suites (193 tests) with fail-closed `DEEPSEA_DATA_DIR` temp isolation (`jest.setup.ts`); 36 frontend tests; 6 Python HTTP tests. |

---

## 3. Architectural Constraints & Confirmed Technical Debt

1. **Single-Process Coupling:** `EventBus`, `SSEManager`, `DroneDispatcher` active-mission guard, and resident Python workers live in-process in `backend/src/server.ts`. Horizontal scaling (>1 backend replica) is not currently supported.
2. **SQLite Single-Writer & Local Volume Lock-in:** SQLite WAL limits concurrent write scaling and ties persistence to a single host volume (`backend-data`). Existing `.data/deepsea.db` has `auto_vacuum=0`.
3. **Inline Schema Migrations:** `runMigrations()` uses `CREATE TABLE IF NOT EXISTS` and swallowed `ALTER TABLE` `try/catch` blocks with no versioned migration ledger (`schema_migrations`).
4. **Serverless vs. Stateful Split:** `vercel.json` / `src/app.ts` cannot run `initSensorPipeline()`, resident ML workers, or persistent SSE; `POST /api/sensors/ingest` intentionally fails closed (`503 INGEST_UNAVAILABLE`) when the pipeline is inactive.
5. **Physical Hardware Firmware Lag:** `hardware/esp32/src/transport/ApiClient.h` still uses v1 `X-Device-Key` (deferred to Stage II).
6. **Legacy External Credential Incident:** Historical GitHub history & unrotated external credentials remain an explicit Gate D / public-deployment blocker (`CIRM-03`).
