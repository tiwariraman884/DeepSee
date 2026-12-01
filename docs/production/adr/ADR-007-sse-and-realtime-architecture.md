# ADR-007: SSE & Real-Time Communication Architecture

- **Status:** `ACCEPTED` (Single-node `SSEManager` now; Redis Pub/Sub only if horizontally scaled)
- **Context:** `SSEManager` (`backend/src/lib/sseManager.ts`) streams `sensor_update`, `anomaly_alert`, `drone_update`, `inspection_phase`, and `heartbeat` (15s) over HTTP `text/event-stream` with `MAX_SSE_CLIENTS=200`.
- **Problem:** Should DeepSea Guardian switch to WebSockets or add Redis Pub/Sub now?
- **Options Considered:**
  1. **Retain SSE (`SSEManager`) for single-node; add Redis Pub/Sub adapter only when scaling > 1 API instance.**
  2. **Replace SSE with Socket.io / WebSockets immediately.**
- **Recommended Decision:** Retain **SSE** (Option 1).
- **Reasoning:** Dashboard updates are unidirectional (server -> browser). SSE works natively over HTTP/1.1 & HTTP/2, auto-reconnects via `EventSource`, bypasses proxy/WS upgrade complexity, and already enforces connection caps (`503 SSE_CAPACITY`).
- **Trade-offs:** Browser HTTP/1.1 has a 6-connection-per-origin tab limit (mitigated by HTTP/2 or single multiplexed `/api/sensors/stream`). Multi-replica API deployments will need Redis Pub/Sub or PostgreSQL `LISTEN/NOTIFY` fan-out.
- **Security Implications:** `/api/sensors/stream` is currently an unauthenticated read-only feed bounded by `MAX_SSE_CLIENTS`; if sensitive tenant data is added later, enforce `requireAuth`.
- **Operational Implications:** Reverse proxies (Nginx/ALB) must disable response buffering (`X-Accel-Buffering: no`, already set) and configure idle timeouts > 60s.
- **Migration Implications:** None for S02; PostgreSQL `LISTEN/NOTIFY` can bridge worker -> API SSE on single/small deployments before Redis is needed.
- **Conditions for Reconsideration:** Bidirectional real-time control (e.g., live drone teleoperation) or > 200 concurrent SSE clients across multiple API containers.
