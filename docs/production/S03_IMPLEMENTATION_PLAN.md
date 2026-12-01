# DeepSea Guardian — S03 Scientific Data Engineering & Simulation Plan

**Date:** 2026-11-29  
**Branch:** `fix/critical-stabilization`  
**Status:** Executed & Verified against PostgreSQL 16  

## Fixed S03 Acceptance Criteria
| ID | Criterion | Implementation |
|---|---|---|
| **S03-01** | Unified data source and provenance contract implemented | `backend/src/db/migrations/002_s03_provenance.sql`, `backend/src/lib/provenance.ts` |
| **S03-02** | Data adapters and source isolation implemented | `backend/src/lib/dataAdapters/types.ts`, `registry.ts`, `argoAdapter.ts` |
| **S03-03** | At least one suitable documented scientific dataset successfully imported | Argo GDAC (IFREMER ERDDAP `ArgoFloats`) via `scripts/import-scientific-dataset.js` & `importer.ts` |
| **S03-04** | Configurable signed virtual-device simulator operational | `ml/simulate_live_data.py` (Protocol v2, 10 & 100 device profiles) |
| **S03-05** | Deterministic environmental simulation scenarios operational | `backend/src/lib/simulation/scenarioEngine.ts` (8 seeded scenarios) |
| **S03-06** | Historical replay engine operational | `backend/src/lib/simulation/replayEngine.ts` + `/api/datasets/replay/*` |
| **S03-07** | Data quality, unit normalization, and missing-feature handling verified | `backend/src/lib/dataQuality/validator.ts` |
| **S03-08** | PostgreSQL integration, frontend compatibility, and regression tests pass | `s03DataPlatform.test.ts` + full PG Jest suite + frontend build |
