// Lanterndeep entry point: owns the screen state (title / playing / paused / won / lost),
// the fixed-timestep loop, difficulty choice, best-score keeping, and ?shot= staging.

import { CELL, VIEW } from "./config.js";
import { GameAudio } from "./audio.js";
import { Input } from "./input.js";
import { cameraFor, drawGame, viewScale } from "./render.js";
import { stageShot } from "./shots.js";
import { World } from "./world.js";

const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
const params = new URLSearchParams(location.search);
const seed = Number(params.get("seed")) || 7;
const audio = new GameAudio();

let best = null;
try { best = JSON.parse(localStorage.getItem("lanterndeep-best") || "null"); } catch { best = null; }

const ui = { screen: "title", difficulty: "explorer", best, t: 0 };
let world = new World({ seed, level: 1, difficulty: ui.difficulty });
let carryScore = 0;

function saveBest() {
  const score = world.winStats ? world.winStats.total : world.score;
  if (!best || score > best.score || world.level > best.depth) {
    best = { score: Math.max(score, best?.score || 0), depth: Math.max(world.level, best?.depth || 0) };
    ui.best = best;
    try { localStorage.setItem("lanterndeep-best", JSON.stringify(best)); } catch { /* private mode */ }
  }
}
function startRun(level, score = 0) {
  carryScore = score;
  world = new World({ seed: seed + level * 131, level, difficulty: ui.difficulty, score });
  ui.screen = "playing";
}
function handleAction(action) {
  audio.ensure();
  if (action === "mute") { audio.muted = !audio.muted; world.say(audio.muted ? "Sound off" : "Sound on"); return; }
  if (ui.screen === "title") {
    if (action.startsWith("diff")) {
      ui.difficulty = ["wanderer", "explorer", "deep"][Number(action.slice(4)) - 1];
      world = new World({ seed, level: 1, difficulty: ui.difficulty });
      audio.click();
    }
    if (action === "confirm") { audio.click(); startRun(1, 0); }
    return;
  }
  if (action === "pause" && (ui.screen === "playing" || ui.screen === "paused")) {
    ui.screen = ui.screen === "playing" ? "paused" : "playing"; audio.click(); return;
  }
  if (action === "restart" && ui.screen !== "title") { startRun(world.level, carryScore); return; }
  if (ui.screen === "won" && (action === "confirm" || action === "next")) {
    startRun(world.level + 1, world.winStats ? world.winStats.total : world.score); return;
  }
  if (ui.screen === "lost" && action === "confirm") { startRun(world.level, carryScore); return; }
  if (ui.screen !== "playing") return;
  if (action === "hint" && world.useHint()) audio.hint();
  if (action === "chalk") { world.markChalk(); audio.chalk(); }
}
const input = new Input(canvas, (x, y) => {
  audio.ensure();
  if (ui.screen === "title") {
    // Difficulty cards, then the begin button (geometry mirrors render.js drawTitle).
    if (y >= 398 && y <= 484) {
      const i = Math.floor((x - 150) / 222);
      if (i >= 0 && i < 3 && x - 150 - i * 222 <= 202) handleAction(`diff${i + 1}`);
      return;
    }
    if (x >= 310 && x <= 610 && y >= 508 && y <= 562) handleAction("confirm");
    return;
  }
  if (ui.screen === "won") { handleAction("next"); return; }
  if (ui.screen === "lost") { handleAction("confirm"); return; }
  if (ui.screen !== "playing" || x > VIEW.mazeWidth || y < VIEW.hudHeight) return;
  const cam = cameraFor(world), scale = viewScale(world);
  world.walkTo({ x: Math.floor((x / scale + cam.x) / CELL), y: Math.floor(((y - VIEW.hudHeight) / scale + cam.y) / CELL) });
});

// Screenshot staging: freeze one real moment, no loop needed.
const shot = params.get("shot");
if (shot) {
  const staged = stageShot(shot, seed);
  world = staged.world;
  ui.screen = staged.screen;
  ui.t = 2.35;
  drawGame(ctx, world, ui);
} else {
  let last = performance.now(), acc = 0, stepSoundT = 0;
  const frame = (now) => {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now; ui.t += dt;
    for (const action of input.drainActions()) handleAction(action);
    if (ui.screen === "playing") {
      acc += dt;
      const STEP = 1 / 120;
      while (acc >= STEP) {
        const events = world.step(STEP, input.vector());
        for (const e of events) {
          if (e === "shard") audio.shard();
          else if (e === "flask") audio.flask();
          else if (e === "heart") audio.heart();
          else if (e === "trap") audio.trap();
          else if (e === "warden") audio.warden();
          else if (e === "sealed") audio.sealed();
          else if (e === "bump") audio.bump();
          else if (e === "won") { audio.win(); saveBest(); }
          else if (e === "lost") { audio.lost(); saveBest(); }
        }
        acc -= STEP;
      }
      if (world.player.moving) {
        stepSoundT -= dt;
        if (stepSoundT <= 0) { audio.footstep(input.vector().sprint); stepSoundT = input.vector().sprint ? 0.24 : 0.34; }
      }
      if (world.state === "won") ui.screen = "won";
      if (world.state === "lost") ui.screen = "lost";
    }
    drawGame(ctx, world, ui);
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
