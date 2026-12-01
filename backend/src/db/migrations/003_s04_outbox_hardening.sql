-- DeepSea Guardian — S04 Durable Event Processing Hardening
-- Backward-compatible additive migration on top of 001_initial and 002_s03_provenance.

ALTER TABLE outbox_events
  ADD COLUMN IF NOT EXISTS last_attempt_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS error_class     TEXT CHECK (error_class IN ('transient', 'permanent')),
  ADD COLUMN IF NOT EXISTS worker_id       TEXT,
  ADD COLUMN IF NOT EXISTS correlation_id  TEXT;

CREATE INDEX IF NOT EXISTS idx_outbox_dead ON outbox_events(created_at DESC) WHERE status = 'dead';

-- Downstream correlation & idempotency for alerts and drone_inspections (S04-05)
ALTER TABLE alerts
  ADD COLUMN IF NOT EXISTS source_reading_id TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS idx_alerts_source_reading
  ON alerts(source_reading_id)
  WHERE source_reading_id IS NOT NULL;

ALTER TABLE drone_inspections
  ADD COLUMN IF NOT EXISTS source_reading_id TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS idx_inspections_source_reading
  ON drone_inspections(source_reading_id)
  WHERE source_reading_id IS NOT NULL;
