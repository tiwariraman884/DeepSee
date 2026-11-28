# DeepSea Guardian — Target Architecture (Incremental Modular Monolith)

**Date:** 2026-11-28  
**Design Principle:** Retain Next.js 15, React 19, TypeScript, Express, Python (scikit-learn / PyTorch), and Docker; replace SQLite ***REMOVED*** in-memory-only queue with PostgreSQL ***REMOVED*** transactional outbox (***REMOVED***S02***REMOVED***), without premature microservices or Kubernetes.

---

## 1. Target Architecture Diagram

***REMOVED******REMOVED******REMOVED***mermaid
flowchart TB
    subgraph Edge["Trust Boundary 1: Public / Device Edge (HTTPS / TLS)"]
        Browser["Next.js 15 Frontend (SSR ***REMOVED*** Proxy)"]
        Devices["Virtual / Future Physical Devices<br/>Protocol v2 HMAC-SHA256 ***REMOVED*** readingId"]
        ExtData["Authorized Scientific Datasets<br/>(NOAA / Copernicus Adapters)"]
    end

    subgraph App["Trust Boundary 2: Application Tier (Docker Compose / Container Host)"]
        API["Backend Modular Monolith (Express 5 / Node 22)<br/>Auth, RBAC, DeviceAuth v2, Zod, SSE"]
        Worker["Background Pipeline Worker (same image, worker role or in-process)<br/>Outbox Poller -> ML -> Alert -> Dispatch -> Inspector"]
        ML["Python ML Service (FastAPI ml/main.py or NDJSON Worker)<br/>IsolationForest ***REMOVED*** PyTorch Species ***REMOVED*** Forecast"]
    end

    subgraph Data["Trust Boundary 3: Data & Artifact Tier"]
        PG[("PostgreSQL 16 (***REMOVED*** optional PostGIS)<br/>ingestion_records, device_nonces,<br/>outbox_events, sensor_readings, audit_log")]
        Obj["S3-Compatible Object Storage<br/>(or mounted volume in single-node)<br/>PDF Reports, Vision Frames, Model Artifacts"]
        Obs["Observability (Prometheus / Grafana / OTel)<br/>Structured JSON Logs ***REMOVED*** /metrics"]
    end

    Browser -->|"HTTPS ***REMOVED*** HS256 Cookie"| API
    Devices -->|"HTTPS ***REMOVED*** v2 HMAC"| API
    ExtData -->|"Scheduled / Admin Adapter"| Worker
    API -->|"TX: nonce ***REMOVED*** ingestion_record ***REMOVED*** outbox_event"| PG
    Worker -->|"SKIP LOCKED claim"| PG
    Worker -->|"HTTP / NDJSON"| ML
    Worker -->|"NOTIFY / SSE Fan-out"| API
    API -->|"SSE"| Browser
    Worker -->|"Store PDF / Frames"| Obj
    API -->|"Metrics / Traces"| Obs
***REMOVED******REMOVED******REMOVED***

---

## 2. Migration Transition Diagram (As-Is -> S02 -> Target)

***REMOVED******REMOVED******REMOVED***mermaid
flowchart LR
    S0["Gate C Baseline (Now)<br/>SQLite WAL ***REMOVED*** In-Process EventBus<br/>***REMOVED*** NDJSON MLWorker ***REMOVED*** Local FS"]
    S2["S02 Target (Next Phase)<br/>PostgreSQL ***REMOVED*** pg Pool<br/>***REMOVED*** Transactional Outbox ***REMOVED*** Dual-Mode Tests"]
    S3["Production Scale (Post-S02)<br/>Separate Worker Process ***REMOVED*** FastAPI ML<br/>***REMOVED*** S3 Artifacts ***REMOVED*** OTel/Prometheus"]

    S0 -->|"1. Repository/Driver Abstraction<br/>2. PG Schema ***REMOVED*** Data Migration<br/>3. Gate C Regression on PG"| S2
    S2 -->|"4. Object Storage ***REMOVED*** Observability<br/>5. Redis Pub/Sub (only if >1 API pod)"| S3
***REMOVED******REMOVED******REMOVED***

---

## 3. Service Boundaries & Responsibilities

| Component | Responsibility | Data Ownership | Protocol / Guarantee |
|---|---|---|---|
| **Frontend (***REMOVED***frontend/***REMOVED***)** | UI, SSR, auth cookie forwarding, Next.js ***REMOVED***/api/****REMOVED*** rewrite. | Session UI state only (Zustand). | HTTPS -> Backend REST ***REMOVED*** SSE. |
| **Backend API (***REMOVED***backend/src/app.ts***REMOVED***)** | Auth, RBAC, Zod validation, Protocol v2 verification, atomic idempotency ***REMOVED*** outbox write, SSE fan-out, read queries. | Owns transactional writes to ***REMOVED***device_nonces***REMOVED***, ***REMOVED***ingestion_records***REMOVED***, ***REMOVED***outbox_events***REMOVED***. | Synchronous HTTP (***REMOVED***<= 500ms***REMOVED*** ingest target); single DB transaction for nonce ***REMOVED*** idempotency ***REMOVED*** outbox. |
| **Pipeline Worker** | Claims ***REMOVED***outbox_events***REMOVED*** (***REMOVED***FOR UPDATE SKIP LOCKED***REMOVED***), calls ML, persists ***REMOVED***sensor_readings***REMOVED***, generates alerts, dispatches simulated drones. | Owns ***REMOVED***sensor_readings***REMOVED***, ***REMOVED***alerts***REMOVED***, ***REMOVED***drone_inspections***REMOVED***, ***REMOVED***incident_reports***REMOVED***. | At-least-once outbox delivery ***REMOVED*** idempotent ***REMOVED***sensor_readings***REMOVED*** unique constraint (***REMOVED***GC-08***REMOVED***/***REMOVED***GC-09***REMOVED***). |
| **Python ML Service** | Anomaly scoring (***REMOVED***IsolationForest***REMOVED***), species classification (***REMOVED***PyTorch***REMOVED***), spread forecast (***REMOVED***Ridge***REMOVED***). | Stateless inference; reads versioned model artifacts (***REMOVED***ml/*.pkl***REMOVED***, ***REMOVED****.pt***REMOVED***). | NDJSON stdin/stdout (single-node) or FastAPI HTTP (***REMOVED***ml/main.py***REMOVED*** when decoupled). |
| **PostgreSQL 16** | Primary durable store for telemetry, provenance, nonces, outbox, and audit logs. | All relational ***REMOVED*** time-series state. | ACID transactions, WAL archiving / PITR. |
| **Redis (Deferred / Conditional)** | **Not required in S02.** Introduced only when horizontally scaling ***REMOVED***> 1***REMOVED*** API instance for cross-instance SSE fan-out or distributed rate-limiting. | Ephemeral pub/sub only. | Pub/Sub. |
