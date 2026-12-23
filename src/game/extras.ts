/* things that go bump: a fire coming through the grass, and visitors at night. and what people make of whatever the big
   hand has put up. all of it is plain data in the valley, stepped from there. */
import type { Valley, Folk } from "./valley.ts";
import { at, W, D, YS, SX, xOf, yOf, zOf } from "../sim/world.ts";
import { LIQUID, M } from "../sim/mats.ts";
import { clamp, irnd, pick } from "../sim/util.ts";

/* a fire in the grass comes on in lanes, each with a mind of its own, and each can be put out */
export interface Lane { x: number; z: number; a: number; t: number; out: number; hit: boolean; }
export interface Spook { x: number; y: number; z: number; ox: number; oy: number; oz: number; yaw: number; tx: number; tz: number; home: number; hp: number; t: number; gone: number; id: number; }
/* something the hand has built, big enough for people to have opinions about */
export interface Folly { x: number; z: number; y: number; w: number; d: number; h: number; n: number; name: string; kind: "tower" | "bridge" | "wall" | "hall" | "thing"; picnics: number; t: number; }

const DRY = new Set<number>([M.TURF, M.TUFT, M.FLOWER, M.STEM, M.WOOD, M.LEAF, M.PINE, M.BLOSSOM, M.PLANK, M.THATCH, M.DIRT, M.SOIL, M.CROP, M.WHEAT, M.PATH, M.REED, M.BERRY]);
export function startBlaze(v: Valley, n: number): [number, number] {
  /* from wherever there is the most grass to burn, as far off as it goes */
  const [vx, vz] = v.land.village; let best = -1, A = 0; for (let k = 0; k < 24; k++) { const a = (k / 24) * 6.283; let s = Math.random() * 3; for (let r = 14; r < 44; r += 2) { const x = Math.round(vx + Math.cos(a) * r), z = Math.round(vz + Math.sin(a) * r); if (x < 5 || z < 5 || x > W - 6 || z > D - 6) break; const g = v.w.ground(x, z); if (DRY.has(v.w.get(x, g, z)) && Math.abs(g - v.w.ground(vx, vz)) < 10) s++; else s -= 3; } if (s > best) { best = s; A = a; } }
  let R = 42; while (R > 24 && (Math.cos(A) * R + vx < 6 || Math.sin(A) * R + vz < 6 || Math.cos(A) * R + vx > W - 7 || Math.sin(A) * R + vz > D - 7)) R -= 2;
  v.blaze = []; for (let k = 0; k < n; k++) { const a = A + (k - (n - 1) / 2) * 0.13, x = vx + Math.cos(a) * R, z = vz + Math.sin(a) * R; v.blaze.push({ x: clamp(x, 4, W - 5), z: clamp(z, 4, D - 5), a: a + Math.PI, t: irnd(20), out: 0, hit: false }); }
  return [vx + Math.cos(A) * R, vz + Math.sin(A) * R];
}
const wetAt = (v: Valley, x: number, z: number, g: number) => { const w = v.w; for (let y = g - 1; y <= g + 3; y++) for (let q = -2; q <= 2; q++) for (let p = -2; p <= 2; p++) if (w.inside(x + p, y, z + q) && w.get(x + p, y, z + q) === M.WATER) return true; return v.clouds.some(c => c.kind !== "storm" && Math.hypot(c.x - x, c.z - z) < 10); };
export function stepBlaze(v: Valley, pace: number) {
  const w = v.w, [vx, vz] = v.land.village; for (const L of v.blaze) {
    if (L.out) continue; L.t++; const x = Math.round(L.x), z = Math.round(L.z), g = w.ground(x, z);
    if (L.t % 9 === 0) { const X = clamp(x + irnd(7) - 3, 2, W - 3), Z = clamp(z + irnd(7) - 3, 2, D - 3), G = w.ground(X, Z), c = w.get(X, G, Z); if (DRY.has(c) && !w.get(X, G + 1, Z)) { w.set(X, G + 1, Z, M.FIRE, 40 + irnd(40)); if (c === M.TURF && Math.random() < 0.5 && !v.owned(at(X, G, Z))) w.put(at(X, G, Z), M.DIRT); } }
    if (L.t % 10 === 0 && wetAt(v, x, z, g)) { L.out = v.tick; v.cue("steam", x, g + 2, z); v.cue("steam", x, g + 3, z); v.note("doused", x, g, z); continue; }
    /* a cloud of rain puts out more than it stands on; a ditch or a wall two wide is as far as it gets */
    if (L.t % pace) continue; const a = Math.atan2(vz - L.z, vx - L.x) + Math.sin(L.t * 0.01 + L.a * 9) * 0.5, dx = Math.cos(a), dz = Math.sin(a), nx = L.x + dx, nz = L.z + dz; let stop = 0;
    for (const q of [1, 2]) { const X = Math.round(L.x + dx * q), Z = Math.round(L.z + dz * q), G = w.ground(X, Z), c = w.get(X, G, Z); if (!DRY.has(c) || G < g - 2 || G > g + 5 || LIQUID[w.get(X, G + 1, Z)]) stop++; }
    if (stop > 1) { L.out = v.tick; v.note("doused", x, g, z, 1, undefined, "ditch"); continue; }
    L.x = nx; L.z = nz; const s = v.siteAt(Math.round(nx + dx * 2), Math.round(nz + dz * 2), 1);
    if (s && s.kind !== "hearth" && s.kind !== "farm" && s.once) { L.hit = true; L.out = v.tick; let n = 0; for (let k = 0; k < 400 && n < 7; k++) { const i = s.cells[irnd(s.cells.length)], c = w.m[i]; if ((c === M.THATCH || c === M.PLANK) && Math.hypot(xOf(i) - nx, zOf(i) - nz) < 7 && !w.m[i + YS]) { w.put(i + YS, M.FIRE, 60); n++; } } }
    else if (Math.hypot(nx - vx, nz - vz) < 5) L.out = v.tick;
    /* and it frightens people, and gives whoever has a bucket something to aim at */
    if (L.t % (pace * 3) === 0) v.alarm = { x: L.x, y: g + 1, z: L.z, t: v.tick };
  }
}

