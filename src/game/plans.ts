/* what the village builds, as lists of voxels in the order they are laid. x across the front, z out of the front door,
   y up from the floor (y 0 is the ground itself). */
import { M } from "../sim/mats.ts";

export type Cell = [number, number, number, number];
export interface Plan { w: number; d: number; h: number; cells: Cell[]; door: [number, number]; wood: number; stone: number; gold: number; }
export type SiteKind = "house" | "stonehouse" | "farm" | "lamp" | "tower" | "mill" | "jetty" | "duck" | "hearth";

/* one log, or one block of stone, makes this many voxels of house */
export const PER = 12;
/* and gold goes a shorter way than wood does */
export const AU = 2;
const sorted = (c: Map<string, Cell>) => [...c.values()].sort((a, b) => a[1] - b[1] || (a[0] + a[2]) - (b[0] + b[2]));
class Draft {
  c = new Map<string, Cell>();
  put(x: number, y: number, z: number, m: number) { const k = x + "," + y + "," + z; if (m) this.c.set(k, [x, y, z, m]); else this.c.delete(k); }
  fill(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, m: number) { for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) this.put(x, y, z, m); }
}
const count = (c: Cell[], f: (m: number) => boolean) => c.filter(q => f(q[3])).length;
function done(d: Draft, w: number, dd: number, h: number, door: [number, number], per = PER): Plan {
  const cells = sorted(d.c), st = count(cells, m => m === M.BRICK || m === M.TILE), au = count(cells, m => m === M.GOLD);
  return { w, d: dd, h, cells, door, stone: Math.ceil(st / per), gold: Math.ceil(au / AU), wood: Math.ceil((cells.length - st - au) / per) };
}

export function house(stone: boolean, look: number): Plan {
  const p = new Draft(), W = look % 3 === 1 ? 11 : 9, D = 9, T = 6;
  const wall = stone ? M.BRICK : M.PLASTER, beam = M.WOOD, roof = stone || look % 3 === 2 ? M.TILE : M.THATCH, mid = (W - 1) / 2;
  p.fill(0, 0, 0, W - 1, 0, D - 1, M.PLANK);
  for (let y = 1; y <= T; y++) for (let z = 0; z < D; z++) for (let x = 0; x < W; x++) {
    const ex = x === 0 || x === W - 1, ez = z === 0 || z === D - 1;
    if (!ex && !ez) continue;
    let m: number = ex && ez ? beam : y === 1 ? (stone ? M.BRICK : M.PLANK) : y === T ? beam : wall;
    if (!stone && ez && y > 1 && y < T && (x === mid - 2 || x === mid + 2)) m = beam;
    if (!stone && ex && y > 1 && y < T && z === (D - 1) / 2 - 2 + 4 * (y > 3 ? 0 : 1)) m = beam;
    p.put(x, y, z, m);
  }
  /* the door, five tall and three wide; windows either side of it, and one in each other wall */
  p.fill(mid - 1, 1, D - 1, mid + 1, 5, D - 1, 0);
  for (const x of [1, W - 2]) p.fill(x, 3, D - 1, x, 4, D - 1, M.WINDOW);
  p.fill(mid - 1, 3, 0, mid + 1, 4, 0, M.WINDOW);
  for (const x of [0, W - 1]) p.fill(x, 3, 3, x, 4, 5, M.WINDOW);
  /* the roof: along x, with a bit of an overhang */
  const top = (z: number) => T + 1 + Math.min(z + 1, D - z);
  for (let z = -1; z <= D; z++) for (let x = -1; x <= W; x++) {
    const y = top(z);
    p.put(x, y, z, roof);
    if (y - 1 > T || z < 0 || z >= D) p.put(x, y - 1, z, x === -1 || x === W ? (stone ? M.TILE : M.PLANK) : roof);
  }
  for (const x of [0, W - 1]) for (let z = 0; z < D; z++) for (let y = T + 1; y < top(z) - 1; y++) p.put(x, y, z, y === T + 2 && z === (D - 1) / 2 ? M.WINDOW : wall);
  /* a chimney up the back */
  p.fill(1, 1, 1, 2, top(1) + 3, 2, M.BRICK);
  /* two beds, and a lantern over the door */
  p.fill(W - 3, 1, 1, W - 2, 1, 3, M.CLOTH); p.fill(1, 1, 4, 1, 1, 6, M.CLOTH);
  p.put(mid, T, D, M.LAMP);
  return done(p, W, D, T + 9, [mid, D + 1]);
}

