# Security Hardening — Final Report

**Date:** 2026-10-04
**Scope:** the two remaining application-level issues only
**Explicitly out of scope and untouched:** JWT verification logic, rate limiter, UI, ML/drone/inspection/SSE/SQLite architecture, dependency versions, Git history

---

## Changes Made

Two issues were remediated. Nothing else was altered.

### 1. Removed the admin-password fallback

***REMOVED***frontend/scripts/seed.ts***REMOVED*** previously did:

***REMOVED******REMOVED******REMOVED***ts
const adminPass = process.env.ADMIN_PASSWORD || "change-me-immediately";
***REMOVED******REMOVED******REMOVED***

That expression meant running the seed without the environment variable set would silently create an ***REMOVED***admin***REMOVED***-role database account protected by a publicly known password. It now fails loudly and creates nothing:

***REMOVED******REMOVED******REMOVED***ts
const adminPass = process.env.ADMIN_PASSWORD;
if (!adminPass) {
  throw new Error(
    "ADMIN_PASSWORD must be set before seeding an admin account.",
  );
}
***REMOVED******REMOVED******REMOVED***

The environment-variable flow is preserved intact — supplying ***REMOVED***ADMIN_PASSWORD***REMOVED*** seeds normally. Two dependent fallbacks were removed so the same defect could not reappear through another path:

- ***REMOVED***backend/src/__tests__/api.test.ts***REMOVED*** — no longer embeds a fallback password inline; it reads ***REMOVED***process.env.ADMIN_PASSWORD***REMOVED***.
- ***REMOVED***.qa-login.mjs***REMOVED*** — the QA harness now passes the empty string rather than a known password, so a missing variable cannot turn into a successful guess.

The test-only value in ***REMOVED***backend/jest.setup.ts***REMOVED*** is retained deliberately and is explained under _Remaining risks_.

### 2. Hardened the test-only auth bypass

The bypass was gated on ***REMOVED***NODE_ENV === "test"***REMOVED*** alone. Because ***REMOVED***NODE_ENV***REMOVED*** is operator-controlled, a deployment could disable all authentication on every route with one variable. I did not delete it — ***REMOVED***demo.test.ts***REMOVED*** legitimately drives routers behind ***REMOVED***requireAdmin***REMOVED*** without minting JWTs, and removing it would have broken the harness.

It is now gated on **three** conditions that must all hold (***REMOVED***backend/src/lib/authMiddleware.ts***REMOVED***):

***REMOVED******REMOVED******REMOVED***ts
function testAuthBypassEnabled(): boolean {
  return (
    process.env.NODE_ENV === "test" &&
    process.env.JEST_WORKER_ID !== undefined &&
    process.env.ALLOW_TEST_AUTH_BYPASS === "true"
  );
}
***REMOVED******REMOVED******REMOVED***

1. ***REMOVED***NODE_ENV === "test"***REMOVED*** — as before.
2. ***REMOVED***JEST_WORKER_ID***REMOVED*** is defined — Jest sets this per worker process. It is absent from any real server, so ***REMOVED***NODE_ENV=test***REMOVED*** alone can never enable the bypass.
3. ***REMOVED***ALLOW_TEST_AUTH_BYPASS === "true"***REMOVED*** — an explicit separate opt-in, set only in ***REMOVED***backend/jest.setup.ts***REMOVED***, which Jest loads via ***REMOVED***setupFiles***REMOVED*** and the production server never imports.

Additionally, ***REMOVED***assertSafeProductionAuth()***REMOVED*** now runs at module load in ***REMOVED***backend/src/server.ts***REMOVED*** and **throws at startup** if ***REMOVED***NODE_ENV=test***REMOVED*** is set without an active Jest worker and the opt-in. A real server misconfigured into test mode now fails to start instead of silently serving unauthenticated. It fails closed — it is a startup error, not a warning.

---

## Files Changed

