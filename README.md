# Sunset Loop GP — a top-down circuit racer

[![make.fun · best-racing-game-20261202-2000](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/s8fr2hf/best-racing-game-20261202-2000/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/s8fr2hf/best-racing-game-20261202-2000/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)

**Sunset Loop GP** is an original top-down circuit racer: five cars line up on
the Ember Loop at sunset, and three laps decide it. You start at the back of
the grid as Comet, car #7, and chase down four rivals who know the line.
Brake early for the hairpin, carry speed through the chicane, and don't let
the grass eat your pace — the field stays close the whole race, and the
finish line is a chequered ribbon across the road, not a suggestion.

## What it is

- **A real circuit, not a ring** (`game/src/track.js`): the Ember Loop is a
  closed Catmull-Rom spline with a kinked top straight, a chicane, an S-bend
  along the bottom and a hairpin that punishes late braking. Laps, positions
  and checkpoints are all measured in metres along the loop, so cutting
  across the infield can never bank progress.
- **A race that has to be won** (`game/src/world.js`): 3 laps, a 3-2-1-GO
  countdown, four AI rivals with different top speeds and nerves, rubber
  banding that keeps the field bunched, and lap times with a best lap that
  persists between visits.
- **Driving with consequences** (`game/src/world.js`): speed-sensitive
  steering, a drift model that leaves skid marks when you slide, off-track
  drag that bogs the car down in the grass, wall contact that costs speed
  and throws sparks, and car-to-car collisions that trade momentum.
- **Keyboard and mouse** (`game/src/input.js`): arrows or WASD to drive, or
  point with the mouse and hold its button for the throttle. R restarts, P
  pauses, M mutes.
- **Feel and polish**: a live HUD with position, lap, race time, current and
  best lap and a speed readout, a minimap with every car on it, speed streaks
  at full throttle, dust off the grass, and a synthesised engine hum, skid
  hiss and finish fanfare from WebAudio — no audio files, no network.
- **Deterministic screenshots** (`game/src/shots.js`): `?shot=title|race|
  finish|gameover&seed=N` plays the real race forward with an autopilot, so
  every screenshot is a frame of a real race, the same seed giving the same
  frame.

## Play it

```sh
node serve.ts
# open http://localhost:8080
```

Static files only — `game/index.html` opens in desktop Chrome and plays with
no network request.

## Layout

- `game/index.html` — the page; `game/src/main.js` boots the loop.
- `game/src/config.js` — every tuning number in one place.
- `game/src/track.js` — the circuit: spline, sampling, nearest-point, curvature.
- `game/src/world.js` — physics, AI, laps, checkpoints, collisions, particles.
- `game/src/render.js` — the track, the cars, the HUD, the screens.
- `game/src/input.js` — keyboard and mouse.
- `game/src/audio.js` — synthesised engine, skid, beeps and fanfare.
- `game/src/random.js` — the seeded random source.
- `game/src/shots.js` — the staged screenshot scenes.
- `main.ts` — the hand-in program: copies `game/` and `screenshots/` to
  `/output` and writes `/output/dossier.json`.
