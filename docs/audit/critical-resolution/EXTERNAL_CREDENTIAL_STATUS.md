# External Credential Status & Rotation Inventory (`FPC-001`)

All secret values are strictly redacted.

| Category | Environment | Status | Exposure Evidence & Historical Refs | Previous Remediation | Verification / Remaining Action & Operator |
|---|---|---|---|---|---|
| **Admin Credentials** | Local dev (`.env`, `.data/`) | `VERIFIED_ROTATED` | `4bad035`–`df549a2`, `c143bd6` (`seed.ts`), `82b4c49` audit docs | Rotated to 64-char `ADMIN_PASSWORD`, `bcrypt` cost 12 hash | Old literals rejected locally; no further local action |
| **JWT Signing (`AUTH_SECRET`)** | Local dev & Docker staging | `VERIFIED_ROTATED` | `4bad035`–`df549a2` hardcoded fallback, `82b4c49` docs | Fail-closed startup in `env.ts`; rotated locally | Old tokens invalidated; production secrets must be unique |
| **Device HMAC Keys (`ESP32_DEVICE_KEYS`)** | Local Docker / Jest | `VERIFIED_ROTATED` | `4bad035`–`df549a2` default fallback, `deviceAuth.ts` JSDoc | Fail-closed `deviceAuth.ts` + DB `device_credentials` rotation (`S11`) | Rotate per-device keys before field/staging provisioning |
| **Database Credentials** | Local PG 16 / Docker | `VERIFIED_NOT_AFFECTED` | Ephemeral local test/staging containers only | `.env` excluded by `.gitignore`; compose requires `POSTGRES_PASSWORD` | Set strong unique password in prod secret manager |
| **External AI (`ANTHROPIC_API_KEY`)** | Local / Optional | `VERIFIED_NOT_AFFECTED` | No real Anthropic key committed (`sk-ant-test-only-key` test stub) | Guarded in `secret-scan.js` | Operator sets key only in deployment secret store if enabled |
| **Hosting Env Vars (Vercel)** | Vercel frontend/backend | `UNKNOWN` | Cannot inspect Vercel dashboard locally | None verifiable locally | **Operator (`FPC-001`)**: Rotate `AUTH_SECRET`, `ADMIN_PASSWORD`, `ESP32_DEVICE_KEYS` in Vercel Project Settings → Environment Variables, redeploy, verify old login/tokens return `401` |
| **External Docker / Staging Hosts** | External hosts | `ROTATION_REQUIRED` | Historical repo literals could have been reused | `.env.staging.example` uses placeholders | **Operator (`FPC-001`)**: Generate fresh secrets, update `.env`/secrets manager, restart services (`session` invalidation), verify `/api/ready` & reject old admin password |
| **CI/CD (`GitHub Actions`)** | `.github/workflows/ci.yml` | `VERIFIED_NOT_AFFECTED` | Uses ephemeral CI-only test secrets (`ci_build_placeholder`) | Least-privilege `contents: read`, `workflow_dispatch` prod gate | **Operator**: Audit GitHub Repo/Environment Secrets before enabling deploy |
| **Monitoring & Backups** | Grafana / `pg-backup-restore.js` | `VERIFIED_NOT_AFFECTED` | Local `GRAFANA_ADMIN_PASSWORD` / `--encrypt` key not committed | `docker-compose.yml` requires `GRAFANA_ADMIN_PASSWORD` | Operator must use distinct prod Grafana password & KMS backup key |
| **Team Dev Environments** | Contributor workstations | `ROTATION_REQUIRED` | Historical clones retain `4bad035`–`d0a8306` | `TEAM_REPOSITORY_MIGRATION_GUIDE.md` | **Developer**: Rotate local `.env` / `frontend/.env.local`, re-seed DB, re-clone sanitized repo |
