# DeepSea Guardian — Independent Species & OOD Evaluation Report (`FPC-029`)

**Phase:** RFPC-C — Independent Scientific ML Validation  
**Date:** `2026-11-30`  
**Status:** **`FPC-029` REMAINS `OPEN` (`SCIENTIFIC_EVIDENCE_DEPENDENT`)**

## 1. Independent Dataset Acquisition (`iNaturalist` Research Grade, CC0 / CC-BY)

- **Source:** `https://api.inaturalist.org/v1/observations?quality_grade=research&photo_license=cc0,cc-by` (exact SHA-256 hashes, licenses, attributions, and dimensions recorded in `scratch/rfpc_c/species_eval_manifest.json`; raw images not redistributed in Git).
- **Leakage Limitation:** Original Kaggle `vencerlanz09/sea-animals-image-dataste` training image hashes are not stored in the repository, so zero training overlap cannot be mathematically guaranteed (iNaturalist CC0/CC-BY research-grade photos are sourced independently).
- **Acquired Sample Counts (`74` real images + `4` degraded synthetic checks):**
  - **Set A (Known-Class):** `26` images across `6` supported classes (`known_class_coverage = 6/23`, bounded by iNaturalist API rate limits / taxon photo license filter).
  - **Set B (Unsupported Marine Species):** `24` images (`Manatee`, `Giant_Kelp`, `Sea_Lion`, `Cuttlefish`, `Walrus`).
  - **Set C (Non-Marine Objects/Taxa):** `24` images (`Domestic_Dog`, `House_Sparrow`, `Monarch_Butterfly`, `White_Oak`).
  - **Set D (Invalid / Degraded Synthetic):** `4` cases (`solid_black`, `solid_blue`, `tiny_8x8`, `corrupt_bytes`).

## 2. Classifier & Uncertainty Evaluation Results

| Model | Known Top-1 (All `26`) | Known Coverage (`IDENTIFIED`) | Known Accepted Acc (`12`) | Known Rejection Rate | Real OOD False Acceptance (`48`) | Real OOD Abstention (`48`) | Latency `p50` |
|---|---|---|---|---|---|---|---|
| **MobileNetV3-Small (`torch`)** | `0.2308` (`6/26`) | `0.4615` (`12/26`) | `0.4167` (`5/12`) | `0.5385` (`14/26`) | **`0.6250`** (`30/48`) | `0.3750` (`18/48`) | `20.87 ms` |
| **Random Forest Fallback (`pkl`)** | `0.1923` (`5/26`) | — | — | — | `1/48` (`>= 0.50` conf) | — | `96.86 ms` |

- **Degraded Synthetic Checks (MobileNetV3-Small):** `solid_black` → `UNSUPPORTED_INPUT`, `solid_blue` → `UNCERTAIN`, `tiny_8x8` → `UNSUPPORTED_INPUT`, `corrupt_bytes` → `INVALID_INPUT`.

## 3. Scientific Findings & Closure Determination

1. **Synthetic vs Real OOD Gap:** While `UNSUPPORTED_INPUT` reliably rejects solid-color/tiny/corrupt inputs, `62.50%` (`30/48`) of real-world unsupported marine and non-marine photographs still passed softmax/entropy/margin thresholds as `IDENTIFIED`.
2. **Known-Class Generalization:** Independent iNaturalist accuracy (`23.08%` overall, `41.67%` accepted) is far below clinical/ecological deployment reliability, and `17/23` classes remain unmeasured here due to bounded acquisition.
3. **Decision:** Thresholds were **not** tuned against this evaluation set. **`FPC-029` remains `OPEN` (`SCIENTIFIC_EVIDENCE_DEPENDENT`)**; UI/reports must continue treating species classification as uncalibrated AI-assisted screening only.
