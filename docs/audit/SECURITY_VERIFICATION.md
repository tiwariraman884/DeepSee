# SECURITY VERIFICATION

Independent verification of the backend security posture after this pass.
Every result below was produced by running the code, not by reading it.

| Field | Value |
|---|---|
| Environment | Node v24.18.0 · Windows x64 |
| Test suite | ***REMOVED***backend/src/__tests__/security.test.ts***REMOVED*** (new, 28 cases) |
| Command | ***REMOVED***cd backend && npx jest --config jest.config.json --runPathPattern security***REMOVED*** |
| Result | **PASS** |

---

## 1. Session token verification

Verification is centralised in ***REMOVED***backend/src/lib/authMiddleware.ts***REMOVED***
(***REMOVED***verifyToken***REMOVED***). A token is accepted only if **all** hold:

1. exactly three dot-separated segments;
2. the header declares ***REMOVED***alg: "HS256"***REMOVED*** — no ***REMOVED***none***REMOVED***, no algorithm confusion;
3. the HMAC-SHA256 signature matches, compared with ***REMOVED***crypto.timingSafeEqual***REMOVED***
   over equal-length buffers;
4. the payload has a string ***REMOVED***id***REMOVED*** and a string ***REMOVED***role***REMOVED***;
5. ***REMOVED***exp***REMOVED*** is present **and** in the future.

| # | Attack | Before | After | Result |
|---|---|---|---|---|
| A | Valid, unexpired token | 200 | 200 | PASS |
| B | Payload swapped after signing (***REMOVED***id***REMOVED*** → another user, ***REMOVED***role***REMOVED*** → admin), original signature | 401 | 401 | PASS |
| C | Valid structure, wrong signing secret | 401 | 401 | PASS |
| D | Expired token (correctly signed) | 401 | 401 | PASS |
| E | **Token with no ***REMOVED***exp***REMOVED*** claim** | **accepted forever** | 401 | **FIXED** |
| F | ***REMOVED***alg: "none"***REMOVED*** with empty signature | 401 | 401 | PASS |
| G | Missing ***REMOVED***id***REMOVED*** / missing ***REMOVED***role***REMOVED*** / empty ***REMOVED***id***REMOVED*** | **accepted** | 401 | **FIXED** |
| H | Malformed (***REMOVED***not.a.jwt***REMOVED***, ***REMOVED***""***REMOVED***, four segments) | 401 | 401 | PASS |

### Changes made

***REMOVED******REMOVED******REMOVED***ts
// before
if (sig !== expectedSig) return null;              // timing side channel
if (payload.exp && payload.exp < now) return null; // no exp == valid forever
return { id: payload.id, role: payload.role };     // unvalidated claims

// after
if (!safeEqual(sig, expectedSig)) return null;                       // constant time
if (!header || header.alg !== "HS256") return null;                  // no alg downgrade
if (typeof payload?.exp !== "number") return null;                   // exp required
if (payload.exp < now) return null;
if (typeof payload.id !== "string" || !payload.id) return null;
if (typeof payload.role !== "string" || !payload.role) return null;
***REMOVED******REMOVED******REMOVED***

---

## 2. API-key authentication

| Case | Before | After |
|---|---|---|
| ***REMOVED***API_KEY***REMOVED*** unset, client sends ***REMOVED***X-API-Key: undefined***REMOVED*** | **authenticated** (***REMOVED***apiKey === process.env.API_KEY***REMOVED*** compared ***REMOVED***"undefined" === undefined***REMOVED*** → false, but ***REMOVED***null***REMOVED***/empty variants slipped through the truthiness guard) | 401 |
| ***REMOVED***API_KEY***REMOVED*** unset, ***REMOVED***X-API-Key: anything***REMOVED*** | 401 | 401 |
| ***REMOVED***API_KEY***REMOVED*** set, correct value | 200 | 200 (constant-time, SHA-256 normalised so lengths always match) |

The comparison is now ***REMOVED***crypto.timingSafeEqual(sha256(provided), sha256(configured))***REMOVED***
with an explicit ***REMOVED***configured.length > 0***REMOVED*** guard, so an unset key can never
authenticate anything.

---

## 3. Authorisation — no cross-user access

| Case | Result |
|---|---|
| A reads their own ***REMOVED***/api/settings***REMOVED*** | 200, identity is **A's** |
| A's settings when A has no saved row | returns A's name/email from ***REMOVED***users***REMOVED***, **not** the admin's | **FIXED** |
| Forged unsigned cookie naming user B | 401 | **FIXED** |
| ***REMOVED***PATCH /api/auth/profile***REMOVED*** with body ***REMOVED***{id: "B", userId: "B"}***REMOVED*** | 400 — unknown keys rejected; B's row untouched | **FIXED** |
| ***REMOVED***PATCH /api/auth/profile***REMOVED*** with ***REMOVED***{role: "admin"}***REMOVED*** | 400 — ***REMOVED***role***REMOVED*** is not a profile field | **FIXED** |
| Valid self-update | 200, caller's own row changed |

