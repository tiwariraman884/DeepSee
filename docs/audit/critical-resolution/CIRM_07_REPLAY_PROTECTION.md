# CIRM-07 — Replay-Resistant Device Authentication (Protocol v2)

**Date:** 2026-11-28  
**Status:** `PASS` (Software-First Stage I — Virtual Devices & Automated Tests)

---

## 1. Root Cause
Device authentication (`backend/src/lib/deviceAuth.ts`) previously relied solely on static pre-shared headers (`X-Device-Id` + `X-Device-Key`) without request signing, timestamp freshness checks, or nonce tracking, leaving captured requests vulnerable to replay attacks.

---

## 2. Protocol v2 Specification (`backend/src/lib/deviceAuth.ts`)

### 2.1 Required Headers
| Header | Description |
|---|---|
| `X-Device-Id` | Registered device ID (e.g. `esp32_001`) |
| `X-Device-Protocol` | `v2` (or `2`) |
| `X-Device-Timestamp` | Unix epoch seconds (or ms, normalised to seconds) |
| `X-Device-Nonce` | Unique per-request nonce (`^[A-Za-z0-9._:-]{8,128}$`) |
| `X-Device-Signature` | Lowercase hex HMAC-SHA256 signature (64 hex chars) |

### 2.2 Canonical Signing String
```text
v2
<UPPERCASE_METHOD>
<CANONICAL_PATH_WITHOUT_QUERY>
<X-Device-Timestamp>
<X-Device-Nonce>
<SHA256_HEX_OF_RAW_BODY>
```
Raw request bytes are captured in `backend/src/app.ts` via `express.json({ verify })` into `req.rawBody`.

### 2.3 Verification Sequence
1. Validate header presence and nonce format (`400 INVALID_NONCE` / `401 DEVICE_AUTH_INCOMPLETE`).
2. Validate timestamp freshness against `DEVICE_AUTH_WINDOW_SECONDS` (default `120`s; `401 TIMESTAMP_OUT_OF_WINDOW`).
3. Look up device secret from `ESP32_DEVICE_KEYS` / `ESP32_DEVICE_KEY` (never stored in SQLite).
4. Compute expected HMAC-SHA256 and compare using `crypto.timingSafeEqual` (`403 INVALID_DEVICE_SIGNATURE` on mismatch).
5. Atomically reserve `(device_id, nonce)` in SQLite `device_nonces` table after purging expired nonces (`403 REPLAY_DETECTED` on `PRIMARY KEY` conflict).

### 2.4 Backward Compatibility & Strict Mode
- Legacy v1 (`X-Device-Key`) remains supported for un-upgraded bench firmware unless `DEVICE_AUTH_REQUIRE_SIGNED=true` is set, which rejects unsigned v1 requests with `401 SIGNED_AUTH_REQUIRED`.

### 2.5 Simulator Compatibility (`ml/simulate_live_data.py`)
Updated `sign_v2_headers()` in `ml/simulate_live_data.py` to sign requests using Protocol v2 when `DEEPSEA_DEVICE_SECRET` or `ESP32_DEVICE_KEY` is configured.

---

## 3. Verification Evidence
- `backend/src/__tests__/deviceReplayAuth.test.ts`:
  - Valid v2 HMAC-SHA256 request → `202`.
  - Exact replay with same nonce → `403 REPLAY_DETECTED`.
  - Stale timestamp outside window → `401 TIMESTAMP_OUT_OF_WINDOW`.
  - Tampered request body → `403 INVALID_DEVICE_SIGNATURE`.
  - Invalid nonce format → `400 INVALID_NONCE`.
  - `DEVICE_AUTH_REQUIRE_SIGNED=true` rejects unsigned v1 → `401 SIGNED_AUTH_REQUIRED`.
