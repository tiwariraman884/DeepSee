# DeepSea Guardian — Requirements Traceability Matrix (RTM)

**Date:** 2026-11-28  
**Purpose:** Trace functional/non-functional requirements and Gate C guarantees (***REMOVED***GC-01***REMOVED***–***REMOVED***GC-12***REMOVED***) to ADRs, code modules, and test suites.

---

## 1. Gate C Guarantees Preservation Matrix

> [!IMPORTANT]
> Existing SQLite test passes verify the **current SQLite implementation**. In S02, every ***REMOVED***GC-01***REMOVED***–***REMOVED***GC-12***REMOVED*** check MUST be re-executed against PostgreSQL before claiming PostgreSQL compliance.

| Gate C ID | Requirement | ADR / Module | Current SQLite Test | S02 Re-verification Trigger |
|---|---|---|---|---|
| **GC-01** | Duplicate readingId ***REMOVED*** payload -> no duplicate reading | ADR-003, ***REMOVED***sensors.ts***REMOVED***, ***REMOVED***sensorConsumer.ts***REMOVED*** | ***REMOVED***ingestIdempotency.test.ts***REMOVED***, Docker E2E | DB backend, Ingestion API, Event processing |
| **GC-02** | Conflicting payload for readingId -> ***REMOVED***409***REMOVED*** | ***REMOVED***sensors.ts***REMOVED***, ***REMOVED***ingestion_records***REMOVED*** | ***REMOVED***ingestIdempotency.test.ts***REMOVED*** | DB backend, Ingestion API |
| **GC-03** | Valid signed v2 request accepted | ADR-004, ***REMOVED***deviceAuth.ts***REMOVED*** | ***REMOVED***deviceReplayAuth.test.ts***REMOVED***, Docker E2E | Auth protocol, Ingestion API |
| **GC-04** | Invalid signature rejected (***REMOVED***403***REMOVED***) | ***REMOVED***deviceAuth.ts***REMOVED***, ***REMOVED***app.ts***REMOVED*** (***REMOVED***rawBody***REMOVED***) | ***REMOVED***deviceReplayAuth.test.ts***REMOVED*** | Auth protocol |
| **GC-05** | Expired timestamp rejected (***REMOVED***401***REMOVED***) | ***REMOVED***deviceAuth.ts***REMOVED*** | ***REMOVED***deviceReplayAuth.test.ts***REMOVED*** | Auth protocol |
| **GC-06** | Reused nonce rejected (***REMOVED***403***REMOVED***) | ***REMOVED***deviceAuth.ts***REMOVED***, ***REMOVED***device_nonces***REMOVED*** | ***REMOVED***deviceReplayAuth.test.ts***REMOVED***, Docker E2E | DB backend, Auth protocol |
| **GC-07** | Idempotency & replay survive restart | ***REMOVED***db/index.ts***REMOVED***, ***REMOVED***deviceAuth.ts***REMOVED***, ***REMOVED***sensors.ts***REMOVED*** | ***REMOVED***deviceReplayAuth.test.ts***REMOVED*** | DB backend, Deployment topology |
| **GC-08** | Concurrent duplicates -> 1 reading, no dup mission/alert | ***REMOVED***sensors.ts***REMOVED***, ***REMOVED***sensorConsumer.ts***REMOVED***, ***REMOVED***droneDispatcher.ts***REMOVED*** | ***REMOVED***ingestIdempotency.test.ts***REMOVED*** | DB backend, Event processing |
| **GC-09** | Interrupted queued reading recovers safely | ADR-003, ***REMOVED***sensorPipeline.ts***REMOVED***, ***REMOVED***sensorConsumer.ts***REMOVED*** | ***REMOVED***ingestIdempotency.test.ts***REMOVED*** | DB backend, Event processing |
| **GC-10** | Production requires signed auth (***REMOVED***401***REMOVED*** on v1) | ***REMOVED***deviceAuth.ts***REMOVED***, ***REMOVED***docker-compose.yml***REMOVED*** | ***REMOVED***deviceReplayAuth.test.ts***REMOVED***, Docker E2E | Auth protocol, Docker config |
| **GC-11** | Docker build ***REMOVED*** signed E2E workflow | ADR-010, ***REMOVED***docker-compose.yml***REMOVED***, ***REMOVED***backend/Dockerfile***REMOVED*** | Manual Docker E2E (***REMOVED***0a1e868***REMOVED***) | Docker config, ML serving, Deployment |
| **GC-12** | Full backend typecheck ***REMOVED*** regression suite | ***REMOVED***backend/jest.config.json***REMOVED*** | ***REMOVED***tsc --noEmit***REMOVED*** ***REMOVED*** 21/21 suites (193 tests) | All backend/DB/ML/API changes |

