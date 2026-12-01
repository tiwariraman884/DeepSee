# DeepSea Guardian — Production Backlog (Non-Blocking Items)

**Date:** 2026-11-28  
**Scope:** Non-blocking items deferred from Gate C closure

---

1. **Physical ESP32 Firmware Protocol v2 Upgrade** (`hardware/esp32/src/transport/ApiClient.h`):
   - Current C++ firmware sends v1 `X-Device-Key` headers; requires SNTP time sync + mbedTLS HMAC-SHA256 signing + `readingId` UUID/counter generation in Stage II (Physical Hardware Integration).
2. **Encrypted Off-Site Backup Automation**:
   - Configure scheduled `db-maintenance.js --backup-dir ... --offhost-cmd "rclone copy {file} ..."` with KMS/client-side encryption in production deployment (Gate D).
3. **Production DB `auto_vacuum=INCREMENTAL` Conversion**:
   - Existing `.data/deepsea.db` has `auto_vacuum=0`; run `node scripts/db-maintenance.js --enable-incremental` during a planned maintenance window.
4. **PostgreSQL / Redis Migration**:
   - Replace SQLite `ingestion_records` / `device_nonces` and in-memory `EventBus` with PostgreSQL + Redis/Kafka when scaling beyond single-node deployment.
5. **PostGIS Spatial Queries & MPA Geofencing** (ADR-008):
   - Add PostGIS `GEOGRAPHY(Point, 4326)` + `GiST` index when polygon geofencing or >50k spatial entities are introduced.
6. **Horizontal SSE Fan-Out via Redis Pub/Sub** (ADR-007):
   - Introduce Redis Pub/Sub only if scaling `> 1` backend API replica or `> 200` concurrent SSE clients.
7. **Structured JSON Logging, Prometheus `/metrics` & OpenTelemetry** (ADR-012):
   - Add header-redacting JSON logs, `/metrics` endpoint, and 72-hour soak monitoring post-S02.
8. **WCAG 2.2 AA Full Audit Closure** (`NFR-11`):
   - Complete manual + `axe-core` AA verification across all dashboard routes before Gate D public release.
9. **Jest `--forceExit` Resource Lifecycle** (`backend/jest.globalTeardown.js`):
   - `npx jest` still uses `--forceExit` due to resident worker/timer handles; clean per-suite async teardown remains a non-blocking hygiene item.
10. **Host Windows Application Control on `sklearn` `.pyd` (`_datasets_pair`)**:
   - Local Windows host Python 3.14 had a Windows App Control DLL block on `_datasets_pair`; Linux Docker (`node:22-bookworm` / Python 3.11) and `ML_SERVICE_URL` are unaffected.
