# DeepSea Guardian — Workload & Capacity Model

**Date:** 2026-11-28  
**Purpose:** Planning scenarios derived from actual SQLite row schemas (`sensor_readings`, `ingestion_records`, `device_nonces`, `alerts`, `drone_inspections`, `vision_frames`). Future tiers are **planning projections**, not proven supported capacity.

---

## 1. Per-Record Size Assumptions (From Actual Schema)

| Table | Estimated Raw Row Size | Index Overhead (~45–60%) | Total Footprint / Row |
|---|---|---|---|
| `sensor_readings` (id, sensor_id, 5 floats, recorded_at, source, device_id, reading_id, payload_hash) | ~220 B | ~130 B (`idx_sr_sensor_time_cov`, `idx_sr_scope_reading`) | ~350 B |
| `ingestion_records` (scope_id, reading_id, sensor_id, payload_hash, status, payload_json, response_json) | ~550 B | ~150 B (PK + created_at) | ~700 B (prunable after 7–30d) |
| `device_nonces` (device_id, nonce, created_at, expires_at) | ~90 B | ~60 B (PK + expires_at) | ~150 B (ephemeral: `<= 240s` TTL) |
| `alerts` + `drone_inspections` + `inspection_evidence` + `incident_reports` (per anomaly) | ~12 KB | ~4 KB | ~16 KB (+ ~200 KB vision/PDF artifacts if triggered) |

---

## 2. Workload Tiers

| Metric | Tier 1: Development | Tier 2: Initial Production | Tier 3: Growth Benchmark | Tier 4: Future Scale |
|---|---|---|---|---|
| **Devices** | 10 virtual | 100 virtual | 1,000 virtual | 10,000 devices |
| **Interval** | 30 s | 30 s | 10 s | 10 s |
| **Avg Ingestion Rate** | 0.33 req/s | 3.33 req/s | 100 req/s | 1,000 req/s |
| **Peak Burst (5x)** | ~1.7 req/s | ~17 req/s | ~500 req/s | ~5,000 req/s |
| **Daily Readings** | 28,800 | 288,000 | 8,640,000 | 86,400,000 |
| **Monthly Readings (30d)** | 864,000 | 8,640,000 | 259,200,000 | 2,592,000,000 |
| **Raw `sensor_readings` / mo** | ~190 MB | ~1.90 GB | ~57.0 GB | ~570 GB |
| **With Indexes + WAL / mo** | ~320 MB | ~3.20 GB | ~96.0 GB | ~960 GB |
| **Anomaly Rate (1% / 5% dev)** | ~1,440/day (5%) | ~2,880/day (1%) | ~86,400/day (1%) | ~864,000/day (1%) |
| **Concurrent SSE Clients** | 1–5 | 10–50 | 50–200 | 200–2,000 (needs pub/sub) |
| **ML Anomaly Demand** | 0.33 inf/s | 3.33 inf/s | 100 inf/s | 1,000 inf/s |

---

## 3. Storage, Retention, and Architecture Implications

1. **Tier 1 & Tier 2 (10–100 devices, ~3.2 GB/mo):**
   - Single-node ML worker (~1–5 ms/inf -> ~200–1,000 inf/s theoretical single-process ceiling) handles 3.33 inf/s easily.
   - However, at 30 days without pruning, `sensor_readings` reaches ~8.6M rows (~3.2 GB). **90-day retention** = ~9.6 GB DB + ~9.6 GB per full backup; 7 daily + 4 weekly backups = **~105 GB backup storage** without compression.
2. **Tier 3 (1,000 devices, 100 req/s, ~96 GB/mo):**
   - Exceeds comfortable single-file SQLite WAL write concurrency (especially with `device_nonces` + `ingestion_records` + `sensor_readings` writes on every request) and single-process `EventBus` memory risk.
   - **Requires S02 PostgreSQL migration** with time-partitioned `sensor_readings` (monthly/weekly partitions), `ingestion_records` TTL cleanup (7–14 days), and compressed backups / PITR WAL archiving.
3. **Tier 4 (10,000 devices, 1,000 req/s, ~960 GB/mo):**
   - Requires horizontal API + worker scaling, dedicated ML inference workers (FastAPI pool), external SSE fan-out (Redis Pub/Sub), and S3-compatible object storage for vision frames and PDF reports.

---

## 4. Indexing Requirements
- **PostgreSQL / SQLite:**
  - `sensor_readings`: composite covering/B-tree index on `(sensor_id, recorded_at DESC)` and partial unique index on `(COALESCE(device_id, sensor_id), reading_id) WHERE reading_id IS NOT NULL`.
  - `ingestion_records`: PK `(scope_id, reading_id)` + index on `(status, created_at)` for fast startup recovery and TTL pruning.
  - `device_nonces`: PK `(device_id, nonce)` + index on `(expires_at)` for batched expired-nonce cleanup.
