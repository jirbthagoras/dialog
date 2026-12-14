# syntax=docker/dockerfile:1

# ── Stage 1: builder ─────────────────────────────────────────────────────────
# Native addons (better-sqlite3) compile here with the toolchain present;
# the toolchain never reaches the runtime image.
FROM node:22-alpine AS build

RUN apk add --no-cache python3 make g++ linux-headers
RUN corepack enable

WORKDIR /app

# Install deps first for layer caching.
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile

# Build the standalone server.
COPY . .
RUN pnpm build

# Prune to production node_modules for the runtime stage.
RUN pnpm prune --prod

# ── Stage 2: runtime ─────────────────────────────────────────────────────────
FROM node:22-alpine AS runtime

# Runtime libs: libstdc++ for compiled addons (better-sqlite3), su-exec to
# drop privileges from the entrypoint. sharp bundles its own libvips.
RUN apk add --no-cache libstdc++ su-exec

WORKDIR /app

ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=6767 \
    DATA_DIR=/data \
    NODE_OPTIONS=--max-old-space-size=192

# Only what the server needs at runtime.
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY --from=build /app/drizzle ./drizzle
COPY --from=build /app/package.json ./
COPY docker/entrypoint.sh /usr/local/bin/entrypoint.sh
RUN chmod +x /usr/local/bin/entrypoint.sh

# Strip build-time-only toolchains from node_modules. The standalone server
# never loads these: TS/esbuild/rollup/lightningcss/tailwind compile assets
# at build time only. (shiki + its langs STAY — MDX compiles on write.)
RUN rm -rf \
    node_modules/.pnpm/typescript@* \
    node_modules/.pnpm/@types+* \
    node_modules/.pnpm/@esbuild+* \
    node_modules/.pnpm/esbuild@* \
    node_modules/.pnpm/rollup@* \
    node_modules/.pnpm/lightningcss* \
    node_modules/.pnpm/@lightningcss+* \
    node_modules/.pnpm/vite@* \
    node_modules/.pnpm/@tailwindcss+* \
    node_modules/.pnpm/tailwindcss@* \
    node_modules/.pnpm/@rollup+* \
    node_modules/.pnpm/@astrojs+check@* \
    node_modules/.pnpm/tsx@* \
    node_modules/.pnpm/@astrojs+compiler@* \
    node_modules/.pnpm/caniuse-lite@* \
    node_modules/.pnpm/prismjs@* \
    node_modules/.pnpm/@img+sharp-linuxmusl-arm64@* \
    node_modules/.pnpm/@img+sharp-linuxmusl-arm64v7@* \
    node_modules/.pnpm/@img+sharp-linux-x64@* \
    node_modules/.pnpm/@img+sharp-darwin-*

# Data volume: SQLite DB + uploads live here, never in the image.
VOLUME /data

# A basic liveness probe without curl/wget in the image.
HEALTHCHECK --interval=30s --timeout=3s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||6767)+'/').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

EXPOSE 6767

ENTRYPOINT ["/usr/local/bin/entrypoint.sh"]
CMD ["node", "./dist/server/entry.mjs"]