---

## 2. Functional & NFR Traceability

| Req ID | NFRs | ADR | Primary Module(s) | Existing Tests | Phase |
|---|---|---|---|---|---|
| **FR-01, FR-02** | NFR-10 | — | ***REMOVED***authMiddleware.ts***REMOVED***, ***REMOVED***routes/auth.ts***REMOVED***, ***REMOVED***validation.ts***REMOVED*** | ***REMOVED***security.test.ts***REMOVED***, ***REMOVED***api.test.ts***REMOVED*** | Done (Stage I) |
| **FR-03, FR-04** | NFR-03, NFR-10 | ADR-004 | ***REMOVED***deviceAuth.ts***REMOVED***, ***REMOVED***routes/sensors.ts***REMOVED*** | ***REMOVED***deviceIngest.test.ts***REMOVED***, ***REMOVED***deviceReplayAuth.test.ts***REMOVED*** | Done (S02***REMOVED*** registry) |
| **FR-05..FR-08** | NFR-05, NFR-06 | ADR-002, ADR-003 | ***REMOVED***validation.ts***REMOVED***, ***REMOVED***sensors.ts***REMOVED***, ***REMOVED***sensorPipeline.ts***REMOVED***, ***REMOVED***sensorConsumer.ts***REMOVED*** | ***REMOVED***ingestIdempotency.test.ts***REMOVED***, ***REMOVED***ingestGuard.test.ts***REMOVED*** | Done SQLite / S02 PG |
| **FR-09** | NFR-09 | — | ***REMOVED***ml/simulate_live_data.py***REMOVED*** | Docker E2E | Done (72h soak pending) |
| **FR-10, FR-11** | — | ADR-005 | ***REMOVED***argoAdapter.ts***REMOVED***, ***REMOVED***noaaNerrsAdapter.ts***REMOVED***, ***REMOVED***replayEngine.ts***REMOVED***, ***REMOVED***scenarioEngine.ts***REMOVED*** | ***REMOVED***s03DataPlatform.test.ts***REMOVED***, ***REMOVED***t05ScientificData.test.ts***REMOVED*** | Done (S03 ***REMOVED*** T05) |
| **FR-12** | — | ADR-005 | ***REMOVED***sensors.ts***REMOVED***, ***REMOVED***sensorConsumer.ts***REMOVED***, ***REMOVED***system.ts***REMOVED***, ***REMOVED***outbox.ts***REMOVED***, ***REMOVED***map/page.tsx***REMOVED*** | ***REMOVED***deviceIngest.test.ts***REMOVED***, ***REMOVED***systemIntelligence.test.ts***REMOVED***, ***REMOVED***t07QueueAndSse.test.ts***REMOVED*** | Done (S02 ***REMOVED*** T07) |
| **FR-13, FR-14, FR-15** | NFR-04 | ADR-006 | ***REMOVED***mlWorker.ts***REMOVED***, ***REMOVED***speciesWorker.ts***REMOVED***, ***REMOVED***ml/predict_server.py***REMOVED***, ***REMOVED***ml/classify_species_server.py***REMOVED***, ***REMOVED***ml/coastal_anomaly_model.pkl***REMOVED*** | ***REMOVED***pipeline.test.ts***REMOVED***, ***REMOVED***s06MlLifecycle.test.ts***REMOVED***, ***REMOVED***t06MlImprovement.test.ts***REMOVED*** | Done (S06 ***REMOVED*** T06) |
| **FR-16..FR-18** | NFR-02 | ADR-008, ADR-009 | ***REMOVED***droneDispatcher.ts***REMOVED***, ***REMOVED***inspectionSimulator.ts***REMOVED***, ***REMOVED***incidentReport*.ts***REMOVED*** | ***REMOVED***droneSelection.test.ts***REMOVED***, ***REMOVED***inspection.test.ts***REMOVED***, ***REMOVED***incidentReport.test.ts***REMOVED***, ***REMOVED***e2e.test.ts***REMOVED*** | Done |
| **FR-19, FR-20** | NFR-01, NFR-02 | ADR-007, ADR-012 | ***REMOVED***sseManager.ts***REMOVED***, ***REMOVED***app.ts***REMOVED***, ***REMOVED***storageHealth.ts***REMOVED*** | ***REMOVED***sse.test.ts***REMOVED***, ***REMOVED***dbMaintenance.test.ts***REMOVED*** | Done |
| **FR-21** | NFR-10 | ADR-012 | Planned ***REMOVED***audit_logs***REMOVED*** | None yet | S02 / Post-S02 |
| **FR-22** | NFR-07, NFR-08, NFR-12 | ADR-011 | ***REMOVED***scripts/db-maintenance.js***REMOVED*** | ***REMOVED***dbMaintenance.test.ts***REMOVED***, ***REMOVED***testIsolation.test.ts***REMOVED*** | Done SQLite / S02 PG |
| **FR-23, FR-24** | — | ADR-004 | ***REMOVED***hardware/esp32/***REMOVED*** | None | Stage II / III |

---

## 3. S02 PostgreSQL Verification Status
- **PG 16 Core & Concurrency Suites:** ***REMOVED***pgConcurrency.test.ts***REMOVED*** (6/6), ***REMOVED***ingestIdempotency.test.ts***REMOVED*** (6/6), ***REMOVED***deviceReplayAuth.test.ts***REMOVED*** (8/8), ***REMOVED***api.test.ts***REMOVED*** (11/11), ***REMOVED***security.test.ts***REMOVED*** (22/22) — all passed against PostgreSQL 16 (***REMOVED***deepsea_jest_****REMOVED*** isolated schemas).
- **Docker Compose PG 16 E2E:** ***REMOVED***postgres***REMOVED*** ***REMOVED*** ***REMOVED***backend***REMOVED*** ***REMOVED*** ***REMOVED***frontend***REMOVED*** healthy; ***REMOVED***/api/ready***REMOVED*** (***REMOVED***driver=postgres***REMOVED***, ***REMOVED***migrationsApplied=1***REMOVED***, ***REMOVED***ml=true***REMOVED***); signed v2 anomaly ingest (***REMOVED***202***REMOVED***), replay (***REMOVED***403***REMOVED***), duplicate (***REMOVED***200***REMOVED***), 100-req burst (***REMOVED***p50=62.7ms***REMOVED***, ***REMOVED***p95=199.6ms***REMOVED***), ***REMOVED***outbox_done=96***REMOVED***, restart persistence (***REMOVED***96***REMOVED*** rows).

