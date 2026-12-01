# DeepSea Guardian — Future Hardware Communication Architecture (`T07-F`)

- **Current Implemented Interfaces (Software-First):**
  - **Telemetry Ingestion:** `POST /api/sensors/ingest` using Protocol v2 HMAC-SHA256 (`X-Device-Id`, `X-Device-Timestamp` ±120s window, `X-Device-Nonce`, `X-Device-Signature` over raw body) backed by `device_credentials` and `device_nonces`.
  - **Mission Control & Fleet:** Authenticated REST APIs (`/api/missions/*`, `/api/drones/*`) with persistent PostgreSQL lifecycle and atomic drone reservation.
  - **Notifications:** `SSEManager` (`/api/sensors/stream`) + durable REST reconciliation.
- **Future Physical Hardware & Underwater Drone Readiness:**
  - **Surface / Coastal Gateways:** Future physical ESP32/buoy nodes can use **MQTT over TLS (mTLS / per-device client certs)** or signed HTTPS with exponential-backoff offline ring-buffering, preserving idempotent `readingId` deduplication on reconnect.
  - **Underwater Acoustic / Tethered Constraints:** Ordinary Wi-Fi, cellular, RF, and GPS **do not propagate underwater**. Underwater vehicles require either (a) **optical/copper tether** for high-bandwidth live control, (b) **acoustic modems** for low-bitrate status/abort commands, or (c) **on-device autonomy** with surface-gateway sync (GPS fix + telemetry burst upon surfacing).
  - **Command Safety:** Future physical mission commands must enforce command expiry (`expiresAt`), explicit operator authorization, idempotent `commandId` acknowledgements, and autonomous fail-safe return-to-surface on communication loss. Physical actuation remains **disabled** in software-first mode.
