# DeepSea Guardian — Production Deployment, Cutover & Rollback Guide

## 1. Container & Reverse-Proxy Architecture (`S10-01`, `S10-02`)
- **Backend & Frontend:** Run as non-root `uid=1000(node)` with `no-new-privileges:true`, `cap_drop: ALL`, and bounded `mem_limit`.
- **Nginx Reverse Proxy (`deploy/nginx.conf`):** Optional `proxy` / `staging` Compose profile (`127.0.0.1:8080`) sets `X-Frame-Options: SAMEORIGIN`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `client_max_body_size 12m`, and disables proxy buffering for `/api/sensors/stream` (`X-Accel-Buffering: no`, `proxy_read_timeout 3600s`).
- **Environment:** Copy `.env.staging.example` to `.env` and populate strong secrets (`POSTGRES_PASSWORD`, `AUTH_SECRET`, `ADMIN_PASSWORD`, `ESP32_DEVICE_KEYS`, `METRICS_TOKEN`, `GRAFANA_ADMIN_PASSWORD`, `BACKUP_ENCRYPTION_KEY`).

## 2. Encrypted Backups & PostgreSQL PITR (`S10-04`, `S10-05`)
- **Encrypted Backup:** `BACKUP_ENCRYPTION_KEY=<secret> DATABASE_URL=<pg-url> node scripts/pg-backup-restore.js --backup-dir <dir> --encrypt` produces AES-256-GCM `.dump.enc` + SHA-256 `.manifest.json`.
- **Encrypted Restore (Isolated):** `BACKUP_ENCRYPTION_KEY=<secret> node scripts/pg-backup-restore.js --restore-from <file.dump.enc> --restore-url <isolated-pg-url>`.
- **WAL PITR:** Enable `wal_level=replica`, `archive_mode=on`, and `archive_command` to durable archive storage; restore base backup + `recovery.signal` + `restore_command` + `recovery_target_time` / `recovery_target_name` + `recovery_target_action = 'promote'`.

## 3. Controlled Cutover & Application Rollback
- **Database Cutover:** Maintenance window -> pre-migration encrypted backup -> source integrity check -> isolated PG import -> row-count parity -> `GET /api/ready` -> signed v2 ingest smoke test. Never revert `DATABASE_URL` after accepting post-cutover writes without exporting/reconciling new rows first.
- **Application Rollback:** Tag previous working image (`deepsea-backend:<prev>`), redeploy Compose with pinned previous image tag, and verify `GET /api/ready` (`200`) and additive-only migration compatibility.
