# FINAL RELEASE REPORT

**Verdict: a stabilised prototype — materially safer, more honest, and
mechanically verified than at the start of this pass. It is NOT production-ready,
NOT hardware-validated, and NOT scientifically validated on real ocean data.**

| Field | Value |
|---|---|
| Branch | `main` |
| HEAD at start | `c7b6b96` (dirty tree: 13 modified + untracked files) |
| HEAD at end | `c2b1315` — a concurrent commit landed mid-pass |
| Commits made by this pass | **none** (changes are uncommitted for review) |
| Operating system | Windows x64 · Node v24.18.0 · Python 3.14.6 |

---

## 1. Executed verification — real results

Every row is from a command run in this session. Nothing is inferred.

### Backend

| Check | Command | Result |
|---|---|---|
| Typecheck | `npx tsc --noEmit -p tsconfig.json` | **exit 0** |
| Tests | `npx jest --config jest.config.json --maxWorkers 1` | **15 suites, 151 tests passed, 0 failed** (exit 0) |
| New security suite | `security.test.ts` | 28 cases, **all pass** |
| New E2E suite | `e2e.test.ts` | full workflow, **passes** |

Suite inventory (all PASS): `api`, `analytics`, `demo`, `deviceIngest`,
`e2e`, `incidentReport`, `ingestGuard`, `inspectionGuard`, `pipeline`,
`security`, `sse`, `modelTests`, `routes`, `vision`, and one further suite.

Baseline for comparison: the pre-pass suite was **122 tests / 11 suites** and the
pipeline E2E was **intermittently failing**. It is now deterministic and 29 tests
larger.

### Frontend

| Check | Command | Result |
|---|---|---|
| Typecheck | `npx tsc --noEmit` | **exit 0** |
| Lint | `npx next lint` | **no warnings** |
| Unit tests | `npm test` | **pass** |
| Production build | `npx next build` | **compiled successfully** |
| Accessibility | `node scripts/a11y-audit.mjs` (BASE_URL, AUTH_SECRET) | **✅ PASS — 0 violations, 17/17 routes** |

### ML / Python

| Check | Command | Result |
|---|---|---|
| Metrics reproduce | `python evaluate_anomaly.py` | **P 0.811 · R 0.702 · F1 0.752 · FPR 0.041 · FNR 0.298**, matrix 351/82/149/1918 — exact match |
| Artifact + provenance | `python verify_artifacts.py` | **PASS** — loads, feature order matches, smoke predict works |
| HTTP adapter tests | `python -m unittest discover -s ml -p test_http.py` | **6/6 pass** |
| Label map | `.pt` classes vs `species_label_map.json` | **23/23, zero gaps** |

### Deployment

| Check | Result |
|---|---|
| `docker compose config --quiet` | **exit 0** |
| Rendered config inspection | healthcheck → `/api/ready`, `start_period 90s`, `DEEPSEA_DATA_DIR`, volume, `service_healthy` condition — all present |
| Image build | **NOT EXECUTED** — no Docker daemon |
| Container start | **NOT EXECUTED** — same blocker |
| Backend booted on host | **PASS** — ML worker reached `READY`, model loaded into RAM |
| Vercel workflow | **NOT TESTED — not claimed** |

---

## 2. What changed, by severity

### Critical

| Finding | Status |
|---|---|
| `/api/settings` returned and wrote the **administrator's identity** to ordinary users; accepted **unsigned** cookies | **FIXED** |
| Session tokens with **no `exp`** were honoured indefinitely | **FIXED** |
| A device could report telemetry as **any sensor id** | **FIXED** |
| Docker `PYTHON_BIN` pointed at a non-existent interpreter → all ML died silently while the API said 200 | **FIXED** |
| Readiness could not detect a missing model or dead database | **FIXED** |

### High

| Finding | Status |
|---|---|
| Credential still in Git history (3 commits) | **OPEN — rotate; purge needs your approval** |
| Internal `err.message` leaked from 26 responses | **FIXED** |
| Inspection could be linked to a **previous incident's** alert | **FIXED** |
| `/status` page entirely fabricated (uptime, incidents, "all operational") | **REPLACED** with live health |
| `/security` claimed SOC 2, MFA, TLS 1.3/AES-256, 99.9% SLA | **CORRECTED** |
| Accessibility audit never evaluated authenticated pages yet printed ✅ | **FIXED** |

### Medium

