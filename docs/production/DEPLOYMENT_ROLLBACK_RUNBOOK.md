# Deployment Rollback Runbook (`FPC-015` / `FPC-042`)

1. **Application Rollback (Preserves PostgreSQL Data):** Stop the faulty container revision and start the pinned previous digest (`docker-compose.yml`) against the existing `postgres-data` volume (`deepsea-fpc-backend` → `deepsea-s10-backend` verified in `14s` with `193/193` rows preserved).
2. **Database Recovery:** Never repoint to a stale SQLite file. Use `node scripts/pg-backup-restore.js --restore-from <file.dump.enc> --confirm-isolated-target` with securely configured `DATABASE_URL`, `RESTORE_DATABASE_URL` and `BACKUP_ENCRYPTION_KEY` (verified `1,293 ms`) or PG 16 PITR (`1,739 ms`) into an isolated instance, verify `/api/ready`, then switch traffic.
3. **CD Rollback:** Re-run `.github/workflows/cd.yml` targeting the previous approved `target_ref` / release manifest digest.
