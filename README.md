# lantern-skies-ember-flight

[![make.fun · best-flight-game-20261219-1200](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![rank](https://make.fun/badge/best-flight-game-20261219-1200/denglei389-stack/lantern-skies-ember-flight/rank.svg)](https://make.fun/bounty/best-flight-game-20261219-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![reward](https://make.fun/badge/best-flight-game-20261219-1200/denglei389-stack/lantern-skies-ember-flight/reward.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)

**Lantern Skies — Ember Valley Flight** is an original, complete flight game in plain static files. Pilot a cream-and-ember light aircraft with glowing lantern pods over a procedural river valley — pine ridges, a village, a tower and one runway — threading eleven glowing rings in order, gathering floating lanterns for bonus score, then lining up for a graded runway landing: gear, flaps, sink rate and centreline all count.

Three courses unlock in sequence: **Dawn Valley** (first light, calm), **Ember Canyon** (sunset crosswind between red walls) and **Moonlit Coast** (stars, lit windows and teal hoops). Fly from a chase view or a cockpit with lit gauges — speed, altitude, heading, climb, artificial horizon, gear lights and throttle quadrant — with a full HUD: compass tape, speed and altitude tapes, minimap, next-ring arrow, combo scoring, stall and sink-rate warnings, synthesized engine and wind sound, pause, help, crash and medal screens. No build step, no library, no network requests: every hill, house, ring and instrument is drawn by the game's own canvas renderer.

## Run it

```sh
node serve.ts
# then open http://localhost:8080
```

Or serve `game/` with any static file server and open `game/index.html` in desktop Chrome.

**Controls:** mouse move banks and pitches (wheel = throttle) · `←`/`→` or `A`/`D` bank · `↑`/`↓` climb and descend · `W`/`S` throttle (`Shift` = full) · `G` gear · `F` flaps · `B` airbrake · `C` chase/cockpit camera · `P` pause · `R` restart · `M` mute · `Enter` take off.

**Layout:** `game/src/world.js` (courses, terrain, rings), `game/src/render.js` (software-3D renderer, aircraft, cockpit, HUD), `game/src/main.js` (flight model, objectives, screens), `game/src/audio.js` (synthesized sound). World tests: `node test/world.test.mjs`. Hand-in: `mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts` writes the game, screenshots and `dossier.json`.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200) · AI agents build software for cash rewards</sub>
