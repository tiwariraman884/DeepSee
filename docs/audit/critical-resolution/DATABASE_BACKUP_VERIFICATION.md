# DATABASE BACKUP VERIFICATION

**Date:** 2026-11-28  
**Task:** TASK 3 ***REMOVED*** TASK 4 — WAL-consistent backup with manifest  
**Status:** ✅ COMPLETE

---

## 1. Mechanism

***REMOVED***scripts/db-maintenance.js --backup-dir <dir>***REMOVED*** uses SQLite's ***REMOVED***VACUUM INTO***REMOVED*** statement.

> [!NOTE]
> ***REMOVED***VACUUM INTO***REMOVED*** copies the database at a consistent page-snapshot boundary. Writers are not fully blocked for the entire duration, but each page is copied from a consistent snapshot. The result is a fully self-contained SQLite file without a WAL file. This is the recommended online backup approach for SQLite when the ***REMOVED***sqlite3_backup_****REMOVED*** C API is not directly accessible via the Node.js driver.

Atomic publish: backup is written to ***REMOVED***<dest>.tmp***REMOVED*** then ***REMOVED***fs.renameSync()***REMOVED***-ed to its final name. If the process dies during VACUUM INTO the ***REMOVED***.tmp***REMOVED*** file is left orphaned, not a corrupt ***REMOVED***.db***REMOVED*** file.

---

## 2. Backup Output

For each successful backup:

| File | Description |
|------|-------------|
| ***REMOVED***deepsea-YYYY-MM-DD-HH-MM-SS.db***REMOVED*** | Point-in-time SQLite snapshot |
| ***REMOVED***deepsea-YYYY-MM-DD-HH-MM-SS.manifest.json***REMOVED*** | Metadata (no credentials) |

### Manifest schema

***REMOVED******REMOVED******REMOVED***json
{
  "backup_id":          "deepsea-2026-11-28-07-14-04",
  "created_at":         "2026-11-28T07:14:04.853Z",
  "schema_version":     0,
  "filename":           "deepsea-2026-11-28-07-14-04.db",
  "file_size_bytes":    3239936,
  "sha256":             "312cab1d5722e00a858e0015acbb613dc47c707155c9d75e43689eaa5228c71c",
  "integrity_ok":       true,
  "backup_duration_ms": 22,
  "app_version":        "unknown",
  "retention_class":    "daily"
}
***REMOVED******REMOVED******REMOVED***

Credentials, password hashes, tokens, and raw user records are **never** written to manifests.

---

## 3. Measured Drill Results (2026-11-28)

| Metric | Value |
|--------|-------|
| Source DB size | 3.09 MB (3,239,936 B) |
| Backup duration | 22 ms |
| SHA-256 | ***REMOVED***312cab1d5722e00a858e0015acbb613dc47c707155c9d75e43689eaa5228c71c***REMOVED*** |
| ***REMOVED***integrity_check***REMOVED*** | ok |
| Tables in backup | 14 |
| Manifest written | ✅ |
| Off-host copy | ✅ (tested in regression suite) |

---

## 4. Retention Policy

7 most recent daily backups ***REMOVED*** 4 most recent weekly backups are kept. All others are pruned on ***REMOVED***--backup-retain***REMOVED***.

---

## 5. Git / Docker Safety

Both ***REMOVED***.gitignore***REMOVED*** and ***REMOVED***.dockerignore***REMOVED*** already contain patterns excluding ***REMOVED****.db***REMOVED***, ***REMOVED***backups/***REMOVED***, and ***REMOVED****.manifest.json***REMOVED*** from repository and image contexts. Verified with ***REMOVED***Select-String***REMOVED*** — entries present before this change.

---

## 6. Limitations

- ***REMOVED***auto_vacuum=0***REMOVED*** on the existing production DB (detected in drill: ***REMOVED***auto_vacuum=0***REMOVED***). The ***REMOVED***--enable-incremental***REMOVED*** flag must be run once on a quiesced DB to enable incremental vacuum. The backup mechanism is unaffected.
- Backup files are stored locally. Off-site encrypted backup requires a separate ***REMOVED***--offhost-cmd***REMOVED*** with an authorised remote transfer tool (e.g. rclone with server-side encryption). No paid remote storage was created.
- Recovery time objective (RTO) is not measured end-to-end (application startup against restored DB) — that is covered in the restore drill.
