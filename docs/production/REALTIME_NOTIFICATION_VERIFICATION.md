# DeepSea Guardian — Real-Time Notification & SSE Verification (***REMOVED***T07-C***REMOVED***)

- **Implementation:** [sseManager.ts](file:///c:/Users/Lenovo/Desktop/DeepSea/backend/src/lib/sseManager.ts)
  - **Connection Cap:** ***REMOVED***MAX_SSE_CLIENTS = 200***REMOVED*** (fails closed before writing SSE headers so ***REMOVED***EventSource***REMOVED*** does not loop on ***REMOVED***200***REMOVED***).
  - **Heartbeat:** Every ***REMOVED***15,000 ms***REMOVED*** (***REMOVED***unref()***REMOVED***'d timer to prevent Nginx idle timeouts and Jest open handles).
  - **Disconnect Cleanup:** Dead sockets removed on write error and ***REMOVED***req.on('close')***REMOVED***.
- **Durability & Reconciliation:** SSE is a best-effort push channel; durable PostgreSQL tables (***REMOVED***sensor_readings***REMOVED***, ***REMOVED***alerts***REMOVED***, ***REMOVED***missions***REMOVED***, ***REMOVED***inspections***REMOVED***, ***REMOVED***outbox_events***REMOVED***) remain authoritative. Frontend hooks (***REMOVED***useActiveMissionSync***REMOVED***, ***REMOVED***/dashboard***REMOVED***, ***REMOVED***/alerts***REMOVED***, ***REMOVED***/drones***REMOVED***) re-hydrate from REST endpoints on mount/reconnect.
