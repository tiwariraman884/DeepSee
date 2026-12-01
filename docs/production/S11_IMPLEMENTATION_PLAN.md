# DeepSea Guardian — S11 Implementation Plan (Performance & Resilience)

**Phase:** S11  
**Branch:** `fix/critical-stabilization`  
**Baselines:** S06 `148dbef`, S07 `be0e949`, S08 `f2978dd`, S09 `ecda8c2`, S10 `2ff4a94`

## Scope (`S11-01`–`S11-08`)
1. **Performance Harness (`S11-01`):** `scripts/s11-benchmark.mjs` generating Protocol v2 signed telemetry + API endpoint latency summaries without printing secrets.
2. **API & Ingestion Benchmarks (`S11-02`, `S11-03`, `S11-06`):** Execute bounded L1 (10 devices, 5s) & L2 (100 devices, 20s) runs against hardened `deepsea-s11` Nginx staging, measuring `docker stats` CPU/RAM, rate-limit behavior, and PostgreSQL row reconciliation.
3. **Controlled Failures & Recovery (`S11-04`):** PostgreSQL pause/unpause (`/api/ready` 503->200) and backend restart recovery (`4s`).
4. **Credential Persistence & Template Tracking (`S11-05`):** `backend/src/__tests__/s11Resilience.test.ts` (`FPC-026`) and `!.env.staging.example` in `.gitignore` (`FPC-038`).
5. **Grafana Dashboards, Traces & Hardened Staging E2E (`S11-07`, `S11-08`):** `monitoring/grafana/dashboards/deepsea-overview.json` (`FPC-035`), `mission.dispatch` & `report.generate` spans (`FPC-037`), and Playwright browser E2E through Nginx `http://localhost:8080` (`FPC-041`).
