# DeepSea Guardian — S05 Production Security Engineering Plan

**Date:** 2026-11-29  
**Branch:** ***REMOVED***fix/critical-stabilization***REMOVED***  
**Scope:** Application, device, data, repository, dependency, and container security hardening within software-first scope.

| ID | Criterion | Implementation |
|---|---|---|
| **S05-01** | Human authentication and session security verified | ***REMOVED***auth.ts***REMOVED*** (***REMOVED***/change-password***REMOVED***, bcrypt upgrade), ***REMOVED***authMiddleware.ts***REMOVED*** (***REMOVED***password_changed_at***REMOVED*** session invalidation) |
| **S05-02** | RBAC and resource-level authorization verified | ***REMOVED***requireAdmin***REMOVED*** auto-invokes ***REMOVED***requireAuth***REMOVED*** (***REMOVED***401***REMOVED*** unauth, ***REMOVED***403***REMOVED*** non-admin); verified across outbox, audit, devices, datasets |
| **S05-03** | Device credential lifecycle and signed ingestion secured | ***REMOVED***device_credentials***REMOVED*** (***REMOVED***004_s05_security_audit.sql***REMOVED***), ***REMOVED***deviceAuth.ts***REMOVED*** (revocation, rotating grace keys, ***REMOVED***nowSec-60***REMOVED*** nonce purge) |
| **S05-04** | API security and input validation verified | ***REMOVED***datasets.ts***REMOVED*** HTTPS allowlist ***REMOVED*** 2 MB cap, Zod validation, parameterized SQL, Helmet, rate limiting |
| **S05-05** | Data provenance, simulation isolation, and ML artifact security | Provenance elevation guard, ***REMOVED***canTriggerPhysicalActuators: false***REMOVED***, hardcoded ML artifact paths (***REMOVED***ml/app.py***REMOVED***) |
| **S05-06** | Durable administrative audit logging implemented | ***REMOVED***auditLog.ts***REMOVED*** (***REMOVED***audit_logs***REMOVED*** ***REMOVED*** automatic secret/DSN redaction), ***REMOVED***GET /api/system/audit-logs***REMOVED*** |
| **S05-07** | Repository, dependency, container, and secret security | ***REMOVED***npm audit fix***REMOVED***, ***REMOVED***scripts/secret-scan.js***REMOVED***, ***REMOVED***.gitleaks.toml***REMOVED***, isolated Docker network & Postgres |
| **S05-08** | Security regression, Docker verification, and pending-issue register | ***REMOVED***s05Security.test.ts***REMOVED***, 25-suite PG Jest run without ***REMOVED***--forceExit***REMOVED***, Docker security E2E |
