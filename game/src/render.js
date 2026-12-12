// All drawing: the lantern-lit maze viewport with fog of war, the filling map in the
// sidebar, the timed/counted HUD, and the title / pause / victory / defeat screens.
// Canvas 2D only, no image assets — every stone, flame and figure is drawn in code.

import { CELL, DIFFICULTIES, VIEW } from "./config.js";
import { cellCentre } from "./world.js";
import { clamp, formatTime } from "./random.js";

const FONT = 'Georgia, "Times New Roman", serif';
const hash2 = (x, y) => { let h = (x * 374761393 + y * 668265263) ^ 0x5bf03635; h = (h ^ (h >> 13)) * 1274126177; return ((h ^ (h >> 16)) >>> 0) / 4294967296; };

function text(ctx, str, x, y, size, colour, align = "left", weight = "bold") {
  ctx.font = `${weight} ${size}px ${FONT}`;
  ctx.textAlign = align; ctx.textBaseline = "middle";
  ctx.fillStyle = colour; ctx.fillText(str, x, y);
}
function panel(ctx, x, y, w, h, fill = "rgba(9,14,26,0.88)", edge = "rgba(246,196,83,0.45)") {
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 14);
  ctx.fillStyle = fill; ctx.fill();
  ctx.strokeStyle = edge; ctx.lineWidth = 1.5; ctx.stroke();
}
function bar(ctx, x, y, w, h, frac, colour, bg = "rgba(255,255,255,0.14)") {
  ctx.beginPath(); ctx.roundRect(x, y, w, h, h / 2); ctx.fillStyle = bg; ctx.fill();
  if (frac > 0) { ctx.beginPath(); ctx.roundRect(x, y, Math.max(h, w * clamp(frac, 0, 1)), h, h / 2); ctx.fillStyle = colour; ctx.fill(); }
}

/** Scale so the maze always fills the viewport width (small depths zoom in). */
export function viewScale(world) {
  return clamp(VIEW.mazeWidth / (world.maze.size * CELL), 0.85, 1.3);
}
export function cameraFor(world) {
  const mazePx = world.maze.size * CELL, scale = viewScale(world);
  const viewW = VIEW.mazeWidth / scale, viewH = (VIEW.height - VIEW.hudHeight) / scale;
  return {
    x: clamp(world.player.x - viewW / 2, 0, Math.max(0, mazePx - viewW)),
    y: clamp(world.player.y - viewH / 2, 0, Math.max(0, mazePx - viewH)),
  };
}

