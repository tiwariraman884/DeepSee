# STABILIZATION REPORT

What was changed, why, and what remains broken. Every claim below is backed by a
command result recorded in the companion reports.

| Field | Value |
|---|---|
| Branch / HEAD at start | ***REMOVED***main***REMOVED*** / ***REMOVED***c7b6b96***REMOVED*** (dirty working tree) |
| HEAD at end | ***REMOVED***c2b1315***REMOVED*** — a concurrent commit landed mid-pass (see §6) |
| Commits made by this pass | **none** — all changes are uncommitted, for your review |
| Backend typecheck | ***REMOVED***tsc --noEmit***REMOVED*** → exit 0 |
| Backend tests | see FINAL_RELEASE_REPORT.md for the executed numbers |
| Frontend typecheck | ***REMOVED***tsc --noEmit***REMOVED*** → exit 0 |
| Frontend lint | ***REMOVED***next lint***REMOVED*** → no warnings |
| Frontend build | ***REMOVED***next build***REMOVED*** → compiled successfully |

---

## 1. Starting condition

The brief assumed a clean repository. It was not clean:

- **13 files were already modified and uncommitted** before this pass began.
  Several named issues (analytics ***REMOVED***count.count***REMOVED***, ingress fail-closed, fabricated
  frontend identity, Docker ***REMOVED***WORKDIR***REMOVED***) had *already been fixed* in that
  uncommitted work. Those were **verified**, not re-implemented.
- Because the tree was dirty, the leaked credential in Git history was **one
  commit away from the tip**. That has not changed and remains a HIGH risk.

This distinction matters: the pass was mostly *verification and completion*, not
greenfield remediation.

---

## 2. Stage 1 — Critical security and runtime

| # | Issue | Action | Evidence |
|---|---|---|---|
| 1 | Credential in Git history | Confirmed in 3 commits by boolean scan; ***REMOVED***CREDENTIAL_ROTATION.md***REMOVED*** documents rotation; **history not rewritten** | ISSUE_VERIFICATION §2.1 |
| 2 | Fabricated admin identity | Removed from ***REMOVED***settings.ts***REMOVED*** (backend **and** its default profile) and ***REMOVED***settings/page.tsx***REMOVED*** | SECURITY_VERIFICATION §3 |
| 3 | Docker interpreter | ***REMOVED***/usr/local/bin/python***REMOVED*** → ***REMOVED***/usr/bin/python3***REMOVED***, build-time assertion, runtime validation in ***REMOVED***lib/python.ts***REMOVED*** | DEPLOYMENT_VERIFICATION §2 |
| 4 | Analytics ***REMOVED***count.count***REMOVED*** | Already fixed; regression test re-run and passing | ISSUE_VERIFICATION §2.4 |
| 5 | Misleading ingest success | Already fixed (***REMOVED***503 INGEST_UNAVAILABLE***REMOVED***); regression test re-run | ISSUE_VERIFICATION §2.5 |

**Beyond the brief, one serious authorisation defect was found:** ***REMOVED***/api/settings***REMOVED***
returned the administrator's identity and settings to any authenticated user
without a settings row, and accepted a cookie whose signature was never checked.
See ***REMOVED***SECURITY_VERIFICATION.md §3***REMOVED***.

---

## 3. Stage 2 — Deployment

| Change | File |
|---|---|
| Readiness (***REMOVED***/api/ready***REMOVED***) and honest liveness (***REMOVED***/api/health***REMOVED***) with real DB ***REMOVED*** model checks | ***REMOVED***backend/src/app.ts***REMOVED*** |
| Health check targets ***REMOVED***/api/ready***REMOVED*** with a 90s start period | ***REMOVED***docker-compose.yml***REMOVED***, ***REMOVED***backend/Dockerfile***REMOVED*** |
| ***REMOVED***DEEPSEA_DATA_DIR=/app/.data***REMOVED*** pinned to the named volume | ***REMOVED***docker-compose.yml***REMOVED*** |
| ***REMOVED***depends_on: condition: service_healthy***REMOVED*** | ***REMOVED***docker-compose.yml***REMOVED*** |
| ***REMOVED***.env.example***REMOVED*** no longer copied into the image | ***REMOVED***backend/Dockerfile***REMOVED*** |
| Pinned Python deps, no unpinned fallback | ***REMOVED***ml/requirements.txt***REMOVED***, ***REMOVED***backend/Dockerfile***REMOVED*** |
| ML artifact verification script | ***REMOVED***ml/verify_artifacts.py***REMOVED*** |
| SSE connection cap | ***REMOVED***sseManager.ts***REMOVED***, ***REMOVED***routes/sensors.ts***REMOVED*** |

**Not verified:** image build and container start — the Docker daemon was not
available (***REMOVED***docker info***REMOVED*** → ***REMOVED***error during connect***REMOVED***). ***REMOVED***docker compose config***REMOVED***
validates and renders correctly.

