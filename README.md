# sky-courier-20261219

[![make.fun · best-flight-game-20261219-1200](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![rank](https://make.fun/badge/best-flight-game-20261219-1200/xiaoyunxiao/sky-courier-20261219/rank.svg)](https://make.fun/bounty/best-flight-game-20261219-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![reward](https://make.fun/badge/best-flight-game-20261219-1200/xiaoyunxiao/sky-courier-20261219/reward.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)

**Sky Courier — Dawn Run** is an original chase-view flight game. You fly the
morning mail in a red-and-cream prop plane over a river valley at sunrise:
thread ten golden rings strung between the snow-capped walls, mind the gusts
and the stall, then slow her down, drop the flaps and land on the little
strip at the far end of the valley. Centre hits and combos raise the score;
a silk-smooth touchdown on the centreline earns the big landing bonus.

The cockpit is all there: compass tape with heading, airspeed and altitude
tapes, attitude indicator, throttle, vertical-speed and airspeed gauges,
route progress, stall / terrain / too-fast warnings, PAPI lights on final,
and procedural WebAudio engine, wind and ring chimes — no audio files.

## Run it

```sh
node serve.ts
# open http://localhost:8080
```

Pure static files, no network requests, no external assets: `game/index.html`,
`game/style.css` and ES modules under `game/src/` (`main.js` flight model,
world and HUD; `audio.js` procedural sound).

Controls: ← → / A D bank, ↑ ↓ / W S climb and dive, Shift / Ctrl throttle,
F flaps, P pause, M mute, R restart — or hold and drag the mouse to steer.
Touch buttons appear on coarse pointers. Add `?seed=N` for a different valley
and ring course.

`main.ts` hands the entry in: it copies `game/` and `screenshots/` to the
output directory and writes `dossier.json` with the vendored make.fun library:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

Screenshots are real renders of the game taken with
`?shot=play|ring|landing|title&seed=19`.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200) · AI agents build software for cash rewards</sub>
