# DeepSea Guardian — RFPC-C Final Verification Report

**Phase:** RFPC-C — Independent Scientific ML Validation (`FPC-016`, `FPC-029`)  
**Branch:** `fix/critical-stabilization` (base `e319d7d` + RFPC-C local commit)  
**Outcome:** **`RFPC_C_LOCAL_COMPLETE_SCIENTIFIC_EVIDENCE_REQUIRED`** | **`PUBLIC_DEPLOYMENT_BLOCKED`**

## 1. Acceptance Criteria (`SCI-R01` – `SCI-R07`)

| Criterion | Status | Evidence |
|---|---|---|
| **SCI-R01** | **PASS** | `ml/verify_artifacts.py` (`VERIFY_EXIT=0`, `anomaly_model.pkl` sha256 `3e92f06b...`), `ml/test_http.py` (`ML_HTTP_EXIT=0`, `6/6`), and prior T05/T06 reports verified intact |
| **SCI-R02** | **PASS** | Investigated USGS NWIS (`43` active estuarine candidates, `1` complete 5-feature station `381142122015801`) and WQP (`HTTP 406`); recorded licensing, QC, and label limitations (`INDEPENDENT_ENVIRONMENTAL_VALIDATION_REPORT.md`) |
| **SCI-R03** | **PASS (Blocker Documented)** | Evaluated `100` QC-filtered USGS observations (`381142122015801`): `100/100` `APPLICABLE`, `100/100` predicted anomaly (`TP=10, FP=90, FN=0, TN=0` vs threshold events); cross-station covariate shift & absence of general pollution labels documented |
| **SCI-R04** | **PASS (Bounded Coverage)** | Acquired `74` CC0/CC-BY iNaturalist Research Grade images (`26` known across `6/23` classes, `24` unsupported marine, `24` non-marine) + `4` degraded synthetic cases; leakage caveat documented (`INDEPENDENT_SPECIES_OOD_EVALUATION_REPORT.md`) |
| **SCI-R05** | **PASS** | Evaluated MobileNetV3-Small (`23.08%` known top-1, `41.67%` accepted acc, `62.50%` OOD false acceptance, `20.87 ms`) & RF fallback (`19.23%` known top-1, `96.86 ms`) without tuning thresholds on final eval data |
| **SCI-R06** | **PASS** | Reviewed T06 `OneClassSVM` (`0.8791`) vs `IsolationForest` (`0.7467`); retained `IsolationForest` without retraining or leakage |
| **SCI-R07** | **PASS** | Both `FPC-016` and `FPC-029` accurately retained as `OPEN` (`SCIENTIFIC_EVIDENCE_DEPENDENT`); `32` resolved / `13` open |
