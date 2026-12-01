# DeepSea Guardian — Processing Guarantees & Downstream Idempotency (S04-04, S04-05)

- **Delivery Semantic:** **At-least-once** outbox execution (never falsely claimed as exactly-once).
- **Idempotent Downstream Effects:**
  - `sensor_readings`: partial unique index `idx_sr_scope_reading` on `(COALESCE(device_id, sensor_id), reading_id)`.
  - `alerts`: partial unique index `idx_alerts_source_reading` on `(source_reading_id) WHERE source_reading_id IS NOT NULL` (`ON CONFLICT DO NOTHING`).
  - `drone_inspections`: partial unique index `idx_inspections_source_reading` on `(source_reading_id) WHERE source_reading_id IS NOT NULL` (`ON CONFLICT DO NOTHING`) + single-active-mission guard.
  - `incident_reports`: `UNIQUE(inspection_id)`.
- **Crash Recovery:** If a worker crashes after `persistReading` but before `persistAlert` or `markOutboxDone`, the reclaimed outbox retry detects the existing `sensor_readings` row (`23505`), checks `alerts` for `source_reading_id`, and completes missing downstream effects without duplicating telemetry or alerts.
