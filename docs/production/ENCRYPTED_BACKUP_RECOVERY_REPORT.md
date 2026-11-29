# Encrypted Backup & Off-Site Recovery Report (***REMOVED***FPC-012***REMOVED***)

## 1. Implementation (***REMOVED***scripts/pg-backup-restore.js***REMOVED***)
- **Format & Encryption:** ***REMOVED***pg_dump --format=custom --no-owner --no-privileges***REMOVED*** encrypted with **AES-256-GCM** (***REMOVED***[4B "DSBK"][12B random nonce][16B authTag][ciphertext]***REMOVED***), key derived from ***REMOVED***BACKUP_ENCRYPTION_KEY***REMOVED*** (never stored in backup artifacts or logs).
- **Manifest & Integrity:** Generates ***REMOVED***.manifest.json***REMOVED*** with ***REMOVED***backup_id***REMOVED***, ***REMOVED***postgres_version***REMOVED***, ***REMOVED***schema_migration_version***REMOVED***, ***REMOVED***file_size_bytes***REMOVED***, ***REMOVED***sha256***REMOVED***, and ***REMOVED***backup_duration_ms***REMOVED***.
- **Configurable Off-Site Target (***REMOVED***--offsite-target***REMOVED*** / ***REMOVED***BACKUP_OFFSITE_TARGET***REMOVED***):** Refuses unencrypted off-site transfer and plaintext ***REMOVED***http://***REMOVED*** URLs; supports ***REMOVED***s3://***REMOVED*** (***REMOVED***aws s3 cp --sse AES256***REMOVED***), ***REMOVED***https://***REMOVED*** (***REMOVED***PUT***REMOVED*** with ***REMOVED***BACKUP_OFFSITE_TOKEN***REMOVED***), or local/NFS target with 3-attempt exponential-backoff retry and SHA-256 verification.
- **Explicit Retention (***REMOVED***--retention-days***REMOVED*** / ***REMOVED***BACKUP_RETENTION_DAYS***REMOVED***):** Prunes expired local ***REMOVED***deepsea-pg-****REMOVED*** artifacts only when explicitly configured (never deletes user backups automatically).

## 2. Isolated Drill Results (***REMOVED***2026-11-29***REMOVED***, ***REMOVED***postgres:16-alpine***REMOVED***)
- **Encrypted Off-Site Backup:** ***REMOVED******REDACTED-HISTORICAL-CREDENTIAL***-11-29-21-46-09.dump.enc***REMOVED*** (***REMOVED***sha256: 7f9b0809...***REMOVED***), off-site transfer verified (***REMOVED***attempt 1/3***REMOVED***, ***REMOVED***exit 0***REMOVED***).
- **Isolated Restore:** Restored to ***REMOVED***deepsea-t03-pg-src***REMOVED*** in *****REMOVED***1,293 ms***REMOVED***** (***REMOVED***schema_migration=005***REMOVED***, ***REMOVED***sensors=1***REMOVED***, ***REMOVED***exit 0***REMOVED***). *(Application recovery adds ~6–12s container ***REMOVED***/api/ready***REMOVED*** boot time.)*
- **Wrong-Key Rejection:** ***REMOVED***BACKUP_ENCRYPTION_KEY=wrong-key-must-fail***REMOVED*** → *****REMOVED***exit 1***REMOVED***** (***REMOVED***Unsupported state or unable to authenticate data***REMOVED***).
- **Corrupted-Artifact Rejection:** 1-byte flip in ***REMOVED***.dump.enc***REMOVED*** → *****REMOVED***exit 1***REMOVED***** (***REMOVED***Checksum mismatch!***REMOVED***).

## 3. RPO / Retention Policy & Remaining Operator Action
- **RPO:** Daily logical backups alone satisfy ~24h RPO; achieving **15-minute RPO** requires PostgreSQL continuous WAL archiving (***REMOVED***archive_mode=on***REMOVED*** / PITR) ***REMOVED*** encrypted off-site WAL shipping.
- **Status:** ***REMOVED***FPC-012***REMOVED*** remains *****REMOVED***OPEN***REMOVED*** (***REMOVED***OPERATOR_DEPENDENT***REMOVED***)** until external S3/object-storage bucket, KMS key, scheduled cron/timer, failed-backup alerting, and live off-site restore are executed by the operator.
