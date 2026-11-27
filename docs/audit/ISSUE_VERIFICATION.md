# ISSUE VERIFICATION

Independent verification of every issue named in the stabilization brief, before
and after modification. **Nothing in this document is copied from an earlier
report** — each row was re-derived from the repository at the SHA below.

| Field | Value |
|---|---|
| Branch | ***REMOVED***main***REMOVED*** |
| HEAD at start of work | ***REMOVED***c7b6b96***REMOVED*** |
| Working tree at start | **dirty** — 13 modified files ***REMOVED*** untracked files (see §1) |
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

Pre-existing modified files (from ***REMOVED***git status --short***REMOVED***): ***REMOVED***backend/Dockerfile***REMOVED***,
***REMOVED***backend/package.json***REMOVED***, ***REMOVED***backend/src/...***REMOVED*** (several), ***REMOVED***docker-compose.yml***REMOVED***,
***REMOVED***frontend/package.json***REMOVED***, and others. This matters because it is the reason the
Git-history credential exposure is **still one commit from the tip**.

---

## 2. Security and runtime issues (Stage 1)

### 2.1 Credential exposure in Git history — **CONFIRMED (history), REMEDIATED (tree)**

| Aspect | Finding |
|---|---|
| Present in working tree | **No** — removed already; ***REMOVED***seed.ts***REMOVED*** now throws when ***REMOVED***ADMIN_PASSWORD***REMOVED*** is unset |
| Present in Git history | **Yes** — 3 commits (***REMOVED***4bad035***REMOVED***, ***REMOVED***8ca2d32***REMOVED***, ***REMOVED***1d84505***REMOVED***) |
| Scope | an account with ***REMOVED***role = 'admin'***REMOVED*** — the highest-privilege identity in the app |
| Documented without printing | ***REMOVED***docs/audit/CREDENTIAL_ROTATION.md***REMOVED*** |
| History rewritten | **No** — requires owner approval; explicitly out of scope |

Verified with a **boolean** history scan only (***REMOVED***git grep -l 'bcrypt.hashSync('***REMOVED***
per SHA); no secret value was printed at any point in this pass.

**Residual: HIGH.** Rotation is an operator action and has not been performed.
Deleting the line does not un-publish it.

### 2.2 Fabricated administrator identity — **CONFIRMED, FIXED**

***REMOVED***useCurrentUser.ts***REMOVED*** and ***REMOVED***useAuthStore.updateUser***REMOVED*** were already cleaned (they
return ***REMOVED***null***REMOVED*** / no-op). Three **additional** fabrications were found and removed
in this pass:

| Location | Defect |
|---|---|
| ***REMOVED***backend/src/routes/settings.ts***REMOVED*** (§***REMOVED***getUserIdFromReq***REMOVED***) | Fell back to the **admin account** when the caller's id was missing, and decoded the cookie payload **without verifying the signature** |
| ***REMOVED***backend/src/routes/settings.ts***REMOVED*** (§***REMOVED***getMergedSettings***REMOVED***) | ***REMOVED***WHERE id = ? OR email = 'admin@deepsea.io'***REMOVED*** returned the admin row for other users |
| ***REMOVED***backend/src/routes/settings.ts***REMOVED*** (§defaults) | Hardcoded "DeepSea Admin" / admin@deepsea.io as every user's default profile |
| ***REMOVED***frontend/src/app/settings/page.tsx***REMOVED*** | Same identity as the client-side default |

The settings defect was an **authentication bypass in effect**: any forged,
unsigned cookie could name another user's id, and a user with no settings row
received the administrator's identity and settings.

### 2.3 Docker Python interpreter — **CONFIRMED, FIXED**

