# DEPLOYMENT VERIFICATION

**Reference deployment: Docker Compose.** This is the topology the repository's
own architecture supports (see §4). Nothing in this document claims Vercel
compatibility.

| Check | Result |
|---|---|
| `docker compose config` validation | **PASS** (exit 0) |
| Compose-rendered config inspected | **PASS** (see §2) |
| Docker image build | **NOT EXECUTED** — Docker daemon unavailable in this environment |
| Container start / health | **NOT EXECUTED** — same blocker |
| Backend booted directly on the host | **PASS** (`tsx src/server.ts`) |
| `/api/ready` returns 200 with model loaded | **PASS** (host run) |
| `/api/ready` returns 503 when model missing | **PASS** (regression-tested) |
| Python interpreter resolution in image | **Verified by build-time assertion in Dockerfile; not executed** |
| Persistent volume | **Configured; not exercised by a restart** |
| SSE stream | **PASS** (unit + integration) |

> **Honesty note.** The Docker build and container runtime were **not** executed,
> because `docker info` cannot reach a daemon here (`error during connect`). The
> static checks below are real, but they are not a substitute for starting the
> stack. Treat container startup as **unverified** until someone runs
> `docker compose up --build` on a host with a working daemon.

---

## 1. Blockers encountered

```
$ docker --version                → Docker version 28.5.1 (CLI present)
$ docker compose version          → Docker Compose version v2.40.3
$ docker info                     → error during connect: ... The system cannot
                                    find the file specified. (daemon not running)
$ docker compose config --quiet   → exit 0
```

The Compose **file** is valid; the **engine** is not available. No attempt was
made to start Docker Desktop, because that would change the user's machine state
outside the scope of this task.

---

## 2. What the Compose configuration actually says

Verified from `docker compose config` output (not from reading the YAML):

| Setting | Value | Why it matters |
|---|---|---|
| `backend.healthcheck.test` | `curl -fsS http://localhost:5000/api/ready` | readiness, not liveness |
| `backend.healthcheck.start_period` | `90s` | covers the Python model load |
| `backend.volumes` | `backend-data:/app/.data` | named volume — survives `down` |
| `backend.environment.DEEPSEA_DATA_DIR` | `/app/.data` | pins the DB path explicitly |
| `backend.environment.PYTHON_BIN` | `/usr/bin/python3` | the path Debian actually installs |
| `frontend.depends_on.backend.condition` | `service_healthy` | frontend waits for a real model+DB check |
| `AUTH_SECRET` | required (`${AUTH_SECRET:?…}`) | fails fast instead of booting with a blank secret |
| `env_file` | `.env`, `required: false` | compose and local dev cannot drift |

### Fixed in this pass

| Defect | Before | After |
|---|---|---|
| Wrong interpreter | `PYTHON_BIN=/usr/local/bin/python` (absent in `node:20-bookworm`) → every ML spawn ENOENT while the API answered 200 | `/usr/bin/python3`, asserted at build time, validated again at runtime |
| Health check was liveness-only | `curl /api/health` returned 200 even with `mlWorker.ready:false` | `/api/ready` requires DB + loaded model |
| No start-up grace | healthy/unhealthy flapping during model load | `start_period: 90s` |
| Frontend raced the backend | `depends_on: [backend]` (start order only) | `condition: service_healthy` |
| Secrets baked into image | `COPY .env.example ./.env` | removed |
| Unpinned pip fallback | `pip install -r … \|\| pip install <unpinned>` | single pinned install, build fails on error |
| Test DB unset in container | `.data` volume but no `DEEPSEA_DATA_DIR` | explicit |

---

## 3. Readiness vs. liveness — the contract

| Endpoint | Question | 200 when | 503 when |
|---|---|---|---|
| `GET /api/health` | Is the process serving? | DB answers `SELECT 1` | DB unreachable |
| `GET /api/ready` | Can it do its job? | DB answers **and** ML model loaded | either is false |

Both report the same `checks` object:

```json
{
  "database":       { "ok": true, "latencyMs": 0.42 },
  "ml":             { "ok": true, "state": "ready", "transport": "in-process" },
  "sensorPipeline": { "active": true }
}
```

`GET /api/health` previously returned a hardcoded `status: "ok"` with no database
check at all. A health endpoint that cannot report a broken dependency is a
false signal to any orchestrator.

**Regression coverage:** `security.test.ts` and `ingestGuard.test.ts` assert the
503 behaviour; the readiness SQL path is exercised by every suite that calls a
route.

---

## 4. Why Compose is the reference and Vercel is a separate concern

The backend's core features are **process-local state**:

| Feature | Requires |
|---|---|
| `EventBus` (ingest → ML → alert → dispatch) | one long-lived process with subscribers |
| `sseManager` client registry | one process holding the connections |
| `mlWorker` resident Python child | one process owning the child's stdio |
| SQLite file database | one filesystem that persists between requests |

A serverless function provides none of these. The repository already reflects
this split: `src/app.ts` is the Vercel entrypoint and **deliberately does not**
call `initSensorPipeline()` — which is exactly why `POST /api/sensors/ingest`
now returns `503 INGEST_UNAVAILABLE` there instead of a misleading
`202 {"status":"queued"}`.

