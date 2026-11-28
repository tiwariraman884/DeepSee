# ADR-010: Container & Cloud Deployment Topology

- **Status:** ***REMOVED***ACCEPTED***REMOVED*** (Long-lived container host; serverless incompatible for full pipeline; public deploy blocked on Gate D)
- **Context:** ***REMOVED***docker-compose.yml***REMOVED*** runs ***REMOVED***backend***REMOVED*** (***REMOVED***node:22-bookworm***REMOVED*** ***REMOVED*** Python 3.11) and ***REMOVED***frontend***REMOVED*** (Next.js 15) with ***REMOVED***backend-data***REMOVED*** volume. Serverless (***REMOVED***vercel.json***REMOVED***) cannot host resident ML workers, ***REMOVED***EventBus***REMOVED***, or persistent SSE.
- **Problem:** What deployment topology supports DeepSea Guardian's actual runtime lifecycle?
- **Options Considered:**
  1. **Containerized VM / Managed Container Service (Docker Compose or single-service container platform with persistent volume ***REMOVED*** managed PostgreSQL) behind HTTPS reverse proxy.**
  2. **Serverless functions (Vercel).**
  3. **Multi-cluster Kubernetes.**
- **Recommended Decision:** **Long-lived container host** (Docker Compose on hardened VM or managed container runtime) behind a TLS-terminating reverse proxy (Option 1).
- **Reasoning:** Matches the verified Docker runtime (***REMOVED***CIRM-04***REMOVED***, ***REMOVED***GC-11***REMOVED***), supports resident Python ML workers, continuous SSE, and background outbox processing without Kubernetes complexity.
- **Trade-offs:** Requires OS/container patching and reverse-proxy TLS management (Caddy/Nginx/Cloud LB).
- **Security Implications:** **Requires operator approval ***REMOVED*** Gate D closure** (external credential rotation & optional remote Git history rewrite) before any public deployment.
- **Operational Implications:** Graceful ***REMOVED***SIGTERM***REMOVED*** handling must drain HTTP/SSE and stop Python workers cleanly.
- **Migration Implications:** S02 adds a ***REMOVED***postgres***REMOVED*** service (and ***REMOVED***DATABASE_URL***REMOVED***) to ***REMOVED***docker-compose.yml***REMOVED***.
- **Conditions for Reconsideration:** Multi-region HA or > 1,000 req/s requiring autoscaling container orchestration (ECS/Cloud Run with min-instances/GKE).
