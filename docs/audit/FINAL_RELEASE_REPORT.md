# FINAL RELEASE REPORT

**Verdict: a stabilised prototype — materially safer, more honest, and
mechanically verified than at the start of this pass. It is NOT production-ready,
NOT hardware-validated, and NOT scientifically validated on real ocean data.**

| Field | Value |
|---|---|
| Branch | ***REMOVED***main***REMOVED*** |
| HEAD at start | ***REMOVED***c7b6b96***REMOVED*** (dirty tree: 13 modified ***REMOVED*** untracked files) |
| HEAD at end | ***REMOVED***c2b1315***REMOVED*** — a concurrent commit landed mid-pass |
| Commits made by this pass | **none** (changes are uncommitted for review) |
| Operating system | Windows x64 · Node v24.18.0 · Python 3.14.6 |

---

## 1. Executed verification — real results

Every row is from a command run in this session. Nothing is inferred.

### Backend

| Check | Command | Result |
|---|---|---|
| Typecheck | ***REMOVED***npx tsc --noEmit -p tsconfig.json***REMOVED*** | **exit 0** |
| Tests | ***REMOVED***npx jest --config jest.config.json --maxWorkers 1***REMOVED*** | **15 suites, 151 tests passed, 0 failed** (exit 0) |
| New security suite | ***REMOVED***security.test.ts***REMOVED*** | 28 cases, **all pass** |
| New E2E suite | ***REMOVED***e2e.test.ts***REMOVED*** | full workflow, **passes** |

Suite inventory (all PASS): ***REMOVED***api***REMOVED***, ***REMOVED***analytics***REMOVED***, ***REMOVED***demo***REMOVED***, ***REMOVED***deviceIngest***REMOVED***,
***REMOVED***e2e***REMOVED***, ***REMOVED***incidentReport***REMOVED***, ***REMOVED***ingestGuard***REMOVED***, ***REMOVED***inspectionGuard***REMOVED***, ***REMOVED***pipeline***REMOVED***,
***REMOVED***security***REMOVED***, ***REMOVED***sse***REMOVED***, ***REMOVED***modelTests***REMOVED***, ***REMOVED***routes***REMOVED***, ***REMOVED***vision***REMOVED***, and one further suite.

Baseline for comparison: the pre-pass suite was **122 tests / 11 suites** and the
pipeline E2E was **intermittently failing**. It is now deterministic and 29 tests
larger.

### Frontend

| Check | Command | Result |
|---|---|---|
| Typecheck | ***REMOVED***npx tsc --noEmit***REMOVED*** | **exit 0** |
| Lint | ***REMOVED***npx next lint***REMOVED*** | **no warnings** |
| Unit tests | ***REMOVED***npm test***REMOVED*** | **pass** |
| Production build | ***REMOVED***npx next build***REMOVED*** | **compiled successfully** |
| Accessibility | ***REMOVED***node scripts/a11y-audit.mjs***REMOVED*** (BASE_URL, AUTH_SECRET) | **✅ PASS — 0 violations, 17/17 routes** |

### ML / Python

| Check | Command | Result |
|---|---|---|
| Metrics reproduce | ***REMOVED***python evaluate_anomaly.py***REMOVED*** | **P 0.811 · R 0.702 · F1 0.752 · FPR 0.041 · FNR 0.298**, matrix 351/82/149/1918 — exact match |
| Artifact ***REMOVED*** provenance | ***REMOVED***python verify_artifacts.py***REMOVED*** | **PASS** — loads, feature order matches, smoke predict works |
| HTTP adapter tests | ***REMOVED***python -m unittest discover -s ml -p test_http.py***REMOVED*** | **6/6 pass** |
| Label map | ***REMOVED***.pt***REMOVED*** classes vs ***REMOVED***species_label_map.json***REMOVED*** | **23/23, zero gaps** |

### Deployment

| Check | Result |
|---|---|
| ***REMOVED***docker compose config --quiet***REMOVED*** | **exit 0** |
| Rendered config inspection | healthcheck → ***REMOVED***/api/ready***REMOVED***, ***REMOVED***start_period 90s***REMOVED***, ***REMOVED***DEEPSEA_DATA_DIR***REMOVED***, volume, ***REMOVED***service_healthy***REMOVED*** condition — all present |
| Image build | **NOT EXECUTED** — no Docker daemon |
| Container start | **NOT EXECUTED** — same blocker |
| Backend booted on host | **PASS** — ML worker reached ***REMOVED***READY***REMOVED***, model loaded into RAM |
| Vercel workflow | **NOT TESTED — not claimed** |