function drawMaze(ctx, world, t) {
  const b = world.biome, cam = cameraFor(world), scale = viewScale(world);
  const top = VIEW.hudHeight / scale, viewH = (VIEW.height - VIEW.hudHeight) / scale, viewW = VIEW.mazeWidth / scale;
  ctx.save();
  ctx.beginPath(); ctx.rect(0, VIEW.hudHeight, VIEW.mazeWidth, VIEW.height - VIEW.hudHeight); ctx.clip();
  ctx.scale(scale, scale);
  ctx.fillStyle = "#060a12"; ctx.fillRect(0, top, viewW, viewH);
  const x0 = Math.max(0, Math.floor(cam.x / CELL) - 1), x1 = Math.min(world.maze.size - 1, Math.ceil((cam.x + viewW) / CELL) + 1);
  const y0 = Math.max(0, Math.floor(cam.y / CELL) - 1), y1 = Math.min(world.maze.size - 1, Math.ceil((cam.y + viewH) / CELL) + 1);
  const pc = { x: Math.floor(world.player.x / CELL), y: Math.floor(world.player.y / CELL) };

  // Floors first, then walls with a raised top face so corridors read instantly.
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const sx = x * CELL - cam.x, sy = top + y * CELL - cam.y;
    if (world.maze.walls[y * world.maze.size + x]) continue;
    ctx.fillStyle = (x + y) % 2 ? b.floor : b.floorAlt;
    ctx.fillRect(sx, sy, CELL, CELL);
    if (hash2(x, y) > 0.72) { ctx.fillStyle = b.water; ctx.beginPath(); ctx.ellipse(sx + CELL / 2, sy + CELL * 0.62, CELL * 0.34, CELL * 0.16, 0, 0, Math.PI * 2); ctx.fill(); }
    ctx.strokeStyle = "rgba(0,0,0,0.18)"; ctx.lineWidth = 1; ctx.strokeRect(sx + 0.5, sy + 0.5, CELL - 1, CELL - 1);
  }
  drawPickups(ctx, world, cam, t, top);
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    if (!world.maze.walls[y * world.maze.size + x]) continue;
    const sx = x * CELL - cam.x, sy = top + y * CELL - cam.y;
    ctx.fillStyle = b.wallEdge; ctx.fillRect(sx, sy + 8, CELL, CELL - 8);
    ctx.fillStyle = b.wall; ctx.fillRect(sx, sy, CELL, CELL - 8);
    ctx.fillStyle = b.wallTop; ctx.fillRect(sx, sy, CELL, 10);
    ctx.fillStyle = "rgba(255,255,255,0.10)"; ctx.fillRect(sx, sy, CELL, 3);
    const h = hash2(x * 3, y * 7);
    // Brick seams so each wall block reads as masonry, not planking.
    ctx.strokeStyle = "rgba(0,0,0,0.35)"; ctx.lineWidth = 1.6;
    ctx.strokeRect(sx + 0.8, sy + 0.8, CELL - 1.6, CELL - 9.6);
    ctx.beginPath();
    ctx.moveTo(sx, sy + CELL * 0.45); ctx.lineTo(sx + CELL, sy + CELL * 0.45);
    ctx.moveTo(sx + CELL * (0.3 + h * 0.4), sy + 10); ctx.lineTo(sx + CELL * (0.3 + h * 0.4), sy + CELL * 0.45);
    ctx.moveTo(sx + CELL * (0.55 - h * 0.3), sy + CELL * 0.45); ctx.lineTo(sx + CELL * (0.55 - h * 0.3), sy + CELL - 8);
    ctx.stroke();
    ctx.strokeStyle = "rgba(0,0,0,0.28)"; ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(sx + 8 + h * 30, sy + 14); ctx.lineTo(sx + 14 + h * 22, sy + 28); ctx.lineTo(sx + 10 + h * 30, sy + 42);
    ctx.stroke();
    if (h > 0.86) drawTorch(ctx, sx + CELL / 2, sy + 26, t + h * 9, b);
  }
  // Chalk marks the player left behind.
  ctx.strokeStyle = "rgba(240,248,255,0.75)"; ctx.lineWidth = 3.4; ctx.lineCap = "round";
  for (const key of world.chalk) {
    const [cx, cy] = key.split(",").map(Number);
    const sx = cx * CELL - cam.x + CELL / 2, sy = top + cy * CELL - cam.y + CELL / 2;
    ctx.beginPath();
    ctx.moveTo(sx - 9, sy - 9); ctx.lineTo(sx + 9, sy + 9);
    ctx.moveTo(sx + 9, sy - 9); ctx.lineTo(sx - 9, sy + 9);
    ctx.stroke();
  }

  // Fog of war: unexplored is near-black, explored-but-distant is dim memory,
  // and the lantern burns a warm hole around the player.
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const d = Math.hypot(x - pc.x, y - pc.y);
    const seen = world.explored[y * world.maze.size + x];
    const a = !seen ? 0.84 : clamp((d - 3.0) / 3.6, 0, 0.40);
    if (a > 0.02) { ctx.fillStyle = `${b.fog}${a})`; ctx.fillRect(x * CELL - cam.x, top + y * CELL - cam.y, CELL, CELL); }
  }
  // The exit, hint route, figures and sparks shine through the fog.
  drawExit(ctx, world, cam, t, top);
  if (world.hintT > 0 && world.hintPath) {
    ctx.fillStyle = `rgba(255,214,110,${0.45 + 0.55 * Math.min(1, world.hintT)})`;
    world.hintPath.forEach((c, i) => {
      const p = cellCentre(c);
      ctx.beginPath(); ctx.arc(p.x - cam.x, top + p.y - cam.y, 7 + Math.sin(t * 6 - i) * 1.8, 0, Math.PI * 2); ctx.fill();
    });
  }
  for (const w of world.wardens) drawWarden(ctx, w.x - cam.x, top + w.y - cam.y, t + w.phase);
  drawPlayer(ctx, world, world.player.x - cam.x, top + world.player.y - cam.y, t);
  for (const p of world.particles) {
    ctx.globalAlpha = clamp(p.life, 0, 1); ctx.fillStyle = p.colour;
    ctx.beginPath(); ctx.arc(p.x - cam.x, top + p.y - cam.y, p.size, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
  const px = world.player.x - cam.x, py = top + world.player.y - cam.y;
  const flicker = 1 + Math.sin(t * 11) * 0.02 + Math.sin(t * 23) * 0.015;
  const oilFrac = world.oil / world.oilMax;
  const radius = CELL * (2.6 + 2.3 * clamp(oilFrac * 1.6, 0, 1)) * flicker;
  const glow = ctx.createRadialGradient(px, py, 10, px, py, radius);
  glow.addColorStop(0, "rgba(255,205,110,0.30)");
  glow.addColorStop(0.55, "rgba(255,180,80,0.12)");
  glow.addColorStop(1, "rgba(255,170,60,0)");
  ctx.fillStyle = glow; ctx.fillRect(0, top, viewW, viewH);
  const vig = ctx.createRadialGradient(px, py, radius * 0.55, px, py, radius * 1.9);
  vig.addColorStop(0, "rgba(0,0,0,0)"); vig.addColorStop(1, "rgba(2,4,10,0.34)");
  ctx.fillStyle = vig; ctx.fillRect(0, top, viewW, viewH);
  ctx.restore();
}

function drawTorch(ctx, x, y, t, b) {
  ctx.fillStyle = "#4a3220"; ctx.fillRect(x - 2.5, y, 5, 13);
  const f = 1 + Math.sin(t * 13) * 0.18;
  const g = ctx.createRadialGradient(x, y - 6, 1, x, y - 6, 26 * f);
  g.addColorStop(0, "rgba(255,220,140,0.85)"); g.addColorStop(0.4, "rgba(255,150,60,0.35)"); g.addColorStop(1, "rgba(255,120,40,0)");
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y - 6, 26 * f, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = b.glow;
  ctx.beginPath(); ctx.ellipse(x, y - 7, 4.5, 8 * f, 0, 0, Math.PI * 2); ctx.fill();
}

function drawPickups(ctx, world, cam, t, top) {
  const at = (c) => { const p = cellCentre(c); return [p.x - cam.x, top + p.y - cam.y]; };
  for (const trap of world.traps) {
    const [x, y] = at(trap);
    ctx.strokeStyle = trap.sprung > 0 ? "#c8f79a" : "rgba(140,220,120,0.75)";
    ctx.lineWidth = 3; ctx.lineCap = "round";
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath(); ctx.moveTo(x + i * 9, y + 14);
      ctx.quadraticCurveTo(x + i * 11, y - 2, x + i * 7, y - 13 - Math.abs(i) * -2); ctx.stroke();
    }
  }
  for (const s of world.shards) {
    if (s.taken) continue;
    const [x, y] = at(s), bob = Math.sin(t * 3 + s.x) * 4;
    const g = ctx.createRadialGradient(x, y + bob, 2, x, y + bob, 34);
    g.addColorStop(0, "rgba(255,220,130,0.8)"); g.addColorStop(1, "rgba(255,190,70,0)");
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y + bob, 34, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#ffd45e"; ctx.strokeStyle = "#fff3c4"; ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x, y - 17 + bob); ctx.lineTo(x + 11, y + bob); ctx.lineTo(x, y + 17 + bob); ctx.lineTo(x - 11, y + bob);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    text(ctx, "SHARD", x, y + 30 + bob, 11, "#ffe9a8", "center");
  }
  for (const f of world.flasks) {
    if (f.taken) continue;
    const [x, y] = at(f);
    ctx.fillStyle = "#7fd4ff"; ctx.beginPath(); ctx.roundRect(x - 8, y - 12, 16, 24, 6); ctx.fill();
    ctx.fillStyle = "#dff4ff"; ctx.fillRect(x - 4, y - 17, 8, 6);
    text(ctx, "OIL", x, y + 24, 11, "#bfe9ff", "center");
  }
  for (const h of world.heartPickups) {
    if (h.taken) continue;
    const [x, y] = at(h), s = 1 + Math.sin(t * 5) * 0.12;
    ctx.save(); ctx.translate(x, y); ctx.scale(s, s); ctx.fillStyle = "#ff6b7a";
    ctx.beginPath();
    ctx.moveTo(0, 12); ctx.bezierCurveTo(-20, -2, -12, -16, 0, -7); ctx.bezierCurveTo(12, -16, 20, -2, 0, 12);
    ctx.fill(); ctx.restore();
  }
}

