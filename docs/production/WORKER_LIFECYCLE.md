# DeepSea Guardian — Worker Lifecycle & Backpressure (S04-02, S04-06)

- **Atomic Claiming:** ***REMOVED***claimOutboxBatch(batchSize, leaseSeconds, workerId)***REMOVED*** selects ***REMOVED***FOR UPDATE SKIP LOCKED***REMOVED*** in a short ACID transaction and releases the DB connection before ML inference or downstream work.
- **Ownership & Lease Renewal:** ***REMOVED***claim_token***REMOVED*** (UUID) is checked on ***REMOVED***renewOutboxLease***REMOVED***, ***REMOVED***markOutboxDone***REMOVED***, and ***REMOVED***markOutboxRetryOrDead***REMOVED*** (***REMOVED***WHERE id = $1 AND claim_token = $2 AND status = 'processing'***REMOVED***). Stale workers receive ***REMOVED***rowCount === 0***REMOVED*** (***REMOVED***false***REMOVED***) and cannot overwrite newer owners.
- **Configurable Backpressure (***REMOVED***sensorPipeline.ts***REMOVED***):**
  - ***REMOVED***OUTBOX_BATCH_SIZE***REMOVED*** (default ***REMOVED***10***REMOVED***, max ***REMOVED***100***REMOVED***)
  - ***REMOVED***OUTBOX_CONCURRENCY***REMOVED*** (default ***REMOVED***2***REMOVED***, max ***REMOVED***16***REMOVED***)
  - ***REMOVED***OUTBOX_POLL_MS***REMOVED*** (default ***REMOVED***250***REMOVED***, min ***REMOVED***50***REMOVED***)
  - ***REMOVED***OUTBOX_LEASE_SECONDS***REMOVED*** (default ***REMOVED***60***REMOVED***, min ***REMOVED***10***REMOVED***)
  - ***REMOVED***OUTBOX_PROCESSING_TIMEOUT_MS***REMOVED*** (default ***REMOVED***15000***REMOVED***, min ***REMOVED***1000***REMOVED***)
- **Graceful Shutdown:** ***REMOVED***shutdownSensorPipelineAsync()***REMOVED*** clears the poll timer and awaits ***REMOVED***activeDrainPromise***REMOVED*** before closing the PostgreSQL pool or dropping test schemas.
- **Visibility:** ***REMOVED***GET /api/system/outbox***REMOVED*** (***REMOVED***requireAdmin***REMOVED***) returns ***REMOVED***backpressure***REMOVED*** config/in-flight stats, ***REMOVED***outbox***REMOVED*** status counts, ***REMOVED***oldestPendingSeconds***REMOVED***, and up to 25 ***REMOVED***dead***REMOVED*** events.
