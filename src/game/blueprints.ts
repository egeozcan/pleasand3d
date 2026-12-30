/* One horizontal slice per floor, north at the top. Only the name and
   material bytes belong to the valley. The drawing desk is temporary. */
import { M } from "../sim/mats.ts";
import type { ToolId } from "./wishes.ts";

export const SIDE = 32, AREA = SIDE * SIDE, VOLUME = SIDE * AREA;
export const MAX_PLANS = 32, MAX_INK = 4096, MAX_FILE = 256 * 1024;
export interface Blueprint { name: string; cells: Uint8Array }
export const blank = (name: string): Blueprint => ({ name, cells: new Uint8Array(VOLUME) });
export const layer = (plan: Blueprint, y: number) => plan.cells.subarray(y * AREA, (y + 1) * AREA);

/* Use the tools' names on disk. A brush which summons a person, a storm
   or a whole building cannot be represented by one material. */
export const brushes = new Map<ToolId, number>([
  ["wood", M.PLANK], ["stone", M.BRICK], ["glass", M.GLASS], ["ice", M.ICE],
  ["sand", M.SAND], ["water", M.WATER], ["honey", M.HONEY], ["oil", M.OIL],
  ["lava", M.LAVA], ["acid", M.ACID], ["soap", M.SOAP], ["seed", M.SEED],
  ["turf", M.TURF], ["moss", M.SPRINGMOSS], ["glowcap", M.GLOWCAP],
  ["gunpowder", M.GUNPOWDER], ["popseed", M.POPSEED], ["gas", M.GAS], ["thermite", M.THERMITE],
  ["spring", M.FAUCET], ["drain", M.DRAIN], ["cloner", M.CLONER],
]);
export const brushFor = new Map([...brushes].map(([tool, mat]) => [mat, tool]));

export function validName(name: unknown): name is string {
  return typeof name === "string" && name.length > 0 && name.length <= 40 &&
    name === name.trim() && !/[\x00-\x1f\x7f-\x9f]/.test(name);
}

export function validCells(cells: unknown): cells is Uint8Array {
  if (!(cells instanceof Uint8Array) || cells.length !== VOLUME) return false;
  let n = 0;
  for (const m of cells) if (m && (!brushFor.has(m) || ++n > MAX_INK)) return false;
  return true;
}

export function readLibrary(value: unknown): Blueprint[] {
  if (value === undefined) return []; // old valleys
  if (!Array.isArray(value) || value.length > MAX_PLANS) throw Error("Invalid blueprint library.");
  const plans: Blueprint[] = [];
  for (const p of value) {
    if (!validName(p?.name) || !validCells(p.cells)) throw Error("Invalid saved blueprint.");
    plans.push({ name: p.name, cells: p.cells.slice() });
  }
  return plans;
}

export function exportPlan(p: Blueprint) {
  const cells: [number, ToolId][] = [];
  p.cells.forEach((m, i) => { if (m) cells.push([i, brushFor.get(m)!]); });
  return JSON.stringify({ format: "pleasand3d-blueprint", version: 1, blueprint: { name: p.name, cells } });
}

// Pleasand v1, from the 2D game's world.ts. Its material numbers are unrelated to ours.
const original = new Map<number, ToolId>([
  [1, "sand"], [2, "water"], [3, "oil"], [4, "wood"], [6, "lava"], [7, "stone"],
  [10, "ice"], [11, "gunpowder"], [12, "acid"], [14, "spring"], [15, "drain"],
  [18, "glass"], [20, "cloner"], [21, "gas"], [23, "seed"], [44, "stone"],
  [55, "turf"], [62, "honey"], [73, "soap"], [78, "moss"], [79, "glowcap"],
  [83, "popseed"], [100, "thermite"],
]);
export function importPlan(text: string): Blueprint {
  if (text.length > MAX_FILE) throw Error("That blueprint is too large.");
  let doc;
  try { doc = JSON.parse(text); } catch { throw Error("Couldn’t read this JSON file."); }
  const flat = doc?.format === "pleasand-blueprint";
  if (doc?.version !== 1 || (!flat && doc.format !== "pleasand3d-blueprint"))
    throw Error("Choose a Pleasand blueprint file (version 1).");
  const { name, cells } = doc.blueprint ?? {};
  if (!validName(name)) throw Error("A blueprint needs a name of 1–40 characters.");
  if (!Array.isArray(cells) || cells.length > MAX_INK) throw Error("Invalid blueprint size.");
  const p = blank(name);
  if (flat) {
    if (cells.length !== AREA) throw Error("Expected a 32 × 32 Pleasand blueprint.");
    cells.forEach((m, i) => {
      if (m === 0) return;
      const tool = original.get(m);
      if (!tool) throw Error("That 2D plan uses a material unavailable in 3D Blueprints.");
      layer(p, SIDE - 1 - Math.floor(i / SIDE))[i % SIDE + SIDE * (SIDE / 2)] = brushes.get(tool)!;
    });
  } else {
    for (const cell of cells) {
      if (!Array.isArray(cell) || cell.length !== 2) throw Error("Invalid blueprint cell.");
      const [i, tool] = cell, m = brushes.get(tool);
      if (!Number.isInteger(i) || i < 0 || i >= VOLUME || p.cells[i]) throw Error("Invalid or repeated blueprint position.");
      if (!m) throw Error("Unknown blueprint material.");
      p.cells[i] = m;
    }
  }
  return p;
}