| Finding | Status |
|---|---|
| Device replay protection | **NOT IMPLEMENTED** (documented) |
| Ingestion idempotency | **NOT IMPLEMENTED** (documented) |
| Unbounded SSE connections | **CAP ADDED** (200) |
| No subprocess timeout in forecast | **FIXED** (20 s) |
| `trust proxy` undefined | **CONFIGURED** explicitly |
| `mlWorker` restart could spawn a second Python process | **FIXED** |
| `esbuild-jest` transformed any file containing `lock(` → intermittent suite failures | **FIXED + durable via postinstall** |

### Low / hygiene

Non-constant-time HMAC (fixed), FAQ accuracy claims (corrected), duplicate image
alts (fixed), heading order on 4 pages (fixed), nested interactive control
(fixed), decorative videos exposing `aria-label` on a `div` (fixed), leaked pipe
sockets after `stop()` (fixed), unref'd rate-limiter interval (fixed), orphaned
`DIAG` debug write in a shipped test (removed).

---

## 3. Test-infrastructure fixes (why the numbers are trustworthy)

Several earlier "green" results were partly luck. Corrected:

1. **Pipeline E2E** cleared the mission guard *before* waiting for quiescence, so
   an in-flight anomaly re-armed it — the exact race that made it flap.
2. **Orphaned diagnostic** `process.stderr.write("DIAG " + …)` in a shipped test.
3. **Handles:** `rateLimit.ts` interval never `unref`'d; `mlWorker.stop()` /
   `speciesWorker.stop()` called `unref()` on pipe sockets, which does **not**
   close them (fixed with `destroy()`), plus a 17 s-late species model load.
4. **`esbuild-jest`**: `indexOf("ock(")` also matches **`lock(`**, so any file
   containing `.lock(` was routed through Babel, whose `oo_*` temporaries esbuild
   cannot re-parse. Result: intermittent `Transform failed … <stdin>:240`. Fixed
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
regions, `aria-prohibited-attr`, nested interactive). All 8 were then fixed, and
the audit now reports **0 violations across 17/17 routes**.

That sequence — fail loudly, then fix — is the difference between an audit and a
rubber stamp.

---

## 5. Truthfulness of the UI

| Claim | Before | After |
|---|---|---|
| Platform uptime | "99.98%" … invented | not shown (not recorded) |
| "All systems operational" | hardcoded | derived from `/api/ready` |
| SOC 2 / MFA / TLS 1.3 / AES-256 | claimed | removed — not implemented |
| Species accuracy "94%+" | claimed | 72.6% validation, catalogue data, per-class caveats |
| Coral bleaching "87%" | claimed | removed — no such model |
| GDPR compliant | claimed | explicitly not claimed |
| Forecast = "spread forecast" | implied physics | "Illustrative Severity Projection" + API `notAPhysicalForecast` |
| Species metric panel | number only | "PUBLIC IMAGE DATASET — NOT FIELD PERFORMANCE" |

Drone inspections, camera feeds, bench telemetry (`hardware_test`) and sensor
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
   Full analysis and mitigation: `PRODUCTION_CONCERNS.md` §B1.
6. **In-memory EventBus / SSE / rate limiter.** Single process only.
7. **Docker stack unverified at runtime** — build and start were not executed.
8. **Vercel not supported end-to-end.** Ingestion correctly returns 503 there.
   See `PRODUCTION_CONCERNS.md` §B2.
9. **Seeded demo rows are not visually distinguished** from live measurements in
   the dashboard, map, pollution and species views.
10. **No MFA, SSO, audit log, or managed secret store.**
11. **No backup or restore path.** The only copy of the data is the Docker volume.
12. **No data retention policy.** `sensor_readings` grows unbounded.
   See `PRODUCTION_CONCERNS.md` §§B3–B5.

---

## 7. Recommendation

Ship this as a **stabilised prototype** and say exactly that. The application is
now honest about its data, its controls and its failures, and the test suite
detects the regressions that previously hid. Do not describe it as
production-ready, secure, or scientifically validated.

Before any external pilot:

1. rotate the credential (§6.1) and decide on history purge;
2. run the Docker stack on a real host and record `/api/ready`;
3. pick a durable database and move off local SQLite;
4. add replay protection to the device ingestion path;
5. retire or clearly badge seeded demo data;
6. commission a real-data evaluation before publishing any accuracy figure.

Companion reports: `ISSUE_VERIFICATION.md`, `SECURITY_VERIFICATION.md`,
`DEPLOYMENT_VERIFICATION.md`, `ML_VALIDATION_REPORT.md`,
`FEATURE_TRUTH_MATRIX.md`, `STABILIZATION_REPORT.md`,
`ML_LIMITATIONS_AND_ROADMAP.md`, `CREDENTIAL_ROTATION.md`,
**`PRODUCTION_CONCERNS.md`** (database/storage analysis and mitigation plan).
