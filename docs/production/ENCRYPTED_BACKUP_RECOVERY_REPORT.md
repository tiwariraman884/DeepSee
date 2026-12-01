# Encrypted Backup & Off-Site Recovery Report (`FPC-012`)

## 1. Implementation (`scripts/pg-backup-restore.js`)
- **Format & Encryption:** `pg_dump --format=custom --no-owner --no-privileges` encrypted with **AES-256-GCM** (`[4B "DSBK"][12B random nonce][16B authTag][ciphertext]`), key derived from `BACKUP_ENCRYPTION_KEY` (never stored in backup artifacts or logs).
- **Manifest & Integrity:** Generates `.manifest.json` with `backup_id`, `postgres_version`, `schema_migration_version`, `file_size_bytes`, `sha256`, and `backup_duration_ms`.
- **Configurable Off-Site Target (`--offsite-target` / `BACKUP_OFFSITE_TARGET`):** Refuses unencrypted off-site transfer and plaintext `http://` URLs; supports `s3://` (`aws s3 cp --sse AES256`), `https://` (`PUT` with `BACKUP_OFFSITE_TOKEN`), or local/NFS target with 3-attempt exponential-backoff retry and SHA-256 verification.
- **Explicit Retention (`--retention-days` / `BACKUP_RETENTION_DAYS`):** Prunes expired local `deepsea-pg-*` artifacts only when explicitly configured (never deletes user backups automatically).

## 2. Isolated Drill Results (`2026-11-29`, `postgres:16-alpine`)
- **Encrypted Off-Site Backup:** `deepsea-pg-2026-11-29-21-46-09.dump.enc` (`sha256: 7f9b0809...`), off-site transfer verified (`attempt 1/3`, `exit 0`).
- **Isolated Restore:** Restored to `deepsea-t03-pg-src` in **`1,293 ms`** (`schema_migration=005`, `sensors=1`, `exit 0`). *(Application recovery adds ~6–12s container `/api/ready` boot time.)*
- **Wrong-Key Rejection:** `BACKUP_ENCRYPTION_KEY=wrong-key-must-fail` → **`exit 1`** (`Unsupported state or unable to authenticate data`).
- **Corrupted-Artifact Rejection:** 1-byte flip in `.dump.enc` → **`exit 1`** (`Checksum mismatch!`).

## 3. RPO / Retention Policy & Remaining Operator Action
- **RPO:** Daily logical backups alone satisfy ~24h RPO; achieving **15-minute RPO** requires PostgreSQL continuous WAL archiving (`archive_mode=on` / PITR) + encrypted off-site WAL shipping.
- **Status:** `FPC-012` remains **`OPEN` (`OPERATOR_DEPENDENT`)** until external S3/object-storage bucket, KMS key, scheduled cron/timer, failed-backup alerting, and live off-site restore are executed by the operator.

## RFPC-B Independent Off-Site Destination & RPO/RTO Assessment (`2026-11-30`)

- **Encryption & Key Separation:** `scripts/pg-backup-restore.js --encrypt` encrypts dumps client-side (AES-256-GCM) *before* upload, generates a SHA-256 `.manifest.json`, rejects plaintext `http://` targets (`https://` or `s3://` with `--sse AES256` required), and requires `BACKUP_ENCRYPTION_KEY` stored separately from backup storage (operator KMS / secret store).
- **Independent Destination Gap:** Local backups/volumes on the development host are **not** off-site. No operator-controlled external bucket or credentials are available locally; `FPC-012` remains **`OPEN` (`OPERATOR_DEPENDENT`)**.
- **Viable Free / Operator-Controlled Targets:** Existing operator S3-compatible object storage (Cloudflare R2 free 10 GB tier / AWS S3 / Backblaze B2) or an operator-managed HTTPS WebDAV/upload endpoint (`--offsite-target https://...` with `BACKUP_OFFSITE_TOKEN`).
- **RPO (15 min) vs RTO (60 min):** A daily logical `pg_dump` alone only provides a 24h RPO; achieving the 15-minute RPO requires PostgreSQL continuous WAL archiving (`archive_mode=on`, `archive_command` pushing encrypted WAL segments off-site every ≤15 minutes) paired with base backups (`pg_basebackup` / `pg-backup-restore.js`).
