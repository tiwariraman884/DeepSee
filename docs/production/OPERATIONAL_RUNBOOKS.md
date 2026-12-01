# DeepSea Guardian — Operational Runbooks (`S09-07`)

1. **Backend Outage (`DeepSeaBackendDown`):** Check `GET /api/ready` and `docker logs deepsea-backend-1`. Verify env secrets (`AUTH_SECRET`, `POSTGRES_PASSWORD`) and restart container if OOM/crashlooped.
2. **PostgreSQL Failure (`DeepSeaPostgresDown`):** Check `deepsea_pg_up == 0`, verify `pg_isready`, inspect `pg.Pool` `waitingCount` in `/api/system/observability`. Uncommitted telemetry is not acknowledged (`5xx`).
3. **ML Service Failure (`DeepSeaMlInferenceFailures`):** Check `/api/system/ml-registry` and Python worker logs; outbox automatically retries failed ML jobs (`attempts < max_attempts`).
4. **Outbox Backlog / Dead-Letter (`DeepSeaOutboxBacklog`, `DeepSeaOutboxDeadLetters`):** Inspect `/admin` or `GET /api/system/outbox`; resolve root cause, then redrive via `POST /api/system/outbox/:id/redrive` (audited).
5. **Stalled Simulated Missions:** Restart backend or call `POST /api/missions/:id/fail`; `recoverInterruptedMissions()` releases stuck simulated drone reservations (`status='idle'`).
6. **Storage Pressure:** Check `storage.scope` (`backend_container_fs`) vs `postgresDatabaseBytes` in `/api/system/observability`; prune old backups/artifacts via `scripts/db-maintenance.js`.
7. **SSE Connectivity:** Check `deepsea_sse_clients_active` (`MAX_SSE_CLIENTS=200`); verify reverse proxy buffering is disabled (`X-Accel-Buffering: no`).
