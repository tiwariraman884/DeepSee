# DeepSea Guardian — Threat Model

**Date:** 2026-11-28  
**Scope:** Software-first production architecture (Stage I), accounting for future physical hardware (Stage II).

---

## 1. Protected Assets & Trust Boundaries

### Protected Assets
1. **Credentials & Signing Secrets:** ***REMOVED***AUTH_SECRET***REMOVED***, ***REMOVED***ESP32_DEVICE_KEYS***REMOVED***, ***REMOVED***ADMIN_PASSWORD***REMOVED***, bcrypt user hashes, API tokens, future DB/S3 credentials.
2. **Telemetry & Provenance Integrity:** ***REMOVED***sensor_readings***REMOVED***, ***REMOVED***ingestion_records***REMOVED***, ***REMOVED***device_nonces***REMOVED***, scientific datasets.
3. **Incident & Alert State:** ***REMOVED***alerts***REMOVED***, ***REMOVED***drone_inspections***REMOVED***, ***REMOVED***inspection_evidence***REMOVED***, ***REMOVED***incident_reports***REMOVED***, ***REMOVED***vision_frames***REMOVED***.
4. **ML Model Artifacts:** ***REMOVED***ml/anomaly_model.pkl***REMOVED***, ***REMOVED***ml/species_classifier.pt***REMOVED***, ***REMOVED***ml/species_label_map.json***REMOVED***.
5. **Backups & Audit Logs:** ***REMOVED***.db***REMOVED***/***REMOVED***.manifest.json***REMOVED*** snapshots and future PostgreSQL dumps/WAL archives.

### Trust Boundaries
- **TB-1 (Public Edge):** Untrusted internet -> Next.js frontend / Express API (HTTPS reverse proxy).
- **TB-2 (Device Edge):** Virtual/future physical devices -> ***REMOVED***deviceAuth***REMOVED*** (***REMOVED***POST /api/sensors/ingest***REMOVED***, ***REMOVED***/diagnostics***REMOVED***).
- **TB-3 (External Data):** External scientific dataset APIs (NOAA/Copernicus/etc.) -> validated ingestion adapters.
- **TB-4 (Internal App/ML/DB):** Backend Express <-> Python ML (***REMOVED***NDJSON***REMOVED*** / private FastAPI) <-> PostgreSQL/SQLite.
- **TB-5 (CI/CD & Repo):** GitHub repo, GitHub Actions, Docker registry, backup storage.

---

## 2. Threat Matrix, Existing Controls & Residual Risks