---

## 4. S06 Production ML Engineering Verification Status
- **Model Registry & Integrity (***REMOVED***S06-01***REMOVED***, ***REMOVED***S06-02***REMOVED***, ***REMOVED***S06-06***REMOVED***):** ***REMOVED***ml/model_registry.json***REMOVED*** ***REMOVED*** ***REMOVED***backend/src/lib/mlRegistry.ts***REMOVED*** ***REMOVED*** ***REMOVED***GET /api/system/ml-registry***REMOVED*** (***REMOVED***allVerified: true***REMOVED*** in ***REMOVED***s06MlLifecycle.test.ts***REMOVED*** and Docker).
- **Scientific Conversions (***REMOVED***S06-05***REMOVED***):** ***REMOVED***backend/src/lib/dataQuality/validator.ts***REMOVED*** (***REMOVED***convertDepth***REMOVED***, ***REMOVED***convertOxygen***REMOVED***, ***REMOVED***estimateSeawaterDensityKgPerL***REMOVED***) verified in ***REMOVED***s06MlLifecycle.test.ts***REMOVED***.
- **ML Monitoring (***REMOVED***S06-07***REMOVED***):** ***REMOVED***backend/src/lib/runtimeMetrics.ts***REMOVED*** (***REMOVED***getMlMonitoringStats***REMOVED***) wired into ***REMOVED***sensorConsumer.ts***REMOVED*** and ***REMOVED***GET /api/system/intelligence***REMOVED***.
- **Regression (***REMOVED***S06-08***REMOVED***):** ***REMOVED***26/26***REMOVED*** PG 16 Jest suites (***REMOVED***219/219***REMOVED*** tests) passing without ***REMOVED***--forceExit***REMOVED***.

