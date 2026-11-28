# DeepSea Guardian — Event Retry & Failure Policy (S04-03)

- **Error Classification:**
  - ***REMOVED***permanent***REMOVED*** (***REMOVED***PermanentOutboxError***REMOVED*** or schema/malformed payload errors): immediately transitions to ***REMOVED***status = 'dead'***REMOVED***, ***REMOVED***error_class = 'permanent'***REMOVED***, no retry loop.
  - ***REMOVED***transient***REMOVED*** (ML service unavailability, DB/network timeouts): transitions back to ***REMOVED***status = 'pending'***REMOVED*** with ***REMOVED***error_class = 'transient'***REMOVED*** while ***REMOVED***attempts < max_attempts***REMOVED*** (default ***REMOVED***5***REMOVED***), or ***REMOVED***dead***REMOVED*** once ***REMOVED***attempts >= max_attempts***REMOVED***.
- **Bounded Exponential Backoff ***REMOVED*** Jitter:** ***REMOVED***min(300s, 2^attempts * 5s) * (1 ± 0.2)***REMOVED***.
- **ML Outage Guarantee:** When ***REMOVED***mlReady=true***REMOVED*** and ***REMOVED***mlWorker.predict()***REMOVED*** returns ***REMOVED***status !== "success"***REMOVED***, ***REMOVED***SensorConsumer.handleReading(..., { throwOnMlUnavailable: true })***REMOVED*** throws so the outbox event is retried instead of silently marked ***REMOVED***done***REMOVED***.
- **Credential Redaction:** ***REMOVED***last_error***REMOVED*** strips ***REMOVED***postgresql://user:pass@***REMOVED*** credentials before persistence.
- **Authorized Redrive:** ***REMOVED***POST /api/system/outbox/:id/redrive***REMOVED*** (***REMOVED***requireAdmin***REMOVED***) resets a ***REMOVED***dead***REMOVED*** event to ***REMOVED***pending***REMOVED*** (***REMOVED***attempts = 0***REMOVED***) and wakes the worker.
