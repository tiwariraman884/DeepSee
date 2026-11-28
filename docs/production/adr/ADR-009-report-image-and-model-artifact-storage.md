# ADR-009: Report, Image & Model Artifact Storage

- **Status:** ***REMOVED***ACCEPTED***REMOVED*** (Local volume for single-node; S3-compatible object storage for multi-node/cloud)
- **Context:** ***REMOVED***vision/storage.ts***REMOVED*** writes ***REMOVED***.bin***REMOVED*** vision frames to ***REMOVED***.data/vision-frames/***REMOVED***; ***REMOVED***incidentReportPdf.ts***REMOVED*** generates PDFs on demand via ***REMOVED***pdfkit***REMOVED***; ML models (***REMOVED***ml/anomaly_model.pkl***REMOVED***, ***REMOVED***ml/species_classifier.pt***REMOVED***) are committed/packaged in ***REMOVED***ml/***REMOVED***.
- **Problem:** How should binary artifacts (vision frames, PDFs, ML checkpoints) be stored in production?
- **Options Considered:**
  1. **Local Docker volume (***REMOVED***.data/vision-frames***REMOVED***) for single-node; S3-compatible object storage for multi-node.**
  2. **Store binary blobs inside SQLite/PostgreSQL ***REMOVED***BYTEA***REMOVED***.**
- **Recommended Decision:** Keep **filesystem/volume storage for single-node**, and abstract behind an artifact storage interface targeting **S3-compatible object storage** when moving to multi-node cloud deployment (Option 1). Never store large binaries in relational tables.
- **Reasoning:** Avoids bloating PostgreSQL WAL and backup sizes with image/PDF blobs while keeping S02 focused on relational DB migration.
- **Trade-offs:** Single-node volume requires inclusion in host/volume backups until S3 is adopted.
- **Security Implications:** Object buckets must be private (presigned URLs or backend-proxied downloads); vision uploads validated for size/MIME.
- **Operational Implications:** ***REMOVED***ml/***REMOVED*** model artifacts should be SHA-256 verified (***REMOVED***verify_artifacts.py***REMOVED*** already exists) before loading.
- **Migration Implications:** Unchanged in S02; object-store adapter is a post-S02 backlog item.
- **Conditions for Reconsideration:** Multi-replica backend deployment or > 10 GB of vision frames/reports.
