-- DeepSea Guardian — S03 Scientific Data Engineering & Provenance Schema (S03-01)
-- Backward-compatible additive migration on top of 001_initial.sql.

ALTER TABLE sensor_readings
  ADD COLUMN IF NOT EXISTS source_origin    TEXT NOT NULL DEFAULT 'DEMO',
  ADD COLUMN IF NOT EXISTS acquisition_mode TEXT NOT NULL DEFAULT 'LEGACY_UNSPECIFIED',
  ADD COLUMN IF NOT EXISTS source_provider  TEXT,
  ADD COLUMN IF NOT EXISTS dataset_id       TEXT,
  ADD COLUMN IF NOT EXISTS dataset_version  TEXT,
  ADD COLUMN IF NOT EXISTS scenario_id      TEXT,
  ADD COLUMN IF NOT EXISTS replay_session_id TEXT,
  ADD COLUMN IF NOT EXISTS observed_at      TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS replayed_at      TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS ingested_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  ADD COLUMN IF NOT EXISTS lat              DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS lng              DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS depth_m          DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS unit_system      TEXT NOT NULL DEFAULT 'SI_MARINE',
  ADD COLUMN IF NOT EXISTS quality_flags    JSONB NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS schema_version   INTEGER NOT NULL DEFAULT 2,
  ADD COLUMN IF NOT EXISTS ml_ready         BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS missing_features JSONB NOT NULL DEFAULT '[]'::jsonb;

-- Backfill legacy rows honestly without reclassifying demo/test data as physical
UPDATE sensor_readings
SET
  source_origin = CASE
    WHEN source IN ('hardware') THEN 'PHYSICAL'
    WHEN source IN ('hardware_test', 'simulated') THEN 'SYNTHETIC'
    WHEN source IN ('historical', 'historical_dataset') THEN 'OBSERVED'
    WHEN source IN ('observed_api') THEN 'OBSERVED'
    WHEN source IN ('model_derived') THEN 'MODELLED'
    ELSE 'DEMO'
  END,
  acquisition_mode = CASE
    WHEN source = 'hardware' THEN 'LIVE_DEVICE'
    WHEN source = 'hardware_test' THEN 'BENCH_TEST'
    WHEN source = 'simulated' THEN 'VIRTUAL_SIMULATION'
    WHEN source IN ('historical', 'historical_dataset') THEN 'HISTORICAL_REPLAY'
    WHEN source = 'observed_api' THEN 'SCIENTIFIC_IMPORT'
    WHEN source = 'manual' THEN 'MANUAL_DEMO'
    ELSE 'LEGACY_UNSPECIFIED'
  END,
  observed_at = COALESCE(observed_at, recorded_at),
  ingested_at = COALESCE(ingested_at, recorded_at)
WHERE observed_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_sr_origin_time ON sensor_readings(source_origin, recorded_at DESC);
CREATE INDEX IF NOT EXISTS idx_sr_dataset ON sensor_readings(dataset_id) WHERE dataset_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_sr_replay_session ON sensor_readings(replay_session_id) WHERE replay_session_id IS NOT NULL;

-- ── Scientific Dataset Imports Registry (S03-03) ─────────────────────────────
CREATE TABLE IF NOT EXISTS dataset_imports (
  id                TEXT PRIMARY KEY,
  provider          TEXT NOT NULL,
  dataset_id        TEXT NOT NULL,
  dataset_version   TEXT,
  source_url        TEXT NOT NULL,
  license           TEXT NOT NULL,
  attribution       TEXT NOT NULL,
  retrieved_at      TIMESTAMPTZ NOT NULL,
  checksum_sha256   TEXT,
  record_count      INTEGER NOT NULL DEFAULT 0,
  imported_count    INTEGER NOT NULL DEFAULT 0,
  rejected_count    INTEGER NOT NULL DEFAULT 0,
  ml_ready_count    INTEGER NOT NULL DEFAULT 0,
  variables_json    JSONB NOT NULL DEFAULT '[]'::jsonb,
  missing_vars_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  metadata_json     JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_dataset_imports_provider ON dataset_imports(provider, dataset_id);

-- ── Historical Replay Sessions (S03-06) ──────────────────────────────────────
CREATE TABLE IF NOT EXISTS replay_sessions (
  id                TEXT PRIMARY KEY,
  dataset_import_id TEXT REFERENCES dataset_imports(id) ON DELETE SET NULL,
  dataset_id        TEXT NOT NULL,
  scenario_id       TEXT NOT NULL DEFAULT 'historical_replay',
  speed_multiplier  DOUBLE PRECISION NOT NULL DEFAULT 1.0,
  status            TEXT NOT NULL CHECK (status IN ('created', 'running', 'paused', 'stopped', 'completed')),
  total_records     INTEGER NOT NULL DEFAULT 0,
  replayed_records  INTEGER NOT NULL DEFAULT 0,
  cursor_index      INTEGER NOT NULL DEFAULT 0,
  started_at        TIMESTAMPTZ,
  paused_at         TIMESTAMPTZ,
  completed_at      TIMESTAMPTZ,
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_replay_sessions_status ON replay_sessions(status);
