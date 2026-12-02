# FPC-039F Infrastructure Security Remediation

## Status

Implementation and targeted local verification completed.
Formal security acceptance remains OPEN.
No production cutover or vulnerability waiver authorized.

Baseline: b2b1d948fd62df2ac1a4f653ad8e3e5bbaeb6147
Branch: fix/fpc039-maintenance-integration

## Remediation inventory

| Component | Baseline findings | Assessed candidate findings |
|---|---:|---:|
| Backend | 81 | 77 |
| Frontend | 0 | 0 |
| PostgreSQL | 40 | 26 |
| Maintenance | 624 | 50 |
| Nginx | 13 | 0 |
| Grafana | 23 | 16 |
| Prometheus | 2 | 2 |
| Total | 783 | 171 |

Measured reduction: 612 findings (78.16%).

These figures combine historical baselines and individually
tested candidates. They are not a synchronized release scan.
The backend and frontend require final release verification.

## PostgreSQL restore safety

A01-A13, A14 and EX01: PASS.

Verified encrypted backup, checksum validation,
incorrect-key rejection, conservative active database protection,
non-empty target rejection, explicit confirmation,
password authentication and atomic rollback.

Restore fixture duration: 239 ms.

Limitations:
- Same-named databases on different hosts are conservatively rejected.
- URL query parameters are unsupported for isolated restoration.
- Operational isolation is required to prevent concurrent changes.
- Backup-side connection-routing behavior remains unchanged.
- Existing 256 MiB buffering limitation remains.
- Independent offsite recovery is not certified by these tests.

## Maintenance integration

Separate SQLite and PostgreSQL maintenance images.
Dedicated manifests and dependency locks.
Pinned upstream base image digests.
Original SQLite maintenance implementation preserved.
Corrected PostgreSQL restoration implementation included.

Both integrated images passed non-root persistent storage
write/read and embedded source checksum verification.

SQLite: 50 HIGH, zero CRITICAL, zero scanner-reported fixes.
PostgreSQL maintenance: zero HIGH and CRITICAL.

## Operational compatibility changes

The previous ops maintenance profile has been replaced by:

- sqlite-maintenance
- pg-maintenance

SQLite maintenance defaults to a report.
Retention, backup and vacuum require explicit invocation.

PostgreSQL maintenance defaults to encrypted backup.
PG_MAINTENANCE_DATABASE_URL and BACKUP_ENCRYPTION_KEY
must be configured for the default backup operation.

Isolated restoration requires DATABASE_URL, a separate
empty target and --confirm-isolated-target.

Existing runbooks and automation referencing the old profile
or restore command must be updated before operational use.

## Nginx

13 HIGH findings reduced to zero.
Configuration syntax, synthetic routing, body forwarding,
frontend security headers and incremental SSE delivery verified.

Full application E2E validation is pending.
Security header behavior across all locations is not certified.

## Monitoring

Grafana: 23 HIGH findings reduced to 16.
All seven original OS findings eliminated.
Compiled Go findings remain OPEN.

Prometheus: two HIGH compiled Go findings remain OPEN.

Ten isolated monitoring runtime checks passed.
Seven alert rules and six dashboard panels provisioned.
Authenticated metrics scraping and datasource connectivity passed.

Monitoring functionality has not been disabled.
No security waiver or release-scope exclusion has been granted.

The fixed local metrics token requires production credential review.

## PostgreSQL server image discrepancy

The hardened candidate passed isolated PostgreSQL runtime tests.
Effective rootfs scanning reported zero HIGH and CRITICAL.
Image scanning retained 25 HIGH and one CRITICAL.

The discrepancy remains unresolved.
The hardened PostgreSQL candidate has not been integrated
into the application Compose configuration or deployed.

## Remaining acceptance blockers

- Backend residual vulnerability disposition.
- SQLite residual vulnerability disposition.
- PostgreSQL image-layer discrepancy.
- Grafana compiled dependencies.
- Prometheus compiled dependencies.
- Final release image and SBOM verification.
- Operational documentation compatibility updates.
- Hosted CI verification for new build definitions.
- Independent infrastructure and disaster-recovery acceptance.

