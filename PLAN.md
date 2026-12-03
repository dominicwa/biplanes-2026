# Plan

What we're working on now, what comes next, and ideas for later. Move items between the lists
as plans change, and tick them off when they ship.

## Current

**v0.1.0: Classic mode** (released, live on GitHub Pages)

- [x] Flight model: rotation steps, analog throttle, climb strain, engine cut-out, stall, dive to restart
- [x] Dogfight rules: single-shot guns, one-hit kills, hangar, balloons, clouds, scores, no ceiling, screen wrap
- [x] Computer pilot (easy, normal, hard)
- [x] Vector art and synthesised sound
- [x] Keyboard, gamepad and touch controls; mobile layout
- [x] Menus, settings and the tuning panel

## Next

**v0.2.0**

- [x] Settings menu tweaks
  - [x] "Match" moved to the top and relabelled "Game length", with "Endless" last in the list (still the default)
  - [x] "Computer pilot" moved second and relabelled "Computer skill"
  - [x] "Flight tuning" button relabelled "Advanced...", and the window titled "Advanced settings"
  - [x] "Rotation" removed from Settings; it lives in Advanced settings as `rotationSteps`
- [x] Advanced settings: "Copy changes" replaced by "Export...", plus "Import..."
- [x] Advanced settings window can be dragged around (on screens with a mouse)
- [x] A .zip release whenever a new version is published
- [x] Screenshots in the repo, with one in the README above the Reviews heading
- [x] Polish
  - [x] Controls screen is just the table, with gamepad and touch columns when they're there
  - [x] "Computer skill" first, "Game length" second (default First to 10)
  - [x] No red buttons, just the highlight state
  - [x] Biplane home-screen icon and favicon
  - [x] Version shown on the title screen
  - [x] Touch turn buttons are ← / → arrows

## Backlog

- Mix file support
- **2026 mode**
  - More players
  - More weapons (machine guns, maybe lasers for a "3099" mode), bullets that drop with gravity
  - Power-ups
  - Environmental challenges
  - Different planes with different attributes
  - New art and sounds
  - Online lobby and simple matchmaking
