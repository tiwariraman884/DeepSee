# MASTER ISSUE TRACKER — DeepSea Guardian CIRM

## Strategic Mode: SOFTWARE-FIRST (Stage I)

| Issue | Title | Status | Notes / Blocker |
|---|---|---|---|
| CIRM-01 | Repository change review | `PASS` | Working tree reviewed; stabilization + B3/B4/B5 + Docker fixes verified |
| CIRM-02 | Remote integration verification | `PASS` | `origin/main` (`18ddf83`) is an ancestor of `fix/critical-stabilization` (0 behind, 2 local commits ahead) |
| CIRM-03 | Credential incident remediation | `AWAITING_USER_APPROVAL` | Local `.env`, `frontend/.env.local`, `.data/deepsea.db` rotated; docs redacted; `secret-scan.js` + pre-commit + CI added; `isolated.clone/` history scan clean (`0` findings). External host rotation & optional scoped remote history push await owner approval. |
| CIRM-04 | Docker image build and runtime | `PASS` | Fixed Python 3.11 markers in `ml/requirements.txt`, `backend/scripts/` copy & `node:22-bookworm` in `backend/Dockerfile`, `python3 make g++` in `frontend/Dockerfile`, `ESP32_DEVICE_KEYS` in `docker-compose.yml`. Both containers healthy, restart-persistent, ops sidecar `exit 0`. |
| CIRM-05 | Runtime E2E verification (virtual devices) | `PASS` | Authenticated `esp32_001` (`hardware_test`) -> ML inference -> alert -> drone dispatch -> inspection handoff -> SSE -> frontend proxy `200`, plus failure scenarios (`401`/`403`/`400`/`202` partial). |
| CIRM-06 | Durable ingestion idempotency | `PASS` | `readingId` / `X-Idempotency-Key`, `ingestion_records` table, partial unique index `idx_sr_scope_reading`, `409 IDEMPOTENCY_CONFLICT` on payload mismatch, `200 idempotent:true` on retry; verified by `ingestIdempotency.test.ts`. |
| CIRM-07 | Replay protection & signed device contracts | `PASS` | Protocol v2 HMAC-SHA256 over canonical method/path/timestamp/nonce/bodyHash, ±120s window, atomic `device_nonces` table, `DEVICE_AUTH_REQUIRE_SIGNED` strict mode, updated `simulate_live_data.py`; verified by `deviceReplayAuth.test.ts`. |
| CIRM-08 | Secure public software deployment | `NOT_RUN` | Gate D — awaiting authorization / infrastructure approval |
| CIRM-10A | Available-data scientific evaluation | `PENDING` | Stage I software-first evaluation |
| CIRM-09 | Physical hardware validation (ESP32 / sensors) | `DEFERRED_TO_HARDWARE_STAGE` | Deferred to Stage II |
| CIRM-10B | Physical and field scientific validation | `DEFERRED_TO_FIELD_VALIDATION` | Deferred to Stage III |
