# Transactional Outbox Verification (S02-03)

**Modules:** `backend/src/db/outbox.ts`, `backend/src/routes/sensors.ts`, `backend/src/lib/deviceAuth.ts`, `backend/src/lib/sensorPipeline.ts`, `backend/src/lib/pipeline/sensorConsumer.ts`

---

## 1. Atomic Acceptance Transaction
In `POST /api/sensors/ingest`, `withDbTransaction` executes on **one checked-out `PoolClient`**:
1. Purges expired `device_nonces` and reserves `(device_id, nonce)` (`403 REPLAY_DETECTED` on `23505`).
2. Inserts `(scope_id, reading_id, payload_hash, payload_json, response_json)` into `ingestion_records` (`ON CONFLICT DO NOTHING` -> checks `payload_hash` for `409 IDEMPOTENCY_CONFLICT` or `200 duplicate`).
3. Enqueues `outbox_events` (`event_key = ingest:<scope>:<readingId>`, `topic = 'sensor.reading'`).
4. `COMMIT`s before returning `202 queued` and calling `kickOutboxWorker()`.

---

## 2. Concurrency-Safe Worker & Recovery
- `claimOutboxBatch(10, 60)` runs a short transaction using `FOR UPDATE SKIP LOCKED` and sets `claim_token` + `claim_expires_at = now() + 60s`.
- DB locks are released **before** `SensorConsumer.handleReading()` runs ML inference (`mlWorker.predict`).
- `persistReading(): Promise<boolean>` returns `false` on `idx_sr_scope_reading` (`23505`), suppressing duplicate `ML_ANOMALY` / `alerts` / `drone_inspections` side effects.

---

## 3. Verified Evidence
- `pgConcurrency.test.ts`:
  - Mid-transaction rollback leaves 0 rows in `device_nonces`, `ingestion_records`, `outbox_events`.
  - Two concurrent `claimOutboxBatch` workers claim disjoint sets (`overlap = []`).
  - Expired claim (`claim_expires_at < now()`) is reclaimed and marked `done`.
- `ingestIdempotency.test.ts` (`GC-08`, `GC-09`) + Docker Compose E2E (`outbox_done = 96`, `readings = 96`, `inspections = 1`).
