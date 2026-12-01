# CIRM-05 — Virtual-Device End-to-End Verification (`PASS`)

Executed against the live Docker Compose stack (`http://localhost:5000` + `http://localhost:3000`) using virtual device `esp32_001` (`x-device-mode: test`, stored as `source='hardware_test'`, synthetic data — not physical ocean measurements).

## Virtual-Device E2E Flow
1. **Normal reading** (`temp=22.5, ph=8.1, salinity=35.0, oxygen=6.8, turbidity=1.5`): `POST /api/sensors/ingest` -> `202`.
2. **Anomalous reading** (`temp=44.0, ph=4.8, salinity=48.0, oxygen=0.9, turbidity=195.0`): `POST /api/sensors/ingest` -> `202`.
3. **ML & Pipeline**: `IsolationForest` scored `-0.705` / `-0.811` (`75–162ms`), created alert (`alert-1795817267168-39rys`), dispatched `AquaDrone-Docker-1` (`3.1 km`), triggered `insp-1795817267144-iwf9t`, and published inspection handoff.
4. **Persistence & SSE**: `GET /api/sensors/readings/esp32_001` returned `6` persisted readings (`latestReadingSource: "hardware_test"`); SSE `/api/sensors/stream` delivered `4` chunks; `GET http://localhost:3000/api/sensors` returned `200`.

## Failure Scenarios Verified
| Scenario | Expected | Observed |
|---|---|---|
| Missing device key | `401` | `401` |
| Invalid device key | `403` | `403` |
| Wrong sensor scope (`esp32_001` -> `sensor_001`) | `403` | `403` |
| Invalid measurement (`ph: 99`) | `400` | `400` |
| Partial vector (`temperature` only) | `202` (`waiting_for_features`) | `202` |

**Known Gate C risks (unresolved by design in Gate B)**: Ingestion idempotency (`CIRM-06`) and signed replay/nonce protection (`CIRM-07`) remain unimplemented until Gate C.
