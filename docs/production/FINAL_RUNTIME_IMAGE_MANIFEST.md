# DeepSea Guardian — Final Runtime Image Manifest (T08)

**Phase:** T08 — Final Integrated Regression and System Verification  
**Candidate Revision:** `fix/critical-stabilization` (`86d5dd8` + T08 verified fixes)  
**Docker Engine:** `29.7.2` (linux/amd64)

## 1. Candidate Application Images

| Image | Tag | Image ID | Size (bytes) | Non-Root User | Runtime Stack |
|---|---|---|---|---|---|
| `deepsea-t08-backend` | `candidate` | `sha256:38ca3e30c66410196f5d409edc460e07c46c2ac02d06d9bdceea9201d33dfc4b` | `3.28 GB` (compressed/unpacked) | `uid=1000(node)` | Node `v22.23.5`, Python `3.13.5`, `torch 2.15.0+cpu`, `sklearn 1.9.0`, `joblib 1.5.3`, `numpy 2.5.1` |
| `deepsea-t08-frontend` | `candidate` | `sha256:f9501c9994bef23bcdbd2ed463e7367f5a0bea121b5725fd0d4ab3bbd76516b1` | `576,119,783` | `uid=1000(node)` | Node `v22.23.5`, Next.js `16.4.6` (`96/96` routes) |

> **Note on Legacy Tags:** Earlier tags (`deepsea-fpc-backend:v3`, `deepsea-fpc-frontend:v3`) predate T03–T08 changes and are superseded by `deepsea-t08-backend:candidate` and `deepsea-t08-frontend:candidate`.

## 2. Infrastructure Images (Digest-Pinned in `docker-compose.yml`)

| Service | Image & Tag | Pinned Digest |
|---|---|---|
| `postgres` | `postgres:16-alpine` | `sha256:f2f98726820d0342055351c6e9d36e705f5bfffb3dd53ff556325114b08afb6d` |
| `proxy` | `nginx:1.31.10-alpine` | `sha256:7fc0fb4af7bf006aeb31aea88069976060f8f0a0a86b667126742cc17f4e31ae` |
| `prometheus` | `prom/prometheus:v3.16.0` | `sha256:e04987641b57704f408e31f6373ba4138ecf27cb4a165d24aabb6c38fddd0f06` |
| `grafana` | `grafana/grafana:13.3.2` | `sha256:81556409ba48b2b922e0adb69a2511337d8ba7578f11962eefa6149a2d815101` |

## 3. T08 Container Security Scan Summary (`aquasec/trivy:0.76.2`)

| Image | `HIGH` | `CRITICAL` | Fixable `H/C` | Secrets |
|---|---|---|---|---|
| `deepsea-t08-frontend:candidate` | `0` | `0` | `0 / 0` | `0` |
| `deepsea-t08-backend:candidate` | `84` | `0` | `7 / 0` | `0` |
| `postgres:16-alpine` | `32` | `1` | `32 / 1` | `0` |
| `nginx:1.31.10-alpine` | `6` | `0` | `6 / 0` | `0` |
| `prom/prometheus:v3.16.0` | `2` | `0` | `2 / 0` | `0` |
| `grafana/grafana:13.3.2` | `15` | `0` | `15 / 0` | `0` |
| **Total (6-service stack)** | **139** | **1** | **62 / 1** | **0** |

## 4. T08 Build & Runtime Fixes Applied

- `frontend/Dockerfile`: switched build step to `NEXT_TELEMETRY_DISABLED=1 npx next build --webpack && npm prune --omit=dev` and `COPY --chown=node:node` to eliminate Alpine build stalls and overlayfs `chown -R` hangs.
- `docker-compose.yml`: replaced `curl -fsS http://localhost:5000/api/ready` backend healthcheck (which failed in `node:22-trixie-slim` because `curl` is not installed) with `node -e "fetch('http://localhost:5000/api/ready').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"`.
