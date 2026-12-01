# DeepSea Guardian — Virtual Sensor Simulation Architecture (S03-04)

Implemented in `ml/simulate_live_data.py`:

- **Configurable CLI:** `--devices`, `--interval`, `--locations`, `--measurements`, `--seed`, `--duration`, `--max-ticks`, `--device-id`, `--device-secret`, `--ingest-url`, `--scenario`, `--dry-run`.
- **Protocol v2 Signing:** HMAC-SHA256 over `v2\nPOST\n<path>\n<ts>\n<nonce>\n<body_sha256>` with fresh `timestamp` + `nonce` per transmission and stable `readingId` across retries.
- **Capacity Profiles:** Supports Tier 1 (`10` virtual devices, `30s` interval) and Tier 2 (`100` virtual devices, `30s` interval). Does NOT claim 1,000/10,000 device capacity without measurement.
- **Safe Shutdown:** Handles `SIGINT`/`SIGTERM` cleanly without leaving orphan child processes.
