# DeepSea Guardian — Production Functional Requirements

**Date:** 2026-11-28  
**Scope:** Software-first production platform (Stage I), with hardware/field items explicitly deferred.

---

## Priority Classification
- `MUST_HAVE` — Required for production software release.
- `SHOULD_HAVE` — High-value operational or scientific capability for post-core increments.
- `FUTURE` — Scale/enterprise enhancements beyond initial production release.
- `DEFERRED_TO_HARDWARE_STAGE` — Stage II (ESP32, physical sensors, calibration).
- `DEFERRED_TO_FIELD_VALIDATION` — Stage III (sea trials, physical ground truth).

---

## Functional Requirements Matrix

| ID | Domain | Requirement | Priority | Measurable Acceptance Criteria |
|---|---|---|---|---|
| **FR-01** | Auth & Session | Users authenticate with email/password against salted bcrypt hashes and receive HS256 JWT/cookie sessions with mandatory `exp`. | `MUST_HAVE` | Invalid/expired/alg=none tokens return `401`; login rejects wrong passwords; `assertSafeProductionAuth()` prevents test bypass outside Jest. |
| **FR-02** | User Admin & RBAC | Admin routes (`requireAdmin`) restrict user management, demo triggers, and system diagnostics to `admin` role; standard users cannot escalate roles via profile updates. | `MUST_HAVE` | `PATCH /api/auth/profile` with `role` returns `400`; non-admin calls to admin endpoints return `403`. |
| **FR-03** | Device Registry & Lifecycle | Devices have unique IDs, bound `sensorId` scopes, active/revoked status, and rotatable shared secrets stored outside the database. | `MUST_HAVE` | Unregistered or revoked device IDs return `403`; device reporting for another `sensorId` returns `403 SENSOR_SCOPE_DENIED`. |
| **FR-04** | Signed Telemetry Ingestion | Hardware/virtual devices authenticate using Protocol v2 HMAC-SHA256 over method, path, timestamp, nonce, and SHA-256 body digest. | `MUST_HAVE` | Production rejects unsigned v1 (`401 SIGNED_AUTH_REQUIRED`), bad signatures (`403`), and timestamps outside `±120s` (`401`). |
| **FR-05** | Schema Validation | All ingestion, diagnostics, prediction, and auth payloads are validated via Zod schemas with physical range bounds before DB/ML use. | `MUST_HAVE` | Out-of-range pH/salinity/oxygen/temperature/turbidity returns `400` with zero DB writes. |
| **FR-06** | Ingestion Idempotency | `POST /api/sensors/ingest` accepts `readingId` / `X-Idempotency-Key`, stores durable `ingestion_records`, detects payload conflicts, and deduplicates retries. | `MUST_HAVE` | Same `(scope, readingId, payload)` returns `200 idempotent:true` with 1 DB row; different payload returns `409 IDEMPOTENCY_CONFLICT`. |
| **FR-07** | Replay Protection | Nonces are atomically persisted with expiry and rejected on reuse across process restarts. | `MUST_HAVE` | Reusing a nonce before or after restart returns `403 REPLAY_DETECTED`. |
| **FR-08** | Crash Recovery | Accepted `queued` readings in `ingestion_records` are replayed on pipeline startup without duplicating readings, alerts, or missions. | `MUST_HAVE` | Simulated crash after `202` recovers 100% of `queued` rows on restart with 0 duplicate `sensor_readings` or `drone_inspections`. |
| **FR-09** | Virtual Device Simulation | Simulator (`ml/simulate_live_data.py`) generates `readingId` and Protocol v2 signed telemetry for continuous software testing. | `MUST_HAVE` | Simulator completes end-to-end signed ingestion and anomaly workflow against Docker backend. |
| **FR-10** | Historical Data Replay | System can replay historical scientific datasets at controlled rates with distinct `replay_timestamp` and `observed_timestamp`. | `SHOULD_HAVE` | Replayed rows preserve original observation timestamps and never carry `source='hardware'`. |
| **FR-11** | Scientific Dataset Integration | Ingest authorized external oceanographic datasets (e.g., NOAA/Copernicus/regional buoys) via typed adapters with dataset IDs. | `SHOULD_HAVE` | Adapter records `source_provider` and `dataset_id`; invalid/missing fields flagged without fabrication. |
| **FR-12** | Data Provenance | Every reading, alert, evidence item, and report records its origin (`simulated`, `synthetic`, `historical`, `observed_api`, `model_derived`, `hardware_test`, `hardware`). | `MUST_HAVE` | UI and APIs expose provenance; `hardware_test` and `simulated` rows cannot masquerade as live `hardware`. |
| **FR-13** | Environmental Monitoring & ML Anomaly Detection | Complete 5-feature telemetry vectors run through IsolationForest; incomplete vectors are stored with `mlReady=false` without feature fabrication. | `MUST_HAVE` | Partial vectors return `mlReady=false` and trigger 0 ML predictions; full anomaly vectors trigger alert + dispatch. |
| **FR-14** | Marine Species Classification | Classify uploaded/captured marine images using the 23-class PyTorch classifier and return calibrated confidence scores in `[0,1]`. | `MUST_HAVE` | Invalid images return `400/422`; valid images return species label and confidence in `[0,1]`. |
| **FR-15** | Scientifically Honest Forecasting | Pollution spread forecasts explicitly label model type (`ridge-polynomial-regression`), uncertainty bounds, and synthetic/historical assumptions. | `SHOULD_HAVE` | Forecast API response includes model identifier and never claims physical validation. |
| **FR-16** | Geospatial Visualization | Interactive map displays sensors, pollution events, drone routes, and inspection status with accurate coordinates. | `MUST_HAVE` | Coordinates render accurately without marker drift; routes avoid NaN/unbounded loops. |
| **FR-17** | Alert & Incident Lifecycle | Anomalies generate linked alerts and single-active-mission drone dispatches (`en_route` -> `arrived` -> `inspecting` -> `complete`). | `MUST_HAVE` | Concurrent anomalies do not double-dispatch an active drone; inspection evidence links via FK. |
| **FR-18** | Incident Report Generation | Generate idempotent JSON snapshots and downloadable PDF reports per completed inspection. | `MUST_HAVE` | Repeated report generation returns the single snapshot (`UNIQUE inspection_id`) and valid PDF bytes. |
| **FR-19** | Real-Time Notifications (SSE) | Stream sensor updates, anomaly alerts, and drone phases via SSE with bounded client capacity and heartbeats. | `MUST_HAVE` | Clients > `MAX_SSE_CLIENTS` receive `503 SSE_CAPACITY`; 15s heartbeats keep proxies alive. |
| **FR-20** | Operational Monitoring & Health | `/api/health` (liveness) and `/api/ready` (readiness: DB + ML + storage) accurately reflect degraded dependencies. | `MUST_HAVE` | `/api/ready` returns `503` when DB, ML worker, or critical disk threshold fails. |
| **FR-21** | Audit Logging | Record security-sensitive actions (login failures, credential rejections, role changes, backup/restore, retention prunes) in durable audit logs. | `SHOULD_HAVE` | Audit entries include timestamp, actor, action, outcome, and zero plaintext secrets. |
| **FR-22** | Backup & Isolated Restore | Support WAL-consistent online backups with SHA-256 manifests and checksum-verified isolated restore drills. | `MUST_HAVE` | `db-maintenance.js` produces verified `.db` + `.manifest.json` and rejects `.data` restore targets without `--overwrite`. |
| **FR-23** | Physical ESP32 Firmware v2 | Upgrade `hardware/esp32` C++ firmware to SNTP sync + mbedTLS HMAC-SHA256 signing + persistent `readingId`. | `DEFERRED_TO_HARDWARE_STAGE` | Deferred to Stage II physical hardware integration. |
| **FR-24** | Sensor Calibration & Sea Trials | Physical probe calibration curves, bench verification, and open-water validation against reference instruments. | `DEFERRED_TO_FIELD_VALIDATION` | Deferred to Stage III field validation. |
