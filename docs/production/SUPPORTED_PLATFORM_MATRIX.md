# DeepSea Guardian — Supported Platform Matrix

- **Branch:** ***REMOVED***fix/critical-stabilization***REMOVED***
- **Issue Reference:** ***REMOVED***FPC-014***REMOVED*** (***REMOVED***OPEN***REMOVED*** — ***REMOVED***DEFERRED_HARDWARE_OR_FIELD_VALIDATION***REMOVED***, closure/waiver recommended)

| Runtime / Platform | Support Tier | ML & Backend Capability | Notes / Verification |
|---|---|---|---|
| **Linux Docker (***REMOVED***node:22-bookworm***REMOVED*** ***REMOVED*** ***REMOVED***postgres:16-alpine***REMOVED*** ***REMOVED*** ***REMOVED***nginx:1.31.10-alpine***REMOVED***)** | **Primary / Production Supported** | Full (***REMOVED***MobileNetV3-Small***REMOVED*** CPU ***REMOVED***torch-2.15.0***REMOVED***cpu***REMOVED***, RF fallback, Isolation Forest ***REMOVED***anomaly_model.pkl***REMOVED***) | Verified in ***REMOVED***deepsea-fpc-backend:v3***REMOVED*** (***REMOVED***uid=1000***REMOVED***, ***REMOVED***DOCKER_V3_PREDICT: 0***REMOVED***, ***REMOVED***CONTAINER_ML_PRIMARY: torch 23***REMOVED***, ***REMOVED***CONTAINER_MALFORMED: 400 400***REMOVED***). |
| **Windows Docker Desktop (WSL2 Linux Containers)** | **Supported (Recommended Local/Dev)** | Identical to Linux Docker production images | Runs verified Linux containers without relying on host Python or WDAC/App Control exceptions. |
| **Native Windows (***REMOVED***Python 3.12***REMOVED*** / ***REMOVED***3.14***REMOVED*** without Docker)** | **Limited / Best-Effort (Non-Mandatory)** | Verified on permissive dev host (***REMOVED***Python 3.14.6***REMOVED***); blocked on locked-down App Control hosts | ***REMOVED***ml/predict_server.py***REMOVED*** & ***REMOVED***ml/classify_species_server.py***REMOVED*** verified on dev host; locked-down Windows App Control / WDAC hosts must use Docker. |
| **Client Browsers** | **Supported** | Modern Chromium, Edge, Firefox, Safari | ES2022***REMOVED***, ***REMOVED***EventSource***REMOVED*** (SSE), keyboard navigation, WCAG 2.1 AA automated (***REMOVED***axe-core***REMOVED*** ***REMOVED***17/17***REMOVED***). |

## Recommendation for ***REMOVED***FPC-014***REMOVED***
Native Windows Python execution is **non-mandatory** for production or staging because Linux Docker (***REMOVED***deepsea-fpc-backend:v3***REMOVED***) is the verified production runtime and Windows Docker Desktop provides identical Linux container parity locally. ***REMOVED***FPC-014***REMOVED*** remains ***REMOVED***OPEN***REMOVED*** (***REMOVED***DEFERRED_HARDWARE_OR_FIELD_VALIDATION***REMOVED***) and is recommended for formal closure/waiver at release sign-off.
