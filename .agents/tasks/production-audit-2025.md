# DeepSea Guardian — Production Readiness Audit
**Date:** Current session  
**Branch:** ***REMOVED***fix/critical-stabilization***REMOVED*** (HEAD ***REMOVED***f7d2861***REMOVED***)  
**Scope:** Full codebase read — backend, frontend, ML, infrastructure, security, tests  
**Verdict:** NOT PRODUCTION-READY

---

## Executive Summary

This is a well-engineered prototype that has undergone serious stabilisation work. The architecture is sound, the security foundations are real, the test suite is extensive, and the honesty about what it does and doesn't do is admirable. It is not production-ready, and the gap between its current state and production-ready is specific and closable — it is not a "rewrite required" situation.

The five things that must be resolved before any external user touches this in production are listed in §1. Everything after that is a graded list of remaining work.

---

## §1 — Blockers (MUST fix before any production traffic)

### B1 · Admin credential still in Git history
Three commits (***REMOVED***4bad035***REMOVED***, ***REMOVED***8ca2d32***REMOVED***, ***REMOVED***1d84505***REMOVED***) contain the plaintext admin password for ***REMOVED***admin@deepsea.io***REMOVED***. An isolated clone has been purged (***REMOVED***isolated.clone/***REMOVED***) and the local ***REMOVED***.env***REMOVED*** has been rotated, but ***REMOVED***origin/main***REMOVED*** has **not been force-pushed**. Anyone with clone or fork access to the GitHub repository has the credential.

**What is needed:** Execute the prepared ***REMOVED***--force-with-lease***REMOVED*** push from ***REMOVED***REMOTE_REMEDIATION_PRE_PUSH_CHECKPOINT.md***REMOVED***. This is documented down to the exact command. It has not been run because it requires owner approval. Owner approval is the only remaining gate.

**Risk while open:** an attacker with the credential can log in as ***REMOVED***admin@deepsea.io***REMOVED*** on any deployed instance that was seeded before the password was rotated, and on any future instance where ***REMOVED***ADMIN_PASSWORD***REMOVED*** is set to the leaked value.

### B2 · ***REMOVED***change-me-immediately***REMOVED*** fallback in ***REMOVED***seed.ts***REMOVED*** and ***REMOVED***.qa-login.mjs***REMOVED***
***REMOVED***frontend/scripts/seed.ts:136***REMOVED*** falls back to ***REMOVED***"change-me-immediately"***REMOVED*** when ***REMOVED***ADMIN_PASSWORD***REMOVED*** is not set. This is documented as residual-HIGH in ***REMOVED***security_final_verification.md***REMOVED***. The fix was recommended but not applied: replace the fallback with a hard throw.

As of the current working tree this string is still there. If a developer runs ***REMOVED***npm run seed***REMOVED*** without setting ***REMOVED***ADMIN_PASSWORD***REMOVED***, an admin-role account is seeded with a publicly known password that is also permanently visible in audit documents in this same repo.

**What is needed:** One line change — ***REMOVED***const adminPass = process.env.ADMIN_PASSWORD || "change-me-immediately"***REMOVED*** → ***REMOVED***const adminPass = process.env.ADMIN_PASSWORD; if (!adminPass) throw new Error(...)***REMOVED***. The seed.ts code actually already has this correct version at line ~139 (the guard exists, but the ***REMOVED***||***REMOVED*** fallback also exists two lines above it, making the guard dead code).

### B3 · Working tree not committed
76 items are uncommitted on ***REMOVED***fix/critical-stabilization***REMOVED***. Critical items among the untracked files:
- ***REMOVED***.githooks/pre-commit***REMOVED*** and ***REMOVED***scripts/secret-scan.js***REMOVED*** — the pre-commit secret scan only works if committed and the hook is installed
- ***REMOVED***.gitleaks.toml***REMOVED*** — the gitleaks CI gate requires this
- ***REMOVED***backend/src/__tests__/secretScan.test.ts***REMOVED*** — the secret-scan regression test
- ***REMOVED***frontend/src/lib/backend-url.ts***REMOVED*** — an untracked source file the frontend depends on
- Modified: ***REMOVED***ml/predict_server.py***REMOVED***, ***REMOVED***ml/model_registry.json***REMOVED***, ***REMOVED***backend/src/lib/mlWorker.ts***REMOVED***, ***REMOVED***backend/src/lib/pipeline/sensorConsumer.ts***REMOVED***, ***REMOVED***backend/src/routes/sensors.ts***REMOVED***

The working tree state means the passing test results and the deployed code are potentially different. CI runs against committed code.

### B4 · Docker stack never validated at runtime
The Compose config is valid and all static checks pass, but the image has never been built and the container stack has never started. ***REMOVED***docker info***REMOVED*** returned an error (daemon not running) in every audit session. The documented steps in ***REMOVED***DEPLOYMENT_VERIFICATION.md §8***REMOVED*** are correct — they just haven't been run. Until someone executes ***REMOVED***docker compose up --build***REMOVED*** on a machine with Docker and records a passing ***REMOVED***/api/ready***REMOVED***, the deployment is configuration-only, not verified.

This is a low-effort check if Docker is available. It is not optional before serving real users.

### B5 · Password reset is a mock
***REMOVED***/forgot-password/page.tsx***REMOVED*** contains ***REMOVED***// Mock API call***REMOVED*** with a ***REMOVED***setTimeout***REMOVED*** that shows a fake success message regardless of what email is entered. No ***REMOVED***POST /api/auth/forgot-password***REMOVED*** route exists in the backend. This means users who forget their password have no recovery path and will see a success message that is false.

---

## §2 — High Priority (fix before any pilot with real users)

### H1 · No session invalidation on the backend for logout
***REMOVED***POST /api/auth/logout***REMOVED*** clears the cookie client-side. There is no server-side token blacklist or session revocation. A stolen cookie remains valid for the full 7-day token lifetime after the user has logged out. The ***REMOVED***password_changed_at***REMOVED*** check revokes sessions after a password change, which is good, but ordinary logout does not invalidate anything on the server.

For a prototype with known, trusted users this is acceptable. For any external pilot it is not.

### H2 · No data retention / growth bound on ***REMOVED***sensor_readings***REMOVED***
The table grows unbounded. No TTL, no rotation policy, no ***REMOVED***LIMIT***REMOVED*** on inserts. ***REMOVED***db-maintenance.js***REMOVED*** exists and has a ***REMOVED***--prune-readings***REMOVED*** option, but it is in the ***REMOVED***ops***REMOVED*** Docker profile and is run manually or by host cron. There is no automated periodic cleanup. A device posting at 1 Hz fills this table at ~86,000 rows/day.

### H3 · In-memory EventBus, SSE registry, and rate limiter
All three are process-local and in-memory. This is correctly documented everywhere. It means:
- Restarting the backend drops all in-flight SSE connections and in-flight anomaly events
- Rate limiting resets on every restart
- Horizontal scaling is impossible without replacing all three with external state (Redis, etc.)

For a single-node Docker deployment this is fine. For anything with autoscaling or HA it is not.

### H4 · No backup or restore path verified
***REMOVED***docker-compose.yml***REMOVED*** has a ***REMOVED***maintenance***REMOVED*** service profile with backup flags, but it is manually triggered and no restore has been tested. The only copy of the data is the Docker volume. No backup-and-restore drill has been completed (***REMOVED***tmp-restore-drill.cjs***REMOVED*** is in the untracked working tree, suggesting it was written but its result was not committed).

### H5 · ***REMOVED***security/page.tsx***REMOVED*** still contains unimplemented claims
One of the six security pillars still states: *"24/7 security monitoring with automated threat detection. Incident response team available within 15 minutes."* This is fabricated. It was not removed in the previous corrective pass that fixed the other five. The email ***REMOVED***security@deepseaguardian.org***REMOVED*** presumably does not exist either.

---

## §3 — Medium Priority (should fix before sustained public access)

### M1 · ***REMOVED***sensor_readings***REMOVED*** schema drift between seed.ts and backend
The seed script (***REMOVED***frontend/scripts/seed.ts***REMOVED***) creates ***REMOVED***sensor_readings***REMOVED*** with 6 columns. The backend's ***REMOVED***db/index.ts***REMOVED*** migration adds 20***REMOVED*** columns via ***REMOVED***ALTER TABLE ADD COLUMN***REMOVED***. The seed script will fail or create an incomplete schema if run against a fresh database, since it does not include the provenance columns (***REMOVED***source_origin***REMOVED***, ***REMOVED***acquisition_mode***REMOVED***, ***REMOVED***source***REMOVED***, ***REMOVED***device_id***REMOVED***, ***REMOVED***reading_id***REMOVED***, etc.). This creates a schema mismatch risk in development setup.

### M2 · ***REMOVED***PUT /api/auth/profile***REMOVED*** delegates to PATCH by mutating ***REMOVED***req.method***REMOVED***
***REMOVED***auth.ts:***REMOVED*** contains ***REMOVED***router.put("/profile", (req, res, next) => { (req as any).method = "PATCH"; (router as any).handle(req, res, next); })***REMOVED***. Mutating ***REMOVED***req.method***REMOVED*** and calling ***REMOVED***router.handle()***REMOVED*** directly is fragile and relies on internal Express routing behaviour. It should be a proper route handler calling the shared logic function.

### M3 · ***REMOVED***GET /api/sensors/live***REMOVED*** (legacy SSE) is not rate-limited or capped
The legacy ***REMOVED***/api/sensors/live***REMOVED*** route runs a ***REMOVED***setInterval***REMOVED*** polling loop and is exempt from the SSE connection cap that was added to ***REMOVED***/api/sensors/stream***REMOVED***. It also has no authentication. A client can open many connections to it without hitting any limit.

### M4 · Comments in source code are in Hindi (Hinglish)
Production code in ***REMOVED***mlWorker.ts***REMOVED***, ***REMOVED***predict_server.py***REMOVED***, ***REMOVED***sensors.ts***REMOVED*** and others contains comments like *"Ye ek long-running Python process hai"*, *"Har /api/sensors/predict request par"*, *"Ye Node.js module ek long-lived Python process maintain karta hai"*. This is cosmetic but signals developer-only code that hasn't been reviewed for external distribution.

### M5 · Seeded demo rows are not visually distinguished from live data
***REMOVED***/dashboard***REMOVED***, ***REMOVED***/map***REMOVED***, ***REMOVED***/pollution***REMOVED***, ***REMOVED***/species***REMOVED*** show counts and records from seed data without any provenance badge. A user cannot tell whether the data they see is a real reading or a demo row. This is documented in ***REMOVED***FEATURE_TRUTH_MATRIX.md §4***REMOVED*** as an open recommendation. It has not been implemented.

### M6 · ***REMOVED***password_changed_at***REMOVED*** off-by-one seconds hack
***REMOVED***auth.ts:change-password***REMOVED*** sets ***REMOVED***password_changed_at = new Date(Date.now() - 1000)***REMOVED*** (one second in the past) to ensure the new token's ***REMOVED***iat >= password_changed_at***REMOVED***. This is a timing workaround for a protocol edge case. It means there is a 1-second window after a password change where the old token is still technically valid. Correct fix: generate the new token first, then set ***REMOVED***password_changed_at***REMOVED*** to that token's ***REMOVED***iat***REMOVED***.

### M7 · No CSRF protection
Cookies are ***REMOVED***SameSite=Lax***REMOVED***, which protects against cross-site form submissions but not against cross-origin requests that the browser treats as "same-site" (same registrable domain). There is no CSRF token on any state-mutating endpoint. For the reference topology (single domain, no subdomain sharing) ***REMOVED***SameSite=Lax***REMOVED*** is adequate protection, but it is worth documenting explicitly.

---

## §4 — ML / Science Limitations (must be communicated clearly to any user)

These are not bugs to fix — they are the actual properties of the system. They need to be visible to any pilot participant.

| Model | Actual state |
|---|---|
| Anomaly (Isolation Forest, synthetic) | P 0.811 / R 0.702 / F1 0.752 on its own synthetic test set. Upper bound on real-world performance, not a measure of it. 29.8% false-negative rate — roughly 3 in 10 synthetic spill profiles are missed. |
| Anomaly (Coastal, NOAA NERRS) | P 0.977 / R 0.630 on 3,835 NOAA rows ***REMOVED*** 400 synthetic anomaly profiles. Better data, but 37% FNR and benchmarked against synthetic anomalies. Valid only for 3 specific NOAA stations. |
| Species classifier (MobileNetV3) | 72.6% validation accuracy on catalogue photos. F1 for "Fish" (most common real-world label) is 0.539. No "unknown" class — any organism outside 23 classes gets a confident wrong answer. |
| Severity projection (Ridge) | Explicitly labelled "Illustrative". No physics. ***REMOVED***notAPhysicalForecast: true***REMOVED*** in the API response. This is correctly implemented. |

---

## §5 — What is genuinely well-done

It is worth being explicit about what works, because the gap to production-ready is real work, not a superficial polish pass.

**Security architecture is solid.** The JWT implementation (constant-time comparison, mandatory ***REMOVED***exp***REMOVED***, ***REMOVED***alg***REMOVED*** pin, ***REMOVED***id***REMOVED***/***REMOVED***role***REMOVED*** type checks), the device-to-sensor binding (***REMOVED***SENSOR_SCOPE_DENIED***REMOVED***), the three-factor test bypass gate, the ***REMOVED***assertSafeProductionAuth()***REMOVED*** startup guard, and the ***REMOVED***httpErrors.ts***REMOVED*** pattern are all correct implementations of standard security controls. The auth bypass that existed in ***REMOVED***settings.ts***REMOVED*** is genuinely fixed.

**Test suite is extensive and reliable.** 32 test suites, 169***REMOVED*** tests, all passing. The E2E test drives the full ingest → ML → alert → dispatch → inspection → incident report pipeline. The test isolation (per-worker ***REMOVED***mkdtempSync***REMOVED***, PostgreSQL schema isolation) is correct. The flakiness bugs that caused the pipeline E2E to fail intermittently are fixed.

**Data provenance is honest.** Every data surface has been classified (LIVE / HISTORICAL / SIMULATED / SYNTHETIC / SEEDED). The ***REMOVED***source_type***REMOVED*** column on ***REMOVED***inspection_evidence***REMOVED***, the ***REMOVED***simulation: true***REMOVED*** flag on SSE events, the ***REMOVED***notAPhysicalForecast: true***REMOVED*** on the forecast API, and the synthetic-validation banners on the ML metric panels are all real and correct.

**Database layer is solid.** The PostgreSQL/SQLite dual-driver adapter is clean. ACID transactions are used correctly for the idempotency and nonce paths. The schema migration approach (additive ***REMOVED***ALTER TABLE ADD COLUMN***REMOVED*** with error suppression) is pragmatic and works. The idempotency (***REMOVED***ingestion_records***REMOVED***) and replay protection (***REMOVED***device_nonces***REMOVED***) are implemented and tested.

**Observability is production-grade.** Structured logging, Prometheus metrics, distributed tracing (W3C ***REMOVED***traceparent***REMOVED***), correlation IDs, Grafana dashboards, and alert rules are all present. This is more observability than many production services have.

**Frontend build is clean.** TypeScript passes, ESLint passes, ***REMOVED***next build***REMOVED*** succeeds, and the accessibility audit passes on 17/17 routes with 0 violations after the authenticated-page fix.

---

## §6 — Summary Score

| Area | Status |
|---|---|
| Core security (auth, tokens, injection) | ✅ Sound |
| Credential hygiene | ⚠️ Leaked credential in remote history |
| Session management | ⚠️ No server-side logout revocation |
| Input validation | ✅ Zod on all endpoints |
| Error handling | ✅ No internal leakage |
| Test coverage | ✅ Extensive, reliable |
| Database (schema, transactions) | ✅ Correct |
| ML truthfulness | ✅ Honest labelling |
| ML field performance | ❌ Unmeasured (synthetic only) |
| Deployment (Docker config) | ✅ Config valid, ⚠️ runtime unverified |
| Data retention | ❌ Unbounded growth |
| Password reset flow | ❌ Mock, non-functional |
| Working tree state | ⚠️ 76 uncommitted items |
| Horizontal scaling | ❌ Not supported (by design for prototype) |
| Hardware validation | ❌ No evidence |

**Production-ready verdict: NO.**  
Prototype-ready with honest labelling: **YES.**  
Closable gap: **YES** — the blockers are specific, documented, and most have the fix already written.