***REMOVED***docker-compose.yml***REMOVED*** passed ***REMOVED***PYTHON_BIN=/usr/local/bin/python***REMOVED***; the image is
***REMOVED***node:20-bookworm***REMOVED***, whose Debian ***REMOVED***python3***REMOVED*** package installs ***REMOVED***/usr/bin/python3***REMOVED***.
***REMOVED***/usr/local/bin/python***REMOVED*** does not exist there, so every ML spawn failed with
ENOENT while the API continued to answer ***REMOVED***200***REMOVED***. Now ***REMOVED***/usr/bin/python3***REMOVED***, with a
build-time assertion and a runtime validation/fallback in ***REMOVED***lib/python.ts***REMOVED***.

### 2.4 Analytics ***REMOVED***count.count***REMOVED*** — **ALREADY FIXED, REGRESSION-TESTED**

The fallback branch read ***REMOVED***count.count***REMOVED*** where ***REMOVED***count***REMOVED*** is a plain number; the
result was ***REMOVED***NaN***REMOVED***, which ***REMOVED***JSON.stringify***REMOVED*** turns into ***REMOVED***null***REMOVED***, so every chart bucket
shipped ***REMOVED***pollution: null***REMOVED***. Fixed before this pass; ***REMOVED***analytics.test.ts***REMOVED*** asserts
***REMOVED***Number.isFinite***REMOVED*** for every bucket. Re-ran it: **passing**.

### 2.5 Misleading ingestion success — **ALREADY FIXED, REGRESSION-TESTED**

***REMOVED***POST /api/sensors/ingest***REMOVED*** published to an in-process EventBus with no subscriber
on an entrypoint that never called ***REMOVED***initSensorPipeline()***REMOVED***, yet answered
***REMOVED***202 {"status":"queued"}***REMOVED***. It now fails closed with ***REMOVED***503 INGEST_UNAVAILABLE***REMOVED***.
***REMOVED***ingestGuard.test.ts***REMOVED*** asserts the 202 contract is absent, not merely reworded.

---

## 3. Deployment issues (Stage 2)

| Issue | Classification | Evidence |
|---|---|---|
| Persistent DB storage | **CONFIRMED, FIXED** | ***REMOVED***.data***REMOVED*** was on a named volume but ***REMOVED***DEEPSEA_DATA_DIR***REMOVED*** was not set in the container; now explicit |
| Health check verified model loading | **CONFIRMED, FIXED** | ***REMOVED***/api/health***REMOVED*** returned ***REMOVED***status:"ok"***REMOVED*** with ***REMOVED***mlWorker.ready:false***REMOVED*** |
| Real readiness endpoint | **CONFIRMED, ADDED** | no ***REMOVED***/api/ready***REMOVED*** existed |
| Backend pipeline initialises | **CONFIRMED OK** | ***REMOVED***server.ts***REMOVED*** step 3 calls ***REMOVED***initSensorPipeline()***REMOVED*** |
| Dependency pinning | **CONFIRMED, FIXED** | ***REMOVED***ml/requirements.txt***REMOVED*** used open ranges and the Dockerfile had an unpinned ***REMOVED***pip install***REMOVED*** fallback |
| ***REMOVED***.env.example***REMOVED*** baked into image | **CONFIRMED, FIXED** | ***REMOVED***COPY .env.example ./.env***REMOVED*** shipped placeholder secrets into the image |
| SSE functionality | **CONFIRMED OK, HARDENED** | works; had no connection cap |
| Vercel backend compatibility | **UNVERIFIED — do not claim** | see DEPLOYMENT_VERIFICATION.md §5 |

---

## 4. Data-integrity issues (Stage 3)

