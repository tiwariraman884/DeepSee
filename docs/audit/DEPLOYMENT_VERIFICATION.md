# DEPLOYMENT VERIFICATION

**Reference deployment: Docker Compose.** This is the topology the repository's
own architecture supports (see §4). Nothing in this document claims Vercel
compatibility.

| Check | Result |
|---|---|
| ***REMOVED***docker compose config***REMOVED*** validation | **PASS** (exit 0) |
| Compose-rendered config inspected | **PASS** (see §2) |
| Docker image build | **NOT EXECUTED** — Docker daemon unavailable in this environment |
| Container start / health | **NOT EXECUTED** — same blocker |
| Backend booted directly on the host | **PASS** (***REMOVED***tsx src/server.ts***REMOVED***) |
| ***REMOVED***/api/ready***REMOVED*** returns 200 with model loaded | **PASS** (host run) |
| ***REMOVED***/api/ready***REMOVED*** returns 503 when model missing | **PASS** (regression-tested) |
| Python interpreter resolution in image | **Verified by build-time assertion in Dockerfile; not executed** |
| Persistent volume | **Configured; not exercised by a restart** |
| SSE stream | **PASS** (unit ***REMOVED*** integration) |

> **Honesty note.** The Docker build and container runtime were **not** executed,
> because ***REMOVED***docker info***REMOVED*** cannot reach a daemon here (***REMOVED***error during connect***REMOVED***). The
> static checks below are real, but they are not a substitute for starting the
> stack. Treat container startup as **unverified** until someone runs
> ***REMOVED***docker compose up --build***REMOVED*** on a host with a working daemon.

---

## 1. Blockers encountered

***REMOVED******REMOVED******REMOVED***
$ docker --version                → Docker version 28.5.1 (CLI present)
$ docker compose version          → Docker Compose version v2.40.3
$ docker info                     → error during connect: ... The system cannot
                                    find the file specified. (daemon not running)
$ docker compose config --quiet   → exit 0
***REMOVED******REMOVED******REMOVED***

The Compose **file** is valid; the **engine** is not available. No attempt was
made to start Docker Desktop, because that would change the user's machine state
outside the scope of this task.

---

## 2. What the Compose configuration actually says

Verified from ***REMOVED***docker compose config***REMOVED*** output (not from reading the YAML):

| Setting | Value | Why it matters |
|---|---|---|
| ***REMOVED***backend.healthcheck.test***REMOVED*** | ***REMOVED***curl -fsS http://localhost:5000/api/ready***REMOVED*** | readiness, not liveness |
| ***REMOVED***backend.healthcheck.start_period***REMOVED*** | ***REMOVED***90s***REMOVED*** | covers the Python model load |
| ***REMOVED***backend.volumes***REMOVED*** | ***REMOVED***backend-data:/app/.data***REMOVED*** | named volume — survives ***REMOVED***down***REMOVED*** |
| ***REMOVED***backend.environment.DEEPSEA_DATA_DIR***REMOVED*** | ***REMOVED***/app/.data***REMOVED*** | pins the DB path explicitly |
| ***REMOVED***backend.environment.PYTHON_BIN***REMOVED*** | ***REMOVED***/usr/bin/python3***REMOVED*** | the path Debian actually installs |
| ***REMOVED***frontend.depends_on.backend.condition***REMOVED*** | ***REMOVED***service_healthy***REMOVED*** | frontend waits for a real model***REMOVED***DB check |
| ***REMOVED***AUTH_SECRET***REMOVED*** | required (***REMOVED***${AUTH_SECRET:?…}***REMOVED***) | fails fast instead of booting with a blank secret |
| ***REMOVED***env_file***REMOVED*** | ***REMOVED***.env***REMOVED***, ***REMOVED***required: false***REMOVED*** | compose and local dev cannot drift |

### Fixed in this pass

