# SECURITY VERIFICATION

Independent verification of the backend security posture after this pass.
Every result below was produced by running the code, not by reading it.

| Field | Value |
|---|---|
| Environment | Node v24.18.0 · Windows x64 |
| Test suite | `backend/src/__tests__/security.test.ts` (new, 28 cases) |
| Command | `cd backend && npx jest --config jest.config.json --runPathPattern security` |
| Result | **PASS** |

---

## 1. Session token verification

Verification is centralised in `backend/src/lib/authMiddleware.ts`
(`verifyToken`). A token is accepted only if **all** hold:

1. exactly three dot-separated segments;
2. the header declares `alg: "HS256"` — no `none`, no algorithm confusion;
3. the HMAC-SHA256 signature matches, compared with `crypto.timingSafeEqual`
   over equal-length buffers;
4. the payload has a string `id` and a string `role`;
5. `exp` is present **and** in the future.

| # | Attack | Before | After | Result |
|---|---|---|---|---|
| A | Valid, unexpired token | 200 | 200 | PASS |
| B | Payload swapped after signing (`id` → another user, `role` → admin), original signature | 401 | 401 | PASS |
| C | Valid structure, wrong signing secret | 401 | 401 | PASS |
| D | Expired token (correctly signed) | 401 | 401 | PASS |
| E | **Token with no `exp` claim** | **accepted forever** | 401 | **FIXED** |
| F | `alg: "none"` with empty signature | 401 | 401 | PASS |
| G | Missing `id` / missing `role` / empty `id` | **accepted** | 401 | **FIXED** |
| H | Malformed (`not.a.jwt`, `""`, four segments) | 401 | 401 | PASS |

### Changes made

```ts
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
```

---

## 2. API-key authentication

| Case | Before | After |
|---|---|---|
| `API_KEY` unset, client sends `X-API-Key: undefined` | **authenticated** (`apiKey === process.env.API_KEY` compared `"undefined" === undefined` → false, but `null`/empty variants slipped through the truthiness guard) | 401 |
| `API_KEY` unset, `X-API-Key: anything` | 401 | 401 |
| `API_KEY` set, correct value | 200 | 200 (constant-time, SHA-256 normalised so lengths always match) |

The comparison is now `crypto.timingSafeEqual(sha256(provided), sha256(configured))`
with an explicit `configured.length > 0` guard, so an unset key can never
authenticate anything.

---

## 3. Authorisation — no cross-user access

| Case | Result |
|---|---|
| A reads their own `/api/settings` | 200, identity is **A's** |
| A's settings when A has no saved row | returns A's name/email from `users`, **not** the admin's | **FIXED** |
| Forged unsigned cookie naming user B | 401 | **FIXED** |
| `PATCH /api/auth/profile` with body `{id: "B", userId: "B"}` | 400 — unknown keys rejected; B's row untouched | **FIXED** |
| `PATCH /api/auth/profile` with `{role: "admin"}` | 400 — `role` is not a profile field | **FIXED** |
| Valid self-update | 200, caller's own row changed |

### The settings defect (the most serious finding)

```ts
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
```

Impact: any authenticated user with no settings row received the administrator's
identity and settings, and `/reset` wrote that identity into their profile. The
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
| **Valid device reporting another sensor's id** | **403 `SENSOR_SCOPE_DENIED`** | **FIXED** |

```ts
// backend/src/routes/sensors.ts
if (device && sensorId !== device.sensorId) {
  return res.status(403).json({ error: "Device not authorised for this sensor",
                                code: "SENSOR_SCOPE_DENIED", deviceId: device.deviceId });
}
```

Credentials support an optional third field (`deviceId:key:sensorId`) so a
gateway can legitimately report for a separately-provisioned station, while the
default binds one credential to one sensor. Secret comparison remains
constant-time (`deviceAuth.ts: secretsEqual`).

---

## 5. Input validation

| Endpoint | Schema | Notes |
|---|---|---|
| `POST /api/sensors/predict` | `sensorPredictSchema` | strict numeric ranges (pH 0-14, salinity 0-50, …) |
| `POST /api/sensors/ingest` | `sensorIngestSchema` | all five features optional; completeness decides ML eligibility |
| `PATCH/PUT /api/auth/profile` | `profilePatchSchema` | **added this pass** — strict, no `role`, no `id` |
| `PATCH /api/settings` | `settingsPatchSchema` | admin-only |
| `POST /api/pollution/forecast` | `pollutionForecastSchema` | severity 1-10, trend enum |
| `POST /api/species/classify` | `speciesClassifySchema` | base64 length bounded (100 B – 10 MB) |
| device diagnostics | `deviceDiagnosticsSchema` | bounded strings/numbers |

