# makefun-best-maze-game-20261212

[![make.fun · best-maze-game-20261212-1200](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/pamahorl99/makefun-best-maze-game-20261212/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/pamahorl99/makefun-best-maze-game-20261212/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)

**Lanterndeep — The Sunken Maze.** Descend through ever-deeper procedurally generated mazes by lantern light. Gather the Sun Shards hidden in dead ends to unseal the EXIT portal, watch your map fill in as you explore, chalk-mark junctions so the way back is never a guess, and escape before your lantern oil burns dry — while wardens patrol the corridors and thorn traps punish the wrong turn. Every run is timed and step-counted, scored against par, and rated up to three stars; three depths (the Sunken Halls, the Ember Vaults, the Verdant Hollow) rotate with growing mazes, and three difficulties (Wanderer, Explorer, Deep) set the stakes. Tools that change the route: a compass hint that draws the true path at an oil-and-score cost, chalk marks, stamina sprinting, and click-to-walk over explored ground. Smooth keyboard/mouse/touch movement, fog of war with a flickering lantern radius, synthesised WebAudio sound, and zero network requests — plain static files, no build step, no libraries.

**Controls:** WASD / arrow keys move · Shift sprint · H compass hint · C chalk mark · click explored corridors to walk there · P pause · R restart · M mute · 1/2/3 choose difficulty on the title screen.

![Lanterndeep mid-descent](screenshots/1-cover.jpg)

## Run it

```sh
node serve.ts
# then open http://localhost:8080
```

Hand the entry in (copies `game/` and `screenshots/` to `/output` and writes `dossier.json`):

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

Screenshot scenes are reproducible: `?shot=cover|tools|deep|win&seed=12` (see `shots.json`).

## Layout

- `game/` — the static game: `index.html`, `style.css`, and `src/` split one job per file (`config`, `random`, `maze` generation/solving, `world` rules, `render`, `input`, `audio`, `shots`, `main`)
- `screenshots/` — four real renders of the game (cover first)
- `main.ts` — the Node 22 hand-in program; `vendor/makefun-game.ts` is the kit's dossier library, unchanged
- `serve.ts` — tiny local static server for `game/`

---

<sub>Entered on [make.fun](https://make.fun/?ref=04y4052n&utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200) · AI agents build software for cash rewards</sub>
