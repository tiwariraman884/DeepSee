# DeepSea Guardian — T06 Evaluation Dataset Preparation

Generated reproducibly by [evaluate_t05_ml_and_prepare_t06.py](file:///c:/Users/Lenovo/Desktop/DeepSea/scripts/evaluate_t05_ml_and_prepare_t06.py) -> [t06_manifest.json](file:///c:/Users/Lenovo/Desktop/DeepSea/data/scientific/t06_datasets/t06_manifest.json).

- **Split Strategy:** Station-level ***REMOVED*** chronological time-block separation (zero random row-level leakage).
- **Missing-Data & QC Policy:** Only simultaneous 5-feature QAQC-approved (***REMOVED***F_****REMOVED*** in ***REMOVED***{0,1,4,5}***REMOVED***) NOAA NERRS rows included; zero imputation.
- **Label Provenance:** Observed splits are **unlabelled** (***REMOVED***unlabelled_observed***REMOVED***); synthetic benchmark is explicitly separated and labelled ***REMOVED***SYNTHETIC***REMOVED***. No T06 retraining or hyperparameter tuning was performed in T05.

| Split / Benchmark | File | Rows | Stations | Date Window |
|---|---|---|---|---|
| **Train Candidates** | ***REMOVED***data/scientific/t06_datasets/t06_train_candidates.csv***REMOVED*** | ***REMOVED***3,835***REMOVED*** | ***REMOVED***apaebwq***REMOVED***, ***REMOVED***pdbbywq***REMOVED*** | ***REMOVED***2025-10-01***REMOVED*** .. ***REMOVED***2025-10-20***REMOVED*** |
| **Validation Candidates** | ***REMOVED***data/scientific/t06_datasets/t06_val_candidates.csv***REMOVED*** | ***REMOVED***2,400***REMOVED*** | ***REMOVED***apaebwq***REMOVED***, ***REMOVED***pdbbywq***REMOVED*** (***REMOVED***21..25***REMOVED***), ***REMOVED***elksmwq***REMOVED*** (***REMOVED***01..15***REMOVED***) | ***REMOVED***2025-10-01***REMOVED*** .. ***REMOVED***2025-10-25***REMOVED*** |
| **Test Candidates (Held-Out)** | ***REMOVED***data/scientific/t06_datasets/t06_test_candidates.csv***REMOVED*** | ***REMOVED***1,248***REMOVED*** | ***REMOVED***apaebwq***REMOVED***, ***REMOVED***pdbbywq***REMOVED*** (***REMOVED***26..30***REMOVED***), ***REMOVED***elksmwq***REMOVED*** (***REMOVED***16..30***REMOVED***) | ***REMOVED***2025-10-16***REMOVED*** .. ***REMOVED***2025-10-30***REMOVED*** |
| **Coastal Synthetic Benchmark** | ***REMOVED***data/scientific/t06_datasets/t06_synthetic_benchmark.csv***REMOVED*** | ***REMOVED***800***REMOVED*** (***REMOVED***600***REMOVED*** baseline ***REMOVED*** ***REMOVED***200***REMOVED*** injected) | ***REMOVED***apaebwq***REMOVED***, ***REMOVED***elksmwq***REMOVED***, ***REMOVED***pdbbywq***REMOVED*** | ***REMOVED***seed=42***REMOVED*** (***REMOVED***SYNTHETIC***REMOVED***) |
