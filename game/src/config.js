// Lanterndeep tuning: canvas layout, the three depths (biomes), difficulty presets,
// and every number the rules use. One place to balance the whole game.

export const VIEW = { width: 1280, height: 720, mazeWidth: 920, hudHeight: 64 };
export const CELL = 56;               // world pixels per maze cell
export const PLAYER_RADIUS = 15;
export const WALK_SPEED = 215;        // px/s
export const SPRINT_SPEED = 330;
export const SENTRY_SPEED = 118;
export const STEP_PX = CELL;          // one counted "step" per cell travelled

export const DIFFICULTIES = {
  wanderer: { label: "Wanderer", sizeBonus: -2, shards: 2, sentries: 0, traps: 2, oil: 150, hintCost: 4, blurb: "Gentle depths, no wardens" },
  explorer: { label: "Explorer", sizeBonus: 0, shards: 3, sentries: 1, traps: 5, oil: 120, hintCost: 6, blurb: "The intended descent" },
  deep:     { label: "Deep",     sizeBonus: 3, shards: 4, sentries: 2, traps: 9, oil: 95,  hintCost: 8, blurb: "Dark, watched, unforgiving" },
};

// Each depth re-skins the maze and adds a rule twist, so deeper levels feel new, not just bigger.
export const BIOMES = [
  {
    id: "sunken", name: "The Sunken Halls", twist: "Gather the Sun Shards to unseal the EXIT",
    floor: "#77643f", floorAlt: "#826f47", wall: "#4a6d8c", wallTop: "#7ba3c4", wallEdge: "#101c29",
    accent: "#f6c453", glow: "#ffd98a", water: "rgba(64,150,190,0.20)", fog: "rgba(4,10,20,",
  },
  {
    id: "ember", name: "The Ember Vaults", twist: "Wardens patrol — a touch costs a heart",
    floor: "#7d5f3c", floorAlt: "#8a6a44", wall: "#7d4a36", wallTop: "#b57a58", wallEdge: "#1d100c",
    accent: "#ff9a3d", glow: "#ffc46b", water: "rgba(255,110,40,0.16)", fog: "rgba(16,6,4,",
  },
  {
    id: "verdant", name: "The Verdant Hollow", twist: "Thorn traps slow you — chalk marks your way back",
    floor: "#6f6a3f", floorAlt: "#7c7648", wall: "#4d7d59", wallTop: "#7cb588", wallEdge: "#0d1c12",
    accent: "#a8e063", glow: "#d8f79a", water: "rgba(90,200,130,0.15)", fog: "rgba(4,16,9,",
  },
];

export const SCORE = { shard: 250, oilFlask: 60, heart: 120, secondLeft: 8, stepPenalty: 1, hintPenalty: 90, chalkBonus: 0 };
export const KEYS = {
  up: ["ArrowUp", "KeyW"], down: ["ArrowDown", "KeyS"],
  left: ["ArrowLeft", "KeyA"], right: ["ArrowRight", "KeyD"],
};
export function biomeForLevel(level) { return BIOMES[(level - 1) % BIOMES.length]; }
export function mazeSizeForLevel(level, difficulty) {
  const base = 13 + Math.min(12, (level - 1) * 2);
  const size = base + DIFFICULTIES[difficulty].sizeBonus;
  return Math.max(11, size % 2 === 1 ? size : size + 1);
}
export function parSeconds(level, size) { return Math.round(size * size * 0.36 + level * 10); }
