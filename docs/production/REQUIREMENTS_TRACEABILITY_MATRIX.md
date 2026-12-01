# DeepSea Guardian — Requirements Traceability Matrix (RTM)

**Date:** 2026-11-28  
**Purpose:** Trace functional/non-functional requirements and Gate C guarantees (`GC-01`–`GC-12`) to ADRs, code modules, and test suites.

---

## 1. Gate C Guarantees Preservation Matrix

> [!IMPORTANT]
> Existing SQLite test passes verify the **current SQLite implementation**. In S02, every `GC-01`–`GC-12` check MUST be re-executed against PostgreSQL before claiming PostgreSQL compliance.

| Gate C ID | Requirement | ADR / Module | Current SQLite Test | S02 Re-verification Trigger |
|---|---|---|---|---|
| **GC-01** | Duplicate readingId + payload -> no duplicate reading | ADR-003, `sensors.ts`, `sensorConsumer.ts` | `ingestIdempotency.test.ts`, Docker E2E | DB backend, Ingestion API, Event processing |
| **GC-02** | Conflicting payload for readingId -> `409` | `sensors.ts`, `ingestion_records` | `ingestIdempotency.test.ts` | DB backend, Ingestion API |
| **GC-03** | Valid signed v2 request accepted | ADR-004, `deviceAuth.ts` | `deviceReplayAuth.test.ts`, Docker E2E | Auth protocol, Ingestion API |
| **GC-04** | Invalid signature rejected (`403`) | `deviceAuth.ts`, `app.ts` (`rawBody`) | `deviceReplayAuth.test.ts` | Auth protocol |
| **GC-05** | Expired timestamp rejected (`401`) | `deviceAuth.ts` | `deviceReplayAuth.test.ts` | Auth protocol |
| **GC-06** | Reused nonce rejected (`403`) | `deviceAuth.ts`, `device_nonces` | `deviceReplayAuth.test.ts`, Docker E2E | DB backend, Auth protocol |
| **GC-07** | Idempotency & replay survive restart | `db/index.ts`, `deviceAuth.ts`, `sensors.ts` | `deviceReplayAuth.test.ts` | DB backend, Deployment topology |
| **GC-08** | Concurrent duplicates -> 1 reading, no dup mission/alert | `sensors.ts`, `sensorConsumer.ts`, `droneDispatcher.ts` | `ingestIdempotency.test.ts` | DB backend, Event processing |
| **GC-09** | Interrupted queued reading recovers safely | ADR-003, `sensorPipeline.ts`, `sensorConsumer.ts` | `ingestIdempotency.test.ts` | DB backend, Event processing |
| **GC-10** | Production requires signed auth (`401` on v1) | `deviceAuth.ts`, `docker-compose.yml` | `deviceReplayAuth.test.ts`, Docker E2E | Auth protocol, Docker config |
| **GC-11** | Docker build + signed E2E workflow | ADR-010, `docker-compose.yml`, `backend/Dockerfile` | Manual Docker E2E (`0a1e868`) | Docker config, ML serving, Deployment |
| **GC-12** | Full backend typecheck + regression suite | `backend/jest.config.json` | `tsc --noEmit` + 21/21 suites (193 tests) | All backend/DB/ML/API changes |

---

## 2. Functional & NFR Traceability

| Req ID | NFRs | ADR | Primary Module(s) | Existing Tests | Phase |
|---|---|---|---|---|---|
| **FR-01, FR-02** | NFR-10 | — | `authMiddleware.ts`, `routes/auth.ts`, `validation.ts` | `security.test.ts`, `api.test.ts` | Done (Stage I) |
| **FR-03, FR-04** | NFR-03, NFR-10 | ADR-004 | `deviceAuth.ts`, `routes/sensors.ts` | `deviceIngest.test.ts`, `deviceReplayAuth.test.ts` | Done (S02+ registry) |
| **FR-05..FR-08** | NFR-05, NFR-06 | ADR-002, ADR-003 | `validation.ts`, `sensors.ts`, `sensorPipeline.ts`, `sensorConsumer.ts` | `ingestIdempotency.test.ts`, `ingestGuard.test.ts` | Done SQLite / S02 PG |
| **FR-09** | NFR-09 | — | `ml/simulate_live_data.py` | Docker E2E | Done (72h soak pending) |
| **FR-10, FR-11** | — | ADR-005 | `argoAdapter.ts`, `noaaNerrsAdapter.ts`, `replayEngine.ts`, `scenarioEngine.ts` | `s03DataPlatform.test.ts`, `t05ScientificData.test.ts` | Done (S03 + T05) |
| **FR-12** | — | ADR-005 | `sensors.ts`, `sensorConsumer.ts`, `system.ts`, `outbox.ts`, `map/page.tsx` | `deviceIngest.test.ts`, `systemIntelligence.test.ts`, `t07QueueAndSse.test.ts` | Done (S02 + T07) |
| **FR-13, FR-14, FR-15** | NFR-04 | ADR-006 | `mlWorker.ts`, `speciesWorker.ts`, `ml/predict_server.py`, `ml/classify_species_server.py`, `ml/coastal_anomaly_model.pkl` | `pipeline.test.ts`, `s06MlLifecycle.test.ts`, `t06MlImprovement.test.ts` | Done (S06 + T06) |
| **FR-16..FR-18** | NFR-02 | ADR-008, ADR-009 | `droneDispatcher.ts`, `inspectionSimulator.ts`, `incidentReport*.ts` | `droneSelection.test.ts`, `inspection.test.ts`, `incidentReport.test.ts`, `e2e.test.ts` | Done |
| **FR-19, FR-20** | NFR-01, NFR-02 | ADR-007, ADR-012 | `sseManager.ts`, `app.ts`, `storageHealth.ts` | `sse.test.ts`, `dbMaintenance.test.ts` | Done |
| **FR-21** | NFR-10 | ADR-012 | Planned `audit_logs` | None yet | S02 / Post-S02 |
| **FR-22** | NFR-07, NFR-08, NFR-12 | ADR-011 | `scripts/db-maintenance.js` | `dbMaintenance.test.ts`, `testIsolation.test.ts` | Done SQLite / S02 PG |
| **FR-23, FR-24** | — | ADR-004 | `hardware/esp32/` | None | Stage II / III |

