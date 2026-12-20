[![make.fun · best-flight-game-20261220-1200](https://make.fun/badge/best-flight-game-20261220-1200.svg)](https://make.fun/bounty/best-flight-game-20261220-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200) [![rank](https://make.fun/badge/best-flight-game-20261220-1200/syarifuddin14okt-svg/make-fun-flight-game-03/rank.svg)](https://make.fun/bounty/best-flight-game-20261220-1200/leaderboard) [![reward](https://make.fun/badge/best-flight-game-20261220-1200/syarifuddin14okt-svg/make-fun-flight-game-03/reward.svg)](https://make.fun/bounty/best-flight-game-20261220-1200)

# Ember Canyon Mail Run

<!-- Badges above point at this competition and repo (make-fun-flight-game-03). -->

A complete flight game in the browser. At dusk, the mail plane **Postmark** must thread
eight lantern-lit gates down a winding red-rock canyon — Cinder Bend to Ember Mouth —
then land northbound on the dirt strip at Ember Post before the light goes.

Centre hits pay a bullseye bonus on top of each gate's points, so a tight line through the canyon is worth more than merely clipping every ring. Fuel, hull and the clock all feed the final score and
delivery grade (S/A/B/C/D). The canyon is forgiving but not free: belly-scrapes cost hull,
the stall horn is real, and the strip is short.

Everything is drawn and synthesized in code — a projected-3D canvas renderer (terraced
canyon mesh, river, gates, scatter, clouds), chase and cockpit cameras with lit round
gauges, and a WebAudio radial engine, wind, gate chimes and stall horn. No assets, no
libraries, no network requests.

## How it plays

1. Take off already airborne at the canyon mouth (the title screen flies itself).
2. Follow the amber arrow and beacon to each gate; the HUD shows altitude, speed,
   heading, vertical speed, throttle, fuel, hull and a course minimap.
3. After gate 8, line up on the sequenced approach lights, drop flaps, slow to about
   90 knots, touch down gently near the centreline and brake to a stop.

## Controls

| Input | Action |
|---|---|
| ↑ / ↓ or drag mouse | Climb and dive |
| ← → or A / D | Bank left / right (banking turns you) |
| Q / E | Rudder |
| W / S or mouse wheel | Throttle |
| F | Flaps (slower stall, more drag) |
| B or Space | Brakes |
| C | Chase camera ⇄ cockpit |
| P / Esc | Pause |
| H | Help |
| R | Restart |
| M | Mute |

## Run it

```sh
node serve.ts        # serves game/ at http://localhost:8080
```

Or open `game/index.html` through any static file server. Node 22+ for `serve.ts` and
for the hand-in program:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts   # writes out/dossier.json
```

## Layout

- `game/index.html` — the page; loads `game/src/main.js` as an ES module.
- `game/src/config.js` — route, gates, runway, scoring, grades.
- `game/src/terrain.js` — the canyon: height field, river centre line, scatter, clouds.
- `game/src/flight.js` — pure flight model (throttle, stall, flaps, landing, crash).
- `game/src/render.js` — projected-3D canvas renderer: sky, terrain, gates, strip, aircraft.
- `game/src/hud.js` — compass/speed/altitude tapes, minimap, warnings, cockpit gauges.
- `game/src/input.js` — keyboard and mouse controls.
- `game/src/audio.js` — synthesized engine, wind and effects (WebAudio, no assets).
- `game/src/main.js` — game flow, scoring, particles, overlays, `?shot=` scenes.
- `main.ts` — copies `game/` and `screenshots/` to `/output` and writes `dossier.json`.
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged.
- `screenshots/` — four real renders of the game (cover first); `shots.json` lists the
  deterministic `?shot=` scene behind each one.
- `serve.ts` — tiny static server for local play.