| File                                | Change                                                                                           |
| ----------------------------------- | ------------------------------------------------------------------------------------------------ |
| ***REMOVED***frontend/scripts/seed.ts***REMOVED***          | Fail loudly when ***REMOVED***ADMIN_PASSWORD***REMOVED*** absent; fallback removed                                       |
| ***REMOVED***backend/src/lib/authMiddleware.ts***REMOVED*** | Three-factor bypass gate, ***REMOVED***testAuthBypassEnabled()***REMOVED***, ***REMOVED***assertSafeProductionAuth()***REMOVED***, documentation |
| ***REMOVED***backend/src/server.ts***REMOVED***             | Calls ***REMOVED***assertSafeProductionAuth()***REMOVED*** at startup                                                    |
| ***REMOVED***backend/jest.setup.ts***REMOVED***             | Sets the explicit opt-in and the test-only admin password                                        |
| ***REMOVED***backend/src/__tests__/api.test.ts***REMOVED*** | Provisions its own admin fixture from the env var; no inline fallback                            |
| ***REMOVED***.qa-login.mjs***REMOVED***                     | No hardcoded fallback password                                                                   |

---

## ADMIN_PASSWORD Behavior — Before / After

| Scenario         | Before                                              | After                                | Verified                                                       |
| ---------------- | --------------------------------------------------- | ------------------------------------ | -------------------------------------------------------------- |
| Env var supplied | Seeds admin with that password                      | **Identical**                        | Yes — exit 0, admin created, bcrypt hash matches the env value |
| Env var absent   | Silently creates admin with ***REMOVED***change-me-immediately***REMOVED*** | **Throws, exit 1, no admin created** | Yes                                                            |

**Test A — missing (PASS).** Ran the seed in an isolated directory with ***REMOVED***ADMIN_PASSWORD***REMOVED*** unset:

***REMOVED******REMOVED******REMOVED***
Error: ADMIN_PASSWORD must be set before seeding an admin account.
EXIT=1
***REMOVED******REMOVED******REMOVED***

Database inspection afterwards confirmed the transaction rolled back cleanly: ***REMOVED***users: []***REMOVED***, ***REMOVED***drones: 0***REMOVED***, ***REMOVED***sensors: 0***REMOVED***, ***REMOVED***alerts: 0***REMOVED***. No fallback password was used and no admin account was created.

**Test B — supplied (PASS).** With ***REMOVED***ADMIN_PASSWORD***REMOVED*** set to a value chosen for the test:

***REMOVED******REMOVED******REMOVED***
✅ Demo admin created: admin@deepsea.io / (ADMIN_PASSWORD from env)
EXIT=0
***REMOVED******REMOVED******REMOVED***

Verified directly against the resulting database: one ***REMOVED***admin***REMOVED***-role user, hash prefix ***REMOVED***$2b$12$***REMOVED***, ***REMOVED***bcrypt.compare(envValue, hash) === true***REMOVED***, and ***REMOVED***bcrypt.compare("change-me-immediately", hash) === false***REMOVED***. The old fallback is no longer accepted even in a database seeded by the new code.

**Process note:** my first attempt at Test A ran against the real project database because ***REMOVED***seed.ts***REMOVED*** resolves its path from ***REMOVED***process.cwd()***REMOVED***. It re-seeded ***REMOVED***.data/deepsea.db***REMOVED*** (repopulating reference data with identical values). Test A was then re-run in an isolated directory to get a valid result. This was a flaw in my test harness, not a code defect, but it is disclosed because the shared dev database was written to.

---

## Test-Auth Behavior — Before / After

| Scenario                                                    | Before                                | After                     | Verified                   |
| ----------------------------------------------------------- | ------------------------------------- | ------------------------- | -------------------------- |
| ***REMOVED***NODE_ENV=test***REMOVED***, no Jest worker (simulates deployed server) | **Auth fully disabled**, server boots | **Refuses to boot**       | Yes                        |
| ***REMOVED***NODE_ENV=test***REMOVED*** ***REMOVED*** opt-in, still no Jest worker              | Auth fully disabled                   | **Refuses to boot**       | Yes                        |
| ***REMOVED***NODE_ENV=production***REMOVED***                                       | Real JWT verification                 | **Real JWT verification** | Yes — all attacks rejected |
| Inside real Jest run                                        | Bypass available                      | **Bypass available**      | Yes — 122/122 tests pass   |

**Test C — production authentication (PASS).** Started the server with ***REMOVED***NODE_ENV=production***REMOVED***. Valid JWT → ***REMOVED***200***REMOVED***; missing token → ***REMOVED***401***REMOVED***; malformed → ***REMOVED***401***REMOVED***; forged → ***REMOVED***401***REMOVED***; bad signature → ***REMOVED***401***REMOVED***; expired → ***REMOVED***401***REMOVED***. Authentication remains mandatory and JWT verification is unchanged.

