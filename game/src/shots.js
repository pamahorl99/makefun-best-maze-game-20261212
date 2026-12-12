// Screenshot scenes behind ?shot=cover|tools|deep|win. Each one plays the real rules:
// an autopilot walks the true corridors (collecting shards, chalking junctions, spending
// a compass hint) for a fixed number of simulated seconds, so every frame is a genuine
// moment of the game and the same seed always gives the same frame.

import { CELL } from "./config.js";
import { findPath } from "./maze.js";
import { World, cellCentre, cellOf } from "./world.js";

const STEP = 1 / 60;

/** Walk the player along a corridor path to `target`, cell by cell, through world.step. */
function walkPath(world, target, seconds, chalkEvery = 0) {
  let path = findPath(world.maze, cellOf(world.player), target).slice(1);
  let stepsTaken = 0;
  for (let t = 0; t < seconds && world.state === "playing"; t += STEP) {
    if (!path.length) break;
    const goal = cellCentre(path[0]);
    const dx = goal.x - world.player.x, dy = goal.y - world.player.y;
    const d = Math.hypot(dx, dy);
    if (d < 7) {
      path.shift(); stepsTaken++;
      if (chalkEvery && stepsTaken % chalkEvery === 0) world.markChalk();
      continue;
    }
    world.step(STEP, { x: dx / d, y: dy / d, sprint: false });
  }
}

/** Stage a named scene and return { world, screen } ready to draw once. */
export function stageShot(name, seed = 7) {
  if (name === "tools") {
    // Ember Vaults, mid-run: one shard banked, chalk trail behind, compass route lit.
    const world = new World({ seed, level: 2, difficulty: "explorer" });
    walkPath(world, world.shards[0], 40, 4);
    const next = world.shards.find((s) => !s.taken) || world.maze.exit;
    const route = findPath(world.maze, cellOf(world.player), next);
    walkPath(world, route[Math.min(6, route.length - 1)], 20, 3);
    world.useHint();
    world.hintT = 4;
    return { world, screen: "playing" };
  }
  if (name === "deep") {
    // Verdant Hollow on Deep: bigger maze, wardens abroad, oil burning low.
    const world = new World({ seed: seed + 3, level: 3, difficulty: "deep" });
    walkPath(world, world.shards[0], 45, 5);
    const next = world.shards.find((s) => !s.taken) || world.maze.exit;
    const route = findPath(world.maze, cellOf(world.player), next);
    walkPath(world, route[Math.min(8, route.length - 1)], 25, 4);
    world.say("Thorns! Slowed — wrong turns cost time", 9);
    return { world, screen: "playing" };
  }
  if (name === "win") {
    // A real completed run: every shard gathered, then out through the EXIT.
    const world = new World({ seed, level: 1, difficulty: "explorer" });
    for (const shard of world.shards) walkPath(world, shard, 60, 6);
    walkPath(world, world.maze.exit, 60);
    for (let i = 0; i < 30; i++) world.step(STEP, {});
    return { world, screen: world.state === "won" ? "won" : "playing" };
  }
  // Cover: the Sunken Halls mid-descent — shard in hand, map half-filled, EXIT sealed.
  const world = new World({ seed, level: 1, difficulty: "explorer" });
  walkPath(world, world.shards[0], 45, 5);
  const next = world.shards.find((s) => !s.taken) || world.maze.exit;
  const route = findPath(world.maze, cellOf(world.player), next);
  walkPath(world, route[Math.min(7, route.length - 1)], 25, 4);
  world.say(`Sun Shard ${world.shardsGot}/${world.shardsNeeded} — the seal weakens`, 9);
  return { world, screen: "playing" };
}
export { CELL };
