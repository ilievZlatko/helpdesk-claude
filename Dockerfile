# syntax=docker/dockerfile:1
#
# Production images for the monorepo. Build one target at a time:
#   docker build --target api -t helpdesk-api .
#   docker build --target web -t helpdesk-web .

ARG NODE_VERSION=24

# --- Shared base: Node + the pnpm version pinned in package.json ------------
FROM node:${NODE_VERSION}-slim AS base
ENV PNPM_HOME=/pnpm \
    PATH=/pnpm:$PATH \
    TURBO_TELEMETRY_DISABLED=1 \
    COREPACK_ENABLE_DOWNLOAD_PROMPT=0
RUN corepack enable
WORKDIR /repo

# --- Build everything once --------------------------------------------------
FROM base AS build
COPY . .
RUN --mount=type=cache,id=pnpm,target=/pnpm/store \
    pnpm install --frozen-lockfile --store-dir /pnpm/store
RUN pnpm build
# A self-contained API folder: its dist/, production dependencies only, and
# @helpdesk/shared (with its dist/) copied in instead of symlinked. --legacy:
# the default mode needs injectWorkspacePackages, which would stop `pnpm dev`
# from picking up shared changes live.
RUN --mount=type=cache,id=pnpm,target=/pnpm/store \
    pnpm --filter @helpdesk/api deploy --prod --legacy --store-dir /pnpm/store /out/api

# --- API runtime ------------------------------------------------------------
FROM node:${NODE_VERSION}-slim AS api
ENV NODE_ENV=production \
    PORT=3000
WORKDIR /app
COPY --from=build --chown=node:node /out/api/package.json ./package.json
COPY --from=build --chown=node:node /out/api/node_modules ./node_modules
COPY --from=build --chown=node:node /repo/apps/api/dist ./dist
USER node
EXPOSE 3000
CMD ["node", "dist/main.js"]

# --- Web runtime: static build behind nginx, /api proxied to the API --------
FROM nginx:1-alpine AS web
# Where nginx forwards /api (the API container's address).
ENV API_UPSTREAM=http://api:3000
COPY apps/web/nginx.conf.template /etc/nginx/templates/default.conf.template
COPY apps/web/security-headers.conf /etc/nginx/snippets/security-headers.conf
COPY --from=build /repo/apps/web/dist /usr/share/nginx/html
EXPOSE 80
