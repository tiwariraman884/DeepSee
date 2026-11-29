# Operator Actions

Public deployment remains *****REMOVED***PUBLIC_DEPLOYMENT_BLOCKED***REMOVED***** until the following operator-gated items are completed:

1. *****REMOVED***FPC-001***REMOVED*** (***REMOVED***OPERATOR_DEPENDENT***REMOVED***)**: Rotate any external credentials exposed prior to stabilization.
2. *****REMOVED***FPC-002***REMOVED*** (***REMOVED***OPERATOR_DEPENDENT***REMOVED***)**: Decide remote Git history remediation policy before pushing ***REMOVED***fix/critical-stabilization***REMOVED***.
3. *****REMOVED***FPC-003***REMOVED*** (***REMOVED***OPERATOR_DEPENDENT***REMOVED***)**: Merge ***REMOVED***fix/critical-stabilization***REMOVED*** after closure review.
4. *****REMOVED***FPC-012***REMOVED*** / ***REMOVED***FPC-013***REMOVED*** / ***REMOVED***FPC-015***REMOVED*** (***REMOVED***OPERATOR_DEPENDENT***REMOVED***)**: Provision off-site encrypted backup target/KMS, execute controlled production DB cutover, configure TLS/DNS/production secrets, and approve public deployment.
5. *****REMOVED***FPC-039***REMOVED*** (***REMOVED***OPERATOR_DEPENDENT***REMOVED***)**: Remediate remaining upstream ***REMOVED***nginx:1.27-alpine***REMOVED*** (***REMOVED***74H/3C***REMOVED***) and ***REMOVED***postgres:16-alpine***REMOVED*** ***REMOVED***gosu***REMOVED*** (***REMOVED***25H/1C***REMOVED***) CVEs (and unfixed Debian 12 packages if policy requires) before public deployment (***REMOVED***CONTAINER_SECURITY_REPORT.md***REMOVED***).
6. *****REMOVED***FPC-040***REMOVED*** (***REMOVED***OPERATOR_DEPENDENT***REMOVED***)**: Push to GitHub and verify ***REMOVED***.github/workflows/ci.yml***REMOVED*** on GitHub-hosted runners.
7. *****REMOVED***FPC-043***REMOVED*** (***REMOVED***REQUIRED_LONG_DURATION_VERIFICATION***REMOVED***)**: Execute the 72-hour continuous soak test (***REMOVED***SOAK_TEST_REPORT.md***REMOVED***).
8. *****REMOVED***FPC-033***REMOVED*** (***REMOVED***OPERATOR_DEPENDENT***REMOVED***)**: Complete human-operated screen-reader walkthrough (NVDA/JAWS/VoiceOver) across ***REMOVED***/login***REMOVED***, ***REMOVED***/dashboard***REMOVED***, ***REMOVED***/drones***REMOVED***, ***REMOVED***/alerts***REMOVED***, ***REMOVED***/reports***REMOVED***, and ***REMOVED***/admin***REMOVED*** (automated ***REMOVED***axe-core***REMOVED*** ***REMOVED***17/17***REMOVED*** routes and Playwright keyboard-only walkthrough passed).
