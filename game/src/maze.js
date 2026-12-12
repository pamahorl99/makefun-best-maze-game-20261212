// Maze generation and solving. A recursive-backtracker carves a perfect maze on the odd
// lattice, then "braiding" knocks through a few extra walls so loops reward route choices
// instead of forcing one corridor. BFS gives distances, the solution, and click-to-move paths.

import { shuffle } from "./random.js";

export const DIRS = [
  { dx: 1, dy: 0, name: "east" }, { dx: -1, dy: 0, name: "west" },
  { dx: 0, dy: 1, name: "south" }, { dx: 0, dy: -1, name: "north" },
];

/** Generate a maze of odd `size`. Returns { size, walls:Uint8Array, start, exit }. */
export function generateMaze(rng, size, braid = 0.14) {
  const walls = new Uint8Array(size * size).fill(1);
  const at = (x, y) => y * size + x;
  const stack = [{ x: 1, y: 1 }];
  walls[at(1, 1)] = 0;
  while (stack.length) {
    const cur = stack[stack.length - 1];
    const options = shuffle(rng, DIRS)
      .map((d) => ({ x: cur.x + d.dx * 2, y: cur.y + d.dy * 2, wx: cur.x + d.dx, wy: cur.y + d.dy }))
      .filter((n) => n.x > 0 && n.y > 0 && n.x < size - 1 && n.y < size - 1 && walls[at(n.x, n.y)] === 1);
    if (!options.length) { stack.pop(); continue; }
    const next = options[0];
    walls[at(next.wx, next.wy)] = 0;
    walls[at(next.x, next.y)] = 0;
    stack.push({ x: next.x, y: next.y });
  }
  // Braid: open some dead ends into loops (a wrong turn can loop back, at a time cost).
  for (let y = 1; y < size - 1; y++) for (let x = 1; x < size - 1; x++) {
    if (walls[at(x, y)] || openNeighbours(walls, size, x, y).length !== 1) continue;
    if (rng() > braid) continue;
    const closed = DIRS.filter((d) => walls[at(x + d.dx, y + d.dy)] === 1
      && x + d.dx * 2 > 0 && y + d.dy * 2 > 0 && x + d.dx * 2 < size - 1 && y + d.dy * 2 < size - 1
      && walls[at(x + d.dx * 2, y + d.dy * 2)] === 0);
    if (closed.length) { const d = closed[Math.floor(rng() * closed.length)]; walls[at(x + d.dx, y + d.dy)] = 0; }
  }
  const start = { x: 1, y: 1 };
  // Exit = the open cell farthest (by corridor distance) from the start: a real journey.
  const dist = distances(walls, size, start);
  let exit = start, best = -1;
  for (let y = 1; y < size - 1; y++) for (let x = 1; x < size - 1; x++) {
    if (!walls[at(x, y)] && dist[at(x, y)] > best) { best = dist[at(x, y)]; exit = { x, y }; }
  }
  return { size, walls, start, exit };
}

export function isOpen(maze, x, y) {
  return x >= 0 && y >= 0 && x < maze.size && y < maze.size && maze.walls[y * maze.size + x] === 0;
}
export function openNeighbours(walls, size, x, y) {
  return DIRS.filter((d) => {
    const nx = x + d.dx, ny = y + d.dy;
    return nx >= 0 && ny >= 0 && nx < size && ny < size && walls[ny * size + nx] === 0;
  }).map((d) => ({ x: x + d.dx, y: y + d.dy }));
}
/** BFS corridor distances from `from` (-1 = unreachable / wall). */
export function distances(walls, size, from) {
  const dist = new Int32Array(size * size).fill(-1);
  const queue = [from]; dist[from.y * size + from.x] = 0;
  for (let head = 0; head < queue.length; head++) {
    const cur = queue[head];
    for (const n of openNeighbours(walls, size, cur.x, cur.y)) {
      if (dist[n.y * size + n.x] === -1) { dist[n.y * size + n.x] = dist[cur.y * size + cur.x] + 1; queue.push(n); }
    }
  }
  return dist;
}
/** Shortest corridor path from -> to as a cell list (inclusive), or [] if none. */
export function findPath(maze, from, to) {
  if (!isOpen(maze, to.x, to.y)) return [];
  const size = maze.size, prev = new Int32Array(size * size).fill(-2);
  const queue = [from]; prev[from.y * size + from.x] = -1;
  for (let head = 0; head < queue.length; head++) {
    const cur = queue[head];
    if (cur.x === to.x && cur.y === to.y) break;
    for (const n of openNeighbours(maze.walls, size, cur.x, cur.y)) {
      if (prev[n.y * size + n.x] === -2) { prev[n.y * size + n.x] = cur.y * size + cur.x; queue.push(n); }
    }
  }
  if (prev[to.y * size + to.x] === -2) return [];
  const path = [];
  for (let cur = to.y * size + to.x; cur !== -1; cur = prev[cur]) path.push({ x: cur % size, y: Math.floor(cur / size) });
  return path.reverse();
}
/** Dead-end cells (one open neighbour), farthest first — natural homes for shards and traps. */
export function deadEnds(maze, from) {
  const dist = distances(maze.walls, maze.size, from), out = [];
  for (let y = 1; y < maze.size - 1; y++) for (let x = 1; x < maze.size - 1; x++) {
    if (isOpen(maze, x, y) && openNeighbours(maze.walls, maze.size, x, y).length === 1
      && !(x === maze.start.x && y === maze.start.y) && !(x === maze.exit.x && y === maze.exit.y)) {
      out.push({ x, y, dist: dist[y * maze.size + x] });
    }
  }
  return out.sort((a, b) => b.dist - a.dist);
}
export function openCells(maze) {
  const out = [];
  for (let y = 0; y < maze.size; y++) for (let x = 0; x < maze.size; x++) if (isOpen(maze, x, y)) out.push({ x, y });
  return out;
}
