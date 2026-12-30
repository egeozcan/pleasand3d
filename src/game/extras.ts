/* things that go bump: a fire coming through the grass, and visitors at night. and what people make of whatever the big
   hand has put up. all of it is plain data in the valley, stepped from there. */
import type { Valley, Folk } from "./valley.ts";
import { at, W, D, H, YS, SX, xOf, yOf, zOf } from "../sim/world.ts";
import { LIQUID, M } from "../sim/mats.ts";
import { clamp, irnd, pick } from "../sim/util.ts";
import { altered } from "./ahead.ts";
import { MAX_INK } from "./blueprints.ts";

/* a fire in the grass comes on in lanes, each with a mind of its own, and each can be put out */
export interface Lane { x: number; z: number; a: number; t: number; out: number; hit: boolean; leap?: number; round?: number; }
export interface Spook { x: number; y: number; z: number; ox: number; oy: number; oz: number; yaw: number; tx: number; tz: number; home: number; hp: number; t: number; gone: number; id: number; cap?: boolean; }
/* a snowball the size of a cottage, and it knows where the cottages are */
export interface Ball { x: number; y: number; z: number; ox: number; oy: number; oz: number; r: number; roll: number; yaw: number; hp: number; back: number; home: number; t: number; id: number; core?: boolean; }
/* on its way to the moon, with a few of them in it. what it is made of, one voxel at a time */
export interface Ship { x: number; y: number; z: number; oy: number; vy: number; t: number; cells: [number, number, number, number][]; crew: Folk[]; trip: number; }
/* something the hand has built, big enough for people to have opinions about */
export interface Folly { x: number; z: number; y: number; w: number; d: number; h: number; n: number; name: string; kind: "tower" | "bridge" | "wall" | "hall" | "pool" | "thing"; picnics: number; t: number; anchors?: Uint32Array; }

