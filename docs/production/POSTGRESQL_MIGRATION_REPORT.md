# PostgreSQL Migration Report (S02-04)

**Date:** 2026-11-28  
**Tool:** ***REMOVED***scripts/migrate-sqlite-to-pg.js***REMOVED***  
**Source:** ***REMOVED***.data/deepsea.db***REMOVED*** (opened read-only; unmodified)  
**Target:** Isolated PostgreSQL 16 database (***REMOVED***deepsea_mig_test***REMOVED***)

---

## 1. Per-Table Parity Results

| Table | Source Count | Target Count | Rejected | Parity |
|---|---:|---:|---:|---|
| ***REMOVED***users***REMOVED*** | 3 | 3 | 0 | ***REMOVED***PASS***REMOVED*** |
| ***REMOVED***user_settings***REMOVED*** | 2 | 2 | 0 | ***REMOVED***PASS***REMOVED*** |
| ***REMOVED***pollution_events***REMOVED*** | 18 | 18 | 0 | ***REMOVED***PASS***REMOVED*** |
| ***REMOVED***drones***REMOVED*** | 17 | 17 | 0 | ***REMOVED***PASS***REMOVED*** |
| ***REMOVED***missions***REMOVED*** | 5 | 5 | 0 | ***REMOVED***PASS***REMOVED*** |
| ***REMOVED***sensors***REMOVED*** | 21 | 21 | 0 | ***REMOVED***PASS***REMOVED*** |
| ***REMOVED***sensor_readings***REMOVED*** | 754 | 754 | 0 | ***REMOVED***PASS***REMOVED*** |
| ***REMOVED***species***REMOVED*** | 18 | 18 | 0 | ***REMOVED***PASS***REMOVED*** |
| ***REMOVED***alerts***REMOVED*** | 522 | 522 | 0 | ***REMOVED***PASS***REMOVED*** |
| ***REMOVED***reports***REMOVED*** | 3 | 3 | 0 | ***REMOVED***PASS***REMOVED*** |
| ***REMOVED***drone_inspections***REMOVED*** | 817 | 817 | 0 | ***REMOVED***PASS***REMOVED*** |
| ***REMOVED***inspection_evidence***REMOVED*** | 2,593 | 2,593 | 0 | ***REMOVED***PASS***REMOVED*** |
| ***REMOVED***vision_frames***REMOVED*** | 35 | 35 | 0 | ***REMOVED***PASS***REMOVED*** |
| ***REMOVED***incident_reports***REMOVED*** | 10 | 10 | 0 | ***REMOVED***PASS***REMOVED*** |
| ***REMOVED***ingestion_records***REMOVED*** | 0 | 0 | 0 | ***REMOVED***SKIPPED (empty)***REMOVED*** |
| ***REMOVED***device_nonces***REMOVED*** | 0 | 0 | 0 | ***REMOVED***SKIPPED (empty)***REMOVED*** |

---

## 2. Integrity & Sequence Verification
- **Foreign Key Integrity (***REMOVED***fkIntegrityOk***REMOVED***):** ***REMOVED***true***REMOVED*** (0 orphaned ***REMOVED***inspection_evidence***REMOVED***, 0 orphaned ***REMOVED***sensor_readings***REMOVED***).
- **Representative Record Check (***REMOVED***sensorMatch***REMOVED***):** ***REMOVED***true***REMOVED***.
- **Identity Sequence Sync:** ***REMOVED***setval(pg_get_serial_sequence('sensor_readings', 'id'), ...)***REMOVED*** executed.
- **Total Duration:** ***REMOVED***22,371 ms***REMOVED***.
- **Credential Hygiene:** Zero password hashes or connection strings printed in output.
