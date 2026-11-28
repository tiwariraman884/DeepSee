# ADR-008: Geospatial Storage & Query Strategy

- **Status:** ***REMOVED***ACCEPTED_FOR_S02***REMOVED*** (Lat/Lng ***REMOVED***DOUBLE PRECISION***REMOVED*** ***REMOVED*** Haversine in S02; PostGIS deferred until polygon queries are needed)
- **Context:** Sensors, drones, pollution events, species, and drone inspections store scalar ***REMOVED***lat***REMOVED***/***REMOVED***lng***REMOVED*** (***REMOVED***REAL***REMOVED***). ***REMOVED***droneSelection.ts***REMOVED*** computes haversine distances in TypeScript and ***REMOVED***droneDispatcher.ts***REMOVED*** uses ***REMOVED***searoute-js***REMOVED*** for maritime routing.
- **Problem:** Should S02 require PostGIS ***REMOVED***GEOGRAPHY***REMOVED***/***REMOVED***GEOMETRY***REMOVED*** columns immediately?
- **Options Considered:**
  1. **Keep scalar ***REMOVED***DOUBLE PRECISION***REMOVED*** ***REMOVED***lat***REMOVED***/***REMOVED***lng***REMOVED*** columns ***REMOVED*** existing TypeScript Haversine/***REMOVED***searoute-js***REMOVED*** in S02.**
  2. **Enable PostGIS extension and ***REMOVED***GEOGRAPHY(Point, 4326)***REMOVED*** columns immediately.**
- **Recommended Decision:** Keep **scalar ***REMOVED***DOUBLE PRECISION***REMOVED*** ***REMOVED***lat***REMOVED***/***REMOVED***lng***REMOVED***** in S02 (Option 1), with PostGIS as an additive upgrade when spatial polygon/radius queries (***REMOVED***ST_DWithin***REMOVED***, MPA geofencing) are introduced.
- **Reasoning:** Current fleet/sensor counts (10–1,000) are small enough that in-memory Haversine and ***REMOVED***searoute-js***REMOVED*** execute in sub-millisecond time without requiring PostGIS extension availability on every PostgreSQL dev/CI image.
- **Trade-offs:** No native SQL spatial index (***REMOVED***GiST***REMOVED***) until PostGIS is enabled.
- **Security Implications:** None.
- **Operational Implications:** Standard ***REMOVED***postgres:16-alpine***REMOVED*** image works everywhere without custom PostGIS packages.
- **Migration Implications:** ***REMOVED***REAL***REMOVED*** -> ***REMOVED***DOUBLE PRECISION***REMOVED*** in S02 preserves precision.
- **Conditions for Reconsideration:** Marine Protected Area (MPA) polygon geofencing, bounding-box queries over > 50,000 spatial entities, or spatial joins.