---

## 3. S02 PostgreSQL Verification Status
- **PG 16 Core & Concurrency Suites:** `pgConcurrency.test.ts` (6/6), `ingestIdempotency.test.ts` (6/6), `deviceReplayAuth.test.ts` (8/8), `api.test.ts` (11/11), `security.test.ts` (22/22) — all passed against PostgreSQL 16 (`deepsea_jest_*` isolated schemas).
- **Docker Compose PG 16 E2E:** `postgres` + `backend` + `frontend` healthy; `/api/ready` (`driver=postgres`, `migrationsApplied=1`, `ml=true`); signed v2 anomaly ingest (`202`), replay (`403`), duplicate (`200`), 100-req burst (`p50=62.7ms`, `p95=199.6ms`), `outbox_done=96`, restart persistence (`96` rows).

---

## 4. S06 Production ML Engineering Verification Status
- **Model Registry & Integrity (`S06-01`, `S06-02`, `S06-06`):** `ml/model_registry.json` + `backend/src/lib/mlRegistry.ts` + `GET /api/system/ml-registry` (`allVerified: true` in `s06MlLifecycle.test.ts` and Docker).
- **Scientific Conversions (`S06-05`):** `backend/src/lib/dataQuality/validator.ts` (`convertDepth`, `convertOxygen`, `estimateSeawaterDensityKgPerL`) verified in `s06MlLifecycle.test.ts`.
- **ML Monitoring (`S06-07`):** `backend/src/lib/runtimeMetrics.ts` (`getMlMonitoringStats`) wired into `sensorConsumer.ts` and `GET /api/system/intelligence`.
- **Regression (`S06-08`):** `26/26` PG 16 Jest suites (`219/219` tests) passing without `--forceExit`.

---

## 5. S07 Production Mission Orchestration Verification Status
- **Persistent Mission Lifecycle & Recovery (`S07-01`, `S07-03`, `S07-06`):** `005_s07_mission_lifecycle.sql`, `missionLifecycle.ts`, `routes/missions.ts` (`authorize`/`cancel`/`fail`/`retry` + RBAC + audit logs) verified in `s07MissionOrchestration.test.ts` & `e2e.test.ts`.
- **Atomic Drone Reservation (`S07-02`):** `reserveDroneAtomic()` concurrency verified in `s07MissionOrchestration.test.ts`.
- **Evidence Model Identity & Report Integrity (`S07-04`, `S07-05`):** `ml/app.py` (`400` on invalid base64/corrupt image), `inspectionAI.ts`, `vision/pipeline.ts`, and `incidentReport.ts` (JSON + PDF) verified in `s07MissionOrchestration.test.ts` and Docker `deepsea-s07`.
- **Regression (`S07-08`):** `27/27` PG 16 Jest suites (`223/223` tests) passing without `--forceExit`.

---

## 6. S08 Frontend Production Engineering Verification Status
- **Navigation, Offline Fonts & Operational Pages (`S08-01`–`S08-06`):** `layout.tsx`/`globals.css` (`FPC-021`), `Sidebar.tsx`, `/scientific-data`, `/admin`, `/drones` mission controls, `/system-intelligence` ML registry.
- **Browser E2E, SSE, Responsive & A11y (`S08-07`, `S08-08`):** Playwright on Docker `deepsea-s08` (`SSE_DOM_UPDATED: true`, `MISSION_COMPLETED`, `BROWSER_PDF_DOWNLOAD: 200`), `0` overflow across `360–1920px`, `axe-core` `0` violations across `17/17` routes.
- **Frontend Regression:** `tsc --noEmit` (0), `npm run lint` (0), `npm test` (`36/36`), `next build` (`97/97` static pages).

