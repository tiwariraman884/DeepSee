# Container Security Report (FPC-039)

Executed ***REMOVED***aquasec/trivy:latest***REMOVED*** (***REMOVED***--scanners vuln --severity HIGH,CRITICAL***REMOVED***) against all 6 local application and infrastructure images:

| Image | HIGH | CRITICAL | Primary Sources |
|---|---|---|---|
| ***REMOVED***deepsea-s11-backend:latest***REMOVED*** (Debian 12.15) | 508 | 25 | ***REMOVED***node:22-bookworm***REMOVED*** full OS packages (***REMOVED***490***REMOVED*** Debian CVEs) ***REMOVED*** ***REMOVED***Pillow==12.3.0***REMOVED*** |
| ***REMOVED***deepsea-s11-frontend:latest***REMOVED*** (Alpine 3.23.4) | 29 | 1 | ***REMOVED***alpine 3.23.4***REMOVED*** (***REMOVED***6H/0C***REMOVED***), ***REMOVED***Node.js***REMOVED*** (***REMOVED***23H/1C***REMOVED***) |
| ***REMOVED***postgres:16-alpine***REMOVED*** (Alpine 3.24.3) | 51 | 1 | ***REMOVED***alpine 3.24.3***REMOVED*** (***REMOVED***26H/0C***REMOVED***), ***REMOVED***gosu***REMOVED*** (***REMOVED***25H/1C***REMOVED***) |
| ***REMOVED***nginx:1.27-alpine***REMOVED*** (Alpine 3.21.3) | 74 | 3 | ***REMOVED***alpine 3.21.3***REMOVED*** OS packages |
| ***REMOVED***prom/prometheus:v2.55.1***REMOVED*** | 112 | 4 | Go stdlib/deps in ***REMOVED***bin/prometheus***REMOVED*** (***REMOVED***57H/2C***REMOVED***), ***REMOVED***bin/promtool***REMOVED*** (***REMOVED***55H/2C***REMOVED***) |
| ***REMOVED***grafana/grafana:11.3.1***REMOVED*** | 147 | 9 | ***REMOVED***alpine 3.20.3***REMOVED*** (***REMOVED***21H/2C***REMOVED***), ***REMOVED***grafana***REMOVED*** binaries |

## Residual Risk & Remediation Path
- ***REMOVED***backend/Dockerfile***REMOVED*** uses ***REMOVED***node:22-bookworm***REMOVED*** (421 Debian packages) to support Python/ML wheels (***REMOVED***numpy***REMOVED***, ***REMOVED***scikit-learn***REMOVED***, ***REMOVED***torch***REMOVED***cpu***REMOVED***); switching to ***REMOVED***node:22-bookworm-slim***REMOVED*** ***REMOVED*** multi-stage build and refreshing base image digests (***REMOVED***postgres:16-alpine***REMOVED***, ***REMOVED***nginx:1.27-alpine***REMOVED***, ***REMOVED***prom/prometheus***REMOVED***, ***REMOVED***grafana/grafana***REMOVED***) requires operator/post-FPC rebuild validation.
- Status: ***REMOVED***FPC-039***REMOVED*** remains ***REMOVED***OPEN***REMOVED*** (***REMOVED***OPERATOR_DEPENDENT***REMOVED***) until base-image/Pillow upgrades are scheduled and re-scanned.
