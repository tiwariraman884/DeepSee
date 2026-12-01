# CIRM-04 — Docker Runtime Verification (`PASS`)

## Fixes Required for Clean Docker Build & Runtime
1. `ml/requirements.txt`: added Python `<3.12` markers (`numpy==2.4.6`, `pandas>=2.2.3,<4.0.0`, `scikit-learn>=1.6.0,<2.0.0`) so Debian Bookworm Python 3.11 builds cleanly while preserving Python 3.14 pins.
2. `backend/Dockerfile`: copied `backend/scripts/` before `npm ci` (for `patch-esbuild-jest.js`) and upgraded `node:20-bookworm` -> `node:22-bookworm` to fix `better-sqlite3` SIGSEGV (exit `139`) and match CI.
3. `frontend/Dockerfile`: added `apk add --no-cache python3 make g++` for `better-sqlite3` native build on Alpine.
4. `docker-compose.yml`: forwarded `ESP32_DEVICE_KEYS` and `ESP32_DEVICE_KEY` to `backend`.

## Verified Checks
- `docker compose config --quiet`: exit `0`.
- `docker compose build`: exit `0` (`deepsea-backend` + `deepsea-frontend`).
- `docker compose up -d --wait`: exit `0`; `deepsea-backend-1` (`healthy`), `deepsea-frontend-1` (`Up`).
- `GET http://localhost:5000/api/ready`: `200`, `database.ok=true` (`0.06ms`), `ml.ok=true` (`in-process`), `sensorPipeline.active=true`, `storage.freePct=0`.
- `GET http://localhost:3000/`: `200` (`text/html`).
- `GET http://localhost:3000/api/sensors` (authenticated cookie): `200`.
- `GET http://localhost:5000/api/sensors/stream`: `200` (`text/event-stream`, `4` chunks received).
- Restart persistence (`docker compose restart backend`): returned `healthy`; `6` ingested readings and `1` drone persisted in `backend-data` volume.
- Ops maintenance sidecar (`docker compose --profile ops run --rm maintenance node /app/scripts/db-maintenance.js --report --prune-readings 90 --dry-run`): exit `0` (`auto_vacuum=2`).
- Clean shutdown (`docker compose down`): exit `0` (named volume preserved).
