# CIRM-06 — Durable Ingestion Idempotency

**Date:** 2026-11-28  
**Status:** ***REMOVED***PASS***REMOVED*** (Software-First Stage I — Virtual Devices & Automated Tests)

---

## 1. Root Cause
***REMOVED***POST /api/sensors/ingest***REMOVED*** previously published every valid request directly to the in-process ***REMOVED***EventBus***REMOVED*** without a client-supplied idempotency key or database-level uniqueness constraint. Network retries or duplicate dispatches from devices or simulators caused duplicate ***REMOVED***sensor_readings***REMOVED*** rows, duplicate anomaly alerts, and duplicate drone dispatches.

---

## 2. Solution Implemented

### 2.1 Ingestion Contract
- Optional ***REMOVED***readingId***REMOVED*** in request body (***REMOVED***^[A-Za-z0-9._:-]***REMOVED***$***REMOVED***, max 128 chars) or ***REMOVED***X-Idempotency-Key***REMOVED*** header.
- If both are supplied and differ, returns ***REMOVED***400 READING_ID_MISMATCH***REMOVED***.
- Legacy/manual requests without ***REMOVED***readingId***REMOVED*** remain backward-compatible.

### 2.2 Database Schema (***REMOVED***backend/src/db/index.ts***REMOVED***)
Additive, backward-compatible migrations:
1. ***REMOVED***sensor_readings.reading_id TEXT***REMOVED*** and ***REMOVED***sensor_readings.payload_hash TEXT***REMOVED***.
2. Partial unique index ***REMOVED***idx_sr_scope_reading***REMOVED*** on ***REMOVED***(COALESCE(device_id, sensor_id), reading_id) WHERE reading_id IS NOT NULL***REMOVED***.
3. ***REMOVED***ingestion_records***REMOVED*** table (***REMOVED***PRIMARY KEY (scope_id, reading_id)***REMOVED***) storing ***REMOVED***payload_hash***REMOVED***, ***REMOVED***status***REMOVED*** (***REMOVED***queued***REMOVED*** → ***REMOVED***persisted***REMOVED***), ***REMOVED***ml_ready***REMOVED***, ***REMOVED***source***REMOVED***, and ***REMOVED***response_json***REMOVED***.

### 2.3 Atomic Duplicate & Conflict Handling (***REMOVED***backend/src/routes/sensors.ts***REMOVED***)
1. Canonical ***REMOVED***payloadHash***REMOVED*** = SHA-256 of ***REMOVED***{ sensorId, temperature, ph, salinity, oxygen, turbidity }***REMOVED***.
2. Before publishing to ***REMOVED***EventBus***REMOVED***, ***REMOVED***POST /api/sensors/ingest***REMOVED*** atomically inserts into ***REMOVED***ingestion_records***REMOVED***.
3. On ***REMOVED***UNIQUE***REMOVED*** / ***REMOVED***PRIMARY KEY***REMOVED*** constraint violation:
   - If ***REMOVED***existing.payload_hash !== payloadHash***REMOVED*** → ***REMOVED***409 Conflict***REMOVED*** (***REMOVED***code: "IDEMPOTENCY_CONFLICT"***REMOVED***).
   - If ***REMOVED***existing.payload_hash === payloadHash***REMOVED*** → ***REMOVED***200 OK***REMOVED*** with ***REMOVED***{ ...cached, status: "duplicate", idempotent: true, persistedStatus }***REMOVED***, **without** re-publishing to ***REMOVED***EventBus***REMOVED*** (preventing duplicate readings, alerts, and drone dispatches).
4. ***REMOVED***SensorConsumer.persistReading***REMOVED*** (***REMOVED***backend/src/lib/pipeline/sensorConsumer.ts***REMOVED***) writes ***REMOVED***reading_id***REMOVED*** and ***REMOVED***payload_hash***REMOVED*** to ***REMOVED***sensor_readings***REMOVED*** and updates ***REMOVED***ingestion_records.status = 'persisted'***REMOVED***.

### 2.4 Simulator Compatibility (***REMOVED***ml/simulate_live_data.py***REMOVED***)
Updated ***REMOVED***post_to_pipeline***REMOVED*** to attach a unique ***REMOVED***readingId***REMOVED*** (***REMOVED***sim-<uuid4>***REMOVED***) to every telemetry payload.

---

## 3. Verification Evidence
- ***REMOVED***backend/src/__tests__/ingestIdempotency.test.ts***REMOVED***:
  - First ingest with ***REMOVED***readingId***REMOVED*** → ***REMOVED***202 queued***REMOVED***, persisted with ***REMOVED***status='persisted'***REMOVED***.
  - Duplicate retries → ***REMOVED***200 idempotent: true***REMOVED***, single row in ***REMOVED***sensor_readings***REMOVED***.
  - Same ***REMOVED***readingId***REMOVED*** with mutated payload → ***REMOVED***409 IDEMPOTENCY_CONFLICT***REMOVED***.
  - ***REMOVED***X-Idempotency-Key***REMOVED*** header support ***REMOVED*** mismatch rejection (***REMOVED***400 READING_ID_MISMATCH***REMOVED***).
  - Direct SQLite ***REMOVED***UNIQUE***REMOVED*** constraint enforcement on ***REMOVED***idx_sr_scope_reading***REMOVED***.
