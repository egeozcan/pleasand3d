/* the lie of the land: a mountain with a spring in it, a meadow for the village, a lake with an island, a mesa nobody
   can climb, dunes, and ore under all of it. no two of them alike: the lake may be round or long or full of islets, the
   mountain may have a friend, or a flat top, or a dent in it, and half the time it is all the other way round. */

import { country } from "./country.ts";
import { World, W, D, H, at, xOf, CORE, WEST, NORTH, inCore, perArea } from "./world.ts";
import { M } from "./mats.ts";
import { clamp, fbm2, lerp, mulberry, noise2, noise3, smooth } from "./util.ts";

export const LAKE_Y = 18;
export interface Land {
  seed: number; village: [number, number]; lake: [number, number]; island: [number, number]; mesa: [number, number];
  peak: [number, number]; spring: [number, number, number]; cave: [number, number, number]; dunes: [number, number]; landmark: [number, number]; name?: string; look?: number;
}
/* what sort of valley a seed has in it */
export function sort(seed: number) { const q = mulberry(seed * 7 + 13); q(); return { flip: q() < 0.5, lake: Math.floor(q() * 3), hill: Math.floor(q() * 4), wood: Math.floor(q() * 4), name: q() }; }
const LAKES = [["Round", "Still", "Duck"], ["Long", "Crooked", "Eel"], ["Scattered", "Hundred Isle", "Stepping Stone"]], HILLS = ["by the hill", "under two hills", "by the flat hill", "by the hollow hill"], WOODS = ["", "in blossom", "among the pines", ""];

