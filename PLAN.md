# Plan

What we're working on now, what comes next, and ideas for later. Move items between the lists
as plans change, and tick them off when they ship.

## Current

**v0.10.0: logged in on the Pilot Arcade**

- [x] Players log in (and register) on the Pilot Arcade, not in the game: the game reads who's playing from the page the arcade launches (`pilot-player`, `pilot-token`) and uses that for online play, the scoreboards and Pilot Settings
- [x] Guests play online too (as Guest), with nothing kept; the Online screen points them to the arcade to log in
- [x] The Pilot Name and Pilot Code fields are gone from the Online screen
- [x] No "null" on the scoreboards (checked with and without recent matches)

**v0.9.1: online play only where the server is**

- [x] The copy on GitHub Pages (and the release zip) is local play only, with the online code left out (12 KB smaller); online play is in the copy a Pilot Server serves, and `PILOT_SERVER` is gone
- [ ] Pilot Server UI improvements
- [ ] A few other test games

**Then**

- A defaults file of rules and texts (the visitors' thought bubbles too) that the server can override
- An admin console in the game (`?admin`), with the port's console password: the same settings as the admin page, apart from server-only ones

## Next

- Computer pilot uses the toy box
- Penguins in the snow
- Online: spectators

## Done

**v0.9.0: the Pilot Server on its own** (released)

- [x] The Pilot Server moved to a repo of its own (private for now), loading each game as a package (its simulation, its web build and a manifest), so ports can run different versions and new games don't need a server release
- [x] `npm run package` builds this game's package; every release has it attached

**v0.8.0: Online without the wait** (released)

- [x] Prediction with rollback: your own plane answers the controls at once instead of after the trip to the server; the other plane is guessed and put right when its controls arrive
- [x] The server takes each input on the tick the player meant, and tells them how early it came, so the game knows how far ahead to play
- [x] Smoothing: a plane put right glides into place; our own controls wait a little (more on a slow line); balloon pops and scores wait for the server (an admin setting)
- [x] Peer to peer: the players also send each other their controls over WebRTC, the server still referees (admin switch; STUN or TURN servers optional, a public STUN server by default)
- [x] A connection meter in online play and on the Online screen: bars, the ping to the server and to the other pilot

**v0.7.0: Pilot Settings** (released)

- [x] Pilot Settings, for a reserved name: up to 3 Mid-Air Taunts (20 characters, and a recorded sound of up to 2 seconds) said over your plane in online matches, with the admin's switch for the sounds
- [x] Controls: every key can be changed (Settings > Controls), kept on the device and, for a reserved name, with the pilot

**v0.6.0: the Pilot Server** (released)

- [x] The Pilot Server: one Go program (`pilot-server/`) in place of the Node server, with the game's own simulation inside it (goja) and the built game; one small Docker image
  - [x] Game ports: copies of a game on addresses of their own, each with its own settings, scoreboards and match log; Biplanes 2026 is the first kind
  - [x] An admin page: turn ports off and on, add them, change their settings at once, message everyone playing, clear lockouts, change passwords
  - [x] Monitoring: CPU, memory, the cost of a simulation tick, matches per core, ticks behind, lag, resyncs, drops and errors, on the admin page and for Prometheus (`/metrics`)
- [x] Pilots: reserve a Pilot Name with a Pilot Code (4 or more characters, kept as an argon2id hash); no email, no recovery
  - [x] The Online screen checks a name as it's typed (free, reserved, or yours) and remembers the login on this device
  - [x] Brute force guarding: 5 wrong codes lock a name for 15 minutes, doubling each time; 20 from one address lock it for an hour
  - [x] Pilot data on the server, for every game or one: ready for settings, taunts, achievements and friends
- [x] Scoreboards per port, only for matches with a reserved name: This Week (shown first) and This Month by wins (3 matches to appear), All Time by an Elo rating (5 matches); every match logged with both pilots' stats
- [x] A message from the admin over the game, and a message on the Online screen
- [x] A games page at the front of the server: the running games in a grid
- [x] Set up the server on the VPS and the repo variables and secrets (see the Pilot Server's README)

**v0.5.0: Online** (released)

- [x] A server of our own, all in this repo and portable: one Docker container (Node, WebSockets, SQLite in WAL mode) with Caddy in front for HTTPS; `docker compose up --build` anywhere
- [x] Online play, Human vs Human: the server runs every match; players send their controls and play the server's stream back
  - [x] Quick Match: the next pilot waiting in the same mode
  - [x] Private match: host one and give a friend a four-letter code (Game Length 5, 10 or 15)
  - [x] Pilot names; the names on the scoreboard, the mode tag and the end of the game
  - [x] Rematch after the game; leaving early is a walkover
  - [x] The simulation's maths is the same in every browser (dmath.js); a hash every second, and the server's world if a player drifts
- [x] Scoreboard: wins, losses and the latest matches, per mode or all, by pilot name
- [x] GitHub Actions (optional): test the server, build the image to GHCR, deploy over SSH
- [x] The game on GitHub Pages connects to the server named in the `PILOT_SERVER` repo variable

**v0.4.0: the Toy Box** (released)

- [x] "Secondary Weapons" become the "Toy Box" everywhere (first the "Toolbox")
- [x] Toy: Cup of Earl Grey
  - [x] A melody that sounds incredibly British, and sipping sounds
  - [x] 10% more top speed for 5 seconds while the pilot sips, but the controls wobble a little
  - [x] Hot tea spills from the cockpit: it scalds the other pilot (a scream, and very wobbly controls for 3 seconds)
  - [x] Tea on an animal burns its skin red for good: it goes mad, attacks the other animals (now and then killing one), then looks out at you, waves a British flag, salutes and falls over dead
  - [x] After 5 seconds the cup and saucer are thrown out in a random direction; hit the other plane and it's sliced through and falls in pieces
  - [x] Achievement: Slice of Cup and Saucer (Sliced # Planes to Pieces)
- [x] Toy: Golf in Cornflakes
  - [x] Sprays hundreds of little yellow cornflakes forwards, curving down a little and jostling
  - [x] Now and then a golf ball flies out too: little damage, but an animal it hits goes dizzy for a while
  - [x] A golf ball in an eagle's crater: a flag and a hole pop up on a putting green, spectators wander on, Mr. Dog (a golfer with a dog's face, a black suit and sunglasses) flies in from the sky, pushes everything out of his way, lands and putts, the crowd claps and they all walk off. 5 points
  - [x] An almost invisible dome keeps everyone out while that goes on
- [x] The game mode's name at the top of every screen but the title, inside the game area (menus sit below it)
- [x] The visitor on the title screen belongs to the mode, and changes with it (a pilot with a parachute in Classic)
- [x] 2026 Special Edition becomes Animal Mayhem (with the hook and chicken feed)
- [x] A third mode, Mr. Dog Fan Club: Characters instead of Animals, with the tea and golf toys
  - [x] Little Sausage: scared, inches and rolls, dives out of the way of planes, digs a hole where he lands (one at a time), hides, burrows tunnels. A golf ball in his hole brings on Mr. Dog
  - [x] JLP (was Jay El): beams down (a tiny flash in the sky), scans with his instrument, shakes his head, facepalms; catches falling tea in his own cup for a point
  - [x] Geordie Clubber: staggers about between dances, drinks cans, gets angry and throws them at planes, stumbles over and is sick before he goes home
  - [x] Wherever he dances, a nightclub: a crowd, bouncers, a DJ, lights, a mirror ball and lasers, and music notes floating up
  - [x] Sancho: struts to guitar chords, shrugs, offers, asks "Are you Sancho?", and plays a Spanish-sounding tune on the guitar on his back; shoot him and you are Sancho (a banner for 5 seconds, 3 points)
  - [x] Only one character about at a time
  - [x] Title-screen thoughts for Little Sausage and JLP (and Mr. Dog)
  - [x] Toy: Data's Left Ear, strapped to the plane, catches the nightclub's music; fill it for 5 points (award: All Ears)
  - [x] Toy: Star Wars on VHS turns the plane into a pod racer for 6 seconds: very fast, turns badly (award: Be Kind, Rewind)
- [x] Two more toys for Animal Mayhem
  - [x] Poop Flute: a mesmerising tune charms the animals you pass; they turn their bums up at the other plane and blast it with sludge (a river from a giant chicken), which sticks for 10 seconds while the pilot coughs, splutters and is sick (award: Brown Symphony)
  - [x] Giraffe Neck: swings round out of the cockpit when the other plane comes close and knocks anything a long way, without breaking it (award: Rubberneck)
- [x] Cornflakes do things: sprayed into the front of the other plane they clog its engine for a while; they stick to the characters, who shake them off; they push balloons (and a golf ball pops one)
- [x] Fix: Sancho (and JLP and Geordie) can be shot anywhere on them, not just in the middle

**v0.3.0: 2026 Special Edition** (released)

- [x] Mode carousel under the title (Classic, 2026 Special Edition); the whole game switches with it
- [x] Goats: they prance onto the runways and bleat. Shoot one for a point; hit one on the runway and you both explode, and you lose a point
- [x] More animals
  - [x] Barn chickens from the hangar: cluck, peck, panic and flap; goats butt them away; the odd chick
  - [x] A big cow: moos, drags her udders squirting milk, chews while looking out at you, unimpressed
  - [x] A mighty eagle: a fanfare and a screech, long glides; gets close and it hovers, cries and bursts with light that burns everything near
  - [x] The mighty eagle sits up and looks about before its blast, then squawks and nose dives into the ground: the screen shudders, the ground cracks and everything near is wiped out
  - [x] Three hits bring the eagle down, feathers flying: 3 points, or 5 in its dive
  - [x] Settings: picture tiles of the animals to switch on and off (Frolicking Goats, Chicken Nuggets, Cows with Udders, Mighty Eagles), in a 2026 SE column of their own, with a glimpse of the singer
- [x] Secondary weapon on B, chosen in settings with picture tiles
  - [x] The hook: a bendy rope that pays all the way out with one press and swings with gravity, air, wind and loops; press again to reel in
  - [x] Snags the other plane and drags it about; scoops up animals and flings them screaming; fast landings splat; hook the eagle and it whirls you round
  - [x] Chicken feed: chickens gobble it and grow up to 10x, fight over it, and the biggest eats the rest; on the other plane, chickens grab on and drag it down
- [x] Menus: left and right move between buttons, and the mode arrows can be selected
- [x] Title screen: a random animal wanders on top of the menu, thinking out loud (and sometimes falls off and splats); One Player, Two Players and Auto Pilot, with small subtitles; How to Play (controls and rules) and Settings
- [x] 2026 SE title screen starts in the middle of things: animals about and rain or snow
- [x] The mode's name at the top of the screen while playing
- [x] Settings: Capital Case labels; equal columns; secondary weapons switched on and off like the animals
- [x] Secondary weapons: B uses the one picked, Q/R, [ and ], LB/RB or the touch arrows change it; its picture is by the score
- [x] Touch buttons bigger; the weapon button shows the weapon, with arrows either side
- [x] Auto Pilot: the mouse pokes things. Planes cut out, balloons roar off for good, cows drop their milk and run, goats dance, chickens become nuggets, the eagle drops an egg, the sun or moon hurries the day on, and the sky gives you a hook
- [x] Balloon burners flare now and then (2026 SE)
- [x] The end of the game: everything explodes in colour, a giant biplane fills the screen with smoke, a giant eagle blows it away to show the scoreboard (trophy, score, a graph of the score, up to four ribbon-badge special achievements); End Game in the pause menu
- [x] Near misses scare the poop out of animals (sized by the animal and how close the miss was; snow-capped and steaming in winter)
- [x] The hook can scoop up Barbara's fallen head
- [x] Barbara in the README
- [x] Day and night: the sun sets behind the hills, stars twinkle, the moon rises
- [x] Weather on a random rotation: rain, storms (dark clouds that hide planes, thunder, lightning that burns what it hits) and snow that settles
- [x] Storm music, generated, and a singer who runs out to sing to the storm (until the lightning finds her)

**v0.2.0** (released)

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

**v0.1.0: Classic mode** (released)

- [x] Flight model: rotation steps, analog throttle, climb strain, engine cut-out, stall, dive to restart
- [x] Dogfight rules: single-shot guns, one-hit kills, hangar, balloons, clouds, scores, no ceiling, screen wrap
- [x] Computer pilot (easy, normal, hard)
- [x] Vector art and synthesised sound
- [x] Keyboard, gamepad and touch controls; mobile layout
- [x] Menus, settings and the tuning panel

## Backlog

- Mix file support
- **2026 Special Edition**
  - More players
  - More weapons (machine guns, maybe lasers for a "3099" mode), bullets that drop with gravity
  - Power-ups
  - Environmental challenges
  - Different planes with different attributes
  - New art and sounds
