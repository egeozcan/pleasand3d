/* what the village builds, as lists of voxels in the order they are laid. x across the front, z out of the front door,
   y up from the floor (y 0 is the ground itself). */
import { M, tiled } from "../sim/mats.ts";

export type Cell = [number, number, number, number];
export interface Plan { w: number; d: number; h: number; cells: Cell[]; door: [number, number]; wood: number; stone: number; gold: number; }
export type SiteKind = "house" | "stonehouse" | "farm" | "lamp" | "tower" | "mill" | "jetty" | "duck" | "hearth" | "hall" | "market" | "baths" | "light" | "rocket";

/* one log, or one block of stone, makes this many voxels of house */
export const PER = 12;
/* and gold goes a shorter way than wood does */
export const AU = 5;
const sorted = (c: Map<string, Cell>) => [...c.values()].sort((a, b) => a[1] - b[1] || (a[0] + a[2]) - (b[0] + b[2]));
class Draft {
  c = new Map<string, Cell>();
  put(x: number, y: number, z: number, m: number) { const k = x + "," + y + "," + z; if (m) this.c.set(k, [x, y, z, m]); else this.c.delete(k); }
  fill(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, m: number) { for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) this.put(x, y, z, m); }
}
const count = (c: Cell[], f: (m: number) => boolean) => c.filter(q => f(q[3])).length;
function done(d: Draft, w: number, dd: number, h: number, door: [number, number], per = PER): Plan {
  const cells = sorted(d.c), st = count(cells, m => m === M.BRICK || tiled(m)), au = count(cells, m => m === M.GOLD);
  return { w, d: dd, h, cells, door, stone: Math.ceil(st / per), gold: Math.ceil(au / AU), wood: Math.ceil((cells.length - st - au) / per) };
}

