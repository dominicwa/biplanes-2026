# The Biplanes 2026 server, with the game built in: one container is the whole stack.
#   docker compose up --build       (see docs/server.md)

# 1. Build the game (dist/index.html), the same as `npm run build`
FROM node:24-alpine AS game
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY index.html manifest.webmanifest ./
COPY icons icons
COPY scripts/build.js scripts/
COPY src src
RUN npm run build

# 2. The server: it runs the matches with the game's own simulation (src/), and serves the game
FROM node:24-alpine
WORKDIR /app
ENV NODE_ENV=production PORT=8787 DB_PATH=/data/biplanes.db STATIC_DIR=/app/dist
COPY server/package.json server/package-lock.json server/
RUN cd server && npm ci --omit=dev
COPY src src
COPY server/*.js server/
COPY --from=game /app/dist dist
RUN mkdir -p /data && chown node:node /data
USER node
VOLUME /data
EXPOSE 8787
HEALTHCHECK --interval=30s --timeout=3s CMD wget -qO- http://127.0.0.1:8787/healthz || exit 1
CMD ["node", "--disable-warning=ExperimentalWarning", "server/index.js"]
