# DeepSea Guardian — Species Confidence & Uncertainty Report (***REMOVED***FPC-029***REMOVED***)

Evaluated separately for ***REMOVED***ml/species_classifier.pt***REMOVED*** (MobileNetV3-Small primary) and ***REMOVED***ml/species_classifier.pkl***REMOVED*** (Random Forest fallback) in [t06_verify_and_analyze.py](file:///c:/Users/Lenovo/Desktop/DeepSea/scripts/t06_verify_and_analyze.py) and integrated into [classify_species_server.py](file:///c:/Users/Lenovo/Desktop/DeepSea/ml/classify_species_server.py).

## 1. Observed Uncertainty Distributions
| Model | Dataset | Max Softmax ***REMOVED***[min .. med .. max]***REMOVED*** | Normalized Entropy ***REMOVED***[min .. med .. max]***REMOVED*** | Top-2 Margin ***REMOVED***[min .. med .. max]***REMOVED*** | Latency ***REMOVED***p50***REMOVED*** |
|---|---|---|---|---|---|
| **MobileNetV3-Small** | ***REMOVED***33***REMOVED*** local samples *(not held-out)* | ***REMOVED***0.2101 .. 0.8518 .. 1.0000***REMOVED*** | ***REMOVED***0.0000 .. 0.1932 .. 0.7369***REMOVED*** | ***REMOVED***0.0057 .. 0.7427 .. 1.0000***REMOVED*** | ***REMOVED***25.69 ms***REMOVED*** |
| **MobileNetV3-Small** | ***REMOVED***6***REMOVED*** synthetic OOD/degraded cases | ***REMOVED***0.1823 .. 0.2824 .. 0.3464***REMOVED*** | ***REMOVED***0.7578 .. 0.7842 .. 0.9115***REMOVED*** | ***REMOVED***0.0520 .. 0.1019 .. 0.2361***REMOVED*** | — |
| **Random Forest Fallback** | ***REMOVED***33***REMOVED*** local samples *(not held-out)* | ***REMOVED***0.0889 .. 0.1777 .. 0.4790***REMOVED*** | ***REMOVED***0.6073 .. 0.8836 .. 0.9427***REMOVED*** | — | ***REMOVED***45.14 ms***REMOVED*** |
| **Random Forest Fallback** | ***REMOVED***6***REMOVED*** synthetic OOD/degraded cases | ***REMOVED***0.0911 .. 0.3797 .. 0.7400***REMOVED*** (***REMOVED***solid_black***REMOVED***) | ***REMOVED***0.3110 .. 0.7081 .. 0.9584***REMOVED*** | — | — |

## 2. Implemented Uncertainty States (***REMOVED***classify_species_server.py***REMOVED***)
- *****REMOVED***INVALID_INPUT***REMOVED*****: Malformed base64 or unreadable image (***REMOVED***status: "error"***REMOVED***).
- *****REMOVED***UNSUPPORTED_INPUT***REMOVED*****: Image dimensions ***REMOVED***< 16x16***REMOVED*** or pixel standard deviation ***REMOVED***< 2.0***REMOVED*** (e.g., ***REMOVED***solid_black***REMOVED***, ***REMOVED***solid_blue***REMOVED***), preventing false high-confidence predictions like RF's ***REMOVED***0.74***REMOVED*** on ***REMOVED***solid_black***REMOVED***.
- *****REMOVED***UNCERTAIN***REMOVED*****: ***REMOVED***maxProb < 0.50***REMOVED***, ***REMOVED***normEntropy >= 0.60***REMOVED***, or ***REMOVED***top2Margin < 0.15***REMOVED*** (***REMOVED***uncertain: true***REMOVED***).
- *****REMOVED***IDENTIFIED***REMOVED*****: Meets all primary confidence, entropy, margin, and visual-variance thresholds.

## 3. Remaining Limitation (***REMOVED***FPC-029***REMOVED***)
While conservative abstention and uncertainty states are now implemented and verified, independent held-out real-world OOD marine/non-marine evaluation datasets are not yet present in the repository; ***REMOVED***FPC-029***REMOVED*** remains *****REMOVED***OPEN***REMOVED*** (***REMOVED***SCIENTIFIC_EVIDENCE_DEPENDENT***REMOVED***)** for full external OOD validation.
