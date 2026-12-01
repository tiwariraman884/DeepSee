# Environment Configuration & Measured Infrastructure Reference (`FPC-015`)

## 1. Mandatory Production Variables (Fail-Closed)
- `NODE_ENV=production`
- `DATABASE_URL` (PostgreSQL 16 required; `adapter.ts` fails closed if absent)
- `AUTH_SECRET` (minimum 32 chars; verified `NO_AUTH_SECRET_EXIT=1`)
- `ADMIN_EMAIL`, `ADMIN_PASSWORD` (unique rotated credentials)
- `ESP32_DEVICE_KEYS` (`<id>:<hmac-secret>,...`; Protocol v2 enforced in production)
- `METRICS_TOKEN` (protects `/api/metrics`)
- `BACKUP_ENCRYPTION_KEY`, `BACKUP_OFFSITE_TARGET` (AES-256-GCM + TLS/S3 off-site)
- `GRAFANA_ADMIN_PASSWORD` (for `--profile monitoring`)

## 2. Measured Baseline Capacity & Infrastructure Requirements
Measured on the 6-service `v3`/`v2` Docker staging stack (`100` simulated devices at `3.18 req/s`, 10-minute preflight):
- **Compute & RAM (measured steady-state + container limits):**
  - `backend` (`deepsea-fpc-backend:v3`, `MobileNetV3-Small` + Node 22): `668.1 MiB` observed / **`1536m`** limit (`1–2 vCPU`).
  - `frontend` (`deepsea-fpc-frontend:v3`, Next 16): `131.1 MiB` observed / **`1024m`** limit (`1 vCPU`).
  - `postgres:16-alpine`: `47.12 MiB` observed (`512m–1024m` recommended for prod + WAL).
  - `nginx:1.31.10-alpine`: `10.58 MiB` observed (`128m–256m`).
  - `prom/prometheus:v3.16.0` + `grafana/grafana:13.3.2`: ~`512m–1024m` combined (`127.0.0.1` only).
- **Storage & Network:** ~`10 GB` container images + `20–50 GB` persistent PG/WAL volume + encrypted off-site bucket (`30d` retention); `~3.2 req/s` baseline (~`1–2 Mbps` telemetry + SSE); public domain + CA-signed TLS (`443` → Nginx).
- **Local TLS Verification:** Verified over `https://127.0.0.1:8443` (self-signed local cert: `/login` `200`, HSTS + `X-Frame-Options: SAMEORIGIN`, `/api/ready` `200`, `/api/auth/login` `200`, SSE `200 text/event-stream`). Public TLS/DNS remains `OPERATOR_DEPENDENT`.
