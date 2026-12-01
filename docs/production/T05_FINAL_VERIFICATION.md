# T05 Final Verification — Scientific Data Engineering & Simulation

- **Branch:** `fix/critical-stabilization`
- **T05 Status:** **`T05_COMPLETE`**
- **Public Deployment Status:** **`PUBLIC_DEPLOYMENT_BLOCKED`**

## Acceptance Matrix (`DATA-01` – `DATA-08`)
| Criterion | Status | Evidence |
|---|---|---|
| **DATA-01** | **PASS** | NOAA NERRS SWMP (`doi:10.25921/vw8a-8031`, CDMO DGES), Core/BGC-Argo (`erddap.ifremer.fr`), and INCOIS (`incois.gov.in`) verified (`SCIENTIFIC_DATA_SOURCE_REGISTRY.md`, `INCOIS_FEASIBILITY_REPORT.md`). |
| **DATA-02** | **PASS** | Acquired `8,640` NOAA NERRS rows (`apaebwq`, `elksmwq`, `pdbbywq`, 30 days) + `120` BGC-Argo rows; profiled in `dataset_profile_summary.json` (`7,483` 5-feature ML-eligible NOAA rows). |
| **DATA-03** | **PASS** | `NoaaNerrsAdapter` normalizes UTC timestamps (retaining `originalTimestamp`), enforces NERRS QAQC (`0,1,4,5` vs `-1..-5` -> `null`), preserves `FNU/NTU` & `PSU` notes, and marks incomplete rows `mlReady=false`. |
| **DATA-04** | **PASS** | Isolated PostgreSQL 16 import of all 3 NOAA CSVs (`8,637` imported, `3` all-null rejected, `7,483` ML-ready) + re-import (`0` duplicates). |
| **DATA-05** | **PASS** | `replayEngine.ts` station-filtered replay (`replay-1796034745308-374963`, `total=2879`) verified `start`/`step`/`pause`/`resume`/`stop` with `observed_at` != `replayed_at`. |
| **DATA-06** | **PASS** | `scenarioEngine.ts` `generateDataInformedScenarioSteps` uses NOAA Q25–Q75 baselines across all 8 scenarios, labelled `sourceOrigin: "SYNTHETIC"`. |
| **DATA-07** | **PASS** | Unchanged `IsolationForest` evaluated on `7,483` ML-eligible NOAA rows (`100%` flagged due to deep-ocean training domain shift; no fabricated labels); T06 station+time-block splits prepared (`t06_manifest.json`). |
| **DATA-08** | **PASS** | Backend PG16 Jest `30/30` suites (`234/234` tests); `ml/evaluate_anomaly.py` (`F1=0.752`); frontend `tsc`/`lint`/`36/36` tests/`next build` (`96` routes); Playwright `/scientific-data` check (`UI_CHECK_EXIT=0`); `axe-core` `17/17` (`0` violations). |
