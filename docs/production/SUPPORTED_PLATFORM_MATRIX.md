# DeepSea Guardian — Supported Platform Matrix

- **Branch:** `fix/critical-stabilization`
- **Issue Reference:** `FPC-014` (`OPEN` — `DEFERRED_HARDWARE_OR_FIELD_VALIDATION`, closure/waiver recommended)

| Runtime / Platform | Support Tier | ML & Backend Capability | Notes / Verification |
|---|---|---|---|
| **Linux Docker (`node:22-bookworm` + `postgres:16-alpine` + `nginx:1.31.10-alpine`)** | **Primary / Production Supported** | Full (`MobileNetV3-Small` CPU `torch-2.15.0+cpu`, RF fallback, Isolation Forest `anomaly_model.pkl`) | Verified in `deepsea-fpc-backend:v3` (`uid=1000`, `DOCKER_V3_PREDICT: 0`, `CONTAINER_ML_PRIMARY: torch 23`, `CONTAINER_MALFORMED: 400 400`). |
| **Windows Docker Desktop (WSL2 Linux Containers)** | **Supported (Recommended Local/Dev)** | Identical to Linux Docker production images | Runs verified Linux containers without relying on host Python or WDAC/App Control exceptions. |
| **Native Windows (`Python 3.12` / `3.14` without Docker)** | **Limited / Best-Effort (Non-Mandatory)** | Verified on permissive dev host (`Python 3.14.6`); blocked on locked-down App Control hosts | `ml/predict_server.py` & `ml/classify_species_server.py` verified on dev host; locked-down Windows App Control / WDAC hosts must use Docker. |
| **Client Browsers** | **Supported** | Modern Chromium, Edge, Firefox, Safari | ES2022+, `EventSource` (SSE), keyboard navigation, WCAG 2.1 AA automated (`axe-core` `17/17`). |

## Recommendation for `FPC-014`
Native Windows Python execution is **non-mandatory** for production or staging because Linux Docker (`deepsea-fpc-backend:v3`) is the verified production runtime and Windows Docker Desktop provides identical Linux container parity locally. `FPC-014` remains `OPEN` (`DEFERRED_HARDWARE_OR_FIELD_VALIDATION`) and is recommended for formal closure/waiver at release sign-off.