export interface Point { x: number; z: number }
export function stroke(slice: Uint8Array, from: Point, to: Point, mat: number) {
  const dx = to.x - from.x, dz = to.z - from.z, n = Math.max(1, Math.abs(dx), Math.abs(dz));
  for (let k = 0; k <= n; k++) {
    const x = from.x + Math.round(dx * k / n), z = from.z + Math.round(dz * k / n);
    slice[z * SIDE + x] = mat;
  }
}

interface Change { y: number; pixels: Uint8Array }
export class History {
  plan: Blueprint;
  past: Change[] = [];
  future: Change[] = [];
  constructor(plan: Blueprint) { this.plan = plan; }

  /* Work on a private slice until pointer-up. Even a save halfway through
     a stroke can only see a complete, validated plan. */
  commit(y: number, pixels: Uint8Array, unlocked: ReadonlySet<ToolId>) {
    const current = layer(this.plan, y);
    let delta = 0, changed = false;
    for (let i = 0; i < AREA; i++) {
      const m = pixels[i];
      if (current[i] === m) continue;
      if (m && !unlocked.has(brushFor.get(m)!)) throw Error("That layer uses a locked material.");
      delta += Number(!!m) - Number(!!current[i]);
      changed = true;
    }
    if (!changed) return false;
    if (delta > 0 && this.plan.cells.reduce((n, m) => n + Number(!!m), delta) > MAX_INK)
      throw Error(`Over ${MAX_INK} blocks. The last change was left out.`);
    this.past.push({ y, pixels: current.slice() });
    if (this.past.length > 50) this.past.shift();
    this.future.length = 0;
    current.set(pixels);
    return true;
  }

  apply(redo: boolean) {
    const change = (redo ? this.future : this.past).pop();
    if (!change) return;
    const { y, pixels } = change, current = layer(this.plan, y);
    (redo ? this.past : this.future).push({ y, pixels: current.slice() });
    current.set(pixels);
    return y;
  }
}

/* A little bath with a wooden rim, four corner posts and a step down.
   Everyone can make one with the two brushes they start with. */
export function duckBath() {
  const p = blank("The duck bath");
  for (let z = -4; z <= 4; z++) for (let x = -6; x <= 6; x++) {
    const i = 16 + x + (16 + z) * SIDE, corner = Math.abs(x) === 6 && Math.abs(z) === 4;
    const rim = Math.abs(x) === 6 || Math.abs(z) === 4;
    layer(p, 0)[i] = M.PLANK;
    layer(p, 1)[i] = layer(p, 2)[i] = rim ? M.PLANK : M.WATER;
    if (corner) layer(p, 3)[i] = M.PLANK;
    if (z === 4 && Math.abs(x) <= 2) {
      layer(p, 1)[i + SIDE] = layer(p, 0)[i + SIDE] = layer(p, 0)[i + 2 * SIDE] = M.PLANK;
    }
  }
  return p;
}

export interface Block { x: number; y: number; z: number; m: number }

/* Turn about a single integer pivot, even for an even-sized plan. Both
   previews and the stamp use these same offsets. Empty margins disappear. */
export function shape(plan: Blueprint, turns = 0) {
  const blocks: Block[] = [];
  let left = SIDE, right = -1, front = -1, back = SIDE, bottom = SIDE, top = -1;
  plan.cells.forEach((m, i) => {
    if (!m) return;
    const x = i % SIDE, z = Math.floor(i / SIDE) % SIDE, y = Math.floor(i / AREA);
    left = Math.min(left, x); right = Math.max(right, x);
    back = Math.min(back, z); front = Math.max(front, z);
    bottom = Math.min(bottom, y); top = Math.max(top, y);
    blocks.push({ x, y, z, m });
  });
  if (!blocks.length) return { blocks, bottom: 0, cx: 15, cz: 15, w: 0, d: 0, h: 0 };
  const cx = (left + right) >> 1, cz = (back + front) >> 1;
  for (const b of blocks) {
    b.x -= cx; b.z -= cz; b.y -= bottom;
    for (let r = 0; r < (turns & 3); r++) [b.x, b.z] = [-b.z, b.x];
  }
  const w = right - left + 1, d = front - back + 1;
  return { blocks, bottom, cx, cz, w: turns & 1 ? d : w, d: turns & 1 ? w : d, h: top - bottom + 1 };
}
export type Shape = ReturnType<typeof shape>;
