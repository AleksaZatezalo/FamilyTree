# syntax=docker/dockerfile:1

# One image serves both the Express API and the built React app.
#   production  run by docker-compose.yml
#   dev         run by docker-compose.dev.yml (the source tree is bind-mounted over /app)

ARG NODE_VERSION=24

FROM node:${NODE_VERSION}-bookworm-slim AS base
# Prisma's schema engine, which applies the migrations, needs OpenSSL.
RUN apt-get update \
    && apt-get install -y --no-install-recommends openssl ca-certificates \
    && rm -rf /var/lib/apt/lists/*
# No usage pings or update checks from the Prisma CLI or npm.
ENV CHECKPOINT_DISABLE=1 \
    PRISMA_HIDE_UPDATE_MESSAGE=1 \
    NPM_CONFIG_UPDATE_NOTIFIER=false
WORKDIR /app
RUN chown node:node /app
USER node

# All dependencies, installed from the lockfile. Only the manifests are copied so this layer is
# reused until a dependency changes.
FROM base AS deps
COPY --chown=node:node package.json package-lock.json ./
COPY --chown=node:node shared/package.json shared/
COPY --chown=node:node server/package.json server/
COPY --chown=node:node client/package.json client/
RUN npm ci

FROM deps AS dev
ENV NODE_ENV=development
CMD ["npm", "run", "dev"]

# Compile the server and the client.
FROM deps AS build
COPY --chown=node:node . .
# Optional. Compiled into the frontend; empty means "same origin, /api".
ARG REACT_APP_API_URL=
ENV REACT_APP_API_URL=${REACT_APP_API_URL}
RUN npm run build

# What the running server needs: its own production dependencies, nothing from the client or
# the development tooling.
FROM base AS prod-deps
COPY --chown=node:node package.json package-lock.json ./
COPY --chown=node:node shared/package.json shared/
COPY --chown=node:node server/package.json server/
COPY --chown=node:node client/package.json client/
RUN npm ci --omit=dev --workspace=server

FROM base AS production
ENV NODE_ENV=production \
    PORT=3000
COPY --from=prod-deps --chown=node:node /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/server/package.json ./server/package.json
COPY --from=build --chown=node:node /app/server/dist ./server/dist
COPY --from=build --chown=node:node /app/server/prisma ./server/prisma
COPY --from=build --chown=node:node /app/server/prisma.config.ts ./server/prisma.config.ts
COPY --from=build --chown=node:node /app/server/src/databaseUrl.ts ./server/src/databaseUrl.ts
COPY --from=build --chown=node:node /app/client/dist ./client/dist
COPY --chown=node:node docker-entrypoint.sh /usr/local/bin/docker-entrypoint.sh
WORKDIR /app/server
ENTRYPOINT ["docker-entrypoint.sh"]
CMD ["node", "dist/index.js"]
