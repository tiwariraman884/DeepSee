# DeepSea Guardian — Security Architecture (S05)

1. **Human Auth & Sessions:** Bcrypt (`cost=10`) password storage, HS256 JWT (`exp` mandatory, `iat` checked against `users.password_changed_at`), `httpOnly` + `sameSite: "lax"` + `secure` (prod) cookies, explicit `ALLOW_TEST_AUTH_BYPASS` guard requiring `NODE_ENV=test` + `JEST_WORKER_ID`.
2. **RBAC:** `requireAuth` + `requireAdmin` (`401` unauthenticated, `403` non-admin). `requireAdmin` invokes `requireAuth` automatically if `req.user` is absent.
3. **Device Auth:** Protocol v2 HMAC-SHA256 (`v2\nMETHOD\nPATH\nTS\nNONCE\nBODY_SHA256`), `±120s` freshness, atomic `device_nonces` reservation inside ingestion TX, `device_credentials` revocation & rotation grace window.
4. **API & Data Boundaries:** Helmet headers, CORS origin restriction, `100 req/min` API & `5 req/min` auth rate limiting, Zod validation, parameterized SQL, HTTPS host allowlist on dataset imports, and `audit_logs` with secret redaction.
5. **ML Artifact Security:** Pickle/PyTorch models (`anomaly_model.pkl`, `species_classifier.pt`) load exclusively from fixed local `ml/` paths; no user-uploaded model paths are accepted.
