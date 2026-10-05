FROM golang:1.25-alpine AS scanner

WORKDIR /scanner

# The webp encoder uses cgo
RUN apk add --no-cache build-base

COPY scanner/go.mod scanner/go.sum ./
RUN --mount=type=cache,target=/go/pkg/mod go mod download

COPY scanner/ ./
RUN --mount=type=cache,target=/go/pkg/mod --mount=type=cache,target=/root/.cache/go-build \
    CGO_ENABLED=1 go build -trimpath -ldflags="-s -w" -o /scanner/bin/scanner .

FROM node:20.19-alpine

WORKDIR /app

RUN apk add --no-cache build-base curl ca-certificates bash
# Installs the pnpm version pinned in package.json
RUN corepack enable

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN --mount=type=cache,id=pnpm-store,target=/root/.local/share/pnpm/store \
    pnpm install --frozen-lockfile

COPY . .
COPY --from=scanner /scanner/bin/scanner /app/scanner/bin/scanner

RUN mkdir -p /config /library
ENV CONFIG_PATH=/config
ENV DATA_PATH=/library
ENV PORT=52000

RUN pnpm build
RUN pnpm prune --prod

# Install CLI globally
RUN ln -s /app/scripts/cli.js /usr/local/bin/inkami-cli
RUN chmod +x /usr/local/bin/inkami-cli

EXPOSE ${PORT}

CMD ["pnpm", "start"]