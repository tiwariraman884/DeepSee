# STABILIZATION REPORT

What was changed, why, and what remains broken. Every claim below is backed by a
command result recorded in the companion reports.

| Field | Value |
|---|---|
| Branch / HEAD at start | `main` / `c7b6b96` (dirty working tree) |
| HEAD at end | `c2b1315` — a concurrent commit landed mid-pass (see §6) |
| Commits made by this pass | **none** — all changes are uncommitted, for your review |
| Backend typecheck | `tsc --noEmit` → exit 0 |
| Backend tests | see FINAL_RELEASE_REPORT.md for the executed numbers |
| Frontend typecheck | `tsc --noEmit` → exit 0 |
| Frontend lint | `next lint` → no warnings |
| Frontend build | `next build` → compiled successfully |

---

## 1. Starting condition

The brief assumed a clean repository. It was not clean:

- **13 files were already modified and uncommitted** before this pass began.
  Several named issues (analytics `count.count`, ingress fail-closed, fabricated
  frontend identity, Docker `WORKDIR`) had *already been fixed* in that
  uncommitted work. Those were **verified**, not re-implemented.
- Because the tree was dirty, the leaked credential in Git history was **one
  commit away from the tip**. That has not changed and remains a HIGH risk.

This distinction matters: the pass was mostly *verification and completion*, not
greenfield remediation.

---

## 2. Stage 1 — Critical security and runtime

| # | Issue | Action | Evidence |
|---|---|---|---|
| 1 | Credential in Git history | Confirmed in 3 commits by boolean scan; `CREDENTIAL_ROTATION.md` documents rotation; **history not rewritten** | ISSUE_VERIFICATION §2.1 |
| 2 | Fabricated admin identity | Removed from `settings.ts` (backend **and** its default profile) and `settings/page.tsx` | SECURITY_VERIFICATION §3 |
| 3 | Docker interpreter | `/usr/local/bin/python` → `/usr/bin/python3`, build-time assertion, runtime validation in `lib/python.ts` | DEPLOYMENT_VERIFICATION §2 |
| 4 | Analytics `count.count` | Already fixed; regression test re-run and passing | ISSUE_VERIFICATION §2.4 |
| 5 | Misleading ingest success | Already fixed (`503 INGEST_UNAVAILABLE`); regression test re-run | ISSUE_VERIFICATION §2.5 |

**Beyond the brief, one serious authorisation defect was found:** `/api/settings`
returned the administrator's identity and settings to any authenticated user
without a settings row, and accepted a cookie whose signature was never checked.
See `SECURITY_VERIFICATION.md §3`.

---

## 3. Stage 2 — Deployment

| Change | File |
|---|---|
| Readiness (`/api/ready`) and honest liveness (`/api/health`) with real DB + model checks | `backend/src/app.ts` |
| Health check targets `/api/ready` with a 90s start period | `docker-compose.yml`, `backend/Dockerfile` |
| `DEEPSEA_DATA_DIR=/app/.data` pinned to the named volume | `docker-compose.yml` |
| `depends_on: condition: service_healthy` | `docker-compose.yml` |
| `.env.example` no longer copied into the image | `backend/Dockerfile` |
| Pinned Python deps, no unpinned fallback | `ml/requirements.txt`, `backend/Dockerfile` |
| ML artifact verification script | `ml/verify_artifacts.py` |
| SSE connection cap | `sseManager.ts`, `routes/sensors.ts` |

**Not verified:** image build and container start — the Docker daemon was not
available (`docker info` → `error during connect`). `docker compose config`
validates and renders correctly.

---

## 4. Stage 3 — Data integrity and UI honesty

Four fabricated surfaces corrected:

| Surface | Before | After |
|---|---|---|
| `/status` | 8 invented services, invented uptime percentages, invented incidents | live `/api/ready` + `/api/health`; no uptime percentage |
| `/security` | SOC 2, TLS 1.3/AES-256, MFA, SAML/OAuth, 99.9% SLA, "Super Admin" | the controls that actually exist |
| `/faq` | 94%/87% accuracy, GDPR, Sentinel-2 ingestion, pricing, office locations | reproducible figures + explicit non-claims |
| `/system-intelligence` species panel | number with no limitation | "PUBLIC IMAGE DATASET — NOT FIELD PERFORMANCE" + caveats |

Two relabelled:

| Surface | Before | After |
|---|---|---|
| Forecast card | "Pollution Spread Forecast" | "Illustrative Severity Projection" + inline disclosure |
| Forecast API | bare model output | `kind: "illustrative_projection"`, `notAPhysicalForecast`, `inputsUsed`, `inputsNotUsed` |

Verified already-honest (unchanged): drone inspection `SIMULATED` labels,
`inspection_evidence.source_type`, sensor `source` provenance, anomaly
synthetic-validation banner, ML-failure "unavailable" state.

The visual design system was not modified — only strings, one new notice block,
and one page that fetched live data instead of literals.

---

## 5. Stage 4 — Backend security

