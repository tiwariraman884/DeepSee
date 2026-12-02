FROM node:22-alpine AS builder

WORKDIR /app

# Native addons (better-sqlite3) need build tools when prebuilds are absent on alpine.
RUN apk upgrade --no-cache && apk add --no-cache python3 make g++

# Build authentication uses an internally generated ephemeral value.
# Production AUTH_SECRET must only be supplied at runtime.
ARG BACKEND_URL=http://backend:5000
ARG NEXT_PUBLIC_API_URL=
ARG NEXT_PUBLIC_CARTO_BASMAPS_KEY=
ENV BACKEND_URL=$BACKEND_URL \
    NEXT_PUBLIC_API_URL=$NEXT_PUBLIC_API_URL \
    NEXT_PUBLIC_CARTO_BASMAPS_KEY=$NEXT_PUBLIC_CARTO_BASMAPS_KEY

COPY frontend/package*.json ./
RUN npm ci

COPY frontend/ ./

RUN AUTH_SECRET="$(node -e "process.stdout.write(require('crypto').randomBytes(32).toString('hex'))")" \
    NEXT_TELEMETRY_DISABLED=1 npx next build --webpack \
    && npm prune --omit=dev

# Production image (no compiler/build toolchain in final runtime)
FROM node:22-alpine AS runner

WORKDIR /app

RUN apk upgrade --no-cache

COPY --chown=node:node --from=builder /app/.next ./.next
COPY --chown=node:node --from=builder /app/node_modules ./node_modules
COPY --chown=node:node --from=builder /app/package.json ./
COPY --chown=node:node --from=builder /app/next.config.mjs ./
# next.config.mjs imports ./src/lib/backend-url.ts at runtime (server start),
# so the source module must exist in the runner image too.
COPY --chown=node:node --from=builder /app/src ./src

RUN chown node:node /app \
  && rm -rf /usr/local/lib/node_modules/npm /usr/local/lib/node_modules/corepack /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack
USER node

EXPOSE 3000

# Reject missing or undersized runtime authentication secrets.
CMD ["sh", "-c", "node -e 'if (Buffer.byteLength(process.env.AUTH_SECRET || String()) < 32) { console.error(\"AUTH_SECRET must contain at least 32 bytes\"); process.exit(1) }' && exec node node_modules/next/dist/bin/next start"]
