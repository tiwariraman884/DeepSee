# CIRM-05 — Virtual-Device End-to-End Verification (***REMOVED***PASS***REMOVED***)

Executed against the live Docker Compose stack (***REMOVED***http://localhost:5000***REMOVED*** ***REMOVED*** ***REMOVED***http://localhost:3000***REMOVED***) using virtual device ***REMOVED***esp32_001***REMOVED*** (***REMOVED***x-device-mode: test***REMOVED***, stored as ***REMOVED***source='hardware_test'***REMOVED***, synthetic data — not physical ocean measurements).

## Virtual-Device E2E Flow
1. **Normal reading** (***REMOVED***temp=22.5, ph=8.1, salinity=35.0, oxygen=6.8, turbidity=1.5***REMOVED***): ***REMOVED***POST /api/sensors/ingest***REMOVED*** -> ***REMOVED***202***REMOVED***.
2. **Anomalous reading** (***REMOVED***temp=44.0, ph=4.8, salinity=48.0, oxygen=0.9, turbidity=195.0***REMOVED***): ***REMOVED***POST /api/sensors/ingest***REMOVED*** -> ***REMOVED***202***REMOVED***.
3. **ML & Pipeline**: ***REMOVED***IsolationForest***REMOVED*** scored ***REMOVED***-0.705***REMOVED*** / ***REMOVED***-0.811***REMOVED*** (***REMOVED***75–162ms***REMOVED***), created alert (***REMOVED***alert-1795817267168-39rys***REMOVED***), dispatched ***REMOVED***AquaDrone-Docker-1***REMOVED*** (***REMOVED***3.1 km***REMOVED***), triggered ***REMOVED***insp-1795817267144-iwf9t***REMOVED***, and published inspection handoff.
4. **Persistence & SSE**: ***REMOVED***GET /api/sensors/readings/esp32_001***REMOVED*** returned ***REMOVED***6***REMOVED*** persisted readings (***REMOVED***latestReadingSource: "hardware_test"***REMOVED***); SSE ***REMOVED***/api/sensors/stream***REMOVED*** delivered ***REMOVED***4***REMOVED*** chunks; ***REMOVED***GET http://localhost:3000/api/sensors***REMOVED*** returned ***REMOVED***200***REMOVED***.

## Failure Scenarios Verified
| Scenario | Expected | Observed |
|---|---|---|
| Missing device key | ***REMOVED***401***REMOVED*** | ***REMOVED***401***REMOVED*** |
| Invalid device key | ***REMOVED***403***REMOVED*** | ***REMOVED***403***REMOVED*** |
| Wrong sensor scope (***REMOVED***esp32_001***REMOVED*** -> ***REMOVED***sensor_001***REMOVED***) | ***REMOVED***403***REMOVED*** | ***REMOVED***403***REMOVED*** |
| Invalid measurement (***REMOVED***ph: 99***REMOVED***) | ***REMOVED***400***REMOVED*** | ***REMOVED***400***REMOVED*** |
| Partial vector (***REMOVED***temperature***REMOVED*** only) | ***REMOVED***202***REMOVED*** (***REMOVED***waiting_for_features***REMOVED***) | ***REMOVED***202***REMOVED*** |

**Known Gate C risks (unresolved by design in Gate B)**: Ingestion idempotency (***REMOVED***CIRM-06***REMOVED***) and signed replay/nonce protection (***REMOVED***CIRM-07***REMOVED***) remain unimplemented until Gate C.
