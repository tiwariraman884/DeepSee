# Container Security Report (`FPC-039`)

- **Scanner:** `aquasec/trivy:0.76.2`
- **Vulnerability DB:** Version `2`
- **RFPC-A Rescan Date:** `2026-11-30`

## 1. Before & After Scan Summary (`HIGH` / `CRITICAL`)

| Service | T08 Baseline (`H / C`) | RFPC-A Final (`H / C`) | Final Candidate Image / Digest | Fixable (`H / C`) | Secrets | Key Remediations |
|---|---|---|---|---|---|---|
| **Backend** | `84H / 0C` | **`79H / 0C`** | `deepsea-t08-backend:candidate` (`sha256:74c7f01ce9863bbe405cd850dabddaf148fd29426f5ddf4227ce414830f4939b`, `590 MB`) | `2 / 0` | `0` | Added `**/node_modules` & `**/.next` to `.dockerignore` (eliminated host `esbuild-jest` devDeps); removed stale `setuptools-78.1.0` / `wheel-0.45.1` / `jaraco.context-5.3.0` `.dist-info` metadata (`0` Python CVEs); fixed `CMD` to `/app/node_modules/tsx/dist/cli.mjs` |
| **Frontend** | `0H / 0C` | **`0H / 0C`** | `deepsea-t08-frontend:candidate` (`sha256:f9501c9994bef23bcdbd2ed463e7367f5a0bea121b5725fd0d4ab3bbd76516b1`, `576 MB`) | `0 / 0` | `0` | `node:22-alpine` + `apk upgrade`, `NEXT_TELEMETRY_DISABLED=1 npx next build --webpack`, `npm prune --omit=dev`, `npm`/`corepack` CLI removed |
| **PostgreSQL** | `32H / 1C` | **`32H / 1C`** | `postgres:16-alpine@sha256:f2f98726820d0342055351c6e9d36e705f5bfffb3dd53ff556325114b08afb6d` | `32 / 1` | `0` | Verified already on latest upstream `postgres:16-alpine` manifest digest |
| **Nginx** | `6H / 0C` | **`6H / 0C`** | `nginx:1.31.10-alpine@sha256:7fc0fb4af7bf006aeb31aea88069976060f8f0a0a86b667126742cc17f4e31ae` | `6 / 0` | `0` | Verified already on latest upstream digest; `xslt` module unused |
| **Prometheus** | `2H / 0C` | **`2H / 0C`** | `prom/prometheus:v3.16.0@sha256:e04987641b57704f408e31f6373ba4138ecf27cb4a165d24aabb6c38fddd0f06` | `2 / 0` | `0` | Verified already on latest upstream digest; bound `127.0.0.1:9090` |
| **Grafana** | `15H / 0C` | **`15H / 0C`** | `grafana/grafana:13.3.2@sha256:81556409ba48b2b922e0adb69a2511337d8ba7578f11962eefa6149a2d815101` | `15 / 0` | `0` | Verified already on latest upstream digest; bound `127.0.0.1:3001` |
| **Total (6 images)** | **`139H / 1C`** | **`134H / 1C`** | **All 6 verified** | **`57 / 1`** | **`0`** | **5 additional fixable backend HIGH CVEs eliminated** |

## 2. Detailed Advisory & Reachability Classification

| Image / Target | CVE(s) | Package | Installed | Fixed | Reachability & Classification | Mitigation / Upstream Advisory |
|---|---|---|---|---|---|---|
| `postgres:16-alpine` (`usr/local/bin/gosu`) | `CVE-2025-68121` (`CRITICAL`), plus `25 HIGH` (`CVE-2025-61726`, `CVE-2025-61729`, `CVE-2026-25679`..`CVE-2026-111943`) | Go `stdlib` | `v1.24.6` | `1.24.13` / `1.25.7` / `1.26.10` | **`MITIGATION_AVAILABLE` / `REQUIRES_OPERATOR_RISK_DECISION`**: `gosu` runs once as PID 1 entrypoint helper to drop root privileges to `postgres`; not network-reachable | Advisory: `https://avd.aquasec.com/nvd/cve-2025-68121`. No newer `postgres:16-alpine` upstream digest available; do not replace with unofficial image |
| `postgres:16-alpine` (Alpine `3.24.4`) | `CVE-2026-11979`, `CVE-2026-86138`–`86140`, `86142`–`86144` (`7 HIGH`) | `libxml2` | `2.13.9-r2` | `2.13.9-r5` | **`NOT_APPLICABLE_WITH_EVIDENCE`**: DeepSea schema uses relational/JSONB only, no XML parsing (`xml2` extension absent) | Advisory: `https://avd.aquasec.com/nvd/cve-2026-11979` |
| `deepsea-t08-backend:candidate` (Debian `13.8`) | `77 HIGH` OS packages (`bsdutils`, `util-linux`, `libpython3.13`, `libsqlite3-0`, `openssl`, `libexpat1`, etc.) | Debian 13 OS | `13.8` | None yet | **`APPLICABLE_NO_UPSTREAM_FIX`** | Mitigated by non-root `uid=1000(node)`, `cap_drop: ALL`, `no-new-privileges:true`, private network behind Nginx |
| `deepsea-t08-backend:candidate` (Node.js) | `CVE-2024-4068`, `CVE-2026-118664` (`2 HIGH`) | `braces`, `decode-uri-component` | `2.3.2`, `0.2.2` | `3.0.3`, `0.5.1` | **`NOT_APPLICABLE_WITH_EVIDENCE`**: Transitive deps of `npm install --no-save tsx` build/loader tooling, not HTTP request handlers | Advisory: `https://avd.aquasec.com/nvd/cve-2024-4068`, `https://avd.aquasec.com/nvd/cve-2026-118664` |
| `nginx:1.31.10-alpine` | `CVE-2026-11979`, `CVE-2026-86138`–`86140`, `86142`–`86143` (`6 HIGH`) | `libxml2` | `2.13.9-r3` | `2.13.9-r5` | **`NOT_APPLICABLE_WITH_EVIDENCE`**: `ngx_http_xslt_filter_module` not loaded in `deploy/nginx.conf` | Advisory: `https://avd.aquasec.com/nvd/cve-2026-11979` |
| `prom/prometheus:v3.16.0` | `CVE-2026-78661` (`2 HIGH`) | `golang.org/x/net` | `v0.61.0` | `0.62.0` | **`MITIGATION_AVAILABLE`**: Bound exclusively to `127.0.0.1:9090` | Advisory: `https://avd.aquasec.com/nvd/cve-2026-78661` |
| `grafana/grafana:13.3.2` | `15 HIGH` (`CVE-2026-78661`, `78667`, `78669`, `97031`, `111943`, `21728`, `28377`) | Unused bundled datasources (`mysql`, `mssql`, `loki`, `tempo`, `jaeger`, `opentsdb`, `pyroscope`, `postgres`) | `v0.58`–`v1.5.1` | `0.62.0` / `2.10.3` / `1.26.10` | **`NOT_APPLICABLE_WITH_EVIDENCE`**: Only `Prometheus` datasource is provisioned; bound to `127.0.0.1:3001` | Advisory: `https://avd.aquasec.com/nvd/cve-2026-78661` |

## 3. Status
**`FPC-039_PARTIALLY_RESOLVED`** (`OPEN`, `OPERATOR_DEPENDENT` for upstream `postgres:16-alpine` `gosu` `1C/25H` and unfixed Debian 13 `77H` risk acceptance).
