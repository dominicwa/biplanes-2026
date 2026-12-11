# The Pilot Server

Online play (Human vs Human, anywhere), reserved pilot names and the scoreboards run on the
**Pilot Server**: one Go program in `pilot-server/`, with the game's own simulation and the
built game inside it. It runs anywhere Docker does (or as a plain binary): no accounts, no
outside services.

## How it works

```mermaid
flowchart LR
  A[Player 1's browser] -- controls --> P
  B[Player 2's browser] -- controls --> P
  P[Game ports, on one address :8787<br/>WebSocket /ws, scoreboards] -- every input, on the tick it lands --> A
  P -- every input, on the tick it lands --> B
  P --- D[(SQLite<br/>pilot.db)]
  M[Admin page :8700<br/>settings, monitoring, messages] --- D
  M -. starts, stops, changes .-> P
  C[Caddy or nginx<br/>HTTPS, wss] --> P
  C -- /admin/ --> M
```

- **One program, many games.** The Pilot Server keeps pilots (reserved names and their data)
  for every game, and runs **game ports**: copies of a game's online side. Today there's one
  kind, Biplanes 2026, and the first one, `biplanes`, is made on the first run. More can be
  added, turned off and on, and changed from the admin page while it runs; each has its own
  settings, scoreboards and match log.
- **One address for every port** (`:8787`), so the web server in front needs one rule however
  many ports there are. A request goes to the port whose **Domains** setting has its domain
  (`biplanes-2.example.com`), else to `/play/<port id>/` (`https://example.com/play/biplanes-2/`).
  The front page (`/`) is a grid of the running games to pick from (a port's **On the games
  page** setting hides it), and the rest (`/ws`, `/api/...`) goes to the default port
  (`biplanes`), so a copy of the game elsewhere, like GitHub Pages, can point at the shared
  address itself. The game a port serves connects back the same way. A
  port can have an address of its own too, but doesn't need one.
