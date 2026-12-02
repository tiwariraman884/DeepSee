-- DeepSea Guardian — VFD-05 / VFD-06 persistent session revocation
-- Additive, backward-compatible. Safe to re-run (IF NOT EXISTS guards).
-- ── VFD-05: durable, cross-instance token revocation ────────────────────────
-- One row per revoked token, keyed by the random `jti` minted into the JWT.
-- Only the opaque identifier is stored — never the token, signature or any
-- credential material. expires_at mirrors the token's own `exp` (epoch
-- seconds) so expired rows can be purged; a revoked token that has already
-- expired fails its own exp check and needs no record.
CREATE TABLE IF NOT EXISTS revoked_sessions (
  jti TEXT PRIMARY KEY,
  user_id TEXT,
  expires_at BIGINT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_revoked_sessions_expires ON revoked_sessions(expires_at);
CREATE INDEX IF NOT EXISTS idx_revoked_sessions_user ON revoked_sessions(user_id);
-- ── VFD-06: monotonic session version ───────────────────────────────────────
-- Replaces the second-resolution `password_changed_at > iat` comparison, which
-- let a token minted in the same second as a password change survive. Every
-- issued token embeds the user's `session_version`; a password change/reset
-- increments it, invalidating all earlier tokens while the token returned by
-- that same request carries the new value and stays valid.
ALTER TABLE users
ADD COLUMN IF NOT EXISTS session_version INTEGER NOT NULL DEFAULT 0;