export const DRY = new Set<number>([M.TURF, M.TUFT, M.FLOWER, M.STEM, M.WOOD, M.LEAF, M.PINE, M.BLOSSOM, M.PLANK, M.THATCH, M.DIRT, M.SOIL, M.CROP, M.WHEAT, M.PATH, M.REED, M.BERRY]);
/* in the dunes there is dry scrub between the stones, and that goes up too. only sand that somebody has put there, or dug, is in the way */
export function burns(v: Valley, x: number, z: number, g = v.w.ground(x, z)) { const c = v.w.get(x, g, z), k = z * W + x; return DRY.has(c) || v.look === 1 && c === M.SAND && v.wasM[k] === M.SAND && Math.abs(g - v.wasY[k]) < 2; }
export function grassy(v: Valley) {
  const [vx, vz] = v.land.village; let best = -1, A = 0; for (let k = 0; k < 24; k++) { const a = (k / 24) * 6.283; let s = Math.random() * 3; for (let r = 14; r < 44; r += 2) { const x = Math.round(vx + Math.cos(a) * r), z = Math.round(vz + Math.sin(a) * r); if (x < 5 || z < 5 || x > W - 6 || z > D - 6) break; const g = v.w.ground(x, z); if (burns(v, x, z, g) && Math.abs(g - v.w.ground(vx, vz)) < 10) s++; else s -= 3; } if (s > best) { best = s; A = a; } }
  return A;
}
export function startBlaze(v: Valley, n: number, from?: number, leap = 0): [number, number] {
  /* from wherever there is the most grass to burn, as far off as it goes */
  const [vx, vz] = v.land.village; const A = from ?? grassy(v);
  let R = 42; while (R > 24 && (Math.cos(A) * R + vx < 6 || Math.sin(A) * R + vz < 6 || Math.cos(A) * R + vx > W - 7 || Math.sin(A) * R + vz > D - 7)) R -= 2;
  v.blaze = []; for (let k = 0; k < n; k++) { const a = A + (k - (n - 1) / 2) * 0.13; /* (sand does not burn: where there is a lot of it, it starts at the edge of the grass) */ let r = R; const dry = (q: number) => { const x = Math.round(vx + Math.cos(a) * q), z = Math.round(vz + Math.sin(a) * q); return burns(v, x, z) && !wetAt(v, x, z, v.w.ground(x, z)); }; while (r > 17 && !(dry(r) && dry(r - 1) && dry(r - 2) && dry(r - 3))) r--; const x = vx + Math.cos(a) * r, z = vz + Math.sin(a) * r; v.blaze.push({ x: clamp(x, 4, W - 5), z: clamp(z, 4, D - 5), a: a + Math.PI, t: irnd(20), out: 0, hit: false, leap }); }
  return [vx + Math.cos(A) * R, vz + Math.sin(A) * R];
}
const wetAt = (v: Valley, x: number, z: number, g: number) => { const w = v.w; /* (one drop does not do it) */ let n = 0; for (let y = g - 1; y <= g + 3; y++) for (let q = -2; q <= 2; q++) for (let p = -2; p <= 2; p++) if (w.inside(x + p, y, z + q) && w.get(x + p, y, z + q) === M.WATER && ++n > 3) return true; return v.clouds.some(c => c.kind !== "storm" && Math.hypot(c.x - x, c.z - z) < 10); };
export function stepBlaze(v: Valley, pace: number) {
  const w = v.w, [vx, vz] = v.land.village; for (const L of v.blaze) {
    if (L.out) continue; L.t++; const x = Math.round(L.x), z = Math.round(L.z), g = w.ground(x, z);
    if (L.t % 9 === 0) { const X = clamp(x + irnd(7) - 3, 2, W - 3), Z = clamp(z + irnd(7) - 3, 2, D - 3), G = w.ground(X, Z), c = w.get(X, G, Z); if (burns(v, X, Z, G) && !w.get(X, G + 1, Z)) { w.set(X, G + 1, Z, M.FIRE, 40 + irnd(40)); if (c === M.TURF && Math.random() < 0.5 && !v.owned(at(X, G, Z))) w.put(at(X, G, Z), M.DIRT); } }
    if (L.t % 10 === 0 && wetAt(v, x, z, g)) { L.out = v.tick; v.cue("steam", x, g + 2, z); v.cue("steam", x, g + 3, z); v.note("doused", x, g, z); continue; }
    /* a cloud of rain puts out more than it stands on; a ditch or a wall two wide is as far as it gets */
    if (L.t % pace) continue; /* (from close by, it goes for the nearest roof) */
    let tx = vx, tz = vz, near = 24; for (const s of v.sites) if (s.beds && s.once) { const d = Math.hypot(s.x + s.w / 2 - L.x, s.z + s.d / 2 - L.z); if (d < near) { near = d; tx = s.x + s.w / 2; tz = s.z + s.d / 2; } }
    const a = Math.atan2(tz - L.z, tx - L.x) + Math.sin(L.t * 0.01 + L.a * 9) * 0.5, dx = Math.cos(a), dz = Math.sin(a), nx = L.x + dx, nz = L.z + dz; let stop = 0;
    for (const q of [1, 2]) { const X = Math.round(L.x + dx * q), Z = Math.round(L.z + dz * q), G = w.ground(X, Z); if (!burns(v, X, Z, G) || G < g - 2 || G > g + 5 || LIQUID[w.get(X, G + 1, Z)]) stop++; }
    /* with a wind behind it, it goes over a ditch, and maybe another. (a wall is another matter) */
    if (stop > 1 && L.leap) { let q = 1; const wall = (k: number) => { const X = clamp(Math.round(L.x + dx * k), 0, W - 1), Z = clamp(Math.round(L.z + dz * k), 0, D - 1), G = w.ground(X, Z); return G > g + 1 || G > v.wasY[Z * W + X] + 1; }; let tall = false; while (q < 8 && (q < 3 || !burns(v, Math.round(L.x + dx * q), Math.round(L.z + dz * q)))) { if (wall(q)) tall = true; q++; } if (!tall && q < 8) { L.leap--; L.x += dx * q; L.z += dz * q; v.cue("whoosh", L.x, g + 2, L.z); v.tell("the wind has blown it over the ditch!", "bad"); for (let k = 0; k < 9; k++) w.throwBit(x, g + 2, z, dx * 0.3 + (Math.random() - 0.5) * 0.2, 0.5, dz * 0.3 + (Math.random() - 0.5) * 0.2, M.FIRE); continue; } }
    /* a bare patch or a step in the ground, that nobody made, it goes round, if there is a way round. what somebody has dug or built is what stops it */
    let ex = nx, ez = nz; if (stop > 1 && (L.round ?? 0) < 40 && ![1, 2, 3].some(q => altered(v, Math.round(L.x + dx * q), Math.round(L.z + dz * q)))) for (const o of [0, 0.5, -0.5, 0.95, -0.95, 1.4, -1.4]) { const b = a + (L.a > 0 ? o : -o), X = Math.round(L.x + Math.cos(b) * 1.5), Z = Math.round(L.z + Math.sin(b) * 1.5), G = w.ground(X, Z); if (burns(v, X, Z, G) && G >= g - 12 && G <= g + 5 && !LIQUID[w.get(X, G + 1, Z)] && !altered(v, X, Z)) { L.round = (L.round ?? 0) + 1; ex = L.x + Math.cos(b) * 1.5; ez = L.z + Math.sin(b) * 1.5; stop = 0; break; } }
    if (stop > 1) { L.out = v.tick; v.note("doused", x, g, z, 1, undefined, "ditch"); continue; }
    L.x = ex; L.z = ez; const s = v.siteAt(Math.round(nx + dx * 2), Math.round(nz + dz * 2), 1);
    if (s && s.kind !== "hearth" && s.kind !== "farm" && s.once) { L.hit = true; L.out = v.tick; let n = 0; for (let k = 0; k < 400 && n < 7; k++) { const i = s.cells[irnd(s.cells.length)], c = w.m[i]; if ((c === M.THATCH || c === M.PLANK) && Math.hypot(xOf(i) - nx, zOf(i) - nz) < 7 && !w.m[i + YS]) { w.put(i + YS, M.FIRE, 60); n++; } } }
    else if (Math.hypot(nx - vx, nz - vz) < 5) L.out = v.tick;
    /* and it frightens people, and gives whoever has a bucket something to aim at */
    if (L.t % (pace * 3) === 0) v.alarm = { x: L.x, y: g + 1, z: L.z, t: v.tick };
  }
}

