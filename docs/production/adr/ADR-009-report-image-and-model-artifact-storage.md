# ADR-009: Report, Image & Model Artifact Storage

- **Status:** `ACCEPTED` (Local volume for single-node; S3-compatible object storage for multi-node/cloud)
- **Context:** `vision/storage.ts` writes `.bin` vision frames to `.data/vision-frames/`; `incidentReportPdf.ts` generates PDFs on demand via `pdfkit`; ML models (`ml/anomaly_model.pkl`, `ml/species_classifier.pt`) are committed/packaged in `ml/`.
- **Problem:** How should binary artifacts (vision frames, PDFs, ML checkpoints) be stored in production?
- **Options Considered:**
  1. **Local Docker volume (`.data/vision-frames`) for single-node; S3-compatible object storage for multi-node.**
  2. **Store binary blobs inside SQLite/PostgreSQL `BYTEA`.**
- **Recommended Decision:** Keep **filesystem/volume storage for single-node**, and abstract behind an artifact storage interface targeting **S3-compatible object storage** when moving to multi-node cloud deployment (Option 1). Never store large binaries in relational tables.
- **Reasoning:** Avoids bloating PostgreSQL WAL and backup sizes with image/PDF blobs while keeping S02 focused on relational DB migration.
- **Trade-offs:** Single-node volume requires inclusion in host/volume backups until S3 is adopted.
- **Security Implications:** Object buckets must be private (presigned URLs or backend-proxied downloads); vision uploads validated for size/MIME.
- **Operational Implications:** `ml/` model artifacts should be SHA-256 verified (`verify_artifacts.py` already exists) before loading.
- **Migration Implications:** Unchanged in S02; object-store adapter is a post-S02 backlog item.
- **Conditions for Reconsideration:** Multi-replica backend deployment or > 10 GB of vision frames/reports.