## Production safety

No production database restoration or migration.
No existing application container replacement.
No remote push or deployment during this mission.
Disposable test resources were removed in recorded executions.

## Evidence

Evidence remains outside the repository under
DeepSea-Security-Reports.

The consolidated evidence manifest records relative file paths
and SHA256 checksums. It does not independently authenticate
historical test claims.

## FPC-039G Local Remediation Checkpoint

Configured release assessment:

| Component | Critical | High | Reported fixes available |
|---|---:|---:|---:|
| Backend | 0 | 77 | 0 |
| Frontend | 0 | 0 | 0 |
| PostgreSQL server | 1 | 39 | 40 |
| SQLite maintenance | 0 | 50 | 0 |
| PostgreSQL maintenance | 0 | 0 | 0 |
| Nginx | 0 | 0 | 0 |
| Grafana | 0 | 16 | 16 |
| Prometheus | 0 | 2 | 2 |
| Total | 1 | 184 | 58 |

Historical baseline: 783 findings.
Current assessed configured release: 185 findings.
Measured reduction: 598 findings (76.37%).

Explicitly distinguish this assessment from the earlier 171-finding assessment, which included the unintegrated hardened PostgreSQL candidate.

Record:

- Backup-side credential handling remediation.
- Removal of legacy Docker fallback.
- Encryption key validation.
- Environment-based restore configuration.
- SR-09 frontend build/runtime secret separation.
- Latest candidate image identities.
- Existing SBOM and secret-scan evidence.
- All remaining release blockers and limitations.

Do not claim that FPC-039 is formally closed.

## Decision

FPC-039F implementation milestones are complete.
FPC-039 formal production security closure is NOT approved.
Proceed to release verification only with blockers documented.

Consolidated evidence directory: 20261202220452

### Evidence references

- Restore regression: fpc039-restore-regression-20261202213442\runtime-regression.log
- Maintenance build: fpc039-maintenance-integration-20261202214008\image-identities.json
- Maintenance acceptance: fpc039-maintenance-final-20261202214239\summary.json
- SQLite security scan: fpc039-maintenance-final-20261202214239\sqlite-scan.json
- PostgreSQL maintenance scan: fpc039-maintenance-final-20261202214239\postgres-scan.json
- Nginx acceptance: fpc039-nginx-20261202214737\summary.json
- Nginx security scan: fpc039-nginx-20261202214737\candidate-scan.json
- Monitoring security: fpc039-monitoring-20261202215015\summary.json
- Grafana security scan: fpc039-monitoring-20261202215015\grafana-hardened.json
- Monitoring runtime: fpc039-monitoring-runtime-20261202220031\summary.json
- Monitoring test output: fpc039-monitoring-runtime-20261202220031\runtime-verification.log
- Prometheus security scan: fpc039-other-services\prometheus.json
- PostgreSQL candidate runtime: fpc039-pg-hardened-20261202-181354\runtime-summary.json

### Candidate identities

- SQLite maintenance: sha256:36887c66db18ca30743f99bcf9043e9c3cbc7946b6126669e413fe45ae08ea5f
- PostgreSQL maintenance: sha256:4a0d4774d7d24fccee66b626411669a70a3af2b5ea6807d9ea4b535e07e53a20
- Nginx: sha256:a3dda4fe61e33b401e3ad9bb88a2dbf6878410690824a7426b94feabe5267edc
- Grafana: sha256:392c55a6a7710f07b82962fc7bcc25640d707dd5582f3deb72ffe61ca1770e77
- Prometheus: sha256:e04987641b57704f408e31f6373ba4138ecf27cb4a165d24aabb6c38fddd0f06
- PostgreSQL hardened candidate: sha256:6e2ee0aeb41f69639d4e2f277cfc6a66d04961486c8c76ce20647936574f44c7