export function house(stone: boolean, look: number): Plan {
  /* what colour it is painted, and then the shape.  a cottage, a long house, a tiled one, one with a floor on top, one with a porch, and one that thinks it is a tower */
  const hue = Math.floor(look / 6) % 4; look %= 6; const p = new Draft(), W = look % 3 === 1 ? 11 : 9, D = 9, T = look === 3 ? 11 : 6, slab = [M.TILE, M.SLATE, M.SHINGLE, M.TILE][hue];
  const wall = stone ? M.BRICK : [M.PLASTER, M.PLASTER, M.OCHRE, M.BLUSH][hue], beam = M.WOOD, roof = stone || look % 3 === 2 || look === 3 ? slab : M.THATCH, mid = (W - 1) / 2;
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
  /* (and which way round: along the front, gable to the street, sloping on all four sides, or twice as steep, like something out of a book) */
  const way = look === 0 || look === 1 || look === 2 || look === 4 ? (hue + look) % 4 : 0, top = (z: number) => T + 1 + Math.min(z + 1, D - z);
  if (way) {
    const H = (x: number, z: number) => { const a = Math.min(x + 1, W - x), b = Math.min(z + 1, D - z); return T + 1 + (way === 1 ? a : way === 2 ? Math.min(a, b) : b < 1 ? b : Math.min(b * 2 - 1, 8)); };
    for (let z = -1; z <= D; z++) for (let x = -1; x <= W; x++) { const y = H(x, z), rim = way === 1 ? z === -1 || z === D : way === 3 && (x === -1 || x === W); p.put(x, y, z, roof); for (let k = 1; k <= (way === 3 ? 2 : 1); k++) if (y - k > T || x < 0 || z < 0 || x >= W || z >= D) if (y - k >= T) p.put(x, y - k, z, rim ? (stone ? slab : M.PLANK) : roof); }
    if (way !== 2) for (const e of way === 1 ? [0, D - 1] : [0, W - 1]) for (let k = 0; k < (way === 1 ? W : D); k++) { const [x, z] = way === 1 ? [k, e] : [e, k]; for (let y = T + 1; y < H(x, z) - (way === 3 ? 2 : 1); y++) p.put(x, y, z, k === (way === 1 ? mid : (D - 1) / 2) && y > T + 1 && y < T + 4 ? M.WINDOW : wall); }
  } else
  for (let z = -1; z <= D; z++) for (let x = -1; x <= W; x++) {
    const y = top(z);
    p.put(x, y, z, roof);
    if (y - 1 > T || z < 0 || z >= D) p.put(x, y - 1, z, x === -1 || x === W ? (stone ? slab : M.PLANK) : roof);
  }
  if (!way) for (const x of [0, W - 1]) for (let z = 0; z < D; z++) for (let y = T + 1; y < top(z) - 1; y++) p.put(x, y, z, y === T + 2 && z === (D - 1) / 2 ? M.WINDOW : wall);
  if (look === 3) { /* upstairs: a beam all round, and windows to look down on people from */
    for (let z = 0; z < D; z++) for (let x = 0; x < W; x++) if (x === 0 || z === 0 || x === W - 1 || z === D - 1) p.put(x, 6, z, beam);
    for (const x of [mid - 2, mid + 2]) p.fill(x, 8, D - 1, x, 9, D - 1, M.WINDOW); p.put(mid, 9, D - 1, M.WINDOW); for (const x of [0, W - 1]) p.fill(x, 8, 3, x, 9, 5, M.WINDOW); p.fill(mid - 1, 8, 0, mid + 1, 9, 0, M.WINDOW);
  }
  if (look === 4) { /* an awning over the door, on two posts, and a flower box under each window */
    for (const x of [0, W - 1]) { p.fill(x, 1, D + 1, x, 4, D + 1, M.WOOD); } for (let z = D; z <= D + 2; z++) p.fill(-1, 5 - (z > D + 1 ? 1 : 0), z, W, 5 - (z > D + 1 ? 1 : 0), z, z & 1 ? M.CLOTH : M.TILE);
  }
  if (look === 5) { /* a gable over the door, and a second chimney because the first one was lonely */
    for (let k = 0; k <= 2; k++) p.fill(mid - 2 + k, T + 2 + k, D - 2, mid + 2 - k, T + 2 + k, D, roof); p.put(mid, T + 2, D, M.WINDOW); p.fill(W - 3, T + 2, 2, W - 2, top(1) + 2, 3, M.BRICK);
  }
  if (look === 1 || look === 5) for (const x of [1, W - 2]) { p.put(x, 2, D, M.PLANK); }
  /* a chimney up the back */
  p.fill(1, 1, 1, 2, top(1) + 3, 2, M.BRICK);
  /* two beds, and a lantern over the door */
  p.fill(W - 3, 1, 1, W - 2, 1, 3, M.CLOTH); p.fill(1, 1, 4, 1, 1, 6, M.CLOTH);
  p.put(mid, T, D, M.LAMP);
  return done(p, W, D, T + 9, [mid, D + (look === 4 ? 3 : 1)]);
}

