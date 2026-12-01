# DeepSea Guardian — Frontend Functionality Matrix (`T07`)

Verified against `frontend/src/app/**/page.tsx`, `frontend/src/components/layout/Sidebar.tsx`, and backend Express routes.

| Module | Route | Auth / Role | Connected Backend APIs | Live / Data Source | Status & Notes |
|---|---|---|---|---|---|
| **Command Center** | `/dashboard` | Auth (`user`/`admin`) | `/api/system/intelligence`, `/api/sensors`, `/api/alerts`, `/api/sensors/stream` (SSE) | PostgreSQL + SSE | **Operational**; live KPIs, SSE updates, loading/empty/error states |
| **Ocean Monitor** | `/map` | Auth (`user`/`admin`) | `/api/datasets/stations/geo`, `/api/sensors/stream` (SSE), mission sync | Leaflet + PG + SSE | **Operational (Enhanced T07)**; NOAA/Argo point layers, parameter selector, accessible station table |
| **Sensor Network** | `/sensors` | Auth (`user`/`admin`) | `/api/sensors`, `/api/sensors/ingest` | PostgreSQL + SSE | **Operational**; real-time/stored telemetry table |
| **Scientific Data & Replay** | `/scientific-data` | Auth / Admin mutations | `/api/datasets/adapters`, `/imports`, `/summary`, `/scenarios`, `/replay`, `/import/*` | PostgreSQL + NOAA/Argo | **Operational**; NOAA/Argo import, station replay, data-informed simulation, T06 summary |
| **AI Center** | `/ai-center` | Auth (`user`/`admin`) | `/api/sensors/predict`, `/api/reports/download` | `mlWorker` + `forecast_spread.py` | **Operational (Fixed T07)**; `AnomalyDetector` now handles `MODEL_NOT_APPLICABLE` tri-state |
| **ML & Intelligence** | `/system-intelligence` | Auth (`user`/`admin`) | `/api/system/intelligence`, `/api/system/ml-registry`, `/api/metrics` | Runtime + PG + Registry | **Operational**; bounded latency telemetry, pool, outbox, model SHA-256 status |
| **Missions & Fleet** | `/drones`, `/drones/[id]` | Auth (`user`/`admin`) | `/api/missions/*`, `/api/drones`, `/api/sensors/stream` | PostgreSQL + SSE | **Operational**; persistent simulated mission lifecycle |
| **Incidents & Alerts** | `/alerts` | Auth / Admin actions | `/api/alerts`, `/api/alerts/:id/*` | PostgreSQL + SSE | **Operational**; severity filter, acknowledge/resolve |
| **Incident Reports** | `/reports`, `/incident-reports/[inspectionId]` | Auth (`user`/`admin`) | `/api/reports`, `/api/reports/download`, `/api/reports/:id/pdf` | PostgreSQL + PDFKit | **Operational**; records model identity & fallback |
| **Administration** | `/admin` | Admin | `/api/system/outbox/*`, `/api/system/devices/*`, `/api/system/audit` | PostgreSQL | **Operational**; outbox redrive, device key rotation/revocation, audit log |
| **Settings / Profile** | `/settings`, `/profile` | Auth (`user`/`admin`) | `/api/settings`, `/api/auth/me` | PostgreSQL | **Operational**; includes T04 `Escape`/focus dialog fix |
| **Biodiversity / Pollution / Risk** | `/species`, `/pollution`, `/risk` | Auth (`user`/`admin`) | `/api/species/classify`, static + API | Static catalog + ML | **Operational**; species classifier surfaces `IDENTIFIED`/`UNCERTAIN`/`UNSUPPORTED_INPUT` |
