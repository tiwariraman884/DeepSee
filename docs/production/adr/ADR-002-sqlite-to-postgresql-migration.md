# ADR-002: SQLite to PostgreSQL Migration

- **Status:** `APPROVED_BLUEPRINT_FOR_S02` (Implementation deferred to S02)
- **Context:** Current persistence uses SQLite WAL (`node:sqlite` / `better-sqlite3`) on a single local volume. Gate C added `ingestion_records` and `device_nonces` writes on every signed device ingest.
- **Problem:** SQLite allows only one writer at a time, ties data to a single host filesystem, lacks native `FOR UPDATE SKIP LOCKED` job claiming, and cannot provide `<= 15m` RPO WAL streaming out of the box.
- **Options Considered:**
  1. **Stay on SQLite** (with Litestream/backups).
  2. **Migrate to PostgreSQL 16** via a thin `pg` repository/adapter layer.
  3. **Adopt a full ORM (Prisma/TypeORM) + PostgreSQL.**
- **Recommended Decision:** Migrate to **PostgreSQL 16** using a thin `pg` (`node-postgres`) query/transaction adapter preserving existing SQL-first repositories (Option 2).
- **Reasoning:** PostgreSQL provides MVCC concurrent writes, native `TIMESTAMPTZ`, `JSONB`, partial unique indexes, `ON CONFLICT DO NOTHING`, `FOR UPDATE SKIP LOCKED` for outbox workers, and standard `pg_dump` + WAL PITR. Avoiding a heavy ORM prevents rewriting 14 working route modules and keeps SQL transparent.
- **Trade-offs:** Requires maintaining a clean DB adapter (`db/index.ts`) and converting SQLite-specific pragmas/syntax (`datetime('now')`, `INSERT OR IGNORE`).
- **Security Implications:** Supports least-privilege DB roles, TLS connections, and row/table isolation.
- **Operational Implications:** Adds a `postgres` container in Docker Compose and managed PostgreSQL in staging/production; requires connection pooling (`pg.Pool`).
- **Migration Implications:** Detailed in `POSTGRESQL_MIGRATION_BLUEPRINT.md` and `S02_IMPLEMENTATION_PLAN.md`.
- **Conditions for Reconsideration:** Edge/offline single-board deployments needing zero-dependency embedded storage (could keep SQLite as an edge mode if ever needed).
