# Biplanes 2026

A two-player biplane dogfight for the browser, inspired by the 1989 Commodore Amiga game
*Biplane Duel* by Peter Mason. Little planes fly where they point, until you climb too steeply for
too long: the engine coughs and cuts out, the plane stalls and falls, and you have to point the
nose down, let it pick up speed until the engine catches, and pull up before the ground.

All the art is vector, drawn in code, so it's sharp at any resolution. All the sound is
synthesised with Web Audio (no audio files). The whole game builds to one self-contained HTML
file with no runtime dependencies.

## Play

- **1 player vs computer**, **2 players** on one keyboard, tablet or two gamepads, or
  **watch the computer** fight itself.
- Shoot the other plane down for a point. Crashing into the ground, the hangar or a balloon gives
  your opponent the point. Balloons can be shot out of the sky.

| | Player 1 | Player 2 |
|---|---|---|
| Nose up / down | A / D | ← / → |
| Throttle | W / S | ↑ / ↓ |
| Fire | Space | Enter |
| Pause | Esc | Esc |

Turning follows the plane: the same button always pulls the nose towards the pilot's head.
Planes never mirror mid-flight, so after half a loop you're flying upside down, and the
controls never swap. You can only land the right way up. **Gamepad:** left stick or d-pad left/right turns, right trigger is the
throttle, A or RB fires, Start pauses. **Touch:** nose up and down buttons on the left, throttle slider and
fire on the right. Play in landscape.

## Settings and tuning

Settings (rotation steps or smooth, match length, ceiling, balloons, computer level, volume) are
saved in the browser. Every flight number lives in `src/config.js`; press <kbd>`</kbd> (or add
`?dev` to the URL, or use *Settings → Flight tuning*) to drag sliders while you fly, then
*Copy changes* to get the values as JSON.

## Develop

```sh
npm install
npm run dev        # http://localhost:8080, serves src/ directly, no build step
npm test           # flight model, rules and computer pilot tests (node:test)
npm run build      # dist/index.html, one self-contained file
npm run smoke      # build, play it headless in Chromium, screenshots in shots/ (needs playwright)
```

Pushes to `main` run the tests and publish `dist/` to GitHub Pages
(*Settings → Pages → Source: GitHub Actions*).

## Layout

```
src/config.js       every gameplay number; the Classic preset
src/sim/            deterministic simulation: plane.js (flight model), world.js (rules), rng.js
src/ai/pilot.js     computer pilot (same controls as a person, looks ahead to avoid crashing)
src/render/         canvas renderer and the vector art
src/audio/synth.js  Web Audio engines and effects
src/input/          keyboard, gamepad, touch
src/ui/             menus and the tuning panel
src/game.js         loop and wiring; start(container) returns { stop }
old/                earlier C/C++ attempts, for reference only
```
