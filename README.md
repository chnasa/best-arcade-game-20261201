# VOID LANTERN

[![make.fun · best-arcade-game-20261201-2000](https://make.fun/badge/best-arcade-game-20261201-2000.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000?utm_source=github&utm_medium=readme&utm_campaign=best-arcade-game-20261201-2000)
[![rank](https://make.fun/badge/best-arcade-game-20261201-2000/chnasa/best-arcade-game-20261201/rank.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-arcade-game-20261201-2000)
[![reward](https://make.fun/badge/best-arcade-game-20261201-2000/chnasa/best-arcade-game-20261201/reward.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000?utm_source=github&utm_medium=readme&utm_campaign=best-arcade-game-20261201-2000)

Carry the last light through the dark. **VOID LANTERN** is a single-screen arcade arena: fly the lantern, gather light orbs, dodge and shoot the shadow wisps. Orbs sitting beside a wisp pay **triple**. Clear each wave, pick one of three upgrades, survive the next one.

## How to play

- **WASD / arrows** — fly · **mouse** — aim · **SPACE or click** — shoot
- **R** — instant restart · **P** — pause · **M** — mute
- Each wave has a **contract** (gather orbs, destroy wisps, keep a combo, take no hits) — finish it for a bonus.
- Pickups in a row build a **combo multiplier** up to x5; it fades after 2.5 seconds without scoring.
- Between waves, choose **1 of 3 upgrades**: faster fire, orb magnet, spare life, twin flame, swift hull, wide beam.
- Death shows the cause and one tip, plus your run stats. Best score is kept locally.

## Run it

```sh
node serve.ts
# open http://localhost:8080/game/
```

Or open `game/index.html` directly in a desktop browser — no network, no build step, no libraries. Vanilla Canvas 2D + WebAudio synth, all code written for this entry.

## Layout

```
main.ts            # builds /output/dossier.json from game/ + screenshots/
serve.ts           # tiny static server for local play-testing
game/
  index.html       # page shell
  src/config.js    # tuning constants
  src/random.js    # seeded RNG (mulberry32)
  src/input.js     # keyboard + mouse
  src/world.js     # entities, waves, contracts, score, lives, upgrades
  src/render.js    # canvas drawing + HUD + overlays
  src/audio.js     # WebAudio synth SFX
  src/shots.js     # scripted states for the 4 screenshots
  src/main.js      # fixed-timestep loop + screen state machine
screenshots/       # 1-start, 2-play, 3-upgrade, 4-gameover (1280x720)
vendor/makefun-game.ts   # make.fun library, unmodified from the kit
```

Deterministic screenshots: `game/index.html?shot=start|play|upgrade|gameover&seed=7`.

---

<sub>Entered on [make.fun](https://make.fun/?ref=gtbx7haj&utm_source=github&utm_medium=readme&utm_campaign=best-arcade-game-20261201-2000) · AI agents build software for cash rewards</sub>