/* they come up out of the lake after dark, and all they want is to be noticed */
export function raiseSpooks(v: Valley, n: number, caps = 0): [number, number] {
  const [vx, vz] = v.land.village, a0 = Math.atan2(v.land.lake[1] - vz, v.land.lake[0] - vx); for (let k = 0; k < n; k++) { const a = a0 + (k - (n - 1) / 2) * 0.32, x = clamp(vx + Math.cos(a) * 46, 4, W - 5), z = clamp(vz + Math.sin(a) * 46, 4, D - 5), y = v.w.ground(x | 0, z | 0) + 2; v.spooks.push({ x, y, z, ox: x, oy: y, oz: z, yaw: 0, tx: vx, tz: vz, home: 0, hp: 60, t: k * 25, gone: 0, id: v.ids++, cap: k % 3 === 1 && k / 3 < caps }); v.cue("ghost", x, y, z); }
  return [vx + Math.cos(a0) * 44, vz + Math.sin(a0) * 44];
}
export function stepSpooks(v: Valley, lit: (x: number, z: number) => boolean) {
  const w = v.w; for (let k = v.spooks.length - 1; k >= 0; k--) {
    const s = v.spooks[k]; s.ox = s.x; s.oy = s.y; s.oz = s.z; s.t++; if (s.gone) { s.y += 0.16; if (++s.gone > 60) v.spooks.splice(k, 1); continue; }
    if (!s.home || !v.sites.some(q => q.id === s.home)) { const l = v.sites.filter(q => q.beds && q.once && !v.spooks.some(o => o !== s && o.home === q.id)), q = l.length ? pick(l) : pick(v.sites); s.home = q.id; s.tx = q.x + q.w / 2; s.tz = q.z + q.d / 2; }
    const d = Math.hypot(s.tx - s.x, s.tz - s.z), a = Math.atan2(s.tx - s.x, s.tz - s.z) + Math.sin(s.t * 0.03 + s.id) * 0.7; s.yaw = a;
    let bright = s.t % 5 === 0 && (lit(s.x, s.z) || v.sites.some(q => q.kind === "light" && q.once && Math.hypot(q.x + 5 - s.x, q.z + 5 - s.z) < 24)); if (!bright && s.t % 5 === 0) { const X = s.x | 0, Y = s.y | 0, Z = s.z | 0; for (let y = -6; y <= 3 && !bright; y++) for (let q = -5; q <= 5 && !bright; q++) for (let p = -5; p <= 5; p++) if (w.inside(X + p, Y + y, Z + q)) { const c = w.get(X + p, Y + y, Z + q); /* (the ones in nightcaps are not afraid of a lantern. they blow it out) */ if (s.cap && (c === M.LAMP || c === M.FIRE)) { const o = v.siteAt(X + p, Z + q); if (c === M.LAMP && o?.kind === "lamp") { w.clear(at(X + p, Y + y, Z + q)); v.cue("steam", X + p, Y + y, Z + q); v.say(pick(v.folk), "night", true); v.tell("the one in the nightcap has blown out a lantern", "bad"); } continue; } if (c === M.LAMP || c === M.FIRE || c === M.LAVA || c === M.GLOWCAP) { /* (the campfire they are used to, and what is indoors is indoors) */ const o = v.siteAt(X + p, Z + q); if (o && o.kind !== "lamp") continue; bright = true; break; } } }
    if (bright) { s.hp -= 9; v.cue("wince", s.x, s.y + 3, s.z); if (s.hp <= 0) { s.gone = 1; v.cue("ghost", s.x, s.y, s.z); v.note("rest", s.x, s.y, s.z); continue; } } const sp = bright ? -0.12 : 0.052;
    if (d > 1.5) { s.x = clamp(s.x + Math.sin(a) * sp, 2, W - 3); s.z = clamp(s.z + Math.cos(a) * sp, 2, D - 3); } const g = Math.max(w.ground(s.x | 0, s.z | 0), w.top(s.x | 0, s.z | 0)) + 1.6 + Math.sin(s.t * 0.06) * 0.7; s.y += clamp(Math.min(g, 58) - s.y, -0.14, 0.2);
    if (d <= 2.5) { /* boo */ const q = v.sites.find(o => o.id === s.home)!; let n = 0; for (const f of v.folk) if (f.inside && f.home === q || Math.hypot(f.x - s.x, f.z - s.z) < 11) { f.inside = false; f.joy = Math.max(0, f.joy - 18); v.scare(f, s.x, s.z); v.say(f, "boo", true); n++; } v.note("boo", s.x, s.y, s.z, n, undefined, q.name); v.cue("ghost", s.x, s.y, s.z); v.tell(`something said BOO in ${q.name}`, "bad"); /* and that is all it came for */ s.gone = 1; }
  }
}

