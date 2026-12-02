# NOAA NERRS Dataset Attribution

**Scope:** the observed scientific data in `data/scientific/` used to build the
canonical evaluation partitions (`data/scientific/canonical/`).

This file records only metadata that is **verified from the acquisition record**
(`data/scientific/noaa_nerrs/manifest.json`) or measured directly from the raw
files (SHA-256, byte size, row count). Where the source did not capture a field,
it is marked `not_recorded` — it is deliberately **not** inferred or filled in.

---

## 1. Attribution (required)

> NOAA National Estuarine Research Reserve System (NERRS) System-Wide Monitoring
> Program (CDMO, https://www.nerrsdata.org, doi:10.25921/vw8a-8031).

- **Provider:** NOAA National Estuarine Research Reserve System (NERRS) —
  System-Wide Monitoring Program (SWMP)
- **Data center:** NERRS Centralized Data Management Office (CDMO),
  Belle W. Baruch Institute, University of South Carolina
- **Dataset ID:** `NERRS-SWMP-2025-10`
- **DOI:** https://doi.org/10.25921/vw8a-8031
- **Source page:** https://www.nerrsdata.org/
- **Acquired at:** `2026-11-30T10:12:29Z`

## 2. Usage terms

| Field | Value |
|---|---|
| Licence | NOAA / US Federal Public Domain Environmental Data (attribution required) |
| Attribution required | Yes |
| Redistribution permitted | Yes |
| Commercial use permitted | Yes |

These terms are reproduced verbatim from the acquisition record. No additional
or conflicting licence terms have been asserted, and none were inferred.

## 3. Observation period

- **Requested range:** 2025-10-01 to 2025-10-30 (per station)
- **Timestamp semantics:** station local standard time as exported by CDMO.
  GMT offset is recorded per station where CDMO supplied it. Timestamps are
  **not** normalised to UTC.
- Actual per-partition spans are listed in `canonical_manifest.json`
  under `partitions[].dateStart` / `dateEnd`.

## 4. Stations and verified file checksums

Seven raw station exports are present. Three are fully described in the
acquisition record; four were captured as raw CDMO exports with **no**
station-name, coordinate or GMT-offset columns, so those fields are
`not_recorded`.

| Station | Name | Reserve | SHA-256 (first 16) | Bytes | Raw rows | Metadata |
|---|---|---|---|---|---|---|
| `apaebwq` | East Bay Bottom | Apalachicola Bay NERR, FL | `89f3a363c7f4e253` | verified | verified | full |
| `elksmwq` | South Marsh | Elkhorn Slough NERR, CA | `6802d799149e8846` | verified | verified | full |
| `pdbbywq` | Bayview Channel | Padilla Bay NERR, WA | `334e8da3e956af84` | verified | verified | full |
| `cbvtcwq` | `not_recorded` | `not_recorded` | `67c92f58928e…` | verified | verified | code + checksum only |
| `grblrwq` | `not_recorded` | `not_recorded` | `34ad8f81aef7…` | verified | verified | code + checksum only |
| `hudtswq` | `not_recorded` | `not_recorded` | `11610d5ac272…` | verified | verified | code + checksum only |
| `sapdcwq` | `not_recorded` | `not_recorded` | `1976436e307c…` | verified | verified | code + checksum only |

Exact values for every row above live in
`canonical_manifest.json → source.stations`.

**Per-parameter source URLs** are recorded for the three fully-described
stations in `source.stations[<code>].sourceUrls`. The pattern used for every
parameter export is:

```
https://cdmo.baruch.sc.edu/dges/desScripts/getData.cfc
  ?method=graphData&parameter={Temp|pH|Sal|DO_mgl|Turb|Depth}
  &stationCode={stationCode}&fromDate=10/01/2025&toDate=10/30/2025
```

## 5. Acquisition metadata

- **Method:** per-parameter CDMO `graphData` HTTP export, then merged on
  station + timestamp by the preparation script.
- **Parameters requested:** `Temp`, `pH`, `Sal`, `DO_mgl`, `Turb`, `Depth`
- **Merged on:** station code + observation timestamp

## 6. Transformations applied (raw → canonical)

| # | Step | Detail |
|---|---|---|
| 1 | Field mapping | `Temp`→`temperature`, `pH`→`ph`, `Sal`→`salinity`, `DO_mgl`→`oxygen`, `Turb`→`turbidity`. Units unchanged (degC, std units, PSU, mg/L, FNU/NTU). |
| 2 | QC filter | Keep rows whose five `F_*` flags are in `{0,1,4,5}`, or blank where the value itself is missing. No flag is reinterpreted. |
| 3 | Completeness filter | Require all five features non-null simultaneously. **No imputation.** |
| 4 | Plausibility bounds | Drop rows outside temp −2.5…45 °C, pH 0…14, salinity 0…45 PSU, DO 0…25 mg/L, turbidity 0…1000 NTU. |
| 5 | Station + window assignment | Assign each row to exactly one partition by station set and time window; sort by (station, timestamp) for determinism. |
| 6 | Synthetic labelling | 300 rows sampled from `dev_train` (seed `20261130`) and perturbed into hypoxia / acidification / spill families; written to a **separate labelled file**. |

## 7. Derived canonical datasets

The canonical partitions in `data/scientific/canonical/` inherit the attribution
above and add no new source data. Their integrity is recorded as SHA-256 in
`canonical_manifest.json → partitions[].sha256`, and reproducibility is asserted
by `scripts/verify_canonical_reproducibility.py`.

## 8. Independence — stated precisely

- **Development partitions** (`dev_train`, `dev_val`, `dev_test`): separated in
  **both** station and time. No shared station, no overlapping window.
- **Evaluation holdout** (`eval_holdout`, station `grblrwq`): **station-independent
  but NOT temporally independent.** It spans the same October window as the
  development partitions, so it is contemporaneous with training data from other
  stations. No row or station is shared, so there is no leakage — but calling it
  a "temporally independent holdout" would be inaccurate.
- **Synthetic anomalies:** **intentionally** derived from development-training
  stations, so the perturbations are plausible against the model's operating
  regime. They are a separate labelled file and are never merged into observed
  partitions, so this is by design, not leakage.

## 9. Not claimed

- No ground-truth pollution labels exist for these observations. They are
  **nominal proxies** only, and results derived from them are not validated
  real-world pollution detection accuracy.
- No station name, coordinate, GMT offset or licence term has been invented for
  the four stations whose acquisition record lacks it.
- FPC-016 remains **OPEN**.
