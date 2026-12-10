# The Pilot Server, with Biplanes 2026 built in: one small container is the whole stack.
#   docker compose up --build       (see docs/server.md)

# 1. Build the game (dist/index.html) and bundle its simulation for the server
FROM node:24-alpine AS game
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY index.html manifest.webmanifest ./
COPY icons icons
COPY scripts/build.js scripts/build-sim.js scripts/
COPY src src
RUN mkdir -p pilot-server/internal/sim pilot-server/web && npm run build && node scripts/build-sim.js

# 2. Build the Pilot Server: one Go program with the simulation and the game inside it
FROM golang:1.26-alpine AS server
WORKDIR /src
COPY pilot-server/go.mod pilot-server/go.sum ./
RUN go mod download
COPY pilot-server/ ./
COPY --from=game /app/pilot-server/internal/sim/sim.js internal/sim/
COPY --from=game /app/pilot-server/web/game web/game
RUN CGO_ENABLED=0 go build -trimpath -ldflags="-s -w" -o /pilot-server .

# 3. Run it
FROM alpine:3
RUN adduser -D -H -u 10001 pilot && mkdir -p /data && chown pilot /data
COPY --from=server /pilot-server /usr/local/bin/pilot-server
USER pilot
ENV PILOT_DATA=/data PILOT_ADMIN_ADDR=:8700 PILOT_BIPLANES_ADDR=:8787
VOLUME /data
EXPOSE 8787 8700
HEALTHCHECK --interval=30s --timeout=3s CMD wget -qO- http://127.0.0.1:8700/healthz || exit 1
CMD ["pilot-server"]
