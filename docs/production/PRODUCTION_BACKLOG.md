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
