# DeepSea Guardian — Marine GIS Implementation Report (`T07-B`)

- **Mapping Stack Retained:** Leaflet + `react-leaflet` ([OceanMap.tsx](file:///c:/Users/Lenovo/Desktop/DeepSea/frontend/src/components/map/OceanMap.tsx)) with CARTO dark tiles (when `NEXT_PUBLIC_CARTO_BASMAPS_KEY` is set) or key-free OpenStreetMap fallback with visible attribution.
- **Scientific Observation Layers Added ([map/page.tsx](file:///c:/Users/Lenovo/Desktop/DeepSea/frontend/src/app/map/page.tsx) & `GET /api/datasets/stations/geo`):**
  - `noaa`: NOAA NERRS SWMP coastal stations (`noaa_apaebwq` `29.786, -84.875`; `noaa_elksmwq` `36.818, -121.739`; `noaa_pdbbywq` `48.496, -122.502`).
  - `argo`: Argo float observation (`argo_6902899` `59.895, -54.212`).
  - Every marker displays station ID, provider, `HISTORICAL_OBSERVATION` acquisition mode, observed timestamp, selected parameter value + unit (`°C`, `PSU`, `mg/L`, `pH`, `FNU/NTU`), missing-value indicators (`N/A`), quality status, and ML eligibility.
- **Point-Based Visualization Policy:** No fabricated continuous spatial interpolation surfaces are generated from sparse stations.
- **Accessible Table Alternative:** Added an accessible station table directly below the map displaying all coordinates, timestamps, selected parameter values, and missing features.
- **External Context Layer Assessment:** GEBCO bathymetry and NOAA ERDDAP SST WMS layers were evaluated and **deferred** to avoid unpinned external tile dependencies and ensure bathymetry is never misrepresented as a certified navigation chart.
