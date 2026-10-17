FROM golang:1.26-alpine AS scanner

WORKDIR /scanner

# The webp encoder uses cgo
RUN apk add --no-cache build-base

COPY scanner/go.mod scanner/go.sum ./
RUN --mount=type=cache,target=/go/pkg/mod go mod download

COPY scanner/ ./
RUN --mount=type=cache,target=/go/pkg/mod --mount=type=cache,target=/root/.cache/go-build \
    CGO_ENABLED=1 go build -trimpath -ldflags="-s -w" -o /scanner/bin/scanner .

FROM node:24-alpine

WORKDIR /app

RUN apk add --no-cache build-base curl ca-certificates bash
# Installs the pnpm version pinned in package.json
RUN corepack enable

# Only the manifests first, so the install layer is cached until dependencies change
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/server/package.json apps/server/
COPY apps/web/package.json apps/web/
COPY packages/shared/package.json packages/shared/
RUN --mount=type=cache,id=pnpm-store,target=/root/.local/share/pnpm/store \
    pnpm install --frozen-lockfile

COPY . .
COPY --from=scanner /scanner/bin/scanner /app/scanner/bin/scanner

RUN mkdir -p /config /library
ENV CONFIG_PATH=/config
ENV PORT=52000

RUN pnpm build
# Keep only the server's production dependencies. `pnpm prune` doesn't handle workspaces well,
# so reinstall from the (cached) store instead.
RUN --mount=type=cache,id=pnpm-store,target=/root/.local/share/pnpm/store \
    rm -rf node_modules apps/*/node_modules packages/*/node_modules && \
    CI=true pnpm install --prod --frozen-lockfile --filter "@inkami/server..."

# Install CLI globally
RUN ln -s /app/apps/server/scripts/cli.js /usr/local/bin/inkami-cli
RUN chmod +x /app/apps/server/scripts/cli.js

EXPOSE ${PORT}

CMD ["pnpm", "start"]