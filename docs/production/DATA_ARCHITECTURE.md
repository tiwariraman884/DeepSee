# DeepSea Guardian — Production Data Architecture

**Date:** 2026-11-28  
**Principle:** Separate **source origin** (how/where data was produced) from **temporal classification** (when the observation occurred vs. when it was replayed/ingested). Never fabricate missing physical observations.

---

## 1. Core Provenance & Telemetry Fields (Target PostgreSQL Model)

Every reading in ***REMOVED***sensor_readings***REMOVED*** (and derived outputs) carries explicit provenance:

| Field | Type (PG) | Purpose |
|---|---|---|
| ***REMOVED***reading_id***REMOVED*** | ***REMOVED***TEXT***REMOVED*** | Device/source-scoped idempotency identifier (partial unique index with ***REMOVED***COALESCE(device_id, sensor_id)***REMOVED***). |
| ***REMOVED***device_id***REMOVED*** | ***REMOVED***TEXT***REMOVED*** | Authenticated virtual or physical device ID (nullable for manual/dataset imports). |
| ***REMOVED***sensor_id***REMOVED*** | ***REMOVED***TEXT NOT NULL***REMOVED*** | Target station/sensor FK (***REMOVED***sensors.id***REMOVED***). |
| ***REMOVED***source_origin***REMOVED*** | ***REMOVED***TEXT NOT NULL***REMOVED*** | Orthogonal origin: ***REMOVED***demo***REMOVED***, ***REMOVED***synthetic_sim***REMOVED***, ***REMOVED***historical_dataset***REMOVED***, ***REMOVED***observed_api***REMOVED***, ***REMOVED***model_derived***REMOVED***, ***REMOVED***hardware_test***REMOVED***, ***REMOVED***physical_hardware***REMOVED***. (Maps cleanly from current ***REMOVED***source***REMOVED***). |
| ***REMOVED***source_provider***REMOVED*** | ***REMOVED***TEXT***REMOVED*** | External provider or generator name (e.g. ***REMOVED***noaa_ndbc***REMOVED***, ***REMOVED***copernicus_marine***REMOVED***, ***REMOVED***deepsea_sim_v2***REMOVED***). |
| ***REMOVED***dataset_id***REMOVED*** | ***REMOVED***TEXT***REMOVED*** | External dataset or batch identifier for scientific imports. |
| ***REMOVED***scenario_id***REMOVED*** | ***REMOVED***TEXT***REMOVED*** | Controlled emergency/demo scenario identifier (when ***REMOVED***source_origin = 'demo'***REMOVED***). |
| ***REMOVED***observed_at***REMOVED*** | ***REMOVED***TIMESTAMPTZ NOT NULL***REMOVED*** | Original physical/historical observation timestamp. |
| ***REMOVED***replayed_at***REMOVED*** | ***REMOVED***TIMESTAMPTZ***REMOVED*** | Timestamp when a historical record was replayed into the pipeline (***REMOVED***NULL***REMOVED*** for live/real-time). |
| ***REMOVED***ingested_at***REMOVED*** | ***REMOVED***TIMESTAMPTZ NOT NULL DEFAULT now()***REMOVED*** | Server acceptance timestamp. |
| ***REMOVED***lat***REMOVED***, ***REMOVED***lng***REMOVED***, ***REMOVED***depth_m***REMOVED*** | ***REMOVED***DOUBLE PRECISION***REMOVED*** | Coordinates and depth in meters (EPSG:4326). |
| ***REMOVED***unit_system***REMOVED*** | ***REMOVED***TEXT NOT NULL DEFAULT 'SI_MARINE'***REMOVED*** | Canonical units: ***REMOVED***temp***REMOVED*** (°C), ***REMOVED***ph***REMOVED*** (pH), ***REMOVED***salinity***REMOVED*** (PSU), ***REMOVED***oxygen***REMOVED*** (mg/L), ***REMOVED***turbidity***REMOVED*** (NTU). |
| ***REMOVED***quality_flags***REMOVED*** | ***REMOVED***JSONB NOT NULL DEFAULT '{}'***REMOVED*** | Validation/completeness flags (e.g. ***REMOVED***{"mlReady": false, "missingFeatures": ["ph"]}***REMOVED***). |
| ***REMOVED***schema_version***REMOVED*** | ***REMOVED***INTEGER NOT NULL DEFAULT 2***REMOVED*** | Payload/schema version. |
| ***REMOVED***payload_hash***REMOVED*** | ***REMOVED***CHAR(64)***REMOVED*** | SHA-256 of canonical telemetry payload for ***REMOVED***GC-02***REMOVED*** conflict detection. |