export function generate(w: World, seed: number, look = 0): Land {
  const outer = country(seed, look), wild = mulberry(seed ^ 0x5ca7);
  const r = mulberry(seed), j = (n: number) => Math.round((r() - 0.5) * 2 * n), s = seed & 1023;
  const land: Land = {
    seed, village: [50 + j(2), 86 + j(2)], lake: [103 + j(3), 90 + j(3)], island: [107 + j(3), 91 + j(3)], mesa: [118 + j(3), 30 + j(3)],
    peak: [32 + j(4), 26 + j(3)], spring: [0, 0, 0], cave: [0, 0, 0], dunes: [22, 128], landmark: outer.landmark,
  };
  const { dunes: hot, sea, moor } = outer, kind = sort(seed), nm = LAKES[kind.lake];
  land.look = look;
  if (sea) kind.lake = 2;
  if (moor) { kind.hill = 1; kind.wood = 2; }
  if (hot && kind.wood === 2) kind.wood = 0;
  if (sea) land.mesa = [120 + j(3), 34 + j(3)];
  land.name = `${nm[Math.floor(kind.name * nm.length)]} Water, ${WOODS[kind.wood] || HILLS[kind.hill]}`;
  const pal: [number, number] = [land.peak[0] + 35, land.peak[1] - 7], islets: [number, number, number][] = sea ? [[92, 70, 5], [90, 106, 5], [124, 102, 6], [126, 78, 5], [104, 122, 6], [98, 52, 5], [131, 122, 5], [84, 128, 5], [134, 58, 5], [104, 16, 6], [134, 10, 4]] : kind.lake === 2 ? [[90, 74, 5], [88, 104, 4.4], [122, 100, 5], [119, 78, 4], [101, 112, 4]] : [];
  const me0 = (x: number, z: number) => Math.hypot(x - land.mesa[0], z - land.mesa[1]);
  const hs = new Float32Array(W * D), rock = new Float32Array(W * D), sandy = new Float32Array(W * D);
  const creek: [number, number][] = [[land.peak[0] + 14, land.peak[1] + 13], [62, 50], [71, 58], [77, 71], [86, 80]];
  const creekAt = (x: number, z: number) => {
    let best = 99, along = 0;
    for (let k = 0; k < creek.length - 1; k++) {
      const [ax, az] = creek[k], [bx, bz] = creek[k + 1], dx = bx - ax, dz = bz - az;
      const t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz), 0, 1), d = Math.hypot(x - ax - dx * t, z - az - dz * t);
      if (d < best) { best = d; along = (k + t) / (creek.length - 1); }
    }
    return [best, along];
  };
  for (let Z = 0; Z < D; Z++) for (let X = 0; X < W; X++) {
    const x = X - WEST, z = Z - NORTH, k = Z * W + X, n = fbm2(x / 26, z / 26, s), n2 = fbm2(x / 9, z / 9, s + 50, 3);
    let h = 21 + (n - 0.5) * (moor ? 15 : 9) + (n2 - 0.5) * 2 + (moor ? smooth(46, 6, z) * 9 * n : 0);
    if (x < -32 || z < -32 || x >= CORE + 32 || z >= CORE + 32) {
      [hs[k], rock[k], sandy[k]] = outer.extend(x, z, h, 0, 0, n, n2);
      continue;
    }
    /* a level meadow for the village */
    const v = Math.hypot((x - land.village[0]) / 1.15, z - land.village[1]);
    h = lerp(h, 22 + (n2 - 0.5) * 0.8, smooth(36, 18, v));
    /* the mountain */
    const p = Math.hypot(x - land.peak[0], z - land.peak[1]) + (fbm2(x / 12, z / 12, s + 9) - 0.5) * 16;
    const ridge = 1 - Math.abs(noise2(x / 13, z / 13, s + 4) * 2 - 1);
    /* (its little brother, if it has one) */
    const p2 = kind.hill === 1 ? Math.hypot(x - pal[0], z - pal[1]) + (fbm2(x / 10, z / 10, s + 19) - 0.5) * 12 : 99, up = Math.max(smooth(40, 3, p), smooth(moor ? 30 : 24, 2, p2) * (moor ? 0.86 : 0.74));
    let mh = up * 27 + up * ridge * 8; if (kind.hill === 2) mh = mh > 21 ? 21 + (mh - 21) * 0.12 : mh; else if (kind.hill === 3) mh = mh * 1.08 - smooth(10, 3, p) * 9;
    mh = lerp(mh, Math.floor(mh / 3.4) * 3.4, 0.55);
    h += mh;
    rock[k] = up > 0.24 ? up + ridge * 0.15 : 0;
    /* the lake */
    const l = Math.hypot((x - land.lake[0] - (kind.lake === 1 ? Math.sin(z / 13 + s) * 5 : 0)) / (kind.lake === 1 ? 25 : 31), (z - land.lake[1]) / (kind.lake === 1 ? 42 : 27)) + (fbm2(x / 15, z / 15, s + 21) - 0.5) * 0.35;
    h = lerp(h, 9.5 + n2 * 2, smooth(1.12, 0.55, l));
    sandy[k] = smooth(1.42, 1.05, l) * (h < 22 ? 1 : 0.4);
    /* or all of it, as far as anybody can see */
    if (sea) { const s1 = Math.max(smooth(82, 100, x + (n - 0.5) * 22), smooth(114, 130, z + (n - 0.5) * 18) * smooth(16, 40, x + z * 0.1)) * smooth(17, 30, me0(x, z)); h = lerp(h, 9.5 + n2 * 2, s1); if (s1 > 0.02 && h < 23) sandy[k] = Math.max(sandy[k], 1); }
    /* its island */
    const isl = Math.hypot(x - land.island[0], z - land.island[1]) + (n2 - 0.5) * 3;
    /* (with a beach all round it, that anybody can walk up) */
    if (isl < 19) h = Math.max(h, isl < 10 ? lerp(LAKE_Y - 0.4, 22.6, smooth(10, 2.5, isl)) : lerp(LAKE_Y - 0.4, 8, (isl - 10) / 9));
    if (isl < 11) sandy[k] = 0;
    for (const [ax, az, R] of islets) { const q = Math.hypot(x - ax, z - az) + (n2 - 0.5) * 3; if (q < R + 9) { h = Math.max(h, q < R ? lerp(LAKE_Y - 0.2, 20.6, smooth(R, 1, q)) : lerp(LAKE_Y - 0.2, 9, (q - R) / 9)); if (q < R + 1) sandy[k] = 0; } }
    /* the mesa: straight up, flat on top */
    const me = Math.hypot(x - land.mesa[0], (z - land.mesa[1]) * 1.1) + (noise2(x / 5, z / 5, s + 77) - 0.5) * 3.2;
    if (me < 12) { h = Math.max(h, lerp(h, 40 + (n2 - 0.5), smooth(10, 7.4, me))); if (me < 10.4) rock[k] = me < 6.6 ? -1 : 1; }
    /* (in the skerries there is a bar of sand out to it, for anybody with dry socks to lose) */
    if (sea) { const ax = 80, az = 52, bx = land.mesa[0], bz = land.mesa[1], q = clamp(((x - ax) * (bx - ax) + (z - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2), 0, 1), d = Math.hypot(x - ax - (bx - ax) * q, z - az - (bz - az) * q + Math.sin(q * 9) * 3) + (n2 - 0.5) * 2; if (d < 7 && me > 9) { h = Math.max(h, lerp(LAKE_Y + 1.6, 10, smooth(2.4, 7, d))); if (d < 5) sandy[k] = 1.2; } }
    /* the dunes */
    const du = Math.hypot(x - land.dunes[0], z - land.dunes[1]);
    const dw = moor ? 0 : smooth(40, 22, du);
    h += dw * (2.8 + Math.sin((x * 0.12 + z) * 0.27 + n * 4) * 2.5);
    sandy[k] = Math.max(sandy[k], dw * 1.2);
    const [cd, al] = creekAt(x, z);
    /* where it is hot there is grass by the water and round the houses, and nowhere else */
    if (hot) { const g = Math.max(smooth(39, 31, v + (n2 - 0.5) * 10), smooth(1.62, 1.4, l), smooth(11, 7, cd + (n2 - 0.5) * 5)); if (!rock[k] || rock[k] < 0.3) { sandy[k] = Math.max(sandy[k], 1.2 * (1 - g)); h += (1 - g) * (1 - smooth(0.1, 0.4, up)) * (2 + Math.sin((x * 0.1 + z * 0.8) * 0.3 + n * 7) * 2.2) * smooth(1.7, 2.1, l); } }
    /* the creek */
    if (cd < 6) {
      const bed = lerp(34, LAKE_Y - 1, smooth(0, 0.86, al)) ;
      const t = smooth(4.6, 1.6, cd);
      if (h > bed) h = lerp(h, bed, t);
      if (cd < 3.4) { sandy[k] = Math.max(sandy[k], al > 0.25 ? 0.8 : 0); }
    }
    if (inCore(X, Z)) hs[k] = h;
    else [hs[k], rock[k], sandy[k]] = outer.extend(x, z, h, rock[k], sandy[k], n, n2);
  }
  /* The rest of the work is in world coordinates. */
  for (const point of [land.village, land.lake, land.island, land.mesa, land.peak, land.dunes, land.landmark, ...creek, ...islets]) {
    point[0] += WEST; point[1] += NORTH;
  }
  /* on sand and grass, a step one block wide is a notch and not a step: do what most of the neighbours do */
  const neighbours = [-1, 1, -W, W, -W - 1, -W + 1, W - 1, W + 1];
  const lv = new Int16Array(W * D); for (let k = 0; k < W * D; k++) lv[k] = Math.round(hs[k]);
  for (let pass = 0; pass < 5; pass++) for (let z = 1; z < D - 1; z++) for (let x = 1; x < W - 1; x++) {
    const k = z * W + x;
    if (rock[k] || inCore(x, z) && (x === WEST || x === WEST + CORE - 1 || z === NORTH || z === NORTH + CORE - 1)) continue;
    /* Median of nine, without allocating an array and sorting it for every column. */
    let lo = lv[k], hi = lo;
    for (const d of neighbours) { lo = Math.min(lo, lv[k + d]); hi = Math.max(hi, lv[k + d]); }
    if (hi === lo || hi - lo >= 4) continue;
    for (let y = lo; y < hi; y++) {
      let count = lv[k] <= y ? 1 : 0;
      for (const d of neighbours) if (lv[k + d] <= y) count++;
      if (count >= 5) { hi = y; break; }
    }
    lv[k] = hi;
  }
  /* an island has water all the way round it, or it is only the end of a beach: a channel too deep to wade */
  for (let k = 0; k < W * D; k++) { const q = Math.hypot((k % W) - land.island[0], Math.floor(k / W) - land.island[1]); if (q > 10.5 && q < 20) lv[k] = Math.min(lv[k], Math.round(13 + Math.max(0, Math.abs(q - 13.7) - 0.8) * 1.6)); }
  for (let z = 0; z < D; z++) for (let x = 0; x < W; x++) {
    const k = z * W + x, h = clamp(lv[k], 4, H - 8), u = x - WEST, v = z - NORTH;
    const shade = inCore(x, z) ? r : wild;
    const slope = Math.max(x + 1 < W && !(u === CORE - 1 && inCore(x, z)) ? Math.abs(hs[k] - hs[k + 1]) : 0, z + 1 < D && !(v === CORE - 1 && inCore(x, z)) ? Math.abs(hs[k] - hs[k + W]) : 0);
    const bed = 3 + Math.round(noise2(u / 14, v / 14, s + 31) * 3);
    const bare = rock[k] > 0.3 || (slope > 2.2 && rock[k] >= 0);
    const deep = 3 + Math.round(noise2(u / 8, v / 8, s + 33) * 3);
    for (let y = 0; y <= h; y++) {
      let m: number;
      const from = h - y;
      if (y < bed) m = M.BEDROCK;
      else if (from < deep && !bare) {
        const sand = sandy[k] > 0.42 + (noise2(u / 4, v / 4, s + 60) - 0.5) * 0.3 || h <= LAKE_Y;
        m = sand ? M.SAND : from === 0 ? M.TURF : M.DIRT;
      } else {
        m = M.STONE;
        const c = noise3(u / 11, y / 2.6, v / 11, s + 40), o = noise3(u / 5, y / 4, v / 5, s + 41), g = noise3(u / 2.6, y / 2.6, v / 2.6, s + 42);
        if (c > 0.77) m = M.COAL; else if (o > 0.79) m = M.ORE; else if (g > 0.885 && (y < 17 || rock[k] > 0.4)) m = M.GOLD;
        if (bare && from === 0 && rock[k] > 0 && rock[k] < 0.62 && slope < 1.2 && noise2(u / 6, v / 6, s + 70) > 0.46) m = M.TURF;
      }
      w.m[at(x, y, z)] = m; w.s[at(x, y, z)] = shade() * 256;
    }
    /* snow on the heights */
    if (h > (hot ? 99 : moor ? 36 : 45) + noise2(u / 4, v / 4, s + 71) * 4) { w.set(x, h, z, M.SNOW); if (h > 49) w.set(x, h + 1, z, M.SNOW); }
    for (let y = h + 1; y <= LAKE_Y; y++) w.set(x, y, z, M.WATER, 60);
  }
  w.resetTerrainCache();
  /* the spring, and the lip that keeps the lake at its level */
  const [sx, sz] = creek[0], sy = w.ground(sx, sz);
  land.spring = [sx, sy + 1, sz];
  for (const [dx, dz] of [[0, 0], [1, 0], [0, 1]]) w.set(sx + dx, w.ground(sx + dx, sz + dz) + 1, sz + dz, M.FAUCET);
  let sluices = 0;
  for (let q = 0; q < 4000 && sluices < 5; q++) {
    const x = WEST + 60 + ((r() * 80) | 0), z = NORTH + 60 + ((r() * 70) | 0);
    if (w.ground(x, z) === LAKE_Y && w.get(x, LAKE_Y + 1, z) === M.EMPTY && (w.get(x + 1, LAKE_Y, z) === M.WATER || w.get(x, LAKE_Y, z + 1) === M.WATER) && Math.hypot(x - WEST - 86, z - NORTH - 80) > 14) { w.set(x, LAKE_Y + 1, z, M.DRAIN); sluices++; }
  }
  /* a cave with a light of its own, in the side of the mountain that faces the village */
  const cx = land.peak[0] + 2, cz = land.peak[1] + 21, cy = w.ground(cx, cz + 5) + 3;
  land.cave = [cx, cy, cz];
  for (let k = 0; k < 15; k++) {
    const X = cx + Math.sin(k * 0.5) * 3, Z = cz + 6 - k * 1.25, Y = cy + Math.sin(k * 0.35), R = 3 + (k > 8 ? 1.6 : 0) + r() * 0.5;
    for (let dy = -5; dy <= 5; dy++) for (let dz = -5; dz <= 5; dz++) for (let dx = -5; dx <= 5; dx++)
      if (dx * dx + dy * dy * 1.2 + dz * dz < R * R) { const x = Math.round(X + dx), y = Math.round(Y + dy), z = Math.round(Z + dz); if (w.inside(x, y, z) && y > cy - 3 && w.get(x, y, z) !== M.BEDROCK) w.set(x, y, z, M.EMPTY); }
  }
  for (let k = 0; k < 160; k++) {
    const x = Math.round(cx + (r() - 0.5) * 11), z = Math.round(cz - 3 - r() * 11), y = w.ground(x, z, cy);
    if (y > cy - 6 && y < cy + 2 && w.get(x, y + 1, z) === M.EMPTY && !w.sky(x, y, z)) {
      if (k < 34) w.set(x, y + 1, z, M.GLOWCAP); else if (k < 60) w.set(x, y, z, M.GOLD);
    }
  }
  /* boulders */
  for (let k = 0; k < 16; k++) {
    const x = WEST + 6 + r() * (CORE - 12), z = NORTH + 6 + r() * (CORE - 12), R = 1.3 + r() * 1.9, y = w.ground(x | 0, z | 0);
    if (Math.hypot(x - land.village[0], z - land.village[1]) < 22 || y > 34 || Math.hypot(x - land.mesa[0], z - land.mesa[1]) < 14) continue;
    for (let dy = -3; dy <= 3; dy++) for (let dz = -3; dz <= 3; dz++) for (let dx = -3; dx <= 3; dx++)
      if (Math.hypot(dx, dy * 1.2, dz) < R + (r() - 0.5) * 0.5) w.set((x + dx) | 0, y + dy, (z + dz) | 0, M.STONE);
  }
  /* red arches, big enough to throw somebody through */
  const arch = (X: number, Z: number, y: number, radius: number, a: number, roll: () => number) => {
    for (let q = 0; q <= 40; q++) {
      const t = (q / 40) * Math.PI, c = Math.cos(t), r = 2.3 + Math.abs(c) * 1.5, n = Math.ceil(r);
      const cx = Math.round(X + Math.cos(a) * c * radius), cy = Math.round(y - 1 + Math.sin(t) * radius * 1.15), cz = Math.round(Z + Math.sin(a) * c * radius);
      for (let dy = -n; dy <= n; dy++) for (let dz = -n; dz <= n; dz++) for (let dx = -n; dx <= n; dx++) {
        if (Math.hypot(dx, dy, dz) >= r + (roll() - 0.5) * 0.6) continue;
        const x = cx + dx, Y = cy + dy, z = cz + dz;
        if (w.inside(x, Y, z) && w.get(x, Y, z) !== M.BEDROCK) w.set(x, Y, z, (Y + ((x - WEST + z - NORTH) >> 4)) % 7 === 0 ? M.ORE : M.STONE);
      }
    }
  };
  if (hot) for (const [ax, az, R, a] of [[26, 122, 13, 0.4], [119, 128, 11, 2.2], [84, 24, 12, 1.2]]) {
    const X = WEST + ax + j(3), Z = NORTH + az + j(3);
    arch(X, Z, w.ground(X, Z), R, a, r);
  }
  /* stones that somebody stood on end, in a ring. nobody remembers why */
  if (moor) { const X = WEST + 82 + j(3), Z = NORTH + 124 + j(2), Y = w.ground(X, Z); for (let dz = -13; dz <= 13; dz++) for (let dx = -13; dx <= 13; dx++) { const d = Math.hypot(dx, dz); if (d > 12.5) continue; const g = w.ground(X + dx, Z + dz), y = Math.round(lerp(Y, g, smooth(10, 13, d))); for (let q = Math.min(g, y); q <= Math.max(g, y) + 1; q++) w.set(X + dx, q, Z + dz, q < y ? M.DIRT : q === y ? M.TURF : M.EMPTY); }
    for (let q = 0; q < 9; q++) { const a = (q / 9) * 6.283, x = Math.round(X + Math.cos(a) * 9), z = Math.round(Z + Math.sin(a) * 9), g = w.ground(x, z), n = q === 4 ? 3 : 7 + Math.floor(r() * 3); for (let y = g - 1; y <= g + n; y++) for (let dz = 0; dz < 2; dz++) for (let dx = 0; dx < 2; dx++) if (y < g + n || dx + dz < 1 + (q & 1)) w.set(x + dx, y, z + dz, M.STONE); w.set(X + (q % 3) - 1, w.ground(X + (q % 3) - 1, Z + Math.floor(q / 3) - 1) + 1, Z + Math.floor(q / 3) - 1, q & 1 ? M.FLOWER : M.GLOWCAP); } }
  /* trees */
  const spots: [number, number][] = [];
  const foliage = mulberry(seed ^ 0x7eef);
  const tryTree = (x: number, z: number, kind: number, gap: number, region: "core" | "outer" = "core") => {
    x |= 0; z |= 0;
    const roll = region === "core" ? r : wild;
    if (region === "core") {
      if (x < WEST + 5 || z < NORTH + 5 || x > WEST + CORE - 6 || z > NORTH + CORE - 6) return;
    } else {
      /* Leave room for branches when an older valley is laid in the middle. */
      const margin = hot ? 11 : 7;
      if (x < 6 || z < 6 || x >= W - 6 || z >= D - 6) return;
      if (x >= WEST - margin && x < WEST + CORE + margin && z >= NORTH - margin && z < NORTH + CORE + margin) return;
    }
    const y = w.ground(x, z);
    if (hot && kind !== 3 && (w.get(x, y, z) === M.SAND || kind === 1 || roll() < 0.4)) kind = 3;
    if (moor && Math.hypot(x - WEST - 82, z - NORTH - 124) < 17) return;
    if (w.get(x, y, z) !== M.TURF && !(kind === 3 && w.get(x, y, z) === M.SAND && y < LAKE_Y + 7) || w.get(x, y + 1, z) === M.WATER) return;
    if (Math.hypot((x - land.village[0]) / 1.15, z - land.village[1]) < 25 || Math.hypot(x - land.mesa[0], z - land.mesa[1]) < 8) return;
    for (const q of spots) if ((q[0] - x) ** 2 + (q[1] - z) ** 2 < gap * gap) return;
    spots.push([x, z]);
    w.plantTree(x, y + 1, z, kind, true, 0.85 + roll() * 0.35, foliage);
  };
  tryTree(land.island[0], land.island[1], kind.wood === 1 ? 0 : kind.wood === 2 ? 1 : 2, 6); islets.forEach(([x, z], k) => tryTree(x, z, kind.wood === 2 || sea && k % 3 === 2 ? 1 : sea && k % 3 === 1 ? 0 : 2, 5));
  const pines = [0.36, 0.62, 0.1, 0.36][kind.wood], pink = [0.22, 0.8, 0.06, 0.22][kind.wood];
  for (let k = 0; k < 260 && spots.length < 34; k++) { const x = r() * CORE, z = r() * 70, q = noise2(x / 20, z / 20, s + 90) > pines; tryTree(x + WEST, z + NORTH, q ? 1 : kind.wood === 1 ? 2 : 0, 7.5); }
  for (let k = 0; k < 200 && spots.length < 50; k++) { const x = WEST + r() * CORE, z = NORTH + 50 + r() * 94, q = r(); tryTree(x, z, q < pink ? 2 : kind.wood === 2 ? (q < 0.7 ? 1 : 0) : 0, 10); }
  if (hot) for (let k = 0; k < 500 && spots.length < 44; k++) { const a = r() * 6.283, q = 30 + r() * 12; tryTree(land.lake[0] + Math.cos(a) * q, land.lake[1] + Math.sin(a) * q * 0.9, 3, 6); }
  if (moor) for (let k = 0; k < 400 && spots.length < 66; k++) tryTree(WEST + r() * CORE, NORTH + r() * CORE, 1, 6.5);
  /* Something worth making the trip for, and room to put down a house. */
  const [X, Z] = land.landmark;
  if (hot) {
    arch(X, Z, 22, 17, -0.15, wild);
    for (let i = 0; i < 32; i++) {
      const a = i * 2.4;
      if (Math.abs(Math.sin(a)) > 0.4) tryTree(X + Math.cos(a) * 15, Z + Math.sin(a) * 23, 3, 7, "outer");
    }
  } else if (sea) {
    for (const [dx, dz, radius] of outer.isles) {
      tryTree(X + dx, Z + dz, 1, 5, "outer");
      if (radius > 9) tryTree(X + dx + 5, Z + dz - 2, 1, 5, "outer");
    }
  } else if (moor) {
    /* Nine standing stones, the tallest pair joined by a lintel. */
    for (let k = -4; k <= 4; k++) {
      const a = (k + 0.5) * Math.PI * 2 / 9;
      const x = X + Math.round(13 * Math.sin(a)), z = Z - Math.round(13 * Math.cos(a));
      const height = k === 0 || k === -1 ? 12 : 5 + Math.floor(wild() * 6);
      for (let dy = 1; dy <= height; dy++) for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
        if (dy < height - 1 || Math.abs(dx + dz) < 2) w.set(x + dx, 34 + dy, z + dz, M.STONE);
      }
      w.set(x, 35, z + 2, M.GLOWCAP);
    }
    for (let x = -6; x <= 6; x++) for (let z = -13; z <= -11; z++) for (let y = 47; y <= 48; y++) w.set(X + x, y, Z + z, M.STONE);
  } else {
    for (let i = 0; i < 28; i++) {
      const a = i * 2.4, radius = 13 + wild() * 9;
      if (Math.sin(a) < 0.82) tryTree(X + Math.cos(a) * radius, Z + Math.sin(a) * radius, 2, 6, "outer");
    }
  }
  /* Patches of woods separated by open grazing country. */
  const limit = spots.length + (hot ? 72 : sea ? 92 : moor ? 175 : 146);
  for (let k = 0; k < 1800 && spots.length < limit; k++) {
    const x = wild() * W, z = wild() * D;
    if (Math.hypot(x - X, z - Z) < 25 || noise2(x / 23, z / 23, s + 172) < 0.44) continue;
    const tree = hot ? 3 : moor || sea || z < NORTH ? 1 : wild() < pink ? 2 : 0;
    tryTree(x, z, tree, 7, "outer");
  }
  /* grass, flowers, reeds, a few berries */
  for (let k = 0; k < 5200 + perArea(5200); k++) {
    const local = k < 5200;
    const x = local ? WEST + Math.floor(r() * CORE) : Math.floor(wild() * W);
    const z = local ? NORTH + Math.floor(r() * CORE) : Math.floor(wild() * D);
    if (!local && inCore(x, z)) continue;
    const y = w.ground(x, z), c = w.get(x, y, z), roll = local ? r : wild;
    if (w.get(x, y + 1, z) !== M.EMPTY || y > H - 4) continue;
    if (c === M.TURF) {
      const patch = noise2((x - WEST) / 7, (z - NORTH) / 7, s + 95);
      if (patch > (moor ? 0.3 : 0.42) && roll() < (moor ? 0.8 : 0.62)) w.set(x, y + 1, z, M.TUFT);
      else if (patch < 0.21 && roll() < 0.5) { w.set(x, y + 1, z, M.FLOWER); }
    } else if (c === M.SAND && y >= LAKE_Y && y <= LAKE_Y + 1 && roll() < 0.3 && noise2((x - WEST) / 6, (z - NORTH) / 6, s + 97) > 0.6) {
      const n = 1 + ((roll() * 3) | 0); for (let q = 1; q <= n; q++) w.set(x, y + q, z, M.REED);
    }
  }
  for (let k = 0, n = 0; k < 400 && n < 9; k++) {
    const a = r() * 6.28, d = 21 + r() * 15, x = (land.village[0] + Math.cos(a) * d) | 0, z = (land.village[1] + Math.sin(a) * d) | 0, y = w.ground(x, z);
    if (w.get(x, y, z) === M.TURF && w.get(x, y + 1, z) !== M.WATER && w.get(x, y + 1, z) !== M.WOOD) { bush(w, x, y + 1, z); n++; }
  }
  if (kind.flip) mirror(w, land);
  w.dirty.fill(1); w.wake.fill(1); w.events.length = 0;
  return land;
}

