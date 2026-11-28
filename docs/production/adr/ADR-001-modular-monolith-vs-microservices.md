# ADR-001: Modular Monolith vs. Microservices

- **Status:** ***REMOVED***ACCEPTED_FOR_S02***REMOVED***
- **Context:** DeepSea Guardian currently runs as a Next.js frontend ***REMOVED*** Express backend modular monolith with two resident Python ML child processes. Team size and current target workloads (10–1,000 devices) do not justify distributed service overhead.
- **Problem:** Should S02/production split the backend into microservices (ingestion, alerts, drones, reports, auth) or retain a modular monolith?
- **Options Considered:**
  1. **Modular Monolith (Express modules ***REMOVED*** clear internal boundaries ***REMOVED*** optional separate worker process sharing PostgreSQL).**
  2. **Microservices (separate deployables per domain ***REMOVED*** Kafka/gRPC).**
- **Recommended Decision:** Retain the **Modular Monolith** (Option 1), keeping clean module boundaries (***REMOVED***routes/***REMOVED***, ***REMOVED***lib/pipeline/***REMOVED***, ***REMOVED***lib/vision/***REMOVED***, ***REMOVED***db/***REMOVED***) and allowing the pipeline worker and FastAPI ML service to run as separate processes from the same codebase when needed.
- **Reasoning:** Avoids distributed transaction complexity, network hops, schema drift, and Kubernetes operational tax while preserving a clean path to extract ***REMOVED***ml/***REMOVED*** (***REMOVED***ml/main.py***REMOVED*** already exists) or a dedicated worker process.
- **Trade-offs:** Single codebase deployment; requires discipline to keep domain boundaries clean and avoid in-process singletons when scaling ***REMOVED***>1***REMOVED*** replica.
- **Security Implications:** Smaller attack surface; fewer inter-service auth boundaries to misconfigure.
- **Operational Implications:** Simple Docker Compose topology (***REMOVED***frontend***REMOVED***, ***REMOVED***backend***REMOVED***, ***REMOVED***postgres***REMOVED***, optional ***REMOVED***ml***REMOVED***), straightforward local debugging and CI.
- **Migration Implications:** No rewrite required; S02 focuses on swapping SQLite for PostgreSQL inside ***REMOVED***backend/src/db/***REMOVED***.
- **Conditions for Reconsideration:** Sustained ingestion > 1,000 req/s, independent team ownership per domain, or divergent scaling profiles requiring independent release cadences.