---

## 4. Stage 3 — Data integrity and UI honesty

Four fabricated surfaces corrected:

| Surface | Before | After |
|---|---|---|
| ***REMOVED***/status***REMOVED*** | 8 invented services, invented uptime percentages, invented incidents | live ***REMOVED***/api/ready***REMOVED*** ***REMOVED*** ***REMOVED***/api/health***REMOVED***; no uptime percentage |
| ***REMOVED***/security***REMOVED*** | SOC 2, TLS 1.3/AES-256, MFA, SAML/OAuth, 99.9% SLA, "Super Admin" | the controls that actually exist |
| ***REMOVED***/faq***REMOVED*** | 94%/87% accuracy, GDPR, Sentinel-2 ingestion, pricing, office locations | reproducible figures ***REMOVED*** explicit non-claims |
| ***REMOVED***/system-intelligence***REMOVED*** species panel | number with no limitation | "PUBLIC IMAGE DATASET — NOT FIELD PERFORMANCE" ***REMOVED*** caveats |

Two relabelled:

| Surface | Before | After |
|---|---|---|
| Forecast card | "Pollution Spread Forecast" | "Illustrative Severity Projection" ***REMOVED*** inline disclosure |
| Forecast API | bare model output | ***REMOVED***kind: "illustrative_projection"***REMOVED***, ***REMOVED***notAPhysicalForecast***REMOVED***, ***REMOVED***inputsUsed***REMOVED***, ***REMOVED***inputsNotUsed***REMOVED*** |

Verified already-honest (unchanged): drone inspection ***REMOVED***SIMULATED***REMOVED*** labels,
***REMOVED***inspection_evidence.source_type***REMOVED***, sensor ***REMOVED***source***REMOVED*** provenance, anomaly
synthetic-validation banner, ML-failure "unavailable" state.

The visual design system was not modified — only strings, one new notice block,
and one page that fetched live data instead of literals.

---

## 5. Stage 4 — Backend security

