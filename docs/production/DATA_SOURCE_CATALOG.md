# DeepSea Guardian — Data Source Catalog (S03-03)

## 1. Evaluated Public Marine Dataset Providers
| Provider | Endpoint / Access | Availability | Selected for S03? | Notes & Limitations |
|---|---|---|---|---|
| **Argo GDAC (IFREMER ERDDAP)** | `https://erddap.ifremer.fr/erddap/tabledap/ArgoFloats.csv` | **OK 200** (no API key) | **Selected (Primary)** | Provides `platform_number`, `time` (UTC), `latitude`, `longitude`, `pres` (dbar), `temp` (°C), `psal` (PSU), `doxy` (µmol/kg). Lacks `ph` and `turbidity` in core/O2 subset. |
| **NOAA NDBC** | `https://www.ndbc.noaa.gov/data/realtime2/41013.txt` | **OK 200** (met/SST) / **404** (`.ocean`) | Evaluated | `.txt` provides meteorological + `WTMP` (°C) only; `.ocean` water-quality file unavailable (404) for tested buoys. |
| **NOAA NCEI** | `https://www.ncei.noaa.gov/access/services/data/v1` | **400** on `global-marine` | Deferred | Requires station/product-specific query tuning. |
| **CoastWatch ERDDAP** | `https://coastwatch.pfeg.noaa.gov/erddap/` | Timed out (>10s) | Deferred | Network latency/timeout during probe. |
| **Copernicus Marine / OOI / EMODnet / INCOIS** | Catalog/API | Deferred to backlog | Deferred | Copernicus requires account credentials; OOI/EMODnet/INCOIS deferred to S04+. |

## 2. Selected Dataset Attribution & Licensing
- **Dataset:** `ArgoFloats` (IFREMER ERDDAP tabledap)
- **License:** CC-BY-4.0 / Argo Free Public Data Policy
- **Attribution:** *"These data were collected and made freely available by the International Argo Program and the national programs that contribute it."*
- **Bounded Snapshot:** `data/scientific/argo_sample_2025_01_01.csv` (40 rows, SHA-256 `6a5895fb4a638c114f1d21a4ec4e46b5441f99ef5f70abc0f2eac78bf4cda720`).
- **Missing-Value Honesty:** `ph` and `turbidity` are `NULL` (`ml_ready = FALSE`, `missing_features = ["ph", "turbidity"]`).
