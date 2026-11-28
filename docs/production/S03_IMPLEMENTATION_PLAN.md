# DeepSea Guardian — S03 Scientific Data Engineering & Simulation Plan

**Date:** 2026-11-29  
**Branch:** ***REMOVED***fix/critical-stabilization***REMOVED***  
**Status:** Executed & Verified against PostgreSQL 16  

## Fixed S03 Acceptance Criteria
| ID | Criterion | Implementation |
|---|---|---|
| **S03-01** | Unified data source and provenance contract implemented | ***REMOVED***backend/src/db/migrations/002_s03_provenance.sql***REMOVED***, ***REMOVED***backend/src/lib/provenance.ts***REMOVED*** |
| **S03-02** | Data adapters and source isolation implemented | ***REMOVED***backend/src/lib/dataAdapters/types.ts***REMOVED***, ***REMOVED***registry.ts***REMOVED***, ***REMOVED***argoAdapter.ts***REMOVED*** |
| **S03-03** | At least one suitable documented scientific dataset successfully imported | Argo GDAC (IFREMER ERDDAP ***REMOVED***ArgoFloats***REMOVED***) via ***REMOVED***scripts/import-scientific-dataset.js***REMOVED*** & ***REMOVED***importer.ts***REMOVED*** |
| **S03-04** | Configurable signed virtual-device simulator operational | ***REMOVED***ml/simulate_live_data.py***REMOVED*** (Protocol v2, 10 & 100 device profiles) |
| **S03-05** | Deterministic environmental simulation scenarios operational | ***REMOVED***backend/src/lib/simulation/scenarioEngine.ts***REMOVED*** (8 seeded scenarios) |
| **S03-06** | Historical replay engine operational | ***REMOVED***backend/src/lib/simulation/replayEngine.ts***REMOVED*** ***REMOVED*** ***REMOVED***/api/datasets/replay/****REMOVED*** |
| **S03-07** | Data quality, unit normalization, and missing-feature handling verified | ***REMOVED***backend/src/lib/dataQuality/validator.ts***REMOVED*** |
| **S03-08** | PostgreSQL integration, frontend compatibility, and regression tests pass | ***REMOVED***s03DataPlatform.test.ts***REMOVED*** ***REMOVED*** full PG Jest suite ***REMOVED*** frontend build |
