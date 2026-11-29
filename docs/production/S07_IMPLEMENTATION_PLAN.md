# DeepSea Guardian — S07 Implementation Plan (Production Mission Orchestration)

**Phase:** S07  
**Branch:** ***REMOVED***fix/critical-stabilization***REMOVED***  
**Baseline Commit (S06):** ***REMOVED***148dbef***REMOVED***

## Scope (***REMOVED***S07-01***REMOVED***–***REMOVED***S07-08***REMOVED***)
1. **Persistent Mission Lifecycle (***REMOVED***S07-01***REMOVED***):** Additive migration ***REMOVED***005_s07_mission_lifecycle.sql***REMOVED*** ***REMOVED*** ***REMOVED***backend/src/lib/missionLifecycle.ts***REMOVED*** reusing ***REMOVED***drone_inspections***REMOVED*** and ***REMOVED***drones***REMOVED***.
2. **Drone Selection & Concurrency (***REMOVED***S07-02***REMOVED***):** Atomic DB reservation ***REMOVED***reserveDroneAtomic()***REMOVED*** in ***REMOVED***droneDispatcher.ts***REMOVED*** preventing concurrent double-booking.
3. **Simulated Dispatch & Recovery (***REMOVED***S07-03***REMOVED***):** ***REMOVED***recoverInterruptedMissions()***REMOVED*** on ***REMOVED***DroneDispatcher.start()***REMOVED***, chained ***REMOVED***arrived***REMOVED*** -> ***REMOVED***inspecting***REMOVED*** transitions in ***REMOVED***inspectionSimulator.ts***REMOVED***, and terminal reservation release.
4. **Evidence & Model Identity (***REMOVED***S07-04***REMOVED***):** ***REMOVED***ml/app.py***REMOVED*** and ***REMOVED***ml/classify_species_server.py***REMOVED*** emit ***REMOVED***modelId***REMOVED***, ***REMOVED***modelVersion***REMOVED***, ***REMOVED***actualModel***REMOVED***, ***REMOVED***fallback***REMOVED***, ***REMOVED***limitation***REMOVED***, and return ***REMOVED***400***REMOVED*** on invalid/corrupt images (***REMOVED***FPC-027***REMOVED***).
5. **Incident Report Integrity (***REMOVED***S07-05***REMOVED***):** ***REMOVED***incidentReport.ts***REMOVED*** surfaces per-evidence model identity/fallback and honest software simulation disclosures.
6. **Auth, Cancel & Audit (***REMOVED***S07-06***REMOVED***):** ***REMOVED***POST /api/missions/:id/{authorize,cancel,fail,retry}***REMOVED*** and ***REMOVED***GET /api/missions/inspections/:id***REMOVED*** in ***REMOVED***routes/missions.ts***REMOVED*** with RBAC (***REMOVED***admin***REMOVED***/***REMOVED***operator***REMOVED***) and ***REMOVED***recordAuditEvent***REMOVED***.
7. **Docker & Regression (***REMOVED***S07-07***REMOVED***, ***REMOVED***S07-08***REMOVED***):** ***REMOVED***s07MissionOrchestration.test.ts***REMOVED***, full 27-suite PG Jest regression without ***REMOVED***--forceExit***REMOVED***, Docker ***REMOVED***deepsea-s07***REMOVED*** E2E, and register updates.
