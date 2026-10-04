# ROV Integration Contract (Phase 6D — future)

This document defines interfaces only. No ROV hardware exists, no telemetry
is live, and no vehicle control is implemented or planned without hardware.

## Camera join (future)

***REMOVED******REMOVED******REMOVED***text
ROV camera → RovCameraSource → VisionFrame (sourceType=ROV_CAMERA)
           ***REMOVED*** RovTelemetry joined by inspectionId ***REMOVED*** timestamp
***REMOVED******REMOVED******REMOVED***

## Telemetry contract (***REMOVED***RovTelemetry***REMOVED***)

All fields nullable. ***REMOVED***null***REMOVED*** = NOT PROVIDED (never 0 = a measurement):

***REMOVED***rovId, depthMeters, latitude, longitude, headingDegrees, pitchDegrees,
rollDegrees, speedMetersPerSecond, batteryPercent, connectionState***REMOVED***

## Status

***REMOVED***GET /api/vision/rov/status***REMOVED*** → ***REMOVED***{ available: false, connected: false,
telemetryAvailable: false, telemetry: {all null} }***REMOVED*** until hardware.

## Explicitly out of scope

Motor/thruster commands, depth control, navigation, autonomous underwater
movement, companion-computer protocols. These require an actual hardware
SDK/device, none of which is present in this repository.
