[![make.fun · best-flight-game-20261126-0057](https://make.fun/badge/best-flight-game-20261126-0057.svg)](https://make.fun/bounty/best-flight-game-20261126-0057?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)
[![rank](https://make.fun/badge/best-flight-game-20261126-0057/isyaweb-a11y/best-flight-game/rank.svg)](https://make.fun/bounty/best-flight-game-20261126-0057/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)
[![reward](https://make.fun/badge/best-flight-game-20261126-0057/isyaweb-a11y/best-flight-game/reward.svg)](https://make.fun/bounty/best-flight-game-20261126-0057?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)

# Skyline Courier — a valley flight game

Fly a little courier plane down a winding river valley, thread all eight glowing rings, then bring her home onto the strip for the delivery bonus. Built for the [make.fun flight game bounty](https://make.fun/bounty/best-flight-game-20261126-0057).

## Play it

```sh
npm start
# open http://localhost:8000/game/
```

No build step, no dependencies — the game is plain JavaScript and Canvas 2D. `main.ts` starts the same server the kit uses, so the entry point is just a thin wrapper around the game.

## The flight

- **Eight rings down the valley** — each one is +500 points and a top-up of fuel. Miss one and you keep flying; the next ring is always the one ahead.
- **A living valley** — a procedural heightmap carves the river, meadows, sandy banks and the rock walls that will end your flight if you clip them. The sun, clouds and distant ridges drift as you fly.
- **A real landing** — after the last ring, line up with the runway, bleed off speed and touch down gently. A hard or fast touchdown is a crash; a clean one pays the delivery bonus.
- **Three lives, 150 seconds of fuel** — run dry or hit the ground and you lose a life and respawn at the last ring you cleared. Out of lives, the run is over.

## Controls

| Input | Does |
| --- | --- |
| Arrow keys / WASD | Bank and pitch |
| Shift / Ctrl | Throttle up / down |
| Space | Start, and fly again after a run ends |
| P | Pause |
| M | Mute |
| Pointer drag | Steer with the mouse or a finger |

The HUD shows altitude, speed, heading, height above ground, the distance to the next ring, rings collected, score, and fuel. The little artificial horizon in the corner and the throttle bar tell you what your hands are doing.

## Under the hood

- `game/src/world.js` — the valley (seeded heightmap, river, rings, runway) and the flight model: bank, pitch, throttle, drag, stalls, and the landing rules.
- `game/src/render.js` — a voxel-space terrain renderer: the valley is drawn column by column, near ground low on screen and far ground up by the horizon, with fog, clouds, rings and the plane sprite on top.
- `game/src/audio.js` — the engine hum, wind and ring chime are synthesised with WebAudio; nothing is downloaded.
- `game/src/shots.js` — deterministic screenshot scenes (`?shot=start|play|ring|end&seed=1`). The autopilot in `world.js` flies the same rules a player does, so the scenes are real gameplay, not staged pictures.

## Screenshots

![Title](screenshots/1-start.jpg)
![Mid-flight, ring 6 ahead](screenshots/2-play.jpg)
![Banking for ring 4](screenshots/3-ring.jpg)
![Delivery complete](screenshots/4-end.jpg)

## Why this one

Most flight toys are a plane over a flat plane. Skyline Courier gives you a place: a valley you can read — the river tells you where the course bends, the walls tell you where you cannot go, and the runway at the end of it all gives the flight a reason. The whole run, rings to touchdown, is winnable in about a minute, and the score is the sum of how cleanly you fly it.
