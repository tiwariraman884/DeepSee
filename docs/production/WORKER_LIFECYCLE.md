# DeepSea Guardian — Worker Lifecycle & Backpressure (S04-02, S04-06)

- **Atomic Claiming:** `claimOutboxBatch(batchSize, leaseSeconds, workerId)` selects `FOR UPDATE SKIP LOCKED` in a short ACID transaction and releases the DB connection before ML inference or downstream work.
- **Ownership & Lease Renewal:** `claim_token` (UUID) is checked on `renewOutboxLease`, `markOutboxDone`, and `markOutboxRetryOrDead` (`WHERE id = $1 AND claim_token = $2 AND status = 'processing'`). Stale workers receive `rowCount === 0` (`false`) and cannot overwrite newer owners.
- **Configurable Backpressure (`sensorPipeline.ts`):**
  - `OUTBOX_BATCH_SIZE` (default `10`, max `100`)
  - `OUTBOX_CONCURRENCY` (default `2`, max `16`)
  - `OUTBOX_POLL_MS` (default `250`, min `50`)
  - `OUTBOX_LEASE_SECONDS` (default `60`, min `10`)
  - `OUTBOX_PROCESSING_TIMEOUT_MS` (default `15000`, min `1000`)
- **Graceful Shutdown:** `shutdownSensorPipelineAsync()` clears the poll timer and awaits `activeDrainPromise` before closing the PostgreSQL pool or dropping test schemas.
- **Visibility:** `GET /api/system/outbox` (`requireAdmin`) returns `backpressure` config/in-flight stats, `outbox` status counts, `oldestPendingSeconds`, and up to 25 `dead` events.
