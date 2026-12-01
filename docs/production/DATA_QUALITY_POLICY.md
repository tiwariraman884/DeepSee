# DeepSea Guardian — Data Quality & ML Compatibility Policy (S03-07)

Implemented in `backend/src/lib/dataQuality/validator.ts`:

1. **Canonical Units (`SI_MARINE`):**
   - `temperature`: `°C` (converts `K -> °C`, `°F -> °C`)
   - `oxygen`: `mg/L` (converts `µmol/kg -> mg/L` via seawater density `1.025 kg/L` and `31.9988 g/mol`, and `µmol/L -> mg/L`)
   - `depthM`: `m` (converts `dbar -> m` via `0.99`)
   - `ph`: `0-14`, `salinity`: `0-45 PSU`, `turbidity`: `NTU`
2. **Coordinate & Timestamp Validation:** `lat` in `[-90, 90]`, `lng` in `[-180, 180]`, `depthM` in `[0, 11000]`, valid ISO-8601 `observedAt`.
3. **Provider Quality Flags:** Argo QC flags `1, 2, 5, 8` accepted; `3, 4, 9` nulled out without fabrication.
4. **No Feature Fabrication:** Existing `IsolationForest` requires `["temperature", "ph", "salinity", "oxygen", "turbidity"]`. Missing channels remain `NULL`, `ml_ready = FALSE`, `missing_features` populated, and ML anomaly inference is skipped.
5. **Scientific Honesty:** Schema compatibility (`mlReady=true`) indicates vector completeness only, not scientific model validation (deferred to S06).