/* (drawn once, and looked at a great many times) */
const drawn = new Map<string, Plan>();
export function of(kind: SiteKind, look = 0, len = 9): Plan { const k = kind + look + "," + len; let p = drawn.get(k); if (!p) drawn.set(k, (p = draw(kind, look, len))); return p; }
function draw(kind: SiteKind, look: number, len: number): Plan { return kind === "house" || kind === "stonehouse" ? house(kind === "stonehouse", look) : kind === "farm" ? farm() : kind === "lamp" ? lamp() : kind === "tower" ? tower() : kind === "mill" ? mill() : kind === "jetty" ? jetty(len) : kind === "duck" ? duck() : kind === "hall" ? hall() : kind === "market" ? market() : kind === "baths" ? baths() : kind === "light" ? lighthouse() : kind === "rocket" ? rocket() : hearth(); }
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
  p.fill(c - 1, T + 2, c - 1, c + 1, T + 4, c + 1, M.METAL); p.put(c, T + 5, c, M.WOOD); p.put(1, T, c, M.LAMP);
  const q = done(p, S, S, T + 12, [c, S + 1]); q.gold = 0; q.wood += 6; return q;
}
/* where they hold meetings about the last meeting: two floors, a stair up to the door, and a clock with no hands */
export function hall(): Plan {
  const p = new Draft(), W = 17, D = 11, T = 10, m = 8;
  p.fill(0, 0, 0, W - 1, 0, D - 1, M.BRICK);
  for (let y = 1; y <= T; y++) for (let z = 0; z < D; z++) for (let x = 0; x < W; x++) { const ex = x === 0 || x === W - 1, ez = z === 0 || z === D - 1; if (ex || ez) p.put(x, y, z, (ex && ez) || (ez && x % 4 === 0) || y === 6 || y === T ? (y === 6 || y === T ? M.WOOD : M.BRICK) : y < 3 ? M.BRICK : M.PLASTER); }
  for (const z of [0, D - 1]) for (const x of [2, 6, 10, 14]) { p.fill(x, 3, z, x, 4, z, M.WINDOW); p.fill(x, 8, z, x, 8, z, M.WINDOW); } for (const x of [0, W - 1]) for (const z of [3, 7]) { p.fill(x, 3, z, x, 4, z, M.WINDOW); p.put(x, 8, z, M.WINDOW); }
  p.fill(m - 1, 1, D - 1, m + 1, 5, D - 1, 0);
  for (let z = -1; z <= D; z++) { const y = T + 1 + Math.min(z + 1, D - z); p.fill(-1, y, z, W, y, z, M.SLATE); if (y > T + 1) p.fill(0, y - 1, z, W - 1, y - 1, z, M.SLATE); }
  for (const x of [0, W - 1]) for (let z = 1; z < D - 1; z++) for (let y = T + 1; y < T + Math.min(z + 1, D - z); y++) p.put(x, y, z, M.PLASTER);
  /* the clock tower */
  for (let y = T + 1; y <= T + 14; y++) for (let z = 3; z <= 7; z++) for (let x = m - 2; x <= m + 2; x++) { const e = x === m - 2 || x === m + 2 || z === 3 || z === 7; if (e) p.put(x, y, z, y === T + 13 || y === T + 8 ? M.WOOD : M.PLASTER); else p.put(x, y, z, 0); }
  for (const z of [3, 7]) { p.fill(m - 1, T + 9, z, m + 1, T + 11, z, M.WINDOW); p.put(m, T + 10, z, M.LAMP); } for (const x of [m - 2, m + 2]) { p.fill(x, T + 9, 4, x, T + 11, 6, M.WINDOW); p.put(x, T + 10, 5, M.LAMP); }
  for (let k = 0; k < 4; k++) p.fill(m - 3 + k, T + 15 + k, 2 + k, m + 3 - k, T + 15 + k, 8 - k, M.SLATE); p.fill(m, T + 19, 5, m, T + 21, 5, M.WOOD); p.put(m, T + 22, 5, M.CLOTH); p.put(m + 1, T + 22, 5, M.CLOTH);
  p.put(m - 2, 5, D, M.LAMP); p.put(m + 2, 5, D, M.LAMP);
  const q = done(p, W, D, T + 23, [m, D + 1]); return q;
}
/* four stalls with striped awnings, round a post with a light on it */
export function market(): Plan {
  const p = new Draft(), S = 13;
  for (let z = 0; z < S; z++) for (let x = 0; x < S; x++) if (Math.hypot(x - 6, z - 6) < 6.9) p.put(x, 0, z, M.PATH);
  for (const [a, b] of [[0, 0], [8, 0], [0, 8], [8, 8]]) {
    for (const [x, z] of [[a, b], [a + 4, b], [a, b + 4], [a + 4, b + 4]]) p.fill(x, 1, z, x, 5, z, M.WOOD);
    p.fill(a + 1, 1, b + 2, a + 3, 1, b + 2, M.PLANK); p.fill(a + 1, 2, b + 2, a + 3, 2, b + 2, M.PLANK);
    const wares = [M.BERRY, M.WHEAT, M.HONEY, M.CLOTH][(a ? 1 : 0) + (b ? 2 : 0)]; if (wares !== M.WHEAT && wares !== M.HONEY) p.fill(a + 1, 3, b + 2, a + 3, 3, b + 2, wares === M.BERRY ? M.TILE : wares); else p.put(a + 2, 3, b + 2, wares === M.WHEAT ? M.THATCH : M.GLASS);
    for (let z = 0; z < 5; z++) for (let x = 0; x < 5; x++) p.put(a + x, z === 0 || z === 4 ? 5 : 6, b + z, x & 1 ? M.PLASTER : a === b ? M.TILE : M.CLOTH);
  }
  p.fill(6, 1, 6, 6, 8, 6, M.WOOD); p.put(6, 9, 6, M.LAMP); for (const [x, z] of [[5, 6], [7, 6], [6, 5], [6, 7]]) p.put(x, 8, z, M.LAMP); p.put(6, 10, 6, M.CLOTH);
  return done(p, S, S, 11, [6, S + 1]);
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
/* hot water, and somewhere to sit in it: a pool with columns round it and no roof, so that the steam can get out */
export function baths(): Plan {
  const p = new Draft(), W = 15, D = 13;
  for (let z = 0; z < D; z++) for (let x = 0; x < W; x++) { const e = Math.min(x, z, W - 1 - x, D - 1 - z); p.put(x, 0, z, e < 3 ? ((x + z) & 1 ? M.BRICK : M.PLASTER) : M.GLASS); if (e === 2) p.put(x, 1, z, M.BRICK); }
  for (const x of [0, 7, W - 1]) for (const z of [0, D - 1]) if (!(x === 7 && z)) { p.fill(x, 1, z, x, 7, z, M.PLASTER); } for (const x of [0, W - 1]) p.fill(x, 1, 6, x, 7, 6, M.PLASTER);
  for (let k = 0; k < W; k++) for (const z of [0, D - 1]) p.put(k, 8, z, M.TILE); for (let k = 0; k < D; k++) for (const x of [0, W - 1]) p.put(x, 8, k, M.TILE); for (let k = 1; k < W - 1; k++) p.put(k, 9, 0, M.TILE); for (const x of [0, W - 1]) for (const z of [0, D - 1]) p.put(x, 9, z, M.LAMP);
  p.fill(6, 1, 1, 8, 4, 1, M.BRICK); p.put(7, 4, 2, M.GOLD); p.put(7, 5, 1, M.GOLD); for (const x of [2, 12]) p.fill(x, 1, 4, x, 1, 8, M.CLOTH); p.fill(6, 1, D - 3, 8, 1, D - 3, 0);
  return done(p, W, D, 11, [7, D + 1]);
}
/* red and white, with a light that goes round. ships steer by it, and other things steer clear */
export function lighthouse(): Plan {
  const p = new Draft(), S = 11, c = 5, T = 25; for (let z = 0; z < S; z++) for (let x = 0; x < S; x++) if (Math.hypot(x - c, z - c) < 5.6) { p.put(x, 0, z, M.BRICK); if (Math.hypot(x - c, z - c) > 4.2) p.put(x, 1, z, M.BRICK); }
  for (let y = 1; y <= T; y++) { const r = 4.1 - y * 0.065; for (let z = 0; z < S; z++) for (let x = 0; x < S; x++) { const d = Math.hypot(x - c, z - c); if (d <= r && d > r - 1.2) p.put(x, y, z, Math.floor((y - 1) / 5) & 1 ? M.TILE : M.PLASTER); } }
  p.fill(c - 1, 1, 8, c + 1, 5, 10, 0); for (const y of [8, 14, 20]) { p.fill(c, y, 6, c, y + 1, S - 1, 0); p.fill(c, y, 7, c, y + 1, 7, M.WINDOW); }
  for (let z = 0; z < S; z++) for (let x = 0; x < S; x++) { const d = Math.hypot(x - c, z - c); if (d < 4) p.put(x, T + 1, z, M.BRICK); if (d < 4 && d > 3) p.put(x, T + 2, z, M.WOOD); if (d < 2.4 && d > 1.5) p.fill(x, T + 2, z, x, T + 5, z, (x + z) & 1 ? M.GLASS : M.LAMP); for (let k = 0; k < 4; k++) if (d < 3.2 - k * 0.8) p.put(x, T + 6 + k, z, M.TILE); }
  p.fill(c - 1, T + 2, c - 1, c + 1, T + 5, c + 1, M.LAMP); p.put(c, T + 10, c, M.GOLD); return done(p, S, S, T + 11, [c, S + 1]);
}
/* it was only a matter of time. (the duck on the end is for luck) */
export function rocket(): Plan {
  const p = new Draft(), S = 13, c = 6; for (let z = 0; z < S; z++) for (let x = 0; x < S; x++) { const d = Math.hypot(x - c, z - c); if (d < 6.7) p.put(x, 0, z, d > 5.4 ? M.TILE : M.BRICK); }
  for (let y = 3; y <= 22; y++) { const r = y > 17 ? 3.5 - (y - 17) * 0.55 : y < 5 ? 2.8 + (y - 3) * 0.4 : 3.5; for (let z = 0; z < S; z++) for (let x = 0; x < S; x++) { const d = Math.hypot(x - c, z - c); if (d <= r && (d > r - 1.2 || y === 3 || y === 22)) p.put(x, y, z, y > 17 ? M.TILE : y === 8 || y === 16 ? M.GOLD : y < 5 ? M.COAL : M.PLASTER); } }
  for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) for (let k = 0; k < 3; k++) p.fill(c + a * (4 + k), 1, c + b * (4 + k), c + a * (4 + k), 7 - k * 2, c + b * (4 + k), M.TILE);
  for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { for (let u = -1; u <= 1; u++) for (let y = 11; y <= 13; y++) if (Math.abs(u) + Math.abs(y - 12) < 2) p.put(c + a * 3 + b * u, y, c + b * 3 + a * u, M.WINDOW); }
  p.fill(c - 1, 23, c - 1, c + 1, 24, c + 1, M.GOLD); p.fill(c, 25, c, c, 26, c + 1, M.GOLD); p.put(c, 25, c + 2, M.TILE); return done(p, S, S, 27, [c, S + 1]);
}
/* the golden duck: what a village builds when it wants for nothing */
export function duck(): Plan {
  const p = new Draft(), c = 6;
  for (let y = 0; y <= 4; y++) { const k = y < 2 ? 0 : y < 4 ? 1 : 2; for (let z = k; z < 13 - k; z++) for (let x = k; x < 13 - k; x++) if (y === 4 || y === 0 || x === k || z === k || x === 12 - k || z === 12 - k) p.put(x, y, z, M.BRICK); }
  /* plump, with its corners taken off: a body, a neck, a head that is a bit too big, a tail that knows its worth, and wings folded over all of it */
  const lump = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, r: number) => (x: number, y: number, z: number) => { if (x < x0 || y < y0 || z < z0 || x > x1 || y > y1 || z > z1) return false; const e = (a: number, lo: number, hi: number) => Math.max(0, lo + r - a, a - hi + r); return e(x, x0, x1) + e(y, y0, y1) + e(z, z0, z1) <= r * 1.35; };
  const parts = [lump(2, 5, 1, 10, 11, 10, 2), lump(4, 11, 5, 8, 14, 9, 1), lump(3, 13, 4, 9, 19, 10, 2), lump(4, 10, 0, 8, 12, 3, 1), lump(5, 12, 0, 7, 13, 1, 0), lump(1, 6, 3, 1, 9, 8, 1), lump(11, 6, 3, 11, 9, 8, 1), lump(1, 8, 2, 1, 10, 4, 0), lump(11, 8, 2, 11, 10, 4, 0)];
  const inside = (x: number, y: number, z: number) => parts.some(f => f(x, y, z));
  for (let y = 5; y <= 19; y++) for (let z = 0; z <= 12; z++) for (let x = 0; x <= 12; x++) if (inside(x, y, z)) {
    const open = !inside(x + 1, y, z) || !inside(x - 1, y, z) || !inside(x, y + 1, z) || !inside(x, y - 1, z) || !inside(x, y, z + 1) || !inside(x, y, z - 1);
    if (open) p.put(x, y, z, M.GOLD);
  }
  p.fill(c - 2, 15, 11, c + 2, 15, 12, M.TILE); p.fill(c - 1, 16, 11, c + 1, 16, 12, M.TILE);
  for (const x of [c - 2, c + 2]) p.put(x, 17, 10, M.COAL);
  const q = done(p, 13, 13, 20, [6, 14]); return q;
}

/* turn a plan's cell to face one of four ways, about its own corner */
export function turn(p: Plan, rot: number, x: number, z: number): [number, number] {
  if (rot === 0) return [x, z];
  if (rot === 1) return [z, p.w - 1 - x];
  if (rot === 2) return [p.w - 1 - x, p.d - 1 - z];
  return [p.d - 1 - z, x];
}
