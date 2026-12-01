# DeepSea Guardian — Threat Model

**Date:** 2026-11-28  
**Scope:** Software-first production architecture (Stage I), accounting for future physical hardware (Stage II).

---

## 1. Protected Assets & Trust Boundaries

### Protected Assets
1. **Credentials & Signing Secrets:** `AUTH_SECRET`, `ESP32_DEVICE_KEYS`, `ADMIN_PASSWORD`, bcrypt user hashes, API tokens, future DB/S3 credentials.
2. **Telemetry & Provenance Integrity:** `sensor_readings`, `ingestion_records`, `device_nonces`, scientific datasets.
3. **Incident & Alert State:** `alerts`, `drone_inspections`, `inspection_evidence`, `incident_reports`, `vision_frames`.
4. **ML Model Artifacts:** `ml/anomaly_model.pkl`, `ml/species_classifier.pt`, `ml/species_label_map.json`.
5. **Backups & Audit Logs:** `.db`/`.manifest.json` snapshots and future PostgreSQL dumps/WAL archives.

### Trust Boundaries
- **TB-1 (Public Edge):** Untrusted internet -> Next.js frontend / Express API (HTTPS reverse proxy).
- **TB-2 (Device Edge):** Virtual/future physical devices -> `deviceAuth` (`POST /api/sensors/ingest`, `/diagnostics`).
- **TB-3 (External Data):** External scientific dataset APIs (NOAA/Copernicus/etc.) -> validated ingestion adapters.
- **TB-4 (Internal App/ML/DB):** Backend Express <-> Python ML (`NDJSON` / private FastAPI) <-> PostgreSQL/SQLite.
- **TB-5 (CI/CD & Repo):** GitHub repo, GitHub Actions, Docker registry, backup storage.

---

## 2. Threat Matrix, Existing Controls & Residual Risks

| Threat | Vector / Impact | Existing Controls | Residual Risk & Required Mitigation |
|---|---|---|---|
| **Unauthorized telemetry ingestion** | Spoofed `POST /api/sensors/ingest` | Protocol v2 HMAC-SHA256 (`deviceAuth.ts`), `SENSOR_SCOPE_DENIED` (`sensorId === device.sensorId`), `SIGNED_AUTH_REQUIRED` in prod. | Physical ESP32 firmware still on v1 (deferred Stage II); v1 fallback possible if operator sets `DEVICE_AUTH_REQUIRE_SIGNED=false`. |
| **Credential compromise** | Leaked `.env`, `AUTH_SECRET`, or device keys | `secret-scan.js` + `.githooks/pre-commit` + CI `secret-scan`; constant-time `timingSafeEqual`; secrets excluded from SQLite. | **BLOCKER (Gate D):** External host credentials unrotated & remote Git history contains historical commits (`CIRM-03`). |
| **Replay attacks** | Re-sending captured signed device request | `X-Device-Timestamp` (`±120s` window) + atomic `device_nonces` PK (`403 REPLAY_DETECTED`). | Nonce table growth under high load if cleanup lags (mitigated by indexed `expires_at` purge). |
| **Duplicate logical processing** | Retries/concurrent requests creating duplicate alerts/missions | `ingestion_records` PK + `idx_sr_scope_reading` + `persistReading(): boolean` + `recoverQueuedIngestions()`. | Legacy requests omitting `readingId` are not deduplicated; enforce `readingId` for all device/simulator v2 traffic. |
| **Authorization bypass / Privilege escalation** | Forged JWT, `alg=none`, profile `role` injection, test bypass in prod | `authMiddleware.ts` (`HS256`, mandatory `exp`, `assertSafeProductionAuth()`), `profilePatchSchema.strict()`. | Session revocation before `exp` not implemented (stateless JWT); add token version/blocklist if needed. |
| **Data poisoning / Malicious scientific datasets** | Out-of-range telemetry or malformed external dataset | Zod physical bounds (`validation.ts`), strict `missingMlFeatures()` gate (no default substitution). | Statistical poisoning within valid physical bounds (e.g. subtle drift) requires anomaly/drift monitoring. |
| **Model artifact tampering** | Modified `.pkl` / `.pt` executing pickle/code or skewing predictions | `ml/verify_artifacts.py` SHA-256 verification (`anomaly_model.pkl` pinned). | Runtime startup does not yet abort on unverified `species_classifier.pt` hash; enforce manifest check at boot. |
| **Sensitive info leakage** | Error stack traces, unredacted logs, backups committed to Git | `httpErrors.ts`, `.gitignore`/`.dockerignore` backup exclusions, `secret-scan.js` redaction. | Unstructured `console.log` could log headers if added carelessly; enforce log redaction middleware (ADR-012). |
| **Denial of Service (DoS)** | SSE connection exhaustion, request floods, large payloads | `rateLimit.ts` (100/min API, 5/min auth), `MAX_SSE_CLIENTS=200`, `express.json({ limit: "10mb" })`. | In-memory rate limiter resets on restart / doesn't share across replicas; `/api/sensors/stream` is unauthenticated. |
| **Database corruption / Backup exposure** | Tests writing real DB, unsafe restore, unencrypted backups | `jest.setup.ts` fail-closed isolation, `VACUUM INTO` + SHA-256 manifest, restore guard blocking `.data`. | Local backups on same host/disk remain vulnerable to host failure until encrypted off-site backups are enabled. |
| **Unauthorized admin actions** | Compromised admin or unlogged config changes | `requireAdmin`, rotated local admin password hash. | No durable `audit_log` table yet for admin/maintenance actions (`FR-21`). |
| **Simulated data mistaken for physical data** | `hardware_test` / `simulated` shown as live ocean data | `source` provenance column (`hardware`, `hardware_test`, `simulated`, `manual`), `X-Device-Mode: test`. | Must enforce explicit provenance badges across all UI views and reports (`DATA_PROVENANCE_POLICY.md`). |
| **Future physical actuator misuse (Stage II)** | Unauthorized drone/hardware command | No physical actuator endpoints exist in Stage I. | Must require signed command auth, geofencing, and hardware interlocks before Stage II activation. |
