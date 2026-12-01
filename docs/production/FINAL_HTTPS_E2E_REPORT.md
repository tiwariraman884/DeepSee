# DeepSea Guardian — Final HTTPS End-to-End Verification Report (T08-E / T08-F / T08-G / T08-H)

**Target:** Isolated 6-service `deepsea-t08` stack behind Nginx TLS (`https://localhost:8443`, HTTP `http://127.0.0.1:8080`)  
**Verifier Script:** `scratch/t08-verify-stack.mjs` (`VERIFY_STACK_EXIT=0`)

## 1. HTTPS Auth & Session Lifecycle (`T08-E`)

| Check | Endpoint | Observed Result |
|---|---|---|
| Anonymous protected route | `GET https://localhost:8443/dashboard` | `307` redirect to `/login` |
| Authenticated login | `POST https://localhost:8443/api/auth/login` | `200`; `Set-Cookie: auth-token=<redacted>; Max-Age=604800; Path=/; HttpOnly; Secure; SameSite=Lax` |
| Logout & invalidation | `POST https://localhost:8443/api/auth/logout` | `200`; `auth-token` & `session_token` expired (`Expires=Thu, 01 Jan 1970 00:00:00 GMT`); subsequent `GET /api/auth/me` without cookie -> `401` |

## 2. Signed Protocol v2 Telemetry, Outbox, Mission & PDF (`T08-E`)

| Check | Observed Result |
|---|---|
| Coastal applicable anomaly (`esp32_001`) | `202` (`status: "queued"`, `mlReady: true`), anomaly `score=-0.751`, drone `Sentinel-01` dispatched -> inspection `insp-1796053347849-ctl9t` completed |
| Duplicate `readingId` (fresh nonce) | `200` (`status: "duplicate"`, `idempotent: true`) |
| Replay attack (reused nonce) | `403` (`code: "REPLAY_DETECTED"`) |
| Out-of-domain (`MODEL_NOT_APPLICABLE`, `salinity=42.5`) | `202`, stored cleanly without outbox retry, `deepsea_ml_inferences_total{outcome="not_applicable"}` incremented to `1`, `failure` remained `0`, zero drone dispatch |
| Live SSE stream (`GET /api/sensors/stream`) | `200` (`text/event-stream`), `46` events observed (`connected`, `drone_update`, `sensor_update`) |
| Incident PDF (`GET /api/reports/incidents/insp-1796053347849-ctl9t/pdf`) | `200`, `Content-Type: application/pdf`, `6,240` bytes, `%PDF-1.3` header |

## 3. Scientific Data & GIS (`T08-F`)

- `POST /api/datasets/import/noaa` (2-row CSV `t08-noaa-sample.csv`): `201` (`NERRS-SWMP-2025-10`, SHA-256 `4b343f5c...`).
- `GET /api/datasets/stations/geo`: `200` (`4` stations returned).
- `POST /api/datasets/replay` + `/pause` + `/resume` + `/step` + `/stop`: `201`, `200`, `200`, `200`, `200`.
- Authenticated `axe-core` audit (`frontend/scripts/a11y-audit.mjs` against `http://127.0.0.1:8080`): `17/17` routes audited, `0` violation groups (`A11Y_EXIT=0`).
- **Limitation:** Live Chrome DevTools UI screenshots could not be captured because host Chrome remote debugging (`DevToolsActivePort`) was not active during the session.

## 4. Observability, Backup/Restore & Alerting (`T08-G` / `T08-H`)

- **Prometheus (`http://127.0.0.1:9090`):** `deepsea-backend` target `up`; `deepsea_ml_inferences_total` (`success=6`, `not_applicable=1`, `failure=0`, `missing_features=0`) and `deepsea_outbox_events` (`4` series) live.
- **Grafana (`http://127.0.0.1:3001`):** `v13.3.2`, `database: "ok"`, provisioned dashboards `DeepSea` (`bg5vgsqupfmdcd`) and `DeepSea Guardian — Operational Overview` (`deepsea-overview`).
- **Encrypted Backup/Restore (`scripts/pg-backup-restore.js`):**
  - Encrypted dump created (`BACKUP_EXIT=0`, `sha256: 28d872f2...`).
  - Wrong-key restore rejected (`WRONG_KEY_EXIT=1`, `Unsupported state or unable to authenticate data`).
  - Bit-flipped corrupt dump rejected (`CORRUPT_EXIT=1`).
  - Valid restore into `deepsea_restore_t08` completed in `669 ms` (`RESTORE_EXIT=0`, `schema_migration=005`, `readings=6, outbox=9, users=1`).
- **PostgreSQL Outage Drill:** Stopping `postgres` triggered `DeepSeaPostgresDown` (`ALERT_STATE=pending` during 60s outage window); restarting `postgres` restored `/api/ready` to `200` (`READY_RECOVERED=200`) and cleared `DeepSeaPostgresDown`.
