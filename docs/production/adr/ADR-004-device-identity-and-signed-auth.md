# ADR-004: Device Identity, Credential Lifecycle & Signed Authentication

- **Status:** ***REMOVED***IMPLEMENTED_V2_IN_GATE_C***REMOVED*** (Lifecycle enhancements in backlog/S02***REMOVED***)
- **Context:** Gate C implemented Protocol v2 (***REMOVED***X-Device-Id***REMOVED***, ***REMOVED***X-Device-Protocol: v2***REMOVED***, ***REMOVED***X-Device-Timestamp***REMOVED***, ***REMOVED***X-Device-Nonce***REMOVED***, ***REMOVED***X-Device-Signature***REMOVED*** HMAC-SHA256 over canonical method/path/timestamp/nonce/bodySHA256) with ***REMOVED***device_nonces***REMOVED*** persistence and ***REMOVED***NODE_ENV=production***REMOVED*** strict enforcement.
- **Problem:** How should device credentials, key rotation, revocation, and future physical firmware compatibility be managed in production?
- **Options Considered:**
  1. **Env-var static keys (***REMOVED***ESP32_DEVICE_KEYS***REMOVED***) only.**
  2. **Protocol v2 HMAC-SHA256 ***REMOVED*** DB-backed device registry (key_id ***REMOVED*** hashed/vaulted secret ***REMOVED*** status/revocation) ***REMOVED*** overlap rotation window.**
  3. **Mutual TLS (mTLS) client certificates.**
- **Recommended Decision:** Retain **Protocol v2 HMAC-SHA256** (Option 2 for lifecycle evolution), adding ***REMOVED***key_id***REMOVED*** support and device ***REMOVED***status***REMOVED*** (***REMOVED***active***REMOVED*** / ***REMOVED***revoked***REMOVED***) while keeping secrets out of plaintext DB tables (env/secret-manager).
- **Reasoning:** HMAC-SHA256 is lightweight enough for ESP32 microcontrollers (Stage II) and Python simulators, verified in Gate C (***REMOVED***GC-03***REMOVED***..***REMOVED***GC-06***REMOVED***, ***REMOVED***GC-10***REMOVED***), and avoids PKI/CA renewal complexity of mTLS at 100–1,000 devices.
- **Trade-offs:** Shared-secret rotation requires dual-key overlap or device re-provisioning; clock skew beyond ***REMOVED***±120s***REMOVED*** requires NTP/SNTP on devices.
- **Security Implications:** Constant-time comparison, atomic nonce reservation, zero plaintext secrets in SQLite/logs.
- **Operational Implications:** Operators can revoke compromised devices without redeploying code once device registry status is DB-backed.
- **Migration Implications:** Protocol v2 headers and canonical string remain unchanged (***REMOVED***DEVICE_AUTH_PROTOCOL***REMOVED***).
- **Conditions for Reconsideration:** Fleet > 5,000 devices or regulatory requirement for hardware-backed asymmetric keys (TPM/ATECC608 ***REMOVED*** mTLS or ECDSA).
