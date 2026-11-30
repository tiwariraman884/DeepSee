# DeepSea Guardian — Independent Species & OOD Evaluation Report (***REMOVED***FPC-029***REMOVED***)

**Phase:** RFPC-C — Independent Scientific ML Validation  
**Date:** ***REMOVED***2026-11-30***REMOVED***  
**Status:** *****REMOVED***FPC-029***REMOVED*** REMAINS ***REMOVED***OPEN***REMOVED*** (***REMOVED***SCIENTIFIC_EVIDENCE_DEPENDENT***REMOVED***)**

## 1. Independent Dataset Acquisition (***REMOVED***iNaturalist***REMOVED*** Research Grade, CC0 / CC-BY)

- **Source:** ***REMOVED***https://api.inaturalist.org/v1/observations?quality_grade=research&photo_license=cc0,cc-by***REMOVED*** (exact SHA-256 hashes, licenses, attributions, and dimensions recorded in ***REMOVED***scratch/rfpc_c/species_eval_manifest.json***REMOVED***; raw images not redistributed in Git).
- **Leakage Limitation:** Original Kaggle ***REMOVED***vencerlanz09/sea-animals-image-dataste***REMOVED*** training image hashes are not stored in the repository, so zero training overlap cannot be mathematically guaranteed (iNaturalist CC0/CC-BY research-grade photos are sourced independently).
- **Acquired Sample Counts (***REMOVED***74***REMOVED*** real images ***REMOVED*** ***REMOVED***4***REMOVED*** degraded synthetic checks):**
  - **Set A (Known-Class):** ***REMOVED***26***REMOVED*** images across ***REMOVED***6***REMOVED*** supported classes (***REMOVED***known_class_coverage = 6/23***REMOVED***, bounded by iNaturalist API rate limits / taxon photo license filter).
  - **Set B (Unsupported Marine Species):** ***REMOVED***24***REMOVED*** images (***REMOVED***Manatee***REMOVED***, ***REMOVED***Giant_Kelp***REMOVED***, ***REMOVED***Sea_Lion***REMOVED***, ***REMOVED***Cuttlefish***REMOVED***, ***REMOVED***Walrus***REMOVED***).
  - **Set C (Non-Marine Objects/Taxa):** ***REMOVED***24***REMOVED*** images (***REMOVED***Domestic_Dog***REMOVED***, ***REMOVED***House_Sparrow***REMOVED***, ***REMOVED***Monarch_Butterfly***REMOVED***, ***REMOVED***White_Oak***REMOVED***).
  - **Set D (Invalid / Degraded Synthetic):** ***REMOVED***4***REMOVED*** cases (***REMOVED***solid_black***REMOVED***, ***REMOVED***solid_blue***REMOVED***, ***REMOVED***tiny_8x8***REMOVED***, ***REMOVED***corrupt_bytes***REMOVED***).

## 2. Classifier & Uncertainty Evaluation Results

| Model | Known Top-1 (All ***REMOVED***26***REMOVED***) | Known Coverage (***REMOVED***IDENTIFIED***REMOVED***) | Known Accepted Acc (***REMOVED***12***REMOVED***) | Known Rejection Rate | Real OOD False Acceptance (***REMOVED***48***REMOVED***) | Real OOD Abstention (***REMOVED***48***REMOVED***) | Latency ***REMOVED***p50***REMOVED*** |
|---|---|---|---|---|---|---|---|
| **MobileNetV3-Small (***REMOVED***torch***REMOVED***)** | ***REMOVED***0.2308***REMOVED*** (***REMOVED***6/26***REMOVED***) | ***REMOVED***0.4615***REMOVED*** (***REMOVED***12/26***REMOVED***) | ***REMOVED***0.4167***REMOVED*** (***REMOVED***5/12***REMOVED***) | ***REMOVED***0.5385***REMOVED*** (***REMOVED***14/26***REMOVED***) | *****REMOVED***0.6250***REMOVED***** (***REMOVED***30/48***REMOVED***) | ***REMOVED***0.3750***REMOVED*** (***REMOVED***18/48***REMOVED***) | ***REMOVED***20.87 ms***REMOVED*** |
| **Random Forest Fallback (***REMOVED***pkl***REMOVED***)** | ***REMOVED***0.1923***REMOVED*** (***REMOVED***5/26***REMOVED***) | — | — | — | ***REMOVED***1/48***REMOVED*** (***REMOVED***>= 0.50***REMOVED*** conf) | — | ***REMOVED***96.86 ms***REMOVED*** |

- **Degraded Synthetic Checks (MobileNetV3-Small):** ***REMOVED***solid_black***REMOVED*** → ***REMOVED***UNSUPPORTED_INPUT***REMOVED***, ***REMOVED***solid_blue***REMOVED*** → ***REMOVED***UNCERTAIN***REMOVED***, ***REMOVED***tiny_8x8***REMOVED*** → ***REMOVED***UNSUPPORTED_INPUT***REMOVED***, ***REMOVED***corrupt_bytes***REMOVED*** → ***REMOVED***INVALID_INPUT***REMOVED***.

## 3. Scientific Findings & Closure Determination

1. **Synthetic vs Real OOD Gap:** While ***REMOVED***UNSUPPORTED_INPUT***REMOVED*** reliably rejects solid-color/tiny/corrupt inputs, ***REMOVED***62.50%***REMOVED*** (***REMOVED***30/48***REMOVED***) of real-world unsupported marine and non-marine photographs still passed softmax/entropy/margin thresholds as ***REMOVED***IDENTIFIED***REMOVED***.
2. **Known-Class Generalization:** Independent iNaturalist accuracy (***REMOVED***23.08%***REMOVED*** overall, ***REMOVED***41.67%***REMOVED*** accepted) is far below clinical/ecological deployment reliability, and ***REMOVED***17/23***REMOVED*** classes remain unmeasured here due to bounded acquisition.
3. **Decision:** Thresholds were **not** tuned against this evaluation set. *****REMOVED***FPC-029***REMOVED*** remains ***REMOVED***OPEN***REMOVED*** (***REMOVED***SCIENTIFIC_EVIDENCE_DEPENDENT***REMOVED***)**; UI/reports must continue treating species classification as uncalibrated AI-assisted screening only.
