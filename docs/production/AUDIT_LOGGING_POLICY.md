# DeepSea Guardian — Durable Audit Logging Policy (S05-06)

- **Storage:** PostgreSQL `audit_logs` (`001_initial.sql` + `correlation_id` in `004_s05_security_audit.sql`), with SQLite parity in `backend/src/db/index.ts`.
- **Captured Events:** `auth.login.failed`, `auth.login.admin`, `auth.signup`, `auth.password_change`, `device.revoke`, `device.rotate`, `dataset.import`, `replay.start|pause|resume|stop`, `outbox.redrive`.
- **Automatic Redaction:** `redactAuditMetadata()` in `backend/src/lib/auditLog.ts` replaces keys matching `/(password|secret|token|authorization|cookie|key|signature|dsn|connection)/i` with `"[REDACTED]"` and strips `postgresql://user:pass@` / `Bearer ...` from string values.
- **Access & Integrity:** Readable only by `admin` via `GET /api/system/audit-logs`. No public update or delete endpoints exist. *(Note: `audit_logs` is an append-only relational table and is not claimed to be cryptographically tamper-proof.)*
