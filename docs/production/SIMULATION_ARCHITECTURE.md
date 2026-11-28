# DeepSea Guardian — Virtual Sensor Simulation Architecture (S03-04)

Implemented in ***REMOVED***ml/simulate_live_data.py***REMOVED***:

- **Configurable CLI:** ***REMOVED***--devices***REMOVED***, ***REMOVED***--interval***REMOVED***, ***REMOVED***--locations***REMOVED***, ***REMOVED***--measurements***REMOVED***, ***REMOVED***--seed***REMOVED***, ***REMOVED***--duration***REMOVED***, ***REMOVED***--max-ticks***REMOVED***, ***REMOVED***--device-id***REMOVED***, ***REMOVED***--device-secret***REMOVED***, ***REMOVED***--ingest-url***REMOVED***, ***REMOVED***--scenario***REMOVED***, ***REMOVED***--dry-run***REMOVED***.
- **Protocol v2 Signing:** HMAC-SHA256 over ***REMOVED***v2\nPOST\n<path>\n<ts>\n<nonce>\n<body_sha256>***REMOVED*** with fresh ***REMOVED***timestamp***REMOVED*** ***REMOVED*** ***REMOVED***nonce***REMOVED*** per transmission and stable ***REMOVED***readingId***REMOVED*** across retries.
- **Capacity Profiles:** Supports Tier 1 (***REMOVED***10***REMOVED*** virtual devices, ***REMOVED***30s***REMOVED*** interval) and Tier 2 (***REMOVED***100***REMOVED*** virtual devices, ***REMOVED***30s***REMOVED*** interval). Does NOT claim 1,000/10,000 device capacity without measurement.
- **Safe Shutdown:** Handles ***REMOVED***SIGINT***REMOVED***/***REMOVED***SIGTERM***REMOVED*** cleanly without leaving orphan child processes.
