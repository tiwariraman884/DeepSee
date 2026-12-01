# DeepSea Guardian — Target Architecture (Incremental Modular Monolith)

**Date:** 2026-11-28  
**Design Principle:** Retain Next.js 15, React 19, TypeScript, Express, Python (scikit-learn / PyTorch), and Docker; replace SQLite + in-memory-only queue with PostgreSQL + transactional outbox (`S02`), without premature microservices or Kubernetes.

---

## 1. Target Architecture Diagram

```mermaid
flowchart TB
    subgraph Edge["Trust Boundary 1: Public / Device Edge (HTTPS / TLS)"]
        Browser["Next.js 15 Frontend (SSR + Proxy)"]
        Devices["Virtual / Future Physical Devices<br/>Protocol v2 HMAC-SHA256 + readingId"]
        ExtData["Authorized Scientific Datasets<br/>(NOAA / Copernicus Adapters)"]
    end

    subgraph App["Trust Boundary 2: Application Tier (Docker Compose / Container Host)"]
        API["Backend Modular Monolith (Express 5 / Node 22)<br/>Auth, RBAC, DeviceAuth v2, Zod, SSE"]
        Worker["Background Pipeline Worker (same image, worker role or in-process)<br/>Outbox Poller -> ML -> Alert -> Dispatch -> Inspector"]
        ML["Python ML Service (FastAPI ml/main.py or NDJSON Worker)<br/>IsolationForest + PyTorch Species + Forecast"]
    end

    subgraph Data["Trust Boundary 3: Data & Artifact Tier"]
        PG[("PostgreSQL 16 (+ optional PostGIS)<br/>ingestion_records, device_nonces,<br/>outbox_events, sensor_readings, audit_log")]
        Obj["S3-Compatible Object Storage<br/>(or mounted volume in single-node)<br/>PDF Reports, Vision Frames, Model Artifacts"]
        Obs["Observability (Prometheus / Grafana / OTel)<br/>Structured JSON Logs + /metrics"]
    end

    Browser -->|"HTTPS + HS256 Cookie"| API
    Devices -->|"HTTPS + v2 HMAC"| API
    ExtData -->|"Scheduled / Admin Adapter"| Worker
    API -->|"TX: nonce + ingestion_record + outbox_event"| PG
    Worker -->|"SKIP LOCKED claim"| PG
    Worker -->|"HTTP / NDJSON"| ML
    Worker -->|"NOTIFY / SSE Fan-out"| API
    API -->|"SSE"| Browser
    Worker -->|"Store PDF / Frames"| Obj
    API -->|"Metrics / Traces"| Obs
```

---

## 2. Migration Transition Diagram (As-Is -> S02 -> Target)

```mermaid
flowchart LR
    S0["Gate C Baseline (Now)<br/>SQLite WAL + In-Process EventBus<br/>+ NDJSON MLWorker + Local FS"]
    S2["S02 Target (Next Phase)<br/>PostgreSQL + pg Pool<br/>+ Transactional Outbox + Dual-Mode Tests"]
    S3["Production Scale (Post-S02)<br/>Separate Worker Process + FastAPI ML<br/>+ S3 Artifacts + OTel/Prometheus"]

    S0 -->|"1. Repository/Driver Abstraction<br/>2. PG Schema + Data Migration<br/>3. Gate C Regression on PG"| S2
    S2 -->|"4. Object Storage + Observability<br/>5. Redis Pub/Sub (only if >1 API pod)"| S3
```

---

## 3. Service Boundaries & Responsibilities

| Component | Responsibility | Data Ownership | Protocol / Guarantee |
|---|---|---|---|
| **Frontend (`frontend/`)** | UI, SSR, auth cookie forwarding, Next.js `/api/*` rewrite. | Session UI state only (Zustand). | HTTPS -> Backend REST + SSE. |
| **Backend API (`backend/src/app.ts`)** | Auth, RBAC, Zod validation, Protocol v2 verification, atomic idempotency + outbox write, SSE fan-out, read queries. | Owns transactional writes to `device_nonces`, `ingestion_records`, `outbox_events`. | Synchronous HTTP (`<= 500ms` ingest target); single DB transaction for nonce + idempotency + outbox. |
| **Pipeline Worker** | Claims `outbox_events` (`FOR UPDATE SKIP LOCKED`), calls ML, persists `sensor_readings`, generates alerts, dispatches simulated drones. | Owns `sensor_readings`, `alerts`, `drone_inspections`, `incident_reports`. | At-least-once outbox delivery + idempotent `sensor_readings` unique constraint (`GC-08`/`GC-09`). |
| **Python ML Service** | Anomaly scoring (`IsolationForest`), species classification (`PyTorch`), spread forecast (`Ridge`). | Stateless inference; reads versioned model artifacts (`ml/*.pkl`, `*.pt`). | NDJSON stdin/stdout (single-node) or FastAPI HTTP (`ml/main.py` when decoupled). |
| **PostgreSQL 16** | Primary durable store for telemetry, provenance, nonces, outbox, and audit logs. | All relational + time-series state. | ACID transactions, WAL archiving / PITR. |
| **Redis (Deferred / Conditional)** | **Not required in S02.** Introduced only when horizontally scaling `> 1` API instance for cross-instance SSE fan-out or distributed rate-limiting. | Ephemeral pub/sub only. | Pub/Sub. |
