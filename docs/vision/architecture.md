# DeepSee Vision Architecture (Phase 6D — Software Integration)

Source-agnostic underwater-vision ingestion. All camera sources normalize
into one ***REMOVED***VisionFrame***REMOVED*** contract and share one pipeline into the existing
resident MobileNet inference. No second ML pipeline exists.

***REMOVED******REMOVED******REMOVED***mermaid
flowchart TD
    Alert[Sensor Alert] --> Insp[Inspection Simulator]
    Insp --> VS[VisionSource]
    VS --> Sim[SIMULATED\nsample frames]
    VS --> Fix[Fixture image/video\ndeterministic BMP]
    VS --> USB[USB/UVC adapter\nUNAVAILABLE until hardware]
    VS --> RTSP[RTSP/MJPEG adapter\nconfig-driven]
    VS --> ROV[ROV camera\nreserved]
    Sim --> Q[Frame Queue\nbounded ***REMOVED*** sampling]
    Fix --> Q
    USB --> Q
    RTSP --> Q
    Q --> QA[Quality Analysis\nmeasured or container-level]
    QA --> PP[Preprocessing\nvalidate ***REMOVED*** BGR→RGB]
    PP --> AI[Existing MobileNet\nanalyseFrame]
    AI --> EV[Evidence ***REMOVED*** Threat\nframe-linked]
    EV --> REP[Inspection Report]
***REMOVED******REMOVED******REMOVED***

## Status honesty

| Phase | Status |
|---|---|
| Software camera ingestion architecture | IMPLEMENTED |
| Fixture-based end-to-end vision path | VERIFIED (tests) |
| USB/RTSP adapters | READY (contracts ***REMOVED*** availability states) |
| ROV integration | RESERVED (types ***REMOVED*** status API only) |
| Physical camera validation | PENDING (no hardware) |
| Underwater field performance | NOT MEASURED |

## Modules (***REMOVED***backend/src/lib/vision/***REMOVED***)

| File | Role |
|---|---|
| ***REMOVED***types.ts***REMOVED*** | ***REMOVED***VisionSourceType***REMOVED*** enum, frame/quality/ROV contracts, ***REMOVED***VisionError***REMOVED*** codes |
| ***REMOVED***bmp.ts***REMOVED*** | Deterministic fixture BMP codec (no binaries in git) |
| ***REMOVED***sources.ts***REMOVED*** | ***REMOVED***CameraSource***REMOVED*** interface ***REMOVED*** 5 adapters ***REMOVED*** env factory |
| ***REMOVED***quality.ts***REMOVED*** | Measured (BMP) or container-level (JPEG/PNG/WEBP) analysis |
| ***REMOVED***preprocess.ts***REMOVED*** | Validation ***REMOVED*** BGR→RGB ***REMOVED*** options echo |
| ***REMOVED***storage.ts***REMOVED*** | ***REMOVED***VisionFrameStorage***REMOVED*** abstraction (local dir, bounded per inspection) |
| ***REMOVED***pipeline.ts***REMOVED*** | Bounded queue, sampling, inference, persistence, SSE/EventBus |
| ***REMOVED***runtime.ts***REMOVED*** | One managed source shared by inspections ***REMOVED*** status API |

## Key invariants

- Provenance is assigned only by the producing adapter; test sources can
  never display as hardware (***REMOVED***isTestVisionSource***REMOVED*** / ***REMOVED***isHardwareVisionSource***REMOVED***).
- Quality INVALID never fabricates metrics; simulation samples keep
  container-level validity so the legacy path is bit-identical.
- ***REMOVED***stop()***REMOVED*** is idempotent; queue/sampling/counters reset cleanly for tests.
- Frame bytes leave the backend ONLY via the authenticated frame API.
