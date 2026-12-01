# CIRM-06 — Durable Ingestion Idempotency

**Date:** 2026-11-28  
**Status:** `PASS` (Software-First Stage I — Virtual Devices & Automated Tests)

---

## 1. Root Cause
`POST /api/sensors/ingest` previously published every valid request directly to the in-process `EventBus` without a client-supplied idempotency key or database-level uniqueness constraint. Network retries or duplicate dispatches from devices or simulators caused duplicate `sensor_readings` rows, duplicate anomaly alerts, and duplicate drone dispatches.

---

## 2. Solution Implemented

### 2.1 Ingestion Contract
- Optional `readingId` in request body (`^[A-Za-z0-9._:-]+$`, max 128 chars) or `X-Idempotency-Key` header.
- If both are supplied and differ, returns `400 READING_ID_MISMATCH`.
- Legacy/manual requests without `readingId` remain backward-compatible.

### 2.2 Database Schema (`backend/src/db/index.ts`)
Additive, backward-compatible migrations:
1. `sensor_readings.reading_id TEXT` and `sensor_readings.payload_hash TEXT`.
2. Partial unique index `idx_sr_scope_reading` on `(COALESCE(device_id, sensor_id), reading_id) WHERE reading_id IS NOT NULL`.
3. `ingestion_records` table (`PRIMARY KEY (scope_id, reading_id)`) storing `payload_hash`, `status` (`queued` → `persisted`), `ml_ready`, `source`, and `response_json`.

### 2.3 Atomic Duplicate & Conflict Handling (`backend/src/routes/sensors.ts`)
1. Canonical `payloadHash` = SHA-256 of `{ sensorId, temperature, ph, salinity, oxygen, turbidity }`.
2. Before publishing to `EventBus`, `POST /api/sensors/ingest` atomically inserts into `ingestion_records`.
3. On `UNIQUE` / `PRIMARY KEY` constraint violation:
   - If `existing.payload_hash !== payloadHash` → `409 Conflict` (`code: "IDEMPOTENCY_CONFLICT"`).
   - If `existing.payload_hash === payloadHash` → `200 OK` with `{ ...cached, status: "duplicate", idempotent: true, persistedStatus }`, **without** re-publishing to `EventBus` (preventing duplicate readings, alerts, and drone dispatches).
4. `SensorConsumer.persistReading` (`backend/src/lib/pipeline/sensorConsumer.ts`) writes `reading_id` and `payload_hash` to `sensor_readings` and updates `ingestion_records.status = 'persisted'`.

### 2.4 Simulator Compatibility (`ml/simulate_live_data.py`)
Updated `post_to_pipeline` to attach a unique `readingId` (`sim-<uuid4>`) to every telemetry payload.

---

## 3. Verification Evidence
- `backend/src/__tests__/ingestIdempotency.test.ts`:
  - First ingest with `readingId` → `202 queued`, persisted with `status='persisted'`.
  - Duplicate retries → `200 idempotent: true`, single row in `sensor_readings`.
  - Same `readingId` with mutated payload → `409 IDEMPOTENCY_CONFLICT`.
  - `X-Idempotency-Key` header support + mismatch rejection (`400 READING_ID_MISMATCH`).
  - Direct SQLite `UNIQUE` constraint enforcement on `idx_sr_scope_reading`.
