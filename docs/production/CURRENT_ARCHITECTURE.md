# DeepSea Guardian — Current Architecture (As-Is)

**Date:** 2026-11-28  
**Branch / Baseline:** ***REMOVED***fix/critical-stabilization***REMOVED*** (Gate C closed at ***REMOVED***0a1e868***REMOVED***, 21/21 Jest suites, 193/193 tests)  
**Purpose:** Factual inventory of the implemented system as of Gate C closure. Planned features are explicitly excluded or marked as absent.

---

## 1. As-Is Architecture Diagram

***REMOVED******REMOVED******REMOVED***mermaid
flowchart LR
    subgraph Clients["Clients & Virtual Devices"]
        Browser["Next.js 15 / React 19 UI<br/>(Port 3000)"]
        Sim["Virtual Simulator<br/>(ml/simulate_live_data.py)<br/>HMAC-SHA256 v2 ***REMOVED*** readingId"]
        HW["ESP32 Firmware (Deferred)<br/>hardware/esp32 (v1 key only)"]
    end

    subgraph Frontend["frontend/ (Next.js 15)"]
        FEProxy["Next.js Rewrites /api/* -> Backend"]
        NextAuth["next-auth v5 ***REMOVED*** Zustand"]
    end

    subgraph Backend["backend/ (Express 5 / Node 22)"]
        AuthMW["authMiddleware (HS256 cookie/API key)"]
        DevAuth["deviceAuth (v2 HMAC ***REMOVED*** Nonce, v1 fallback in dev)"]
        Routes["14 Express Routers<br/>(sensors, alerts, drones, vision, reports...)"]
        EventBus["In-Process EventBus<br/>(EventEmitter ***REMOVED*** retry/DLQ)"]
        Consumer["SensorConsumer"]
        Dispatcher["DroneDispatcher<br/>(searoute-js ***REMOVED*** single-mission guard)"]
        Inspector["InspectionSimulator<br/>***REMOVED*** VisionPipeline"]
        SSE["SSEManager<br/>(MAX_SSE_CLIENTS=200)"]
        DBLayer["backend/src/db/index.ts<br/>(node:sqlite / better-sqlite3)"]
    end

    subgraph ML["ml/ (Python 3.11)"]
        MLWorker["predict_server.py<br/>NDJSON stdin/stdout<br/>IsolationForest (150 trees)"]
        SpWorker["classify_species_server.py<br/>NDJSON stdin/stdout<br/>PyTorch 23 classes"]
        FastAPI["ml/main.py (FastAPI adapter)<br/>used when ML_SERVICE_URL is set"]
    end

    subgraph Storage["Local Persistence (.data/ or Docker volume)"]
        SQLite[("deepsea.db (SQLite WAL)<br/>14***REMOVED*** tables, ingestion_records,<br/>device_nonces")]
        VisionFS["Vision Frames (.bin) ***REMOVED***<br/>On-demand PDFs (pdfkit)"]
    end

    Browser --> Frontend -->|"HTTP / SSE"| Routes
    Sim -->|"POST /api/sensors/ingest (v2 signed)"| DevAuth --> Routes
    HW -.->|"Deferred Stage II"| DevAuth
    Routes --> AuthMW
    Routes -->|"atomic reserve"| SQLite
    Routes -->|"publish"| EventBus
    EventBus --> Consumer -->|"NDJSON"| MLWorker
    Consumer -->|"persist ***REMOVED*** SSE"| DBLayer
    Consumer -->|"ML_ANOMALY"| EventBus --> Dispatcher -->|"DRONE_INSPECTION_READY"| EventBus --> Inspector
    Inspector --> SSE
    Routes -->|"classify"| SpWorker
    DBLayer --> SQLite
    Inspector --> VisionFS
***REMOVED******REMOVED******REMOVED***

---

## 2. Component Inventory (Implemented)

