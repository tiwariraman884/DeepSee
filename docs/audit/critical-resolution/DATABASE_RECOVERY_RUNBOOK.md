# DATABASE RECOVERY RUNBOOK

**Version:** 1.0 — 2026-11-28  
**Scope:** Local development + Docker Compose deployment  
**Status:** Documented; NOT yet tested end-to-end with running application

---

> [!CAUTION]
> This runbook describes a **production database restoration**. It must only be executed with explicit authorisation. Run the isolated restore drill first (see DATABASE_RESTORE_DRILL.md).

---

## 1. Prerequisites

- Node.js 22+ on the maintenance host.
- `better-sqlite3` installed in `backend/node_modules/` (run `cd backend && npm ci` if not).
- Verified backup file and its `.manifest.json` in the same directory.
- Application (backend container or native process) **stopped** before restoration.

---

## 2. Backup Schedule (Recommended)

| Schedule | Retention | Command |
|----------|-----------|---------|
| Nightly (cron/Task Scheduler) | 7 daily + 4 weekly | `node scripts/db-maintenance.js --backup-dir D:\deepsea-backups --backup-retain` |
| Pre-migration | Permanent | `node scripts/db-maintenance.js --backup-dir D:\deepsea-migrations` |
| Pre-deployment | Permanent | Same as above |

Configure with environment variables:
```
DEEPSEA_DB=         # path to deepsea.db (default: .data/deepsea.db)
DEEPSEA_BACKUP_OFFHOST= # secondary copy destination
DEEPSEA_BACKUP_CMD=     # e.g. rclone copy {file} remote:deepsea-backups/
```

---

## 3. Recovery Procedure

### 3.1 Choose the backup

```
dir D:\deepsea-backups\*.manifest.json
```

Pick the most recent with `"integrity_ok": true`.

### 3.2 Isolated restore drill (always run first)

```
node scripts/db-maintenance.js \
  --restore-from D:\deepsea-backups\deepsea-YYYY-MM-DD-HH-MM-SS.db \
  --restore-dir  C:\Temp\deepsea-recovery-drill
```

Verify output shows:
- `sha256: ... ✔`
- `integrity_check: ok`
- `✅ Restored to: ...`

### 3.3 Stop the application

**Docker Compose:**
```
docker compose down
```
**Native:**
```
# Kill the backend process
```

### 3.4 Back up the current DB before replacement

```
node scripts/db-maintenance.js --backup-dir D:\deepsea-backups-pre-restore
```

### 3.5 Restore to production path

> [!CAUTION]
> This replaces the live database. Ensure step 3.3 (stop) is complete.

```
node scripts/db-maintenance.js \
  --restore-from D:\deepsea-backups\deepsea-YYYY-MM-DD-HH-MM-SS.db \
  --restore-dir  C:\Users\Lenovo\Desktop\DeepSea\.data \
  --overwrite
```

> [!WARNING]
> `--overwrite` with `--restore-dir .data` is the ONLY way to restore to production. The script blocks this path without `--overwrite`.

### 3.6 Restart and verify

```
docker compose up -d
# Wait for health check
curl http://localhost:5000/api/ready
```

Expected: `{"status":"ready"}`

---

## 4. Recovery Time Objectives (Measured vs. Projected)

| Phase | Measured | Notes |
|-------|----------|-------|
| Backup creation (3.09 MB) | 22 ms | `VACUUM INTO` |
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

Configure via `DEEPSEA_BACKUP_CMD="rclone copy {file} remote:deepsea-backups/ --s3-sse aws:kms"`.

---

## 6. PostgreSQL Adaptation Notes

This runbook targets SQLite. For future PostgreSQL migration:
- Replace `VACUUM INTO` with `pg_dump --format=custom` for point-in-time dumps.
- Use `pg_restore` for restoration.
- WAL archiving + PITR available via pgBackRest or Barman.
- The same isolation principles apply: never restore to a live production database without stopping connections first.
