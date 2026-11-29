# DeepSea Guardian — Authorization Matrix (S05-02)

| Endpoint Group | Unauthenticated | ***REMOVED***role = 'user'***REMOVED*** | ***REMOVED***role = 'admin'***REMOVED*** | Notes |
|---|---|---|---|---|
| ***REMOVED***POST /api/auth/login***REMOVED***, ***REMOVED***/signup***REMOVED*** | Allowed (rate-limited ***REMOVED***5/min***REMOVED***) | Allowed | Allowed | Always assigns ***REMOVED***role = 'user'***REMOVED*** on signup |
| ***REMOVED***GET /api/auth/me***REMOVED***, ***REMOVED***PATCH /profile***REMOVED***, ***REMOVED***POST /change-password***REMOVED*** | ***REMOVED***401***REMOVED*** | Allowed (own ***REMOVED***req.user.id***REMOVED***) | Allowed (own ***REMOVED***req.user.id***REMOVED***) | ***REMOVED***role***REMOVED*** stripped/absent from ***REMOVED***profilePatchSchema***REMOVED*** |
| ***REMOVED***GET /api/sensors***REMOVED***, ***REMOVED***/alerts***REMOVED***, ***REMOVED***/drones***REMOVED***, ***REMOVED***/missions***REMOVED***, ***REMOVED***/reports/****REMOVED*** | ***REMOVED***401***REMOVED*** | Allowed | Allowed | Parameterized queries; valid JWT required |
| ***REMOVED***POST /api/sensors/ingest***REMOVED*** | ***REMOVED***401***REMOVED*** | Allowed (***REMOVED***manual***REMOVED***) | Allowed (***REMOVED***manual***REMOVED***) | Devices use Protocol v2 ***REMOVED***deviceAuth***REMOVED*** (***REMOVED***sensorId***REMOVED*** scope enforced) |
| ***REMOVED***GET /api/datasets/adapters***REMOVED***, ***REMOVED***/scenarios***REMOVED***, ***REMOVED***/imports***REMOVED***, ***REMOVED***/replay***REMOVED*** | ***REMOVED***401***REMOVED*** | Allowed | Allowed | Read-only catalog/metadata |
| ***REMOVED***POST /api/datasets/import/argo***REMOVED***, ***REMOVED***/replay****REMOVED*** | ***REMOVED***401***REMOVED*** | ***REMOVED***403***REMOVED*** | Allowed | Admin-only ***REMOVED*** SSRF host allowlist |
| ***REMOVED***GET /api/system/outbox***REMOVED***, ***REMOVED***POST /outbox/:id/redrive***REMOVED*** | ***REMOVED***401***REMOVED*** | ***REMOVED***403***REMOVED*** | Allowed | Admin-only outbox visibility & redrive |
| ***REMOVED***GET /api/system/audit-logs***REMOVED*** | ***REMOVED***401***REMOVED*** | ***REMOVED***403***REMOVED*** | Allowed | Read-only; no public ***REMOVED***DELETE***REMOVED***/***REMOVED***PATCH***REMOVED*** routes |
| ***REMOVED***GET /api/system/devices***REMOVED***, ***REMOVED***POST /devices/:id/revoke***REMOVED***, ***REMOVED***/rotate***REMOVED*** | ***REMOVED***401***REMOVED*** | ***REMOVED***403***REMOVED*** | Allowed | Admin-only credential lifecycle |