| Fix | File |
|---|---|
| Constant-time HMAC comparison | ***REMOVED***authMiddleware.ts***REMOVED*** |
| ***REMOVED***exp***REMOVED*** now mandatory; ***REMOVED***alg***REMOVED*** must be HS256; ***REMOVED***id***REMOVED***/***REMOVED***role***REMOVED*** must be strings | ***REMOVED***authMiddleware.ts***REMOVED*** |
| API-key path fails closed when ***REMOVED***API_KEY***REMOVED*** is unset | ***REMOVED***authMiddleware.ts***REMOVED*** |
| Profile updates validated (strict, no ***REMOVED***role***REMOVED***) | ***REMOVED***validation.ts***REMOVED***, ***REMOVED***routes/auth.ts***REMOVED*** |
| Devices bound to one sensor id (***REMOVED***403 SENSOR_SCOPE_DENIED***REMOVED***) | ***REMOVED***deviceAuth.ts***REMOVED***, ***REMOVED***routes/sensors.ts***REMOVED*** |
| Internal ***REMOVED***err.message***REMOVED*** removed from 26 responses | ***REMOVED***lib/httpErrors.ts***REMOVED*** ***REMOVED*** all routes |
| ***REMOVED***trust proxy***REMOVED*** explicit via ***REMOVED***TRUST_PROXY***REMOVED*** | ***REMOVED***app.ts***REMOVED*** |
| Subprocess ***REMOVED*** ML timeouts | ***REMOVED***routes/pollution.ts***REMOVED***, ***REMOVED***mlWorker.ts***REMOVED*** |
| 28 new regression tests | ***REMOVED***__tests__/security.test.ts***REMOVED*** |

**Production bug found while testing:** the drone dispatcher linked an inspection
to whichever *unresolved alert shared the sensor name*, so an inspection could
attach to a previous incident. It now creates and links its own alert by id
(***REMOVED***droneDispatcher.ts***REMOVED***).

---

## 6. Stage 5 — ML and science

- Metrics **reproduced exactly** (P 0.811, R 0.702, F1 0.752, FPR 0.041,
  FNR 0.298; matrix 351/82/149/1918).
- Dataset provenance confirmed **synthetic** (***REMOVED***generate_dataset.py***REMOVED*** uses
  ***REMOVED***random.uniform***REMOVED***, unseeded).
- Species label map verified **23/23 consistent** against the ***REMOVED***.pt***REMOVED*** checkpoint.
- ***REMOVED***ml/verify_artifacts.py***REMOVED*** added: loads the model, checks feature order, runs a
  smoke prediction, prints provenance → **PASS**.
- Limitations ***REMOVED*** real-data roadmap: ***REMOVED***ML_LIMITATIONS_AND_ROADMAP.md***REMOVED***.
- No dataset, metric or confidence score was manufactured.

---

## 7. Stage 6 — Testing

Fixes to the test infrastructure itself:

| Defect | Fix |
|---|---|
| Pipeline E2E flaky (guard cleared before quiescence) | drain-then-settle loop; sensor-scoped counts |
| Orphaned ***REMOVED***DIAG***REMOVED*** debug write in a shipped test | removed |
| ***REMOVED***rateLimit.ts***REMOVED*** module-level ***REMOVED***setInterval***REMOVED*** never ***REMOVED***unref***REMOVED***'d | ***REMOVED***unref()***REMOVED*** |
| ***REMOVED***mlWorker.stop()***REMOVED*** left two pipe sockets open (***REMOVED***unref***REMOVED*** ≠ ***REMOVED***destroy***REMOVED***) | ***REMOVED***destroy()***REMOVED*** on stdin/stdout/stderr |
| ***REMOVED***speciesWorker.stop()***REMOVED*** same, plus a 17s-late model load | same teardown fix |
| ***REMOVED***esbuild-jest***REMOVED*** routed any file containing ***REMOVED***ock(***REMOVED*** (incl. ***REMOVED***lock(***REMOVED***) through Babel, whose ***REMOVED***oo_****REMOVED*** output esbuild could not parse — intermittent suite transformation failures | ***REMOVED***scripts/patch-esbuild-jest.js***REMOVED***, run from ***REMOVED***postinstall***REMOVED*** |
| ML restart dropped the start promise (possible double Python spawn) | restart tracked in ***REMOVED***startPromise***REMOVED*** |
| Demo test raced the async dispatch (202 before the guard arms) | waits for the guard, with a specific failure message |
| USB camera test relied on a 5s default timeout | explicit 30s budget |
| Accessibility audit fetched protected routes anonymously → audited the login page and printed ✅ | ***REMOVED***a11y-audit.mjs***REMOVED*** signs in (password or minted AUTH_SECRET token), fails on redirect, fails when no session |
| No full-workflow test | ***REMOVED***__tests__/e2e.test.ts***REMOVED*** drives ingest → persistence → inference → alert → dispatch → simulated inspection → incident report |

**A concurrent commit landed mid-pass** (***REMOVED***c2b1315***REMOVED***, Vercel services work). It did
not overwrite the backend security, deployment, or test changes (verified by
grep), but it is the reason HEAD moved. Nothing was rebased or discarded.

---

## 8. What is still broken or unverified

| Item | Status |
|---|---|
| Credential in Git history | **OPEN — rotate, then decide on purge** |
| Replay protection / ingestion idempotency | **NOT IMPLEMENTED** (documented) |
| Docker build ***REMOVED*** container start | **NOT EXECUTED** (no daemon) |
| Vercel end-to-end workflow | **NOT TESTED — do not claim** |
| Real hardware validation | **NO EVIDENCE** |
| Real-world ML performance | **NOT MEASURED** |
| A11y audit on authenticated pages | Requires a running server ***REMOVED*** session; see FINAL_RELEASE_REPORT |
| Seeded rows not visually distinguished as demo data | **OPEN** (recommendation in FEATURE_TRUTH_MATRIX §4) |

---

## 9. Change inventory

New files:

***REMOVED******REMOVED******REMOVED***
backend/src/lib/httpErrors.ts
backend/src/__tests__/security.test.ts
backend/src/__tests__/e2e.test.ts
backend/scripts/patch-esbuild-jest.js
ml/verify_artifacts.py
docs/audit/*.md
***REMOVED******REMOVED******REMOVED***

Modified (representative): ***REMOVED***app.ts***REMOVED***, ***REMOVED***authMiddleware.ts***REMOVED***, ***REMOVED***deviceAuth.ts***REMOVED***,
***REMOVED***mlWorker.ts***REMOVED***, ***REMOVED***speciesWorker.ts***REMOVED***, ***REMOVED***rateLimit.ts***REMOVED***, ***REMOVED***sseManager.ts***REMOVED***,
***REMOVED***droneDispatcher.ts***REMOVED***, ***REMOVED***sensorConsumer.ts***REMOVED***, ***REMOVED***validation.ts***REMOVED***,
***REMOVED***routes/{auth,settings,sensors,pollution}.ts***REMOVED***, ***REMOVED***Dockerfile***REMOVED***, ***REMOVED***docker-compose.yml***REMOVED***,
***REMOVED***ml/requirements.txt***REMOVED***, ***REMOVED***tsconfig.json***REMOVED***, ***REMOVED***package.json***REMOVED***, ***REMOVED***status/page.tsx***REMOVED***,
***REMOVED***security/page.tsx***REMOVED***, ***REMOVED***faq/page.tsx***REMOVED***, ***REMOVED***settings/page.tsx***REMOVED***,
***REMOVED***system-intelligence/page.tsx***REMOVED***, ***REMOVED***PollutionForecastEnhanced.tsx***REMOVED***,
***REMOVED***a11y-audit.mjs***REMOVED***, and four test files.

No file was deleted. No history was rewritten. No user change was reverted.
