# DeepSea Guardian — Mission Orchestration Architecture & State Machine

## 1. Incident & Mission Lifecycle (`S07-01`)
DeepSea Guardian reuses `drone_inspections` and `drones` (extended by `backend/src/db/migrations/005_s07_mission_lifecycle.sql`) coordinated by `backend/src/lib/missionLifecycle.ts`:
- **States:** `detected`, `planned`, `authorized`, `en_route`, `arrived`, `inspecting`, `report_ready`, `complete`, `cancelled`, `failed`.
- **Terminal States:** `complete`, `cancelled`, `failed` (all atomically release `drones.status = 'idle'`, `current_mission_id = NULL`).
- **Allowed Transitions:**
  - `detected -> planned | cancelled | failed`
  - `planned -> authorized | en_route | cancelled | failed`
  - `authorized -> en_route | cancelled | failed`
  - `en_route -> arrived | cancelled | failed`
  - `arrived -> inspecting | cancelled | failed`
  - `inspecting -> report_ready | complete | cancelled | failed`
  - `report_ready -> complete | failed`
  - `failed -> planned` (explicit operator retry via `POST /api/missions/:id/retry`)
- **Audit & Idempotency:** Same-state transitions return `{ duplicate: true }` without error; invalid transitions throw `InvalidMissionTransitionError` (`409`). Operator actions (`authorize`, `cancel`, `fail`, `retry`) require `admin` or `operator` role (`403` otherwise) and call `recordAuditEvent()`.

## 2. Simulated Drone Selection & Concurrency (`S07-02`, `S07-03`)
- `selectDrone()` (`backend/src/lib/droneSelection.ts`) filters `idle` drones above `MIN_BATTERY_PCT` and selects nearest by distance.
- `reserveDroneAtomic(droneId, inspectionId)` executes `UPDATE drones SET status = 'active', current_mission_id = $1 WHERE id = $3 AND status = 'idle' RETURNING id` so concurrent dispatches cannot reserve the same simulated drone.
- `recoverInterruptedMissions()` runs on `DroneDispatcher.start()`, transitioning interrupted in-flight/inspecting records to `failed` (`"Interrupted by backend restart — drone reservation released"`) and freeing their drones.
- All drone positions, maritime `searoute-js` paths, battery decrements, and camera frames are **software simulations**; no physical actuator commands exist.

## 3. Inspection Evidence & Incident Report Contract (`S07-04`, `S07-05`)
- `inspection_evidence` records `model_id`, `model_version`, `actual_model`, `model_fallback`, and `limitation`.
- In Docker (`torch` absent in `ml/requirements.txt`), `ml/app.py` and `ml/classify_species_server.py` report `modelId: "species-classifier-rf-fallback"`, `actualModel: "random_forest_classifier"`, `fallback: true`, and reject malformed/corrupt base64 images with HTTP `400` (`FPC-027`).
- `getOrCreateIncidentReport()` and `buildIncidentReportPdf()` surface persisted evidence model metadata and disclose that anomaly scores (Isolation Forest, 150 estimators, synthetic baseline), species predictions, and Ridge projections do not alone confirm real-world pollution or field species ground truth.
