# ADR-006: Python ML Serving Topology

- **Status:** ***REMOVED***ACCEPTED***REMOVED*** (Hybrid: NDJSON for single-node, FastAPI HTTP ***REMOVED***ml/main.py***REMOVED*** for decoupled scale)
- **Context:** ***REMOVED***mlWorker.ts***REMOVED*** and ***REMOVED***speciesWorker.ts***REMOVED*** spawn resident Python 3.11 child processes (***REMOVED***predict_server.py***REMOVED***, ***REMOVED***classify_species_server.py***REMOVED***) over NDJSON stdin/stdout, achieving ~1–5 ms anomaly latency. ***REMOVED***ml/main.py***REMOVED*** (FastAPI) already exists for HTTP delegation via ***REMOVED***ML_SERVICE_URL***REMOVED***.
- **Problem:** How should Python ML inference be served in production?
- **Options Considered:**
  1. **In-process NDJSON child processes only.**
  2. **FastAPI HTTP sidecar/service (***REMOVED***ml/main.py***REMOVED***) only.**
  3. **Dual-mode (***REMOVED***ML_SERVICE_URL***REMOVED*** selects HTTP; unset uses resident NDJSON workers).**
- **Recommended Decision:** Retain the **existing dual-mode architecture** (Option 3), defaulting to resident NDJSON for single-node Docker Compose and switching to ***REMOVED***ml/main.py***REMOVED*** (FastAPI) when ML must scale independently from the Node.js API.
- **Reasoning:** Already implemented and verified in CI (***REMOVED***ml/test_http.py***REMOVED***, 6/6) and Docker (***REMOVED***ml.ok=true***REMOVED***). Avoids unnecessary HTTP serialization overhead in single-node deployments while supporting horizontal ML worker scaling later.
- **Trade-offs:** Two transport paths to keep contract-aligned; NDJSON workers require ***REMOVED***--forceExit***REMOVED*** or explicit ***REMOVED***stop()***REMOVED*** in Jest teardown.
- **Security Implications:** FastAPI ***REMOVED***ml/main.py***REMOVED*** must remain on an internal/private network (***REMOVED***ML_SERVICE_URL***REMOVED***), never exposed publicly without auth.
- **Operational Implications:** ***REMOVED***/api/ready***REMOVED*** checks ***REMOVED***mlWorker.isReady()***REMOVED*** so unhealthy ML processes fail readiness (***REMOVED***503***REMOVED***).
- **Migration Implications:** No changes required for S02.
- **Conditions for Reconsideration:** GPU-accelerated species inference or > 500 inf/s requiring dedicated autoscaling ML replicas -> standardize on FastAPI ***REMOVED*** Gunicorn/Uvicorn workers.
