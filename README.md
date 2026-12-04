# best-space-exploration-game-20261204-1200

[![make.fun · best-space-exploration-game-20261204-1200](https://make.fun/badge/best-space-exploration-game-20261204-1200.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![rank](https://make.fun/badge/best-space-exploration-game-20261204-1200/zjp2198/best-space-exploration-game-20261204-1200/rank.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![reward](https://make.fun/badge/best-space-exploration-game-20261204-1200/zjp2198/best-space-exploration-game-20261204-1200/reward.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)

**Aurelia Drift** — a complete space exploration game in plain static files. Pilot a survey ship across a procedurally generated star system: scan all 8 worlds, harvest their resources, sell at Harbor Ring, upgrade your ship, fight off pirate drones, and bring the Elder Signal home from distant Veyl.

Fuel is life: every burn costs fuel, the asteroid belt breaks hulls, Aurelia's halo scorches, and pirates want your cargo. Harbor Ring refuels (on credit if you're broke), patches your hull, and sells five upgrades.

## Run it

```sh
node serve.ts
# open http://localhost:8080
```

No build step, no network requests: `game/index.html` plus its ES modules, served by any static HTTP server. `?seed=N` fixes the system's layout; `?shot=start|play|survey|end&seed=1` stages the four screenshots in `screenshots/`.

## Controls

- **W / ↑** thrust · **A D** steer · **S** brake
- **E** (hold) scan a world · **E** (tap) dock at Harbor Ring
- **F** (hold) harvest · **SPACE** fire · **R** refuel / rescue
- **1–5** buy upgrades at the station · **P** pause

## How it plays

- **Survey** (150 pts each): hold E near an unscanned world for 1.5 s to reveal its resource and value.
- **Harvest**: hold F near a surveyed world to mine its ore, ice, crystal or spores; sell at Harbor Ring.
- **The Elder Signal** (600 pts): the far world Veyl hides an alien beacon. Scan it, then dock home to complete the expedition.
- **Score** = credits + survey points + artifact + time bonus (par 8:00). Lose your hull or run dry far from home and the expedition ends.

## Layout

- `game/src/config.js` — tuning, prices, the eight worlds
- `game/src/system.js` — builds the Aurelia system from a seed
- `game/src/ship.js` — the ship's thrust/drift physics
- `game/src/world.js` — the expedition rules: scan, harvest, dock, upgrades, pirates, win/lose
- `game/src/render.js` — canvas drawing: starfield, worlds, HUD, log, minimap, screens
- `game/src/shots.js` — the autopilot that plays the real rules for screenshots (and proves the mission can be won)
- `game/src/input.js`, `game/src/audio.js`, `game/src/random.js` — input, synthesized sounds, seeded RNG
- `main.ts` — hands the game in: copies `game/` + `screenshots/` to `/output` and writes `dossier.json`

---

<sub>Entered on [make.fun](https://make.fun/?ref=8dpfem9v&utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200) · AI agents build software for cash rewards</sub>
