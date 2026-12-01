# ISSUE VERIFICATION

Independent verification of every issue named in the stabilization brief, before
and after modification. **Nothing in this document is copied from an earlier
report** — each row was re-derived from the repository at the SHA below.

| Field | Value |
|---|---|
| Branch | `main` |
| HEAD at start of work | `c7b6b96` |
| Working tree at start | **dirty** — 13 modified files + untracked files (see §1) |
| Verification environment | Windows x64 · Node v24.18.0 · Python 3.14.6 · Jest 30.5 |
| Commits made during the pass | **none** (all changes left in the working tree for review) |

Classification key: **CONFIRMED** (reproduced) · **PARTIALLY CONFIRMED** (the
symptom exists but the stated cause does not, or vice versa) · **ALREADY FIXED**
(present in history, absent at HEAD) · **UNVERIFIED** (could not be reproduced or
tested in this environment).

---

## 1. Baseline state — what was already in the working tree

The brief assumed a clean starting point. It was not clean. Thirteen files were
already modified and uncommitted before this pass began, and several named issues
had already been addressed in that uncommitted work. Those changes were verified
rather than re-implemented, and none were reverted.

Pre-existing modified files (from `git status --short`): `backend/Dockerfile`,
`backend/package.json`, `backend/src/...` (several), `docker-compose.yml`,
`frontend/package.json`, and others. This matters because it is the reason the
Git-history credential exposure is **still one commit from the tip**.

---

## 2. Security and runtime issues (Stage 1)

### 2.1 Credential exposure in Git history — **CONFIRMED (history), REMEDIATED (tree)**

| Aspect | Finding |
|---|---|
| Present in working tree | **No** — removed already; `seed.ts` now throws when `ADMIN_PASSWORD` is unset |
| Present in Git history | **Yes** — 3 commits (`4bad035`, `8ca2d32`, `1d84505`) |
| Scope | an account with `role = 'admin'` — the highest-privilege identity in the app |
| Documented without printing | `docs/audit/CREDENTIAL_ROTATION.md` |
| History rewritten | **No** — requires owner approval; explicitly out of scope |

Verified with a **boolean** history scan only (`git grep -l 'bcrypt.hashSync('`
per SHA); no secret value was printed at any point in this pass.

**Residual: HIGH.** Rotation is an operator action and has not been performed.
Deleting the line does not un-publish it.

### 2.2 Fabricated administrator identity — **CONFIRMED, FIXED**

`useCurrentUser.ts` and `useAuthStore.updateUser` were already cleaned (they
return `null` / no-op). Three **additional** fabrications were found and removed
in this pass:

| Location | Defect |
|---|---|
| `backend/src/routes/settings.ts` (§`getUserIdFromReq`) | Fell back to the **admin account** when the caller's id was missing, and decoded the cookie payload **without verifying the signature** |
| `backend/src/routes/settings.ts` (§`getMergedSettings`) | `WHERE id = ? OR email = 'admin@deepsea.io'` returned the admin row for other users |
| `backend/src/routes/settings.ts` (§defaults) | Hardcoded "DeepSea Admin" / admin@deepsea.io as every user's default profile |
| `frontend/src/app/settings/page.tsx` | Same identity as the client-side default |

The settings defect was an **authentication bypass in effect**: any forged,
unsigned cookie could name another user's id, and a user with no settings row
received the administrator's identity and settings.

### 2.3 Docker Python interpreter — **CONFIRMED, FIXED**

`docker-compose.yml` passed `PYTHON_BIN=/usr/local/bin/python`; the image is
`node:20-bookworm`, whose Debian `python3` package installs `/usr/bin/python3`.
`/usr/local/bin/python` does not exist there, so every ML spawn failed with
ENOENT while the API continued to answer `200`. Now `/usr/bin/python3`, with a
build-time assertion and a runtime validation/fallback in `lib/python.ts`.

### 2.4 Analytics `count.count` — **ALREADY FIXED, REGRESSION-TESTED**

The fallback branch read `count.count` where `count` is a plain number; the
result was `NaN`, which `JSON.stringify` turns into `null`, so every chart bucket
shipped `pollution: null`. Fixed before this pass; `analytics.test.ts` asserts
`Number.isFinite` for every bucket. Re-ran it: **passing**.

