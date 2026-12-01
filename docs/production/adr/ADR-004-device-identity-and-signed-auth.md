# ADR-004: Device Identity, Credential Lifecycle & Signed Authentication

- **Status:** `IMPLEMENTED_V2_IN_GATE_C` (Lifecycle enhancements in backlog/S02+)
- **Context:** Gate C implemented Protocol v2 (`X-Device-Id`, `X-Device-Protocol: v2`, `X-Device-Timestamp`, `X-Device-Nonce`, `X-Device-Signature` HMAC-SHA256 over canonical method/path/timestamp/nonce/bodySHA256) with `device_nonces` persistence and `NODE_ENV=production` strict enforcement.
- **Problem:** How should device credentials, key rotation, revocation, and future physical firmware compatibility be managed in production?
- **Options Considered:**
  1. **Env-var static keys (`ESP32_DEVICE_KEYS`) only.**
  2. **Protocol v2 HMAC-SHA256 + DB-backed device registry (key_id + hashed/vaulted secret + status/revocation) + overlap rotation window.**
  3. **Mutual TLS (mTLS) client certificates.**
- **Recommended Decision:** Retain **Protocol v2 HMAC-SHA256** (Option 2 for lifecycle evolution), adding `key_id` support and device `status` (`active` / `revoked`) while keeping secrets out of plaintext DB tables (env/secret-manager).
- **Reasoning:** HMAC-SHA256 is lightweight enough for ESP32 microcontrollers (Stage II) and Python simulators, verified in Gate C (`GC-03`..`GC-06`, `GC-10`), and avoids PKI/CA renewal complexity of mTLS at 100–1,000 devices.
- **Trade-offs:** Shared-secret rotation requires dual-key overlap or device re-provisioning; clock skew beyond `±120s` requires NTP/SNTP on devices.
- **Security Implications:** Constant-time comparison, atomic nonce reservation, zero plaintext secrets in SQLite/logs.
- **Operational Implications:** Operators can revoke compromised devices without redeploying code once device registry status is DB-backed.
- **Migration Implications:** Protocol v2 headers and canonical string remain unchanged (`DEVICE_AUTH_PROTOCOL`).
- **Conditions for Reconsideration:** Fleet > 5,000 devices or regulatory requirement for hardware-backed asymmetric keys (TPM/ATECC608 + mTLS or ECDSA).
