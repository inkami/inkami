FROM node:20.19-alpine

WORKDIR /app

RUN apk add --no-cache build-base curl ca-certificates bash
RUN npm install -g pnpm

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN --mount=type=cache,id=pnpm-store,target=/root/.local/share/pnpm/store \
    pnpm install --frozen-lockfile

COPY . .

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