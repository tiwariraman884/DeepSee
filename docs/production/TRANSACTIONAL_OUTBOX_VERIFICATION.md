# Transactional Outbox Verification (S02-03)

**Modules:** ***REMOVED***backend/src/db/outbox.ts***REMOVED***, ***REMOVED***backend/src/routes/sensors.ts***REMOVED***, ***REMOVED***backend/src/lib/deviceAuth.ts***REMOVED***, ***REMOVED***backend/src/lib/sensorPipeline.ts***REMOVED***, ***REMOVED***backend/src/lib/pipeline/sensorConsumer.ts***REMOVED***

---

## 1. Atomic Acceptance Transaction
In ***REMOVED***POST /api/sensors/ingest***REMOVED***, ***REMOVED***withDbTransaction***REMOVED*** executes on **one checked-out ***REMOVED***PoolClient***REMOVED*****:
1. Purges expired ***REMOVED***device_nonces***REMOVED*** and reserves ***REMOVED***(device_id, nonce)***REMOVED*** (***REMOVED***403 REPLAY_DETECTED***REMOVED*** on ***REMOVED***23505***REMOVED***).
2. Inserts ***REMOVED***(scope_id, reading_id, payload_hash, payload_json, response_json)***REMOVED*** into ***REMOVED***ingestion_records***REMOVED*** (***REMOVED***ON CONFLICT DO NOTHING***REMOVED*** -> checks ***REMOVED***payload_hash***REMOVED*** for ***REMOVED***409 IDEMPOTENCY_CONFLICT***REMOVED*** or ***REMOVED***200 duplicate***REMOVED***).
3. Enqueues ***REMOVED***outbox_events***REMOVED*** (***REMOVED***event_key = ingest:<scope>:<readingId>***REMOVED***, ***REMOVED***topic = 'sensor.reading'***REMOVED***).
4. ***REMOVED***COMMIT***REMOVED***s before returning ***REMOVED***202 queued***REMOVED*** and calling ***REMOVED***kickOutboxWorker()***REMOVED***.

---

## 2. Concurrency-Safe Worker & Recovery
- ***REMOVED***claimOutboxBatch(10, 60)***REMOVED*** runs a short transaction using ***REMOVED***FOR UPDATE SKIP LOCKED***REMOVED*** and sets ***REMOVED***claim_token***REMOVED*** ***REMOVED*** ***REMOVED***claim_expires_at = now() ***REMOVED*** 60s***REMOVED***.
- DB locks are released **before** ***REMOVED***SensorConsumer.handleReading()***REMOVED*** runs ML inference (***REMOVED***mlWorker.predict***REMOVED***).
- ***REMOVED***persistReading(): Promise<boolean>***REMOVED*** returns ***REMOVED***false***REMOVED*** on ***REMOVED***idx_sr_scope_reading***REMOVED*** (***REMOVED***23505***REMOVED***), suppressing duplicate ***REMOVED***ML_ANOMALY***REMOVED*** / ***REMOVED***alerts***REMOVED*** / ***REMOVED***drone_inspections***REMOVED*** side effects.

---

## 3. Verified Evidence
- ***REMOVED***pgConcurrency.test.ts***REMOVED***:
  - Mid-transaction rollback leaves 0 rows in ***REMOVED***device_nonces***REMOVED***, ***REMOVED***ingestion_records***REMOVED***, ***REMOVED***outbox_events***REMOVED***.
  - Two concurrent ***REMOVED***claimOutboxBatch***REMOVED*** workers claim disjoint sets (***REMOVED***overlap = []***REMOVED***).
  - Expired claim (***REMOVED***claim_expires_at < now()***REMOVED***) is reclaimed and marked ***REMOVED***done***REMOVED***.
- ***REMOVED***ingestIdempotency.test.ts***REMOVED*** (***REMOVED***GC-08***REMOVED***, ***REMOVED***GC-09***REMOVED***) ***REMOVED*** Docker Compose E2E (***REMOVED***outbox_done = 96***REMOVED***, ***REMOVED***readings = 96***REMOVED***, ***REMOVED***inspections = 1***REMOVED***).
