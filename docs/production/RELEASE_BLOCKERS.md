# Release Blockers

Public deployment status: **`PUBLIC_DEPLOYMENT_BLOCKED`**.

| ID | Classification | Blocker Summary | Reference |
|---|---|---|---|
| **FPC-001** | `OPERATOR_DEPENDENT` | External credential rotation (Vercel / external Docker hosts) | `EXTERNAL_CREDENTIAL_STATUS.md` |
| **FPC-002** | `OPERATOR_DEPENDENT` | Remote `main` `--force-with-lease=a572ea34...` history replacement | `REPOSITORY_REMEDIATION_PLAN.md` |
| **FPC-003** | `OPERATOR_DEPENDENT` | Sanitized `fix/critical-stabilization` PR integration into cleaned `main` | `REPOSITORY_REMEDIATION_PLAN.md` |
| **FPC-012** | `OPERATOR_DEPENDENT` | Off-site encrypted backup target & KMS automation | `OPERATOR_ACTIONS.md` |
| **FPC-013** | `OPERATOR_DEPENDENT` | Controlled production database cutover execution | `OPERATOR_ACTIONS.md` |
| **FPC-015** | `OPERATOR_DEPENDENT` | TLS, domain DNS, production secrets & public deploy approval | `OPERATOR_ACTIONS.md` |
| **FPC-039** | `OPERATOR_DEPENDENT` | Upstream `postgres:16-alpine` `gosu` (`25H/1C`) & unfixed Debian 13 OS (`77H`) risk acceptance | `CONTAINER_SECURITY_REPORT.md` |
| **FPC-040** | `OPERATOR_DEPENDENT` | GitHub-hosted CI workflow run after remote push | `OPERATOR_ACTIONS.md` |
| **FPC-043** | `REQUIRED_LONG_DURATION_VERIFICATION` | 72-hour continuous production soak test | `SOAK_TEST_REPORT.md` |

Non-blocking tracked open items: `FPC-014` (`DEFERRED_HARDWARE_OR_FIELD_VALIDATION`), `FPC-016` & `FPC-029` (`SCIENTIFIC_EVIDENCE_DEPENDENT`), `FPC-020` (`OPTIONAL_ENHANCEMENT`), `FPC-033` (`OPERATOR_DEPENDENT` human AT screen-reader check; keyboard + `axe-core` passed).
