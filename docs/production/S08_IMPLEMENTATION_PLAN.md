# DeepSea Guardian — S08 Implementation Plan (Frontend Production Engineering)

**Phase:** S08  
**Branch:** ***REMOVED***fix/critical-stabilization***REMOVED***  
**S07 Baseline Commit:** ***REMOVED***be0e949***REMOVED***

## Scope (***REMOVED***S08-01***REMOVED***–***REMOVED***S08-08***REMOVED***)
1. **Design System & Navigation (***REMOVED***S08-01***REMOVED***):** Remove external Google Fonts dependency (***REMOVED***FPC-021***REMOVED***) in ***REMOVED***layout.tsx***REMOVED***/***REMOVED***globals.css***REMOVED***; organize ***REMOVED***Sidebar.tsx***REMOVED*** into ***REMOVED***Operations***REMOVED***, ***REMOVED***Data & Intelligence***REMOVED***, and ***REMOVED***System***REMOVED*** groups; remove hardcoded fleet count footer.
2. **Command Center & GIS (***REMOVED***S08-02***REMOVED***):** Preserve Leaflet GIS ***REMOVED*** SSE dashboard (***REMOVED***/dashboard***REMOVED***, ***REMOVED***/map***REMOVED***, ***REMOVED***/sensors***REMOVED***) with zero horizontal overflow (***REMOVED***360px***REMOVED***–***REMOVED***1920px***REMOVED***).
3. **Scientific Data, Simulation & Replay (***REMOVED***S08-03***REMOVED***):** Add ***REMOVED***/scientific-data***REMOVED*** wired to ***REMOVED***/api/datasets/{adapters,imports,import/argo,scenarios,replay}***REMOVED*** with explicit Argo missing-feature/ML-ineligibility disclosure.
4. **ML Intelligence (***REMOVED***S08-04***REMOVED***):** Wire ***REMOVED***/api/system/ml-registry***REMOVED*** and ***REMOVED***performance.mlMonitoring***REMOVED*** into ***REMOVED***/system-intelligence***REMOVED*** with honest synthetic/fallback/illustrative labels.
5. **Mission Controls & Reports (***REMOVED***S08-05***REMOVED***):** Wire ***REMOVED***POST /api/missions/:id/{cancel,retry}***REMOVED*** ***REMOVED*** inspection history table into ***REMOVED***/drones***REMOVED*** and verify browser PDF download.
6. **System Ops & Admin (***REMOVED***S08-06***REMOVED***):** Add ***REMOVED***/admin***REMOVED*** wired to ***REMOVED***/api/system/{outbox,outbox/:id/redrive,audit-logs,devices,devices/:id/{revoke,rotate},ml-registry}***REMOVED***.
7. **Responsive, A11y & Dep Security (***REMOVED***S08-07***REMOVED***):** Verify 6 viewport widths, run authenticated ***REMOVED***axe-core***REMOVED*** across 17 routes (***REMOVED***FPC-005***REMOVED***), audit ***REMOVED***npm audit***REMOVED*** (***REMOVED***FPC-023***REMOVED***).
8. **Browser E2E & SSE Verification (***REMOVED***S08-08***REMOVED***):** Execute headless Chromium Playwright E2E against Docker ***REMOVED***deepsea-s08***REMOVED*** (***REMOVED***FPC-004***REMOVED***, ***REMOVED***FPC-010***REMOVED***, ***REMOVED***FPC-022***REMOVED***, ***REMOVED***FPC-032***REMOVED***).
