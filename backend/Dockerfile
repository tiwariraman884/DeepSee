# Stage 1: Build production Node dependencies (better-sqlite3 needs make/g***REMOVED******REMOVED***/python3)
FROM node:22-trixie-slim AS node-builder
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends python3 make g***REMOVED******REMOVED*** && rm -rf /var/lib/apt/lists/*
COPY backend/package*.json ./
COPY backend/scripts/ ./scripts/
RUN npm ci --omit=dev --legacy-peer-deps && npm install --no-save tsx

# Stage 2: Runtime image (Debian 13 Trixie slim; no build toolchain or npm CLI)
FROM node:22-trixie-slim

# ─── Python runtime for the ML scripts ────────────────────────────────────────
# Debian's python3 package installs the interpreter at /usr/bin/python3. The
# previous compose setting pointed PYTHON_BIN at /usr/local/bin/python, which
# does not exist in this image, so every ML spawn failed with ENOENT while the
# API still answered 200. docker-compose.yml now sets /usr/bin/python3, and
# lib/python.ts additionally verifies the interpreter before trusting it.
#
# PYTHON_BIN is set here as well so the image is self-describing even when it is
# run without compose (docker run).
ENV PYTHON_BIN=/usr/bin/python3
ENV PYTHONUNBUFFERED=1

RUN apt-get update && apt-get upgrade -y && apt-get install -y --no-install-recommends \
  python3 python3-pip ca-certificates \
  && rm -rf /var/lib/apt/lists/*

# Fail the BUILD, not the runtime, if the interpreter is missing.
RUN /usr/bin/python3 -c "import sys; print('python', sys.version)"

WORKDIR /app

# Copy ML scripts and install Python deps.
#
# requirements.txt is fully pinned. There is deliberately NO silent fallback to
# an unpinned ***REMOVED***pip install numpy pandas scikit-learn pillow joblib***REMOVED***: the old
# ***REMOVED***|| pip install <unpinned>***REMOVED*** meant a failed pin resolution produced an image
# with arbitrary dependency versions — and a joblib artifact loaded under a
# different scikit-learn major can raise InconsistentVersionWarning or fail
# outright. If the pins cannot be installed, the build must fail loudly.
COPY ml/ ./ml/
RUN /usr/bin/python3 -m pip install --break-system-packages --no-cache-dir \
  -r ml/requirements.txt \
  && /usr/bin/python3 -m pip install --break-system-packages --no-cache-dir \
  --index-url https://download.pytorch.org/whl/cpu torch torchvision \
  && /usr/bin/python3 -m pip install --break-system-packages --no-cache-dir --ignore-installed \
  "setuptools>=78.1.1" "wheel>=0.46.2" "jaraco.context>=6.1.0" \
  && rm -rf /usr/local/lib/python3.13/dist-packages/setuptools-78.1.0.dist-info \
     /usr/local/lib/python3.13/dist-packages/setuptools/_vendor/wheel-0.45.1.dist-info \
     /usr/local/lib/python3.13/dist-packages/setuptools/_vendor/jaraco.context-5.3.0.dist-info

# Verify the ML dependencies the backend probes for are importable by the
# interpreter named in PYTHON_BIN (same check lib/python.ts performs at runtime).
RUN $PYTHON_BIN -c "import numpy, sklearn, PIL, joblib, torch, torchvision; print('ml deps OK (torch', torch.__version__, ')')"

# Copy production Node dependencies ***REMOVED*** tsx from builder stage
COPY --from=node-builder /app/node_modules ./node_modules
COPY --from=node-builder /app/package*.json ./
COPY backend/scripts/ ./scripts/

COPY backend/ ./backend/
COPY scripts/ ./scripts/

# NOTE: no ***REMOVED***.env.example***REMOVED*** → ***REMOVED***.env***REMOVED*** copy. Baking an env file into an image ships
# placeholder secrets and a build-time AUTH_SECRET into every deployment. The
# backend refuses to start without a real AUTH_SECRET, which is the intended
# fail-closed behaviour; compose passes the real values as environment.

EXPOSE 5000

# Run from /app/backend so the code's ../ml resolution (lib/python.ts,
# lib/mlWorker.ts, lib/inspectionAI.ts) points at /app/ml, exactly as it does
# when the backend is started from backend/ locally. Running from /app made
# those paths resolve to /ml (absent) and silently degraded the ML pipeline.
WORKDIR /app/backend

RUN mkdir -p /app/.data && chown -R node:node /app \
  && rm -rf /usr/local/lib/node_modules/npm /usr/local/lib/node_modules/corepack /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack
USER node

HEALTHCHECK --interval=30s --timeout=10s --start-period=90s --retries=3 \
  CMD node -e "fetch('http://localhost:5000/api/ready').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "/app/node_modules/tsx/dist/cli.mjs", "src/server.ts"]
