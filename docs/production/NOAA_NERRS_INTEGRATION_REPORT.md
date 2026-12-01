# DeepSea Guardian — NOAA NERRS SWMP Integration Report (`FPC-020`)

- **Provider:** NOAA National Estuarine Research Reserve System (NERRS) System-Wide Monitoring Program (CDMO)
- **Official Sources:** `https://www.nerrsdata.org/`, `https://www.nerrsdata.org/data/parameters.cfm`, `https://nerrsdata.org/data/qaqc.cfm`, `https://nerrsdata.org/webservices.cfm`, `doi:10.25921/vw8a-8031`
- **Access Mechanism & Restrictions:** Direct real-time CDMO web services (`webservices.cfm`) require static IP registration and authorization. Public historical/ProvisionalPlus data for 30-day windows is accessible via CDMO's Data Graphing and Export System (`https://cdmo.baruch.sc.edu/dges/desScripts/getData.cfc?method=graphData`) using OS TLS (Schannel).
- **License & Attribution:** US Federal / NOAA public domain environmental data; requires attribution to NOAA NERRS SWMP / CDMO and access date (`2026-11-30`).

## Acquired Stations (`2025-10-01` to `2025-10-30`, 15-min interval)
| Station | Reserve / Location | Coordinates | File | Size (bytes) | SHA-256 | Total Rows | 5-Feat ML-Eligible |
|---|---|---|---|---|---|---|---|
| `apaebwq` | East Bay Bottom, Apalachicola Bay NERR, FL | `29.7858, -84.8752` | `data/scientific/noaa_nerrs/apaebwq_2025_10.csv` | `176,195` | `manifest.json` | `2,880` | `2,878` (`99.93%`) |
| `elksmwq` | South Marsh, Elkhorn Slough NERR, CA | `36.8179, -121.7394` | `data/scientific/noaa_nerrs/elksmwq_2025_10.csv` | `178,127` | `manifest.json` | `2,880` | `1,728` (`60.00%`) |
| `pdbbywq` | Bayview Channel, Padilla Bay NERR, WA | `48.496139, -122.502114` | `data/scientific/noaa_nerrs/pdbbywq_2025_10.csv` | `203,745` | `manifest.json` | `2,880` | `2,877` (`99.90%`) |

- **Implementation:** [noaaNerrsAdapter.ts](file:///c:/Users/Lenovo/Desktop/DeepSea/backend/src/lib/dataAdapters/noaaNerrsAdapter.ts), [registry.ts](file:///c:/Users/Lenovo/Desktop/DeepSea/backend/src/lib/dataAdapters/registry.ts), [importer.ts](file:///c:/Users/Lenovo/Desktop/DeepSea/backend/src/lib/dataAdapters/importer.ts), and `POST /api/datasets/import/noaa` in [datasets.ts](file:///c:/Users/Lenovo/Desktop/DeepSea/backend/src/routes/datasets.ts).
- **Normalization & QAQC:** Local standard timestamps (`MM/DD/YYYY HH:MM`) converted to UTC ISO-8601 (`GMT-5` for `apaebwq`, `GMT-8` for `elksmwq`/`pdbbywq`) with `originalTimestamp` retained; NERRS flags `0,1,4,5` accepted (`1` marked with suspect warning) and `-1..-5` rejected to `null` without fabrication; turbidity `FNU/NTU` SWMP equivalence and `PSU` salinity scale explicitly recorded.
