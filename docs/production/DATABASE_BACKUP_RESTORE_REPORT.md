# PostgreSQL Backup & Isolated Restore Report (S02-06)

**Tool:** `scripts/pg-backup-restore.js` (`pg_dump --format=custom` + `pg_restore`)  
**Drill Date:** 2026-11-28

---

## 1. Executed Drill Results
- **Source:** Isolated migrated PostgreSQL database (`deepsea_mig_test`, 21 sensors, 754 readings).
- **Backup:** Created `deepsea-pg-2026-11-28-11-45-39.dump` + `.manifest.json` (`PGPASSWORD` passed via env, never in CLI args/logs).
- **SHA-256:** `0160a94edbfdbb196038f418215a3367d13c88152eea85c2110a00d232f1a28e`
- **Isolated Restore Target:** `deepsea_restore_test` (active `DATABASE_URL` overwrite blocked by script).
- **Restore Duration:** `820 ms` (`schema_migration=001`, `sensors=21`).

---

## 2. RPO / PITR Note
`pg_dump` / `pg_restore` alone provide point-in-snapshot backups and **do not** satisfy the `<= 15 minute` proposed RPO. Achieving `<= 15m` RPO in production requires continuous PostgreSQL WAL archiving / Point-in-Time Recovery (PITR) and encrypted off-site storage configured at Gate D.
