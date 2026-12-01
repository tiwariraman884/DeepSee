# ADR-011: Backup, Restoration & Disaster Recovery

- **Status:** `IMPLEMENTED_FOR_SQLITE` / `PLANNED_FOR_POSTGRESQL_S02`
- **Context:** `scripts/db-maintenance.js` implements WAL-consistent `VACUUM INTO` backups, SHA-256 `.manifest.json`, 7d/4w retention, off-host copy hooks, and isolated `--restore-from`/`--restore-dir` drills.
- **Problem:** How do we meet `<= 15m` RPO and `<= 60m` RTO in production?
- **Options Considered:**
  1. **Nightly `db-maintenance.js` SQLite snapshots only** (RPO up to 24h).
  2. **PostgreSQL continuous WAL archiving (PITR) + daily `pg_dump` custom backups + encrypted off-site storage + quarterly restore drills.**
- **Recommended Decision:** Transition to **PostgreSQL PITR + daily logical/physical backups with encrypted off-site replication** in S02/Gate D (Option 2), while keeping `db-maintenance.js` for SQLite environments.
- **Reasoning:** Nightly snapshots alone cannot achieve a 15-minute RPO; PostgreSQL WAL archiving provides point-in-time recovery to any second within the retention window.
- **Trade-offs:** Higher storage and ops setup for WAL archiving (S3/object store + KMS encryption).
- **Security Implications:** Off-site backups must be encrypted at rest; backup manifests never store credentials; restore scripts fail closed against live production targets.
- **Operational Implications:** Automated backup-failure alerting and periodic isolated restore drills (`DATABASE_RESTORE_DRILL.md`).
- **Migration Implications:** S02 must deliver `pg_dump` / `pg_restore` backup & isolated restore verification before cutover.
- **Conditions for Reconsideration:** Managed cloud PostgreSQL (RDS/Cloud SQL) with built-in automated PITR can replace self-managed WAL scripts.
