# Final Production Closure — Final Verification Evidence

- **Branch:** `fix/critical-stabilization`
- **Release Gate Status:** `FPC_LOCAL_COMPLETE_OPERATOR_ACTION_REQUIRED`
- **Public Deployment Status:** `PUBLIC_DEPLOYMENT_BLOCKED`

| Check | Command / Target | Observed Result |
|---|---|---|
| **Backend Typecheck** | `cd backend && npx tsc --noEmit` | `exit 0` (`0` errors) |
| **Backend PG 16 Regression** | `DATABASE_URL=postgres://deepsea:deepsea@127.0.0.1:55434/deepsea_test npx jest --runInBand` | **`29/29` suites, `229/229` tests** (`0` skipped, `0` failed, `exit 0` without `--forceExit`) |
| **Frontend Typecheck / Lint / Unit Tests / Build** | `cd frontend && npx tsc --noEmit && npm run lint && npm test && npm run build` | `tsc` clean, `eslint .` (`0` errors), `36/36` tests, `next build` (`96` routes, `Proxy` active) |
| **Dependency Audit** | `npm audit --omit=dev` (`backend` & `frontend`) + `npm audit` (`frontend`) | `backend` prod: `0` vulns (`26` Jest dev-only); `frontend`: **`0` prod & `0` total vulns** (`next@16.4.6`, `zod@4.6.7`) |
| **Container Vulnerability Scan** | `aquasec/trivy:latest` (`0.76.2`, DB `2026-11-29 12:59 UTC`) | `deepsea-fpc-backend:v3`: `84H/0C` (from `508H/25C`), `deepsea-fpc-frontend:v3`: `0H/0C` (from `29H/1C`), `nginx:1.31.10-alpine`: `6H/0C` (from `74H/3C`), `prom/prometheus:v3.16.0`: `2H/0C`, `grafana/grafana:13.3.2`: `15H/0C`, `postgres:16-alpine`: `32H/1C` |
| **Secret Scan** | `node scripts/secret-scan.js --working-tree` + `--history` (`deepsea-sanitized` `f28b69f`) | Active working tree: `0` findings; Active history (`d0a8306`): `9` historical findings; Sanitized copy (`f28b69f`, `56` commits): **`0` history & `0` working-tree findings** |
| **Non-Root Container UIDs** | `docker exec ... id` (`deepsea-fpc-backend:v2`, `deepsea-fpc-frontend:v2`) | `uid=1000(node) gid=1000(node)` |
| **Primary ML Runtime & Malformed Input** | `classify_species_server` + `ml/app.py` inside `deepsea-fpc-backend:v2` | `MobileNetV3-Small` (`23` classes, `325.0 MB` RSS); `APP_BAD_B64: 400`, `APP_CORRUPT_IMG: 400`; `33` samples (`78.8%` vs RF `51.5%`); synthetic OOD (`0.17–0.35`) |
| **Keyboard-Only & Hardened Nginx E2E** | Playwright against `http://localhost:8080` (`deepsea-fpc-frontend:v2` + `deepsea-fpc-backend:v2`) | `KB_FORM_VALIDATION_SHOWN=true`, `KB_LOGIN_STATUS=200`, `KB_TAB_FOCUS_COUNT=8`, `SSE_DOM_UPDATED=true`, `REPORT_HAS_MOBILENET=true`, `BROWSER_PDF_DOWNLOAD=200` (`6232` bytes, `%PDF-`) |
| **10-Minute 100-Device Preflight** | `node scripts/s11-benchmark.mjs --base-url http://127.0.0.1:8080 --devices 100 --multi-device --batch-size 1 --interval-ms 300 --duration-s 600` | **`1910/1910` HTTP `202`** (`0` `429`s, `p95=93.65ms`), **`1911/1911` outbox `done`**, backend `668.1 MiB / 1.5 GiB` |
| **Live Alert & Multi-Version Rollback** | Prometheus `DeepSeaPostgresDown` + `deepsea-fpc-backend`↔`deepsea-s10-backend` | `inactive`→`pending`(30s)→`firing`(60s)→`inactive`(30s); rollback `14s` / roll-forward `6s` (`193` rows preserved) |
| **T04 Platform & Accessibility Checks** | Native Windows `Python 3.14.6` vs `deepsea-fpc-backend:v3` + `t04-keyboard-a11y.mjs` + `a11y-audit.mjs` | Windows `predict_server.py` (`0`) & `classify_species_server.py` (`kind=torch`, `23` classes) vs `v3` (`DOCKER_V3_PREDICT: 0`); `9/9` routes keyboard (`EXIT=0`) + `17/17` `axe-core` (`0` violations); NVDA absent (`NOT_RUN`) |
