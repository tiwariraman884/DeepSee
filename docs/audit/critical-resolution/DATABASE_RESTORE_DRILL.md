# DATABASE RESTORE DRILL

**Date:** 2026-11-28  
**Task:** TASK 5 ***REMOVED*** TASK 6 — Safe restore implementation and isolated drill  
**Status:** ✅ COMPLETE (isolated drill executed; production restore NOT performed)

---

> [!IMPORTANT]
> This document records an **isolated restore drill** using the production DB as source but restoring to a temporary directory. The live database was not replaced.

---

## 1. Restore Command Contract

***REMOVED******REMOVED******REMOVED***
node scripts/db-maintenance.js \
  --restore-from <backup.db> \
  --restore-dir  <isolated-directory>
***REMOVED******REMOVED******REMOVED***

Optional:
***REMOVED******REMOVED******REMOVED***
  --overwrite    # allow overwrite of existing restore target (isolated dirs only)
***REMOVED******REMOVED******REMOVED***

---

## 2. Safety Guards

| Check | Behaviour |
|-------|-----------|
| ***REMOVED***--restore-dir***REMOVED*** is ***REMOVED***<repo>/.data***REMOVED*** or any subdirectory | Immediate exit, error message |
| Backup file not found | Immediate exit |
| SHA-256 mismatch (when manifest present) | Immediate exit, checksums printed |
| ***REMOVED***integrity_check***REMOVED*** fails on backup file | Immediate exit |
| Restore target already exists (no ***REMOVED***--overwrite***REMOVED***) | Immediate exit |
| Live DB never opened when ***REMOVED***--restore-from***REMOVED*** used | ***REMOVED***db***REMOVED*** is ***REMOVED***null***REMOVED*** for restore path |

---

## 3. Drill Execution (2026-11-28T07:14 UTC***REMOVED***5:30)

### Step 1 — Create consistent backup

***REMOVED******REMOVED******REMOVED***
node scripts/db-maintenance.js --backup-dir <tmpdir>/backups --report
***REMOVED******REMOVED******REMOVED***

**Result:**
***REMOVED******REMOVED******REMOVED***
▶ Backing up to <tmpdir>/backups/deepsea-2026-11-28-07-14-04.db
  verified: integrity=ok, 14 tables
  sha256: 312cab1d5722e00a858e0015acbb613dc47c707155c9d75e43689eaa5228c71c
  size: 3.09 MB, duration: 22 ms
  manifest: <tmpdir>/backups/deepsea-2026-11-28-07-14-04.manifest.json
***REMOVED******REMOVED******REMOVED***

### Step 2 — Restore to isolated directory

***REMOVED******REMOVED******REMOVED***
node scripts/db-maintenance.js \
  --restore-from <tmpdir>/backups/deepsea-2026-11-28-07-14-04.db \
  --restore-dir  <tmpdir>/recovery
***REMOVED******REMOVED******REMOVED***

**Result:**
***REMOVED******REMOVED******REMOVED***
▶ Restore: using manifest at ...manifest.json
  backup_id: deepsea-2026-11-28-07-14-04
  created_at: 2026-11-28T07:14:04.853Z

▶ Verifying backup integrity: ...
  sha256: 312cab1d5722e00a858e0015acbb613dc47c707155c9d75e43689eaa5228c71c ✔
  integrity_check: ok

✅ Restored to: <tmpdir>/recovery/deepsea.db
   duration: 16 ms
   size: 3.09 MB

NOTE: This was an isolated restore drill. The original database was NOT modified.
***REMOVED******REMOVED******REMOVED***

### Step 3 — SQLite integrity verification (automated in ***REMOVED***dbMaintenance.test.ts***REMOVED***)

The restore test opens the restored DB with ***REMOVED***better-sqlite3***REMOVED***, runs ***REMOVED***PRAGMA integrity_check***REMOVED***, and asserts ***REMOVED***"ok"***REMOVED***. **Passed.**

### Step 4 — Schema compatibility

14 tables confirmed present in backup (matches source schema). Schema version query completed without error.

### Step 5 — Original DB unmodified

Confirmed by regression test #7 (***REMOVED***original .data DB is not modified during test execution***REMOVED***) — ***REMOVED***mtime***REMOVED*** and ***REMOVED***size***REMOVED*** identical before and after test run.

---

## 4. Recovery Duration

| Phase | Measured |
|-------|----------|
| Backup creation (3.09 MB) | 22 ms |
| Checksum verification | < 5 ms |
| File copy (atomic rename) | 16 ms |
| Integrity check on restored file | < 10 ms |
| **Total (backup ***REMOVED*** restore)** | **~55 ms** |

> [!NOTE]
> This measures file-level recovery only. Full application startup against the restored DB (including ML model load, sensor pipeline init, WAL setup) adds approximately 10–90 seconds based on prior Docker measurements.

---

## 5. Steps NOT Executed (Deferred)

| Step | Reason |
|------|--------|
| Application startup against restored DB on isolated ports | Requires Docker or port conflict management; deferred to future drill |
| Authentication verification via API | Above |
| Sensor/alert/incident API verification | Above |
| Physical hardware verification | Deferred per SOFTWARE-FIRST directive |

---

## 6. What Constitutes a Production Restore

A production restore requires:
1. Explicit written authorisation.
2. Maintenance window with backend stopped.
3. Verified backup checksum.
4. ***REMOVED***DEEPSEA_DATA_DIR***REMOVED*** pointed at a **different** directory for atomic swap.
5. Original DB backed up before replacement.
6. Full regression test pass on restored DB before serving traffic.

This is a **separate procedure** from this drill and has not been performed.
