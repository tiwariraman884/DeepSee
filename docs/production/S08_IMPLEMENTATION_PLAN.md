# DeepSea Guardian — S08 Implementation Plan (Frontend Production Engineering)

**Phase:** S08  
**Branch:** `fix/critical-stabilization`  
**S07 Baseline Commit:** `be0e949`

## Scope (`S08-01`–`S08-08`)
1. **Design System & Navigation (`S08-01`):** Remove external Google Fonts dependency (`FPC-021`) in `layout.tsx`/`globals.css`; organize `Sidebar.tsx` into `Operations`, `Data & Intelligence`, and `System` groups; remove hardcoded fleet count footer.
2. **Command Center & GIS (`S08-02`):** Preserve Leaflet GIS + SSE dashboard (`/dashboard`, `/map`, `/sensors`) with zero horizontal overflow (`360px`–`1920px`).
3. **Scientific Data, Simulation & Replay (`S08-03`):** Add `/scientific-data` wired to `/api/datasets/{adapters,imports,import/argo,scenarios,replay}` with explicit Argo missing-feature/ML-ineligibility disclosure.
4. **ML Intelligence (`S08-04`):** Wire `/api/system/ml-registry` and `performance.mlMonitoring` into `/system-intelligence` with honest synthetic/fallback/illustrative labels.
5. **Mission Controls & Reports (`S08-05`):** Wire `POST /api/missions/:id/{cancel,retry}` + inspection history table into `/drones` and verify browser PDF download.
6. **System Ops & Admin (`S08-06`):** Add `/admin` wired to `/api/system/{outbox,outbox/:id/redrive,audit-logs,devices,devices/:id/{revoke,rotate},ml-registry}`.
7. **Responsive, A11y & Dep Security (`S08-07`):** Verify 6 viewport widths, run authenticated `axe-core` across 17 routes (`FPC-005`), audit `npm audit` (`FPC-023`).
8. **Browser E2E & SSE Verification (`S08-08`):** Execute headless Chromium Playwright E2E against Docker `deepsea-s08` (`FPC-004`, `FPC-010`, `FPC-022`, `FPC-032`).