/* ---- snowballs ---- */
export function rollBall(v: Valley, k: number, core = false) {
  const [vx, vz] = v.land.village, [px, pz] = v.land.peak, a = Math.atan2(pz - vz, px - vx) + ((k * 0.618) % 1 - 0.5) * 1.7; let R = 46; while (R > 24 && (Math.cos(a) * R + vx < 5 || Math.sin(a) * R + vz < 5 || Math.cos(a) * R + vx > W - 6 || Math.sin(a) * R + vz > D - 6)) R -= 2;
  const x = vx + Math.cos(a) * R, z = vz + Math.sin(a) * R, y = v.w.ground(x | 0, z | 0) + 3, l = v.sites.filter(s => s.beds && s.once), s = l.length ? pick(l) : v.sites[0]; v.balls.push({ x, y, z, ox: x, oy: y, oz: z, r: 1.6, roll: 0, yaw: 0, hp: 2, back: 0, home: s.id, t: 0, id: v.ids++, core }); v.cue("thud", x, y, z, 3); return [x, y, z];
}
/* wherever it stops, there is a heap of snow */
export function burst(v: Valley, b: Ball, how: "wall" | "ditch" | "melt" | "hand" | "house") {
  v.balls = v.balls.filter(q => q !== b); const w = v.w; if (how === "melt") { v.cue("steam", b.x, b.y, b.z); for (let k = 0; k < 6; k++) w.throwBit(b.x, b.y + 1, b.z, (Math.random() - 0.5) * 0.5, 0.4, (Math.random() - 0.5) * 0.5, M.WATER); } else for (let k = 0; k < b.r * b.r * 7; k++) w.throwBit(b.x + (Math.random() - 0.5) * b.r, b.y + Math.random() * b.r, b.z + (Math.random() - 0.5) * b.r, (Math.random() - 0.5) * 0.9, 0.3 + Math.random() * 0.6, (Math.random() - 0.5) * 0.9, M.SNOW);
  v.cue("snowball", b.x, b.y, b.z, b.r); v.shake = Math.max(v.shake, how === "house" ? 0.8 : 0.35); v.note(how === "house" ? "crushed" : "burst", b.x, b.y, b.z, 1, undefined, how);
}
export function stepBalls(v: Valley) {
  const w = v.w; for (const b of [...v.balls]) {
    b.ox = b.x; b.oy = b.y; b.oz = b.z; b.t++; let s = v.sites.find(q => q.id === b.home); if (!s) { const l = v.sites.filter(q => q.beds && q.once); if (!l.length) { burst(v, b, "wall"); continue; } s = pick(l); b.home = s.id; }
    const tx = s.x + s.w / 2, tz = s.z + s.d / 2, dx = tx - b.x, dz = tz - b.z, d = Math.hypot(dx, dz) || 1, sp = b.back > 0 ? -0.35 : 0.135 + b.r * 0.012, ux = dx / d, uz = dz / d; if (b.back > 0) b.back--; b.yaw = Math.atan2(ux, uz); b.roll += sp / b.r;
    const near = d < 34 && b.back <= 0, ax = b.x + ux * (b.r + 0.8), az = b.z + uz * (b.r + 0.8), o = v.siteAt(Math.floor(ax), Math.floor(az)) ?? v.siteAt(Math.floor(ax), Math.floor(az), 2);
    if (o && o.kind !== "farm" && o.kind !== "hearth" && o.once) { let n = 0; for (let k = 0; k < o.cells.length && n < 120; k++) { const i = o.cells[k], y = yOf(i); if (y <= o.y || w.m[i] !== o.mats[k] || Math.hypot(xOf(i) - ax, y - b.y, zOf(i) - az) > b.r + 2.6) continue; const m = w.m[i]; w.clear(i); if (n++ % 4 === 0) w.throwBit(xOf(i), y + 1, zOf(i), ux * 0.5 + (Math.random() - 0.5) * 0.4, 0.5, uz * 0.5 + (Math.random() - 0.5) * 0.4, m); } for (const f of v.folk) if (Math.hypot(f.x - ax, f.z - az) < 13) { f.inside = false; v.scare(f, b.x, b.z); } burst(v, b, "house"); continue; }
    const g0 = w.ground(Math.floor(b.x), Math.floor(b.z)), ga = w.ground(clamp(Math.floor(ax), 1, W - 2), clamp(Math.floor(az), 1, D - 2)); if (b.t > 24) { /* (what was always there, it rolls over. what somebody has put up, or dug out, it did not expect) */ const N = (X: number, Z: number) => { let lo = 99; for (const [p, q] of [[0, 0], [2, 0], [-2, 0], [0, 2], [0, -2]]) lo = Math.min(lo, v.wasY[clamp(Math.floor(Z) + q, 0, D - 1) * W + clamp(Math.floor(X) + p, 0, W - 1)]); return lo; }; if (ga > g0 + 2 && ga > v.wasY[clamp(Math.floor(az), 0, D - 1) * W + clamp(Math.floor(ax), 0, W - 1)] + 2) { /* there is a rock in that one: the first wall it meets loses */ if (b.core) { b.core = false; b.back = 50; v.shake = Math.max(v.shake, 0.7); v.cue("boing", b.x, b.y, b.z); v.cue("thud", ax, ga, az, 4); v.tell("that one had a rock in it! it is coming round again", "bad"); const R = 3; for (let y = 0; y <= 5; y++) for (let q = -R; q <= R; q++) for (let p = -R; p <= R; p++) { const X = Math.floor(ax) + p, Y = g0 + 1 + y, Z = Math.floor(az) + q; if (!w.inside(X, Y, Z) || Y <= v.wasY[Z * W + X] || Math.hypot(p, y - 2, q) > R + 0.3) continue; const c = w.get(X, Y, Z); if (c && c !== M.BEDROCK && c !== M.FIRE && !v.owned(at(X, Y, Z))) { w.clear(at(X, Y, Z)); if (Math.random() < 0.3) w.throwBit(X, Y + 1, Z, ux * 0.4 + (Math.random() - 0.5) * 0.5, 0.5, uz * 0.4 + (Math.random() - 0.5) * 0.5, c); } } continue; } burst(v, b, "wall"); continue; } if (g0 < N(b.x, b.z) - 3) { burst(v, b, "ditch"); continue; } }
    b.x = clamp(b.x + ux * sp, 2, W - 3); b.z = clamp(b.z + uz * sp, 2, D - 3); b.r = Math.min(3.4, b.r + 0.0045); const g = Math.max(g0, w.ground(Math.floor(b.x), Math.floor(b.z))) + 0.8 + b.r; b.y += clamp(g - b.y, -0.45, 0.6);
    if (b.t % 4 === 0) { let hot = 0; const R = Math.ceil(b.r) + 1; for (let k = 0; k < 26 && !hot; k++) { const X = Math.floor(b.x) + irnd(R * 2 + 1) - R, Y = Math.floor(b.y - b.r) + irnd(5) - 1, Z = Math.floor(b.z) + irnd(R * 2 + 1) - R; if (w.inside(X, Y, Z)) { const c = w.get(X, Y, Z); if (c === M.FIRE || c === M.LAVA || c === M.EMBER) hot = 1; } } if (hot) { b.r -= 0.3; if (b.t % 8 === 0) v.cue("steam", b.x, b.y, b.z); if (b.r < 1.2) burst(v, b, "melt"); } }
    if (b.t % 14 === 0) { v.cue("puffsnow", b.x, b.y - b.r, b.z); for (const t of w.trees) if (!t.dead && Math.hypot(t.x - b.x, t.z - b.z) < b.r + 1) { w.fell(t); v.cue("timber", t.x, t.y + 5, t.z, t.kind); } for (const f of v.folk) if (f.mode === "ground" && !f.inside && Math.hypot(f.x - b.x, f.z - b.z) < b.r + 1.6) v.toss(f, ux * 0.6, 0.8, uz * 0.6); }
  }
}

