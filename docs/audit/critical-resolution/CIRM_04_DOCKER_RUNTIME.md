# CIRM-04 — Docker Runtime Verification (***REMOVED***PASS***REMOVED***)

## Fixes Required for Clean Docker Build & Runtime
1. ***REMOVED***ml/requirements.txt***REMOVED***: added Python ***REMOVED***<3.12***REMOVED*** markers (***REMOVED***numpy==2.4.6***REMOVED***, ***REMOVED***pandas>=2.2.3,<4.0.0***REMOVED***, ***REMOVED***scikit-learn>=1.6.0,<2.0.0***REMOVED***) so Debian Bookworm Python 3.11 builds cleanly while preserving Python 3.14 pins.
2. ***REMOVED***backend/Dockerfile***REMOVED***: copied ***REMOVED***backend/scripts/***REMOVED*** before ***REMOVED***npm ci***REMOVED*** (for ***REMOVED***patch-esbuild-jest.js***REMOVED***) and upgraded ***REMOVED***node:20-bookworm***REMOVED*** -> ***REMOVED***node:22-bookworm***REMOVED*** to fix ***REMOVED***better-sqlite3***REMOVED*** SIGSEGV (exit ***REMOVED***139***REMOVED***) and match CI.
3. ***REMOVED***frontend/Dockerfile***REMOVED***: added ***REMOVED***apk add --no-cache python3 make g***REMOVED******REMOVED******REMOVED*** for ***REMOVED***better-sqlite3***REMOVED*** native build on Alpine.
4. ***REMOVED***docker-compose.yml***REMOVED***: forwarded ***REMOVED***ESP32_DEVICE_KEYS***REMOVED*** and ***REMOVED***ESP32_DEVICE_KEY***REMOVED*** to ***REMOVED***backend***REMOVED***.

## Verified Checks
- ***REMOVED***docker compose config --quiet***REMOVED***: exit ***REMOVED***0***REMOVED***.
- ***REMOVED***docker compose build***REMOVED***: exit ***REMOVED***0***REMOVED*** (***REMOVED***deepsea-backend***REMOVED*** ***REMOVED*** ***REMOVED***deepsea-frontend***REMOVED***).
- ***REMOVED***docker compose up -d --wait***REMOVED***: exit ***REMOVED***0***REMOVED***; ***REMOVED***deepsea-backend-1***REMOVED*** (***REMOVED***healthy***REMOVED***), ***REMOVED***deepsea-frontend-1***REMOVED*** (***REMOVED***Up***REMOVED***).
- ***REMOVED***GET http://localhost:5000/api/ready***REMOVED***: ***REMOVED***200***REMOVED***, ***REMOVED***database.ok=true***REMOVED*** (***REMOVED***0.06ms***REMOVED***), ***REMOVED***ml.ok=true***REMOVED*** (***REMOVED***in-process***REMOVED***), ***REMOVED***sensorPipeline.active=true***REMOVED***, ***REMOVED***storage.freePct=0***REMOVED***.
- ***REMOVED***GET http://localhost:3000/***REMOVED***: ***REMOVED***200***REMOVED*** (***REMOVED***text/html***REMOVED***).
- ***REMOVED***GET http://localhost:3000/api/sensors***REMOVED*** (authenticated cookie): ***REMOVED***200***REMOVED***.
- ***REMOVED***GET http://localhost:5000/api/sensors/stream***REMOVED***: ***REMOVED***200***REMOVED*** (***REMOVED***text/event-stream***REMOVED***, ***REMOVED***4***REMOVED*** chunks received).
- Restart persistence (***REMOVED***docker compose restart backend***REMOVED***): returned ***REMOVED***healthy***REMOVED***; ***REMOVED***6***REMOVED*** ingested readings and ***REMOVED***1***REMOVED*** drone persisted in ***REMOVED***backend-data***REMOVED*** volume.
- Ops maintenance sidecar (***REMOVED***docker compose --profile ops run --rm maintenance node /app/scripts/db-maintenance.js --report --prune-readings 90 --dry-run***REMOVED***): exit ***REMOVED***0***REMOVED*** (***REMOVED***auto_vacuum=2***REMOVED***).
- Clean shutdown (***REMOVED***docker compose down***REMOVED***): exit ***REMOVED***0***REMOVED*** (named volume preserved).
