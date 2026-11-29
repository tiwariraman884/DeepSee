# DeepSea Guardian — Dependency Security Report (S05-07B)

**Date:** 2026-11-29  
**Scanner:** ***REMOVED***npm audit --omit=dev***REMOVED***  

## 1. Backend (***REMOVED***backend/***REMOVED***)
- **Before ***REMOVED***npm audit fix***REMOVED***:** 4 production vulnerabilities (***REMOVED***proxy-addr***REMOVED*** critical, ***REMOVED***body-parser***REMOVED*** high, ***REMOVED***zod***REMOVED*** high, ***REMOVED***qs***REMOVED*** moderate).
- **Remediation:** Ran ***REMOVED***npm audit fix***REMOVED*** (compatible lockfile update, no ***REMOVED***--force***REMOVED***).
- **After ***REMOVED***npm audit fix***REMOVED*** (***REMOVED***npm audit --omit=dev***REMOVED***):** *****REMOVED***0***REMOVED*** production vulnerabilities** (***REMOVED***found 0 vulnerabilities***REMOVED***).

## 2. Frontend (***REMOVED***frontend/***REMOVED***)
- **Before ***REMOVED***npm audit fix***REMOVED***:** 4 production vulnerabilities (***REMOVED***next***REMOVED*** critical, ***REMOVED***postcss***REMOVED*** high, ***REMOVED***zod***REMOVED*** high, ***REMOVED***dompurify***REMOVED*** low).
- **Remediation:** Ran ***REMOVED***npm audit fix***REMOVED*** (updated 18 packages; resolved ***REMOVED***dompurify***REMOVED*** and ***REMOVED***next***REMOVED*** critical advisories).
- **After ***REMOVED***npm audit fix***REMOVED*** (***REMOVED***npm audit --omit=dev***REMOVED***):** *****REMOVED***3***REMOVED*** remaining vulnerabilities (***REMOVED***0***REMOVED*** critical, ***REMOVED***2***REMOVED*** high, ***REMOVED***1***REMOVED*** moderate):**
  - ***REMOVED***next***REMOVED*** / ***REMOVED***postcss***REMOVED*** (***REMOVED***<=8.5.22***REMOVED***): requires breaking major upgrade to ***REMOVED***next@16.4.6***REMOVED*** (***REMOVED***npm audit fix --force***REMOVED***).
  - ***REMOVED***zod***REMOVED*** (***REMOVED***<4.6.6***REMOVED***): requires breaking major upgrade to ***REMOVED***zod@4.6.7***REMOVED*** (***REMOVED***npm audit fix --force***REMOVED***).
- **Tracking:** Tracked as ***REMOVED***FPC-023***REMOVED*** in [PENDING_ISSUES_REGISTER.md](./PENDING_ISSUES_REGISTER.md) for planned major-version upgrade in S09/S10.