| Fix | File |
|---|---|
| Constant-time HMAC comparison | `authMiddleware.ts` |
| `exp` now mandatory; `alg` must be HS256; `id`/`role` must be strings | `authMiddleware.ts` |
| API-key path fails closed when `API_KEY` is unset | `authMiddleware.ts` |
| Profile updates validated (strict, no `role`) | `validation.ts`, `routes/auth.ts` |
| Devices bound to one sensor id (`403 SENSOR_SCOPE_DENIED`) | `deviceAuth.ts`, `routes/sensors.ts` |
| Internal `err.message` removed from 26 responses | `lib/httpErrors.ts` + all routes |
| `trust proxy` explicit via `TRUST_PROXY` | `app.ts` |
| Subprocess + ML timeouts | `routes/pollution.ts`, `mlWorker.ts` |
| 28 new regression tests | `__tests__/security.test.ts` |

**Production bug found while testing:** the drone dispatcher linked an inspection
to whichever *unresolved alert shared the sensor name*, so an inspection could
attach to a previous incident. It now creates and links its own alert by id
(`droneDispatcher.ts`).

---

## 6. Stage 5 — ML and science

- Metrics **reproduced exactly** (P 0.811, R 0.702, F1 0.752, FPR 0.041,
  FNR 0.298; matrix 351/82/149/1918).
- Dataset provenance confirmed **synthetic** (`generate_dataset.py` uses
  `random.uniform`, unseeded).
- Species label map verified **23/23 consistent** against the `.pt` checkpoint.
- `ml/verify_artifacts.py` added: loads the model, checks feature order, runs a
  smoke prediction, prints provenance → **PASS**.
- Limitations + real-data roadmap: `ML_LIMITATIONS_AND_ROADMAP.md`.
- No dataset, metric or confidence score was manufactured.

---

## 7. Stage 6 — Testing

Fixes to the test infrastructure itself:

| Defect | Fix |
|---|---|
| Pipeline E2E flaky (guard cleared before quiescence) | drain-then-settle loop; sensor-scoped counts |
| Orphaned `DIAG` debug write in a shipped test | removed |
| `rateLimit.ts` module-level `setInterval` never `unref`'d | `unref()` |
| `mlWorker.stop()` left two pipe sockets open (`unref` ≠ `destroy`) | `destroy()` on stdin/stdout/stderr |
| `speciesWorker.stop()` same, plus a 17s-late model load | same teardown fix |
| `esbuild-jest` routed any file containing `ock(` (incl. `lock(`) through Babel, whose `oo_*` output esbuild could not parse — intermittent suite transformation failures | `scripts/patch-esbuild-jest.js`, run from `postinstall` |
| ML restart dropped the start promise (possible double Python spawn) | restart tracked in `startPromise` |
| Demo test raced the async dispatch (202 before the guard arms) | waits for the guard, with a specific failure message |
| USB camera test relied on a 5s default timeout | explicit 30s budget |
| Accessibility audit fetched protected routes anonymously → audited the login page and printed ✅ | `a11y-audit.mjs` signs in (password or minted AUTH_SECRET token), fails on redirect, fails when no session |
| No full-workflow test | `__tests__/e2e.test.ts` drives ingest → persistence → inference → alert → dispatch → simulated inspection → incident report |

**A concurrent commit landed mid-pass** (`c2b1315`, Vercel services work). It did
not overwrite the backend security, deployment, or test changes (verified by
grep), but it is the reason HEAD moved. Nothing was rebased or discarded.

---

## 8. What is still broken or unverified

| Item | Status |
|---|---|
| Credential in Git history | **OPEN — rotate, then decide on purge** |
| Replay protection / ingestion idempotency | **NOT IMPLEMENTED** (documented) |
| Docker build + container start | **NOT EXECUTED** (no daemon) |
| Vercel end-to-end workflow | **NOT TESTED — do not claim** |
| Real hardware validation | **NO EVIDENCE** |
| Real-world ML performance | **NOT MEASURED** |
| A11y audit on authenticated pages | Requires a running server + session; see FINAL_RELEASE_REPORT |
| Seeded rows not visually distinguished as demo data | **OPEN** (recommendation in FEATURE_TRUTH_MATRIX §4) |

---

## 9. Change inventory

New files:

```
backend/src/lib/httpErrors.ts
backend/src/__tests__/security.test.ts
backend/src/__tests__/e2e.test.ts
backend/scripts/patch-esbuild-jest.js
ml/verify_artifacts.py
docs/audit/*.md
```

Modified (representative): `app.ts`, `authMiddleware.ts`, `deviceAuth.ts`,
`mlWorker.ts`, `speciesWorker.ts`, `rateLimit.ts`, `sseManager.ts`,
`droneDispatcher.ts`, `sensorConsumer.ts`, `validation.ts`,
`routes/{auth,settings,sensors,pollution}.ts`, `Dockerfile`, `docker-compose.yml`,
`ml/requirements.txt`, `tsconfig.json`, `package.json`, `status/page.tsx`,
`security/page.tsx`, `faq/page.tsx`, `settings/page.tsx`,
`system-intelligence/page.tsx`, `PollutionForecastEnhanced.tsx`,
`a11y-audit.mjs`, and four test files.

No file was deleted. No history was rewritten. No user change was reverted.
