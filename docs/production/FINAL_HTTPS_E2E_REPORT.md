# DeepSea Guardian — Final HTTPS End-to-End Verification Report (T08-E / T08-F / T08-G / T08-H)

**Target:** Isolated 6-service ***REMOVED***deepsea-t08***REMOVED*** stack behind Nginx TLS (***REMOVED***https://localhost:8443***REMOVED***, HTTP ***REMOVED***http://127.0.0.1:8080***REMOVED***)  
**Verifier Script:** ***REMOVED***scratch/t08-verify-stack.mjs***REMOVED*** (***REMOVED***VERIFY_STACK_EXIT=0***REMOVED***)

## 1. HTTPS Auth & Session Lifecycle (***REMOVED***T08-E***REMOVED***)

| Check | Endpoint | Observed Result |
|---|---|---|
| Anonymous protected route | ***REMOVED***GET https://localhost:8443/dashboard***REMOVED*** | ***REMOVED***307***REMOVED*** redirect to ***REMOVED***/login***REMOVED*** |
| Authenticated login | ***REMOVED***POST https://localhost:8443/api/auth/login***REMOVED*** | ***REMOVED***200***REMOVED***; ***REMOVED***Set-Cookie: auth-token=<redacted>; Max-Age=604800; Path=/; HttpOnly; Secure; SameSite=Lax***REMOVED*** |
| Logout & invalidation | ***REMOVED***POST https://localhost:8443/api/auth/logout***REMOVED*** | ***REMOVED***200***REMOVED***; ***REMOVED***auth-token***REMOVED*** & ***REMOVED***session_token***REMOVED*** expired (***REMOVED***Expires=Thu, 01 Jan 1970 00:00:00 GMT***REMOVED***); subsequent ***REMOVED***GET /api/auth/me***REMOVED*** without cookie -> ***REMOVED***401***REMOVED*** |

## 2. Signed Protocol v2 Telemetry, Outbox, Mission & PDF (***REMOVED***T08-E***REMOVED***)

| Check | Observed Result |
|---|---|
| Coastal applicable anomaly (***REMOVED***esp32_001***REMOVED***) | ***REMOVED***202***REMOVED*** (***REMOVED***status: "queued"***REMOVED***, ***REMOVED***mlReady: true***REMOVED***), anomaly ***REMOVED***score=-0.751***REMOVED***, drone ***REMOVED***Sentinel-01***REMOVED*** dispatched -> inspection ***REMOVED***insp-1796053347849-ctl9t***REMOVED*** completed |
| Duplicate ***REMOVED***readingId***REMOVED*** (fresh nonce) | ***REMOVED***200***REMOVED*** (***REMOVED***status: "duplicate"***REMOVED***, ***REMOVED***idempotent: true***REMOVED***) |
| Replay attack (reused nonce) | ***REMOVED***403***REMOVED*** (***REMOVED***code: "REPLAY_DETECTED"***REMOVED***) |
| Out-of-domain (***REMOVED***MODEL_NOT_APPLICABLE***REMOVED***, ***REMOVED***salinity=42.5***REMOVED***) | ***REMOVED***202***REMOVED***, stored cleanly without outbox retry, ***REMOVED***deepsea_ml_inferences_total{outcome="not_applicable"}***REMOVED*** incremented to ***REMOVED***1***REMOVED***, ***REMOVED***failure***REMOVED*** remained ***REMOVED***0***REMOVED***, zero drone dispatch |
| Live SSE stream (***REMOVED***GET /api/sensors/stream***REMOVED***) | ***REMOVED***200***REMOVED*** (***REMOVED***text/event-stream***REMOVED***), ***REMOVED***46***REMOVED*** events observed (***REMOVED***connected***REMOVED***, ***REMOVED***drone_update***REMOVED***, ***REMOVED***sensor_update***REMOVED***) |
| Incident PDF (***REMOVED***GET /api/reports/incidents/insp-1796053347849-ctl9t/pdf***REMOVED***) | ***REMOVED***200***REMOVED***, ***REMOVED***Content-Type: application/pdf***REMOVED***, ***REMOVED***6,240***REMOVED*** bytes, ***REMOVED***%PDF-1.3***REMOVED*** header |

## 3. Scientific Data & GIS (***REMOVED***T08-F***REMOVED***)

- ***REMOVED***POST /api/datasets/import/noaa***REMOVED*** (2-row CSV ***REMOVED***t08-noaa-sample.csv***REMOVED***): ***REMOVED***201***REMOVED*** (***REMOVED***NERRS-SWMP-2025-10***REMOVED***, SHA-256 ***REMOVED***4b343f5c...***REMOVED***).
- ***REMOVED***GET /api/datasets/stations/geo***REMOVED***: ***REMOVED***200***REMOVED*** (***REMOVED***4***REMOVED*** stations returned).
- ***REMOVED***POST /api/datasets/replay***REMOVED*** ***REMOVED*** ***REMOVED***/pause***REMOVED*** ***REMOVED*** ***REMOVED***/resume***REMOVED*** ***REMOVED*** ***REMOVED***/step***REMOVED*** ***REMOVED*** ***REMOVED***/stop***REMOVED***: ***REMOVED***201***REMOVED***, ***REMOVED***200***REMOVED***, ***REMOVED***200***REMOVED***, ***REMOVED***200***REMOVED***, ***REMOVED***200***REMOVED***.
- Authenticated ***REMOVED***axe-core***REMOVED*** audit (***REMOVED***frontend/scripts/a11y-audit.mjs***REMOVED*** against ***REMOVED***http://127.0.0.1:8080***REMOVED***): ***REMOVED***17/17***REMOVED*** routes audited, ***REMOVED***0***REMOVED*** violation groups (***REMOVED***A11Y_EXIT=0***REMOVED***).
- **Limitation:** Live Chrome DevTools UI screenshots could not be captured because host Chrome remote debugging (***REMOVED***DevToolsActivePort***REMOVED***) was not active during the session.

## 4. Observability, Backup/Restore & Alerting (***REMOVED***T08-G***REMOVED*** / ***REMOVED***T08-H***REMOVED***)

- **Prometheus (***REMOVED***http://127.0.0.1:9090***REMOVED***):** ***REMOVED***deepsea-backend***REMOVED*** target ***REMOVED***up***REMOVED***; ***REMOVED***deepsea_ml_inferences_total***REMOVED*** (***REMOVED***success=6***REMOVED***, ***REMOVED***not_applicable=1***REMOVED***, ***REMOVED***failure=0***REMOVED***, ***REMOVED***missing_features=0***REMOVED***) and ***REMOVED***deepsea_outbox_events***REMOVED*** (***REMOVED***4***REMOVED*** series) live.
- **Grafana (***REMOVED***http://127.0.0.1:3001***REMOVED***):** ***REMOVED***v13.3.2***REMOVED***, ***REMOVED***database: "ok"***REMOVED***, provisioned dashboards ***REMOVED***DeepSea***REMOVED*** (***REMOVED***bg5vgsqupfmdcd***REMOVED***) and ***REMOVED***DeepSea Guardian — Operational Overview***REMOVED*** (***REMOVED***deepsea-overview***REMOVED***).
- **Encrypted Backup/Restore (***REMOVED***scripts/pg-backup-restore.js***REMOVED***):**
  - Encrypted dump created (***REMOVED***BACKUP_EXIT=0***REMOVED***, ***REMOVED***sha256: 28d872f2...***REMOVED***).
  - Wrong-key restore rejected (***REMOVED***WRONG_KEY_EXIT=1***REMOVED***, ***REMOVED***Unsupported state or unable to authenticate data***REMOVED***).
  - Bit-flipped corrupt dump rejected (***REMOVED***CORRUPT_EXIT=1***REMOVED***).
  - Valid restore into ***REMOVED***deepsea_restore_t08***REMOVED*** completed in ***REMOVED***669 ms***REMOVED*** (***REMOVED***RESTORE_EXIT=0***REMOVED***, ***REMOVED***schema_migration=005***REMOVED***, ***REMOVED***readings=6, outbox=9, users=1***REMOVED***).
- **PostgreSQL Outage Drill:** Stopping ***REMOVED***postgres***REMOVED*** triggered ***REMOVED***DeepSeaPostgresDown***REMOVED*** (***REMOVED***ALERT_STATE=pending***REMOVED*** during 60s outage window); restarting ***REMOVED***postgres***REMOVED*** restored ***REMOVED***/api/ready***REMOVED*** to ***REMOVED***200***REMOVED*** (***REMOVED***READY_RECOVERED=200***REMOVED***) and cleared ***REMOVED***DeepSeaPostgresDown***REMOVED***.
