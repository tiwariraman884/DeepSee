# DeepSea Guardian — S05 Production Security Engineering Plan

**Date:** 2026-11-29  
**Branch:** `fix/critical-stabilization`  
**Scope:** Application, device, data, repository, dependency, and container security hardening within software-first scope.

| ID | Criterion | Implementation |
|---|---|---|
| **S05-01** | Human authentication and session security verified | `auth.ts` (`/change-password`, bcrypt upgrade), `authMiddleware.ts` (`password_changed_at` session invalidation) |
| **S05-02** | RBAC and resource-level authorization verified | `requireAdmin` auto-invokes `requireAuth` (`401` unauth, `403` non-admin); verified across outbox, audit, devices, datasets |
| **S05-03** | Device credential lifecycle and signed ingestion secured | `device_credentials` (`004_s05_security_audit.sql`), `deviceAuth.ts` (revocation, rotating grace keys, `nowSec-60` nonce purge) |
| **S05-04** | API security and input validation verified | `datasets.ts` HTTPS allowlist + 2 MB cap, Zod validation, parameterized SQL, Helmet, rate limiting |
| **S05-05** | Data provenance, simulation isolation, and ML artifact security | Provenance elevation guard, `canTriggerPhysicalActuators: false`, hardcoded ML artifact paths (`ml/app.py`) |
| **S05-06** | Durable administrative audit logging implemented | `auditLog.ts` (`audit_logs` + automatic secret/DSN redaction), `GET /api/system/audit-logs` |
| **S05-07** | Repository, dependency, container, and secret security | `npm audit fix`, `scripts/secret-scan.js`, `.gitleaks.toml`, isolated Docker network & Postgres |
| **S05-08** | Security regression, Docker verification, and pending-issue register | `s05Security.test.ts`, 25-suite PG Jest run without `--forceExit`, Docker security E2E |