- **The server runs every match.** It runs the game's own simulation (`src/sim/`, bundled by
  `scripts/build-sim.js` into `pilot-server/internal/sim/sim.js`) in [goja](https://github.com/dop251/goja),
  a JavaScript engine written in Go, one engine per match, at 120 ticks a second. Players only
  send their controls, and the server sends the stream of everyone's controls, each on the tick
  it landed, to both players. Nobody can cheat their score, and it costs very little bandwidth.
- **No waiting for the server.** Each player's game plays a little ahead of the server, by about
  the trip there and back, so their own plane answers the controls at once. It sends each change
  stamped with the tick it went in on; the server takes it on that tick (or the next one, if it
  came late) and says how early it came, so the game knows how far ahead to play. The other
  plane is guessed to go on doing what it last did. When the server's word for a tick differs
  from the guess, the game starts again from the server's world and plays the ticks since then
  once more (it's cheap: about 0.02 ms a tick on a laptop). This is "prediction with rollback".
  A plane put right glides into place over about a tenth of a second instead of jumping. Each
  player's own controls wait a little before they take effect (a third of how late the other
  player's would come, 1 to 8 ticks), so both games guess less far ahead (`NET_SMOOTH` and
  `INPUT_DELAY` in `src/net/client.js`). Balloon pops and scores are shown only once the server
  has confirmed them, so nothing pops and comes back; the port's **Show balloon pops and scores
  only once the server confirms them** setting turns that off, to show them as soon as they're
  guessed.
- **Peer to peer, for speed only.** The two players also send each other their controls
  directly, over a WebRTC data channel (`src/net/peer.js`), so the other plane's controls arrive
  after the trip between them rather than through the server. Two players near each other and
  far from the server gain the most. The server still runs the match and has the last word:
  what comes directly is only an early copy, put right like any other guess if it differs.
  The handshake goes through the server (`rtc` messages). A STUN server helps players behind
  home routers find each other: by default a public one (`stun:stun.l.google.com:19302`), in
  the port's **STUN or TURN servers** setting. It's optional. Empty, nothing outside the Pilot
  Server is ever contacted: players on the same network still link directly, and everyone
  else plays through the server, as before. Where players can't connect directly, for any
  reason, play just goes through the server. The game
  shows a connection meter (bars, the ping to the server and, when linked, to the other pilot).
- **Staying in step.** Both copies must match the server exactly, so the simulation does its
  maths with `src/sim/dmath.js` (JavaScript engines disagree in the last digit of `Math.sin` and
  friends). Every second the server sends a hash of its world. If a player's world ever drifts,
  it asks for the server's whole world and carries on from that. The port tests play matches
  through the server and check every hash.
- **Pilots.** A name is free to use until someone reserves it with a **Pilot Code** (4 or more
  characters). The code is stored only as an argon2id hash. Get it right and the browser keeps a
  session, so it's remembered next time. There's no email and no recovery: a forgotten code
  means a lost name. Guessing is slowed right down: 5 wrong codes for a name lock it for 15
  minutes, doubling each time (up to a day); 20 wrong codes from one address lock that address
  for an hour. Pilots can keep data on the server, for every game (`pilot`) or for one
  (`biplanes-2026`): settings, taunts, and later achievements and friends.
- **Scoreboards.** Only matches with at least one reserved name count. **This Week** (from Monday,
  UTC, and the one shown first) and **This Month** start afresh each period, so newer pilots
  get a look in. They rank by wins, then win rate, then points, among pilots with at least 3
  matches in the period. **All Time** ranks by an Elo rating (everyone starts at 1000; beating a
  stronger pilot gains more) among pilots with at least 5 matches. Every match is logged with
  both pilots' stats (kills, balloons, cows, eagle time and the rest the end of the game awards come from), for detailed stats later. Those minimums
  and the board size are settings.
- **Caddy** sits in front for HTTPS and secure WebSockets, and fetches its own certificates.

## The admin page

At `/admin/` behind Caddy (or `http://127.0.0.1:8700/` on the machine). It shows and changes, at
once and without a restart:

- the server: uptime, CPU, memory, goroutines;
- each port: pilots online, waiting and playing, the matches and pilots right now, and what
  to watch as it grows: **tick ms** (average, p95, worst: the cost of one simulation step),
  **matches per core** (what one core could run at that cost), **most ticks behind** (a match
  falling behind real time means the machine is too busy), lag, resyncs, dropped players and
  errors;
- each port's settings: Quick Match length, most matches and pilots at once, the scoreboard's
  size and minimums, the pages allowed to connect, its domains, whether to serve the game, taunt sounds,
  peer to peer and its STUN or TURN servers (optional; a TURN one as `turn:host:port user
  password`), whether balloon pops and scores wait for the server, and a message on the Online
  screen;
- a message to everyone connected, shown over the game;
- identity: reserved names, logins and wrong codes, and the lockouts (with a Clear button);
- new ports, and turning ports off and on;
- the admin password, and each port's console password (for the game's coming `?admin`
  console).

The password comes from `PILOT_ADMIN_PASSWORD`, or is made up on the first run and printed in the
log (`docker compose logs pilot`). Wrong passwords lock an address out for a while.

**Prometheus** can scrape `/metrics` on the admin address (open from the machine itself and
private networks; through Caddy it needs the admin login): the same numbers, per port.

## Try it on your own machine

With Go 1.26 and Node 22.13 or later:

```sh
npm install
npm run server          # builds the game and the simulation, then runs the Pilot Server
```

The game is at <http://localhost:8787/> (open it in two windows and choose **Online**) and the
admin page at <http://localhost:8700/> (the password is in the log). Data goes in
`pilot-server/data/`. While working on the game, `npm run dev` and
<http://localhost:8080/?server=http://localhost:8787> use the server with the unbuilt game.
`npm run server:test` runs the server's tests.

With Docker, the whole stack (Caddy on <https://localhost>, with a certificate your browser won't
know):

```sh
cp .env.example .env
docker compose up --build
```

## Put it on a server

Any Linux machine with Docker and the compose plugin, and a domain name pointing at it.

1. Copy `docker-compose.yml`, `Caddyfile` and `.env.example` into a folder on the server (or
   clone the repo), then `cp .env.example .env` and set `DOMAIN` and `PILOT_ADMIN_PASSWORD`.
   Set `PILOT_ALLOWED_ORIGINS` to the pages allowed to connect, for example
   `https://<you>.github.io,https://<your domain>`.
