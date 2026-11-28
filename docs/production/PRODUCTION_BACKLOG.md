# DeepSea Guardian — Production Backlog (Non-Blocking Items)

**Date:** 2026-11-28  
**Scope:** Non-blocking items deferred from Gate C closure

---

1. **Physical ESP32 Firmware Protocol v2 Upgrade** (***REMOVED***hardware/esp32/src/transport/ApiClient.h***REMOVED***):
   - Current C***REMOVED******REMOVED*** firmware sends v1 ***REMOVED***X-Device-Key***REMOVED*** headers; requires SNTP time sync ***REMOVED*** mbedTLS HMAC-SHA256 signing ***REMOVED*** ***REMOVED***readingId***REMOVED*** UUID/counter generation in Stage II (Physical Hardware Integration).
2. **Encrypted Off-Site Backup Automation**:
   - Configure scheduled ***REMOVED***db-maintenance.js --backup-dir ... --offhost-cmd "rclone copy {file} ..."***REMOVED*** with KMS/client-side encryption in production deployment (Gate D).
3. **Production DB ***REMOVED***auto_vacuum=INCREMENTAL***REMOVED*** Conversion**:
   - Existing ***REMOVED***.data/deepsea.db***REMOVED*** has ***REMOVED***auto_vacuum=0***REMOVED***; run ***REMOVED***node scripts/db-maintenance.js --enable-incremental***REMOVED*** during a planned maintenance window.
4. **PostgreSQL / Redis Migration**:
   - Replace SQLite ***REMOVED***ingestion_records***REMOVED*** / ***REMOVED***device_nonces***REMOVED*** and in-memory ***REMOVED***EventBus***REMOVED*** with PostgreSQL ***REMOVED*** Redis/Kafka when scaling beyond single-node deployment.
5. **PostGIS Spatial Queries & MPA Geofencing** (ADR-008):
   - Add PostGIS ***REMOVED***GEOGRAPHY(Point, 4326)***REMOVED*** ***REMOVED*** ***REMOVED***GiST***REMOVED*** index when polygon geofencing or >50k spatial entities are introduced.
6. **Horizontal SSE Fan-Out via Redis Pub/Sub** (ADR-007):
   - Introduce Redis Pub/Sub only if scaling ***REMOVED***> 1***REMOVED*** backend API replica or ***REMOVED***> 200***REMOVED*** concurrent SSE clients.
7. **Structured JSON Logging, Prometheus ***REMOVED***/metrics***REMOVED*** & OpenTelemetry** (ADR-012):
   - Add header-redacting JSON logs, ***REMOVED***/metrics***REMOVED*** endpoint, and 72-hour soak monitoring post-S02.
8. **WCAG 2.2 AA Full Audit Closure** (***REMOVED***NFR-11***REMOVED***):
   - Complete manual ***REMOVED*** ***REMOVED***axe-core***REMOVED*** AA verification across all dashboard routes before Gate D public release.
9. **Jest ***REMOVED***--forceExit***REMOVED*** Resource Lifecycle** (***REMOVED***backend/jest.globalTeardown.js***REMOVED***):
   - ***REMOVED***npx jest***REMOVED*** still uses ***REMOVED***--forceExit***REMOVED*** due to resident worker/timer handles; clean per-suite async teardown remains a non-blocking hygiene item.
10. **Host Windows Application Control on ***REMOVED***sklearn***REMOVED*** ***REMOVED***.pyd***REMOVED*** (***REMOVED***_datasets_pair***REMOVED***)**:
   - Local Windows host Python 3.14 had a Windows App Control DLL block on ***REMOVED***_datasets_pair***REMOVED***; Linux Docker (***REMOVED***node:22-bookworm***REMOVED*** / Python 3.11) and ***REMOVED***ML_SERVICE_URL***REMOVED*** are unaffected.