| Location | Fabrication | Classification |
|---|---|---|
| ***REMOVED***/status***REMOVED*** | Eight invented services, invented uptimes (99.93%-99.99%), invented incidents, hardcoded "All systems operational" | **CONFIRMED, REPLACED** with live ***REMOVED***/api/ready***REMOVED*** ***REMOVED*** ***REMOVED***/api/health***REMOVED*** |
| ***REMOVED***/security***REMOVED*** | Claimed TLS 1.3 ***REMOVED*** AES-256, MFA, SAML 2.0/OAuth 2.0, SOC 2 Type II, 99.9% SLA, five RBAC roles incl. "Super Admin" | **CONFIRMED, CORRECTED** — none exist in the code |
| ***REMOVED***/faq***REMOVED*** | "94%***REMOVED*** species accuracy", "87% coral bleaching accuracy", GDPR compliance, Sentinel-2/Landsat ingestion, Q3 2026 mobile app, office locations | **CONFIRMED, CORRECTED** to reproducible figures and explicit non-claims |
| Species metric panel | Validation number shown with no limitation beside it | **CONFIRMED, LABELLED** |
| Forecast UI/API | Presented as a "spread forecast" | **CONFIRMED, RENAMED** to illustrative severity projection |
| Drone inspection / camera | Already labelled ***REMOVED***SIMULATED***REMOVED*** / ***REMOVED***simulation: true***REMOVED*** | **ALREADY FIXED — verified** |
| Anomaly metrics block | Already labelled "SYNTHETIC VALIDATION — NOT FIELD PERFORMANCE" | **ALREADY FIXED — verified** |

The dashboard counts (***REMOVED***pollutionHotspots***REMOVED***, ***REMOVED***speciesTracked***REMOVED***, ***REMOVED***sensorsOnline***REMOVED***,
***REMOVED***alerts***REMOVED***, ***REMOVED***dronesActive***REMOVED***) are **real SQL counts**, not fabricated. They count
seeded sample rows, which is a data-provenance question, not a fabricator — see
FEATURE_TRUTH_MATRIX.md.

---

## 5. Backend security (Stage 4)

| Issue | Classification | Evidence |
|---|---|---|
| Non-constant-time HMAC compare | **CONFIRMED, FIXED** | ***REMOVED***sig !== expectedSig***REMOVED*** → ***REMOVED***crypto.timingSafeEqual***REMOVED*** |
| Token with no ***REMOVED***exp***REMOVED*** accepted | **CONFIRMED, FIXED** | ***REMOVED***if (payload.exp && ...)***REMOVED*** → ***REMOVED***exp***REMOVED*** required |
| No ***REMOVED***alg***REMOVED*** check | **CONFIRMED, FIXED** | header must declare ***REMOVED***HS256***REMOVED*** |
| Profile update unvalidated | **CONFIRMED, FIXED** | now ***REMOVED***profilePatchSchema***REMOVED*** (strict, no ***REMOVED***role***REMOVED***) |
| Device can claim any sensor id | **CONFIRMED, FIXED** | 403 ***REMOVED***SENSOR_SCOPE_DENIED***REMOVED*** |
| API-key auth when ***REMOVED***API_KEY***REMOVED*** unset | **CONFIRMED, FIXED** | ***REMOVED***X-API-Key: undefined***REMOVED*** authenticated the request |
| Internal ***REMOVED***err.message***REMOVED*** to clients | **CONFIRMED, FIXED** | 26 sites → ***REMOVED***internalServerError()***REMOVED*** |
| ***REMOVED***trust proxy***REMOVED*** posture | **CONFIRMED, CONFIGURED** | now explicit via ***REMOVED***TRUST_PROXY***REMOVED*** |
| SSE connection cap | **CONFIRMED, FIXED** | unauthenticated unbounded stream |
| Subprocess timeout (forecast) | **CONFIRMED, FIXED** | ***REMOVED***execFile***REMOVED*** had no ***REMOVED***timeout***REMOVED*** |
| Replay protection / ingestion idempotency | **PARTIALLY CONFIRMED — NOT IMPLEMENTED** | no nonce/timestamp window; a duplicate reading is inserted twice. Documented as an open limitation |
| Test-mode auth bypass | **ALREADY FIXED** | 3-factor gate ***REMOVED*** startup refusal |

