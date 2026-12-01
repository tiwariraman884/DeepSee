# DeepSea Guardian — Authentication & Session Security (S05-01)

- **Password Hashing:** `bcryptjs` (`10` rounds) via `auth.ts`. Legacy SHA-256 hashes (if any remain from pre-Gate A fixtures) are transparently upgraded to bcrypt upon successful login.
- **Session Tokens:** HS256 JWT signed with `AUTH_SECRET` / `SESSION_SECRET` (fail-closed startup if missing), mandatory `exp` (`7d`), `iat` issued on login/signup/password change.
- **Session Invalidation:** `POST /api/auth/change-password` (`requireAuth`) verifies `currentPassword`, updates `password_hash` and `password_changed_at`, and re-issues a fresh session token. `requireAuth` rejects any JWT whose `iat * 1000 < users.password_changed_at`.
- **Cookie Policy:** `httpOnly: true`, `sameSite: "lax"`, `secure: process.env.NODE_ENV === "production"`, `path: "/"`.
- **Audit Events:** `auth.login.failed`, `auth.login.admin`, `auth.signup`, `auth.password_change` persisted to `audit_logs` without credentials.
