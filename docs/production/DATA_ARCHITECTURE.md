# DeepSea Guardian — Production Data Architecture

**Date:** 2026-11-28  
**Principle:** Separate **source origin** (how/where data was produced) from **temporal classification** (when the observation occurred vs. when it was replayed/ingested). Never fabricate missing physical observations.

---

## 1. Core Provenance & Telemetry Fields (Target PostgreSQL Model)

Every reading in `sensor_readings` (and derived outputs) carries explicit provenance:

| Field | Type (PG) | Purpose |
|---|---|---|
| `reading_id` | `TEXT` | Device/source-scoped idempotency identifier (partial unique index with `COALESCE(device_id, sensor_id)`). |
| `device_id` | `TEXT` | Authenticated virtual or physical device ID (nullable for manual/dataset imports). |
| `sensor_id` | `TEXT NOT NULL` | Target station/sensor FK (`sensors.id`). |
| `source_origin` | `TEXT NOT NULL` | Orthogonal origin: `demo`, `synthetic_sim`, `historical_dataset`, `observed_api`, `model_derived`, `hardware_test`, `physical_hardware`. (Maps cleanly from current `source`). |
| `source_provider` | `TEXT` | External provider or generator name (e.g. `noaa_ndbc`, `copernicus_marine`, `deepsea_sim_v2`). |
| `dataset_id` | `TEXT` | External dataset or batch identifier for scientific imports. |
| `scenario_id` | `TEXT` | Controlled emergency/demo scenario identifier (when `source_origin = 'demo'`). |
| `observed_at` | `TIMESTAMPTZ NOT NULL` | Original physical/historical observation timestamp. |
| `replayed_at` | `TIMESTAMPTZ` | Timestamp when a historical record was replayed into the pipeline (`NULL` for live/real-time). |
| `ingested_at` | `TIMESTAMPTZ NOT NULL DEFAULT now()` | Server acceptance timestamp. |
| `lat`, `lng`, `depth_m` | `DOUBLE PRECISION` | Coordinates and depth in meters (EPSG:4326). |
| `unit_system` | `TEXT NOT NULL DEFAULT 'SI_MARINE'` | Canonical units: `temp` (°C), `ph` (pH), `salinity` (PSU), `oxygen` (mg/L), `turbidity` (NTU). |
| `quality_flags` | `JSONB NOT NULL DEFAULT '{}'` | Validation/completeness flags (e.g. `{"mlReady": false, "missingFeatures": ["ph"]}`). |
| `schema_version` | `INTEGER NOT NULL DEFAULT 2` | Payload/schema version. |
| `payload_hash` | `CHAR(64)` | SHA-256 of canonical telemetry payload for `GC-02` conflict detection. |

---

## 2. Derived Outputs & Report Provenance

- **ML Outputs (`anomaly_events` / alerts):** Record `model_name`, `model_version` / artifact SHA-256, `score`, `latency_ms`, and `source_reading_id`.
- **Incident Reports (`incident_reports`):** Record `report_json`, `generated_at`, `generated_by`, `source_origin` summary, and `model_version` so synthetic/demo reports can never be misrepresented as physical field incidents.
- **Audit Log (`audit_logs` — S02+):** Append-only table (`id`, `occurred_at`, `actor_id`, `actor_type`, `action`, `target_type`, `target_id`, `outcome`, `metadata_json` without secrets).

---

## 3. Missing-Value & Unit Semantics
- **No Fabrication:** Missing sensor channels remain `NULL` in DB and `undefined`/`null` in JSON. `missingMlFeatures()` blocks ML anomaly inference whenever any of the 5 required features is absent (`mlReady = false`).
- **Unit Normalization:** Adapters must convert incoming external datasets (e.g. Kelvin -> °C, µmol/kg -> mg/L) at ingestion time and record the conversion in `quality_flags` before storing canonical `SI_MARINE` units.

---

## 4. Retention Policy
- `hardware_test` / `demo`: prunable immediately after test/demo completion (existing `--prune-readings` behavior).
- `synthetic_sim` / `observed_api`: 90 days hot retention in primary table (partitioned in PostgreSQL at Tier 3+), archival/pruning thereafter.
- `ingestion_records`: 14–30 days after `status = 'persisted'`.
- `device_nonces`: `expires_at` = `timestamp + window` (default 120s); purged continuously/batched.
- `audit_logs` & `incident_reports`: >= 365 days retention.
