# DeepSea Guardian — Data Quality & ML Compatibility Policy (S03-07)

Implemented in ***REMOVED***backend/src/lib/dataQuality/validator.ts***REMOVED***:

1. **Canonical Units (***REMOVED***SI_MARINE***REMOVED***):**
   - ***REMOVED***temperature***REMOVED***: ***REMOVED***°C***REMOVED*** (converts ***REMOVED***K -> °C***REMOVED***, ***REMOVED***°F -> °C***REMOVED***)
   - ***REMOVED***oxygen***REMOVED***: ***REMOVED***mg/L***REMOVED*** (converts ***REMOVED***µmol/kg -> mg/L***REMOVED*** via seawater density ***REMOVED***1.025 kg/L***REMOVED*** and ***REMOVED***31.9988 g/mol***REMOVED***, and ***REMOVED***µmol/L -> mg/L***REMOVED***)
   - ***REMOVED***depthM***REMOVED***: ***REMOVED***m***REMOVED*** (converts ***REMOVED***dbar -> m***REMOVED*** via ***REMOVED***0.99***REMOVED***)
   - ***REMOVED***ph***REMOVED***: ***REMOVED***0-14***REMOVED***, ***REMOVED***salinity***REMOVED***: ***REMOVED***0-45 PSU***REMOVED***, ***REMOVED***turbidity***REMOVED***: ***REMOVED***NTU***REMOVED***
2. **Coordinate & Timestamp Validation:** ***REMOVED***lat***REMOVED*** in ***REMOVED***[-90, 90]***REMOVED***, ***REMOVED***lng***REMOVED*** in ***REMOVED***[-180, 180]***REMOVED***, ***REMOVED***depthM***REMOVED*** in ***REMOVED***[0, 11000]***REMOVED***, valid ISO-8601 ***REMOVED***observedAt***REMOVED***.
3. **Provider Quality Flags:** Argo QC flags ***REMOVED***1, 2, 5, 8***REMOVED*** accepted; ***REMOVED***3, 4, 9***REMOVED*** nulled out without fabrication.
4. **No Feature Fabrication:** Existing ***REMOVED***IsolationForest***REMOVED*** requires ***REMOVED***["temperature", "ph", "salinity", "oxygen", "turbidity"]***REMOVED***. Missing channels remain ***REMOVED***NULL***REMOVED***, ***REMOVED***ml_ready = FALSE***REMOVED***, ***REMOVED***missing_features***REMOVED*** populated, and ML anomaly inference is skipped.
5. **Scientific Honesty:** Schema compatibility (***REMOVED***mlReady=true***REMOVED***) indicates vector completeness only, not scientific model validation (deferred to S06).