/* (drawn once, and looked at a great many times) */
const drawn = new Map<string, Plan>();
export function of(kind: SiteKind, look = 0, len = 9): Plan { const k = kind + look + "," + len; let p = drawn.get(k); if (!p) drawn.set(k, (p = draw(kind, look, len))); return p; }
function draw(kind: SiteKind, look: number, len: number): Plan { return kind === "house" || kind === "stonehouse" ? house(kind === "stonehouse", look) : kind === "farm" ? farm() : kind === "lamp" ? lamp() : kind === "tower" ? tower() : kind === "mill" ? mill() : kind === "jetty" ? jetty(len) : kind === "duck" ? duck() : hearth(); }
export function farm(): Plan {
  const p = new Draft(), W = 13, D = 11;
  for (let z = 0; z < D; z++) for (let x = 0; x < W; x++) {
    const edge = x === 0 || z === 0 || x === W - 1 || z === D - 1;
    if (!edge) p.put(x, 0, z, z % 4 === 2 || x === 6 ? M.PATH : M.SOIL);
    else if ((x + z) % 3 === 0 && !(z === D - 1 && Math.abs(x - 6) < 2)) { p.put(x, 1, z, M.WOOD); p.put(x, 2, z, M.PLANK); }
    else if (!(z === D - 1 && Math.abs(x - 6) < 3)) p.put(x, 2, z, M.PLANK);
  }
  const q = done(p, W, D, 6, [6, D + 1]); q.wood = 6; return q;
}
export function lamp(): Plan {
  const p = new Draft();
  p.put(1, 1, 1, M.BRICK); p.fill(1, 2, 1, 1, 7, 1, M.WOOD); p.put(1, 8, 1, M.LAMP); p.put(1, 9, 1, M.PLANK);
  const q = done(p, 3, 3, 10, [1, 3]); q.wood = 3; q.stone = 0; return q;
}
export function tower(): Plan {
  const p = new Draft(), S = 9, T = 19, c = 4;
  p.fill(0, 0, 0, S - 1, 0, S - 1, M.BRICK);
  for (let y = 1; y <= T; y++) { const k = y > 5 ? 1 : 0; for (let z = k; z < S - k; z++) for (let x = k; x < S - k; x++) if (x === k || z === k || x === S - 1 - k || z === S - 1 - k) p.put(x, y, z, y % 6 === 0 ? M.WOOD : M.BRICK); }
  p.fill(3, 1, S - 1, 5, 5, S - 1, 0);
  for (const y of [9, 15]) { p.fill(c, y, 1, c, y + 1, 1, M.WINDOW); p.fill(c, y, S - 2, c, y + 1, S - 2, M.WINDOW); p.fill(1, y, c, 1, y + 1, c, M.WINDOW); p.fill(S - 2, y, c, S - 2, y + 1, c, M.WINDOW); }
  p.fill(0, T, 0, S - 1, T, S - 1, M.BRICK);
  for (let k = 0; k < S; k++) for (const [x, z] of [[k, 0], [k, S - 1], [0, k], [S - 1, k]]) if (k % 2 === 0) p.put(x, T + 1, z, M.BRICK);
  for (const [x, z] of [[1, 1], [S - 2, 1], [1, S - 2], [S - 2, S - 2]]) p.fill(x, T + 1, z, x, T + 5, z, M.WOOD);
  for (let k = 0; k < 5; k++) p.fill(k, T + 6 + k, k, S - 1 - k, T + 6 + k, S - 1 - k, M.TILE);
  p.fill(c - 1, T + 2, c - 1, c + 1, T + 4, c + 1, M.GOLD); p.put(c, T + 5, c, M.WOOD); p.put(1, T, c, M.LAMP);
  const q = done(p, S, S, T + 12, [c, S + 1]); q.gold = 0; q.wood += 6; return q;
}
export function mill(): Plan {
  const p = new Draft(), S = 9;
  p.fill(1, 0, 1, S - 2, 0, S - 2, M.PLANK);
  for (let y = 1; y <= 14; y++) {
    const r = 4.3 - y * 0.115;
    for (let z = 0; z < S; z++) for (let x = 0; x < S; x++) { const d = Math.hypot(x - 4, z - 4); if (d <= r && d > r - 1.25) p.put(x, y, z, y <= 4 ? M.BRICK : M.PLASTER); }
  }
  p.fill(3, 1, 6, 5, 5, 8, 0);
  for (const [x, z] of [[4, 0], [0, 4], [8, 4]]) for (let y = 8; y < 10; y++) for (let k = 0; k < 4; k++) { const X = x + Math.sign(4 - x) * k, Z = z + Math.sign(4 - z) * k; if (p.c.has(`${X},${y},${Z}`)) { p.put(X, y, Z, M.WINDOW); break; } }
  for (let y = 15; y <= 19; y++) { const r = 4.2 - (y - 15) * 0.95; for (let z = 0; z < S; z++) for (let x = 0; x < S; x++) if (Math.hypot(x - 4, z - 4) <= r) p.put(x, y, z, M.TILE); }
  p.fill(4, 14, 7, 4, 14, 8, M.WOOD);
  return done(p, S, S, 21, [4, S + 1]);
}
export function jetty(len: number): Plan {
  const p = new Draft();
  for (let z = 0; z < len; z++) { p.fill(0, 1, z, 2, 1, z, M.PLANK); if (z % 4 === 3) for (const x of [0, 2]) { p.fill(x, -4, z, x, 0, z, M.WOOD); p.fill(x, 2, z, x, 2, z, M.WOOD); } }
  p.put(0, 3, len - 1, M.LAMP); p.put(0, 2, len - 1, M.WOOD);
  const q = done(p, 3, len, 5, [1, -1]); q.wood = 8; return q;
}
export function hearth(): Plan {
  const p = new Draft();
  for (let z = 0; z < 7; z++) for (let x = 0; x < 7; x++) { const d = Math.hypot(x - 3, z - 3); if (d < 3.4) p.put(x, 0, z, d < 1.6 ? M.STONE : M.PATH); if (d > 1.9 && d < 2.9 && (x + z) % 2 === 0) p.put(x, 1, z, M.BRICK); }
  p.put(3, 1, 3, M.WOOD); p.put(2, 1, 3, M.WOOD); p.put(3, 1, 2, M.WOOD); p.put(4, 1, 3, M.WOOD); p.put(3, 1, 4, M.WOOD);
  return done(p, 7, 7, 3, [3, 8]);
}
/* the golden duck: what a village builds when it wants for nothing */
export function duck(): Plan {
  const p = new Draft(), c = 6;
  for (let y = 0; y <= 4; y++) { const k = y < 2 ? 0 : y < 4 ? 1 : 2; for (let z = k; z < 13 - k; z++) for (let x = k; x < 13 - k; x++) if (y === 4 || y === 0 || x === k || z === k || x === 12 - k || z === 12 - k) p.put(x, y, z, M.BRICK); }
  const inside = (x: number, y: number, z: number) => {
    const b = ((x - c) / 4.1) ** 2 + ((y - 8.6) / 3.7) ** 2 + ((z - 5.6) / 5.2) ** 2 < 1;
    const h = ((x - c) / 2.7) ** 2 + ((y - 14.6) / 2.7) ** 2 + ((z - 8.6) / 2.7) ** 2 < 1;
    const n = Math.hypot(x - c, z - 8.4) < 1.9 && y > 10 && y < 14;
    const t = Math.abs(x - c) < 2 && z <= 1.5 && z >= -0.5 && y >= 9 && y < 9 + (2.5 - z) * 1.6;
    return b || h || n || t;
  };
  for (let y = 5; y <= 18; y++) for (let z = -1; z <= 13; z++) for (let x = 0; x <= 12; x++) if (inside(x, y, z)) {
    const open = !inside(x + 1, y, z) || !inside(x - 1, y, z) || !inside(x, y + 1, z) || !inside(x, y - 1, z) || !inside(x, y, z + 1) || !inside(x, y, z - 1);
    if (open) p.put(x, y, z, M.GOLD);
  }
  p.fill(c - 1, 14, 11, c + 1, 14, 12, M.TILE);
  for (const x of [c - 2, c + 2]) p.put(x, 15, 10, M.COAL);
  const q = done(p, 13, 13, 20, [6, 14]); q.wood = 0; return q;
}

/* turn a plan's cell to face one of four ways, about its own corner */
export function turn(p: Plan, rot: number, x: number, z: number): [number, number] {
  if (rot === 0) return [x, z];
  if (rot === 1) return [z, p.w - 1 - x];
  if (rot === 2) return [p.w - 1 - x, p.d - 1 - z];
  return [p.d - 1 - z, x];
}
