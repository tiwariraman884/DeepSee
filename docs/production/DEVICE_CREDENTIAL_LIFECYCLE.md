# DeepSea Guardian — Device Credential Lifecycle (S05-03)

- **Signing Secrets Storage:** Signing secrets are injected via environment (`ESP32_DEVICE_KEYS`, `ESP32_ROTATING_KEYS`) and **never stored in plaintext** in PostgreSQL or SQLite. `device_credentials` stores only SHA-256 key fingerprints (`active_key_hash`, `previous_key_hash`), `status`, `key_version`, `grace_until`, `rotated_at`, and `revoked_at`.
- **Revocation:** `POST /api/system/devices/:id/revoke` (`requireAdmin`) or `ESP32_REVOKED_DEVICES` immediately blocks both Protocol v2 and legacy v1 requests with `403 DEVICE_REVOKED`.
- **Rotation:** `POST /api/system/devices/:id/rotate` (`requireAdmin`) + `ESP32_ROTATING_KEYS` supports overlapping grace-window verification without dropping in-flight telemetry.
- **Nonce Retention & Cleanup:** `device_nonces` purges only `expires_at < nowSec - 60`, guaranteeing an active `±120s` replay window cannot be reopened.