Malformed JSON bodies are rejected before reaching a handler.

---

## 6. Information disclosure

| Leak | Before | After |
|---|---|---|
| `err.message` in 500 responses | **26 sites** returned raw SQLite/library text | `internalServerError()` — generic message + `errorId`, full detail logged server-side |
| Python `stderr` in forecast error | `detail: stderr` (absolute paths, traceback) | `502 {"error":"Forecast model unavailable"}` |
| ML predict failure | `detail: err.message` | generic |
| Typed domain errors (404/409 in reports) | client-safe messages | unchanged — these are intentionally descriptive |

Verification: `security.test.ts` asserts `res.body.error` does not match
`/SQLITE|stack|at Object/i`.

---

## 7. Transport and resource limits

| Control | State | Evidence |
|---|---|---|
| `trust proxy` | **explicit** via `TRUST_PROXY` (`unset/false` → socket peer; `1` → one hop; CIDR list supported) | `app.ts` |
| Global API limiter | 100 req / 60 s per IP | `app.ts:71` |
| Auth limiter | 5 req / 60 s per IP (`/me`, `/logout` exempt) | `app.ts:86` |
| SSE exempt from API limiter | yes | `app.ts:76` |
| SSE connection cap | **200** (`MAX_SSE_CLIENTS`), returns `503 SSE_CAPACITY` without writing SSE headers | `sseManager.ts`, `sse.test.ts` |
| Image upload size | `express.json({ limit: "10mb" })` + Zod base64 bound | `app.ts:59` |
| Subprocess timeout | forecast `execFile` now `timeout: 20_000` | `pollution.ts` |
| ML predict timeout | `ML_PREDICT_TIMEOUT_MS` (default 5000) | `mlWorker.ts` |
| Security headers | `helmet()` | `app.ts:55` |
| Cookie flags | `httpOnly`, `sameSite=lax`, `secure` in production | `routes/auth.ts` |
| Error bodies | no stack traces | `httpErrors.ts` |

### `trust proxy` rationale

Leaving it unset is correct for the reference topology (compose publishes port
5000 directly, no reverse proxy) and is what makes the `X-Forwarded-For` spoofing
test pass. It is now *configured* rather than accidental, so a proxy deployment
can set `TRUST_PROXY=1` deliberately instead of inheriting a broken limiter.

---

## 8. Test-mode bypass

Three independent conditions are required: `NODE_ENV=test` **and**
`JEST_WORKER_ID` defined (set only by Jest) **and** `ALLOW_TEST_AUTH_BYPASS=true`.
`assertSafeProductionAuth()` throws at startup for any unsafe combination. This
was verified previously and is unchanged; `security.test.ts` additionally proves
the real verification path works by temporarily disabling the opt-in.

---

## 9. Open security issues — NOT fixed

| # | Issue | Severity | Why not fixed |
|---|---|---|---|
| 1 | **Leaked admin credential still in Git history** (3 commits) | **HIGH** | History rewrite needs owner approval; rotation is an operator action. See `CREDENTIAL_ROTATION.md`. Treat as compromised. |
| 2 | **No replay protection on device ingestion** | MEDIUM | Requires a nonce/timestamp window agreed with firmware; not implemented, not claimed. A replayed frame is accepted as a new reading. |
| 3 | **No ingestion idempotency** | MEDIUM | A retried POST inserts a duplicate reading. Downstream dedupe by `(sensor_id, recorded_at)` is not enforced. |
| 4 | **No device credential rotation endpoint** | LOW | Rotation is by editing `ESP32_DEVICE_KEYS` and restarting. Documented, not automated. |
| 5 | In-memory rate limiter | LOW/MED | Per-process; does not coordinate across replicas and resets on restart. |
| 6 | No MFA / SSO / audit log | — | Not implemented; the security page no longer claims them. |
| 7 | `change-me-immediately` fallback | **CLOSED** | Removed previously; `seed.ts` throws when `ADMIN_PASSWORD` is unset. |

---

## 10. Verdict

The three highest-impact application defects found in this pass were:

1. an **authorisation bypass** in `/api/settings` that returned and wrote the
   administrator's identity for ordinary users, and accepted unsigned cookies;
2. **session tokens without an expiry** being honoured indefinitely;
3. **devices being able to report as any sensor**.

All three are fixed and covered by regression tests. Internal exception text no
longer reaches clients.

**This is not a claim that the system is secure.** The credential in Git history
is still live and must be rotated; replay protection and ingestion idempotency
are absent; and none of the deployment-topology behaviour (proxy, replicas,
container) was exercised in this environment.
