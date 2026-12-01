# Operator Actions

Public deployment remains **`PUBLIC_DEPLOYMENT_BLOCKED`** until the following operator-gated items are completed:

1. **`FPC-001` (`OPERATOR_DEPENDENT`)**: Rotate external `AUTH_SECRET`, `ADMIN_PASSWORD`, and `ESP32_DEVICE_KEYS` in Vercel Project Settings and external Docker/staging hosts, restart services to invalidate sessions, and verify old credentials return `401` (`EXTERNAL_CREDENTIAL_STATUS.md`).
2. **`FPC-002` (`OPERATOR_DEPENDENT`)**: Create offline backup bundle, run `git-filter-repo` on a fresh `--mirror`, verify `secret-scan.js --history` = `0`, and push `refs/heads/main` using `--force-with-lease=refs/heads/main:a572ea343ead9d0089e60e06a695353d98fc8a65` (`REPOSITORY_REMEDIATION_PLAN.md`).
3. **`FPC-003` (`OPERATOR_DEPENDENT`)**: Push sanitized `fix/critical-stabilization` and merge via PR into cleaned `main` after CI (`FPC-040`) passes; notify team to fresh-clone (`TEAM_REPOSITORY_MIGRATION_GUIDE.md`).
4. **`FPC-012` (`OPERATOR_DEPENDENT`)**: Provision S3/object-storage bucket & KMS `BACKUP_ENCRYPTION_KEY`, configure scheduled backups + continuous WAL archiving (for 15m RPO) + failed-backup alert, and run first live off-site restore (`ENCRYPTED_BACKUP_RECOVERY_REPORT.md`).
5. **`FPC-013` / `FPC-015` (`OPERATOR_DEPENDENT`)**: Execute controlled production DB cutover (`DATABASE_CUTOVER_RUNBOOK.md`), provision CA-signed TLS/DNS/production secrets (`ENVIRONMENT_CONFIGURATION_REFERENCE.md`), and approve public deployment.
6. **`FPC-039` (`OPERATOR_DEPENDENT`)**: Review/accept or mitigate upstream `postgres:16-alpine` `gosu` (`25H/1C`) and unfixed Debian 13 OS (`77H` in `backend:candidate`) CVEs (`CONTAINER_SECURITY_REPORT.md`; `frontend:candidate` is `0H/0C`, `nginx:1.31.10-alpine` is `6H/0C`).
7. **`FPC-040` (`OPERATOR_DEPENDENT`)**: Push sanitized branch to GitHub, verify `.github/workflows/ci.yml`, and configure `CD_DEPLOY_ENABLED` / Environment reviewers for `.github/workflows/cd.yml` (`CI_CD_PIPELINE_GUIDE.md`).
8. **`FPC-043` (`REQUIRED_LONG_DURATION_VERIFICATION`)**: Execute the 72-hour continuous soak test (`SOAK_TEST_REPORT.md`).
9. **`FPC-033` (`OPERATOR_DEPENDENT`)**: Complete human-operated screen-reader walkthrough (NVDA/JAWS/VoiceOver) using `MANUAL_SCREEN_READER_CHECKLIST.md` across `/login`, `/dashboard`, `/map`, `/drones`, `/alerts`, `/reports`, `/settings`, and `/admin` (`NOT_RUN` locally; automated `axe-core` `17/17` and Playwright keyboard walkthrough passed).
10. **`FPC-014` (`DEFERRED_HARDWARE_OR_FIELD_VALIDATION` — Optional Waiver)**: Review `SUPPORTED_PLATFORM_MATRIX.md` & `WINDOWS_COMPATIBILITY_REPORT.md` and formally accept Linux Docker / Windows Docker Desktop as the supported ML runtime (waiving native Windows App Control hosts).
