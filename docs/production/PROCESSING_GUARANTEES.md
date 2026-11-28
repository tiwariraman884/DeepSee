# DeepSea Guardian — Processing Guarantees & Downstream Idempotency (S04-04, S04-05)

- **Delivery Semantic:** **At-least-once** outbox execution (never falsely claimed as exactly-once).
- **Idempotent Downstream Effects:**
  - ***REMOVED***sensor_readings***REMOVED***: partial unique index ***REMOVED***idx_sr_scope_reading***REMOVED*** on ***REMOVED***(COALESCE(device_id, sensor_id), reading_id)***REMOVED***.
  - ***REMOVED***alerts***REMOVED***: partial unique index ***REMOVED***idx_alerts_source_reading***REMOVED*** on ***REMOVED***(source_reading_id) WHERE source_reading_id IS NOT NULL***REMOVED*** (***REMOVED***ON CONFLICT DO NOTHING***REMOVED***).
  - ***REMOVED***drone_inspections***REMOVED***: partial unique index ***REMOVED***idx_inspections_source_reading***REMOVED*** on ***REMOVED***(source_reading_id) WHERE source_reading_id IS NOT NULL***REMOVED*** (***REMOVED***ON CONFLICT DO NOTHING***REMOVED***) ***REMOVED*** single-active-mission guard.
  - ***REMOVED***incident_reports***REMOVED***: ***REMOVED***UNIQUE(inspection_id)***REMOVED***.
- **Crash Recovery:** If a worker crashes after ***REMOVED***persistReading***REMOVED*** but before ***REMOVED***persistAlert***REMOVED*** or ***REMOVED***markOutboxDone***REMOVED***, the reclaimed outbox retry detects the existing ***REMOVED***sensor_readings***REMOVED*** row (***REMOVED***23505***REMOVED***), checks ***REMOVED***alerts***REMOVED*** for ***REMOVED***source_reading_id***REMOVED***, and completes missing downstream effects without duplicating telemetry or alerts.