---

## 2. What changed, by severity

### Critical

| Finding | Status |
|---|---|
| ***REMOVED***/api/settings***REMOVED*** returned and wrote the **administrator's identity** to ordinary users; accepted **unsigned** cookies | **FIXED** |
| Session tokens with **no ***REMOVED***exp***REMOVED***** were honoured indefinitely | **FIXED** |
| A device could report telemetry as **any sensor id** | **FIXED** |
| Docker ***REMOVED***PYTHON_BIN***REMOVED*** pointed at a non-existent interpreter → all ML died silently while the API said 200 | **FIXED** |
| Readiness could not detect a missing model or dead database | **FIXED** |

### High

| Finding | Status |
|---|---|
| Credential still in Git history (3 commits) | **OPEN — rotate; purge needs your approval** |
| Internal ***REMOVED***err.message***REMOVED*** leaked from 26 responses | **FIXED** |
| Inspection could be linked to a **previous incident's** alert | **FIXED** |
| ***REMOVED***/status***REMOVED*** page entirely fabricated (uptime, incidents, "all operational") | **REPLACED** with live health |
| ***REMOVED***/security***REMOVED*** claimed SOC 2, MFA, TLS 1.3/AES-256, 99.9% SLA | **CORRECTED** |
| Accessibility audit never evaluated authenticated pages yet printed ✅ | **FIXED** |

### Medium

