# DeepSea Guardian — S04 Durable Event Processing Plan

**Date:** 2026-11-29  
**Branch:** ***REMOVED***fix/critical-stabilization***REMOVED***  
**Scope:** Harden and verify PostgreSQL transactional outbox, worker claiming, retries, crash recovery, downstream idempotency, backpressure, and lifecycle cleanup.

| ID | Criterion | Implementation |
|---|---|---|
| **S04-01** | Durable event lifecycle and persistent processing state verified | ***REMOVED***outbox_events***REMOVED*** (***REMOVED***001_initial.sql***REMOVED***, ***REMOVED***003_s04_outbox_hardening.sql***REMOVED***), ***REMOVED***outbox.ts***REMOVED***, ***REMOVED***sensorPipeline.ts***REMOVED*** |
| **S04-02** | Concurrent worker claiming and ownership verified | ***REMOVED***claimOutboxBatch***REMOVED*** (***REMOVED***FOR UPDATE SKIP LOCKED***REMOVED***), ***REMOVED***claim_token***REMOVED***, ***REMOVED***renewOutboxLease***REMOVED***, ***REMOVED***rowCount > 0***REMOVED*** ack guards |
| **S04-03** | Bounded retries and permanent failure handling operational | ***REMOVED***PermanentOutboxError***REMOVED*** vs ***REMOVED***transient***REMOVED***, jittered exponential backoff, ***REMOVED***last_error***REMOVED*** redaction, ***REMOVED***/api/system/outbox/:id/redrive***REMOVED*** |
| **S04-04** | Crash, restart and interrupted-processing recovery verified | Expired-claim reclamation ***REMOVED*** ***REMOVED***processOutboxOnce***REMOVED*** ***REMOVED*** ***REMOVED***SensorConsumer***REMOVED*** retry recovery |
| **S04-05** | Downstream idempotency and event correlation verified | ***REMOVED***source_reading_id***REMOVED*** unique indexes on ***REMOVED***alerts***REMOVED*** and ***REMOVED***drone_inspections***REMOVED***, ***REMOVED***correlation_id***REMOVED*** on ***REMOVED***outbox_events***REMOVED*** |
| **S04-06** | Backpressure and worker lifecycle management verified | Configurable batch/concurrency/poll/lease/timeout, ***REMOVED***shutdownSensorPipelineAsync()***REMOVED***, ***REMOVED***GET /api/system/outbox***REMOVED*** |
| **S04-07** | PostgreSQL, Docker and application regression verification passed | ***REMOVED***s04DurableOutbox.test.ts***REMOVED***, full PG Jest suite, frontend build, Docker Compose E2E |
| **S04-08** | Event-processing documentation and pending-issue register updated | S04 docs ***REMOVED*** ***REMOVED***MASTER_PHASE_TRACKER.md***REMOVED***, ***REMOVED***PENDING_ISSUES_REGISTER.md***REMOVED***, ***REMOVED***FINAL_PRODUCTION_CLOSURE.md***REMOVED*** |