---

## 7. S09 Production Observability Verification Status
- **Structured Logs & Tracing (`S09-01`, `S09-05`):** `logger.ts`, `app.ts`, `sensorConsumer.ts`, `/api/system/observability` verified in `s09Observability.test.ts` and Docker `deepsea-s09`.
- **Prometheus Metrics, Storage & Alerting (`S09-02`, `S09-03`, `S09-04`, `S09-06`):** `metrics.ts`, `GET /api/metrics`, `storageHealth.ts` (`backend_container_fs`), `monitoring/` + Docker `--profile monitoring` (`prometheus` + `grafana` healthy, `7` alert rules loaded).
- **Regression (`S09-08`):** `28/28` PG 16 Jest suites (`227/227` tests) passing without `--forceExit`.

---

## 8. S10 Production Deployment & Infrastructure Verification Status
- **Non-Root Containers & Proxy (`S10-01`, `S10-02`):** `backend/Dockerfile`, `frontend/Dockerfile` (`uid=1000(node)`), `deploy/nginx.conf`, `.env.staging.example`, `docker-compose.yml` (`deepsea-s10` 6/6 healthy via `127.0.0.1:8080`).
- **CI/CD, PITR & Encrypted Backups (`S10-03`–`S10-05`):** `.github/workflows/ci.yml` (PG 16 + manual approval gate), `scripts/pg-backup-restore.js --encrypt` (`aes-256-gcm` restore `209ms`), isolated PG 16 PITR drill (`PITR_RECOVERY_MS=1739`).

---

## 9. S11 Performance & Resilience Verification Status
- **Benchmarks & Integrity (`S11-01`–`S11-03`, `S11-06`):** `scripts/s11-benchmark.mjs` L1 (`p95=325.78ms`, `48/48` outbox reconciled), L2 (`429` rate-limit bottleneck documented), `docker stats` bounded (`backend` `491.8 MiB`, `postgres` `66.64 MiB`); 72h soak tracked in `FPC-043`.
- **Resilience, Dashboards & Staging E2E (`S11-04`, `S11-05`, `S11-07`, `S11-08`):** `s11Resilience.test.ts`, PG pause `503->200`, backend restart `4s`, Grafana 6-panel dashboard (`200`), Playwright on `http://localhost:8080` (`SSE_DOM_UPDATED=true`, `BROWSER_PDF_DOWNLOAD=200`), `29/29` PG Jest suites (`228/228` tests) passing without `--forceExit`.

---

## 10. Final Production Closure (FPC) Verification Status
- **Dependency & Container Hardening (`FPC-023`, `FPC-039`):** Frontend upgraded to `next@16.4.6` (`proxy.ts`), `zod@4.6.7`, `@hookform/resolvers@7.0.9` (`0` npm vulns); `backend/Dockerfile` (`node:22-bookworm-slim`, `Pillow==13.0.0`, prod npm) & `frontend/Dockerfile` (`node:22-alpine`, pruned prod) rebuilt & scanned with Trivy `0.76.2`.
- **ML Runtime & Unknown-Input Evaluation (`FPC-028`, `FPC-029`):** CPU-only `torch-2.15.0+cpu` loads `MobileNetV3-Small` (`325.0 MB` RSS); `33` local marine samples (`78.8%` vs RF `51.5%`) & synthetic OOD (`0.17–0.35`) documented; `ml/app.py` `400` on malformed images; Nginx E2E incident report records `MobileNetV3-Small`.
- **Rate Limiting, 10m Baseline, Alerting & Rollback (`FPC-036`, `FPC-042`, `FPC-044`):** Layered rate limit (`1000/min` IP + `60/min` post-auth device) verified; 10-minute 100-device Nginx baseline (`1910/1910` `202`, `p95=93.65ms`, `1911/1911` outbox `done`); Prometheus `DeepSeaPostgresDown` firing/recovery; `deepsea-fpc-backend`↔`deepsea-s10-backend` rollback (`14s`/`6s`, `193` rows preserved).
- **Accessibility & Final Regression (`FPC-033`, `FPC-045`):** Playwright keyboard-only walkthrough (`KB_LOGIN_STATUS=200`, `KB_FORM_VALIDATION_SHOWN=true`, `KB_TAB_FOCUS_COUNT=8`), `frontend` `tsc`/`eslint`/`36/36`/`next build` (`96` routes), `secret-scan` `0` findings, `29/29` PG Jest (`229/229`).
