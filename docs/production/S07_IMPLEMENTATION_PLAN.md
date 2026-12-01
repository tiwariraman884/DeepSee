# DeepSea Guardian — S07 Implementation Plan (Production Mission Orchestration)

**Phase:** S07  
**Branch:** `fix/critical-stabilization`  
**Baseline Commit (S06):** `148dbef`

## Scope (`S07-01`–`S07-08`)
1. **Persistent Mission Lifecycle (`S07-01`):** Additive migration `005_s07_mission_lifecycle.sql` + `backend/src/lib/missionLifecycle.ts` reusing `drone_inspections` and `drones`.
2. **Drone Selection & Concurrency (`S07-02`):** Atomic DB reservation `reserveDroneAtomic()` in `droneDispatcher.ts` preventing concurrent double-booking.
3. **Simulated Dispatch & Recovery (`S07-03`):** `recoverInterruptedMissions()` on `DroneDispatcher.start()`, chained `arrived` -> `inspecting` transitions in `inspectionSimulator.ts`, and terminal reservation release.
4. **Evidence & Model Identity (`S07-04`):** `ml/app.py` and `ml/classify_species_server.py` emit `modelId`, `modelVersion`, `actualModel`, `fallback`, `limitation`, and return `400` on invalid/corrupt images (`FPC-027`).
5. **Incident Report Integrity (`S07-05`):** `incidentReport.ts` surfaces per-evidence model identity/fallback and honest software simulation disclosures.
6. **Auth, Cancel & Audit (`S07-06`):** `POST /api/missions/:id/{authorize,cancel,fail,retry}` and `GET /api/missions/inspections/:id` in `routes/missions.ts` with RBAC (`admin`/`operator`) and `recordAuditEvent`.
7. **Docker & Regression (`S07-07`, `S07-08`):** `s07MissionOrchestration.test.ts`, full 27-suite PG Jest regression without `--forceExit`, Docker `deepsea-s07` E2E, and register updates.
