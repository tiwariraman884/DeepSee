# DeepSea Guardian — Authorization Matrix (S05-02)

| Endpoint Group | Unauthenticated | `role = 'user'` | `role = 'admin'` | Notes |
|---|---|---|---|---|
| `POST /api/auth/login`, `/signup` | Allowed (rate-limited `5/min`) | Allowed | Allowed | Always assigns `role = 'user'` on signup |
| `GET /api/auth/me`, `PATCH /profile`, `POST /change-password` | `401` | Allowed (own `req.user.id`) | Allowed (own `req.user.id`) | `role` stripped/absent from `profilePatchSchema` |
| `GET /api/sensors`, `/alerts`, `/drones`, `/missions`, `/reports/*` | `401` | Allowed | Allowed | Parameterized queries; valid JWT required |
| `POST /api/sensors/ingest` | `401` | Allowed (`manual`) | Allowed (`manual`) | Devices use Protocol v2 `deviceAuth` (`sensorId` scope enforced) |
| `GET /api/datasets/adapters`, `/scenarios`, `/imports`, `/replay` | `401` | Allowed | Allowed | Read-only catalog/metadata |
| `POST /api/datasets/import/argo`, `/replay*` | `401` | `403` | Allowed | Admin-only + SSRF host allowlist |
| `GET /api/system/outbox`, `POST /outbox/:id/redrive` | `401` | `403` | Allowed | Admin-only outbox visibility & redrive |
| `GET /api/system/audit-logs` | `401` | `403` | Allowed | Read-only; no public `DELETE`/`PATCH` routes |
| `GET /api/system/devices`, `POST /devices/:id/revoke`, `/rotate` | `401` | `403` | Allowed | Admin-only credential lifecycle |
