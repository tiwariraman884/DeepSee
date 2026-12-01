# ADR-008: Geospatial Storage & Query Strategy

- **Status:** `ACCEPTED_FOR_S02` (Lat/Lng `DOUBLE PRECISION` + Haversine in S02; PostGIS deferred until polygon queries are needed)
- **Context:** Sensors, drones, pollution events, species, and drone inspections store scalar `lat`/`lng` (`REAL`). `droneSelection.ts` computes haversine distances in TypeScript and `droneDispatcher.ts` uses `searoute-js` for maritime routing.
- **Problem:** Should S02 require PostGIS `GEOGRAPHY`/`GEOMETRY` columns immediately?
- **Options Considered:**
  1. **Keep scalar `DOUBLE PRECISION` `lat`/`lng` columns + existing TypeScript Haversine/`searoute-js` in S02.**
  2. **Enable PostGIS extension and `GEOGRAPHY(Point, 4326)` columns immediately.**
- **Recommended Decision:** Keep **scalar `DOUBLE PRECISION` `lat`/`lng`** in S02 (Option 1), with PostGIS as an additive upgrade when spatial polygon/radius queries (`ST_DWithin`, MPA geofencing) are introduced.
- **Reasoning:** Current fleet/sensor counts (10–1,000) are small enough that in-memory Haversine and `searoute-js` execute in sub-millisecond time without requiring PostGIS extension availability on every PostgreSQL dev/CI image.
- **Trade-offs:** No native SQL spatial index (`GiST`) until PostGIS is enabled.
- **Security Implications:** None.
- **Operational Implications:** Standard `postgres:16-alpine` image works everywhere without custom PostGIS packages.
- **Migration Implications:** `REAL` -> `DOUBLE PRECISION` in S02 preserves precision.
- **Conditions for Reconsideration:** Marine Protected Area (MPA) polygon geofencing, bounding-box queries over > 50,000 spatial entities, or spatial joins.
