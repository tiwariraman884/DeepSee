# DeepSee Hardware Validation (Phase 6C)

Physical validation records for the ESP32 5-feature sensor gateway.
Every claim here must be traceable to an observed session — **never report a
physical result that was not physically observed.**

## Statuses

| Status | Meaning |
|---|---|
| ***REMOVED***PHYSICALLY VERIFIED***REMOVED*** | Observed on real hardware in a logged session |
| ***REMOVED***SOFTWARE VERIFIED***REMOVED*** | Proven by backend/frontend integration tests only |
| ***REMOVED***NOT PERFORMED***REMOVED*** | Not yet done — no claim is made |

## Contents

| File | Purpose |
|---|---|
| ***REMOVED***PHASE_6C_REPORT.md***REMOVED*** | The Phase 6C validation report (15 sections ***REMOVED*** acceptance matrix) |
| ***REMOVED***calibration-log.md***REMOVED*** | Per-sensor calibration records (real entries only) |
| ***REMOVED***validation-session-template.md***REMOVED*** | Blank ***REMOVED***VAL-YYYYMMDD-###***REMOVED*** session sheet — copy per session |
| ***REMOVED***sensor-reference-table.md***REMOVED*** | Sensor models, ranges, warm-up basis, reference instruments needed |
| ***REMOVED***stability-analysis.py***REMOVED*** | Offline min/max/mean/std calculator for captured vector series |

## Workflow

1. Copy ***REMOVED***validation-session-template.md***REMOVED*** → ***REMOVED***sessions/VAL-YYYYMMDD-###.md***REMOVED*** (git-ignored working copies; only completed, reviewed sessions are committed).
2. Set ***REMOVED***VALIDATION_SESSION_ID***REMOVED*** in ESP32 ***REMOVED***config.h***REMOVED*** to the session ID.
3. Power the rig, capture the boot validation screen, run warm-up.
4. Calibrate pH/DO/EC against reference solutions; record in ***REMOVED***calibration-log.md***REMOVED***.
5. Capture reference comparisons per sensor; log raw values, never adjusted ones.
6. Run the 30–60 min stability capture; analyze with ***REMOVED***stability-analysis.py***REMOVED***.
7. Normal-water test via DeepSee; record vector ***REMOVED*** ML result ***REMOVED*** counts.
8. Summarize in ***REMOVED***PHASE_6C_REPORT.md***REMOVED*** with honest per-section statuses.

## Rules

- No secrets in any committed file (device keys, Wi-Fi passwords).
- No ***REMOVED***PASS***REMOVED*** without an observed session ID.
- Test-mode (***REMOVED***hardware_test***REMOVED***) rows are bench data, never physical evidence.
- Do not relabel historical ***REMOVED***source = NULL***REMOVED*** rows.