**Test D — no accidental production bypass (PASS).** Both unsafe combinations were attempted:

***REMOVED******REMOVED******REMOVED***
NODE_ENV=test                                  → Error: Refusing to start: NODE_ENV=test without an
                                                 active Jest worker and ALLOW_TEST_AUTH_BYPASS=true...
NODE_ENV=test ***REMOVED*** ALLOW_TEST_AUTH_BYPASS=true     → Error: Refusing to start: (same guard)
***REMOVED******REMOVED******REMOVED***

Both threw at ***REMOVED***assertSafeProductionAuth***REMOVED*** before the server began listening. The second case is the important one: even an operator who explicitly set the opt-in cannot disable authentication outside a genuine Jest worker, because ***REMOVED***JEST_WORKER_ID***REMOVED*** is set by Jest itself and is not something a compose file or env var supplies.

---

## Regression Tests

| Suite     | Command                        | Expected       | Actual                                                         | Result |
| --------- | ------------------------------ | -------------- | -------------------------------------------------------------- | ------ |
| Backend   | ***REMOVED***cd backend && npm test***REMOVED***       | 122/122        | **11 suites passed, 122/122 tests passed**, 0 failures, 57.9 s | PASS   |
| Frontend  | ***REMOVED***cd frontend && npm run build***REMOVED*** | build succeeds | **exit 0**, route table emitted, 103 kB shared JS              | PASS   |
| Typecheck | ***REMOVED***tsc --noEmit***REMOVED*** (both projects) | clean          | **exit 0** both                                                | PASS   |

One genuine failure surfaced during this work and was fixed rather than papered over. After removing the fallback, the login test began returning ***REMOVED***401***REMOVED***: it had been passing only because the ambient development database happened to contain an admin row hashed with the old fallback string. The test now provisions its own admin fixture in ***REMOVED***beforeAll***REMOVED*** from ***REMOVED***ADMIN_PASSWORD***REMOVED***, so it no longer depends on ambient database state. No assertion was weakened, skipped, or loosened; the suite is back to 122/122 by making the test self-contained.

---

## JWT Verification Result

Re-run against a production-mode server after all changes. **All PASS — no regression.**

| Attack                                   | Expected          | Actual           | Result |
| ---------------------------------------- | ----------------- | ---------------- | ------ |
| Valid JWT → ***REMOVED***GET /api/auth/me***REMOVED***           | 200               | 200              | PASS   |
| Forged payload, original signature       | 401               | 401              | PASS   |
| Invalid signature                        | 401               | 401              | PASS   |
| Expired token (correctly signed)         | 401               | 401              | PASS   |
| Missing token                            | 401               | 401              | PASS   |
| Malformed token                          | 401               | 401              | PASS   |
| IDOR — body tries to target another user | must not modify B | 200, B untouched | PASS   |

The IDOR case returns ***REMOVED***200***REMOVED*** by design: ***REMOVED***auth.ts:131***REMOVED*** derives the user id solely from the verified token and binds it into the SQL, so no body field can redirect the write. Verified by inspecting the response — the change landed on the caller's own row (***REMOVED***id=u-admin-001***REMOVED***), not the user named in the payload.

## Rate-Limit Verification Result

**PASS — no regression.**

| Test                                          | Expected           | Actual                                   | Result |
| --------------------------------------------- | ------------------ | ---------------------------------------- | ------ |
| 10 login attempts, rotating ***REMOVED***X-Forwarded-For***REMOVED*** | attacker throttled | 401, 401, then 429 from request 3 onward | PASS   |

***REMOVED***trust proxy***REMOVED*** remains disabled, so Express ignores client-supplied ***REMOVED***X-Forwarded-For***REMOVED*** and buckets on the real socket address. Header rotation creates no fresh buckets.

---

## Current-Tree Secret Scan

| Target                      | Result                                                                                            |
| --------------------------- | ------------------------------------------------------------------------------------------------- |
| Original leaked credential  | **Absent** (***REMOVED***git grep***REMOVED*** returns nothing)                                                           |
| ***REMOVED***change-me-immediately***REMOVED***     | **Absent** — zero occurrences repo-wide                                                           |
| ***REMOVED***ADMIN_PASSWORD***REMOVED*** references | 12, all legitimate: env plumbing, comments, the new hard-fail, and the documented test-only value |

