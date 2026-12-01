# DATABASE BACKUP VERIFICATION

**Date:** 2026-11-28  
**Task:** TASK 3 + TASK 4 — WAL-consistent backup with manifest  
**Status:** ✅ COMPLETE

---

## 1. Mechanism

`scripts/db-maintenance.js --backup-dir <dir>` uses SQLite's `VACUUM INTO` statement.

> [!NOTE]
> `VACUUM INTO` copies the database at a consistent page-snapshot boundary. Writers are not fully blocked for the entire duration, but each page is copied from a consistent snapshot. The result is a fully self-contained SQLite file without a WAL file. This is the recommended online backup approach for SQLite when the `sqlite3_backup_*` C API is not directly accessible via the Node.js driver.

Atomic publish: backup is written to `<dest>.tmp` then `fs.renameSync()`-ed to its final name. If the process dies during VACUUM INTO the `.tmp` file is left orphaned, not a corrupt `.db` file.

---

## 2. Backup Output

For each successful backup:

| File | Description |
|------|-------------|
| `deepsea-YYYY-MM-DD-HH-MM-SS.db` | Point-in-time SQLite snapshot |
| `deepsea-YYYY-MM-DD-HH-MM-SS.manifest.json` | Metadata (no credentials) |

### Manifest schema

```json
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
```

Credentials, password hashes, tokens, and raw user records are **never** written to manifests.

---

## 3. Measured Drill Results (2026-11-28)

| Metric | Value |
|--------|-------|
| Source DB size | 3.09 MB (3,239,936 B) |
| Backup duration | 22 ms |
| SHA-256 | `312cab1d5722e00a858e0015acbb613dc47c707155c9d75e43689eaa5228c71c` |
| `integrity_check` | ok |
| Tables in backup | 14 |
| Manifest written | ✅ |
| Off-host copy | ✅ (tested in regression suite) |

---

## 4. Retention Policy

7 most recent daily backups + 4 most recent weekly backups are kept. All others are pruned on `--backup-retain`.

---

## 5. Git / Docker Safety

Both `.gitignore` and `.dockerignore` already contain patterns excluding `*.db`, `backups/`, and `*.manifest.json` from repository and image contexts. Verified with `Select-String` — entries present before this change.

---

## 6. Limitations

- `auto_vacuum=0` on the existing production DB (detected in drill: `auto_vacuum=0`). The `--enable-incremental` flag must be run once on a quiesced DB to enable incremental vacuum. The backup mechanism is unaffected.
- Backup files are stored locally. Off-site encrypted backup requires a separate `--offhost-cmd` with an authorised remote transfer tool (e.g. rclone with server-side encryption). No paid remote storage was created.
- Recovery time objective (RTO) is not measured end-to-end (application startup against restored DB) — that is covered in the restore drill.
