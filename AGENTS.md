# AGENTS.md

Technical notes for anyone (human or AI agent) working on this repo. Read before changing code.
Plans and priorities live in [PLAN.md](PLAN.md).

## The shape of the code

- Plain modern JavaScript (ES modules), Canvas 2D, Web Audio and the Gamepad API. No framework,
  no game engine and no runtime dependencies. esbuild is the only dev dependency.
- `npm run dev` serves `src/` directly as native ES modules, so there is no build step while
  developing. `npm run build` bundles everything (CSS and JS inlined) into one self-contained
  `dist/index.html`.
- Online play runs on the **Pilot Server**, in `pilot-server/`: one Go program (goja for the
  game's JavaScript simulation, pure-Go SQLite, `coder/websocket`, argon2id). `scripts/build-sim.js`
  bundles `src/net/engine.js` (the simulation's face for the server) into
  `pilot-server/internal/sim/sim.js` and copies the built game into `pilot-server/web/game/`
  (both git-ignored; build them before `go test`). The server runs every match itself. The
  `Dockerfile` builds the game and the server into one image; `docker-compose.yml` adds Caddy.
  How it all fits is in [docs/server.md](docs/server.md).
- The game mounts with `start(container)` in `src/game.js`, which returns `{ stop }`. It creates
  no globals (apart from `window.biplanes` in `src/main.js`, a console handle for tuning) and
  removes its own listeners on `stop()`, so it can be embedded in another page later.

| Path | What |
|---|---|
| `src/config.js` | Every gameplay number, the mode presets (`MODES`: Classic, Animal Mayhem, Mr. Dog Fan Club) and the Advanced Settings sliders in tabs (`TUNING_TABS`; `TUNING` is the flat list) |
| `src/sim/` | The deterministic simulation: `plane.js` (flight model), `world.js` (rules, bullets, balloons), `animals.js` (goats, chickens, chicks, cow), `folk.js` (the Mr. Dog Fan Club characters: Little Sausage, his holes and tunnels, JLP (kind `jayel`), Geordie and his drinks, Sancho and the banner rules; only one about at a time), `club.js` (Geordie's nightclub, its music notes and Data's Left Ear), `pod.js` (Star Wars on VHS: the pod racer), `eagle.js`, `hook.js` (a verlet rope), `feed.js` (chicken feed), `flute.js` (the Poop Flute: charmed animals, their sludge, a slimed pilot's fits), `neck.js` (the Giraffe Neck: its swing, and things knocked away gliding off), `tea.js` (Cup of Earl Grey: spilt tea, mad animals, JLP's cup, the flying cup), `golf.js` (Golf in Cornflakes: golf balls, craters and Little Sausage's holes, the putting green and its dome), `poop.js` (near misses), `poke.js` (the mouse and touch in Auto Pilot mode), `weather.js` (weather spells, lightning, the singer, time of day), `rng.js`, `dmath.js` (sin, cos, atan2, asin, exp and hypot that agree to the last bit everywhere) |
| `src/net/` | Online play: `sync.js` (the online config, inputs as arrays, world snapshots and hashes), `client.js` (the connection, the pilot's name, Pilot Code login and session, and the match: a predicted world played ahead of the server, put right from the server's stream), `peer.js` (the other player's controls straight from them, over WebRTC), `engine.js` (the simulation as the Pilot Server calls it: `globalThis.PilotSim`) |
| `src/ai/pilot.js` | Computer pilot |
| `src/render/` | Canvas renderer (`render.js`), the vector art (`shapes.js`, `critters.js`, `toys.js` for the Poop Flute and the Giraffe Neck, `golfers.js` for Mr. Dog and the spectators, `folk.js` for the Mr. Dog Fan Club characters, `club.js` for the nightclub, the notes, the ear and the pod racer), the sky and weather (`sky.js`) and the end of the game (`finale.js`) |
| `src/audio/synth.js` | Synthesised engines, effects, animal voices, weather beds and the generated storm music |
| `src/audio/voice.js` | Recording Mid-Air Taunt sounds (8 kHz mu-law, 2 seconds at most) and playing them back |
| `src/input/` | Keyboard (its keys can be changed: `settings.controls` holds what differs from `KEY_SETS`), gamepad, touch |
| `src/ui/` | Menus (`menu.js`), the visitor on the title menu, one per mode (`mascot.js`), Advanced settings (`devpanel.js`), DOM helper (`dom.js`) |
| `pilot-server/` | The Pilot Server (Go): `main.go`; `internal/sim` (the embedded simulation in goja, one runtime per match), `internal/store` (SQLite: pilots, sessions, pilot data, lockouts, ports, the match log, ratings and scoreboards), `internal/pilots` (Pilot Codes, sessions, lockouts), `internal/biplanes` (a Biplanes 2026 port: WebSocket `/ws`, `/api/scoreboard`, `/api/status`, the built game; matchmaking and matches), `internal/admin` (ports, the admin page `admin.html`, `/metrics`), `internal/metrics`; tests beside each |
| `scripts/` | Build, dev server, zip, icons, Barbara's SVG for the README, smoke test and screenshots |
| `icons/` | Favicon (inlined by the build), home-screen and manifest icons, drawn from the plane art |
| `test/` | `node:test` tests of the simulation and the computer pilot |

## Rules that will bite you

1. **The simulation is deterministic.** It runs at a fixed 120 Hz (`TICK`) with a seeded RNG.
   Never use `Math.random()`, `Date.now()` or wall-clock time inside `src/sim/` or `src/ai/`;
   use the world's `rng`. Renderer effects and audio may use `Math.random()`.
   Online, the browsers and the server must agree to the last bit, so `src/sim/` uses `M.sin`,
   `M.cos`, `M.atan2`, `M.asin`, `M.exp` and `M.hypot` from `dmath.js`, never `Math.sin` and the
   like, nor `**` (engines differ in the last digit; `+ - * /`, `Math.sqrt`, `abs`, `min`,
   `max`, `floor`, `round` and `sign` are exact everywhere). A test checks. And nothing outside
   `src/sim/` may change the world: the renderer keeps its own state (see `flaps` in render.js).
2. **Every player and the computer drive the same input record**: `{ turn, throttle, fire, alt, cycle }`
   (`alt` uses the tool picked, button B; `cycle` is -1, 0 or 1 to pick the previous or
   next one). The mouse in Auto Pilot mode reaches the simulation as pokes queued on `w.pokes`.
   The computer pilot never touches physics directly; it predicts by stepping a cloned plane.
3. **Planes never mirror mid-flight.** Each plane is drawn one way round for the whole game
   (player 2 mirrored) and flies upside down after half a loop, so the turn controls never swap.
   Only a plane the right way up (facing its home direction) can land.
4. **Modes are presets.** A mode is a function in `src/config.js` that returns a full config
   (`mayhemConfig()` and `clubConfig()` are `classicConfig()` plus their features). New 2026
   features go behind a config flag that is off in Classic, so Classic never changes (Classic also
   keeps its fixed sky). The chosen mode is `settings.mode` (Animal Mayhem's id is still `'se'`, so
   saved settings carry over). A mode's `cast` is what its settings switch on and off: Animal
   Mayhem's `settings.animals`, Mr. Dog Fan Club's `settings.characters`; both share
   `settings.tools`, `settings.dayNight` and `settings.weather`. The characters live in
   `w.animals` as kinds of their own, flagged `folk` in `FOLK_KINDS`; people are tall, so their
   `half` stretches the hit area from feet to head (`animalAt`).
   The simulation decides what happens (where lightning strikes, when it snows); the renderer
   and audio only decide how it looks and sounds, from world events and state.
5. **Gameplay numbers belong in `src/config.js`**, not as constants in the code. Add a slider to
   a tab of `TUNING_TABS` when it's worth tuning by hand.
6. **Settings are saved in `localStorage`**, wrapped in try/catch (it can be unavailable).
7. **Keep the bundle self-contained**: no runtime dependencies, no asset files the game has to
   fetch. Art is drawn in code and sound is synthesised.
8. **Test on narrow screens and touch** too (phones in landscape; portrait shows a rotate prompt).
9. **Online, the world must snapshot.** World state is plain data (`snapshot()` in `src/net/sync.js`
   keeps shared objects shared, and numbers JSON can't hold); no functions or class instances in
   it. Online matches use `onlineConfig(mode, target)`: the mode's preset as it comes, never the
   player's settings or Advanced settings. Change what the server and game say to each other and
   bump `NET_PROTOCOL`. The game and the server must be the same `VERSION` to play.
   The server runs the simulation in goja (bundled to ES2015 by `scripts/build-sim.js`), so
   `src/sim/` and `src/net/sync.js` must stay plain JavaScript that needs no browser APIs; the
   Pilot Server's tests play matches through it and check the hashes against their own copy.

## Repo conventions

- Labels in the game are in Capital Case ("Computer Skill"), with small words like "to" and "and"
  kept small ("How to Play").
- Bump the version (`package.json`, `package-lock.json` and `src/version.js`) at the start of every
  new version, to the one being worked towards. The Pilot Server takes its version from the game's.
- This repo is public. Keep claude.ai links (session or project links) out of files, commit
  messages and PR descriptions.
- `README.md` is partly written by hand by the owner. Change only what's needed to keep it
  accurate, keep its voice, and point out README changes in the PR so they get reviewed.

## Build and test

```sh
npm install
npm test             # simulation and computer pilot tests
npm run build        # dist/index.html
npm run smoke        # build, play headless in Chromium, screenshots in shots/ (needs playwright)
npm run screenshots  # refresh docs/screenshots/ (needs playwright)
npm run gallery      # 10 staged shots of this release in docs/gallery/v<version>/ (needs playwright)
npm run zip          # dist/biplanes-2026-v<version>.zip
npm run icons        # redraw icons/ from the plane art (needs playwright)
npm run server:test  # the Pilot Server's tests (needs Go 1.26): identity, ports, whole matches, admin
npm run server       # the Pilot Server: the game on :8787, the admin page on :8700; add ?server=http://localhost:8787 to npm run dev's URL
docker compose up --build   # the whole stack, Caddy on https://localhost
```

Playwright isn't a dependency: use a global install (`NODE_PATH=$(npm root -g) npm run smoke`)
or install it locally.

## Release checklist

Every push to `main` runs the tests and publishes `dist/` to GitHub Pages
(`.github/workflows/pages.yml`), built with the `PILOT_SERVER` repo variable so the game knows
its server. `.github/workflows/server.yml` tests the server, pushes its image to GHCR and, when the
`DEPLOY_*` settings are there, deploys it over SSH (see docs/server.md). A new `version` in `package.json` also creates a GitHub release
`v<version>` with the zip attached. So, in the release PR:

1. Check `version` in `package.json` and `VERSION` in `src/version.js` (bumped when the version's work began; tests check they match).
2. Run `npm test`, `npm run server:test` and `npm run smoke`.
3. Refresh the screenshots: `npm run screenshots`, then check them and commit `docs/screenshots/`.
   Take the release's gallery too (`npm run gallery`) and commit `docs/gallery/v<version>/`, for the owner to pick README pictures from.
4. Update `README.md`, `PLAN.md` (tick off what shipped) and these notes for anything that changed.
5. **Ask the owner to review `README.md` specifically** before merging, since they edit it themselves.
6. Merge. The workflow deploys to Pages and publishes the release zip.