| Finding | Status |
|---|---|
| Device replay protection | **NOT IMPLEMENTED** (documented) |
| Ingestion idempotency | **NOT IMPLEMENTED** (documented) |
| Unbounded SSE connections | **CAP ADDED** (200) |
| No subprocess timeout in forecast | **FIXED** (20 s) |
| ***REMOVED***trust proxy***REMOVED*** undefined | **CONFIGURED** explicitly |
| ***REMOVED***mlWorker***REMOVED*** restart could spawn a second Python process | **FIXED** |
| ***REMOVED***esbuild-jest***REMOVED*** transformed any file containing ***REMOVED***lock(***REMOVED*** → intermittent suite failures | **FIXED ***REMOVED*** durable via postinstall** |

### Low / hygiene

Non-constant-time HMAC (fixed), FAQ accuracy claims (corrected), duplicate image
alts (fixed), heading order on 4 pages (fixed), nested interactive control
(fixed), decorative videos exposing ***REMOVED***aria-label***REMOVED*** on a ***REMOVED***div***REMOVED*** (fixed), leaked pipe
sockets after ***REMOVED***stop()***REMOVED*** (fixed), unref'd rate-limiter interval (fixed), orphaned
***REMOVED***DIAG***REMOVED*** debug write in a shipped test (removed).

---

## 3. Test-infrastructure fixes (why the numbers are trustworthy)

Several earlier "green" results were partly luck. Corrected:

1. **Pipeline E2E** cleared the mission guard *before* waiting for quiescence, so
   an in-flight anomaly re-armed it — the exact race that made it flap.
2. **Orphaned diagnostic** ***REMOVED***process.stderr.write("DIAG " ***REMOVED*** …)***REMOVED*** in a shipped test.
3. **Handles:** ***REMOVED***rateLimit.ts***REMOVED*** interval never ***REMOVED***unref***REMOVED***'d; ***REMOVED***mlWorker.stop()***REMOVED*** /
   ***REMOVED***speciesWorker.stop()***REMOVED*** called ***REMOVED***unref()***REMOVED*** on pipe sockets, which does **not**
   close them (fixed with ***REMOVED***destroy()***REMOVED***), plus a 17 s-late species model load.
4. *****REMOVED***esbuild-jest***REMOVED*****: ***REMOVED***indexOf("ock(")***REMOVED*** also matches *****REMOVED***lock(***REMOVED*****, so any file
   containing ***REMOVED***.lock(***REMOVED*** was routed through Babel, whose ***REMOVED***oo_****REMOVED*** temporaries esbuild
   cannot re-parse. Result: intermittent ***REMOVED***Transform failed … <stdin>:240***REMOVED***. Fixed
   with a durable postinstall patch.
5. **Demo suite** asserted "busy" before the asynchronous dispatch had armed the
   guard.
6. **A11y audit** silently audited the login page in place of 12 protected
   routes.

---

## 4. Evidence that the a11y fix is real

Before the fix, every protected route produced a ✅ while axe analysed the login
page — a false pass that could never fail. After the fix the same command
immediately surfaced **8 genuine violations** (missing landmarks, focusable main,
keyboard-inaccessible upload, duplicate image alts, heading-order, scrollable
regions, ***REMOVED***aria-prohibited-attr***REMOVED***, nested interactive). All 8 were then fixed, and
the audit now reports **0 violations across 17/17 routes**.

That sequence — fail loudly, then fix — is the difference between an audit and a
rubber stamp.

---

## 5. Truthfulness of the UI

| Claim | Before | After |
|---|---|---|
| Platform uptime | "99.98%" … invented | not shown (not recorded) |
| "All systems operational" | hardcoded | derived from ***REMOVED***/api/ready***REMOVED*** |
| SOC 2 / MFA / TLS 1.3 / AES-256 | claimed | removed — not implemented |
| Species accuracy "94%***REMOVED***" | claimed | 72.6% validation, catalogue data, per-class caveats |
| Coral bleaching "87%" | claimed | removed — no such model |
| GDPR compliant | claimed | explicitly not claimed |
| Forecast = "spread forecast" | implied physics | "Illustrative Severity Projection" ***REMOVED*** API ***REMOVED***notAPhysicalForecast***REMOVED*** |
| Species metric panel | number only | "PUBLIC IMAGE DATASET — NOT FIELD PERFORMANCE" |

Drone inspections, camera feeds, bench telemetry (***REMOVED***hardware_test***REMOVED***) and sensor
provenance were already labelled and remain so.

---

## 6. Remaining limitations — read before using this

1. **Rotate the leaked admin credential.** It is in Git history. Until rotated,
   the highest-privilege account is compromised regardless of the code.
2. **No replay protection / idempotency** on ingestion. A replayed or retried
   frame is stored twice.
3. **Simulated, not validated.** The anomaly model learned a synthetic
   distribution; the species model learned catalogue images; the projection model
   has no physics and no validation.
4. **No hardware evidence.** Nothing in this repository demonstrates a physical
   deployment.
5. **SQLite single-writer.** Fine at prototype scale; not a clustered deployment.
   Full analysis and mitigation: ***REMOVED***PRODUCTION_CONCERNS.md***REMOVED*** §B1.
6. **In-memory EventBus / SSE / rate limiter.** Single process only.
7. **Docker stack unverified at runtime** — build and start were not executed.
8. **Vercel not supported end-to-end.** Ingestion correctly returns 503 there.
   See ***REMOVED***PRODUCTION_CONCERNS.md***REMOVED*** §B2.
9. **Seeded demo rows are not visually distinguished** from live measurements in
   the dashboard, map, pollution and species views.
10. **No MFA, SSO, audit log, or managed secret store.**
11. **No backup or restore path.** The only copy of the data is the Docker volume.
12. **No data retention policy.** ***REMOVED***sensor_readings***REMOVED*** grows unbounded.
   See ***REMOVED***PRODUCTION_CONCERNS.md***REMOVED*** §§B3–B5.

---

## 7. Recommendation

Ship this as a **stabilised prototype** and say exactly that. The application is
now honest about its data, its controls and its failures, and the test suite
detects the regressions that previously hid. Do not describe it as
production-ready, secure, or scientifically validated.

Before any external pilot:

1. rotate the credential (§6.1) and decide on history purge;
2. run the Docker stack on a real host and record ***REMOVED***/api/ready***REMOVED***;
3. pick a durable database and move off local SQLite;
4. add replay protection to the device ingestion path;
5. retire or clearly badge seeded demo data;
6. commission a real-data evaluation before publishing any accuracy figure.

Companion reports: ***REMOVED***ISSUE_VERIFICATION.md***REMOVED***, ***REMOVED***SECURITY_VERIFICATION.md***REMOVED***,
***REMOVED***DEPLOYMENT_VERIFICATION.md***REMOVED***, ***REMOVED***ML_VALIDATION_REPORT.md***REMOVED***,
***REMOVED***FEATURE_TRUTH_MATRIX.md***REMOVED***, ***REMOVED***STABILIZATION_REPORT.md***REMOVED***,
***REMOVED***ML_LIMITATIONS_AND_ROADMAP.md***REMOVED***, ***REMOVED***CREDENTIAL_ROTATION.md***REMOVED***,
*****REMOVED***PRODUCTION_CONCERNS.md***REMOVED***** (database/storage analysis and mitigation plan).
