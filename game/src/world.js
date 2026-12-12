// The game world: one run's state and rules. Smooth lantern-bearer movement with wall
// collision, fog-of-war exploration that fills the map, Sun Shards sealing the exit,
// patrolling wardens, thorn traps, lantern oil, chalk marks, compass hints, and scoring.
// Pure logic (no DOM), so it can be smoke-tested headlessly in Node.

import { CELL, DIFFICULTIES, PLAYER_RADIUS, SCORE, SENTRY_SPEED, SPRINT_SPEED, WALK_SPEED, biomeForLevel, mazeSizeForLevel, parSeconds } from "./config.js";
import { deadEnds, distances, findPath, generateMaze, isOpen, openCells } from "./maze.js";
import { clamp, makeRng, shuffle } from "./random.js";

export const cellCentre = (c) => ({ x: (c.x + 0.5) * CELL, y: (c.y + 0.5) * CELL });
export const cellOf = (p) => ({ x: Math.floor(p.x / CELL), y: Math.floor(p.y / CELL) });

export class World {
  constructor({ seed = 1, level = 1, difficulty = "explorer", score = 0 } = {}) {
    this.seed = seed; this.level = level; this.difficulty = difficulty;
    this.carryScore = score;
    this.reset();
  }

  reset() {
    const cfg = DIFFICULTIES[this.difficulty];
    const rng = makeRng(this.seed * 7919 + this.level * 104729);
    this.rng = rng;
    this.biome = biomeForLevel(this.level);
    const size = mazeSizeForLevel(this.level, this.difficulty);
    this.maze = generateMaze(rng, size, 0.10 + Math.min(0.12, this.level * 0.015));
    this.solution = findPath(this.maze, this.maze.start, this.maze.exit);
    this.player = { ...cellCentre(this.maze.start), vx: 0, vy: 0, facing: 1, moving: false, hurtT: 0, slowT: 0 };
    this.explored = new Uint8Array(size * size);
    this.chalk = new Set();
    this.time = 0; this.steps = 0; this.travelled = 0;
    this.hearts = 3; this.oil = cfg.oil; this.oilMax = cfg.oil;
    this.stamina = 1; this.hintsUsed = 0; this.hintPath = null; this.hintT = 0;
    this.message = ""; this.messageT = 0;
    this.state = "playing";           // playing | won | lost
    this.winStats = null;
    this.clickPath = [];
    this.particles = [];
    this.par = parSeconds(this.level, size);
    this.placePickups(cfg, rng);
    this.placeWardens(cfg, rng);
    this.revealAround(this.player);
    this.say(`${this.biome.name} — ${this.biome.twist}`, 4.5);
  }

  placePickups(cfg, rng) {
    const ends = shuffle(rng, deadEnds(this.maze, this.maze.start).slice(0, 14));
    const taken = new Set([`${this.maze.start.x},${this.maze.start.y}`, `${this.maze.exit.x},${this.maze.exit.y}`]);
    const claim = (c) => { taken.add(`${c.x},${c.y}`); return c; };
    this.shards = ends.slice(0, cfg.shards).map((c) => ({ ...claim(c), taken: false }));
    // Braiding can eat dead ends; top up from far corridors so the seal always needs cfg.shards.
    if (this.shards.length < cfg.shards) {
      const dist0 = distances(this.maze.walls, this.maze.size, this.maze.start);
      const farCells = shuffle(rng, openCells(this.maze)
        .filter((c) => !taken.has(`${c.x},${c.y}`) && dist0[c.y * this.maze.size + c.x] > this.maze.size));
      while (this.shards.length < cfg.shards && farCells.length) {
        this.shards.push({ ...claim(farCells.pop()), taken: false });
      }
    }
    this.shardsNeeded = this.shards.length;
    const rest = shuffle(rng, openCells(this.maze).filter((c) => !taken.has(`${c.x},${c.y}`)));
    const dist = distances(this.maze.walls, this.maze.size, this.maze.start);
    const far = rest.filter((c) => dist[c.y * this.maze.size + c.x] > 8);
    this.flasks = far.slice(0, 3).map((c) => ({ ...claim(c), taken: false }));
    this.heartPickups = far.slice(3, 4).map((c) => ({ ...claim(c), taken: false }));
    const trapCells = shuffle(rng, far.filter((c) => !taken.has(`${c.x},${c.y}`)));
    this.traps = trapCells.slice(0, cfg.traps + Math.min(4, this.level - 1)).map((c) => ({ ...c, sprung: 0 }));
    this.torches = shuffle(rng, openCells(this.maze)).slice(0, Math.floor(this.maze.size * 0.9));
  }

  placeWardens(cfg, rng) {
    // Depth 1 teaches the maze before the wardens arrive (Deep keeps its teeth).
    const count = (this.level === 1 && this.difficulty !== "deep" ? 0 : cfg.sentries)
      + (this.level >= 4 ? 1 : 0);
    const dist = distances(this.maze.walls, this.maze.size, this.maze.start);
    const spots = shuffle(rng, openCells(this.maze)
      .filter((c) => dist[c.y * this.maze.size + c.x] > this.maze.size * 0.8));
    this.wardens = spots.slice(0, count).map((c) => ({
      ...cellCentre(c), cell: { ...c }, path: [], waitT: rng() * 1.5, phase: rng() * Math.PI * 2,
    }));
  }

