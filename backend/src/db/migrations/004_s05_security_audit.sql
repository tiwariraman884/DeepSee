-- DeepSea Guardian — S05 Production Security Engineering
-- Additive migration for session invalidation, device credential lifecycle, and audit correlation.

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS password_changed_at TIMESTAMPTZ;

CREATE TABLE IF NOT EXISTS device_credentials (
  device_id         TEXT PRIMARY KEY,
  sensor_id         TEXT NOT NULL,
  status            TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'revoked')),
  key_version       INTEGER NOT NULL DEFAULT 1,
  active_key_hash   TEXT,
  previous_key_hash TEXT,
  grace_until       TIMESTAMPTZ,
  rotated_at        TIMESTAMPTZ,
  revoked_at        TIMESTAMPTZ,
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE audit_logs
  ADD COLUMN IF NOT EXISTS correlation_id TEXT;
