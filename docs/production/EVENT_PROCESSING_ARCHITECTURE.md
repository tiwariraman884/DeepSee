# DeepSea Guardian — Event Processing Architecture (S04-01)

1. **Ingestion Transaction Boundary (***REMOVED***POST /api/sensors/ingest***REMOVED***):**
   - Inside one PostgreSQL transaction (***REMOVED***withDbTransaction***REMOVED***): reserves ***REMOVED***device_nonces***REMOVED***, inserts ***REMOVED***ingestion_records***REMOVED*** (***REMOVED***status = 'queued'***REMOVED***), and enqueues ***REMOVED***outbox_events***REMOVED*** (***REMOVED***status = 'pending'***REMOVED***, ***REMOVED***event_key = reading:<scopeId>:<readingId>***REMOVED***, ***REMOVED***correlation_id = readingId***REMOVED***).
   - HTTP ***REMOVED***202***REMOVED*** is returned only after ***REMOVED***COMMIT***REMOVED***; ***REMOVED***kickOutboxWorker()***REMOVED*** wakes the outbox poller immediately.
2. **Event Lifecycle States (***REMOVED***outbox_events.status***REMOVED***):**
   - ***REMOVED***pending***REMOVED*** -> ***REMOVED***processing***REMOVED*** (claimed with ***REMOVED***claim_token***REMOVED***, ***REMOVED***worker_id***REMOVED***, ***REMOVED***claim_expires_at***REMOVED***) -> ***REMOVED***done***REMOVED*** (***REMOVED***completed_at***REMOVED***) or ***REMOVED***pending***REMOVED*** (transient retry with ***REMOVED***next_attempt_at***REMOVED***) or ***REMOVED***dead***REMOVED*** (permanent error or ***REMOVED***attempts >= max_attempts***REMOVED***).
3. **In-Process EventBus Role:**
   - Used for local downstream handoffs (***REMOVED***ml.anomaly***REMOVED*** -> ***REMOVED***DroneDispatcher***REMOVED***, ***REMOVED***drone.inspection_ready***REMOVED*** -> ***REMOVED***InspectionSimulator***REMOVED***) and SSE fan-out (***REMOVED***sseManager***REMOVED***). Process memory is never the sole record of accepted telemetry.
