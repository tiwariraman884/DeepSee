# ADR-007: SSE & Real-Time Communication Architecture

- **Status:** ***REMOVED***ACCEPTED***REMOVED*** (Single-node ***REMOVED***SSEManager***REMOVED*** now; Redis Pub/Sub only if horizontally scaled)
- **Context:** ***REMOVED***SSEManager***REMOVED*** (***REMOVED***backend/src/lib/sseManager.ts***REMOVED***) streams ***REMOVED***sensor_update***REMOVED***, ***REMOVED***anomaly_alert***REMOVED***, ***REMOVED***drone_update***REMOVED***, ***REMOVED***inspection_phase***REMOVED***, and ***REMOVED***heartbeat***REMOVED*** (15s) over HTTP ***REMOVED***text/event-stream***REMOVED*** with ***REMOVED***MAX_SSE_CLIENTS=200***REMOVED***.
- **Problem:** Should DeepSea Guardian switch to WebSockets or add Redis Pub/Sub now?
- **Options Considered:**
  1. **Retain SSE (***REMOVED***SSEManager***REMOVED***) for single-node; add Redis Pub/Sub adapter only when scaling > 1 API instance.**
  2. **Replace SSE with Socket.io / WebSockets immediately.**
- **Recommended Decision:** Retain **SSE** (Option 1).
- **Reasoning:** Dashboard updates are unidirectional (server -> browser). SSE works natively over HTTP/1.1 & HTTP/2, auto-reconnects via ***REMOVED***EventSource***REMOVED***, bypasses proxy/WS upgrade complexity, and already enforces connection caps (***REMOVED***503 SSE_CAPACITY***REMOVED***).
- **Trade-offs:** Browser HTTP/1.1 has a 6-connection-per-origin tab limit (mitigated by HTTP/2 or single multiplexed ***REMOVED***/api/sensors/stream***REMOVED***). Multi-replica API deployments will need Redis Pub/Sub or PostgreSQL ***REMOVED***LISTEN/NOTIFY***REMOVED*** fan-out.
- **Security Implications:** ***REMOVED***/api/sensors/stream***REMOVED*** is currently an unauthenticated read-only feed bounded by ***REMOVED***MAX_SSE_CLIENTS***REMOVED***; if sensitive tenant data is added later, enforce ***REMOVED***requireAuth***REMOVED***.
- **Operational Implications:** Reverse proxies (Nginx/ALB) must disable response buffering (***REMOVED***X-Accel-Buffering: no***REMOVED***, already set) and configure idle timeouts > 60s.
- **Migration Implications:** None for S02; PostgreSQL ***REMOVED***LISTEN/NOTIFY***REMOVED*** can bridge worker -> API SSE on single/small deployments before Redis is needed.
- **Conditions for Reconsideration:** Bidirectional real-time control (e.g., live drone teleoperation) or > 200 concurrent SSE clients across multiple API containers.