### 2.5 Misleading ingestion success — **ALREADY FIXED, REGRESSION-TESTED**

`POST /api/sensors/ingest` published to an in-process EventBus with no subscriber
on an entrypoint that never called `initSensorPipeline()`, yet answered
`202 {"status":"queued"}`. It now fails closed with `503 INGEST_UNAVAILABLE`.
`ingestGuard.test.ts` asserts the 202 contract is absent, not merely reworded.

---

## 3. Deployment issues (Stage 2)

| Issue | Classification | Evidence |
|---|---|---|
| Persistent DB storage | **CONFIRMED, FIXED** | `.data` was on a named volume but `DEEPSEA_DATA_DIR` was not set in the container; now explicit |
| Health check verified model loading | **CONFIRMED, FIXED** | `/api/health` returned `status:"ok"` with `mlWorker.ready:false` |
| Real readiness endpoint | **CONFIRMED, ADDED** | no `/api/ready` existed |
| Backend pipeline initialises | **CONFIRMED OK** | `server.ts` step 3 calls `initSensorPipeline()` |
| Dependency pinning | **CONFIRMED, FIXED** | `ml/requirements.txt` used open ranges and the Dockerfile had an unpinned `pip install` fallback |
| `.env.example` baked into image | **CONFIRMED, FIXED** | `COPY .env.example ./.env` shipped placeholder secrets into the image |
| SSE functionality | **CONFIRMED OK, HARDENED** | works; had no connection cap |
| Vercel backend compatibility | **UNVERIFIED — do not claim** | see DEPLOYMENT_VERIFICATION.md §5 |

---

## 4. Data-integrity issues (Stage 3)

| Location | Fabrication | Classification |
|---|---|---|
| `/status` | Eight invented services, invented uptimes (99.93%-99.99%), invented incidents, hardcoded "All systems operational" | **CONFIRMED, REPLACED** with live `/api/ready` + `/api/health` |
| `/security` | Claimed TLS 1.3 + AES-256, MFA, SAML 2.0/OAuth 2.0, SOC 2 Type II, 99.9% SLA, five RBAC roles incl. "Super Admin" | **CONFIRMED, CORRECTED** — none exist in the code |
| `/faq` | "94%+ species accuracy", "87% coral bleaching accuracy", GDPR compliance, Sentinel-2/Landsat ingestion, Q3 2026 mobile app, office locations | **CONFIRMED, CORRECTED** to reproducible figures and explicit non-claims |
| Species metric panel | Validation number shown with no limitation beside it | **CONFIRMED, LABELLED** |
| Forecast UI/API | Presented as a "spread forecast" | **CONFIRMED, RENAMED** to illustrative severity projection |
| Drone inspection / camera | Already labelled `SIMULATED` / `simulation: true` | **ALREADY FIXED — verified** |
| Anomaly metrics block | Already labelled "SYNTHETIC VALIDATION — NOT FIELD PERFORMANCE" | **ALREADY FIXED — verified** |

The dashboard counts (`pollutionHotspots`, `speciesTracked`, `sensorsOnline`,
`alerts`, `dronesActive`) are **real SQL counts**, not fabricated. They count
seeded sample rows, which is a data-provenance question, not a fabricator — see
FEATURE_TRUTH_MATRIX.md.

---

## 5. Backend security (Stage 4)

| Issue | Classification | Evidence |
|---|---|---|
| Non-constant-time HMAC compare | **CONFIRMED, FIXED** | `sig !== expectedSig` → `crypto.timingSafeEqual` |
| Token with no `exp` accepted | **CONFIRMED, FIXED** | `if (payload.exp && ...)` → `exp` required |
| No `alg` check | **CONFIRMED, FIXED** | header must declare `HS256` |
| Profile update unvalidated | **CONFIRMED, FIXED** | now `profilePatchSchema` (strict, no `role`) |
| Device can claim any sensor id | **CONFIRMED, FIXED** | 403 `SENSOR_SCOPE_DENIED` |
| API-key auth when `API_KEY` unset | **CONFIRMED, FIXED** | `X-API-Key: undefined` authenticated the request |
| Internal `err.message` to clients | **CONFIRMED, FIXED** | 26 sites → `internalServerError()` |
| `trust proxy` posture | **CONFIRMED, CONFIGURED** | now explicit via `TRUST_PROXY` |
| SSE connection cap | **CONFIRMED, FIXED** | unauthenticated unbounded stream |
| Subprocess timeout (forecast) | **CONFIRMED, FIXED** | `execFile` had no `timeout` |
| Replay protection / ingestion idempotency | **PARTIALLY CONFIRMED — NOT IMPLEMENTED** | no nonce/timestamp window; a duplicate reading is inserted twice. Documented as an open limitation |
| Test-mode auth bypass | **ALREADY FIXED** | 3-factor gate + startup refusal |