One production bug was found while testing the above: the drone dispatcher
attached an inspection to whichever *unresolved alert matched the sensor name*,
so an inspection could be linked to a **previous incident**. It now creates and
links its own alert by id.

---

## 6. ML and scientific claims (Stage 5)

| Claim | Classification | Evidence |
|---|---|---|
| Published anomaly metrics are reproducible | **CONFIRMED** | ***REMOVED***python ml/evaluate_anomaly.py***REMOVED*** reproduces 0.811 / 0.702 / 0.752 / 0.041 / 0.298 and the 351/82/149/1918 matrix exactly |
| Dataset provenance | **CONFIRMED SYNTHETIC** | ***REMOVED***ml/generate_dataset.py***REMOVED*** uses ***REMOVED***random.uniform()***REMOVED*** over hand-picked ranges |
| Species label mapping | **CONFIRMED CONSISTENT** | 23/23 classes match between ***REMOVED***.pt***REMOVED*** checkpoint and ***REMOVED***species_label_map.json***REMOVED***, zero gaps either way |
| Model artifacts load | **CONFIRMED** | ***REMOVED***ml/verify_artifacts.py***REMOVED*** → PASS, feature order matches, smoke predict runs |
| Synthetic vs real validation is distinguished | **CONFIRMED** | metrics file carries a ***REMOVED***disclaimer***REMOVED*** ***REMOVED*** ***REMOVED***evaluationType: synthetic-validation***REMOVED*** |
| Physical hardware validated | **NO EVIDENCE — do not claim** | none exists in the repo |

---

## 7. Test-suite issues (Stage 6)

| Issue | Classification | Evidence |
|---|---|---|
| Test DB isolation | **ALREADY FIXED — verified** | ***REMOVED***jest.setup.ts***REMOVED*** sets ***REMOVED***DEEPSEA_DATA_DIR***REMOVED*** to a per-worker ***REMOVED***mkdtempSync***REMOVED*** dir |
| Pipeline E2E was flaky | **CONFIRMED, FIXED** | the settle loop cleared the guard *before* waiting for quiescence, so an in-flight ML anomaly re-armed it after the reset |
| Orphaned debug output in a test | **CONFIRMED, REMOVED** | ***REMOVED***process.stderr.write("DIAG " ***REMOVED*** ...)***REMOVED*** in ***REMOVED***pipeline.test.ts***REMOVED*** |
| Jest "did not exit" warning | **CONFIRMED, FIXED** | module-level ***REMOVED***setInterval***REMOVED*** in ***REMOVED***rateLimit.ts***REMOVED*** was never ***REMOVED***unref***REMOVED***'d |
| Accessibility audit evaluated authenticated pages | **CONFIRMED BROKEN** | every protected route was fetched anonymously, redirected to ***REMOVED***/login***REMOVED***, and axe ran against the login page — then printed ✅ |
| ML worker restart drops the start promise | **CONFIRMED, FIXED** | restart used bare ***REMOVED***this.start()***REMOVED***, leaving ***REMOVED***startPromise***REMOVED*** null → could spawn a second Python process |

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
| ***REMOVED***torch***REMOVED*** mainland inference path | ***REMOVED***torch***REMOVED*** is installed; the ***REMOVED***.pt***REMOVED*** loads, but full end-to-end classification was not exercised over HTTP |

---

## 9. Summary

| Classification | Count |
|---|---|
| CONFIRMED and fixed in this pass | 21 |
| CONFIRMED and already fixed before this pass (verified) | 6 |
| CONFIRMED but deliberately not fixed (documented limitation) | 2 (replay protection, ingestion idempotency) |
| UNVERIFIED in this environment | 7 |
| Fabricated claims corrected | 3 pages (status, security, FAQ) ***REMOVED*** 2 UI surfaces |

**Nothing in the repository is claimed to be secure, production-ready, or
scientifically validated on the strength of these fixes.** The credential is
still in history and must be rotated; the models are still validated only on
synthetic or catalogue data.
