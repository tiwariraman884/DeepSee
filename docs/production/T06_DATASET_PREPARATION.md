# DeepSea Guardian — T06 Evaluation Dataset Preparation

Generated reproducibly by [evaluate_t05_ml_and_prepare_t06.py](file:///c:/Users/Lenovo/Desktop/DeepSea/scripts/evaluate_t05_ml_and_prepare_t06.py) -> [t06_manifest.json](file:///c:/Users/Lenovo/Desktop/DeepSea/data/scientific/t06_datasets/t06_manifest.json).

- **Split Strategy:** Station-level + chronological time-block separation (zero random row-level leakage).
- **Missing-Data & QC Policy:** Only simultaneous 5-feature QAQC-approved (`F_*` in `{0,1,4,5}`) NOAA NERRS rows included; zero imputation.
- **Label Provenance:** Observed splits are **unlabelled** (`unlabelled_observed`); synthetic benchmark is explicitly separated and labelled `SYNTHETIC`. No T06 retraining or hyperparameter tuning was performed in T05.

| Split / Benchmark | File | Rows | Stations | Date Window |
|---|---|---|---|---|
| **Train Candidates** | `data/scientific/t06_datasets/t06_train_candidates.csv` | `3,835` | `apaebwq`, `pdbbywq` | `2025-10-01` .. `2025-10-20` |
| **Validation Candidates** | `data/scientific/t06_datasets/t06_val_candidates.csv` | `2,400` | `apaebwq`, `pdbbywq` (`21..25`), `elksmwq` (`01..15`) | `2025-10-01` .. `2025-10-25` |
| **Test Candidates (Held-Out)** | `data/scientific/t06_datasets/t06_test_candidates.csv` | `1,248` | `apaebwq`, `pdbbywq` (`26..30`), `elksmwq` (`16..30`) | `2025-10-16` .. `2025-10-30` |
| **Coastal Synthetic Benchmark** | `data/scientific/t06_datasets/t06_synthetic_benchmark.csv` | `800` (`600` baseline + `200` injected) | `apaebwq`, `elksmwq`, `pdbbywq` | `seed=42` (`SYNTHETIC`) |