| Threat | Vector / Impact | Existing Controls | Residual Risk & Required Mitigation |
|---|---|---|---|
| **Unauthorized telemetry ingestion** | Spoofed ***REMOVED***POST /api/sensors/ingest***REMOVED*** | Protocol v2 HMAC-SHA256 (***REMOVED***deviceAuth.ts***REMOVED***), ***REMOVED***SENSOR_SCOPE_DENIED***REMOVED*** (***REMOVED***sensorId === device.sensorId***REMOVED***), ***REMOVED***SIGNED_AUTH_REQUIRED***REMOVED*** in prod. | Physical ESP32 firmware still on v1 (deferred Stage II); v1 fallback possible if operator sets ***REMOVED***DEVICE_AUTH_REQUIRE_SIGNED=false***REMOVED***. |
| **Credential compromise** | Leaked ***REMOVED***.env***REMOVED***, ***REMOVED***AUTH_SECRET***REMOVED***, or device keys | ***REMOVED***secret-scan.js***REMOVED*** ***REMOVED*** ***REMOVED***.githooks/pre-commit***REMOVED*** ***REMOVED*** CI ***REMOVED***secret-scan***REMOVED***; constant-time ***REMOVED***timingSafeEqual***REMOVED***; secrets excluded from SQLite. | **BLOCKER (Gate D):** External host credentials unrotated & remote Git history contains historical commits (***REMOVED***CIRM-03***REMOVED***). |
| **Replay attacks** | Re-sending captured signed device request | ***REMOVED***X-Device-Timestamp***REMOVED*** (***REMOVED***±120s***REMOVED*** window) ***REMOVED*** atomic ***REMOVED***device_nonces***REMOVED*** PK (***REMOVED***403 REPLAY_DETECTED***REMOVED***). | Nonce table growth under high load if cleanup lags (mitigated by indexed ***REMOVED***expires_at***REMOVED*** purge). |
| **Duplicate logical processing** | Retries/concurrent requests creating duplicate alerts/missions | ***REMOVED***ingestion_records***REMOVED*** PK ***REMOVED*** ***REMOVED***idx_sr_scope_reading***REMOVED*** ***REMOVED*** ***REMOVED***persistReading(): boolean***REMOVED*** ***REMOVED*** ***REMOVED***recoverQueuedIngestions()***REMOVED***. | Legacy requests omitting ***REMOVED***readingId***REMOVED*** are not deduplicated; enforce ***REMOVED***readingId***REMOVED*** for all device/simulator v2 traffic. |
| **Authorization bypass / Privilege escalation** | Forged JWT, ***REMOVED***alg=none***REMOVED***, profile ***REMOVED***role***REMOVED*** injection, test bypass in prod | ***REMOVED***authMiddleware.ts***REMOVED*** (***REMOVED***HS256***REMOVED***, mandatory ***REMOVED***exp***REMOVED***, ***REMOVED***assertSafeProductionAuth()***REMOVED***), ***REMOVED***profilePatchSchema.strict()***REMOVED***. | Session revocation before ***REMOVED***exp***REMOVED*** not implemented (stateless JWT); add token version/blocklist if needed. |
| **Data poisoning / Malicious scientific datasets** | Out-of-range telemetry or malformed external dataset | Zod physical bounds (***REMOVED***validation.ts***REMOVED***), strict ***REMOVED***missingMlFeatures()***REMOVED*** gate (no default substitution). | Statistical poisoning within valid physical bounds (e.g. subtle drift) requires anomaly/drift monitoring. |
| **Model artifact tampering** | Modified ***REMOVED***.pkl***REMOVED*** / ***REMOVED***.pt***REMOVED*** executing pickle/code or skewing predictions | ***REMOVED***ml/verify_artifacts.py***REMOVED*** SHA-256 verification (***REMOVED***anomaly_model.pkl***REMOVED*** pinned). | Runtime startup does not yet abort on unverified ***REMOVED***species_classifier.pt***REMOVED*** hash; enforce manifest check at boot. |
| **Sensitive info leakage** | Error stack traces, unredacted logs, backups committed to Git | ***REMOVED***httpErrors.ts***REMOVED***, ***REMOVED***.gitignore***REMOVED***/***REMOVED***.dockerignore***REMOVED*** backup exclusions, ***REMOVED***secret-scan.js***REMOVED*** redaction. | Unstructured ***REMOVED***console.log***REMOVED*** could log headers if added carelessly; enforce log redaction middleware (ADR-012). |
| **Denial of Service (DoS)** | SSE connection exhaustion, request floods, large payloads | ***REMOVED***rateLimit.ts***REMOVED*** (100/min API, 5/min auth), ***REMOVED***MAX_SSE_CLIENTS=200***REMOVED***, ***REMOVED***express.json({ limit: "10mb" })***REMOVED***. | In-memory rate limiter resets on restart / doesn't share across replicas; ***REMOVED***/api/sensors/stream***REMOVED*** is unauthenticated. |
| **Database corruption / Backup exposure** | Tests writing real DB, unsafe restore, unencrypted backups | ***REMOVED***jest.setup.ts***REMOVED*** fail-closed isolation, ***REMOVED***VACUUM INTO***REMOVED*** ***REMOVED*** SHA-256 manifest, restore guard blocking ***REMOVED***.data***REMOVED***. | Local backups on same host/disk remain vulnerable to host failure until encrypted off-site backups are enabled. |
| **Unauthorized admin actions** | Compromised admin or unlogged config changes | ***REMOVED***requireAdmin***REMOVED***, rotated local admin password hash. | No durable ***REMOVED***audit_log***REMOVED*** table yet for admin/maintenance actions (***REMOVED***FR-21***REMOVED***). |
| **Simulated data mistaken for physical data** | ***REMOVED***hardware_test***REMOVED*** / ***REMOVED***simulated***REMOVED*** shown as live ocean data | ***REMOVED***source***REMOVED*** provenance column (***REMOVED***hardware***REMOVED***, ***REMOVED***hardware_test***REMOVED***, ***REMOVED***simulated***REMOVED***, ***REMOVED***manual***REMOVED***), ***REMOVED***X-Device-Mode: test***REMOVED***. | Must enforce explicit provenance badges across all UI views and reports (***REMOVED***DATA_PROVENANCE_POLICY.md***REMOVED***). |
| **Future physical actuator misuse (Stage II)** | Unauthorized drone/hardware command | No physical actuator endpoints exist in Stage I. | Must require signed command auth, geofencing, and hardware interlocks before Stage II activation. |