2. `docker compose up -d --build` (or let the workflow below build it for you).
3. Check <https://your.domain/api/status> and <https://your.domain/admin/>.

To keep the admin page off the internet, take the `/admin` lines out of the `Caddyfile` and
reach it with `ssh -L 8700:127.0.0.1:8700 <server>`.

### Behind nginx (or another web server you already have)

Take `COMPOSE_PROFILES=caddy` out of `.env`, so only the Pilot Server runs, on `127.0.0.1:8787`
(every game port) and `127.0.0.1:8700` (the admin page). Then one `server` block, with HTTPS as
you do it already (certbot, say):

```nginx
# in the http block, once: WebSocket upgrades
map $http_upgrade $connection_upgrade { default upgrade; '' close; }

server {
    listen 443 ssl;
    http2 on;
    server_name biplanes.example.com;
    # ssl_certificate ... (certbot fills these in)

    location /admin/ {
        proxy_pass http://127.0.0.1:8700/;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $remote_addr;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
    location = /admin { return 301 /admin/; }

    # every game port: the game, its WebSocket and its scoreboards
    location / {
        proxy_pass http://127.0.0.1:8787;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection $connection_upgrade;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $remote_addr;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_read_timeout 60s;
    }
}
```

**Under a path instead** (beside other services on one domain): the trailing slashes strip
the path, and the game, its WebSocket and the admin page all work under it. Set
`PILOT_SERVER` to `https://example.com/pilot/`.

```nginx
location /pilot/ {
    proxy_pass http://127.0.0.1:8787/;
    proxy_http_version 1.1;
    proxy_set_header Upgrade $http_upgrade;
    proxy_set_header Connection $connection_upgrade;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-For $remote_addr;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_read_timeout 60s;
}
location /pilot-admin/ {
    proxy_pass http://127.0.0.1:8700/;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-For $remote_addr;
    proxy_set_header X-Forwarded-Proto $scheme;
}
```

**nginx in a container of its own** (on the same machine): `127.0.0.1` there is the nginx
container, so put the Pilot Server on nginx's Docker network and proxy to it by name. Next to
`.env`, a `docker-compose.override.yml` (Compose reads it by itself, and the deploy leaves it
alone):

```yaml
services:
  pilot:
    networks: [default, proxy]
networks:
  proxy:
    external: true
    name: <nginx's network>   # docker inspect <nginx container> shows it
```

Then `docker compose up -d`, and `proxy_pass http://pilot-server-pilot-1:8787/;` (and `:8700/`
for the admin page) in nginx.

A new port then works at once at `https://biplanes.example.com/play/<id>/`, with no change to
nginx. To give one a domain of its own, add the domain to that `server_name` (and its
certificate) and to the port's **Domains** setting. `X-Forwarded-For` matters: the lockouts
count wrong codes by the player's address, which the server reads from it (only when the
request comes from the machine itself or a private network).

**Backups:** everything is `pilot.db` in the `pilot-data` volume. Copy it with
`docker compose cp pilot:/data/pilot.db .` (the server can keep running).

## Connect the game on GitHub Pages

The game finds its server from a `<meta name="biplanes-server">` tag that the build adds when
`PILOT_SERVER` is set. Add a repository **variable** `PILOT_SERVER` (Settings > Secrets
and variables > Actions > Variables) with the server's address, such as
`https://biplanes.example.com`. The next deploy to Pages (and the release zip) gets an **Online**
button. Without it there's no button, and the game is just as it was.

`?server=https://biplanes.example.com` on the end of any copy of the game's address points it
at a server too.

## Deploy automatically (optional)

`.github/workflows/server.yml` tests the server on every pull request. On `main` it builds the
image and pushes it to `ghcr.io/<owner>/pilot-server` (tagged `latest`, `v<version>` and
`sha-<commit>`). If these are set, it then deploys it:

| Kind | Name | What |
|---|---|---|
| Variable | `DEPLOY_HOST` | The server's address. Without it, nothing is deployed. |
| Variable | `DEPLOY_USER` | Who to log in as (default `deploy`). They need to be able to run `docker`. |
| Variable | `DEPLOY_PATH` | The folder with `.env` in it (default `pilot-server`, in their home). |
| Variable | `DEPLOY_PORT` | The SSH port (default 22). |
| Secret | `DEPLOY_SSH_KEY` | A private key that user accepts (make a new one just for this). |
| Secret | `DEPLOY_KNOWN_HOSTS` | The server's host key line(s): `ssh-keyscan <host>`. |