| Layer | Technology / Entrypoint | Implemented Responsibilities |
|---|---|---|
| **Frontend** | Next.js ***REMOVED***^15.5.27***REMOVED***, React ***REMOVED***19.0.0***REMOVED***, TypeScript ***REMOVED***5.7.3***REMOVED***, Tailwind, Leaflet, Recharts, Zustand ***REMOVED***5.0.2***REMOVED***, ***REMOVED***next-auth***REMOVED*** v5 beta | 40***REMOVED*** routes (***REMOVED***dashboard***REMOVED***, ***REMOVED***map***REMOVED***, ***REMOVED***sensors***REMOVED***, ***REMOVED***alerts***REMOVED***, ***REMOVED***drones***REMOVED***, ***REMOVED***mission***REMOVED***, ***REMOVED***incident-reports***REMOVED***, ***REMOVED***ai-center***REMOVED***, ***REMOVED***species***REMOVED***, ***REMOVED***system-intelligence***REMOVED***), proxies ***REMOVED***/api/****REMOVED*** to backend. |
| **Backend API** | Express ***REMOVED***^5.2.1***REMOVED***, Node 22, TypeScript ***REMOVED***6.0.3***REMOVED***, Zod ***REMOVED***^4.6.5***REMOVED***, Helmet, CORS | ***REMOVED***src/app.ts***REMOVED*** (factory ***REMOVED*** Vercel export) and ***REMOVED***src/server.ts***REMOVED*** (long-lived HTTP server ***REMOVED*** pipeline boot). 14 route modules under ***REMOVED***backend/src/routes/***REMOVED***. |
| **Authentication** | ***REMOVED***backend/src/lib/authMiddleware.ts***REMOVED***, ***REMOVED***backend/src/lib/deviceAuth.ts***REMOVED*** | Human/API auth via HS256 cookie/token (***REMOVED***AUTH_SECRET***REMOVED***, constant-time verify, mandatory ***REMOVED***exp***REMOVED***). Device auth via Protocol v2 (HMAC-SHA256, ***REMOVED***±120s***REMOVED*** window, atomic ***REMOVED***device_nonces***REMOVED*** table); ***REMOVED***NODE_ENV=production***REMOVED*** rejects v1 downgrade by default. |
| **Ingestion & Recovery** | ***REMOVED***backend/src/routes/sensors.ts***REMOVED***, ***REMOVED***sensorPipeline.ts***REMOVED***, ***REMOVED***sensorConsumer.ts***REMOVED*** | Single ***REMOVED***POST /api/sensors/ingest***REMOVED*** path; atomic ***REMOVED***ingestion_records***REMOVED*** idempotency (***REMOVED***202 queued***REMOVED***, ***REMOVED***200 duplicate***REMOVED***, ***REMOVED***409 IDEMPOTENCY_CONFLICT***REMOVED***); ***REMOVED***recoverQueuedIngestions()***REMOVED*** replays ***REMOVED***queued***REMOVED*** records on startup; ***REMOVED***persistReading(): boolean***REMOVED*** prevents duplicate anomaly side effects. |
| **Event & Mission Pipeline** | ***REMOVED***eventBus.ts***REMOVED***, ***REMOVED***droneDispatcher.ts***REMOVED***, ***REMOVED***inspectionSimulator.ts***REMOVED***, ***REMOVED***vision/pipeline.ts***REMOVED*** | In-memory ***REMOVED***EventEmitter***REMOVED*** with retry/DLQ; ***REMOVED***searoute-js***REMOVED*** maritime routing; single-active-mission guard; simulated inspection phases (***REMOVED***en_route***REMOVED*** -> ***REMOVED***arrived***REMOVED*** -> ***REMOVED***inspecting***REMOVED*** -> ***REMOVED***complete***REMOVED***) and evidence capture. |
| **Real-Time Streaming** | ***REMOVED***backend/src/lib/sseManager.ts***REMOVED*** | Server-Sent Events (***REMOVED***/api/sensors/stream***REMOVED***, ***REMOVED***/api/sensors/live***REMOVED***) with 15s heartbeat and ***REMOVED***MAX_SSE_CLIENTS=200***REMOVED*** cap. |
| **Reporting** | ***REMOVED***backend/src/lib/incidentReport.ts***REMOVED***, ***REMOVED***incidentReportPdf.ts***REMOVED***, ***REMOVED***pdfkit***REMOVED*** | JSON snapshot persisted in ***REMOVED***incident_reports***REMOVED*** (unique ***REMOVED***inspection_id***REMOVED***); PDF rendered via ***REMOVED***pdfkit***REMOVED***. |
| **ML Workers** | ***REMOVED***ml/predict_server.py***REMOVED***, ***REMOVED***classify_species_server.py***REMOVED***, ***REMOVED***forecast_spread.py***REMOVED***, ***REMOVED***ml/main.py***REMOVED*** | Resident Python child processes over NDJSON stdin/stdout (IsolationForest ***REMOVED***anomaly_model.pkl***REMOVED*** with 150 trees; PyTorch 23-class species classifier ***REMOVED***species_classifier.pt***REMOVED***); optional FastAPI HTTP adapter (***REMOVED***ML_SERVICE_URL***REMOVED***). |
| **Database** | ***REMOVED***backend/src/db/index.ts***REMOVED*** | ***REMOVED***node:sqlite***REMOVED*** (***REMOVED***DatabaseSync***REMOVED***) with ***REMOVED***better-sqlite3***REMOVED*** fallback; SQLite WAL mode (***REMOVED***deepsea.db***REMOVED***), inline DDL/ALTER migrations in ***REMOVED***runMigrations()***REMOVED***. |
| **Operations & Backup** | ***REMOVED***scripts/db-maintenance.js***REMOVED***, ***REMOVED***scripts/secret-scan.js***REMOVED*** | ***REMOVED***VACUUM INTO***REMOVED*** atomic backup ***REMOVED*** SHA-256 ***REMOVED***.manifest.json***REMOVED***, 7d/4w retention, ***REMOVED***--restore-from***REMOVED***/***REMOVED***--restore-dir***REMOVED*** isolated restore, provenance-aware pruning (***REMOVED***--prune-readings***REMOVED***), working-tree/history secret scanning. |
| **Docker & CI** | ***REMOVED***docker-compose.yml***REMOVED***, ***REMOVED***backend/Dockerfile***REMOVED***, ***REMOVED***frontend/Dockerfile***REMOVED***, ***REMOVED***.github/workflows/ci.yml***REMOVED*** | 2-service Compose (***REMOVED***backend***REMOVED*** on ***REMOVED***node:22-bookworm***REMOVED***, ***REMOVED***frontend***REMOVED***, ***REMOVED***ops***REMOVED*** maintenance profile, named volume ***REMOVED***backend-data***REMOVED***). GitHub Actions runs backend, frontend, ML HTTP, Vercel config, and secret-scan jobs. |
| **Testing** | Jest ***REMOVED***30.5.2***REMOVED*** ***REMOVED*** ***REMOVED***esbuild-jest***REMOVED***, Supertest, ***REMOVED***node --test***REMOVED***, Python ***REMOVED***unittest***REMOVED*** | 21 backend Jest suites (193 tests) with fail-closed ***REMOVED***DEEPSEA_DATA_DIR***REMOVED*** temp isolation (***REMOVED***jest.setup.ts***REMOVED***); 36 frontend tests; 6 Python HTTP tests. |

---

## 3. Architectural Constraints & Confirmed Technical Debt

1. **Single-Process Coupling:** ***REMOVED***EventBus***REMOVED***, ***REMOVED***SSEManager***REMOVED***, ***REMOVED***DroneDispatcher***REMOVED*** active-mission guard, and resident Python workers live in-process in ***REMOVED***backend/src/server.ts***REMOVED***. Horizontal scaling (>1 backend replica) is not currently supported.
2. **SQLite Single-Writer & Local Volume Lock-in:** SQLite WAL limits concurrent write scaling and ties persistence to a single host volume (***REMOVED***backend-data***REMOVED***). Existing ***REMOVED***.data/deepsea.db***REMOVED*** has ***REMOVED***auto_vacuum=0***REMOVED***.
3. **Inline Schema Migrations:** ***REMOVED***runMigrations()***REMOVED*** uses ***REMOVED***CREATE TABLE IF NOT EXISTS***REMOVED*** and swallowed ***REMOVED***ALTER TABLE***REMOVED*** ***REMOVED***try/catch***REMOVED*** blocks with no versioned migration ledger (***REMOVED***schema_migrations***REMOVED***).
4. **Serverless vs. Stateful Split:** ***REMOVED***vercel.json***REMOVED*** / ***REMOVED***src/app.ts***REMOVED*** cannot run ***REMOVED***initSensorPipeline()***REMOVED***, resident ML workers, or persistent SSE; ***REMOVED***POST /api/sensors/ingest***REMOVED*** intentionally fails closed (***REMOVED***503 INGEST_UNAVAILABLE***REMOVED***) when the pipeline is inactive.
5. **Physical Hardware Firmware Lag:** ***REMOVED***hardware/esp32/src/transport/ApiClient.h***REMOVED*** still uses v1 ***REMOVED***X-Device-Key***REMOVED*** (deferred to Stage II).
6. **Legacy External Credential Incident:** Historical GitHub history & unrotated external credentials remain an explicit Gate D / public-deployment blocker (***REMOVED***CIRM-03***REMOVED***).