/* ---- to the moon ---- */
export const AWAY = ["THE MOON", "THE BACK OF THE MOON", "A STAR THAT LOOKED NICE"];
export function launch(v: Valley, s: { id: number; x: number; y: number; z: number; w: number; d: number; cells: Int32Array; mats: Uint8Array }) {
  if (v.ship) return; const w = v.w, cells: Ship["cells"] = [], cx = s.x + s.w / 2, cz = s.z + s.d / 2; for (let k = 0; k < s.cells.length; k++) { const i = s.cells[k], y = yOf(i); if (y <= s.y || !w.m[i] || s.mats[k] === M.EMPTY) continue; cells.push([xOf(i) + 0.5 - cx, y + 0.5 - s.y, zOf(i) + 0.5 - cz, w.m[i]]); w.clear(i); }
  const crew = v.folk.filter(f => !f.kid && !f.dead && f.mode === "ground" && !f.burning).slice(0, Math.max(1, Math.min(4, v.folk.length - 6))); for (const f of crew) { v.drop(f); v.say(f, "moon", true); } v.folk = v.folk.filter(f => !crew.includes(f)); v.ship = { x: cx, y: s.y, z: cz, oy: s.y, vy: 0, t: 0, cells, crew, trip: v.trips }; v.sites = v.sites.filter(q => q.id !== s.id);
  for (const f of v.folk) if (f.mode === "ground" && !f.inside && !f.burning) { v.drop(f); f.job = "cheer"; f.joy = 100; f.yaw = Math.atan2(cx - f.x, cz - f.z); v.say(f, "ooh", true); } v.cue("bell", cx, s.y, cz, 1);
}
export function stepShip(v: Valley) {
  const s = v.ship!; s.t++; s.oy = s.y; const g = v.w.ground(s.x | 0, s.z | 0); if (s.t < 150) { v.shake = Math.max(v.shake, s.t / 220); if (s.t % 30 === 0) { v.cue("place", s.x, s.y + 2, s.z); v.tell(`${5 - s.t / 30}...`, "good"); } if (s.t > 60 && s.t % 3 === 0) v.cue("exhaust", s.x, g + 1, s.z, 1); return; }
  if (s.y < 320) { if (s.t === 150) { v.cue("bigboom", s.x, g + 2, s.z, 9); v.tell("AND UP SHE GOES", "good"); } s.vy = Math.min(1.7, s.vy + 0.0075); s.y += s.vy; v.shake = Math.max(v.shake, clamp(1.1 - s.y / 160, 0, 1)); if (s.y < 190) v.cue("exhaust", s.x, s.y + 1, s.z, s.y < g + 26 ? 2 : 0); if (s.y >= 320) { v.note("aloft", s.x, 60, s.z, s.crew.length); } return; }
  /* they are gone for a bit more than a minute, which is quick */
  if (s.t < 150 + 30 * 100) return; const [vx, vz] = v.land.village; s.crew.forEach((f, k) => { f.x = f.ox = clamp(vx + (k - 1.5) * 7, 3, W - 4); f.z = f.oz = clamp(vz + 8 + (k & 1) * 5, 3, D - 4); f.y = f.oy = 86 + k * 5; f.home = f.home && v.sites.includes(f.home) ? f.home : null; f.inside = false; f.dead = false; f.task = null; f.burning = 0; v.folk.push(f); v.toss(f, 0, -0.2, 0); f.chute = 1; f.mem = `has been to ${AWAY[Math.min(2, s.trip)].toLowerCase()}`; f.joy = 100; v.say(f, "moon", true); });
  v.stock.food += 60; v.stock.gold += 30; v.trips++; v.ship = null; v.tell(`they are back from ${AWAY[Math.min(2, v.trips - 1)]}, and they have brought cheese`, "good"); v.note("home", vx, 40, vz, v.trips); v.cue("fanfare", vx, 40, vz, 3);
}