/* they come up out of the lake after dark, and all they want is to be noticed */
export function raiseSpooks(v: Valley, n: number): [number, number] {
  const [vx, vz] = v.land.village, a0 = Math.atan2(v.land.lake[1] - vz, v.land.lake[0] - vx); for (let k = 0; k < n; k++) { const a = a0 + (k - (n - 1) / 2) * 0.32, x = clamp(vx + Math.cos(a) * 46, 4, W - 5), z = clamp(vz + Math.sin(a) * 46, 4, D - 5), y = v.w.ground(x | 0, z | 0) + 2; v.spooks.push({ x, y, z, ox: x, oy: y, oz: z, yaw: 0, tx: vx, tz: vz, home: 0, hp: 60, t: k * 25, gone: 0, id: v.ids++ }); v.cue("ghost", x, y, z); }
  return [vx + Math.cos(a0) * 44, vz + Math.sin(a0) * 44];
}
export function stepSpooks(v: Valley, lit: (x: number, z: number) => boolean) {
  const w = v.w; for (let k = v.spooks.length - 1; k >= 0; k--) {
    const s = v.spooks[k]; s.ox = s.x; s.oy = s.y; s.oz = s.z; s.t++; if (s.gone) { s.y += 0.16; if (++s.gone > 60) v.spooks.splice(k, 1); continue; }
    if (!s.home || !v.sites.some(q => q.id === s.home)) { const l = v.sites.filter(q => q.beds && q.once && !v.spooks.some(o => o !== s && o.home === q.id)), q = l.length ? pick(l) : pick(v.sites); s.home = q.id; s.tx = q.x + q.w / 2; s.tz = q.z + q.d / 2; }
    const d = Math.hypot(s.tx - s.x, s.tz - s.z), a = Math.atan2(s.tx - s.x, s.tz - s.z) + Math.sin(s.t * 0.03 + s.id) * 0.7; s.yaw = a;
    let bright = s.t % 5 === 0 && lit(s.x, s.z); if (!bright && s.t % 5 === 0) { const X = s.x | 0, Y = s.y | 0, Z = s.z | 0; for (let y = -6; y <= 3 && !bright; y++) for (let q = -5; q <= 5 && !bright; q++) for (let p = -5; p <= 5; p++) if (w.inside(X + p, Y + y, Z + q)) { const c = w.get(X + p, Y + y, Z + q); if (c === M.LAMP || c === M.FIRE || c === M.LAVA) { /* (the campfire they are used to, and what is indoors is indoors) */ const o = v.siteAt(X + p, Z + q); if (o && o.kind !== "lamp") continue; bright = true; break; } } }
    if (bright) { s.hp -= 9; v.cue("wince", s.x, s.y + 3, s.z); if (s.hp <= 0) { s.gone = 1; v.cue("ghost", s.x, s.y, s.z); v.note("rest", s.x, s.y, s.z); continue; } } const sp = bright ? -0.12 : 0.052;
    if (d > 1.5) { s.x = clamp(s.x + Math.sin(a) * sp, 2, W - 3); s.z = clamp(s.z + Math.cos(a) * sp, 2, D - 3); } const g = Math.max(w.ground(s.x | 0, s.z | 0), w.top(s.x | 0, s.z | 0)) + 1.6 + Math.sin(s.t * 0.06) * 0.7; s.y += clamp(Math.min(g, 58) - s.y, -0.14, 0.2);
    if (d <= 2.5) { /* boo */ const q = v.sites.find(o => o.id === s.home)!; let n = 0; for (const f of v.folk) if (f.inside && f.home === q || Math.hypot(f.x - s.x, f.z - s.z) < 11) { f.inside = false; f.joy = Math.max(0, f.joy - 18); v.scare(f, s.x, s.z); v.say(f, "boo", true); n++; } v.note("boo", s.x, s.y, s.z, n, undefined, q.name); v.cue("ghost", s.x, s.y, s.z); v.tell(`something said BOO in ${q.name}`, "bad"); /* and that is all it came for */ s.gone = 1; }
  }
}

