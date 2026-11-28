# ADR-011: Backup, Restoration & Disaster Recovery

- **Status:** ***REMOVED***IMPLEMENTED_FOR_SQLITE***REMOVED*** / ***REMOVED***PLANNED_FOR_POSTGRESQL_S02***REMOVED***
- **Context:** ***REMOVED***scripts/db-maintenance.js***REMOVED*** implements WAL-consistent ***REMOVED***VACUUM INTO***REMOVED*** backups, SHA-256 ***REMOVED***.manifest.json***REMOVED***, 7d/4w retention, off-host copy hooks, and isolated ***REMOVED***--restore-from***REMOVED***/***REMOVED***--restore-dir***REMOVED*** drills.
- **Problem:** How do we meet ***REMOVED***<= 15m***REMOVED*** RPO and ***REMOVED***<= 60m***REMOVED*** RTO in production?
- **Options Considered:**
  1. **Nightly ***REMOVED***db-maintenance.js***REMOVED*** SQLite snapshots only** (RPO up to 24h).
  2. **PostgreSQL continuous WAL archiving (PITR) ***REMOVED*** daily ***REMOVED***pg_dump***REMOVED*** custom backups ***REMOVED*** encrypted off-site storage ***REMOVED*** quarterly restore drills.**
- **Recommended Decision:** Transition to **PostgreSQL PITR ***REMOVED*** daily logical/physical backups with encrypted off-site replication** in S02/Gate D (Option 2), while keeping ***REMOVED***db-maintenance.js***REMOVED*** for SQLite environments.
- **Reasoning:** Nightly snapshots alone cannot achieve a 15-minute RPO; PostgreSQL WAL archiving provides point-in-time recovery to any second within the retention window.
- **Trade-offs:** Higher storage and ops setup for WAL archiving (S3/object store ***REMOVED*** KMS encryption).
- **Security Implications:** Off-site backups must be encrypted at rest; backup manifests never store credentials; restore scripts fail closed against live production targets.
- **Operational Implications:** Automated backup-failure alerting and periodic isolated restore drills (***REMOVED***DATABASE_RESTORE_DRILL.md***REMOVED***).
- **Migration Implications:** S02 must deliver ***REMOVED***pg_dump***REMOVED*** / ***REMOVED***pg_restore***REMOVED*** backup & isolated restore verification before cutover.
- **Conditions for Reconsideration:** Managed cloud PostgreSQL (RDS/Cloud SQL) with built-in automated PITR can replace self-managed WAL scripts.
