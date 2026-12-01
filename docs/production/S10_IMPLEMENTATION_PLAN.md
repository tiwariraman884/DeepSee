# DeepSea Guardian — S10 Implementation Plan (Production Deployment, Infra & CI/CD)

**Phase:** S10  
**Branch:** `fix/critical-stabilization`  
**Baselines:** S06 `148dbef`, S07 `be0e949`, S08 `f2978dd`, S09 `ecda8c2`

## Scope (`S10-01`–`S10-08`)
1. **Container Hardening (`S10-01`, `FPC-025`):** Non-root `USER node` (`uid=1000`) + `chown -R node:node /app` in `backend/Dockerfile` and `frontend/Dockerfile`, plus `no-new-privileges:true`, `cap_drop: [ALL]`, and `mem_limit` in `docker-compose.yml`.
2. **Environment & Reverse Proxy (`S10-02`):** `.env.staging.example`, `deploy/nginx.conf`, and optional `proxy`/`staging` profile in `docker-compose.yml` (`nginx:1.27-alpine` on `127.0.0.1:8080`, unbuffered SSE `X-Accel-Buffering: no`, security headers).
3. **CI/CD Quality Gates (`S10-03`):** `.github/workflows/ci.yml` with `permissions: contents: read`, `postgres:16-alpine` service running full Jest regression without `--forceExit`, `docker-build`, and manual-approval `production-deploy-approval-gate`.
4. **PostgreSQL PITR (`S10-04`, `FPC-011`):** Isolated WAL archiving + `pg_basebackup` + named restore point (`pg_create_restore_point`) recovery drill.
5. **Encrypted Backups & Cutover (`S10-05`):** AES-256-GCM encryption/decryption (`--encrypt` + `BACKUP_ENCRYPTION_KEY`) in `scripts/pg-backup-restore.js` and documented cutover/rollback procedure.
6. **Dependency Security & External Blockers (`S10-06`):** Preserve `FPC-001`, `FPC-002`, `FPC-003`, `FPC-012`, `FPC-013`, `FPC-015`, `FPC-023` as explicit operator-gated blockers (`PUBLIC_DEPLOYMENT_BLOCKED`).
7. **Local Staging & Regression (`S10-07`, `S10-08`):** Full 6-container staging verification through Nginx proxy and register updates.
