// Keyboard, mouse and touch input. Held keys become a movement vector each frame;
// one-shot actions (hint, chalk, pause…) are queued for the main loop to consume.

import { KEYS } from "./config.js";

export class Input {
  constructor(canvas, onPointer) {
    this.held = new Set();
    this.actions = [];
    this.touchDir = null;
    addEventListener("keydown", (e) => {
      if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(e.code)) e.preventDefault();
      if (e.repeat) return;
      this.held.add(e.code);
      const action = { KeyH: "hint", KeyC: "chalk", KeyP: "pause", Escape: "pause", KeyR: "restart",
        KeyM: "mute", Enter: "confirm", Space: "confirm", KeyN: "next", Digit1: "diff1", Digit2: "diff2", Digit3: "diff3" }[e.code];
      if (action) this.actions.push(action);
    });
    addEventListener("keyup", (e) => this.held.delete(e.code));
    addEventListener("blur", () => this.held.clear());
    canvas.addEventListener("pointerdown", (e) => {
      const rect = canvas.getBoundingClientRect();
      const x = ((e.clientX - rect.left) / rect.width) * canvas.width;
      const y = ((e.clientY - rect.top) / rect.height) * canvas.height;
      onPointer(x, y, e.button);
    });
    document.querySelectorAll("#touchpad button").forEach((btn) => {
      const dir = btn.dataset.dir;
      btn.addEventListener("pointerdown", (e) => { e.preventDefault(); this.touchDir = dir; });
      btn.addEventListener("pointerup", () => { if (this.touchDir === dir) this.touchDir = null; });
      btn.addEventListener("pointerleave", () => { if (this.touchDir === dir) this.touchDir = null; });
    });
  }
  vector() {
    let x = 0, y = 0;
    if (KEYS.left.some((k) => this.held.has(k))) x -= 1;
    if (KEYS.right.some((k) => this.held.has(k))) x += 1;
    if (KEYS.up.some((k) => this.held.has(k))) y -= 1;
    if (KEYS.down.some((k) => this.held.has(k))) y += 1;
    if (this.touchDir === "left") x = -1;
    if (this.touchDir === "right") x = 1;
    if (this.touchDir === "up") y = -1;
    if (this.touchDir === "down") y = 1;
    return { x, y, sprint: this.held.has("ShiftLeft") || this.held.has("ShiftRight") };
  }
  drainActions() { const out = this.actions; this.actions = []; return out; }
}
