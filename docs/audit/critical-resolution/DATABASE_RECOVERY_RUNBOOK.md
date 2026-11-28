# DATABASE RECOVERY RUNBOOK

**Version:** 1.0 — 2026-11-28  
**Scope:** Local development ***REMOVED*** Docker Compose deployment  
**Status:** Documented; NOT yet tested end-to-end with running application

---

> [!CAUTION]
> This runbook describes a **production database restoration**. It must only be executed with explicit authorisation. Run the isolated restore drill first (see DATABASE_RESTORE_DRILL.md).

---

## 1. Prerequisites

- Node.js 22***REMOVED*** on the maintenance host.
- ***REMOVED***better-sqlite3***REMOVED*** installed in ***REMOVED***backend/node_modules/***REMOVED*** (run ***REMOVED***cd backend && npm ci***REMOVED*** if not).
- Verified backup file and its ***REMOVED***.manifest.json***REMOVED*** in the same directory.
- Application (backend container or native process) **stopped** before restoration.

---

## 2. Backup Schedule (Recommended)

| Schedule | Retention | Command |
|----------|-----------|---------|
| Nightly (cron/Task Scheduler) | 7 daily ***REMOVED*** 4 weekly | ***REMOVED***node scripts/db-maintenance.js --backup-dir D:\deepsea-backups --backup-retain***REMOVED*** |
| Pre-migration | Permanent | ***REMOVED***node scripts/db-maintenance.js --backup-dir D:\deepsea-migrations***REMOVED*** |
| Pre-deployment | Permanent | Same as above |

Configure with environment variables:
***REMOVED******REMOVED******REMOVED***
DEEPSEA_DB=         # path to deepsea.db (default: .data/deepsea.db)
DEEPSEA_BACKUP_OFFHOST= # secondary copy destination
DEEPSEA_BACKUP_CMD=     # e.g. rclone copy {file} remote:deepsea-backups/
***REMOVED******REMOVED******REMOVED***

---

## 3. Recovery Procedure

### 3.1 Choose the backup

***REMOVED******REMOVED******REMOVED***
dir D:\deepsea-backups\*.manifest.json
***REMOVED******REMOVED******REMOVED***

Pick the most recent with ***REMOVED***"integrity_ok": true***REMOVED***.

### 3.2 Isolated restore drill (always run first)

***REMOVED******REMOVED******REMOVED***
node scripts/db-maintenance.js \
  --restore-from D:\deepsea-backups\deepsea-YYYY-MM-DD-HH-MM-SS.db \
  --restore-dir  C:\Temp\deepsea-recovery-drill
***REMOVED******REMOVED******REMOVED***

Verify output shows:
- ***REMOVED***sha256: ... ✔***REMOVED***
- ***REMOVED***integrity_check: ok***REMOVED***
- ***REMOVED***✅ Restored to: ...***REMOVED***

### 3.3 Stop the application

**Docker Compose:**
***REMOVED******REMOVED******REMOVED***
docker compose down
***REMOVED******REMOVED******REMOVED***
**Native:**
***REMOVED******REMOVED******REMOVED***
# Kill the backend process
***REMOVED******REMOVED******REMOVED***

### 3.4 Back up the current DB before replacement

***REMOVED******REMOVED******REMOVED***
node scripts/db-maintenance.js --backup-dir D:\deepsea-backups-pre-restore
***REMOVED******REMOVED******REMOVED***

### 3.5 Restore to production path

> [!CAUTION]
> This replaces the live database. Ensure step 3.3 (stop) is complete.

***REMOVED******REMOVED******REMOVED***
node scripts/db-maintenance.js \
  --restore-from D:\deepsea-backups\deepsea-YYYY-MM-DD-HH-MM-SS.db \
  --restore-dir  C:\Users\Lenovo\Desktop\DeepSea\.data \
  --overwrite
***REMOVED******REMOVED******REMOVED***

> [!WARNING]
> ***REMOVED***--overwrite***REMOVED*** with ***REMOVED***--restore-dir .data***REMOVED*** is the ONLY way to restore to production. The script blocks this path without ***REMOVED***--overwrite***REMOVED***.

### 3.6 Restart and verify

***REMOVED******REMOVED******REMOVED***
docker compose up -d
# Wait for health check
curl http://localhost:5000/api/ready
***REMOVED******REMOVED******REMOVED***

Expected: ***REMOVED***{"status":"ready"}***REMOVED***

---

## 4. Recovery Time Objectives (Measured vs. Projected)

| Phase | Measured | Notes |
|-------|----------|-------|
| Backup creation (3.09 MB) | 22 ms | ***REMOVED***VACUUM INTO***REMOVED*** |
| Restore (file copy) | 16 ms | Atomic rename |
| Application startup | ~90 s | ML model load (Docker cold start) |
| **Total RTO estimate** | **~2 min** | Excludes monitoring notification time |

> [!NOTE]
> RPO (Recovery Point Objective): depends on backup frequency. With nightly backups: up to 24 hours of data loss possible. With hourly backups: up to 1 hour.

---

## 5. Off-Site Backup (Future Work)

Encrypted off-site backup requires:
1. A remote storage destination (e.g. rclone with S3-compatible storage).
2. Server-side encryption or client-side encryption with a key stored separately from backups.
3. Access credentials stored in environment variables, **never** in the repository.

Configure via ***REMOVED***DEEPSEA_BACKUP_CMD="rclone copy {file} remote:deepsea-backups/ --s3-sse aws:kms"***REMOVED***.

---

## 6. PostgreSQL Adaptation Notes

This runbook targets SQLite. For future PostgreSQL migration:
- Replace ***REMOVED***VACUUM INTO***REMOVED*** with ***REMOVED***pg_dump --format=custom***REMOVED*** for point-in-time dumps.
- Use ***REMOVED***pg_restore***REMOVED*** for restoration.
- WAL archiving ***REMOVED*** PITR available via pgBackRest or Barman.
- The same isolation principles apply: never restore to a live production database without stopping connections first.