  say(text, seconds = 3) { this.message = text; this.messageT = seconds; }
  get shardsGot() { return this.shards.filter((s) => s.taken).length; }
  get exitOpen() { return this.shardsGot >= this.shardsNeeded; }
  get exploredPct() {
    let open = 0, seen = 0;
    for (let i = 0; i < this.maze.walls.length; i++) if (!this.maze.walls[i]) { open++; if (this.explored[i]) seen++; }
    return open ? Math.round((seen / open) * 100) : 0;
  }
  get score() {
    const base = this.carryScore + this.shardsGot * SCORE.shard - this.steps * SCORE.stepPenalty
      - this.hintsUsed * SCORE.hintPenalty;
    return Math.max(0, Math.round(base));
  }

  revealAround(p) {
    const c = cellOf(p), R = 3;
    for (let y = c.y - R; y <= c.y + R; y++) for (let x = c.x - R; x <= c.x + R; x++) {
      if (x < 0 || y < 0 || x >= this.maze.size || y >= this.maze.size) continue;
      if ((x - c.x) ** 2 + (y - c.y) ** 2 <= R * R + 1) this.explored[y * this.maze.size + x] = 1;
    }
  }

  /** Compass hint: briefly draw the true route to the next shard (or the exit). Costs oil + score. */
  useHint() {
    if (this.state !== "playing" || this.hintT > 0) return false;
    const cost = DIFFICULTIES[this.difficulty].hintCost;
    if (this.oil <= cost + 5) { this.say("Too little oil for the compass…"); return false; }
    const target = this.shards.find((s) => !s.taken) || this.maze.exit;
    this.hintPath = findPath(this.maze, cellOf(this.player), target);
    this.hintT = 4; this.hintsUsed++; this.oil -= cost;
    this.say(this.exitOpen ? "The compass points to the EXIT" : "The compass points to a Sun Shard");
    return true;
  }
  /** Chalk: mark this cell so the way back is never a guess. */
  markChalk() {
    const c = cellOf(this.player), key = `${c.x},${c.y}`;
    if (this.chalk.has(key)) this.chalk.delete(key); else this.chalk.add(key);
    return this.chalk.has(key);
  }
  /** Mouse: walk the corridors to a clicked cell (only explored ground — no cheating the fog). */
  walkTo(cell) {
    if (!isOpen(this.maze, cell.x, cell.y)) return false;
    if (!this.explored[cell.y * this.maze.size + cell.x]) { this.say("Unexplored — your lantern must find it first"); return false; }
    this.clickPath = findPath(this.maze, cellOf(this.player), cell).slice(1);
    return this.clickPath.length > 0;
  }

  collides(x, y) {
    const r = PLAYER_RADIUS - 2;
    for (const [px, py] of [[x - r, y - r], [x + r, y - r], [x - r, y + r], [x + r, y + r], [x, y - r], [x, y + r], [x - r, y], [x + r, y]]) {
      if (!isOpen(this.maze, Math.floor(px / CELL), Math.floor(py / CELL))) return true;
    }
    return false;
  }

