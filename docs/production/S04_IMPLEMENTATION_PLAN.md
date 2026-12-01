# DeepSea Guardian — S04 Durable Event Processing Plan

**Date:** 2026-11-29  
**Branch:** `fix/critical-stabilization`  
**Scope:** Harden and verify PostgreSQL transactional outbox, worker claiming, retries, crash recovery, downstream idempotency, backpressure, and lifecycle cleanup.

| ID | Criterion | Implementation |
|---|---|---|
| **S04-01** | Durable event lifecycle and persistent processing state verified | `outbox_events` (`001_initial.sql`, `003_s04_outbox_hardening.sql`), `outbox.ts`, `sensorPipeline.ts` |
| **S04-02** | Concurrent worker claiming and ownership verified | `claimOutboxBatch` (`FOR UPDATE SKIP LOCKED`), `claim_token`, `renewOutboxLease`, `rowCount > 0` ack guards |
| **S04-03** | Bounded retries and permanent failure handling operational | `PermanentOutboxError` vs `transient`, jittered exponential backoff, `last_error` redaction, `/api/system/outbox/:id/redrive` |
| **S04-04** | Crash, restart and interrupted-processing recovery verified | Expired-claim reclamation + `processOutboxOnce` + `SensorConsumer` retry recovery |
| **S04-05** | Downstream idempotency and event correlation verified | `source_reading_id` unique indexes on `alerts` and `drone_inspections`, `correlation_id` on `outbox_events` |
| **S04-06** | Backpressure and worker lifecycle management verified | Configurable batch/concurrency/poll/lease/timeout, `shutdownSensorPipelineAsync()`, `GET /api/system/outbox` |
| **S04-07** | PostgreSQL, Docker and application regression verification passed | `s04DurableOutbox.test.ts`, full PG Jest suite, frontend build, Docker Compose E2E |
| **S04-08** | Event-processing documentation and pending-issue register updated | S04 docs + `MASTER_PHASE_TRACKER.md`, `PENDING_ISSUES_REGISTER.md`, `FINAL_PRODUCTION_CLOSURE.md` |
