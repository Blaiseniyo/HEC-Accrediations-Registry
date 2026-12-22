# Production image of the registry. See README "Deploy with Docker".
# Debian slim (not Alpine) so the prebuilt native binaries of the build tools work as-is.
FROM node:22-bookworm-slim AS base
WORKDIR /app
RUN corepack enable && corepack prepare pnpm@11.17.0 --activate

# Everything needed to build, migrate and seed. docker-compose.prod.yml also runs the one-off
# setup (migrations + seed) from this stage, since drizzle-kit and tsx are development tools.
FROM base AS build
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile
COPY . .
RUN pnpm build

# The built server is self-contained (.output bundles its dependencies): nothing else is copied.
FROM node:22-bookworm-slim AS runtime
WORKDIR /app
ENV NODE_ENV=production PORT=3000
COPY --from=build --chown=node:node /app/.output ./.output
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3000/api/health').then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))"
CMD ["node", ".output/server/index.mjs"]
