FROM node:22-trixie-slim@sha256:f0960f8dc047f358e3fb428f36ccba21732194fa5f0cac849f401e63e62fb9e6 AS builder

WORKDIR /app

RUN apt-get update \
    && apt-get install -y --no-install-recommends python3 make g++ \
    && rm -rf /var/lib/apt/lists/*

COPY maintenance/sqlite/package.json maintenance/sqlite/package-lock.json ./

RUN npm ci --omit=dev --no-audit --no-fund

RUN node -e "const D=require('better-sqlite3');const d=new D(':memory:');console.log(d.prepare('SELECT sqlite_version() AS version').get());d.close()"

FROM node:22-trixie-slim@sha256:f0960f8dc047f358e3fb428f36ccba21732194fa5f0cac849f401e63e62fb9e6

RUN apt-get update \
    && apt-get upgrade -y \
    && rm -rf /var/lib/apt/lists/* \
    && rm -rf /usr/local/lib/node_modules/npm \
              /usr/local/lib/node_modules/corepack \
              /usr/local/bin/npm \
              /usr/local/bin/npx \
              /usr/local/bin/corepack

WORKDIR /app

COPY --from=builder /app/node_modules ./node_modules
COPY maintenance/sqlite/package.json maintenance/sqlite/package-lock.json ./
COPY scripts/db-maintenance.js ./scripts/db-maintenance.js

ENV NODE_ENV=production
ENV DEEPSEA_DATA_DIR=/app/.data

RUN mkdir -p /app/.data \
    && chown node:node /app/.data

USER node

CMD ["node", "/app/scripts/db-maintenance.js", "--report"]