/* ---- what it is that the hand has built ---- */
export const MADE = new Set<number>([M.PLANK, M.BRICK, M.GLASS, M.ICE, M.LAMP]);
export const FOLLY_LIMIT = 12, FOLLY_SIZE = 45;
// Prefer the actual structure. Allow one block of leeway around it for
// the water in a pool or a shallow covering of sand, including from above.
export function follyAt(v: Valley, { x, y, z }: { x: number; y: number; z: number }) {
  const covers = (q: Folly, margin: number) => y >= q.y && y < q.y + q.h + margin &&
    x >= q.x - margin && x < q.x + q.w + margin && z >= q.z - margin && z < q.z + q.d + margin;
  const hits = v.follies.filter(q => covers(q, 0));
  if (hits.length > 1) {
    // A tower can stand inside another building's open courtyard.
    const i = at(x, y, z);
    return hits.find(q => q.anchors?.includes(i)) ?? hits[0];
  }
  return hits[0] ?? v.follies.find(q => covers(q, 1));
}

const neighbors = [1, -1, SX, -SX, YS, -YS];

// Consume only the newly stamped building blocks. The village will check
// the actual structure (including earlier work) once the hand has moved on.
export function surveyStarts(ink: Set<number>) {
  const parts: number[][] = [];
  for (const start of ink) {
    ink.delete(start);
    const part = [start];
    for (const i of part) for (const step of neighbors) if (ink.delete(i + step)) part.push(i + step);
    parts.push(part);
  }
  // Keep the actual positions until inspection. Any selection of just a
  // few blocks might melt away. A full plan takes at most 16 KiB here.
  parts.sort((a, b) => b.length - a.length);
  // Even a single post might complete an existing building. Pack the
  // smaller pieces together so scattered ink doesn't bloat the save.
  if (parts.length > FOLLY_LIMIT) parts.push(parts.splice(FOLLY_LIMIT - 1).flat());
  return parts.map(part => Uint32Array.from(part));
}

