# Operator Actions & Release Blockers

Public deployment remains *****REMOVED***PUBLIC_DEPLOYMENT_BLOCKED***REMOVED***** until the following operator-gated items are completed:

## Security & Git Hygiene
- *****REMOVED***FPC-001***REMOVED*** (***REMOVED***OPERATOR_DEPENDENT***REMOVED***)**: Rotate any external credentials exposed prior to stabilization.
- *****REMOVED***FPC-002***REMOVED*** (***REMOVED***OPERATOR_DEPENDENT***REMOVED***)**: Decide remote Git history remediation policy before pushing ***REMOVED***fix/critical-stabilization***REMOVED***.
- *****REMOVED***FPC-003***REMOVED*** (***REMOVED***OPERATOR_DEPENDENT***REMOVED***)**: Merge ***REMOVED***fix/critical-stabilization***REMOVED*** after closure review.
- *****REMOVED***FPC-023***REMOVED*** (***REMOVED***OPERATOR_DEPENDENT***REMOVED***)**: Schedule breaking semver-major frontend upgrades (***REMOVED***next@16.4.6***REMOVED***, ***REMOVED***zod@4.6.7***REMOVED***, ***REMOVED***next-auth***REMOVED***, ***REMOVED***@hookform/resolvers***REMOVED***). See ***REMOVED***DEPENDENCY_SECURITY_REPORT.md***REMOVED***.
- *****REMOVED***FPC-039***REMOVED*** (***REMOVED***OPERATOR_DEPENDENT***REMOVED***)**: Remediate HIGH/CRITICAL OS & Pillow CVEs in container images (***REMOVED***node:22-bookworm***REMOVED*** -> ***REMOVED***bookworm-slim***REMOVED*** ***REMOVED*** updated base digests) and re-scan with Trivy. See ***REMOVED***CONTAINER_SECURITY_REPORT.md***REMOVED***.

## Infrastructure, Cutover & Long-Duration Verification
- *****REMOVED***FPC-012***REMOVED*** / ***REMOVED***FPC-013***REMOVED*** / ***REMOVED***FPC-015***REMOVED*** (***REMOVED***OPERATOR_DEPENDENT***REMOVED***)**: Provision off-site encrypted backup target/KMS, execute controlled production DB cutover, configure TLS/DNS/secrets, and approve public deployment.
- *****REMOVED***FPC-040***REMOVED*** (***REMOVED***OPERATOR_DEPENDENT***REMOVED***)**: Push to GitHub and verify ***REMOVED***.github/workflows/ci.yml***REMOVED*** on GitHub-hosted runners.
- *****REMOVED***FPC-043***REMOVED*** (***REMOVED***REQUIRED_LONG_DURATION_VERIFICATION***REMOVED***)**: Execute 72-hour continuous soak test (***REMOVED***SOAK_TEST_REPORT.md***REMOVED***).

## Manual Accessibility Walkthrough (***REMOVED***FPC-033***REMOVED*** — ***REMOVED***OPERATOR_DEPENDENT***REMOVED***)
Automated ***REMOVED***axe-core***REMOVED*** passed ***REMOVED***0***REMOVED*** violations across ***REMOVED***17/17***REMOVED*** routes. Operator AT checklist (NVDA/JAWS/VoiceOver ***REMOVED*** keyboard-only):
1. Verify skip-to-content link, sidebar navigation (***REMOVED***Tab***REMOVED***/***REMOVED***Shift***REMOVED***Tab***REMOVED***/***REMOVED***Enter***REMOVED***), and active focus rings on ***REMOVED***/dashboard***REMOVED***, ***REMOVED***/drones***REMOVED***, ***REMOVED***/alerts***REMOVED***, ***REMOVED***/reports***REMOVED***, ***REMOVED***/admin***REMOVED***.
2. Verify modal/drawer focus trap and ***REMOVED***Escape***REMOVED*** dismissal without focus loss.
3. Verify live SSE updates on ***REMOVED***/drones***REMOVED*** and ***REMOVED***/alerts***REMOVED*** announce politely (***REMOVED***aria-live***REMOVED***) without stealing focus.
4. Verify map/chart controls and incident report PDF download have accessible names and keyboard triggers.
