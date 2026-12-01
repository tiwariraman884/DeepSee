# ADR-010: Container & Cloud Deployment Topology

- **Status:** `ACCEPTED` (Long-lived container host; serverless incompatible for full pipeline; public deploy blocked on Gate D)
- **Context:** `docker-compose.yml` runs `backend` (`node:22-bookworm` + Python 3.11) and `frontend` (Next.js 15) with `backend-data` volume. Serverless (`vercel.json`) cannot host resident ML workers, `EventBus`, or persistent SSE.
- **Problem:** What deployment topology supports DeepSea Guardian's actual runtime lifecycle?
- **Options Considered:**
  1. **Containerized VM / Managed Container Service (Docker Compose or single-service container platform with persistent volume + managed PostgreSQL) behind HTTPS reverse proxy.**
  2. **Serverless functions (Vercel).**
  3. **Multi-cluster Kubernetes.**
- **Recommended Decision:** **Long-lived container host** (Docker Compose on hardened VM or managed container runtime) behind a TLS-terminating reverse proxy (Option 1).
- **Reasoning:** Matches the verified Docker runtime (`CIRM-04`, `GC-11`), supports resident Python ML workers, continuous SSE, and background outbox processing without Kubernetes complexity.
- **Trade-offs:** Requires OS/container patching and reverse-proxy TLS management (Caddy/Nginx/Cloud LB).
- **Security Implications:** **Requires operator approval + Gate D closure** (external credential rotation & optional remote Git history rewrite) before any public deployment.
- **Operational Implications:** Graceful `SIGTERM` handling must drain HTTP/SSE and stop Python workers cleanly.
- **Migration Implications:** S02 adds a `postgres` service (and `DATABASE_URL`) to `docker-compose.yml`.
- **Conditions for Reconsideration:** Multi-region HA or > 1,000 req/s requiring autoscaling container orchestration (ECS/Cloud Run with min-instances/GKE).