/* the same again, seen in a looking-glass */
function mirror(w: World, land: Land) {
  const swap = (p: number[]) => { p[0] = W - 1 - p[0]; };
  for (const A of [w.m, w.a, w.s]) for (let y = 0; y < H; y++) for (let z = 0; z < D; z++) { const i = at(0, y, z); A.subarray(i, i + W).reverse(); }
  w.resetTerrainCache();
  for (const t of w.trees) { t.x = W - 1 - t.x; t.cells = t.cells.map(i => { const x = xOf(i); return i - x + (W - 1 - x); }); }
  for (const p of [land.village, land.lake, land.island, land.mesa, land.peak, land.spring, land.cave, land.dunes, land.landmark]) swap(p);
}
export function bush(w: World, x: number, y: number, z: number) {
  for (let dy = 0; dy < 3; dy++) for (let dz = -2; dz <= 2; dz++) for (let dx = -2; dx <= 2; dx++) {
    if (Math.hypot(dx, dy * 1.1, dz) > 2.1 || w.get(x + dx, y + dy, z + dz) === M.WATER) continue;
    const q = w.get(x + dx, y + dy, z + dz);
    if (q === M.EMPTY || q === M.TUFT || q === M.FLOWER) w.set(x + dx, y + dy, z + dz, (dx + dy * 2 + dz * 3 + 20) % 4 === 0 && dy > 0 ? M.BERRY : M.LEAF);
  }
}