**Vercel status in this pass: NOT TESTED and NOT CLAIMED.**
A `scripts/validate-vercel-services.mjs` config check exists in CI, and the
workflow has a `services-config` job. That validates *routing configuration*, not
the application workflow. No deployment was made; no end-to-end workflow was
exercised on Vercel. The statement "Vercel-compatible" must not be made until
ingest → inference → alert → dispatch → report has been run there and observed.

### What the repository itself says

`docs/VERCEL_SERVICES.md` (added by a concurrent commit, not by this pass)
contains a section titled **"Not yet production-ready"** which states:

- SQLite `.data/deepsea.db` is local and **non-durable** on Vercel — accounts,
  telemetry and incidents need a managed database;
- EventBus, SSE clients, mission timers and scenario maps are **in memory**, and
  serverless instances cannot guarantee sharing them or completing background
  operations;
- ML requirements omit the large PyTorch packages;
- physical sensor validation and real deep-sea deployment are **not verified**.

That is the correct posture and this report does not contradict it. The three
blockers are structural, not configuration bugs: a serverless backend cannot own
the in-process EventBus that the ingest → ML → alert → dispatch chain depends on.

### The one behavioural consequence, made honest

`src/app.ts` (the Vercel entrypoint) does not call `initSensorPipeline()`.
`POST /api/sensors/ingest` on that entrypoint therefore has no subscriber, and it
now returns:

```json
503 { "error": "Sensor pipeline unavailable", "code": "INGEST_UNAVAILABLE",
      "message": "...the reading was neither stored nor queued." }
```

instead of `202 {"status":"queued"}`. Firmware treats 5xx as retryable, so this
is a truthful failure rather than silent telemetry loss. It also means **ingestion
does not work on Vercel** — which is the accurate statement for this build.

### To claim Vercel support, all of the following must be observed

1. `vercel dev --local` (or a preview deployment) serves `/` and `/api/*`.
2. An authenticated ingest reaches an inference path and produces an alert.
3. A drone dispatch and a completed inspection record survive across functions.
4. `GET /api/ready` reports `database.ok === true` against a managed database.
5. SSE delivers an event to a connected browser.

None of 1-5 was performed.

---

## 5. ML artifact availability at runtime

| Step | Mechanism | Verified |
|---|---|---|
| Interpreter chosen | `PYTHON_BIN` → project venv → PATH probe importing `numpy, sklearn, PIL, joblib` | **PASS on host** (`[Python] Using interpreter: python.exe`) |
| Model load | `predict_server.py` emits `{"type":"ready"}` on stdout after `joblib.load` | **PASS** (`[MLWorker] Python ML Server READY — model loaded in RAM`) |
| Artifact validity | `ml/verify_artifacts.py` | **PASS** (loads, feature order matches, smoke predict) |
| Missing artifact | worker start rejects after 30s; `/api/ready` → 503; ingest stores telemetry with `modelStatus: "unavailable"` | **regression-tested** |
| Crash recovery | restart tracked in `startPromise`, capped at 5 attempts with backoff, no double-spawn | **PASS** (fixed: restart previously dropped the start promise and could spawn a second Python process) |

---

## 6. Persistent storage

| Item | Value |
|---|---|
| Path in container | `/app/.data/deepsea.db` (WAL mode) |
| Volume | `backend-data` (named) |
| Survives `docker compose down` | yes (`down -v` removes it) |
| Isolation for tests | `DEEPSEA_DATA_DIR` → per-worker `mkdtempSync` |

**Not verified:** an actual restart-survival cycle, because the daemon was not
available. The configuration is correct; the behaviour is untested.

---

## 7. SSE

| Property | Verified |
|---|---|
| Frames well-formed (`event:` + `data:` + blank line) | PASS (`sse.test.ts`) |
| Client removal stops delivery | PASS |
| Dead-socket cleanup on write error | PASS |
| Heartbeat every 15s, `unref`'d | PASS |
| Connection cap (`MAX_SSE_CLIENTS`, default 200) | PASS — added this pass; returns `503 SSE_CAPACITY` without writing SSE headers |
| Limiters exempt the long-lived stream | PASS (`app.ts`) |

The cap matters because `/api/sensors/stream` is **unauthenticated** by design
(public read-only feed). Previously any client could open it in a loop until the
process exhausted descriptors.

---

## 8. To complete the unverified steps

On a machine with a running Docker daemon:

```bash
cp .env.example .env          # then set AUTH_SECRET, ADMIN_EMAIL, ADMIN_PASSWORD
docker compose up --build -d
docker compose ps             # backend must be "healthy", not just "running"
curl -fsS http://localhost:5000/api/ready | jq .
docker compose exec backend /usr/bin/python3 -c "import sklearn;print(sklearn.__version__)"
# persistence: write a record, then
docker compose restart backend && docker compose exec backend ls -l /app/.data
```

Record the output in this file before describing the container stack as verified.