| Defect | Before | After |
|---|---|---|
| Wrong interpreter | ***REMOVED***PYTHON_BIN=/usr/local/bin/python***REMOVED*** (absent in ***REMOVED***node:20-bookworm***REMOVED***) → every ML spawn ENOENT while the API answered 200 | ***REMOVED***/usr/bin/python3***REMOVED***, asserted at build time, validated again at runtime |
| Health check was liveness-only | ***REMOVED***curl /api/health***REMOVED*** returned 200 even with ***REMOVED***mlWorker.ready:false***REMOVED*** | ***REMOVED***/api/ready***REMOVED*** requires DB ***REMOVED*** loaded model |
| No start-up grace | healthy/unhealthy flapping during model load | ***REMOVED***start_period: 90s***REMOVED*** |
| Frontend raced the backend | ***REMOVED***depends_on: [backend]***REMOVED*** (start order only) | ***REMOVED***condition: service_healthy***REMOVED*** |
| Secrets baked into image | ***REMOVED***COPY .env.example ./.env***REMOVED*** | removed |
| Unpinned pip fallback | ***REMOVED***pip install -r … \|\| pip install <unpinned>***REMOVED*** | single pinned install, build fails on error |
| Test DB unset in container | ***REMOVED***.data***REMOVED*** volume but no ***REMOVED***DEEPSEA_DATA_DIR***REMOVED*** | explicit |

---

## 3. Readiness vs. liveness — the contract

| Endpoint | Question | 200 when | 503 when |
|---|---|---|---|
| ***REMOVED***GET /api/health***REMOVED*** | Is the process serving? | DB answers ***REMOVED***SELECT 1***REMOVED*** | DB unreachable |
| ***REMOVED***GET /api/ready***REMOVED*** | Can it do its job? | DB answers **and** ML model loaded | either is false |

Both report the same ***REMOVED***checks***REMOVED*** object:

***REMOVED******REMOVED******REMOVED***json
{
  "database":       { "ok": true, "latencyMs": 0.42 },
  "ml":             { "ok": true, "state": "ready", "transport": "in-process" },
  "sensorPipeline": { "active": true }
}
***REMOVED******REMOVED******REMOVED***

***REMOVED***GET /api/health***REMOVED*** previously returned a hardcoded ***REMOVED***status: "ok"***REMOVED*** with no database
check at all. A health endpoint that cannot report a broken dependency is a
false signal to any orchestrator.

**Regression coverage:** ***REMOVED***security.test.ts***REMOVED*** and ***REMOVED***ingestGuard.test.ts***REMOVED*** assert the
503 behaviour; the readiness SQL path is exercised by every suite that calls a
route.

---

## 4. Why Compose is the reference and Vercel is a separate concern

The backend's core features are **process-local state**:

| Feature | Requires |
|---|---|
| ***REMOVED***EventBus***REMOVED*** (ingest → ML → alert → dispatch) | one long-lived process with subscribers |
| ***REMOVED***sseManager***REMOVED*** client registry | one process holding the connections |
| ***REMOVED***mlWorker***REMOVED*** resident Python child | one process owning the child's stdio |
| SQLite file database | one filesystem that persists between requests |

A serverless function provides none of these. The repository already reflects
this split: ***REMOVED***src/app.ts***REMOVED*** is the Vercel entrypoint and **deliberately does not**
call ***REMOVED***initSensorPipeline()***REMOVED*** — which is exactly why ***REMOVED***POST /api/sensors/ingest***REMOVED***
now returns ***REMOVED***503 INGEST_UNAVAILABLE***REMOVED*** there instead of a misleading
***REMOVED***202 {"status":"queued"}***REMOVED***.

**Vercel status in this pass: NOT TESTED and NOT CLAIMED.**
A ***REMOVED***scripts/validate-vercel-services.mjs***REMOVED*** config check exists in CI, and the
workflow has a ***REMOVED***services-config***REMOVED*** job. That validates *routing configuration*, not
the application workflow. No deployment was made; no end-to-end workflow was
exercised on Vercel. The statement "Vercel-compatible" must not be made until
ingest → inference → alert → dispatch → report has been run there and observed.

### What the repository itself says

***REMOVED***docs/VERCEL_SERVICES.md***REMOVED*** (added by a concurrent commit, not by this pass)
contains a section titled **"Not yet production-ready"** which states:

- SQLite ***REMOVED***.data/deepsea.db***REMOVED*** is local and **non-durable** on Vercel — accounts,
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

***REMOVED***src/app.ts***REMOVED*** (the Vercel entrypoint) does not call ***REMOVED***initSensorPipeline()***REMOVED***.
***REMOVED***POST /api/sensors/ingest***REMOVED*** on that entrypoint therefore has no subscriber, and it
now returns:

***REMOVED******REMOVED******REMOVED***json
503 { "error": "Sensor pipeline unavailable", "code": "INGEST_UNAVAILABLE",
      "message": "...the reading was neither stored nor queued." }
***REMOVED******REMOVED******REMOVED***

