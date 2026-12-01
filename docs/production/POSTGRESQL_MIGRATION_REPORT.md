# PostgreSQL Migration Report (S02-04)

**Date:** 2026-11-28  
**Tool:** `scripts/migrate-sqlite-to-pg.js`  
**Source:** `.data/deepsea.db` (opened read-only; unmodified)  
**Target:** Isolated PostgreSQL 16 database (`deepsea_mig_test`)

---

## 1. Per-Table Parity Results

| Table | Source Count | Target Count | Rejected | Parity |
|---|---:|---:|---:|---|
| `users` | 3 | 3 | 0 | `PASS` |
| `user_settings` | 2 | 2 | 0 | `PASS` |
| `pollution_events` | 18 | 18 | 0 | `PASS` |
| `drones` | 17 | 17 | 0 | `PASS` |
| `missions` | 5 | 5 | 0 | `PASS` |
| `sensors` | 21 | 21 | 0 | `PASS` |
| `sensor_readings` | 754 | 754 | 0 | `PASS` |
| `species` | 18 | 18 | 0 | `PASS` |
| `alerts` | 522 | 522 | 0 | `PASS` |
| `reports` | 3 | 3 | 0 | `PASS` |
| `drone_inspections` | 817 | 817 | 0 | `PASS` |
| `inspection_evidence` | 2,593 | 2,593 | 0 | `PASS` |
| `vision_frames` | 35 | 35 | 0 | `PASS` |
| `incident_reports` | 10 | 10 | 0 | `PASS` |
| `ingestion_records` | 0 | 0 | 0 | `SKIPPED (empty)` |
| `device_nonces` | 0 | 0 | 0 | `SKIPPED (empty)` |

---

## 2. Integrity & Sequence Verification
- **Foreign Key Integrity (`fkIntegrityOk`):** `true` (0 orphaned `inspection_evidence`, 0 orphaned `sensor_readings`).
- **Representative Record Check (`sensorMatch`):** `true`.
- **Identity Sequence Sync:** `setval(pg_get_serial_sequence('sensor_readings', 'id'), ...)` executed.
- **Total Duration:** `22,371 ms`.
- **Credential Hygiene:** Zero password hashes or connection strings printed in output.