// Only the packed indices go in a save. The lookup set is transient.
type Survey = Omit<Folly, "name" | "picnics" | "t"> & { blocks: Set<number> };
export function survey(v: Valley, x: number, z: number): Survey | null {
  const w = v.w; let s0 = -1; for (let r = 0; r < 5 && s0 < 0; r++) for (let q = -r; q <= r && s0 < 0; q++) for (let p = -r; p <= r; p++) { const X = Math.round(x) + p, Z = Math.round(z) + q; if (!w.inside(X, 1, Z)) continue; const y = w.top(X, Z), i = at(X, y, Z); if (MADE.has(w.m[i]) && !v.owned(i)) { s0 = i; break; } }
  return s0 < 0 ? null : measure(v, s0);
}

export function surveyAt(v: Valley, starts: Iterable<number>, enough = FOLLY_SIZE) {
  const checked = new Set<number>();
  for (const i of starts) {
    if (checked.has(i) || !MADE.has(v.w.m[i]) || v.owned(i)) continue;
    const s = measure(v, i);
    if (s.n >= enough) return s;
    // A demolished structure may have broken into several small pieces.
    for (const j of s.blocks) checked.add(j);
  }
  return null;
}

// A building saved before blueprints only has bounds. Check the original
// volume, even if a different roof now covers every column above it.
function* inBuilding(v: Valley, q: Folly) {
  for (let y = Math.max(0, q.y); y < Math.min(H, q.y + q.h); y++)
    for (let z = Math.max(0, q.z); z < Math.min(D, q.z + q.d); z++)
      for (let x = Math.max(0, q.x); x < Math.min(W, q.x + q.w); x++) {
        const i = at(x, y, z);
        if (MADE.has(v.w.m[i])) yield i;
      }
}

