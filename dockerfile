FROM golang:1.26-alpine AS scanner

WORKDIR /scanner

# The webp encoder uses cgo
RUN apk add --no-cache build-base

COPY scanner/go.mod scanner/go.sum ./
RUN --mount=type=cache,target=/go/pkg/mod go mod download

COPY scanner/ ./
RUN --mount=type=cache,target=/go/pkg/mod --mount=type=cache,target=/root/.cache/go-build \
    CGO_ENABLED=1 go build -trimpath -ldflags="-s -w" -o /scanner/bin/scanner .

# Shared base for the stages that run pnpm
FROM node:24-alpine AS pnpm

WORKDIR /app

# Native modules (sqlite3, bcrypt) may need to compile if no prebuilt binary matches
RUN apk add --no-cache build-base python3
# Installs the pnpm version pinned in package.json
RUN corepack enable

# Only the manifests first, so the install layers are cached until dependencies change
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/server/package.json apps/server/
COPY apps/web/package.json apps/web/
COPY packages/shared/package.json packages/shared/

# Builds the web client with all dependencies
FROM pnpm AS web

RUN --mount=type=cache,id=pnpm-store,target=/root/.local/share/pnpm/store \
    pnpm install --frozen-lockfile

COPY tsconfig.base.json ./
COPY packages/shared packages/shared
COPY apps/web apps/web
RUN pnpm build

# Only the server's production dependencies
FROM pnpm AS server-deps

RUN --mount=type=cache,id=pnpm-store,target=/root/.local/share/pnpm/store \
    CI=true pnpm install --prod --frozen-lockfile --filter "@inkami/server..."

FROM node:24-alpine

# Yarn ships with the node image but is never used
RUN rm -rf /opt/yarn-* /usr/local/bin/yarn /usr/local/bin/yarnpkg

WORKDIR /app

COPY --from=server-deps /app ./
COPY packages/shared packages/shared
COPY apps/server apps/server
COPY --from=web /app/apps/web/dist apps/web/dist
COPY --from=scanner /scanner/bin/scanner scanner/bin/scanner

# Install CLI globally
RUN chmod +x apps/server/scripts/cli.js && \
    ln -s /app/apps/server/scripts/cli.js /usr/local/bin/inkami-cli

ENV NODE_ENV=production
ENV CONFIG_PATH=/config
ENV PORT=52000

EXPOSE ${PORT}

# Run node directly (not through pnpm) so it receives SIGTERM for a clean shutdown
WORKDIR /app/apps/server
CMD ["node", "--import", "tsx", "src/main.ts"]
