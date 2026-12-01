# DeepSea Guardian — Event Processing Architecture (S04-01)

1. **Ingestion Transaction Boundary (`POST /api/sensors/ingest`):**
   - Inside one PostgreSQL transaction (`withDbTransaction`): reserves `device_nonces`, inserts `ingestion_records` (`status = 'queued'`), and enqueues `outbox_events` (`status = 'pending'`, `event_key = reading:<scopeId>:<readingId>`, `correlation_id = readingId`).
   - HTTP `202` is returned only after `COMMIT`; `kickOutboxWorker()` wakes the outbox poller immediately.
2. **Event Lifecycle States (`outbox_events.status`):**
   - `pending` -> `processing` (claimed with `claim_token`, `worker_id`, `claim_expires_at`) -> `done` (`completed_at`) or `pending` (transient retry with `next_attempt_at`) or `dead` (permanent error or `attempts >= max_attempts`).
3. **In-Process EventBus Role:**
   - Used for local downstream handoffs (`ml.anomaly` -> `DroneDispatcher`, `drone.inspection_ready` -> `InspectionSimulator`) and SSE fan-out (`sseManager`). Process memory is never the sole record of accepted telemetry.