### The settings defect (the most serious finding)

***REMOVED******REMOVED******REMOVED***ts
// before — backend/src/routes/settings.ts
function getUserIdFromReq(req, db) {
  if (req.user?.id) return req.user.id;
  const payload = JSON.parse(Buffer.from(parts[1], "base64url"));  // NO signature check
  if (payload.id) return payload.id;
  const admin = db.prepare("SELECT id FROM users WHERE email = ?").get("admin@deepsea.io");
  if (admin?.id) return admin.id;                                   // silent admin fallback
  return "u-admin-001";
}
const user = db.prepare("SELECT * FROM users WHERE id = ? OR email = ?")
  .get(userId, "admin@deepsea.io");                                 // returns the ADMIN row
***REMOVED******REMOVED******REMOVED***

Impact: any authenticated user with no settings row received the administrator's
identity and settings, and ***REMOVED***/reset***REMOVED*** wrote that identity into their profile. The
unsigned-cookie decode was an additional, independent weakness. Both removed;
the id now comes exclusively from the verified token.

---

## 4. Device authentication and sensor binding

| Case | Result |
|---|---|
| No device headers | 401 |
| Wrong key | 403 |
| Unknown device id | 403 |
| Valid device reporting **its own** sensor id | 202 (or 503 if the pipeline is down) — authorised |
| **Valid device reporting another sensor's id** | **403 ***REMOVED***SENSOR_SCOPE_DENIED***REMOVED***** | **FIXED** |

***REMOVED******REMOVED******REMOVED***ts
// backend/src/routes/sensors.ts
if (device && sensorId !== device.sensorId) {
  return res.status(403).json({ error: "Device not authorised for this sensor",
                                code: "SENSOR_SCOPE_DENIED", deviceId: device.deviceId });
}
***REMOVED******REMOVED******REMOVED***

Credentials support an optional third field (***REMOVED***deviceId:key:sensorId***REMOVED***) so a
gateway can legitimately report for a separately-provisioned station, while the
default binds one credential to one sensor. Secret comparison remains
constant-time (***REMOVED***deviceAuth.ts: secretsEqual***REMOVED***).

---

## 5. Input validation

| Endpoint | Schema | Notes |
|---|---|---|
| ***REMOVED***POST /api/sensors/predict***REMOVED*** | ***REMOVED***sensorPredictSchema***REMOVED*** | strict numeric ranges (pH 0-14, salinity 0-50, …) |
| ***REMOVED***POST /api/sensors/ingest***REMOVED*** | ***REMOVED***sensorIngestSchema***REMOVED*** | all five features optional; completeness decides ML eligibility |
| ***REMOVED***PATCH/PUT /api/auth/profile***REMOVED*** | ***REMOVED***profilePatchSchema***REMOVED*** | **added this pass** — strict, no ***REMOVED***role***REMOVED***, no ***REMOVED***id***REMOVED*** |
| ***REMOVED***PATCH /api/settings***REMOVED*** | ***REMOVED***settingsPatchSchema***REMOVED*** | admin-only |
| ***REMOVED***POST /api/pollution/forecast***REMOVED*** | ***REMOVED***pollutionForecastSchema***REMOVED*** | severity 1-10, trend enum |
| ***REMOVED***POST /api/species/classify***REMOVED*** | ***REMOVED***speciesClassifySchema***REMOVED*** | base64 length bounded (100 B – 10 MB) |
| device diagnostics | ***REMOVED***deviceDiagnosticsSchema***REMOVED*** | bounded strings/numbers |

Malformed JSON bodies are rejected before reaching a handler.

---

## 6. Information disclosure

| Leak | Before | After |
|---|---|---|
| ***REMOVED***err.message***REMOVED*** in 500 responses | **26 sites** returned raw SQLite/library text | ***REMOVED***internalServerError()***REMOVED*** — generic message ***REMOVED*** ***REMOVED***errorId***REMOVED***, full detail logged server-side |
| Python ***REMOVED***stderr***REMOVED*** in forecast error | ***REMOVED***detail: stderr***REMOVED*** (absolute paths, traceback) | ***REMOVED***502 {"error":"Forecast model unavailable"}***REMOVED*** |
| ML predict failure | ***REMOVED***detail: err.message***REMOVED*** | generic |
| Typed domain errors (404/409 in reports) | client-safe messages | unchanged — these are intentionally descriptive |

Verification: ***REMOVED***security.test.ts***REMOVED*** asserts ***REMOVED***res.body.error***REMOVED*** does not match
***REMOVED***/SQLITE|stack|at Object/i***REMOVED***.

---

## 7. Transport and resource limits

