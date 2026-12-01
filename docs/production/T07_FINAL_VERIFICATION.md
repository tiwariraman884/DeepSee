# T07 Final Verification — Frontend, Marine GIS, Communication & Observability

- **Branch:** `fix/critical-stabilization`
- **T07 Status:** **`T07_COMPLETE`**
- **Public Deployment Status:** **`PUBLIC_DEPLOYMENT_BLOCKED`**

## Acceptance Matrix (`UI-01` – `UI-08`)
| Criterion | Status | Evidence |
|---|---|---|
| **UI-01** | **PASS** | All routes inventoried in `FRONTEND_FUNCTIONALITY_MATRIX.md`; confirmed `AnomalyDetector` `MODEL_NOT_APPLICABLE` tri-state defect fixed; mobile 360px/390px overflow fixed on `/map` and `/scientific-data`. |
| **UI-02** | **PASS** | `GET /api/datasets/stations/geo` + `map/page.tsx` expose `noaa` and `argo` layers with station ID, provider, coordinates, `HISTORICAL_OBSERVATION` timestamp, units, and ML eligibility without spatial interpolation. |
| **UI-03** | **PASS** | `map/page.tsx` includes `Environmental parameter` selector and accessible station table alternative; `t07-browser-verify.mjs` verified `mapOk=true`. |
| **UI-04** | **PASS** | `QUEUE_RETENTION_AND_FRESHNESS_POLICY.md` documents exact durations; `pruneCompletedOutboxEvents` + `sseManager` verified in `t07QueueAndSse.test.ts`. |
| **UI-05** | **PASS** | `deepsea_ml_inferences_total{outcome="not_applicable"}` added to `metrics.ts` & `runtimeMetrics.ts`; `OBSERVABILITY_VERIFICATION_REPORT.md` & `REALTIME_NOTIFICATION_VERIFICATION.md` updated. |
| **UI-06** | **PASS** | `AnomalyDetector.tsx` displays amber `MODEL_NOT_APPLICABLE` state + model ID/version/domain (`MODEL_UI_TRANSPARENCY_REPORT.md`); `OneClassSVM` review preserved for T08. |
| **UI-07** | **PASS** | `HARDWARE_COMMUNICATION_ARCHITECTURE.md` documents Protocol v2 HTTP, REST, SSE, future MQTT over TLS, and underwater acoustic/tethered constraints without physical execution. |
| **UI-08** | **PASS** | Frontend `tsc`/`lint`/`36/36` tests/`next build` (`96` routes), `18/18` responsive checks (`360`–`1920`, `0` overflow), `3` screenshots captured, `axe-core` `17/17` (`0` violations), and PG16 Jest `32/32` suites (`240/240` tests) passed. |
