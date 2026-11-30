# DeepSea Guardian — Final Runtime Image Manifest (T08)

**Phase:** T08 — Final Integrated Regression and System Verification  
**Candidate Revision:** ***REMOVED***fix/critical-stabilization***REMOVED*** (***REMOVED***86d5dd8***REMOVED*** ***REMOVED*** T08 verified fixes)  
**Docker Engine:** ***REMOVED***29.7.2***REMOVED*** (linux/amd64)

## 1. Candidate Application Images

| Image | Tag | Image ID | Size (bytes) | Non-Root User | Runtime Stack |
|---|---|---|---|---|---|
| ***REMOVED***deepsea-t08-backend***REMOVED*** | ***REMOVED***candidate***REMOVED*** | ***REMOVED***sha256:38ca3e30c66410196f5d409edc460e07c46c2ac02d06d9bdceea9201d33dfc4b***REMOVED*** | ***REMOVED***3.28 GB***REMOVED*** (compressed/unpacked) | ***REMOVED***uid=1000(node)***REMOVED*** | Node ***REMOVED***v22.23.5***REMOVED***, Python ***REMOVED***3.13.5***REMOVED***, ***REMOVED***torch 2.15.0***REMOVED***cpu***REMOVED***, ***REMOVED***sklearn 1.9.0***REMOVED***, ***REMOVED***joblib 1.5.3***REMOVED***, ***REMOVED***numpy 2.5.1***REMOVED*** |
| ***REMOVED***deepsea-t08-frontend***REMOVED*** | ***REMOVED***candidate***REMOVED*** | ***REMOVED***sha256:f9501c9994bef23bcdbd2ed463e7367f5a0bea121b5725fd0d4ab3bbd76516b1***REMOVED*** | ***REMOVED***576,119,783***REMOVED*** | ***REMOVED***uid=1000(node)***REMOVED*** | Node ***REMOVED***v22.23.5***REMOVED***, Next.js ***REMOVED***16.4.6***REMOVED*** (***REMOVED***96/96***REMOVED*** routes) |

> **Note on Legacy Tags:** Earlier tags (***REMOVED***deepsea-fpc-backend:v3***REMOVED***, ***REMOVED***deepsea-fpc-frontend:v3***REMOVED***) predate T03–T08 changes and are superseded by ***REMOVED***deepsea-t08-backend:candidate***REMOVED*** and ***REMOVED***deepsea-t08-frontend:candidate***REMOVED***.

## 2. Infrastructure Images (Digest-Pinned in ***REMOVED***docker-compose.yml***REMOVED***)

| Service | Image & Tag | Pinned Digest |
|---|---|---|
| ***REMOVED***postgres***REMOVED*** | ***REMOVED***postgres:16-alpine***REMOVED*** | ***REMOVED***sha256:f2f98726820d0342055351c6e9d36e705f5bfffb3dd53ff556325114b08afb6d***REMOVED*** |
| ***REMOVED***proxy***REMOVED*** | ***REMOVED***nginx:1.31.10-alpine***REMOVED*** | ***REMOVED***sha256:7fc0fb4af7bf006aeb31aea88069976060f8f0a0a86b667126742cc17f4e31ae***REMOVED*** |
| ***REMOVED***prometheus***REMOVED*** | ***REMOVED***prom/prometheus:v3.16.0***REMOVED*** | ***REMOVED***sha256:e04987641b57704f408e31f6373ba4138ecf27cb4a165d24aabb6c38fddd0f06***REMOVED*** |
| ***REMOVED***grafana***REMOVED*** | ***REMOVED***grafana/grafana:13.3.2***REMOVED*** | ***REMOVED***sha256:81556409ba48b2b922e0adb69a2511337d8ba7578f11962eefa6149a2d815101***REMOVED*** |

## 3. T08 Container Security Scan Summary (***REMOVED***aquasec/trivy:0.76.2***REMOVED***)

| Image | ***REMOVED***HIGH***REMOVED*** | ***REMOVED***CRITICAL***REMOVED*** | Fixable ***REMOVED***H/C***REMOVED*** | Secrets |
|---|---|---|---|---|
| ***REMOVED***deepsea-t08-frontend:candidate***REMOVED*** | ***REMOVED***0***REMOVED*** | ***REMOVED***0***REMOVED*** | ***REMOVED***0 / 0***REMOVED*** | ***REMOVED***0***REMOVED*** |
| ***REMOVED***deepsea-t08-backend:candidate***REMOVED*** | ***REMOVED***84***REMOVED*** | ***REMOVED***0***REMOVED*** | ***REMOVED***7 / 0***REMOVED*** | ***REMOVED***0***REMOVED*** |
| ***REMOVED***postgres:16-alpine***REMOVED*** | ***REMOVED***32***REMOVED*** | ***REMOVED***1***REMOVED*** | ***REMOVED***32 / 1***REMOVED*** | ***REMOVED***0***REMOVED*** |
| ***REMOVED***nginx:1.31.10-alpine***REMOVED*** | ***REMOVED***6***REMOVED*** | ***REMOVED***0***REMOVED*** | ***REMOVED***6 / 0***REMOVED*** | ***REMOVED***0***REMOVED*** |
| ***REMOVED***prom/prometheus:v3.16.0***REMOVED*** | ***REMOVED***2***REMOVED*** | ***REMOVED***0***REMOVED*** | ***REMOVED***2 / 0***REMOVED*** | ***REMOVED***0***REMOVED*** |
| ***REMOVED***grafana/grafana:13.3.2***REMOVED*** | ***REMOVED***15***REMOVED*** | ***REMOVED***0***REMOVED*** | ***REMOVED***15 / 0***REMOVED*** | ***REMOVED***0***REMOVED*** |
| **Total (6-service stack)** | **139** | **1** | **62 / 1** | **0** |

## 4. T08 Build & Runtime Fixes Applied

- ***REMOVED***frontend/Dockerfile***REMOVED***: switched build step to ***REMOVED***NEXT_TELEMETRY_DISABLED=1 npx next build --webpack && npm prune --omit=dev***REMOVED*** and ***REMOVED***COPY --chown=node:node***REMOVED*** to eliminate Alpine build stalls and overlayfs ***REMOVED***chown -R***REMOVED*** hangs.
- ***REMOVED***docker-compose.yml***REMOVED***: replaced ***REMOVED***curl -fsS http://localhost:5000/api/ready***REMOVED*** backend healthcheck (which failed in ***REMOVED***node:22-trixie-slim***REMOVED*** because ***REMOVED***curl***REMOVED*** is not installed) with ***REMOVED***node -e "fetch('http://localhost:5000/api/ready').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"***REMOVED***.