To try a branch on the server before merging it, run the workflow by hand: Actions > Pilot
Server > Run workflow, and pick the branch. That builds and deploys only an image tagged
`sha-<commit>`; nothing is released, and the game on GitHub Pages stays as it is.

Make `.env` in that folder first (from `.env.example`); the deploy stops without one. It copies
the compose files across, points `PILOT_IMAGE` in `.env` at the image it just built, pulls it and
restarts. The data volume and the rest of `.env` stay as they are.

Since the game and the server must be the same version, both deploy from the same push to `main`.
A player who catches them mid-update is told to reload (or to try again in a minute).

## Settings

In `.env` (see `.env.example`), for Docker Compose:

| Variable | Default | What |
|---|---|---|
| `DOMAIN` | `localhost` | Caddy's domain. |
| `PILOT_ADMIN_PASSWORD` | made up | The admin password (10 or more characters); set, it wins every start. |
| `PILOT_ALLOWED_ORIGINS` | any | Pages allowed to connect, comma-separated: seeds the first port's setting. |
| `COMPOSE_PROFILES` | `caddy` | Runs Caddy. Leave it out when another web server is in front. |
| `PILOT_BIND` | `127.0.0.1` | The address the ports are on. A web server on another machine needs this one's private address. |
| `PILOT_GAME_PORT`, `PILOT_ADMIN_PORT` | `8787`, `8700` | The ports on `127.0.0.1`, for a proxy of your own. |
| `PILOT_IMAGE` | built here | A prebuilt image to run instead. |

The program itself reads `PILOT_DATA` (the data folder, default `data`), `PILOT_ADMIN_ADDR`
(`:8700`), `PILOT_ADDR` (the shared address of every port, `:8787`) and `PILOT_DEFAULT_PORT`
(`biplanes`). Everything else is on the admin page.

## The protocol

JSON over the WebSocket at `/ws` (`NET_PROTOCOL` 2). The game says `hello` (version, protocol,
its session if it has one, and a name). `welcome` says whether the name is reserved by this
pilot (`reserved`) or by someone else (`taken`: they can't play under it until they log in).

- Names: `checkName` → `name` (`free`, `reserved` or `yours`); `login` (name and code) → `login`
  (`new`, `ok`, `wrong`, `locked` with `until`, `short`, `noname`; with a `token` to keep);
  `logout`.
- Pilot data: `getData` (scope) → `data`; `setData` (scope, key, JSON value up to 24 KB) → `saved`.
  Biplanes 2026 keeps `taunts` (up to 3, 20 characters each), `sound1`..`sound3` (base64, 8 kHz
  mono mu-law, 2 seconds at most) and `controls` (the keys).
- Mid-Air Taunts: `taunt` (n, 0 to 2) in a match → `taunt` to both pilots (slot, n, text, and the
  sound unless the port's **Taunt sounds** setting is off); one every 2 seconds at most. `start`
  carries both pilots' taunt words.
- Matches: `quick`, `host` or `join`, then `start` (mode, seed, which plane is yours, names,
  which are reserved, `p2p`: the ICE servers when peer to peer is on (maybe none), else null,
  and `confirm`: whether pops and scores wait for the server), then `f` frames from the server (the tick it has reached, input changes
  `[tick, plane, [turn, throttle, fire, alt, cycle]]`, now and then a hash, and `e`: how many
  ticks early each pilot's last input came, below 0 if late), and `over` at the end. Players
  send `in` (controls `i`, and `k`, the tick they're meant for) when their controls change, `desync` to get the server's world
  (`snap`), `rtc` (a WebRTC offer, answer or candidate, passed on to the other player of the
  match: 64 at most, 8 KB each), `again` for a rematch and `leave`.
- `ping` (with the last round trip, for the admin page) → `pong`; `notice` is a message from
  the admin.

`GET /api/scoreboard?period=week|month|all&mode=<mode>&me=<name>` gives a board, and
`/api/status` who's about. The server's side is in `pilot-server/internal/biplanes/`, the
game's in `src/net/`.
