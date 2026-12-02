# DeepSea Guardian — Production Deployment, Cutover & Rollback Guide

## 1. Container & Reverse-Proxy Architecture (`S10-01`, `S10-02`)
- **Backend & Frontend:** Run as non-root `uid=1000(node)` with `no-new-privileges:true`, `cap_drop: ALL`, and bounded `mem_limit`.
- **Nginx Reverse Proxy (`deploy/nginx.conf`):** Optional `proxy` / `staging` Compose profile (`127.0.0.1:8080`) sets `X-Frame-Options: SAMEORIGIN`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `client_max_body_size 12m`, and disables proxy buffering for `/api/sensors/stream` (`X-Accel-Buffering: no`, `proxy_read_timeout 3600s`).
- **Environment:** Copy `.env.staging.example` to `.env` and populate strong secrets (`POSTGRES_PASSWORD`, `AUTH_SECRET`, `ADMIN_PASSWORD`, `ESP32_DEVICE_KEYS`, `METRICS_TOKEN`, `GRAFANA_ADMIN_PASSWORD`, `BACKUP_ENCRYPTION_KEY`).

## 2. Encrypted Backups & PostgreSQL PITR (`S10-04`, `S10-05`)
- **Encrypted Backup:** `BACKUP_ENCRYPTION_KEY=<secret> DATABASE_URL=<pg-url> node scripts/pg-backup-restore.js --backup-dir <dir> --encrypt` produces AES-256-GCM `.dump.enc` + SHA-256 `.manifest.json`.
- **Encrypted Restore (Isolated):** Configure `DATABASE_URL`, `RESTORE_DATABASE_URL` and `BACKUP_ENCRYPTION_KEY` securely, then run `node scripts/pg-backup-restore.js --restore-from <file.dump.enc> --confirm-isolated-target`..
- **WAL PITR:** Enable `wal_level=replica`, `archive_mode=on`, and `archive_command` to durable archive storage; restore base backup + `recovery.signal` + `restore_command` + `recovery_target_time` / `recovery_target_name` + `recovery_target_action = 'promote'`.

## 3. Controlled Cutover & Application Rollback
- **Database Cutover:** Maintenance window -> pre-migration encrypted backup -> source integrity check -> isolated PG import -> row-count parity -> `GET /api/ready` -> signed v2 ingest smoke test. Never revert `DATABASE_URL` after accepting post-cutover writes without exporting/reconciling new rows first.
- **Application Rollback:** Tag previous working image (`deepsea-backend:<prev>`), redeploy Compose with pinned previous image tag, and verify `GET /api/ready` (`200`) and additive-only migration compatibility.


## Maintenance Profiles (FPC-039F)

The former `ops` maintenance profile is retired.

- Legacy SQLite report: `docker compose --profile sqlite-maintenance run --rm --no-deps sqlite-maintenance`
- SQLite retention and backup require explicit operator-approved arguments.
- PostgreSQL backup: configure `PG_MAINTENANCE_DATABASE_URL` and `BACKUP_ENCRYPTION_KEY`, then use `docker compose --profile pg-maintenance run --rm --no-deps pg-maintenance`.
- PostgreSQL restore requires a separately provisioned empty target, operational isolation and explicit confirmation.
- Use `RESTORE_DATABASE_URL` instead of embedding credentials in CLI arguments.
- Use the dedicated maintenance container rather than PG_DOCKER_CONTAINER.
- Backup and restore URL query parameters are currently unsupported. Restrict these operations to the verified trusted-network deployment until TLS compatibility is implemented and validated.
- Use a securely generated high-entropy encryption key, preferably 32 random bytes represented as 64 hexadecimal characters.
- Serialize backup jobs to avoid overlapping operations.
- These commands are documented for future authorized operation; this remediation does not authorize production execution.