---

## 2. Derived Outputs & Report Provenance

- **ML Outputs (***REMOVED***anomaly_events***REMOVED*** / alerts):** Record ***REMOVED***model_name***REMOVED***, ***REMOVED***model_version***REMOVED*** / artifact SHA-256, ***REMOVED***score***REMOVED***, ***REMOVED***latency_ms***REMOVED***, and ***REMOVED***source_reading_id***REMOVED***.
- **Incident Reports (***REMOVED***incident_reports***REMOVED***):** Record ***REMOVED***report_json***REMOVED***, ***REMOVED***generated_at***REMOVED***, ***REMOVED***generated_by***REMOVED***, ***REMOVED***source_origin***REMOVED*** summary, and ***REMOVED***model_version***REMOVED*** so synthetic/demo reports can never be misrepresented as physical field incidents.
- **Audit Log (***REMOVED***audit_logs***REMOVED*** — S02***REMOVED***):** Append-only table (***REMOVED***id***REMOVED***, ***REMOVED***occurred_at***REMOVED***, ***REMOVED***actor_id***REMOVED***, ***REMOVED***actor_type***REMOVED***, ***REMOVED***action***REMOVED***, ***REMOVED***target_type***REMOVED***, ***REMOVED***target_id***REMOVED***, ***REMOVED***outcome***REMOVED***, ***REMOVED***metadata_json***REMOVED*** without secrets).

---

## 3. Missing-Value & Unit Semantics
- **No Fabrication:** Missing sensor channels remain ***REMOVED***NULL***REMOVED*** in DB and ***REMOVED***undefined***REMOVED***/***REMOVED***null***REMOVED*** in JSON. ***REMOVED***missingMlFeatures()***REMOVED*** blocks ML anomaly inference whenever any of the 5 required features is absent (***REMOVED***mlReady = false***REMOVED***).
- **Unit Normalization:** Adapters must convert incoming external datasets (e.g. Kelvin -> °C, µmol/kg -> mg/L) at ingestion time and record the conversion in ***REMOVED***quality_flags***REMOVED*** before storing canonical ***REMOVED***SI_MARINE***REMOVED*** units.

---

## 4. Retention Policy
- ***REMOVED***hardware_test***REMOVED*** / ***REMOVED***demo***REMOVED***: prunable immediately after test/demo completion (existing ***REMOVED***--prune-readings***REMOVED*** behavior).
- ***REMOVED***synthetic_sim***REMOVED*** / ***REMOVED***observed_api***REMOVED***: 90 days hot retention in primary table (partitioned in PostgreSQL at Tier 3***REMOVED***), archival/pruning thereafter.
- ***REMOVED***ingestion_records***REMOVED***: 14–30 days after ***REMOVED***status = 'persisted'***REMOVED***.
- ***REMOVED***device_nonces***REMOVED***: ***REMOVED***expires_at***REMOVED*** = ***REMOVED***timestamp ***REMOVED*** window***REMOVED*** (default 120s); purged continuously/batched.
- ***REMOVED***audit_logs***REMOVED*** & ***REMOVED***incident_reports***REMOVED***: >= 365 days retention.