  burst(x, y, colour, n = 16, speed = 130) {
    for (let i = 0; i < n; i++) {
      const a = this.rng() * Math.PI * 2, v = speed * (0.3 + this.rng() * 0.9);
      this.particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 40, life: 0.7 + this.rng() * 0.6, colour, size: 2 + this.rng() * 3 });
    }
  }

  hurt(why) {
    if (this.player.hurtT > 0 || this.state !== "playing") return;
    this.hearts--; this.player.hurtT = 1.4;
    this.burst(this.player.x, this.player.y, "#ff6b5e", 20, 170);
    if (this.hearts <= 0) { this.state = "lost"; this.say("The lantern gutters out…"); }
    else this.say(why);
  }

  /** Advance the run. input = { x, y, sprint } with x/y in -1..1. Returns event names fired. */
  step(dt, input = {}) {
    const events = [];
    this.messageT = Math.max(0, this.messageT - dt);
    this.hintT = Math.max(0, this.hintT - dt);
    for (const p of this.particles) { p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 260 * dt; }
    this.particles = this.particles.filter((p) => p.life > 0);
    if (this.state !== "playing") return events;

    this.time += dt;
    this.oil = Math.max(0, this.oil - dt);                 // the lantern always burns
    if (this.oil <= 0) { this.state = "lost"; this.say("Out of oil — the dark wins this depth"); events.push("lost"); return events; }
    this.player.hurtT = Math.max(0, this.player.hurtT - dt);
    this.player.slowT = Math.max(0, this.player.slowT - dt);

    // Movement: keys win; otherwise follow a click-to-move corridor path.
    let mx = input.x || 0, my = input.y || 0;
    if (mx || my) this.clickPath = [];
    else if (this.clickPath.length) {
      const target = cellCentre(this.clickPath[0]);
      const dx = target.x - this.player.x, dy = target.y - this.player.y;
      if (Math.hypot(dx, dy) < 6) this.clickPath.shift();
      else { mx = dx / Math.hypot(dx, dy); my = dy / Math.hypot(dx, dy); }
    }
    const len = Math.hypot(mx, my) || 1;
    const sprinting = input.sprint && (mx || my) && this.stamina > 0.02;
    this.stamina = clamp(this.stamina + (sprinting ? -dt / 2.6 : dt / 3.4), 0, 1);
    let speed = sprinting ? SPRINT_SPEED : WALK_SPEED;
    if (this.player.slowT > 0) speed *= 0.45;
    const vx = (mx / len) * speed, vy = (my / len) * speed;
    this.player.moving = Boolean(mx || my);
    if (mx) this.player.facing = mx > 0 ? 1 : -1;
    const nx = this.player.x + vx * dt, ny = this.player.y + vy * dt;
    let moved = 0;
    if (!this.collides(nx, this.player.y)) { moved += Math.abs(nx - this.player.x); this.player.x = nx; }
    if (!this.collides(this.player.x, ny)) { moved += Math.abs(ny - this.player.y); this.player.y = ny; }
    if ((mx || my) && moved < speed * dt * 0.15) events.push("bump");
    this.travelled += moved;
    this.steps = Math.floor(this.travelled / CELL);
    this.revealAround(this.player);

    const here = cellOf(this.player);
    for (const s of this.shards) if (!s.taken && s.x === here.x && s.y === here.y) {
      s.taken = true; events.push("shard");
      const c = cellCentre(s); this.burst(c.x, c.y, "#ffd98a", 26, 180);
      this.say(this.exitOpen ? "The EXIT is unsealed — run for the light!" : `Sun Shard ${this.shardsGot}/${this.shardsNeeded} — the seal weakens`);
    }
    for (const f of this.flasks) if (!f.taken && f.x === here.x && f.y === here.y) {
      f.taken = true; this.oil = Math.min(this.oilMax, this.oil + 35); events.push("flask");
      this.say("+35 lantern oil");
    }
    for (const h of this.heartPickups) if (!h.taken && h.x === here.x && h.y === here.y) {
      h.taken = true; this.hearts = Math.min(5, this.hearts + 1); events.push("heart");
      this.say("+1 heart");
    }
    for (const t of this.traps) {
      t.sprung = Math.max(0, t.sprung - dt);
      if (t.x === here.x && t.y === here.y && t.sprung === 0) {
        t.sprung = 2.5; this.player.slowT = 1.6; events.push("trap");
        this.burst(this.player.x, this.player.y, "#9fe870", 12, 110);
        this.say("Thorns! Slowed — wrong turns cost time");
      }
    }
    this.stepWardens(dt, events);

    if (here.x === this.maze.exit.x && here.y === this.maze.exit.y) {
      if (this.exitOpen) {
        this.state = "won"; events.push("won");
        const timeBonus = Math.max(0, Math.round((this.par - this.time) * SCORE.secondLeft));
        const stars = this.time <= this.par * 0.75 && this.hearts >= 3 ? 3 : this.time <= this.par * 1.25 ? 2 : 1;
        this.winStats = { time: this.time, steps: this.steps, shards: this.shardsGot, explored: this.exploredPct,
          hints: this.hintsUsed, timeBonus, stars, total: this.score + timeBonus };
        const c = cellCentre(this.maze.exit); this.burst(c.x, c.y, "#ffe9a8", 60, 240);
      } else if (this.messageT <= 0) {
        this.say(`Sealed — find ${this.shardsNeeded - this.shardsGot} more Sun Shard(s)`);
        events.push("sealed");
      }
    }
    return events;
  }

  stepWardens(dt, events) {
    for (const w of this.wardens) {
      w.phase += dt * 3;
      if (!w.path.length) {
        w.waitT -= dt;
        if (w.waitT <= 0) {
          const cells = openCells(this.maze);
          const target = cells[Math.floor(this.rng() * cells.length)];
          w.path = findPath(this.maze, cellOf(w), target).slice(1, 14);
          w.waitT = 0.6 + this.rng();
        }
        continue;
      }
      const target = cellCentre(w.path[0]);
      const dx = target.x - w.x, dy = target.y - w.y, d = Math.hypot(dx, dy);
      if (d < 5) { w.path.shift(); continue; }
      w.x += (dx / d) * SENTRY_SPEED * dt;
      w.y += (dy / d) * SENTRY_SPEED * dt;
      if (Math.hypot(w.x - this.player.x, w.y - this.player.y) < CELL * 0.55) {
        const before = this.hearts;
        this.hurt("A warden's touch! −1 heart");
        if (this.hearts < before) events.push("warden");
        w.path = []; w.waitT = 1.2;
      }
    }
  }
}