---

## 5. S07 Production Mission Orchestration Verification Status
- **Persistent Mission Lifecycle & Recovery (***REMOVED***S07-01***REMOVED***, ***REMOVED***S07-03***REMOVED***, ***REMOVED***S07-06***REMOVED***):** ***REMOVED***005_s07_mission_lifecycle.sql***REMOVED***, ***REMOVED***missionLifecycle.ts***REMOVED***, ***REMOVED***routes/missions.ts***REMOVED*** (***REMOVED***authorize***REMOVED***/***REMOVED***cancel***REMOVED***/***REMOVED***fail***REMOVED***/***REMOVED***retry***REMOVED*** ***REMOVED*** RBAC ***REMOVED*** audit logs) verified in ***REMOVED***s07MissionOrchestration.test.ts***REMOVED*** & ***REMOVED***e2e.test.ts***REMOVED***.
- **Atomic Drone Reservation (***REMOVED***S07-02***REMOVED***):** ***REMOVED***reserveDroneAtomic()***REMOVED*** concurrency verified in ***REMOVED***s07MissionOrchestration.test.ts***REMOVED***.
- **Evidence Model Identity & Report Integrity (***REMOVED***S07-04***REMOVED***, ***REMOVED***S07-05***REMOVED***):** ***REMOVED***ml/app.py***REMOVED*** (***REMOVED***400***REMOVED*** on invalid base64/corrupt image), ***REMOVED***inspectionAI.ts***REMOVED***, ***REMOVED***vision/pipeline.ts***REMOVED***, and ***REMOVED***incidentReport.ts***REMOVED*** (JSON ***REMOVED*** PDF) verified in ***REMOVED***s07MissionOrchestration.test.ts***REMOVED*** and Docker ***REMOVED***deepsea-s07***REMOVED***.
- **Regression (***REMOVED***S07-08***REMOVED***):** ***REMOVED***27/27***REMOVED*** PG 16 Jest suites (***REMOVED***223/223***REMOVED*** tests) passing without ***REMOVED***--forceExit***REMOVED***.

---

## 6. S08 Frontend Production Engineering Verification Status
- **Navigation, Offline Fonts & Operational Pages (***REMOVED***S08-01***REMOVED***–***REMOVED***S08-06***REMOVED***):** ***REMOVED***layout.tsx***REMOVED***/***REMOVED***globals.css***REMOVED*** (***REMOVED***FPC-021***REMOVED***), ***REMOVED***Sidebar.tsx***REMOVED***, ***REMOVED***/scientific-data***REMOVED***, ***REMOVED***/admin***REMOVED***, ***REMOVED***/drones***REMOVED*** mission controls, ***REMOVED***/system-intelligence***REMOVED*** ML registry.
- **Browser E2E, SSE, Responsive & A11y (***REMOVED***S08-07***REMOVED***, ***REMOVED***S08-08***REMOVED***):** Playwright on Docker ***REMOVED***deepsea-s08***REMOVED*** (***REMOVED***SSE_DOM_UPDATED: true***REMOVED***, ***REMOVED***MISSION_COMPLETED***REMOVED***, ***REMOVED***BROWSER_PDF_DOWNLOAD: 200***REMOVED***), ***REMOVED***0***REMOVED*** overflow across ***REMOVED***360–1920px***REMOVED***, ***REMOVED***axe-core***REMOVED*** ***REMOVED***0***REMOVED*** violations across ***REMOVED***17/17***REMOVED*** routes.
- **Frontend Regression:** ***REMOVED***tsc --noEmit***REMOVED*** (0), ***REMOVED***npm run lint***REMOVED*** (0), ***REMOVED***npm test***REMOVED*** (***REMOVED***36/36***REMOVED***), ***REMOVED***next build***REMOVED*** (***REMOVED***97/97***REMOVED*** static pages).

---

## 7. S09 Production Observability Verification Status
- **Structured Logs & Tracing (***REMOVED***S09-01***REMOVED***, ***REMOVED***S09-05***REMOVED***):** ***REMOVED***logger.ts***REMOVED***, ***REMOVED***app.ts***REMOVED***, ***REMOVED***sensorConsumer.ts***REMOVED***, ***REMOVED***/api/system/observability***REMOVED*** verified in ***REMOVED***s09Observability.test.ts***REMOVED*** and Docker ***REMOVED***deepsea-s09***REMOVED***.
- **Prometheus Metrics, Storage & Alerting (***REMOVED***S09-02***REMOVED***, ***REMOVED***S09-03***REMOVED***, ***REMOVED***S09-04***REMOVED***, ***REMOVED***S09-06***REMOVED***):** ***REMOVED***metrics.ts***REMOVED***, ***REMOVED***GET /api/metrics***REMOVED***, ***REMOVED***storageHealth.ts***REMOVED*** (***REMOVED***backend_container_fs***REMOVED***), ***REMOVED***monitoring/***REMOVED*** ***REMOVED*** Docker ***REMOVED***--profile monitoring***REMOVED*** (***REMOVED***prometheus***REMOVED*** ***REMOVED*** ***REMOVED***grafana***REMOVED*** healthy, ***REMOVED***7***REMOVED*** alert rules loaded).
- **Regression (***REMOVED***S09-08***REMOVED***):** ***REMOVED***28/28***REMOVED*** PG 16 Jest suites (***REMOVED***227/227***REMOVED*** tests) passing without ***REMOVED***--forceExit***REMOVED***.

---

## 8. S10 Production Deployment & Infrastructure Verification Status
- **Non-Root Containers & Proxy (***REMOVED***S10-01***REMOVED***, ***REMOVED***S10-02***REMOVED***):** ***REMOVED***backend/Dockerfile***REMOVED***, ***REMOVED***frontend/Dockerfile***REMOVED*** (***REMOVED***uid=1000(node)***REMOVED***), ***REMOVED***deploy/nginx.conf***REMOVED***, ***REMOVED***.env.staging.example***REMOVED***, ***REMOVED***docker-compose.yml***REMOVED*** (***REMOVED***deepsea-s10***REMOVED*** 6/6 healthy via ***REMOVED***127.0.0.1:8080***REMOVED***).
- **CI/CD, PITR & Encrypted Backups (***REMOVED***S10-03***REMOVED***–***REMOVED***S10-05***REMOVED***):** ***REMOVED***.github/workflows/ci.yml***REMOVED*** (PG 16 ***REMOVED*** manual approval gate), ***REMOVED***scripts/pg-backup-restore.js --encrypt***REMOVED*** (***REMOVED***aes-256-gcm***REMOVED*** restore ***REMOVED***209ms***REMOVED***), isolated PG 16 PITR drill (***REMOVED***PITR_RECOVERY_MS=1739***REMOVED***).

---

## 9. S11 Performance & Resilience Verification Status
- **Benchmarks & Integrity (***REMOVED***S11-01***REMOVED***–***REMOVED***S11-03***REMOVED***, ***REMOVED***S11-06***REMOVED***):** ***REMOVED***scripts/s11-benchmark.mjs***REMOVED*** L1 (***REMOVED***p95=325.78ms***REMOVED***, ***REMOVED***48/48***REMOVED*** outbox reconciled), L2 (***REMOVED***429***REMOVED*** rate-limit bottleneck documented), ***REMOVED***docker stats***REMOVED*** bounded (***REMOVED***backend***REMOVED*** ***REMOVED***491.8 MiB***REMOVED***, ***REMOVED***postgres***REMOVED*** ***REMOVED***66.64 MiB***REMOVED***); 72h soak tracked in ***REMOVED***FPC-043***REMOVED***.
- **Resilience, Dashboards & Staging E2E (***REMOVED***S11-04***REMOVED***, ***REMOVED***S11-05***REMOVED***, ***REMOVED***S11-07***REMOVED***, ***REMOVED***S11-08***REMOVED***):** ***REMOVED***s11Resilience.test.ts***REMOVED***, PG pause ***REMOVED***503->200***REMOVED***, backend restart ***REMOVED***4s***REMOVED***, Grafana 6-panel dashboard (***REMOVED***200***REMOVED***), Playwright on ***REMOVED***http://localhost:8080***REMOVED*** (***REMOVED***SSE_DOM_UPDATED=true***REMOVED***, ***REMOVED***BROWSER_PDF_DOWNLOAD=200***REMOVED***), ***REMOVED***29/29***REMOVED*** PG Jest suites (***REMOVED***228/228***REMOVED*** tests) passing without ***REMOVED***--forceExit***REMOVED***.

---

## 10. Final Production Closure (FPC) Verification Status
- **Dependency & Container Hardening (***REMOVED***FPC-023***REMOVED***, ***REMOVED***FPC-039***REMOVED***):** Frontend upgraded to ***REMOVED***next@16.4.6***REMOVED*** (***REMOVED***proxy.ts***REMOVED***), ***REMOVED***zod@4.6.7***REMOVED***, ***REMOVED***@hookform/resolvers@7.0.9***REMOVED*** (***REMOVED***0***REMOVED*** npm vulns); ***REMOVED***backend/Dockerfile***REMOVED*** (***REMOVED***node:22-bookworm-slim***REMOVED***, ***REMOVED***Pillow==13.0.0***REMOVED***, prod npm) & ***REMOVED***frontend/Dockerfile***REMOVED*** (***REMOVED***node:22-alpine***REMOVED***, pruned prod) rebuilt & scanned with Trivy ***REMOVED***0.76.2***REMOVED***.
- **ML Runtime & Unknown-Input Evaluation (***REMOVED***FPC-028***REMOVED***, ***REMOVED***FPC-029***REMOVED***):** CPU-only ***REMOVED***torch-2.15.0***REMOVED***cpu***REMOVED*** loads ***REMOVED***MobileNetV3-Small***REMOVED*** (***REMOVED***325.0 MB***REMOVED*** RSS); ***REMOVED***33***REMOVED*** local marine samples (***REMOVED***78.8%***REMOVED*** vs RF ***REMOVED***51.5%***REMOVED***) & synthetic OOD (***REMOVED***0.17–0.35***REMOVED***) documented; ***REMOVED***ml/app.py***REMOVED*** ***REMOVED***400***REMOVED*** on malformed images; Nginx E2E incident report records ***REMOVED***MobileNetV3-Small***REMOVED***.
- **Rate Limiting, 10m Baseline, Alerting & Rollback (***REMOVED***FPC-036***REMOVED***, ***REMOVED***FPC-042***REMOVED***, ***REMOVED***FPC-044***REMOVED***):** Layered rate limit (***REMOVED***1000/min***REMOVED*** IP ***REMOVED*** ***REMOVED***60/min***REMOVED*** post-auth device) verified; 10-minute 100-device Nginx baseline (***REMOVED***1910/1910***REMOVED*** ***REMOVED***202***REMOVED***, ***REMOVED***p95=93.65ms***REMOVED***, ***REMOVED***1911/1911***REMOVED*** outbox ***REMOVED***done***REMOVED***); Prometheus ***REMOVED***DeepSeaPostgresDown***REMOVED*** firing/recovery; ***REMOVED***deepsea-fpc-backend***REMOVED***↔***REMOVED***deepsea-s10-backend***REMOVED*** rollback (***REMOVED***14s***REMOVED***/***REMOVED***6s***REMOVED***, ***REMOVED***193***REMOVED*** rows preserved).
- **Accessibility & Final Regression (***REMOVED***FPC-033***REMOVED***, ***REMOVED***FPC-045***REMOVED***):** Playwright keyboard-only walkthrough (***REMOVED***KB_LOGIN_STATUS=200***REMOVED***, ***REMOVED***KB_FORM_VALIDATION_SHOWN=true***REMOVED***, ***REMOVED***KB_TAB_FOCUS_COUNT=8***REMOVED***), ***REMOVED***frontend***REMOVED*** ***REMOVED***tsc***REMOVED***/***REMOVED***eslint***REMOVED***/***REMOVED***36/36***REMOVED***/***REMOVED***next build***REMOVED*** (***REMOVED***96***REMOVED*** routes), ***REMOVED***secret-scan***REMOVED*** ***REMOVED***0***REMOVED*** findings, ***REMOVED***29/29***REMOVED*** PG Jest (***REMOVED***229/229***REMOVED***).