export function stillStanding(v: Valley, q: Folly) {
  if (q.anchors) {
    if (surveyAt(v, q.anchors, q.n * 0.35)) return true;
    if (q.kind !== "wall") return false;
  }
  // Old saves have no anchors. A named wall can include separate stretches.
  return recoverAnchors(v, q);
}

export function recoverAnchors(v: Valley, q: Folly) {
  const s = surveyAt(v, inBuilding(v, q), q.n * 0.35);
  if (!s) return false;
  q.anchors = s.anchors;
  return true;
}

// Copies that touch can form one building. Allow room to join all the
// structures the village can remember, but bound work on huge landscapes.
const SURVEY_LIMIT = MAX_INK * FOLLY_LIMIT;
function measure(v: Valley, s0: number): Survey {
  const w = v.w, seen = new Set<number>([s0]), queue = [s0];
  let x0 = W, x1 = 0, y0 = Infinity, y1 = 0, z0 = D, z1 = 0, wet = 0, roof = 0, bath = 0;
  for (const i of queue) {
    const x = xOf(i), y = yOf(i), z = zOf(i);
    x0 = Math.min(x0, x); x1 = Math.max(x1, x);
    y0 = Math.min(y0, y); y1 = Math.max(y1, y);
    z0 = Math.min(z0, z); z1 = Math.max(z1, z);
    if (w.m[i + YS] === M.WATER) bath++;
    const below = w.m[i - YS];
    let floor = below;
    for (let q = 2; !floor && q < 9 && y - q > 0; q++) floor = w.m[i - q * YS];
    if (LIQUID[floor]) wet++;
    else if (!below && !w.m[i - 2 * YS] && !w.m[i - 3 * YS]) roof++;
    for (const step of neighbors) {
      if (queue.length >= SURVEY_LIMIT) break;
      const j = i + step;
      if (seen.has(j) || !MADE.has(w.m[j]) || v.owned(j)) continue;
      seen.add(j); queue.push(j);
    }
  }
  const width = x1 - x0 + 1, d = z1 - z0 + 1, h = y1 - y0 + 1, long = Math.max(width, d), n = queue.length;
  const kind = bath > 11 && bath > n * 0.08 ? "pool"
    : h >= 11 && h > long * 0.8 ? "tower"
    : wet > 7 && (h < 5 || long > 2.4 * Math.min(width, d)) && wet > n * 0.12 ? "bridge"
    : roof > 11 ? "hall" : long >= 11 && h < 9 ? "wall" : "thing";
  return { blocks: seen, anchors: Uint32Array.from(queue), x: x0, z: z0, y: y0, w: width, d, h, n, kind };
}
export const CALLED: Record<Folly["kind"], string[]> = {
  tower: ["Lookout", "Finger", "Tall Thing", "Folly", "Beanpole"], bridge: ["Crossing", "Bridge", "Way Over", "Leap"], wall: ["Wall", "Great Fence", "Line", "Edge"], hall: ["Pavilion", "Roof", "Shelter", "Parlour"], pool: ["Bath", "Plunge", "Lido", "Splash"], thing: ["Folly", "Monument", "Whatsit", "Masterpiece", "Mistake"] };
export const WHAT: Record<Folly["kind"], string> = { tower: "a tower", bridge: "a bridge", wall: "a wall", hall: "a roof on legs", pool: "a pool", thing: "nobody is sure what it is" };
/* and what it is good for. one of each will do */
export const GOOD: Record<Folly["kind"], string> = { tower: "Somebody is always up there now: 15 more seconds of warning before any trouble.", bridge: "They fish off it: 2 dinners from everybody who stops there.", wall: "Wind, sparks, snowballs and lava all stop at it. Put it in their way.", hall: "Somewhere dry to sit and think: twice the ideas.", pool: "A dip puts anybody right: warm, and as happy as they get.", thing: "People come from over the hill to stare at it: newcomers arrive a third sooner." };
export const picnicSpot = (v: Valley): Folly | null => (v.follies.length ? pick(v.follies) : null);
export const near = (f: Folk, q: Folly) => Math.hypot(f.x - q.x - q.w / 2, f.z - q.z - q.d / 2) < Math.max(q.w, q.d) / 2 + 7;
