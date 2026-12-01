# ADR-005: Scientific Data Provenance & Source Isolation

- **Status:** `ACCEPTED_FOR_PRODUCTION`
- **Context:** DeepSea Guardian handles synthetic simulator telemetry, demo scenarios, `hardware_test` bench vectors, future external datasets (NOAA/Copernicus), ML-derived outputs, and future physical ESP32 measurements.
- **Problem:** Mixing test, synthetic, historical, and physical data corrupts analytics, triggers false alerts, and undermines scientific credibility.
- **Options Considered:**
  1. **Single `source` string only.**
  2. **Explicit provenance model separating `source_origin`, `dataset_id`, `scenario_id`, `observed_at`, `replayed_at`, `ingested_at`, and `quality_flags`.**
- **Recommended Decision:** Adopt **explicit provenance separation** (Option 2) in the target PostgreSQL schema (`DATA_ARCHITECTURE.md`), preserving backward compatibility with existing `source` values (`simulated`, `hardware_test`, `hardware`, `manual`).
- **Reasoning:** Temporal origin (`observed_at` vs. `ingested_at`) is orthogonal to source origin (`historical_dataset` vs. `virtual_device` vs. `physical_hardware`). Keeping them separate prevents historical observations from appearing as live alarms.
- **Trade-offs:** Slightly wider `sensor_readings` schema (~30–40 bytes/row).
- **Security Implications:** Device credentials (`hardware` / `hardware_test`) cannot forge `historical_dataset` or `manual` records, and `hardware_test` is isolated from production retention/analytics.
- **Operational Implications:** Retention policies (`db-maintenance.js --prune-readings`) already target `hardware_test` separately; dashboards must display provenance badges.
- **Migration Implications:** Additive columns in S02 PostgreSQL schema; existing SQLite rows map cleanly.
- **Conditions for Reconsideration:** None — scientific provenance is a core invariant.
