# DeepSea Guardian — Centralized Pending Issues Register

Maintained across all production phases. Resolved items require actual verification evidence.

| ID | Origin | Description | Priority | Status | Target Phase | Evidence / Notes |
|---|---|---|---|---|---|---|
| **FPC-001** | Gate A/B | External credential rotation | ***REMOVED***HIGH***REMOVED*** | ***REMOVED***OPEN***REMOVED*** | Gate D / S11 | Operator action required outside repo |
| **FPC-002** | Gate A/B | Remote Git history remediation decision | ***REMOVED***MEDIUM***REMOVED*** | ***REMOVED***OPEN***REMOVED*** | Gate D / S11 | Operator decision before remote push |
| **FPC-003** | Gate A/B | Sanitized stabilization branch integration | ***REMOVED***MEDIUM***REMOVED*** | ***REMOVED***OPEN***REMOVED*** | S11 | Merge ***REMOVED***fix/critical-stabilization***REMOVED*** after closure |
| **FPC-004** | S02 | Complete inspection, incident PDF and browser E2E verification | ***REMOVED***HIGH***REMOVED*** | ***REMOVED***PARTIAL***REMOVED*** | S09/S10 | Backend ***REMOVED*** PDF ***REMOVED*** SSE verified in S03 preflight; browser E2E pending ***REMOVED***FPC-022***REMOVED*** |
| **FPC-005** | S01 | Authenticated accessibility audit | ***REMOVED***MEDIUM***REMOVED*** | ***REMOVED***OPEN***REMOVED*** | S09/S10 | Deferred to frontend/UX phase |
| **FPC-006** | S02 | Storage readiness calculation verification | ***REMOVED***LOW***REMOVED*** | ***REMOVED***OPEN***REMOVED*** | S07/S08 | Deferred to observability/ops phase |
| **FPC-007** | S01 | ML artifact and training configuration consistency | ***REMOVED***MEDIUM***REMOVED*** | ***REMOVED***OPEN***REMOVED*** | S06 | Deferred to ML evaluation phase |
| **FPC-008** | S02 | Jest ***REMOVED***forceExit***REMOVED*** and resource lifecycle cleanup | ***REMOVED***MEDIUM***REMOVED*** | ***REMOVED***RESOLVED***REMOVED*** | S04 | Full 24-suite PG Jest run (***REMOVED***task-1439***REMOVED***) exited cleanly (***REMOVED***24/24***REMOVED***, ***REMOVED***211/211***REMOVED***) without ***REMOVED***--forceExit***REMOVED*** |
| **FPC-009** | S02 | Complete PostgreSQL regression | ***REMOVED***HIGH***REMOVED*** | ***REMOVED***RESOLVED***REMOVED*** | S03/S04 | Verified ***REMOVED***24/24***REMOVED*** suites (***REMOVED***211/211***REMOVED*** tests) passing on PostgreSQL 16 |
| **FPC-010** | S02 | PostgreSQL application E2E (browser event evidence pending) | ***REMOVED***HIGH***REMOVED*** | ***REMOVED***PARTIAL***REMOVED*** | S09/S10 | Backend ***REMOVED*** PDF ***REMOVED*** SSE verified; browser UI event evidence pending ***REMOVED***FPC-022***REMOVED*** |
| **FPC-011** | S02 | PostgreSQL PITR and recovery verification | ***REMOVED***MEDIUM***REMOVED*** | ***REMOVED***OPEN***REMOVED*** | S08 | WAL archiving / PITR drill |
| **FPC-012** | S02 | Encrypted off-site backup automation | ***REMOVED***MEDIUM***REMOVED*** | ***REMOVED***OPEN***REMOVED*** | S08 | Backup encryption & off-site target |
| **FPC-013** | S02 | Controlled production database cutover | ***REMOVED***HIGH***REMOVED*** | ***REMOVED***OPEN***REMOVED*** | S11 | Production cutover runbook & rehearsal |
| **FPC-014** | S02 | Windows Python and ML runtime compatibility | ***REMOVED***LOW***REMOVED*** | ***REMOVED***OPEN***REMOVED*** | S06/S08 | Host Windows App Control blocks ***REMOVED***anomaly_model.pkl***REMOVED***; Linux Docker ML works |
| **FPC-015** | S01 | Secure public software deployment | ***REMOVED***HIGH***REMOVED*** | ***REMOVED***OPEN***REMOVED*** | S11/S12 | TLS, reverse proxy, production secrets |
| **FPC-016** | S03 | Available-data scientific ML validation | ***REMOVED***HIGH***REMOVED*** | ***REMOVED***OPEN***REMOVED*** | S06 | Cross-validate ML on real Argo/scientific datasets |
| **FPC-017** | S03 | Full PostgreSQL regression after final S03 test edit | ***REMOVED***HIGH***REMOVED*** | ***REMOVED***RESOLVED***REMOVED*** | S04 | Verified in S04 ***REMOVED***task-1439***REMOVED*** (***REMOVED***24/24***REMOVED*** suites, ***REMOVED***211/211***REMOVED*** tests) |
| **FPC-018** | S03 | Docker frontend rebuild with S03 provenance components | ***REMOVED***MEDIUM***REMOVED*** | ***REMOVED***RESOLVED***REMOVED*** | S04 | Rebuilt ***REMOVED***deepsea-frontend***REMOVED*** in Docker (***REMOVED***task-1456***REMOVED***, ***REMOVED***95/95***REMOVED*** pages) & verified ***REMOVED***/dashboard=200***REMOVED***, ***REMOVED***/reports=200***REMOVED*** |
| **FPC-019** | S03 | Scientific unit-conversion validation | ***REMOVED***MEDIUM***REMOVED*** | ***REMOVED***RESOLVED***REMOVED*** | S03/S04 | Verified in ***REMOVED***s03DataPlatform.test.ts***REMOVED*** & ***REMOVED***validator.ts***REMOVED*** |
| **FPC-020** | S03 | Additional public dataset providers (Copernicus/OOI/EMODnet/INCOIS) | ***REMOVED***LOW***REMOVED*** | ***REMOVED***OPEN***REMOVED*** | S05/S06 | Extensible via ***REMOVED***DataAdapter***REMOVED*** interface |
| **FPC-021** | S03 | Offline Docker font caching (***REMOVED***next/font/google***REMOVED***) | ***REMOVED***LOW***REMOVED*** | ***REMOVED***OPEN***REMOVED*** | S09/S10 | Replace/cache Google Font fetch for offline Docker builds |
| **FPC-022** | S03 | Browser-level live SSE verification | ***REMOVED***MEDIUM***REMOVED*** | ***REMOVED***OPEN***REMOVED*** | S09/S10 | Verify live SSE DOM updates in real headless browser |
| **FPC-023** | S05 | Frontend major-version dependency upgrades (***REMOVED***next@16***REMOVED***, ***REMOVED***zod@4***REMOVED***) | ***REMOVED***MEDIUM***REMOVED*** | ***REMOVED***OPEN***REMOVED*** | S09/S10 | Remaining ***REMOVED***npm audit***REMOVED*** items require ***REMOVED***--force***REMOVED*** breaking upgrades; ***REMOVED***backend***REMOVED*** prod deps at ***REMOVED***0***REMOVED*** vulns |
