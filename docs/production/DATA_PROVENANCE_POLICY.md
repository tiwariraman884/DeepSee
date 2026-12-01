# DeepSea Guardian — Data Provenance & Scientific Credibility Policy

**Date:** 2026-11-28  
**Purpose:** Prevent synthetic, demo, historical, or model-derived records from being misrepresented as live physical ocean measurements.

---

## 1. Source Isolation Rules
1. **Strict Origin Tagging:** Every telemetry row, alert, inspection, and report MUST carry an explicit `source_origin` (`source` in current SQLite schema). Unlabelled rows default to `unknown` and are excluded from physical-grade claims.
2. **Historical vs. Live Separation:** Historical dataset imports MUST set `observed_at` to the historical measurement time and `replayed_at` to the replay time. Historical observations MUST NOT trigger live emergency response alerts unless explicitly running in a labelled `replay_simulation` mode.
3. **Test & Demo Isolation:** `hardware_test` (`X-Device-Mode: test`) and `demo` (`simulated`) data MUST be visually badged in UI views and excluded from production scientific aggregations.
4. **No Synthetic Gap-Filling:** Missing observed channels (e.g., temperature-only sensor) MUST remain `NULL` and MUST NOT be imputed with climatology averages or defaults before ML anomaly scoring.

---

## 2. Model Output Provenance
- Anomaly verdicts (`IsolationForest`) and species classifications (`PyTorch`) are **model-derived indicators**, not ground-truth laboratory measurements.
- Pollution spread forecasts (`ml/forecast_spread.py`) use Ridge polynomial regression over synthetic/historical severity trends and MUST disclose their model identifier and assumptions.

---

## 3. Candidate Scientific Dataset Categories (For Future Investigation)
> [!NOTE]
> The categories below are **candidates for future Stage I/II evaluation**. Their API availability, rate limits, and licensing terms have **not yet been verified** for production redistribution.

1. **Coastal & Buoy Water-Quality Time Series:** National buoy networks (e.g. NOAA NDBC / IOOS / USGS coastal stations) for temperature, salinity, dissolved oxygen, pH, and turbidity.
2. **Satellite Ocean Color & Surface Observations:** Chlorophyll-a, turbidity, and sea-surface temperature grids (e.g. Copernicus Marine Service / NASA OceanColor) for spatial context.
3. **Marine Biodiversity & Occurrence Records:** Curated taxonomic occurrence datasets (e.g. OBIS / GBIF marine subsets) for validating species distribution context.
4. **Incident & Spill Historical Benchmarks:** Publicly documented marine pollution/spill case studies for retrospective anomaly threshold evaluation.