Every remaining ***REMOVED***ADMIN_PASSWORD***REMOVED*** use is either pass-through plumbing (***REMOVED***docker-compose.yml:14***REMOVED***), documentation, the hard-fail in ***REMOVED***seed.ts***REMOVED***, or the test harness. No hardcoded credential remains in any executable production path.

## Git-History Status

**Not modified. History was inspected read-only, as instructed.**

The original leaked credential is still present in **three commits** — ***REMOVED***4bad035***REMOVED***, ***REMOVED***8ca2d32***REMOVED***, ***REMOVED***1d84505***REMOVED*** — confirmed via ***REMOVED***git log --all -S***REMOVED***. It is one commit away from re-entering the tip, since the working tree is uncommitted.

The removed ***REMOVED***change-me-immediately***REMOVED*** string appears in **no commit** (***REMOVED***git log --all -S***REMOVED*** returns nothing) — it existed only in the uncommitted working tree, so removing it fully eliminated it.

**The leaked credential must still be treated as compromised.** Deleting it from the working tree cannot undo its presence in history; anyone with repository access at any point retains it. Purge and rotation remain outstanding and were outside this task's scope.

---

## Remaining Risks

1. **Credential in Git history — HIGH (unchanged, out of scope).** Three commits retain it. Requires history purge plus rotation of the credential anywhere it was ever valid.

2. **Test-suite credentials still exist in-repo — LOW, accepted deliberately.** ***REMOVED***jest.setup.ts***REMOVED*** sets ***REMOVED***ADMIN_PASSWORD***REMOVED*** and ***REMOVED***ALLOW_TEST_AUTH_BYPASS***REMOVED*** to fixed strings, and the admin fixture is written into the shared development database (***REMOVED***.data/deepsea.db***REMOVED***) when tests run. This is intentional: the values are meaningless outside a Jest worker, and the alternative — no value — makes the login path untestable. The mitigating factor is that the bypass additionally requires ***REMOVED***JEST_WORKER_ID***REMOVED***, which a real server never has. Worth knowing: **anyone with filesystem access to the development database can read that admin row's hash**, because tests write into it. Treat the dev database as non-sensitive, or point tests at a throwaway database, if that assumption ever changes.

3. *****REMOVED***trust proxy***REMOVED*** deployment posture — MEDIUM (unchanged, pre-existing).** Currently correct, and that is precisely what makes the X-Forwarded-For test pass. If this service is ever placed behind a reverse proxy or load balancer, ***REMOVED***req.ip***REMOVED*** will collapse to the proxy address and the limiter will become either useless or, with ***REMOVED***trust proxy***REMOVED*** enabled blindly, spoofable again. The deployment topology must be chosen deliberately.

4. **Non-constant-time signature comparison — LOW (unchanged, pre-existing).** ***REMOVED***authMiddleware.ts:29***REMOVED*** compares the HMAC with ***REMOVED***!==***REMOVED*** rather than ***REMOVED***crypto.timingSafeEqual***REMOVED***. Not introduced by this work; low practical exploitability over a network.

5. **In-memory rate limiter — LOW/MEDIUM at scale (unchanged, pre-existing).** Per-process state; does not coordinate across replicas and resets on restart.

6. **Malformed JSON returns 500 instead of 400 — LOW (unchanged, pre-existing).** Cosmetic status-code issue in the error handler.

---

## Final Status

Both targeted application-level issues are closed:

- **Admin password fallback — eliminated.** The seed script now aborts with a clear error and creates no privileged account when ***REMOVED***ADMIN_PASSWORD***REMOVED*** is absent; verified by database inspection that no admin row and no fallback-derived hash are produced.
- **Test-only auth bypass — no longer reachable by configuration accident.** It now requires ***REMOVED***NODE_ENV=test***REMOVED*** **and** a live Jest worker **and** an explicit opt-in, and the server refuses to boot on the unsafe combinations. Production always performs real JWT verification.

Every previously-passing control was re-tested after the changes and still passes: all six JWT attack cases, IDOR, and the X-Forwarded-For rate-limit bypass. Both regression suites are green at 122/122 and a successful production build.

**This is not a claim that the system is 100% secure, and no score is assigned.** Verification was performed locally against a single instance on port 5099. Behaviour behind a reverse proxy, in the actual Docker topology, or at multi-replica scale was not tested. The credential in Git history remains a live, unresolved exposure, and items 2–6 above are unchanged and untested under those conditions.
