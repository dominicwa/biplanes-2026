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
  P[Biplanes 2026 port :8787<br/>WebSocket /ws, scoreboards] -- every input, on the tick it lands --> A
  P -- every input, on the tick it lands --> B
  P --- D[(SQLite<br/>pilot.db)]
  M[Admin page :8700<br/>settings, monitoring, messages] --- D
  M -. starts, stops, changes .-> P
  C[Caddy<br/>HTTPS, wss] --> P
  C -- /admin/ --> M
```

- **One program, many games.** The Pilot Server keeps pilots (reserved names and their data)
  for every game, and runs **game ports**: a copy of a game's online side on an address of its
  own. Today there's one kind, Biplanes 2026, and the first one, `biplanes`, is made on the first
  run. More can be added, turned off and on, and changed from the admin page while it runs;
  each has its own settings, scoreboards and match log.
- **The server runs every match.** It runs the game's own simulation (`src/sim/`, bundled by
  `scripts/build-sim.js` into `pilot-server/internal/sim/sim.js`) in [goja](https://github.com/dop251/goja),
  a JavaScript engine written in Go, one engine per match, at 120 ticks a second. Players only
  send their controls. The server stamps each change with the tick it lands on and sends the
  stream to both players, whose copies of the game play it back a few hundredths of a second
  behind. Nobody can cheat their score, and it costs very little bandwidth.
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
  size and minimums, the pages allowed to connect, whether to serve the game, taunt sounds,
  and a message on the Online screen;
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

Already have a web server on ports 80 and 443? Run only the Pilot Server
(`docker compose up -d --build pilot`) and point your proxy at `127.0.0.1:8787` (passing
WebSocket upgrades through on `/ws`) and, if you want the admin page, `127.0.0.1:8700`. To keep the
admin page off the internet, take the `/admin` lines out of the `Caddyfile` and reach it with
`ssh -L 8700:127.0.0.1:8700 <server>`.

**Backups:** everything is `pilot.db` in the `pilot-data` volume. Copy it with
`docker compose cp pilot:/data/pilot.db .` (the server can keep running).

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

The deploy copies the compose files across, points `PILOT_IMAGE` in `.env` at the image it just
built, pulls it and restarts. The data volume and the rest of `.env` stay as they are.

Since the game and the server must be the same version, both deploy from the same push to `main`.
A player who catches them mid-update is told to reload (or to try again in a minute).

## Settings

In `.env` (see `.env.example`), for Docker Compose:

| Variable | Default | What |
|---|---|---|
| `DOMAIN` | `localhost` | Caddy's domain. |
| `PILOT_ADMIN_PASSWORD` | made up | The admin password (10 or more characters); set, it wins every start. |
| `PILOT_ALLOWED_ORIGINS` | any | Pages allowed to connect, comma-separated: seeds the first port's setting. |
| `PILOT_GAME_PORT`, `PILOT_ADMIN_PORT` | `8787`, `8700` | The ports on `127.0.0.1`, for a proxy of your own. |
| `PILOT_IMAGE` | built here | A prebuilt image to run instead. |

The program itself reads `PILOT_DATA` (the data folder, default `data`), `PILOT_ADMIN_ADDR`
(`:8700`) and `PILOT_BIPLANES_ADDR` (the first port's address, `:8787`). Everything else is on the
admin page.

## The protocol

JSON over the WebSocket at `/ws` (`NET_PROTOCOL` 2). The game says `hello` (version, protocol,
its session if it has one, and a name). `welcome` says whether the name is reserved by this
pilot (`reserved`) or by someone else (`taken`: they can't play under it until they log in).

- Names: `checkName` → `name` (`free`, `reserved` or `yours`); `login` (name and code) → `login`
  (`new`, `ok`, `wrong`, `locked` with `until`, `short`, `noname`; with a `token` to keep);
  `logout`.
- Pilot data: `getData` (scope) → `data`; `setData` (scope, key, JSON value up to 16 KB) → `saved`.
- Matches: `quick`, `host` or `join`, then `start` (mode, seed, which plane is yours, names,
  which are reserved), then `f` frames from the server (the tick it has reached, input changes
  `[tick, plane, [turn, throttle, fire, alt, cycle]]` and now and then a hash), and `over` at the
  end. Players send `in` when their controls change, `desync` to get the server's world
  (`snap`), `again` for a rematch and `leave`.
- `ping` (with the last round trip, for the admin page) → `pong`; `notice` is a message from
  the admin.

`GET /api/scoreboard?period=week|month|all&mode=<mode>&me=<name>` gives a board, and
`/api/status` who's about. The server's side is in `pilot-server/internal/biplanes/`, the
game's in `src/net/`.