/* ---- what it is that the hand has built ---- */
const MADE = new Set<number>([M.PLANK, M.BRICK, M.GLASS, M.ICE, M.LAMP]);
export function survey(v: Valley, x: number, z: number): Omit<Folly, "name" | "picnics" | "t"> | null {
  const w = v.w; let s0 = -1; for (let r = 0; r < 5 && s0 < 0; r++) for (let q = -r; q <= r && s0 < 0; q++) for (let p = -r; p <= r; p++) { const X = Math.round(x) + p, Z = Math.round(z) + q; if (!w.inside(X, 1, Z)) continue; const y = w.top(X, Z), i = at(X, y, Z); if (MADE.has(w.m[i]) && !v.owned(i)) { s0 = i; break; } }
  if (s0 < 0) return null; const seen = new Set<number>([s0]), l = [s0]; let x0 = 999, x1 = 0, y0 = 999, y1 = 0, z0 = 999, z1 = 0, wet = 0, roof = 0;
  for (let k = 0; k < l.length && k < 2600; k++) { const i = l[k], X = xOf(i), Y = yOf(i), Z = zOf(i); x0 = Math.min(x0, X); x1 = Math.max(x1, X); y0 = Math.min(y0, Y); y1 = Math.max(y1, Y); z0 = Math.min(z0, Z); z1 = Math.max(z1, Z); const u = w.m[i - YS]; if (LIQUID[u]) wet++; else if (!u && !w.m[i - 2 * YS] && !w.m[i - 3 * YS]) roof++; for (const d of [1, -1, SX, -SX, YS, -YS]) { const j = i + d; if (!seen.has(j) && MADE.has(w.m[j]) && !v.owned(j)) { seen.add(j); l.push(j); } } }
  const W1 = x1 - x0 + 1, D1 = z1 - z0 + 1, H1 = y1 - y0 + 1, long = Math.max(W1, D1); return { x: x0, z: z0, y: y0, w: W1, d: D1, h: H1, n: l.length, kind: H1 >= 11 && H1 > long * 0.8 ? "tower" : wet > 7 ? "bridge" : roof > 11 ? "hall" : long >= 11 && H1 < 9 ? "wall" : "thing" };
}
export const CALLED: Record<Folly["kind"], string[]> = {
  tower: ["Lookout", "Finger", "Tall Thing", "Folly", "Beanpole"], bridge: ["Crossing", "Bridge", "Way Over", "Leap"], wall: ["Wall", "Great Fence", "Line", "Edge"], hall: ["Pavilion", "Roof", "Shelter", "Parlour"], thing: ["Folly", "Monument", "Whatsit", "Masterpiece", "Mistake"] };
export const WHAT: Record<Folly["kind"], string> = { tower: "a tower", bridge: "a bridge", wall: "a wall", hall: "a roof on legs", thing: "nobody is sure what it is" };
export const picnicSpot = (v: Valley): Folly | null => (v.follies.length ? pick(v.follies) : null);
export const near = (f: Folk, q: Folly) => Math.hypot(f.x - q.x - q.w / 2, f.z - q.z - q.d / 2) < Math.max(q.w, q.d) / 2 + 7;
