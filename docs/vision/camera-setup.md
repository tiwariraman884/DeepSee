# Camera Setup (Phase 6D)

## Fixture camera (works now — no hardware)

***REMOVED******REMOVED******REMOVED***bash
VISION_SOURCE=fixture          # deterministic stills (default fallback)
VISION_SOURCE=fixture-video    # deterministic 30-frame BMP sequences
VISION_SOURCE=simulated        # legacy sample-frame flow (inspections default)
***REMOVED******REMOVED******REMOVED***

No binaries, no devices, fully repeatable. Frames are generated BMP patterns;
quality metrics are genuinely measured from decoded pixels.

## USB/UVC camera (hardware required — see Phase 6E)

1. Attach a UVC-compliant USB camera to the backend host (Windows: DirectShow;
   Linux: V4L2 via OpenCV — backend shells to ***REMOVED***backend/scripts/vision-capture.py***REMOVED***,
   Python ***REMOVED*** ***REMOVED***opencv-python***REMOVED*** required, no native Node modules).
2. Set ***REMOVED***VISION_CAMERA_DEVICE***REMOVED*** to the device index (***REMOVED***0***REMOVED***) or a name substring.
   Optional: ***REMOVED***VISION_CAMERA_WIDTH***REMOVED*** / ***REMOVED***VISION_CAMERA_HEIGHT***REMOVED*** (0 = native),
   ***REMOVED***VISION_CAMERA_FPS***REMOVED*** (informational only — FPS is always measured, §6E).
3. ***REMOVED***GET /api/vision/status***REMOVED*** shows ***REMOVED***USB_CAMERA***REMOVED*** ***REMOVED*** ***REMOVED***connected: true***REMOVED*** with measured
   ***REMOVED***deviceInfo***REMOVED*** (index, name, native resolution) only for a real device.
4. Without a device: ***REMOVED***UNAVAILABLE***REMOVED*** / ***REMOVED***CAMERA_DEVICE_NOT_FOUND***REMOVED***. The system
   never silently substitutes fixture frames.
5. Smoke test: ***REMOVED***npm --prefix backend run vision:camera:test -- --frames 20***REMOVED***
   (exit 0 PASS · 2 NO_CAMERA · 1 FAILURE). Validated 2026-09-29 on a Lenovo
   laptop Integrated Camera: 8 frames, measured FPS 1.09 (per-capture process
   spawn dominates; streaming optimization is future work), avg capture
   121.6 ms, avg MobileNet inference 76.3 ms, 3 processed / 5 dropped
   (bounded queue of 3 ***REMOVED*** 500 ms sampling — backpressure as designed).

## Switching sources at runtime

***REMOVED***POST /api/vision/source***REMOVED*** with ***REMOVED***{ "source": "simulated" | "fixture" |
"fixture-video" | "usb" | "rtsp" | "rov" }***REMOVED***. Unavailable hardware targets
are rejected with 409 and the previous source stays active — silent fallback
to fixture/simulation is forbidden. The System Intelligence camera panel
exposes the same switcher.

## RTSP / MJPEG (configuration only in Phase 6D)

***REMOVED******REMOVED******REMOVED***bash
VISION_RTSP_URL=rtsp://user:***@camera.local:8554/stream   # never commit this
***REMOVED******REMOVED******REMOVED***

- Missing/malformed URL → ***REMOVED***CAMERA_NOT_CONFIGURED***REMOVED*** (validated without network).
- Reachable URL → adapter reports ***REMOVED***UNAVAILABLE***REMOVED*** / ***REMOVED***CAMERA_STREAM_UNAVAILABLE***REMOVED***
  until live streaming is implemented; passwords are redacted in logs/UI.
- No WebRTC, no signalling servers in this phase.

## ROV camera

Reserved: ***REMOVED***ROV_CAMERA***REMOVED*** source type ***REMOVED*** ***REMOVED***GET /api/vision/rov/status***REMOVED*** (always
***REMOVED***connected: false***REMOVED*** until hardware). Telemetry contract is all-nullable;
***REMOVED***null***REMOVED*** means NOT PROVIDED, never zero. No motor/thruster/depth control exists
and none is planned without an actual hardware SDK.
