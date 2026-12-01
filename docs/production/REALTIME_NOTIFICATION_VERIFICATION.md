# DeepSea Guardian — Real-Time Notification & SSE Verification (`T07-C`)

- **Implementation:** [sseManager.ts](file:///c:/Users/Lenovo/Desktop/DeepSea/backend/src/lib/sseManager.ts)
  - **Connection Cap:** `MAX_SSE_CLIENTS = 200` (fails closed before writing SSE headers so `EventSource` does not loop on `200`).
  - **Heartbeat:** Every `15,000 ms` (`unref()`'d timer to prevent Nginx idle timeouts and Jest open handles).
  - **Disconnect Cleanup:** Dead sockets removed on write error and `req.on('close')`.
- **Durability & Reconciliation:** SSE is a best-effort push channel; durable PostgreSQL tables (`sensor_readings`, `alerts`, `missions`, `inspections`, `outbox_events`) remain authoritative. Frontend hooks (`useActiveMissionSync`, `/dashboard`, `/alerts`, `/drones`) re-hydrate from REST endpoints on mount/reconnect.
