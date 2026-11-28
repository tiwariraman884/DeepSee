# ADR-005: Scientific Data Provenance & Source Isolation

- **Status:** ***REMOVED***ACCEPTED_FOR_PRODUCTION***REMOVED***
- **Context:** DeepSea Guardian handles synthetic simulator telemetry, demo scenarios, ***REMOVED***hardware_test***REMOVED*** bench vectors, future external datasets (NOAA/Copernicus), ML-derived outputs, and future physical ESP32 measurements.
- **Problem:** Mixing test, synthetic, historical, and physical data corrupts analytics, triggers false alerts, and undermines scientific credibility.
- **Options Considered:**
  1. **Single ***REMOVED***source***REMOVED*** string only.**
  2. **Explicit provenance model separating ***REMOVED***source_origin***REMOVED***, ***REMOVED***dataset_id***REMOVED***, ***REMOVED***scenario_id***REMOVED***, ***REMOVED***observed_at***REMOVED***, ***REMOVED***replayed_at***REMOVED***, ***REMOVED***ingested_at***REMOVED***, and ***REMOVED***quality_flags***REMOVED***.**
- **Recommended Decision:** Adopt **explicit provenance separation** (Option 2) in the target PostgreSQL schema (***REMOVED***DATA_ARCHITECTURE.md***REMOVED***), preserving backward compatibility with existing ***REMOVED***source***REMOVED*** values (***REMOVED***simulated***REMOVED***, ***REMOVED***hardware_test***REMOVED***, ***REMOVED***hardware***REMOVED***, ***REMOVED***manual***REMOVED***).
- **Reasoning:** Temporal origin (***REMOVED***observed_at***REMOVED*** vs. ***REMOVED***ingested_at***REMOVED***) is orthogonal to source origin (***REMOVED***historical_dataset***REMOVED*** vs. ***REMOVED***virtual_device***REMOVED*** vs. ***REMOVED***physical_hardware***REMOVED***). Keeping them separate prevents historical observations from appearing as live alarms.
- **Trade-offs:** Slightly wider ***REMOVED***sensor_readings***REMOVED*** schema (~30–40 bytes/row).
- **Security Implications:** Device credentials (***REMOVED***hardware***REMOVED*** / ***REMOVED***hardware_test***REMOVED***) cannot forge ***REMOVED***historical_dataset***REMOVED*** or ***REMOVED***manual***REMOVED*** records, and ***REMOVED***hardware_test***REMOVED*** is isolated from production retention/analytics.
- **Operational Implications:** Retention policies (***REMOVED***db-maintenance.js --prune-readings***REMOVED***) already target ***REMOVED***hardware_test***REMOVED*** separately; dashboards must display provenance badges.
- **Migration Implications:** Additive columns in S02 PostgreSQL schema; existing SQLite rows map cleanly.
- **Conditions for Reconsideration:** None — scientific provenance is a core invariant.
