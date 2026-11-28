# DeepSea Guardian — Disaster Recovery Strategy

**Date:** 2026-11-28  
**Current Verified Scope:** SQLite WAL backup (***REMOVED***VACUUM INTO***REMOVED*** ***REMOVED*** SHA-256 manifest) and isolated restore drill (***REMOVED***DATABASE_RESTORE_DRILL.md***REMOVED***).  
**Target Scope (S02/Gate D):** PostgreSQL PITR ***REMOVED*** encrypted off-site backups.

---

## 1. Recovery Objectives vs. Measured Results

| Objective | Proposed Target | Current Measured / Verified State |
|---|---|---|
| **RPO** | ***REMOVED***<= 15 minutes***REMOVED*** | Not yet met on SQLite (nightly/manual snapshot = up to 24h); requires S02 PostgreSQL WAL archiving / PITR. |
| **RTO** | ***REMOVED***<= 60 minutes***REMOVED*** | Isolated SQLite restore measured at ***REMOVED***16 ms***REMOVED*** copy (***REMOVED***3.09 MB***REMOVED***) ***REMOVED*** ***REMOVED***~90 s***REMOVED*** Docker cold start. Full empty-host DR drill not yet timed. |
| **Backup Integrity** | 100% checksum ***REMOVED*** integrity verified | Verified (***REMOVED***db-maintenance.js --backup-dir***REMOVED*** runs ***REMOVED***PRAGMA integrity_check***REMOVED*** ***REMOVED*** SHA-256 manifest). |

---

## 2. Backup Schedule & Off-Site Encryption Requirements
- **SQLite (Current):** ***REMOVED***node scripts/db-maintenance.js --backup-dir <dir> --backup-retain --offhost <dir>***REMOVED*** (7 daily ***REMOVED*** 4 weekly retention).
- **PostgreSQL (S02***REMOVED***):** Continuous WAL archiving to encrypted object storage ***REMOVED*** daily ***REMOVED***pg_dump --format=custom***REMOVED*** ***REMOVED*** SHA-256 manifest.
- **Off-Site Security:** Backups leaving the primary host MUST use server-side or client-side encryption (e.g. KMS / age / rclone crypt) with decryption keys stored separately from the backup bucket.

---

## 3. Recovery Verification Rules
1. Never restore directly over a live database without stopping writers, backing up the current state, and explicit operator authorization.
2. Always run an isolated restore verification first (***REMOVED***--restore-from ... --restore-dir <isolated>***REMOVED*** or ***REMOVED***pg_restore***REMOVED*** into staging) and check ***REMOVED***integrity_check***REMOVED*** / row counts ***REMOVED*** ***REMOVED***/api/ready == 200***REMOVED***.
3. Detailed operator steps remain in [DATABASE_RECOVERY_RUNBOOK.md](file:///C:/Users/Lenovo/Desktop/DeepSea/docs/audit/critical-resolution/DATABASE_RECOVERY_RUNBOOK.md).
