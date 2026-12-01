# DeepSea Guardian — Dataset Quality & Profiling Report

Generated reproducibly by [profile_scientific_datasets.py](file:///c:/Users/Lenovo/Desktop/DeepSea/scripts/profile_scientific_datasets.py) -> [dataset_profile_summary.json](file:///c:/Users/Lenovo/Desktop/DeepSea/data/scientific/dataset_profile_summary.json).

## 1. NOAA NERRS SWMP (`2025-10-01 00:00` .. `2025-10-30 23:45`, 15-min interval, `0` duplicates, `0` gaps > 15 min)
| Station | Total Rows | 5-Feat ML-Eligible | Incomplete Retained | Temp (`°C`) `[min..med..max]` | Sal (`PSU`) `[min..med..max]` | DO (`mg/L`) `[min..med..max]` | pH `[min..med..max]` | Turb (`FNU/NTU`) `[min..med..max]` |
|---|---|---|---|---|---|---|---|---|
| `apaebwq` | `2,880` | **`2,878`** | `2` (`1` miss, `1` QC-rej sal) | `18.4 .. 25.2 .. 29.3` | `16.6 .. 25.35 .. 32.3` | `0.6 .. 6.6 .. 10.1` | `7.3 .. 8.0 .. 8.2` | `3.0 .. 6.0 .. 60.0` |
| `elksmwq` | `2,880` | **`1,728`** | `1,152` (`1,152` miss sal, `702` QC-rej DO/pH, `702` miss turb) | `15.0 .. 17.6 .. 20.6` | `32.7 .. 34.6 .. 36.2` | `1.5 .. 7.0 .. 11.4` | `7.6 .. 8.1 .. 8.4` | `2.0 .. 6.0 .. 319.0` |
| `pdbbywq` | `2,880` | **`2,877`** | `3` (`2-3` miss) | `8.4 .. 11.3 .. 14.5` | `29.1 .. 30.4 .. 30.9` | `4.9 .. 7.6 .. 9.9` | `7.5 .. 7.7 .. 7.9` | `1.0 .. 2.0 .. 62.0` |

- **Natural Extremes Preserved:** `elksmwq` turbidity up to `319.0` FNU/NTU and `apaebwq` DO down to `0.6` mg/L passed QAQC (`0`) and plausibility bounds and are preserved rather than clipped.

## 2. Core Argo vs. BGC-Argo Assessment
- **Core Argo (`data/scientific/argo_sample_2025_01_01.csv`, `40` rows):** `40/40` `pres` and `temp`, `0/40` `psal` and `doxy`, `pH` & `turbidity` absent (`0/40` ML-eligible).
- **BGC-Argo (`data/scientific/bgc_argo_sample_2025_01_01.csv`, `120` rows, SHA-256 `50df0134925552fcb823baf59d815ef2761c2dd37ce28abff54f8a6ab2b4cf89`):** `120/120` `temp`, `psal`, `doxy`, `ph_in_situ_total`, and `bbp700` (`m^-1`), yet **`0/120` 5-feature ML-eligible** because `bbp700` optical backscatter (`m^-1`) is not calibrated NTU turbidity and is never silently substituted.