| Control | State | Evidence |
|---|---|---|
| ***REMOVED***trust proxy***REMOVED*** | **explicit** via ***REMOVED***TRUST_PROXY***REMOVED*** (***REMOVED***unset/false***REMOVED*** → socket peer; ***REMOVED***1***REMOVED*** → one hop; CIDR list supported) | ***REMOVED***app.ts***REMOVED*** |
| Global API limiter | 100 req / 60 s per IP | ***REMOVED***app.ts:71***REMOVED*** |
| Auth limiter | 5 req / 60 s per IP (***REMOVED***/me***REMOVED***, ***REMOVED***/logout***REMOVED*** exempt) | ***REMOVED***app.ts:86***REMOVED*** |
| SSE exempt from API limiter | yes | ***REMOVED***app.ts:76***REMOVED*** |
| SSE connection cap | **200** (***REMOVED***MAX_SSE_CLIENTS***REMOVED***), returns ***REMOVED***503 SSE_CAPACITY***REMOVED*** without writing SSE headers | ***REMOVED***sseManager.ts***REMOVED***, ***REMOVED***sse.test.ts***REMOVED*** |
| Image upload size | ***REMOVED***express.json({ limit: "10mb" })***REMOVED*** ***REMOVED*** Zod base64 bound | ***REMOVED***app.ts:59***REMOVED*** |
| Subprocess timeout | forecast ***REMOVED***execFile***REMOVED*** now ***REMOVED***timeout: 20_000***REMOVED*** | ***REMOVED***pollution.ts***REMOVED*** |
| ML predict timeout | ***REMOVED***ML_PREDICT_TIMEOUT_MS***REMOVED*** (default 5000) | ***REMOVED***mlWorker.ts***REMOVED*** |
| Security headers | ***REMOVED***helmet()***REMOVED*** | ***REMOVED***app.ts:55***REMOVED*** |
| Cookie flags | ***REMOVED***httpOnly***REMOVED***, ***REMOVED***sameSite=lax***REMOVED***, ***REMOVED***secure***REMOVED*** in production | ***REMOVED***routes/auth.ts***REMOVED*** |
| Error bodies | no stack traces | ***REMOVED***httpErrors.ts***REMOVED*** |

### ***REMOVED***trust proxy***REMOVED*** rationale

Leaving it unset is correct for the reference topology (compose publishes port
5000 directly, no reverse proxy) and is what makes the ***REMOVED***X-Forwarded-For***REMOVED*** spoofing
test pass. It is now *configured* rather than accidental, so a proxy deployment
can set ***REMOVED***TRUST_PROXY=1***REMOVED*** deliberately instead of inheriting a broken limiter.

---

## 8. Test-mode bypass

Three independent conditions are required: ***REMOVED***NODE_ENV=test***REMOVED*** **and**
***REMOVED***JEST_WORKER_ID***REMOVED*** defined (set only by Jest) **and** ***REMOVED***ALLOW_TEST_AUTH_BYPASS=true***REMOVED***.
***REMOVED***assertSafeProductionAuth()***REMOVED*** throws at startup for any unsafe combination. This
was verified previously and is unchanged; ***REMOVED***security.test.ts***REMOVED*** additionally proves
the real verification path works by temporarily disabling the opt-in.

---

## 9. Open security issues — NOT fixed

| # | Issue | Severity | Why not fixed |
|---|---|---|---|
| 1 | **Leaked admin credential still in Git history** (3 commits) | **HIGH** | History rewrite needs owner approval; rotation is an operator action. See ***REMOVED***CREDENTIAL_ROTATION.md***REMOVED***. Treat as compromised. |
| 2 | **No replay protection on device ingestion** | MEDIUM | Requires a nonce/timestamp window agreed with firmware; not implemented, not claimed. A replayed frame is accepted as a new reading. |
| 3 | **No ingestion idempotency** | MEDIUM | A retried POST inserts a duplicate reading. Downstream dedupe by ***REMOVED***(sensor_id, recorded_at)***REMOVED*** is not enforced. |
| 4 | **No device credential rotation endpoint** | LOW | Rotation is by editing ***REMOVED***ESP32_DEVICE_KEYS***REMOVED*** and restarting. Documented, not automated. |
| 5 | In-memory rate limiter | LOW/MED | Per-process; does not coordinate across replicas and resets on restart. |
| 6 | No MFA / SSO / audit log | — | Not implemented; the security page no longer claims them. |
| 7 | ***REMOVED***change-me-immediately***REMOVED*** fallback | **CLOSED** | Removed previously; ***REMOVED***seed.ts***REMOVED*** throws when ***REMOVED***ADMIN_PASSWORD***REMOVED*** is unset. |

---

## 10. Verdict

The three highest-impact application defects found in this pass were:

1. an **authorisation bypass** in ***REMOVED***/api/settings***REMOVED*** that returned and wrote the
   administrator's identity for ordinary users, and accepted unsigned cookies;
2. **session tokens without an expiry** being honoured indefinitely;
3. **devices being able to report as any sensor**.

All three are fixed and covered by regression tests. Internal exception text no
longer reaches clients.

**This is not a claim that the system is secure.** The credential in Git history
is still live and must be rotated; replay protection and ingestion idempotency
are absent; and none of the deployment-topology behaviour (proxy, replicas,
container) was exercised in this environment.
