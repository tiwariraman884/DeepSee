# CIRM-07 — Replay-Resistant Device Authentication (Protocol v2)

**Date:** 2026-11-28  
**Status:** ***REMOVED***PASS***REMOVED*** (Software-First Stage I — Virtual Devices & Automated Tests)

---

## 1. Root Cause
Device authentication (***REMOVED***backend/src/lib/deviceAuth.ts***REMOVED***) previously relied solely on static pre-shared headers (***REMOVED***X-Device-Id***REMOVED*** ***REMOVED*** ***REMOVED***X-Device-Key***REMOVED***) without request signing, timestamp freshness checks, or nonce tracking, leaving captured requests vulnerable to replay attacks.

---

## 2. Protocol v2 Specification (***REMOVED***backend/src/lib/deviceAuth.ts***REMOVED***)

### 2.1 Required Headers
| Header | Description |
|---|---|
| ***REMOVED***X-Device-Id***REMOVED*** | Registered device ID (e.g. ***REMOVED***esp32_001***REMOVED***) |
| ***REMOVED***X-Device-Protocol***REMOVED*** | ***REMOVED***v2***REMOVED*** (or ***REMOVED***2***REMOVED***) |
| ***REMOVED***X-Device-Timestamp***REMOVED*** | Unix epoch seconds (or ms, normalised to seconds) |
| ***REMOVED***X-Device-Nonce***REMOVED*** | Unique per-request nonce (***REMOVED***^[A-Za-z0-9._:-]{8,128}$***REMOVED***) |
| ***REMOVED***X-Device-Signature***REMOVED*** | Lowercase hex HMAC-SHA256 signature (64 hex chars) |

### 2.2 Canonical Signing String
***REMOVED******REMOVED******REMOVED***text
v2
<UPPERCASE_METHOD>
<CANONICAL_PATH_WITHOUT_QUERY>
<X-Device-Timestamp>
<X-Device-Nonce>
<SHA256_HEX_OF_RAW_BODY>
***REMOVED******REMOVED******REMOVED***
Raw request bytes are captured in ***REMOVED***backend/src/app.ts***REMOVED*** via ***REMOVED***express.json({ verify })***REMOVED*** into ***REMOVED***req.rawBody***REMOVED***.

### 2.3 Verification Sequence
1. Validate header presence and nonce format (***REMOVED***400 INVALID_NONCE***REMOVED*** / ***REMOVED***401 DEVICE_AUTH_INCOMPLETE***REMOVED***).
2. Validate timestamp freshness against ***REMOVED***DEVICE_AUTH_WINDOW_SECONDS***REMOVED*** (default ***REMOVED***120***REMOVED***s; ***REMOVED***401 TIMESTAMP_OUT_OF_WINDOW***REMOVED***).
3. Look up device secret from ***REMOVED***ESP32_DEVICE_KEYS***REMOVED*** / ***REMOVED***ESP32_DEVICE_KEY***REMOVED*** (never stored in SQLite).
4. Compute expected HMAC-SHA256 and compare using ***REMOVED***crypto.timingSafeEqual***REMOVED*** (***REMOVED***403 INVALID_DEVICE_SIGNATURE***REMOVED*** on mismatch).
5. Atomically reserve ***REMOVED***(device_id, nonce)***REMOVED*** in SQLite ***REMOVED***device_nonces***REMOVED*** table after purging expired nonces (***REMOVED***403 REPLAY_DETECTED***REMOVED*** on ***REMOVED***PRIMARY KEY***REMOVED*** conflict).

### 2.4 Backward Compatibility & Strict Mode
- Legacy v1 (***REMOVED***X-Device-Key***REMOVED***) remains supported for un-upgraded bench firmware unless ***REMOVED***DEVICE_AUTH_REQUIRE_SIGNED=true***REMOVED*** is set, which rejects unsigned v1 requests with ***REMOVED***401 SIGNED_AUTH_REQUIRED***REMOVED***.

### 2.5 Simulator Compatibility (***REMOVED***ml/simulate_live_data.py***REMOVED***)
Updated ***REMOVED***sign_v2_headers()***REMOVED*** in ***REMOVED***ml/simulate_live_data.py***REMOVED*** to sign requests using Protocol v2 when ***REMOVED***DEEPSEA_DEVICE_SECRET***REMOVED*** or ***REMOVED***ESP32_DEVICE_KEY***REMOVED*** is configured.

---

## 3. Verification Evidence
- ***REMOVED***backend/src/__tests__/deviceReplayAuth.test.ts***REMOVED***:
  - Valid v2 HMAC-SHA256 request → ***REMOVED***202***REMOVED***.
  - Exact replay with same nonce → ***REMOVED***403 REPLAY_DETECTED***REMOVED***.
  - Stale timestamp outside window → ***REMOVED***401 TIMESTAMP_OUT_OF_WINDOW***REMOVED***.
  - Tampered request body → ***REMOVED***403 INVALID_DEVICE_SIGNATURE***REMOVED***.
  - Invalid nonce format → ***REMOVED***400 INVALID_NONCE***REMOVED***.
  - ***REMOVED***DEVICE_AUTH_REQUIRE_SIGNED=true***REMOVED*** rejects unsigned v1 → ***REMOVED***401 SIGNED_AUTH_REQUIRED***REMOVED***.
