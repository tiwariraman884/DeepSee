-- DeepSea Guardian — VFD-08 Password Reset Security
-- Adds the two columns required by POST /api/auth/forgot-password and
-- POST /api/auth/reset-password. Additive and idempotent (IF NOT EXISTS).

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS reset_token_hash        TEXT,
  ADD COLUMN IF NOT EXISTS reset_token_expires_at  TIMESTAMPTZ;

COMMENT ON COLUMN users.reset_token_hash IS
  'bcrypt hash of the one-time password-reset token (cost 10). NULL when no reset is pending or the token was consumed.';

COMMENT ON COLUMN users.reset_token_expires_at IS
  'UTC expiry of the pending reset token. The reset-password endpoint rejects tokens whose expiry has passed.';
