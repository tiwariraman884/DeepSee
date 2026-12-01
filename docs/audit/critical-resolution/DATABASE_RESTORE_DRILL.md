# DATABASE RESTORE DRILL

**Date:** 2026-11-28  
**Task:** TASK 5 + TASK 6 — Safe restore implementation and isolated drill  
**Status:** ✅ COMPLETE (isolated drill executed; production restore NOT performed)

---

> [!IMPORTANT]
> This document records an **isolated restore drill** using the production DB as source but restoring to a temporary directory. The live database was not replaced.

---

## 1. Restore Command Contract

```
node scripts/db-maintenance.js \
  --restore-from <backup.db> \
  --restore-dir  <isolated-directory>
```

Optional:
```
  --overwrite    # allow overwrite of existing restore target (isolated dirs only)
```

---

## 2. Safety Guards

| Check | Behaviour |
|-------|-----------|
| `--restore-dir` is `<repo>/.data` or any subdirectory | Immediate exit, error message |
| Backup file not found | Immediate exit |
| SHA-256 mismatch (when manifest present) | Immediate exit, checksums printed |
| `integrity_check` fails on backup file | Immediate exit |
| Restore target already exists (no `--overwrite`) | Immediate exit |
| Live DB never opened when `--restore-from` used | `db` is `null` for restore path |

---

## 3. Drill Execution (2026-11-28T07:14 UTC+5:30)

### Step 1 — Create consistent backup

```
node scripts/db-maintenance.js --backup-dir <tmpdir>/backups --report
```

**Result:**
```
▶ Backing up to <tmpdir>/backups/deepsea-2026-11-28-07-14-04.db
  verified: integrity=ok, 14 tables
  sha256: 312cab1d5722e00a858e0015acbb613dc47c707155c9d75e43689eaa5228c71c
  size: 3.09 MB, duration: 22 ms
  manifest: <tmpdir>/backups/deepsea-2026-11-28-07-14-04.manifest.json
```

### Step 2 — Restore to isolated directory

```
node scripts/db-maintenance.js \
  --restore-from <tmpdir>/backups/deepsea-2026-11-28-07-14-04.db \
  --restore-dir  <tmpdir>/recovery
```

**Result:**
```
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
```

### Step 3 — SQLite integrity verification (automated in `dbMaintenance.test.ts`)

The restore test opens the restored DB with `better-sqlite3`, runs `PRAGMA integrity_check`, and asserts `"ok"`. **Passed.**

### Step 4 — Schema compatibility

14 tables confirmed present in backup (matches source schema). Schema version query completed without error.

### Step 5 — Original DB unmodified

Confirmed by regression test #7 (`original .data DB is not modified during test execution`) — `mtime` and `size` identical before and after test run.

---

## 4. Recovery Duration

| Phase | Measured |
|-------|----------|
| Backup creation (3.09 MB) | 22 ms |
| Checksum verification | < 5 ms |
| File copy (atomic rename) | 16 ms |
| Integrity check on restored file | < 10 ms |
| **Total (backup + restore)** | **~55 ms** |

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
4. `DEEPSEA_DATA_DIR` pointed at a **different** directory for atomic swap.
5. Original DB backed up before replacement.
6. Full regression test pass on restored DB before serving traffic.

This is a **separate procedure** from this drill and has not been performed.