instead of ***REMOVED***202 {"status":"queued"}***REMOVED***. Firmware treats 5xx as retryable, so this
is a truthful failure rather than silent telemetry loss. It also means **ingestion
does not work on Vercel** — which is the accurate statement for this build.

### To claim Vercel support, all of the following must be observed

1. ***REMOVED***vercel dev --local***REMOVED*** (or a preview deployment) serves ***REMOVED***/***REMOVED*** and ***REMOVED***/api/****REMOVED***.
2. An authenticated ingest reaches an inference path and produces an alert.
3. A drone dispatch and a completed inspection record survive across functions.
4. ***REMOVED***GET /api/ready***REMOVED*** reports ***REMOVED***database.ok === true***REMOVED*** against a managed database.
5. SSE delivers an event to a connected browser.

None of 1-5 was performed.

---

## 5. ML artifact availability at runtime

| Step | Mechanism | Verified |
|---|---|---|
| Interpreter chosen | ***REMOVED***PYTHON_BIN***REMOVED*** → project venv → PATH probe importing ***REMOVED***numpy, sklearn, PIL, joblib***REMOVED*** | **PASS on host** (***REMOVED***[Python] Using interpreter: python.exe***REMOVED***) |
| Model load | ***REMOVED***predict_server.py***REMOVED*** emits ***REMOVED***{"type":"ready"}***REMOVED*** on stdout after ***REMOVED***joblib.load***REMOVED*** | **PASS** (***REMOVED***[MLWorker] Python ML Server READY — model loaded in RAM***REMOVED***) |
| Artifact validity | ***REMOVED***ml/verify_artifacts.py***REMOVED*** | **PASS** (loads, feature order matches, smoke predict) |
| Missing artifact | worker start rejects after 30s; ***REMOVED***/api/ready***REMOVED*** → 503; ingest stores telemetry with ***REMOVED***modelStatus: "unavailable"***REMOVED*** | **regression-tested** |
| Crash recovery | restart tracked in ***REMOVED***startPromise***REMOVED***, capped at 5 attempts with backoff, no double-spawn | **PASS** (fixed: restart previously dropped the start promise and could spawn a second Python process) |

---

## 6. Persistent storage

| Item | Value |
|---|---|
| Path in container | ***REMOVED***/app/.data/deepsea.db***REMOVED*** (WAL mode) |
| Volume | ***REMOVED***backend-data***REMOVED*** (named) |
| Survives ***REMOVED***docker compose down***REMOVED*** | yes (***REMOVED***down -v***REMOVED*** removes it) |
| Isolation for tests | ***REMOVED***DEEPSEA_DATA_DIR***REMOVED*** → per-worker ***REMOVED***mkdtempSync***REMOVED*** |

**Not verified:** an actual restart-survival cycle, because the daemon was not
available. The configuration is correct; the behaviour is untested.

---

## 7. SSE

| Property | Verified |
|---|---|
| Frames well-formed (***REMOVED***event:***REMOVED*** ***REMOVED*** ***REMOVED***data:***REMOVED*** ***REMOVED*** blank line) | PASS (***REMOVED***sse.test.ts***REMOVED***) |
| Client removal stops delivery | PASS |
| Dead-socket cleanup on write error | PASS |
| Heartbeat every 15s, ***REMOVED***unref***REMOVED***'d | PASS |
| Connection cap (***REMOVED***MAX_SSE_CLIENTS***REMOVED***, default 200) | PASS — added this pass; returns ***REMOVED***503 SSE_CAPACITY***REMOVED*** without writing SSE headers |
| Limiters exempt the long-lived stream | PASS (***REMOVED***app.ts***REMOVED***) |

The cap matters because ***REMOVED***/api/sensors/stream***REMOVED*** is **unauthenticated** by design
(public read-only feed). Previously any client could open it in a loop until the
process exhausted descriptors.

---

## 8. To complete the unverified steps

On a machine with a running Docker daemon:

***REMOVED******REMOVED******REMOVED***bash
cp .env.example .env          # then set AUTH_SECRET, ADMIN_EMAIL, ADMIN_PASSWORD
docker compose up --build -d
docker compose ps             # backend must be "healthy", not just "running"
curl -fsS http://localhost:5000/api/ready | jq .
docker compose exec backend /usr/bin/python3 -c "import sklearn;print(sklearn.__version__)"
# persistence: write a record, then
docker compose restart backend && docker compose exec backend ls -l /app/.data
***REMOVED******REMOVED******REMOVED***

Record the output in this file before describing the container stack as verified.
