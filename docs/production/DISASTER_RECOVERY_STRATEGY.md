# DeepSea Guardian — Disaster Recovery Strategy

**Date:** 2026-11-28  
**Current Verified Scope:** SQLite WAL backup (`VACUUM INTO` + SHA-256 manifest) and isolated restore drill (`DATABASE_RESTORE_DRILL.md`).  
**Target Scope (S02/Gate D):** PostgreSQL PITR + encrypted off-site backups.

---

## 1. Recovery Objectives vs. Measured Results

| Objective | Proposed Target | Current Measured / Verified State |
|---|---|---|
| **RPO** | `<= 15 minutes` | Not yet met on SQLite (nightly/manual snapshot = up to 24h); requires S02 PostgreSQL WAL archiving / PITR. |
| **RTO** | `<= 60 minutes` | Isolated SQLite restore measured at `16 ms` copy (`3.09 MB`) + `~90 s` Docker cold start. Full empty-host DR drill not yet timed. |
| **Backup Integrity** | 100% checksum + integrity verified | Verified (`db-maintenance.js --backup-dir` runs `PRAGMA integrity_check` + SHA-256 manifest). |

---

## 2. Backup Schedule & Off-Site Encryption Requirements
- **SQLite (Current):** `node scripts/db-maintenance.js --backup-dir <dir> --backup-retain --offhost <dir>` (7 daily + 4 weekly retention).
- **PostgreSQL (S02+):** Continuous WAL archiving to encrypted object storage + daily `pg_dump --format=custom` + SHA-256 manifest.
- **Off-Site Security:** Backups leaving the primary host MUST use server-side or client-side encryption (e.g. KMS / age / rclone crypt) with decryption keys stored separately from the backup bucket.

---

## 3. Recovery Verification Rules
1. Never restore directly over a live database without stopping writers, backing up the current state, and explicit operator authorization.
2. Always run an isolated restore verification first (`--restore-from ... --restore-dir <isolated>` or `pg_restore` into staging) and check `integrity_check` / row counts + `/api/ready == 200`.
3. Detailed operator steps remain in [DATABASE_RECOVERY_RUNBOOK.md](file:///C:/Users/Lenovo/Desktop/DeepSea/docs/audit/critical-resolution/DATABASE_RECOVERY_RUNBOOK.md).
