# DeepSea Guardian — Species Confidence & Uncertainty Report (`FPC-029`)

Evaluated separately for `ml/species_classifier.pt` (MobileNetV3-Small primary) and `ml/species_classifier.pkl` (Random Forest fallback) in [t06_verify_and_analyze.py](file:///c:/Users/Lenovo/Desktop/DeepSea/scripts/t06_verify_and_analyze.py) and integrated into [classify_species_server.py](file:///c:/Users/Lenovo/Desktop/DeepSea/ml/classify_species_server.py).

## 1. Observed Uncertainty Distributions
| Model | Dataset | Max Softmax `[min .. med .. max]` | Normalized Entropy `[min .. med .. max]` | Top-2 Margin `[min .. med .. max]` | Latency `p50` |
|---|---|---|---|---|---|
| **MobileNetV3-Small** | `33` local samples *(not held-out)* | `0.2101 .. 0.8518 .. 1.0000` | `0.0000 .. 0.1932 .. 0.7369` | `0.0057 .. 0.7427 .. 1.0000` | `25.69 ms` |
| **MobileNetV3-Small** | `6` synthetic OOD/degraded cases | `0.1823 .. 0.2824 .. 0.3464` | `0.7578 .. 0.7842 .. 0.9115` | `0.0520 .. 0.1019 .. 0.2361` | — |
| **Random Forest Fallback** | `33` local samples *(not held-out)* | `0.0889 .. 0.1777 .. 0.4790` | `0.6073 .. 0.8836 .. 0.9427` | — | `45.14 ms` |
| **Random Forest Fallback** | `6` synthetic OOD/degraded cases | `0.0911 .. 0.3797 .. 0.7400` (`solid_black`) | `0.3110 .. 0.7081 .. 0.9584` | — | — |

## 2. Implemented Uncertainty States (`classify_species_server.py`)
- **`INVALID_INPUT`**: Malformed base64 or unreadable image (`status: "error"`).
- **`UNSUPPORTED_INPUT`**: Image dimensions `< 16x16` or pixel standard deviation `< 2.0` (e.g., `solid_black`, `solid_blue`), preventing false high-confidence predictions like RF's `0.74` on `solid_black`.
- **`UNCERTAIN`**: `maxProb < 0.50`, `normEntropy >= 0.60`, or `top2Margin < 0.15` (`uncertain: true`).
- **`IDENTIFIED`**: Meets all primary confidence, entropy, margin, and visual-variance thresholds.

## 3. Remaining Limitation (`FPC-029`)
While conservative abstention and uncertainty states are now implemented and verified, independent held-out real-world OOD marine/non-marine evaluation datasets are not yet present in the repository; `FPC-029` remains **`OPEN` (`SCIENTIFIC_EVIDENCE_DEPENDENT`)** for full external OOD validation.
