# DeepSea Guardian — Mission Orchestration Architecture & State Machine

## 1. Incident & Mission Lifecycle (***REMOVED***S07-01***REMOVED***)
DeepSea Guardian reuses ***REMOVED***drone_inspections***REMOVED*** and ***REMOVED***drones***REMOVED*** (extended by ***REMOVED***backend/src/db/migrations/005_s07_mission_lifecycle.sql***REMOVED***) coordinated by ***REMOVED***backend/src/lib/missionLifecycle.ts***REMOVED***:
- **States:** ***REMOVED***detected***REMOVED***, ***REMOVED***planned***REMOVED***, ***REMOVED***authorized***REMOVED***, ***REMOVED***en_route***REMOVED***, ***REMOVED***arrived***REMOVED***, ***REMOVED***inspecting***REMOVED***, ***REMOVED***report_ready***REMOVED***, ***REMOVED***complete***REMOVED***, ***REMOVED***cancelled***REMOVED***, ***REMOVED***failed***REMOVED***.
- **Terminal States:** ***REMOVED***complete***REMOVED***, ***REMOVED***cancelled***REMOVED***, ***REMOVED***failed***REMOVED*** (all atomically release ***REMOVED***drones.status = 'idle'***REMOVED***, ***REMOVED***current_mission_id = NULL***REMOVED***).
- **Allowed Transitions:**
  - ***REMOVED***detected -> planned | cancelled | failed***REMOVED***
  - ***REMOVED***planned -> authorized | en_route | cancelled | failed***REMOVED***
  - ***REMOVED***authorized -> en_route | cancelled | failed***REMOVED***
  - ***REMOVED***en_route -> arrived | cancelled | failed***REMOVED***
  - ***REMOVED***arrived -> inspecting | cancelled | failed***REMOVED***
  - ***REMOVED***inspecting -> report_ready | complete | cancelled | failed***REMOVED***
  - ***REMOVED***report_ready -> complete | failed***REMOVED***
  - ***REMOVED***failed -> planned***REMOVED*** (explicit operator retry via ***REMOVED***POST /api/missions/:id/retry***REMOVED***)
- **Audit & Idempotency:** Same-state transitions return ***REMOVED***{ duplicate: true }***REMOVED*** without error; invalid transitions throw ***REMOVED***InvalidMissionTransitionError***REMOVED*** (***REMOVED***409***REMOVED***). Operator actions (***REMOVED***authorize***REMOVED***, ***REMOVED***cancel***REMOVED***, ***REMOVED***fail***REMOVED***, ***REMOVED***retry***REMOVED***) require ***REMOVED***admin***REMOVED*** or ***REMOVED***operator***REMOVED*** role (***REMOVED***403***REMOVED*** otherwise) and call ***REMOVED***recordAuditEvent()***REMOVED***.

## 2. Simulated Drone Selection & Concurrency (***REMOVED***S07-02***REMOVED***, ***REMOVED***S07-03***REMOVED***)
- ***REMOVED***selectDrone()***REMOVED*** (***REMOVED***backend/src/lib/droneSelection.ts***REMOVED***) filters ***REMOVED***idle***REMOVED*** drones above ***REMOVED***MIN_BATTERY_PCT***REMOVED*** and selects nearest by distance.
- ***REMOVED***reserveDroneAtomic(droneId, inspectionId)***REMOVED*** executes ***REMOVED***UPDATE drones SET status = 'active', current_mission_id = $1 WHERE id = $3 AND status = 'idle' RETURNING id***REMOVED*** so concurrent dispatches cannot reserve the same simulated drone.
- ***REMOVED***recoverInterruptedMissions()***REMOVED*** runs on ***REMOVED***DroneDispatcher.start()***REMOVED***, transitioning interrupted in-flight/inspecting records to ***REMOVED***failed***REMOVED*** (***REMOVED***"Interrupted by backend restart — drone reservation released"***REMOVED***) and freeing their drones.
- All drone positions, maritime ***REMOVED***searoute-js***REMOVED*** paths, battery decrements, and camera frames are **software simulations**; no physical actuator commands exist.

## 3. Inspection Evidence & Incident Report Contract (***REMOVED***S07-04***REMOVED***, ***REMOVED***S07-05***REMOVED***)
- ***REMOVED***inspection_evidence***REMOVED*** records ***REMOVED***model_id***REMOVED***, ***REMOVED***model_version***REMOVED***, ***REMOVED***actual_model***REMOVED***, ***REMOVED***model_fallback***REMOVED***, and ***REMOVED***limitation***REMOVED***.
- In Docker (***REMOVED***torch***REMOVED*** absent in ***REMOVED***ml/requirements.txt***REMOVED***), ***REMOVED***ml/app.py***REMOVED*** and ***REMOVED***ml/classify_species_server.py***REMOVED*** report ***REMOVED***modelId: "species-classifier-rf-fallback"***REMOVED***, ***REMOVED***actualModel: "random_forest_classifier"***REMOVED***, ***REMOVED***fallback: true***REMOVED***, and reject malformed/corrupt base64 images with HTTP ***REMOVED***400***REMOVED*** (***REMOVED***FPC-027***REMOVED***).
- ***REMOVED***getOrCreateIncidentReport()***REMOVED*** and ***REMOVED***buildIncidentReportPdf()***REMOVED*** surface persisted evidence model metadata and disclose that anomaly scores (Isolation Forest, 150 estimators, synthetic baseline), species predictions, and Ridge projections do not alone confirm real-world pollution or field species ground truth.
