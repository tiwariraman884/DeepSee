# ADR-006: Python ML Serving Topology

- **Status:** `ACCEPTED` (Hybrid: NDJSON for single-node, FastAPI HTTP `ml/main.py` for decoupled scale)
- **Context:** `mlWorker.ts` and `speciesWorker.ts` spawn resident Python 3.11 child processes (`predict_server.py`, `classify_species_server.py`) over NDJSON stdin/stdout, achieving ~1–5 ms anomaly latency. `ml/main.py` (FastAPI) already exists for HTTP delegation via `ML_SERVICE_URL`.
- **Problem:** How should Python ML inference be served in production?
- **Options Considered:**
  1. **In-process NDJSON child processes only.**
  2. **FastAPI HTTP sidecar/service (`ml/main.py`) only.**
  3. **Dual-mode (`ML_SERVICE_URL` selects HTTP; unset uses resident NDJSON workers).**
- **Recommended Decision:** Retain the **existing dual-mode architecture** (Option 3), defaulting to resident NDJSON for single-node Docker Compose and switching to `ml/main.py` (FastAPI) when ML must scale independently from the Node.js API.
- **Reasoning:** Already implemented and verified in CI (`ml/test_http.py`, 6/6) and Docker (`ml.ok=true`). Avoids unnecessary HTTP serialization overhead in single-node deployments while supporting horizontal ML worker scaling later.
- **Trade-offs:** Two transport paths to keep contract-aligned; NDJSON workers require `--forceExit` or explicit `stop()` in Jest teardown.
- **Security Implications:** FastAPI `ml/main.py` must remain on an internal/private network (`ML_SERVICE_URL`), never exposed publicly without auth.
- **Operational Implications:** `/api/ready` checks `mlWorker.isReady()` so unhealthy ML processes fail readiness (`503`).
- **Migration Implications:** No changes required for S02.
- **Conditions for Reconsideration:** GPU-accelerated species inference or > 500 inf/s requiring dedicated autoscaling ML replicas -> standardize on FastAPI + Gunicorn/Uvicorn workers.
