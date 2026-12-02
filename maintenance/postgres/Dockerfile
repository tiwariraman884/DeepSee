FROM node:22-alpine@sha256:1314fb30ec37592d5845e5a160d522c0e680972aa534549940b8d73bde88481a AS builder
WORKDIR /app
COPY maintenance/postgres/package.json maintenance/postgres/package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts --no-audit --no-fund

FROM node:22-alpine@sha256:1314fb30ec37592d5845e5a160d522c0e680972aa534549940b8d73bde88481a

RUN apk upgrade --no-cache \
    && apk add --no-cache postgresql16-client ca-certificates

ENV PATH="/usr/libexec/postgresql16:${PATH}"
ENV NODE_ENV=production

RUN pg_dump --version | grep -E ' 16\.' \
    && pg_restore --version | grep -E ' 16\.' \
    && rm -rf /usr/local/lib/node_modules/npm \
              /usr/local/lib/node_modules/corepack \
              /usr/local/bin/npm \
              /usr/local/bin/npx \
              /usr/local/bin/corepack

WORKDIR /app

COPY --from=builder /app/node_modules ./node_modules
COPY maintenance/postgres/package.json maintenance/postgres/package-lock.json ./
COPY scripts/pg-backup-restore.js ./scripts/pg-backup-restore.js

RUN mkdir -p /app/backups && chown node:node /app/backups

USER node

ENTRYPOINT ["node", "/app/scripts/pg-backup-restore.js"]
