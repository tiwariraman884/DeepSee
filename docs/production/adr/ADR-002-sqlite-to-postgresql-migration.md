# ADR-002: SQLite to PostgreSQL Migration

- **Status:** ***REMOVED***APPROVED_BLUEPRINT_FOR_S02***REMOVED*** (Implementation deferred to S02)
- **Context:** Current persistence uses SQLite WAL (***REMOVED***node:sqlite***REMOVED*** / ***REMOVED***better-sqlite3***REMOVED***) on a single local volume. Gate C added ***REMOVED***ingestion_records***REMOVED*** and ***REMOVED***device_nonces***REMOVED*** writes on every signed device ingest.
- **Problem:** SQLite allows only one writer at a time, ties data to a single host filesystem, lacks native ***REMOVED***FOR UPDATE SKIP LOCKED***REMOVED*** job claiming, and cannot provide ***REMOVED***<= 15m***REMOVED*** RPO WAL streaming out of the box.
- **Options Considered:**
  1. **Stay on SQLite** (with Litestream/backups).
  2. **Migrate to PostgreSQL 16** via a thin ***REMOVED***pg***REMOVED*** repository/adapter layer.
  3. **Adopt a full ORM (Prisma/TypeORM) ***REMOVED*** PostgreSQL.**
- **Recommended Decision:** Migrate to **PostgreSQL 16** using a thin ***REMOVED***pg***REMOVED*** (***REMOVED***node-postgres***REMOVED***) query/transaction adapter preserving existing SQL-first repositories (Option 2).
- **Reasoning:** PostgreSQL provides MVCC concurrent writes, native ***REMOVED***TIMESTAMPTZ***REMOVED***, ***REMOVED***JSONB***REMOVED***, partial unique indexes, ***REMOVED***ON CONFLICT DO NOTHING***REMOVED***, ***REMOVED***FOR UPDATE SKIP LOCKED***REMOVED*** for outbox workers, and standard ***REMOVED***pg_dump***REMOVED*** ***REMOVED*** WAL PITR. Avoiding a heavy ORM prevents rewriting 14 working route modules and keeps SQL transparent.
- **Trade-offs:** Requires maintaining a clean DB adapter (***REMOVED***db/index.ts***REMOVED***) and converting SQLite-specific pragmas/syntax (***REMOVED***datetime('now')***REMOVED***, ***REMOVED***INSERT OR IGNORE***REMOVED***).
- **Security Implications:** Supports least-privilege DB roles, TLS connections, and row/table isolation.
- **Operational Implications:** Adds a ***REMOVED***postgres***REMOVED*** container in Docker Compose and managed PostgreSQL in staging/production; requires connection pooling (***REMOVED***pg.Pool***REMOVED***).
- **Migration Implications:** Detailed in ***REMOVED***POSTGRESQL_MIGRATION_BLUEPRINT.md***REMOVED*** and ***REMOVED***S02_IMPLEMENTATION_PLAN.md***REMOVED***.
- **Conditions for Reconsideration:** Edge/offline single-board deployments needing zero-dependency embedded storage (could keep SQLite as an edge mode if ever needed).
