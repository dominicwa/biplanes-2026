# The Server

Online play (Human vs Human, anywhere) and the scoreboard need a server. It's all in this repo
and runs anywhere Docker does: no accounts, no outside services.

## How it works

```mermaid
flowchart LR
  A[Player 1's browser] -- controls --> S
  B[Player 2's browser] -- controls --> S
  S[Game server<br/>Node, WebSocket /ws] -- every input, on the tick it lands --> A
  S -- every input, on the tick it lands --> B
  S --- D[(SQLite<br/>biplanes.db)]
  C[Caddy<br/>HTTPS, wss] --> S
```

- **One container.** `server/` is a small Node program: matchmaking (Quick Match by mode, or a
  private match with a four-letter code), the matches themselves, the scoreboard at
  `/api/scoreboard` and, as a bonus, the built game, so the server's own address is a place to
  play too.
- **The server runs every match.** It runs the game's own simulation (`src/sim/`) at 120 ticks a
  second. Players only send their controls. The server stamps each change with the tick it lands
  on and sends the stream to both players, whose copies of the game play it back a few
  hundredths of a second behind. Nobody can cheat their score, and it costs very little
  bandwidth.
- **Staying in step.** Both copies must match the server exactly, so the simulation does its
  maths with `src/sim/dmath.js` (browsers disagree in the last digit of `Math.sin` and friends).
  Every second the server sends a hash of its world. If a player's world ever drifts, it asks
  for the server's whole world and carries on from that.
- **The scoreboard** is one SQLite file in WAL mode on a Docker volume: every finished match
  (and walkovers when someone leaves), counted by pilot name.
- **Caddy** sits in front for HTTPS and secure WebSockets, and fetches its own certificates.

## Try it on your own machine

Without Docker (Node 22.13 or later):

```sh
npm install && npm run build      # the game, so the server can serve it
npm install --prefix server
npm run server                    # http://localhost:8787, scoreboard in server/data/
```

Open <http://localhost:8787/> in two windows and choose **Online**. While working on the game,
`npm run dev` and <http://localhost:8080/?server=http://localhost:8787> use the server with the
unbuilt game.

With Docker, the whole stack (Caddy on <https://localhost>, with a certificate your browser won't
know):

```sh
cp .env.example .env
docker compose up --build
```

## Put it on a server

Any Linux machine with Docker and the compose plugin, and a domain name pointing at it.

1. Copy `docker-compose.yml`, `Caddyfile` and `.env.example` into a folder on the server (or
   clone the repo), then `cp .env.example .env` and set `DOMAIN`. Set `ALLOWED_ORIGINS` to the
   pages allowed to connect, for example `https://<you>.github.io,https://<your domain>`.
2. `docker compose up -d --build` (or let the workflow below build it for you).
3. Check <https://your.domain/api/status>.

Already have a web server on ports 80 and 443? Run only the game server
(`docker compose up -d --build biplanes`) and point your proxy at `127.0.0.1:8787`, passing
WebSocket upgrades through on `/ws`.

**Backups:** the scoreboard is `biplanes.db` in the `biplanes-data` volume. Copy it with
`docker compose cp biplanes:/data/biplanes.db .` (the server can keep running).

## Connect the game on GitHub Pages

The game finds its server from a `<meta name="biplanes-server">` tag that the build adds when
`BIPLANES_SERVER` is set. Add a repository **variable** `BIPLANES_SERVER` (Settings > Secrets
and variables > Actions > Variables) with the server's address, such as
`https://biplanes.example.com`. The next deploy to Pages (and the release zip) gets an **Online**
button. Without it there's no button, and the game is just as it was.

`?server=https://biplanes.example.com` on the end of any copy of the game's address points it
at a server too.

## Deploy automatically (optional)

`.github/workflows/server.yml` tests the server on every pull request. On `main` it builds the
image and pushes it to `ghcr.io/<owner>/biplanes-2026-server` (tagged `latest`, `v<version>` and
`sha-<commit>`). If these are set, it then deploys it:

| Kind | Name | What |
|---|---|---|
| Variable | `DEPLOY_HOST` | The server's address. Without it, nothing is deployed. |
| Variable | `DEPLOY_USER` | Who to log in as (default `deploy`). They need to be able to run `docker`. |
| Variable | `DEPLOY_PATH` | The folder with `.env` in it (default `biplanes-2026`, in their home). |
| Variable | `DEPLOY_PORT` | The SSH port (default 22). |
| Secret | `DEPLOY_SSH_KEY` | A private key that user accepts (make a new one just for this). |
| Secret | `DEPLOY_KNOWN_HOSTS` | The server's host key line(s): `ssh-keyscan <host>`. |

The deploy copies the compose files across, points `BIPLANES_IMAGE` in `.env` at the image it
just built, pulls it and restarts. The scoreboard volume and the rest of `.env` stay as they are.

Since the game and the server must be the same version, both deploy from the same push to `main`.
A player who catches them mid-update is told to reload (or to try again in a minute).

## Settings

| Variable | Default | What |
|---|---|---|
| `DOMAIN` | `localhost` | Caddy's domain (in `.env`). |
| `ALLOWED_ORIGINS` | any | Pages allowed to open a WebSocket, comma-separated. |
| `BIPLANES_PORT` | `8787` | The game server's port on `127.0.0.1`, for a proxy of your own. |
| `BIPLANES_IMAGE` | built here | A prebuilt image to run instead. |
| `PORT`, `DB_PATH`, `STATIC_DIR` | `8787`, `/data/biplanes.db`, `/app/dist` | Inside the container; for running `server/index.js` by hand. |

## The protocol

JSON over the WebSocket at `/ws`. The game says `hello` (version, a random token kept in the
browser, and a name), then `quick`, `host` or `join`. A match is `start` (mode, seed, which
plane is yours, names), then `f` frames from the server (the tick it has reached, input changes
`[tick, plane, [turn, throttle, fire, alt, cycle]]` and now and then a hash), and `over` at the
end. Players send `in` when their controls change, `desync` to get the server's world (`snap`),
`again` for a rematch and `leave`. The code is in `server/lobby.js` and `src/net/`.