function drawExit(ctx, world, cam, t, top) {
  const c = cellCentre(world.maze.exit);
  const x = c.x - cam.x, y = top + c.y - cam.y;
  const open = world.exitOpen, pulse = 1 + Math.sin(t * 4) * 0.08;
  // A beam of light so the way out is worth finding — and findable.
  const beam = ctx.createLinearGradient(x, y - 190, x, y);
  beam.addColorStop(0, open ? "rgba(255,236,170,0)" : "rgba(150,170,220,0)");
  beam.addColorStop(1, open ? "rgba(255,236,170,0.5)" : "rgba(150,170,220,0.28)");
  ctx.fillStyle = beam;
  ctx.beginPath(); ctx.moveTo(x - 13, y); ctx.lineTo(x - 34, y - 190); ctx.lineTo(x + 34, y - 190); ctx.lineTo(x + 13, y); ctx.closePath(); ctx.fill();
  const g = ctx.createRadialGradient(x, y, 4, x, y, 52 * pulse);
  g.addColorStop(0, open ? "rgba(255,240,190,0.95)" : "rgba(170,190,235,0.75)");
  g.addColorStop(1, "rgba(255,220,130,0)");
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, 52 * pulse, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = open ? "#ffe9a8" : "#9db4e8"; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.ellipse(x, y, 19, 26, 0, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = "rgba(255,255,255,0.75)"; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.ellipse(x, y, 12, 19, 0, t * 1.5, t * 1.5 + Math.PI * 1.4); ctx.stroke();
  // Label plate above the portal.
  panel(ctx, x - 52, y - 62, 104, 30, open ? "rgba(70,52,8,0.92)" : "rgba(16,24,48,0.92)", open ? "#ffd45e" : "#9db4e8");
  text(ctx, open ? "★ EXIT ★" : `EXIT ${world.shardsGot}/${world.shardsNeeded}`, x, y - 46, 17, open ? "#ffe9a8" : "#c9d8ff", "center");
}

function drawPlayer(ctx, world, x, y, t) {
  const p = world.player;
  if (p.hurtT > 0 && Math.floor(t * 14) % 2 === 0) ctx.globalAlpha = 0.45;
  ctx.fillStyle = "rgba(0,0,0,0.4)";
  ctx.beginPath(); ctx.ellipse(x, y + 20, 17, 6, 0, 0, Math.PI * 2); ctx.fill();
  const bob = p.moving ? Math.abs(Math.sin(t * 11)) * 3 : Math.sin(t * 2.4) * 1.2;
  // Cloak
  ctx.fillStyle = "#b3402e";
  ctx.beginPath();
  ctx.moveTo(x, y - 24 - bob);
  ctx.quadraticCurveTo(x + 17, y - 8 - bob, x + 14, y + 20);
  ctx.quadraticCurveTo(x, y + 25, x - 14, y + 20);
  ctx.quadraticCurveTo(x - 17, y - 8 - bob, x, y - 24 - bob);
  ctx.fill();
  ctx.fillStyle = "#8f2f20";
  ctx.beginPath(); ctx.ellipse(x, y + 12, 13, 9, 0, 0, Math.PI); ctx.fill();
  // Hood + face
  ctx.fillStyle = "#7c281a"; ctx.beginPath(); ctx.arc(x, y - 15 - bob, 12.5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#f2c99a"; ctx.beginPath(); ctx.arc(x + p.facing * 2, y - 13 - bob, 8.5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#2b1c12";
  ctx.beginPath(); ctx.arc(x + p.facing * 5, y - 14 - bob, 1.7, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(x + p.facing * 0.5, y - 14 - bob, 1.7, 0, Math.PI * 2); ctx.fill();
  // Lantern, swinging as you walk
  const swing = p.moving ? Math.sin(t * 11) * 5 : Math.sin(t * 2.4) * 2;
  const lx = x + p.facing * 19, ly = y + 4 - bob + Math.abs(swing) * 0.4;
  ctx.strokeStyle = "#3a2a18"; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(x + p.facing * 10, y - 2 - bob); ctx.lineTo(lx, ly - 9); ctx.stroke();
  const g = ctx.createRadialGradient(lx, ly, 2, lx, ly, 30);
  g.addColorStop(0, "rgba(255,230,160,0.95)"); g.addColorStop(1, "rgba(255,190,80,0)");
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(lx, ly, 30, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#2e2114"; ctx.beginPath(); ctx.roundRect(lx - 6, ly - 9, 12, 17, 3); ctx.fill();
  ctx.fillStyle = "#ffd98a"; ctx.beginPath(); ctx.roundRect(lx - 3.5, ly - 5, 7, 10, 2); ctx.fill();
  ctx.globalAlpha = 1;
}

function drawWarden(ctx, x, y, t) {
  const bob = Math.sin(t * 2) * 3;
  ctx.fillStyle = "rgba(0,0,0,0.45)";
  ctx.beginPath(); ctx.ellipse(x, y + 20, 16, 6, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#171126";
  ctx.beginPath();
  ctx.moveTo(x, y - 30 + bob);
  ctx.quadraticCurveTo(x + 19, y - 6 + bob, x + 15, y + 21);
  ctx.quadraticCurveTo(x, y + 15, x - 15, y + 21);
  ctx.quadraticCurveTo(x - 19, y - 6 + bob, x, y - 30 + bob);
  ctx.fill();
  ctx.strokeStyle = "rgba(150,110,255,0.55)"; ctx.lineWidth = 2; ctx.stroke();
  const glow = 0.65 + Math.sin(t * 6) * 0.35;
  ctx.fillStyle = `rgba(255,70,60,${glow})`;
  ctx.beginPath(); ctx.arc(x - 5, y - 16 + bob, 2.6, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(x + 5, y - 16 + bob, 2.6, 0, Math.PI * 2); ctx.fill();
  text(ctx, "WARDEN", x, y - 42 + bob, 10, "rgba(255,150,140,0.9)", "center");
}

function drawHud(ctx, world) {
  ctx.fillStyle = "#0a1120"; ctx.fillRect(0, 0, VIEW.width, VIEW.hudHeight);
  ctx.fillStyle = "rgba(246,196,83,0.5)"; ctx.fillRect(0, VIEW.hudHeight - 2, VIEW.width, 2);
  text(ctx, "LANTERNDEEP", 18, 22, 21, "#f6c453");
  text(ctx, `Depth ${world.level} · ${world.biome.name}`, 18, 47, 15, "#c9d4e8", "left", "normal");
  const stats = [
    ["TIME", formatTime(world.time), "#ffffff"],
    ["STEPS", String(world.steps), "#ffffff"],
    ["◆ SHARDS", `${world.shardsGot} / ${world.shardsNeeded}`, "#ffd45e"],
    ["★ SCORE", String(world.score), "#ffe9a8"],
  ];
  stats.forEach(([label, value, colour], i) => {
    const x = 330 + i * 158;
    text(ctx, label, x, 19, 13, "#8fa3c4", "center");
    text(ctx, value, x, 45, 27, colour, "center");
  });
  // Hearts + oil on the right of the bar
  let hearts = "";
  for (let i = 0; i < Math.max(3, world.hearts); i++) hearts += i < world.hearts ? "♥" : "♡";
  text(ctx, hearts, 1128, 20, 24, "#ff6b7a", "center");
  text(ctx, "LANTERN OIL", 1032, 45, 12, "#8fa3c4", "center");
  bar(ctx, 1080, 39, 176, 13, world.oil / world.oilMax, world.oil < 25 ? "#ff6b5e" : "#f6c453");
  text(ctx, `${Math.ceil(world.oil)}s`, 1168, 45, 13, "#0a1120", "center");
}

/** The map that fills as you explore: only corridors your lantern has seen are drawn. */
function drawMinimap(ctx, world, x, y, w, t) {
  const size = world.maze.size, cell = w / size, h = cell * size;
  panel(ctx, x - 10, y - 34, w + 20, h + 58);
  text(ctx, "MAP — fills as you explore", x + w / 2, y - 17, 16, "#f6c453", "center");
  ctx.fillStyle = "#070d18"; ctx.fillRect(x, y, w, h);
  for (let cy = 0; cy < size; cy++) for (let cx = 0; cx < size; cx++) {
    if (!world.explored[cy * size + cx]) continue;
    ctx.fillStyle = world.maze.walls[cy * size + cx] ? "#2c4258" : "#d9c491";
    ctx.fillRect(x + cx * cell, y + cy * cell, Math.ceil(cell), Math.ceil(cell));
  }
  ctx.fillStyle = "#ffd45e";
  for (const key of world.chalk) {
    const [cx, cy] = key.split(",").map(Number);
    ctx.fillRect(x + cx * cell + cell * 0.25, y + cy * cell + cell * 0.25, cell * 0.5, cell * 0.5);
  }
  for (const s of world.shards) if (!s.taken && world.explored[s.y * size + s.x]) {
    ctx.fillStyle = "#ffb020";
    ctx.beginPath(); ctx.arc(x + (s.x + 0.5) * cell, y + (s.y + 0.5) * cell, cell * 0.42, 0, Math.PI * 2); ctx.fill();
  }
  const ex = world.maze.exit;
  if (world.explored[ex.y * size + ex.x] || world.exitOpen) {
    const pulse = cell * (0.55 + Math.sin(t * 5) * 0.14);
    ctx.fillStyle = world.exitOpen ? "#7dff8a" : "#9db4e8";
    ctx.beginPath(); ctx.arc(x + (ex.x + 0.5) * cell, y + (ex.y + 0.5) * cell, pulse, 0, Math.PI * 2); ctx.fill();
    text(ctx, "EXIT", x + (ex.x + 0.5) * cell, y + ex.y * cell - 6, 12, world.exitOpen ? "#7dff8a" : "#c9d8ff", "center");
  }
  const px = x + (world.player.x / CELL) * cell, py = y + (world.player.y / CELL) * cell;
  ctx.fillStyle = "#ff5347"; ctx.strokeStyle = "#fff"; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(px, py, Math.max(4.5, cell * 0.45), 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  text(ctx, `Explored ${world.exploredPct}%  ·  par ${formatTime(world.par)}`, x + w / 2, y + h + 14, 14, "#c9d4e8", "center", "normal");
  return h + 58;
}

function drawSidebar(ctx, world, t) {
  const x = VIEW.mazeWidth;
  ctx.fillStyle = "#0c1424"; ctx.fillRect(x, VIEW.hudHeight, VIEW.width - x, VIEW.height - VIEW.hudHeight);
  ctx.fillStyle = "rgba(246,196,83,0.35)"; ctx.fillRect(x, VIEW.hudHeight, 2, VIEW.height - VIEW.hudHeight);
  const mapH = drawMinimap(ctx, world, x + 60, VIEW.hudHeight + 44, 240, t);
  let y = VIEW.hudHeight + 44 + mapH + 16;
  // Objective + compass bearing to the next goal
  panel(ctx, x + 18, y, 324, 76);
  text(ctx, "OBJECTIVE", x + 34, y + 18, 13, "#8fa3c4");
  const goal = world.shards.find((s) => !s.taken) || world.maze.exit;
  const gc = cellCentre(goal);
  const distCells = Math.round(Math.hypot(gc.x - world.player.x, gc.y - world.player.y) / CELL);
  const angle = Math.atan2(gc.y - world.player.y, gc.x - world.player.x);
  text(ctx, world.exitOpen ? "Reach the EXIT portal!" : `Find ${world.shardsNeeded - world.shardsGot} more Sun Shard(s)`,
    x + 34, y + 42, 18, world.exitOpen ? "#7dff8a" : "#ffe9a8");
  text(ctx, `then escape before the oil dies`, x + 34, y + 63, 14, "#c9d4e8", "left", "normal");
  ctx.save(); ctx.translate(x + 306, y + 38); ctx.rotate(angle);
  ctx.fillStyle = "#f6c453";
  ctx.beginPath(); ctx.moveTo(16, 0); ctx.lineTo(-9, -8); ctx.lineTo(-4, 0); ctx.lineTo(-9, 8); ctx.closePath(); ctx.fill();
  ctx.restore();
  text(ctx, `${distCells} cells`, x + 306, y + 64, 12, "#8fa3c4", "center", "normal");
  y += 92;
  // Tools that change the route
  panel(ctx, x + 18, y, 324, 118);
  text(ctx, "TOOLS", x + 34, y + 18, 13, "#8fa3c4");
  const tools = [
    ["H", "Compass hint — true route, costs oil"],
    ["C", "Chalk mark — never lose the way back"],
    ["Shift", "Sprint — stamina drains"],
    ["Click", "Walk explored corridors"],
  ];
  tools.forEach(([key, label], i) => {
    const ty = y + 42 + i * 20;
    panel(ctx, x + 34, ty - 9, key.length > 2 ? 52 : 30, 18, "rgba(246,196,83,0.16)", "rgba(246,196,83,0.5)");
    text(ctx, key, x + 34 + (key.length > 2 ? 26 : 15), ty, 12, "#ffe9a8", "center");
    text(ctx, label, x + 96, ty, 14.5, "#e8eef8", "left", "normal");
  });
  y += 132;
  bar(ctx, x + 34, y, 292, 10, world.stamina, "#7fd4ff");
  text(ctx, "stamina", x + 34, y + 22, 12, "#8fa3c4", "left", "normal");
  text(ctx, "WASD / arrows move · P pause · R restart · M mute", x + 180, VIEW.height - 18, 13, "#7186a8", "center", "normal");
}

export function drawGame(ctx, world, ui) {
  drawMaze(ctx, world, ui.t);
  drawHud(ctx, world);
  drawSidebar(ctx, world, ui.t);
  if (world.messageT > 0 && ui.screen === "playing") {
    ctx.font = `bold 21px ${FONT}`;
    const w = ctx.measureText(world.message).width + 44;
    panel(ctx, (VIEW.mazeWidth - w) / 2, VIEW.height - 62, w, 42, "rgba(9,14,26,0.9)");
    text(ctx, world.message, VIEW.mazeWidth / 2, VIEW.height - 40, 21, "#ffe9a8", "center");
  }
  if (ui.screen === "title") drawTitle(ctx, world, ui);
  if (ui.screen === "paused") drawOverlay(ctx, "PAUSED", ["Your lantern waits.", "P or Esc to resume · R to restart this depth"]);
  if (ui.screen === "won") drawWon(ctx, world, ui);
  if (ui.screen === "lost") drawLost(ctx, world, ui);
}

function drawTitle(ctx, world, ui) {
  ctx.fillStyle = "rgba(4,8,16,0.55)"; ctx.fillRect(0, 0, VIEW.mazeWidth, VIEW.height);
  panel(ctx, 110, 96, 700, 528, "rgba(8,13,25,0.94)", "rgba(246,196,83,0.7)");
  text(ctx, "LANTERNDEEP", 460, 158, 58, "#f6c453", "center");
  text(ctx, "— THE SUNKEN MAZE —", 460, 202, 22, "#c9d4e8", "center");
  const lines = [
    "Descend through ever-deeper mazes by lantern light.",
    "Gather the Sun Shards to unseal the EXIT, fill your map",
    "as you explore, and escape before the oil runs dry.",
    "Wardens and thorns punish the wrong turn.",
  ];
  lines.forEach((line, i) => text(ctx, line, 460, 246 + i * 27, 19, "#e8eef8", "center", "normal"));
  text(ctx, "CHOOSE YOUR DESCENT  (keys 1 · 2 · 3)", 460, 378, 15, "#8fa3c4", "center");
  Object.entries(DIFFICULTIES).forEach(([id, cfg], i) => {
    const bx = 150 + i * 222, selected = ui.difficulty === id;
    panel(ctx, bx, 398, 202, 86, selected ? "rgba(246,196,83,0.22)" : "rgba(255,255,255,0.05)",
      selected ? "#ffd45e" : "rgba(160,180,215,0.4)");
    text(ctx, `${i + 1}  ${cfg.label}`, bx + 101, 424, 21, selected ? "#ffe9a8" : "#e8eef8", "center");
    text(ctx, cfg.blurb, bx + 101, 452, 13.5, "#aebdd6", "center", "normal");
  });
  panel(ctx, 310, 508, 300, 54, "rgba(246,196,83,0.9)", "#ffe9a8");
  text(ctx, "▶  BEGIN THE DESCENT", 460, 536, 23, "#241a05", "center");
  text(ctx, "Enter or click to start · WASD move · H compass · C chalk", 460, 596, 15, "#8fa3c4", "center", "normal");
  if (ui.best) text(ctx, `Best score ${ui.best.score} · deepest Depth ${ui.best.depth}`, 460, 620, 15, "#ffd45e", "center", "normal");
}

function drawOverlay(ctx, title, lines) {
  ctx.fillStyle = "rgba(4,8,16,0.62)"; ctx.fillRect(0, 0, VIEW.mazeWidth, VIEW.height);
  panel(ctx, 210, 250, 500, 210, "rgba(8,13,25,0.95)", "rgba(246,196,83,0.7)");
  text(ctx, title, 460, 312, 42, "#f6c453", "center");
  lines.forEach((line, i) => text(ctx, line, 460, 366 + i * 30, 19, "#e8eef8", "center", "normal"));
}

function drawWon(ctx, world, ui) {
  const s = world.winStats || { time: world.time, steps: world.steps, shards: world.shardsGot, explored: world.exploredPct, hints: world.hintsUsed, timeBonus: 0, stars: 1, total: world.score };
  ctx.fillStyle = "rgba(4,10,8,0.5)"; ctx.fillRect(0, 0, VIEW.mazeWidth, VIEW.height);
  panel(ctx, 170, 120, 580, 480, "rgba(8,16,14,0.95)", "rgba(125,255,138,0.65)");
  text(ctx, "★ DEPTH CLEARED ★", 460, 176, 44, "#7dff8a", "center");
  text(ctx, `${world.biome.name} · Depth ${world.level}`, 460, 218, 20, "#c9d4e8", "center", "normal");
  text(ctx, "★★★".slice(0, s.stars) + "☆☆☆".slice(0, 3 - s.stars), 460, 262, 46, "#ffd45e", "center");
  const rows = [
    ["Time", `${formatTime(s.time)}  (par ${formatTime(world.par)})`],
    ["Steps counted", String(s.steps)],
    ["◆ Sun Shards", `${s.shards} / ${world.shardsNeeded}`],
    ["Map explored", `${s.explored}%`],
    ["Compass hints", String(s.hints)],
    ["Time bonus", `+${s.timeBonus}`],
    ["★ SCORE", String(s.total)],
  ];
  rows.forEach(([label, value], i) => {
    const y = 312 + i * 34;
    text(ctx, label, 270, y, 19, "#aebdd6", "left", "normal");
    text(ctx, value, 650, y, 20, i === rows.length - 1 ? "#ffe9a8" : "#ffffff", "right");
  });
  panel(ctx, 300, 540, 320, 46, "rgba(125,255,138,0.9)", "#d8ffd8");
  text(ctx, `▶  DESCEND TO DEPTH ${world.level + 1}`, 460, 564, 20, "#0a2410", "center");
}

function drawLost(ctx, world, ui) {
  ctx.fillStyle = "rgba(10,4,6,0.58)"; ctx.fillRect(0, 0, VIEW.mazeWidth, VIEW.height);
  panel(ctx, 190, 170, 540, 380, "rgba(16,8,12,0.95)", "rgba(255,107,94,0.65)");
  text(ctx, "THE LIGHT DIES", 460, 232, 42, "#ff8a7a", "center");
  text(ctx, world.oil <= 0 ? "Out of lantern oil in the dark." : "The wardens claimed another lantern.",
    460, 278, 19, "#e8eef8", "center", "normal");
  const rows = [
    ["Depth reached", String(world.level)],
    ["Survived", formatTime(world.time)],
    ["Steps counted", String(world.steps)],
    ["◆ Sun Shards", `${world.shardsGot} / ${world.shardsNeeded}`],
    ["Map explored", `${world.exploredPct}%`],
    ["★ Score", String(world.score)],
  ];
  rows.forEach(([label, value], i) => {
    const y = 326 + i * 32;
    text(ctx, label, 290, y, 18, "#c4aeb2", "left", "normal");
    text(ctx, value, 630, y, 19, "#ffffff", "right");
  });
  text(ctx, "Press Enter to relight and try this depth again", 460, 532, 17, "#ffd45e", "center");
}