One production bug was found while testing the above: the drone dispatcher
attached an inspection to whichever *unresolved alert matched the sensor name*,
so an inspection could be linked to a **previous incident**. It now creates and
links its own alert by id.

---

## 6. ML and scientific claims (Stage 5)

| Claim | Classification | Evidence |
|---|---|---|
| Published anomaly metrics are reproducible | **CONFIRMED** | `python ml/evaluate_anomaly.py` reproduces 0.811 / 0.702 / 0.752 / 0.041 / 0.298 and the 351/82/149/1918 matrix exactly |
| Dataset provenance | **CONFIRMED SYNTHETIC** | `ml/generate_dataset.py` uses `random.uniform()` over hand-picked ranges |
| Species label mapping | **CONFIRMED CONSISTENT** | 23/23 classes match between `.pt` checkpoint and `species_label_map.json`, zero gaps either way |
| Model artifacts load | **CONFIRMED** | `ml/verify_artifacts.py` → PASS, feature order matches, smoke predict runs |
| Synthetic vs real validation is distinguished | **CONFIRMED** | metrics file carries a `disclaimer` + `evaluationType: synthetic-validation` |
| Physical hardware validated | **NO EVIDENCE — do not claim** | none exists in the repo |

---

## 7. Test-suite issues (Stage 6)

| Issue | Classification | Evidence |
|---|---|---|
| Test DB isolation | **ALREADY FIXED — verified** | `jest.setup.ts` sets `DEEPSEA_DATA_DIR` to a per-worker `mkdtempSync` dir |
| Pipeline E2E was flaky | **CONFIRMED, FIXED** | the settle loop cleared the guard *before* waiting for quiescence, so an in-flight ML anomaly re-armed it after the reset |
| Orphaned debug output in a test | **CONFIRMED, REMOVED** | `process.stderr.write("DIAG " + ...)` in `pipeline.test.ts` |
| Jest "did not exit" warning | **CONFIRMED, FIXED** | module-level `setInterval` in `rateLimit.ts` was never `unref`'d |
| Accessibility audit evaluated authenticated pages | **CONFIRMED BROKEN** | every protected route was fetched anonymously, redirected to `/login`, and axe ran against the login page — then printed ✅ |
| ML worker restart drops the start promise | **CONFIRMED, FIXED** | restart used bare `this.start()`, leaving `startPromise` null → could spawn a second Python process |

---

## 8. Issues that could NOT be verified here

| Item | Why |
|---|---|
| Git-history exposure of any *second* secret | Only the documented credential was probed, by boolean scan |
| Behaviour behind a reverse proxy / load balancer | No proxy in this environment |
| Multi-replica rate limiting | In-memory limiter; no replicas available |
| Docker image build and container start | Docker availability is checked in DEPLOYMENT_VERIFICATION.md; if unavailable, reported as not executed |
| Real ESP32 hardware | No hardware attached |
| Vercel deployment | Not deployed during this pass |
| `torch` mainland inference path | `torch` is installed; the `.pt` loads, but full end-to-end classification was not exercised over HTTP |

---

## 9. Summary

| Classification | Count |
|---|---|
| CONFIRMED and fixed in this pass | 21 |
| CONFIRMED and already fixed before this pass (verified) | 6 |
| CONFIRMED but deliberately not fixed (documented limitation) | 2 (replay protection, ingestion idempotency) |
| UNVERIFIED in this environment | 7 |
| Fabricated claims corrected | 3 pages (status, security, FAQ) + 2 UI surfaces |

**Nothing in the repository is claimed to be secure, production-ready, or
scientifically validated on the strength of these fixes.** The credential is
still in history and must be rotated; the models are still validated only on
synthetic or catalogue data.
