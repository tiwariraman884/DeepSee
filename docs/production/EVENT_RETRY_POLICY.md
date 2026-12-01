# DeepSea Guardian — Event Retry & Failure Policy (S04-03)

- **Error Classification:**
  - `permanent` (`PermanentOutboxError` or schema/malformed payload errors): immediately transitions to `status = 'dead'`, `error_class = 'permanent'`, no retry loop.
  - `transient` (ML service unavailability, DB/network timeouts): transitions back to `status = 'pending'` with `error_class = 'transient'` while `attempts < max_attempts` (default `5`), or `dead` once `attempts >= max_attempts`.
- **Bounded Exponential Backoff + Jitter:** `min(300s, 2^attempts * 5s) * (1 ± 0.2)`.
- **ML Outage Guarantee:** When `mlReady=true` and `mlWorker.predict()` returns `status !== "success"`, `SensorConsumer.handleReading(..., { throwOnMlUnavailable: true })` throws so the outbox event is retried instead of silently marked `done`.
- **Credential Redaction:** `last_error` strips `postgresql://user:pass@` credentials before persistence.
- **Authorized Redrive:** `POST /api/system/outbox/:id/redrive` (`requireAdmin`) resets a `dead` event to `pending` (`attempts = 0`) and wakes the worker.
