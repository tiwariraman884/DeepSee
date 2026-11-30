# T07 Final Verification — Frontend, Marine GIS, Communication & Observability

- **Branch:** ***REMOVED***fix/critical-stabilization***REMOVED***
- **T07 Status:** *****REMOVED***T07_COMPLETE***REMOVED*****
- **Public Deployment Status:** *****REMOVED***PUBLIC_DEPLOYMENT_BLOCKED***REMOVED*****

## Acceptance Matrix (***REMOVED***UI-01***REMOVED*** – ***REMOVED***UI-08***REMOVED***)
| Criterion | Status | Evidence |
|---|---|---|
| **UI-01** | **PASS** | All routes inventoried in ***REMOVED***FRONTEND_FUNCTIONALITY_MATRIX.md***REMOVED***; confirmed ***REMOVED***AnomalyDetector***REMOVED*** ***REMOVED***MODEL_NOT_APPLICABLE***REMOVED*** tri-state defect fixed; mobile 360px/390px overflow fixed on ***REMOVED***/map***REMOVED*** and ***REMOVED***/scientific-data***REMOVED***. |
| **UI-02** | **PASS** | ***REMOVED***GET /api/datasets/stations/geo***REMOVED*** ***REMOVED*** ***REMOVED***map/page.tsx***REMOVED*** expose ***REMOVED***noaa***REMOVED*** and ***REMOVED***argo***REMOVED*** layers with station ID, provider, coordinates, ***REMOVED***HISTORICAL_OBSERVATION***REMOVED*** timestamp, units, and ML eligibility without spatial interpolation. |
| **UI-03** | **PASS** | ***REMOVED***map/page.tsx***REMOVED*** includes ***REMOVED***Environmental parameter***REMOVED*** selector and accessible station table alternative; ***REMOVED***t07-browser-verify.mjs***REMOVED*** verified ***REMOVED***mapOk=true***REMOVED***. |
| **UI-04** | **PASS** | ***REMOVED***QUEUE_RETENTION_AND_FRESHNESS_POLICY.md***REMOVED*** documents exact durations; ***REMOVED***pruneCompletedOutboxEvents***REMOVED*** ***REMOVED*** ***REMOVED***sseManager***REMOVED*** verified in ***REMOVED***t07QueueAndSse.test.ts***REMOVED***. |
| **UI-05** | **PASS** | ***REMOVED***deepsea_ml_inferences_total{outcome="not_applicable"}***REMOVED*** added to ***REMOVED***metrics.ts***REMOVED*** & ***REMOVED***runtimeMetrics.ts***REMOVED***; ***REMOVED***OBSERVABILITY_VERIFICATION_REPORT.md***REMOVED*** & ***REMOVED***REALTIME_NOTIFICATION_VERIFICATION.md***REMOVED*** updated. |
| **UI-06** | **PASS** | ***REMOVED***AnomalyDetector.tsx***REMOVED*** displays amber ***REMOVED***MODEL_NOT_APPLICABLE***REMOVED*** state ***REMOVED*** model ID/version/domain (***REMOVED***MODEL_UI_TRANSPARENCY_REPORT.md***REMOVED***); ***REMOVED***OneClassSVM***REMOVED*** review preserved for T08. |
| **UI-07** | **PASS** | ***REMOVED***HARDWARE_COMMUNICATION_ARCHITECTURE.md***REMOVED*** documents Protocol v2 HTTP, REST, SSE, future MQTT over TLS, and underwater acoustic/tethered constraints without physical execution. |
| **UI-08** | **PASS** | Frontend ***REMOVED***tsc***REMOVED***/***REMOVED***lint***REMOVED***/***REMOVED***36/36***REMOVED*** tests/***REMOVED***next build***REMOVED*** (***REMOVED***96***REMOVED*** routes), ***REMOVED***18/18***REMOVED*** responsive checks (***REMOVED***360***REMOVED***–***REMOVED***1920***REMOVED***, ***REMOVED***0***REMOVED*** overflow), ***REMOVED***3***REMOVED*** screenshots captured, ***REMOVED***axe-core***REMOVED*** ***REMOVED***17/17***REMOVED*** (***REMOVED***0***REMOVED*** violations), and PG16 Jest ***REMOVED***32/32***REMOVED*** suites (***REMOVED***240/240***REMOVED*** tests) passed. |
