# DeepSea Guardian — INCOIS Feasibility Assessment

- **Official Pages Inspected:** `https://www.incois.gov.in/site/services/water_quality.jsp` (`200 OK`) and `https://incois.gov.in/site/dataholdings.jsp` (`200 OK`).
- **Monitoring Program:** INCOIS *Coastal Monitoring* / *Water Quality Nowcast System (WQNS)* ("Eyes on the Indian Coastal Milieu") operates two buoy-based automated coastal time-series observatories: **Visakhapatnam** (east coast) and **Kochi** (west coast).
- **Access & Technical Limitations Observed:**
  1. Direct historical downloads on `dataholdings.jsp` are gated behind a formal **Data Requisition Form** (`datarequisitionform.jsp`).
  2. `https://erddap.incois.gov.in/erddap/info/index.json` failed TLS certificate chain verification (`CERTIFICATE_VERIFY_FAILED: unable to get local issuer certificate`).
- **Decision:** Per project authorization rules (no bypassing access controls, no scraping restricted interfaces, no TLS bypass, no fictional APIs), INCOIS integration is marked **`BLOCKED / OPERATOR_REQUISITION_REQUIRED`** and does not block NOAA NERRS SWMP integration (`FPC-020`).
