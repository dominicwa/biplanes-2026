# Online Play

Online play (Human vs Human, anywhere), players' accounts and the scoreboards run on the
**Pilot Server**, a separate project: one Go program that runs games given to it as packages.
This page is the game's side: how a match works, the package, and pointing a copy of the game
at a server. How to run and deploy the server is in its own repo.

## How a match works

- **The server runs every match.** It runs the game's own simulation (`src/sim/`, bundled by
  `scripts/package.js` into the package's `sim.js`) in [goja](https://github.com/dop251/goja),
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
  it asks for the server's whole world and carries on from that. The Pilot Server's tests play
  matches of this game through it and check every hash.
- **Pilots.** Players log in, and register, on the server's **Pilot Arcade**, not in the game.
  When they launch the game from it, the page carries who they are: `<meta name="pilot-player">`
  (their name) and `<meta name="pilot-token">` (their session), which the game sends in its
  `hello` (`findPlayer` in `src/net/client.js`). Anyone else is a **guest**: they can play online
  too, as `Guest`, but nothing is kept for them (no scoreboards, no Pilot Settings), and the
  Online screen points them to the arcade to log in. Logged in, pilots can keep data on the
  server, for every game (`pilot`) or for one (`biplanes-2026`): settings, taunts, and later
  achievements and friends, up to what the server lets each player keep.
- **Scoreboards.** Only matches with at least one logged-in pilot count. **This Week** (from Monday,
  UTC, and the one shown first) and **This Month** start afresh each period, so newer pilots
  get a look in. They rank by wins, then win rate, then points, among pilots with at least 3
  matches in the period. **All Time** ranks by an Elo rating (everyone starts at 1000; beating a
  stronger pilot gains more) among pilots with at least 5 matches. Every match is logged with
  both pilots' stats (kills, balloons, cows, eagle time and the rest the end of the game awards come from), for detailed stats later. Those minimums
  and the board size are settings.

## The package

`npm run package` builds the game for a Pilot Server: unpacked in `dist/games/biplanes-2026/<version>/`
(point a server's `PILOT_GAMES` at `dist/games` to try it) and zipped as
`dist/biplanes-2026-<version>.pilot.zip`, which every release has attached. A server installs it
from that address on its admin page, or with `PILOT_INSTALL`.

```
manifest.json   kind biplanes-2026, title, version, NET_PROTOCOL, the <meta> it gets (biplanes-server),
                and its labels (Pilots Online, Matches in the Air) for the server's pages
sim.js          src/net/engine.js and the simulation, bundled for goja (ES2015): globalThis.PilotSim
web/            the built game (index.html, the web manifest and icons), which a server can serve
```

A player's game and the port it reaches must be the same version, so a new release needs its
package installed on the server; a player with an older copy is told to reload.

## Where online play is

Only in the copy of the game a Pilot Server serves. The server puts a
`<meta name="biplanes-server">` tag in the page it serves, and the game finds the server from
it. Every other copy (GitHub Pages, the release zip, `npm run build`) has no tag, so it has no
**Online** button and is local play only. `npm run build` also leaves the online code out: it
swaps `src/net/online.js`, everything the game uses for online play, for `src/net/offline.js`,
the same names doing nothing. `npm run package` builds the game with it.

For development, `?server=http://localhost:8787` on the address of a page served from this
machine (`localhost` or `127.0.0.1`, as with `npm run dev`) points it at a server.

The server's page carries the port's other settings for the game in `<meta>` tags too, read by
`src/net/page.js` (`offline.js` has its stand-in):

- `pilot-exit`: where **Exit Game** on the title menu goes, relative to the page (`../../`, the
  Pilot Arcade). It's only there when the player came from the Pilot Arcade and the port shows
  Exit Game, so there's no Exit Game anywhere else.
- `pilot-screen`: `fill` (the whole window), or a fixed shape (`16:10`, `4:3`, `16:9`, `21:9`).
  A game played here is as wide as the window, or that shape (`widthFor` in config.js: 320 to
  480 across, 200 high).
  Online both players need the same play area, so the server picks its width from the port's
  shape (fill plays 16:9) and sends it as `width` in its start message; the game makes its match
  that wide (`onlineConfig`), and a window of another shape shows sky and ground around it. A
  server that sends none plays 320, the original.
- `pilot-frame`, `pilot-frame-colours`, `pilot-frame-image`: what goes around a fixed shape
  (`src/render/frame.js`): `barn`, `arcade`, `window` or `handheld`, drawn in code, or `colour`,
  `gradient` or `image`.

With no tags (every other copy) the game fills the window, unless the player picks a shape and a frame in Settings (Screen and Around It), which a served copy doesn't show.

## The protocol

JSON over the WebSocket at `/ws` (`NET_PROTOCOL` 3). The game says `hello` (version, protocol,
and for a logged-in pilot the token and name from the page; a guest sends neither). `welcome`
says whether it's a logged-in pilot (`reserved`) and the name they play under (`Guest` for a
guest). A token the server no longer knows (they logged out on the arcade since) makes them a
guest. The server still answers the `checkName`, `login` and `logout` messages older versions of
the game sent; this one doesn't send them.

- Pilot data: `getData` (scope) → `data`; `setData` (scope, key, JSON value up to 24 KB) → `saved`,
  or `error` with code `full` when the pilot keeps as much as the server allows.
  Biplanes 2026 keeps `taunts` (up to 3, 20 characters each), `sound1`..`sound3` (base64, 8 kHz
  mono mu-law, 2 seconds at most) and `controls` (the keys).
- Mid-Air Taunts: `taunt` (n, 0 to 2) in a match → `taunt` to both pilots (slot, n, text, and the
  sound unless the port's **Taunt sounds** setting is off); one every 2 seconds at most. `start`
  carries both pilots' taunt words.
- Matches: `quick`, `host` or `join`, then `start` (mode, seed, which plane is yours, names,
  which are logged in (`reserved`), `p2p`: the ICE servers when peer to peer is on (maybe none), else null,
  and `confirm`: whether pops and scores wait for the server), then `f` frames from the server (the tick it has reached, input changes
  `[tick, plane, [turn, throttle, fire, alt, cycle]]`, now and then a hash, and `e`: how many
  ticks early each pilot's last input came, below 0 if late), and `over` at the end. Players
  send `in` (controls `i`, and `k`, the tick they're meant for) when their controls change, `desync` to get the server's world
  (`snap`), `rtc` (a WebRTC offer, answer or candidate, passed on to the other player of the
  match: 64 at most, 8 KB each), `again` for a rematch and `leave`.
- `ping` (with the last round trip, for the admin page) → `pong`; `notice` is a message from
  the admin.

`GET /api/scoreboard?period=week|month|all&mode=<mode>&me=<name>` gives a board, and
`/api/status` who's about. The game's side is in `src/net/`.
