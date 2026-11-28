# DeepSea Guardian — Data Source Catalog (S03-03)

## 1. Evaluated Public Marine Dataset Providers
| Provider | Endpoint / Access | Availability | Selected for S03? | Notes & Limitations |
|---|---|---|---|---|
| **Argo GDAC (IFREMER ERDDAP)** | ***REMOVED***https://erddap.ifremer.fr/erddap/tabledap/ArgoFloats.csv***REMOVED*** | **OK 200** (no API key) | **Selected (Primary)** | Provides ***REMOVED***platform_number***REMOVED***, ***REMOVED***time***REMOVED*** (UTC), ***REMOVED***latitude***REMOVED***, ***REMOVED***longitude***REMOVED***, ***REMOVED***pres***REMOVED*** (dbar), ***REMOVED***temp***REMOVED*** (°C), ***REMOVED***psal***REMOVED*** (PSU), ***REMOVED***doxy***REMOVED*** (µmol/kg). Lacks ***REMOVED***ph***REMOVED*** and ***REMOVED***turbidity***REMOVED*** in core/O2 subset. |
| **NOAA NDBC** | ***REMOVED***https://www.ndbc.noaa.gov/data/realtime2/41013.txt***REMOVED*** | **OK 200** (met/SST) / **404** (***REMOVED***.ocean***REMOVED***) | Evaluated | ***REMOVED***.txt***REMOVED*** provides meteorological ***REMOVED*** ***REMOVED***WTMP***REMOVED*** (°C) only; ***REMOVED***.ocean***REMOVED*** water-quality file unavailable (404) for tested buoys. |
| **NOAA NCEI** | ***REMOVED***https://www.ncei.noaa.gov/access/services/data/v1***REMOVED*** | **400** on ***REMOVED***global-marine***REMOVED*** | Deferred | Requires station/product-specific query tuning. |
| **CoastWatch ERDDAP** | ***REMOVED***https://coastwatch.pfeg.noaa.gov/erddap/***REMOVED*** | Timed out (>10s) | Deferred | Network latency/timeout during probe. |
| **Copernicus Marine / OOI / EMODnet / INCOIS** | Catalog/API | Deferred to backlog | Deferred | Copernicus requires account credentials; OOI/EMODnet/INCOIS deferred to S04***REMOVED***. |

## 2. Selected Dataset Attribution & Licensing
- **Dataset:** ***REMOVED***ArgoFloats***REMOVED*** (IFREMER ERDDAP tabledap)
- **License:** CC-BY-4.0 / Argo Free Public Data Policy
- **Attribution:** *"These data were collected and made freely available by the International Argo Program and the national programs that contribute it."*
- **Bounded Snapshot:** ***REMOVED***data/scientific/argo_sample_2025_01_01.csv***REMOVED*** (40 rows, SHA-256 ***REMOVED***6a5895fb4a638c114f1d21a4ec4e46b5441f99ef5f70abc0f2eac78bf4cda720***REMOVED***).
- **Missing-Value Honesty:** ***REMOVED***ph***REMOVED*** and ***REMOVED***turbidity***REMOVED*** are ***REMOVED***NULL***REMOVED*** (***REMOVED***ml_ready = FALSE***REMOVED***, ***REMOVED***missing_features = ["ph", "turbidity"]***REMOVED***).
