/* the valley: a box of voxels, and what each one does with its turn.

   every voxel has a material (m), a byte of memory (a: a fuse, a stalk's height, how long some water has been still)
   and a shade (s) that travels with it. the box is cut into chunks of 16; only chunks where something happened last
   turn get a turn now, so a quiet valley costs nothing.

   what is thrown (blasts, splashes, whatever the hand pours) flies free as a "bit" and turns back into a voxel where it
   lands. nothing in here draws, plays a sound or knows about folk: it tells whoever is listening (emit). */

import { M, KIND, KINDS, DENS, RUN, BURN, LIFE, LEFT, FLOOR, LIQUID, PROOF, TOUGH, SOFT, DEF, HURTS } from "./mats.ts";
import { clamp, irnd } from "./util.ts";

export const W = 320, D = 320, H = 64, C = 16;
/* The old valley is still at the heart of this one. Its size sets the pace of local
   errands and the sampling rate for weather, which works on columns at random. */
export const CORE = 144, WEST = (W - CORE) / 2, NORTH = (D - CORE) / 2;
export const inCore = (x: number, z: number) => x >= WEST && x < WEST + CORE && z >= NORTH && z < NORTH + CORE;
export const perArea = (samples: number) => Math.round(samples * W * D / (CORE * CORE));
/* The village relies on nearby shores and mines. Explore beyond them on
   every fifth attempt so people can still find new resources further out. */
export const resourceColumn = (attempt: number): [number, number] => attempt % 5
  ? [WEST + irnd(CORE), NORTH + irnd(CORE)]
  : [2 + irnd(W - 4), 2 + irnd(D - 4)];
export const SX = W + 2, SZ = D + 2, SY = H + 2, YS = SX * SZ, N = SX * SZ * SY;
export const CX = W / C, CZ = D / C, CY = H / C, NCH = CX * CY * CZ;
export const at = (x: number, y: number, z: number) => (y + 1) * YS + (z + 1) * SX + x + 1;
export const xOf = (i: number) => (i % SX) - 1;
export const zOf = (i: number) => (((i / SX) | 0) % SZ) - 1;
export const yOf = (i: number) => ((i / YS) | 0) - 1;

export type EventName =
  | "boom" | "ignite" | "douse" | "steam" | "glass" | "obsidian" | "melt" | "freeze" | "grow" | "bloom" | "nogrow" | "tree" | "pop"
  | "dissolve" | "stomp" | "splash" | "puff" | "zap" | "acid" | "gasflash" | "thermite" | "foam" | "wheat" | "burntdown" | "boing" | "rocket" | "nuke" | "meteor" | "ash" | "clone" | "moss" | "sizzle" | "glowcap" | "honeyfire" | "firework";
export interface WorldEvent { t: EventName; x: number; y: number; z: number; n: number; mat: number; }

export interface Tree { x: number; y: number; z: number; kind: number; cells: Int32Array; born: number; chop: number; wood: number; dead?: boolean; }

const N6 = [1, -1, SX, -SX, YS, -YS];
const SIDE = [1, SX, -1, -SX];
const DIAG = [1 + SX, SX - 1, -1 - SX, 1 - SX];
const SIDES8 = [1, SX, -1, -SX, 1 + SX, SX - 1, -1 - SX, 1 - SX];
/* Most transparent materials act like air to adjacent solids and light.
   Ice blocks the sky, and e.g. acid emits light of its own. */
const CLEAR_ONLY = DEF.map((d, k) => k === M.EMPTY || !!d.clear && !d.glow && !d.thin && k !== M.ICE);

/* may c take the place of d? */
function sinks(c: number, d: number) {
  if (d === M.EMPTY || d === M.FIRE || d === M.GAS) return true;
  if (d === M.FOAM) return c !== M.SNOW && c !== M.ASH;
  if (d === M.TUFT || d === M.STEM || d === M.FLOWER) return DENS[c] > 4;
  return LIQUID[d] === 1 && DENS[c] > DENS[d];
}
const SUPPORTS_SAND = Uint8Array.from(DEF, (_, c) => sinks(M.SAND, c) ? 0 : 1);
const LIQUID_SETTLE_TURNS = 46;

export const MAXBITS = 6000;

/* a fire with more than this left in it is oil */
export const OILY = 128;
export class World {
  m = new Uint8Array(N); a = new Uint8Array(N); s = new Uint8Array(N); stamp = new Uint8Array(N);
  wake = new Uint8Array(NCH); awake = new Uint8Array(NCH);
  private chunks = new Uint16Array(CX * CZ);
  /* One bit for each row in a 16 by 16 slice. A row containing only
     air and inert materials stays asleep until something changes in it. */
  private rows = new Uint16Array(NCH * C).fill(0xffff);
  /* The same row layout, independent of sleep. A bit stays set until
     meshing confirms that the row contains no transparent blocks. */
  clearRows = new Uint16Array(NCH * C).fill(0xffff);
  /* The weather and villagers ask about the same columns over and over.
     -2 means unknown, -1 means the column was empty. */
  private floors = new Int8Array(YS).fill(-2);
  private tops = new Int8Array(YS).fill(-2);
  /* chunks whose mesh is out of date */
  dirty = new Uint8Array(NCH).fill(1);
  solidDirty = new Uint8Array(NCH).fill(1);
  tick = 0;
  events: WorldEvent[] = [];
  trees: Tree[] = [];
  /* the air: 1 in full summer, down to -1 in deep winter */
  warmth = 1;
  raining = 0;
  /* bits in flight */
  nb = 0;
  bx = new Float32Array(MAXBITS); by = new Float32Array(MAXBITS); bz = new Float32Array(MAXBITS);
  vx = new Float32Array(MAXBITS); vy = new Float32Array(MAXBITS); vz = new Float32Array(MAXBITS);
  bm = new Uint8Array(MAXBITS); bs = new Uint8Array(MAXBITS); bt = new Uint16Array(MAXBITS);
  /* how many voxels did something last turn */
  active = 0;
  private flip = 0;
  private lit: number[] = [];

  constructor() {
    this.m.fill(M.VOID);
    for (let y = 0; y < H; y++) for (let z = 0; z < D; z++) this.m.fill(M.EMPTY, at(0, y, z), at(0, y, z) + W);
    /* (the lid is open: above the top there is only sky, but nothing may be stored there) */
  }

  emit(t: EventName, i: number, n = 1, mat = 0) {
    if (this.events.length < 400) this.events.push({ t, x: xOf(i) + 0.5, y: yOf(i) + 0.5, z: zOf(i) + 0.5, n, mat });
  }
  emitAt(t: EventName, x: number, y: number, z: number, n = 1, mat = 0) {
    if (this.events.length < 400) this.events.push({ t, x, y, z, n, mat });
  }

  get(x: number, y: number, z: number) {
    if (x < 0 || y < 0 || z < 0 || x >= W || z >= D) return M.VOID;
    if (y >= H) return M.EMPTY;
    return this.m[(y + 1) * YS + (z + 1) * SX + x + 1];
  }
  inside(x: number, y: number, z: number) { return x >= 0 && y >= 0 && z >= 0 && x < W && y < H && z < D; }

  /* After a bulk copy of terrain that bypasses put and swap. */
  resetTerrainCache() {
    this.floors.fill(-2); this.tops.fill(-2);
    this.rows.fill(0xffff); this.clearRows.fill(0xffff); this.solidDirty.fill(1);
  }
  private markChunk(c: number, clearOnly: boolean) {
    /* Once a solid has changed, later ripples mustn't hide that change. */
    if (!clearOnly) this.solidDirty[c] = 1;
    this.wake[c] = this.dirty[c] = 1;
  }
  touch(i: number, clearOnly = false) {
    const column = i % YS;
    this.floors[column] = this.tops[column] = -2;
    const x = (i % SX) - 1, r = (i / SX) | 0, z = (r % SZ) - 1, y = ((r / SZ) | 0) - 1;
    const cx = x >> 4, cy = y >> 4, cz = z >> 4, c = (cy * CZ + cz) * CX + cx;
    this.markChunk(c, clearOnly);
    const lx = x & 15, ly = y & 15, lz = z & 15;
    const row = c * C + ly, bit = 1 << lz;
    this.rows[row] |= bit;
    this.clearRows[row] |= bit;
    const dx = lx === 0 && cx > 0 ? -1 : lx === 15 && cx < CX - 1 ? 1 : 0;
    const dz = lz === 0 && cz > 0 ? -CX : lz === 15 && cz < CZ - 1 ? CX : 0;
    const dy = ly === 0 && cy > 0 ? -CX * CZ : ly === 15 && cy < CY - 1 ? CX * CZ : 0;
    if (dx) this.markChunk(c + dx, clearOnly);
    if (dz) this.markChunk(c + dz, clearOnly);
    if (dy) this.markChunk(c + dy, clearOnly);
    if (clearOnly) return;
    /* Corner shading samples diagonal chunks. Rain and snow also depend
       on the whole column above. Invalidate those cached solids for their
       next mesh update without waking the physics in them. */
    const solid = this.solidDirty;
    if (dx && dz) solid[c + dx + dz] = 1;
    if (dx && dy) solid[c + dx + dy] = 1;
    if (dz && dy) solid[c + dz + dy] = 1;
    if (dx && dz && dy) solid[c + dx + dz + dy] = 1;
    for (let below = c - CX * CZ; below >= 0; below -= CX * CZ) solid[below] = 1;
  }
  stay(i: number) {
    const x = (i % SX) - 1, r = (i / SX) | 0, z = (r % SZ) - 1, y = ((r / SZ) | 0) - 1;
    this.wake[((y >> 4) * CZ + (z >> 4)) * CX + (x >> 4)] = 1;
  }

  put(i: number, mat: number, aux = 0, shade = irnd(256)) {
    const old = this.m[i];
    if (old === M.VOID) return;
    this.m[i] = mat; this.a[i] = aux; this.s[i] = shade; this.stamp[i] = this.tick & 255;
    this.touch(i, CLEAR_ONLY[old] && CLEAR_ONLY[mat]);
  }
  set(x: number, y: number, z: number, mat: number, aux = 0) { if (this.inside(x, y, z)) this.put(at(x, y, z), mat, aux); }
  clear(i: number) { this.put(i, M.EMPTY, 0, 0); }
  private swap(i: number, j: number) {
    const { m, a, s } = this;
    let t = m[i]; m[i] = m[j]; m[j] = t;
    t = a[i]; a[i] = a[j]; a[j] = t;
    t = s[i]; s[i] = s[j]; s[j] = t;
    this.stamp[i] = this.stamp[j] = this.tick & 255;
    const clearOnly = CLEAR_ONLY[m[i]] && CLEAR_ONLY[m[j]];
    this.touch(i, clearOnly); this.touch(j, clearOnly);
  }

  /* the first floor at or under y (its own y), or -1 */
  ground(x: number, z: number, y = H - 1) {
    if (x < 0 || z < 0 || x >= W || z >= D) return -1;
    const column = (z + 1) * SX + x + 1, cached = this.floors[column];
    if (y >= H - 1 && cached >= -1) return cached;
    let k = Math.min(y, H - 1), i = at(x, k, z);
    while (k >= 0 && !FLOOR[this.m[i]]) { k--; i -= YS; }
    if (y >= H - 1) this.floors[column] = k;
    return k >= 0 ? k : -1;
  }
  /* the highest thing of any sort in a column (its y), or -1 */
  top(x: number, z: number) {
    const column = (z + 1) * SX + x + 1, cached = this.tops[column];
    if (cached >= -1) return cached;
    let k = H - 1, i = at(x, k, z);
    while (k >= 0 && this.m[i] === M.EMPTY) { k--; i -= YS; }
    return this.tops[column] = k;
  }
  sky(x: number, y: number, z: number) {
    for (let i = at(x, y + 1, z), k = y + 1; k < H; k++, i += YS) if (this.m[i] !== M.EMPTY) return false;
    return true;
  }
  near(x: number, y: number, z: number, r: number, mat: number) {
    for (let dy = -r; dy <= r; dy++) for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++)
      if (this.get(x + dx, y + dy, z + dz) === mat) return true;
    return false;
  }

  /* ---- bits: whatever is flying ---- */
  throwBit(x: number, y: number, z: number, vx: number, vy: number, vz: number, mat: number, shade = irnd(256)) {
    if (this.nb >= MAXBITS) return false;
    const n = this.nb++;
    this.bx[n] = x; this.by[n] = y; this.bz[n] = z; this.vx[n] = vx; this.vy[n] = vy; this.vz[n] = vz;
    this.bm[n] = mat; this.bs[n] = shade; this.bt[n] = 0;
    return true;
  }
  private dropBit(k: number) {
    const n = --this.nb;
    if (k === n) return;
    this.bx[k] = this.bx[n]; this.by[k] = this.by[n]; this.bz[k] = this.bz[n];
    this.vx[k] = this.vx[n]; this.vy[k] = this.vy[n]; this.vz[k] = this.vz[n];
    this.bm[k] = this.bm[n]; this.bs[k] = this.bs[n]; this.bt[k] = this.bt[n];
  }
  /* what a landing bit may take the place of */
  private open(i: number, mat: number) {
    const c = this.m[i];
    return c === M.EMPTY || c === M.FIRE || c === M.TUFT || c === M.GAS || (LIQUID[c] === 1 && LIQUID[mat] === 0 && c !== M.LAVA);
  }
  private stepBits() {
    const { bx, by, bz, vx, vy, vz, bm } = this;
    for (let k = this.nb - 1; k >= 0; k--) {
      const mat = bm[k];
      const drag = mat === M.SNOW || mat === M.ASH || mat === M.FOAM ? 0.9 : 0.992, g = drag < 0.95 ? 0.022 : 0.045;
      vy[k] -= g; vx[k] *= drag; vz[k] *= drag; vy[k] *= drag;
      const steps = Math.ceil(Math.max(Math.abs(vx[k]), Math.abs(vy[k]), Math.abs(vz[k])) / 0.9) || 1;
      let done = false;
      for (let q = 0; q < steps && !done; q++) {
        const ox = bx[k], oy = by[k], oz = bz[k];
        let nx = ox + vx[k] / steps, nz = oz + vz[k] / steps;
        const ny = oy + vy[k] / steps;
        if (nx < 0.01 || nx > W - 0.01) { vx[k] *= -0.4; nx = clamp(nx, 0.02, W - 0.02); }
        if (nz < 0.01 || nz > D - 0.01) { vz[k] *= -0.4; nz = clamp(nz, 0.02, D - 0.02); }
        bx[k] = nx; by[k] = ny; bz[k] = nz;
        if (ny >= H) continue;
        const X = nx | 0, Y = Math.floor(ny), Z = nz | 0;
        const c = Y < 0 ? M.VOID : this.m[at(X, Y, Z)];
        if (c === M.EMPTY || c === M.FIRE || c === M.GAS || (SOFT[c] && c !== M.FOAM && vy[k] > -0.2)) continue;
        /* it has hit something: go back to where there was room, or climb out of it */
        let i = at(clamp(ox | 0, 0, W - 1), clamp(Math.floor(oy), 0, H - 1), clamp(oz | 0, 0, D - 1)), found = -1;
        if (LIQUID[mat] && LIQUID[c] && mat !== c) this.meet(at(X, Y, Z), mat);
        for (let up = 0; up < 24 && i < N - YS; up++, i += YS) if (this.open(i, mat)) { found = i; break; }
        if (found >= 0 && mat !== M.EMPTY) {
          const was = this.m[found];
          if (mat === M.FIRE) { if (was === M.EMPTY) this.put(found, M.FIRE, 20 + irnd(30)); }
          else {
            if (LIQUID[was]) { /* what it lands in is pushed up over it */
              let j = found;
              while (LIQUID[this.m[j]] && j < N - YS * 2) j += YS;
              if (this.m[j] === M.EMPTY) this.put(j, was, 0, this.s[found]);
              if (vy[k] < -0.5) this.emit("splash", found, 1, was);
            }
            this.put(found, mat, 0, this.bs[k]);
            if (mat === M.POPSEED || mat === M.SOAP) this.stay(found);
          }
        }
        done = true;
      }
      if (done || ++this.bt[k] > 900) this.dropBit(k);
    }
  }
  /* two liquids meeting in mid air */
  private meet(i: number, mat: number) {
    const c = this.m[i];
    if (c === M.LAVA && mat === M.WATER) { this.put(i, M.STONE); this.emit("obsidian", i); }
    else if (c === M.WATER && mat === M.LAVA) { this.put(i, M.STONE); this.emit("obsidian", i); }
  }

  /* ---- fire and bangs ---- */
  /* how willing the thatch is to burn */
  damp = 1;
  /* a puddle on the grass soaks away, winter or summer. only what was water on the first day is water to skate on */
  soaks: ((i: number) => boolean) | null = null;
  /* what fire can't touch, whatever it is made of: the beams of a stone house */
  proof: ((i: number) => boolean) | null = null;
  ignite(i: number) {
    const c = this.m[i]; if (c === M.THATCH && this.damp < 1 && Math.random() > this.damp) return false;
    if (c === M.GUNPOWDER) { if (this.a[i] === 0) { this.a[i] = 5; this.stay(i); this.emit("ignite", i, 1, c); } return true; }
    if (c === M.GAS) { this.put(i, M.FIRE, 8); this.emit("gasflash", i); return true; }
    if (c === M.THERMITE) { this.put(i, M.BURNTHERMITE, 60 + irnd(40)); this.emit("thermite", i); return true; }
    if (c === M.OIL) { this.put(i, M.FIRE, OILY + 50 + irnd(75)); this.emit("ignite", i, 1, c); return true; }
    if (c === M.HONEY) return false;
    if (!BURN[c] || this.proof?.(i)) return false;
    const life = LIFE[c];
    if (life < 60) this.put(i, M.FIRE, life + irnd(life));
    else { const v = LEFT[c] === M.ASH ? 0 : 1; this.put(i, M.EMBER, Math.min(120, (life >> 2) + irnd(life >> 2)) * 2 + v, irnd(256)); }
    if (Math.random() < 0.12) this.emit("ignite", i, 1, c);
    return true;
  }

  /* a blast. what is loose or weak flies; what is near the middle is gone */
  explode(x: number, y: number, z: number, r: number, hot = 0.25) {
    const R = Math.ceil(r), cx = Math.floor(x), cy = Math.floor(y), cz = Math.floor(z);
    const budget = Math.min(900, MAXBITS - this.nb - 200);
    const vol = 4.2 * r * r * r, /* (a big bang makes dust, and not a field full of bricks) */ share = Math.min(r > 9 ? 0.1 : r > 5 ? 0.2 : 0.36, budget / vol);
    for (let dy = -R; dy <= R; dy++) for (let dz = -R; dz <= R; dz++) for (let dx = -R; dx <= R; dx++) {
      const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (d > r) continue;
      const X = cx + dx, Y = cy + dy, Z = cz + dz;
      if (!this.inside(X, Y, Z)) continue;
      const i = at(X, Y, Z), c = this.m[i];
      if (c === M.VOID || c === M.BEDROCK) continue;
      const f = d / r + (Math.random() - 0.5) * 0.16;
      if (c === M.EMPTY) { if (Math.random() < hot * 0.18 * (1 - f)) this.put(i, M.FIRE, 6 + irnd(18)); continue; }
      if (c === M.GUNPOWDER || c === M.GAS || c === M.THERMITE) { this.ignite(i); if (c === M.GUNPOWDER) this.a[i] = 1 + irnd(5); continue; }
      if (f > 1 - TOUGH[c]) {
        if (BURN[c] > 0.1 && Math.random() < hot * 0.5) this.ignite(i);
        continue;
      }
      let out = c as number;
      if (c === M.STONE) out = M.RUBBLE; else if (c === M.TURF) out = M.DIRT; else if (c === M.FIRE || c === M.TUFT || c === M.FLOWER || c === M.STEM) out = M.EMPTY;
      const keep = c === M.GOLD || c === M.ORE ? 1 : share;
      this.put(i, M.EMPTY, 0, 0);
      if (out && Math.random() < keep) {
        const v = (1.35 - f) * (0.55 + Math.random() * 0.75) * Math.min(1.5, 0.5 + r * 0.07), q = d || 1;
        const solid = KINDS[out] === KIND.SOLID;
        /* earth and boards come down as what they were, a lump at a time */
        this.throwBit(X + 0.5, Y + 0.5, Z + 0.5, (dx / q) * v + (Math.random() - 0.5) * 0.3, Math.abs(dy / q) * v + 0.35 + Math.random() * 0.5, (dz / q) * v + (Math.random() - 0.5) * 0.3,
          solid && BURN[out] > 0.1 && Math.random() < hot ? M.FIRE : out);
      }
    }
    this.emitAt("boom", x, y, z, r);
  }
  /* a whole heap of powder that touches itself, gone at once */
  private heap(i: number) {
    const { m } = this, seen = [i];
    m[i] = M.EMPTY;
    let sx = 0, sy = 0, sz = 0;
    for (let q = 0; q < seen.length && seen.length < 1400; q++) {
      const j = seen[q];
      sx += xOf(j); sy += yOf(j); sz += zOf(j);
      for (const d of N6) if (m[j + d] === M.GUNPOWDER) { m[j + d] = M.EMPTY; seen.push(j + d); }
    }
    for (const j of seen) this.touch(j);
    const n = seen.length;
    this.explode(sx / n + 0.5, sy / n + 0.5, sz / n + 0.5, clamp(2.2 + Math.cbrt(n) * 1.25, 3, 15));
  }

  /* ---- a turn ---- */
  step() {
    this.tick++;
    const { wake, awake, chunks, rows } = this;
    awake.set(wake); wake.fill(0);
    this.flip ^= 1;
    this.active = 0;
    const tk = this.tick & 255, m = this.m, stamp = this.stamp;
    const dir = this.flip ? -1 : 1, corner = this.flip ? C - 1 : 0;
    for (let cy = 0; cy < CY; cy++) {
      /* Collect the awake chunks once for all sixteen layers.
         Preserve the alternating traversal order and bottom-up physics. */
      let n = 0;
      for (let q = 0; q < CX * CZ; q++) {
        const k = this.flip ? CX * CZ - 1 - q : q;
        const c = cy * CX * CZ + k;
        if (awake[c]) chunks[n++] = c;
      }
      if (!n) continue;
      for (let ly = 0; ly < C; ly++) {
        for (let q = 0; q < n; q++) {
          const chunk = chunks[q], slice = chunk * C + ly;
          let mask = rows[slice];
          if (!mask) continue;
          const start = at((chunk % CX) * C + corner, cy * C + ly, (((chunk / CX) | 0) % CZ) * C);
          while (mask) {
            const lz = 31 - Math.clz32(this.flip ? mask : mask & -mask);
            mask ^= 1 << lz;
            let i = start + lz * SX, quiet = true;
            for (let lx = 0; lx < C; lx++, i += dir) {
              const c = m[i];
              if (c < 2 || QUIET[c]) continue;
              quiet = false;
              if (stamp[i] !== tk) this.cell(i, c);
            }
            if (quiet) rows[slice] &= ~(1 << lz);
          }
        }
      }
    }
    if (this.lit.length) { const l = this.lit; this.lit = []; for (const i of l) if (m[i] === M.GUNPOWDER) this.heap(i); }
    this.stepBits();
    this.weather();
  }

  private cell(i: number, c: number) {
    /* A grain can't fall or slide if all nine destinations below it
       support sand. Still roll for direction so later turns stay in sync. */
    if (c === M.SAND) {
      const j = i - YS, blocked = SUPPORTS_SAND, m = this.m;
      if (blocked[m[j]] && blocked[m[j - 1]] && blocked[m[j + 1]] && blocked[m[j - SX]] && blocked[m[j + SX]] &&
          blocked[m[j - SX - 1]] && blocked[m[j - SX + 1]] && blocked[m[j + SX - 1]] && blocked[m[j + SX + 1]]) {
        this.active++; irnd(8); return;
      }
    }
    switch (KINDS[c]) {
      case KIND.POWDER: return this.powder(i, c);
      case KIND.LIQUID: return this.liquid(i, c);
      case KIND.FIRE: return this.fire(i);
      case KIND.GAS: return this.gas(i, c);
      default: return this.solid(i, c);
    }
  }

  private powder(i: number, c: number): void {
    const m = this.m;
    this.active++;
    if (c === M.GUNPOWDER) {
      const f = this.a[i];
      if (f > 0) {
        this.stay(i);
        if (f > 1) {
          this.a[i] = f - 1;
          for (const d of N6) if (m[i + d] === M.GUNPOWDER && this.a[i + d] === 0 && Math.random() < 0.6) { this.a[i + d] = 4 + irnd(3); }
          return;
        }
        let n = 0;
        for (const d of N6) if (m[i + d] === M.GUNPOWDER) n++;
        if (n >= 3) this.lit.push(i);
        else { this.put(i, M.FIRE, 6 + irnd(8)); for (const d of N6) if (m[i + d] === M.GUNPOWDER) this.ignite(i + d); else if (BURN[m[i + d]] > 0.1) this.ignite(i + d); }
        return;
      }
    } else if (c === M.POPSEED) {
      for (const d of N6) if (m[i + d] === M.WATER) {
        this.put(i, M.EMPTY, 0, 0);
        const x = xOf(i) + 0.5, y = yOf(i), z = zOf(i) + 0.5;
        for (let k = 0; k < 22; k++) {
          const q = i + (k % 3) * YS * -1 + SIDES8[k & 7];
          if (m[q] === M.WATER) { this.put(q, M.EMPTY, 0, 0); this.throwBit(x + Math.random() - 0.5, y + 2, z + Math.random() - 0.5, (Math.random() - 0.5) * 0.45, 1 + Math.random() * 0.75, (Math.random() - 0.5) * 0.45, M.WATER); }
        }
        this.emit("pop", i, 1);
        return;
      }
    } else if (c === M.SOAP) {
      for (const d of N6) if (m[i + d] === M.WATER) {
        this.put(i, M.FOAM);
        let n = 0;
        for (let up = i + YS, k = 0; k < 14 && n < 4; k++, up += YS) if (m[up] === M.EMPTY) { this.put(up, M.FOAM); n++; for (const q of SIDE) if (m[up + q] === M.EMPTY && Math.random() < 0.6) this.put(up + q, M.FOAM); }
        this.emit("foam", i);
        return;
      }
    } else if (c === M.FOAM) {
      this.stay(i);
      if (Math.random() < 0.003) { this.put(i, M.EMPTY, 0, 0); return; }
      for (const d of N6) if (m[i + d] === M.FIRE || m[i + d] === M.EMBER) { this.put(i + d, m[i + d] === M.FIRE ? M.EMPTY : M.ASH); this.emit("douse", i + d); }
    } else if (c === M.SNOW) {
      for (const d of N6) { const q = m[i + d]; if (q === M.FIRE || q === M.LAVA || q === M.EMBER || q === M.LAMP) { this.put(i, Math.random() < 0.5 ? M.WATER : M.EMPTY); return; } }
      if (LIQUID[m[i - YS]] && Math.random() < 0.05) { this.put(i, M.EMPTY, 0, 0); return; }
    } else if (c === M.BURNTHERMITE) {
      this.stay(i);
      if (this.a[i] <= 1) { this.put(i, Math.random() < 0.4 ? M.METAL : M.EMPTY); return; }
      this.a[i]--;
      if (Math.random() < 0.25) this.emit("thermite", i);
      for (const d of N6) {
        const q = m[i + d];
        if (q === M.THERMITE) { if (Math.random() < 0.25) this.put(i + d, M.BURNTHERMITE, 60 + irnd(40)); }
        else if (q === M.WATER || q === M.ICE || q === M.SNOW) { this.put(i + d, M.EMPTY); this.emit("steam", i + d); }
        else if (q !== M.EMPTY && !PROOF[q] && KINDS[q] === KIND.SOLID && Math.random() < 0.07) this.put(i + d, BURN[q] ? M.FIRE : M.EMPTY, 12);
      }
    } else if (c === M.THERMITE || c === M.SEED) {
      if (c === M.SEED && this.sprout(i)) return;
    }
    /* falling, two at a time where there is room */
    const b = m[i - YS];
    if (sinks(c, b)) {
      if (LIQUID[b] && Math.random() < (c === M.SEED || c === M.ASH ? 0.7 : 0.3)) { this.stay(i); return; }
      if (b === M.FIRE) this.put(i - YS, M.EMPTY, 0, 0);
      if (b === M.TUFT || b === M.STEM || b === M.FLOWER) this.put(i - YS, M.EMPTY, 0, 0);
      if (c === M.SNOW || c === M.ASH || c === M.FOAM) { if (Math.random() < 0.45) { this.stay(i); return; } this.swap(i, i - YS); return; }
      if (b === M.EMPTY && m[i - 2 * YS] === M.EMPTY) this.swap(i, i - 2 * YS);
      else this.swap(i, i - YS);
      return;
    }
    const r = irnd(8);
    for (let k = 0; k < 8; k++) {
      const d = SIDES8[(r + k * 3) & 7], s = m[i + d];
      if ((c === M.SNOW || c === M.GUNPOWDER) && k > 2) break;   /* (these stand steeper) */
      if ((s === M.EMPTY || (LIQUID[s] && DENS[s] < DENS[c])) && sinks(c, m[i + d - YS])) {
        if (Math.random() > RUN[c] || (LIQUID[s] && Math.random() < 0.5)) { this.stay(i); return; }
        this.swap(i, i + d - YS);
        return;
      }
    }
  }

  private liquid(i: number, c: number): void {
    const m = this.m;
    this.active++;
    if (c === M.LAVA) { if (this.lava(i)) return; }
    else if (c === M.ACID) { if (this.acid(i)) return; }
    else if (c === M.WATER) {
      /* Surrounded water has nowhere to flow. A still surface also checks
         the diagonals. Keep the same direction and diagonal rolls. */
      if (m[i - YS] === c && m[i - 1] === c && m[i + 1] === c && m[i - SX] === c && m[i + SX] === c) {
        if (LIQUID[m[i + YS]]) { irnd(4); return; }
        if (m[i + YS] === M.EMPTY && this.a[i] >= LIQUID_SETTLE_TURNS &&
            m[i - SX - 1] && m[i - SX + 1] && m[i + SX - 1] && m[i + SX + 1]) {
          irnd(4); irnd(2); return;
        }
      }
      for (const d of N6) {
        const q = m[i + d];
        if (q === M.FIRE) { /* (water does nothing to burning oil, as anybody with a frying pan can tell you) */ if (this.a[i + d] >= OILY) continue; this.put(i + d, M.EMPTY, 0, 0); this.emit("douse", i + d); if (Math.random() < 0.25) { this.put(i, M.EMPTY, 0, 0); this.emit("steam", i); return; } }
        else if (q === M.EMBER) { this.put(i + d, Math.random() < 0.6 ? M.ASH : M.EMPTY); this.emit("douse", i + d); this.put(i, M.EMPTY, 0, 0); this.emit("steam", i); return; }
      }
    } else if (c === M.MOLTEN) {
      this.stay(i);
      if (Math.random() < 0.012) { this.put(i, M.GLASS); this.emit("glass", i); return; }
    } else if (c === M.HONEY) {
      for (const d of N6) if (m[i + d] === M.EMBER && Math.random() < 0.02) { this.emit("honeyfire", i); this.put(i, M.FIRE, 30); return; }
    }
    if (RUN[c] < 1 && Math.random() > RUN[c]) { this.stay(i); return; }
    const b = m[i - YS];
    if (b === M.EMPTY || b === M.FIRE && this.a[i - YS] < OILY || b === M.GAS) {
      if (b === M.EMPTY && m[i - 2 * YS] === M.EMPTY && RUN[c] > 0.7) this.swap(i, i - 2 * YS); else { if (b !== M.EMPTY) this.put(i - YS, M.EMPTY, 0, 0); this.swap(i, i - YS); }
      return;
    }
    if (LIQUID[b] && b !== c && DENS[c] > DENS[b] && Math.random() < 0.4) { this.swap(i, i - YS); return; }
    if ((b === M.TUFT || b === M.STEM || b === M.CROP) && Math.random() < 0.5 && c !== M.WATER) { this.put(i - YS, M.EMPTY); return; }
    const r = irnd(4);
    for (let k = 0; k < 4; k++) {
      const j = i + SIDE[(r + k) & 3];
      if (m[j] === M.EMPTY && m[j - YS] === M.EMPTY) { this.a[i] = 0; this.swap(i, j - YS); return; }
    }
    const over = LIQUID[m[i + YS]] === 1;
    if (over && m[i + YS] !== M.EMPTY) {
      for (let k = 0; k < 4; k++) { const j = i + SIDE[(r + k) & 3]; if (m[j] === M.EMPTY) { this.a[i] = 0; this.swap(i, j); return; } }
      if (c === M.OIL && LIQUID[m[i + YS]] && m[i + YS] !== M.OIL) this.stay(i);
      return;
    }
    /* on top: look a way along the surface for somewhere lower */
    const reach = c === M.WATER ? 14 : c === M.HONEY || c === M.LAVA ? 4 : 9;
    for (let k = 0; k < 2; k++) {
      const d = k === 0 && Math.random() < 0.5 ? DIAG[(r + k) & 3] : SIDE[(r + k) & 3];
      for (let q = 1, j = i + d; q <= reach; q++, j += d) {
        if (m[j] !== M.EMPTY) break;
        const u = m[j - YS];
        if (u === M.EMPTY || (LIQUID[u] && u !== c && DENS[u] < DENS[c])) { this.a[i] = 0; if (u === M.EMPTY) this.swap(i, j - YS); else this.swap(i, j); return; }
      }
    }
    const still = this.a[i];
    if (still < LIQUID_SETTLE_TURNS) {
      this.a[i] = still + 1; this.stay(i);
      if (still < 34) { const j = i + SIDE[irnd(4)]; if (m[j] === M.EMPTY) this.swap(i, j); }
      else if (still === 40 && c !== M.LAVA && c !== M.HONEY) this.level(i);
    } else if (c === M.LAVA || c === M.ACID) this.stay(i);
  }

  /* the last look before it lies still: the whole of the surface it is on, for a hole to fill */
  /* The search never leaves its horizontal slice. */
  private seen = new Int32Array(YS); private mark = 0; private queue = new Int32Array(900);
  private level(i: number) {
    const m = this.m, q = this.queue, seen = this.seen, k = ++this.mark, base = i - i % YS;
    let n = 1; q[0] = i; seen[i - base] = k;
    for (let h = 0; h < n && n < 890; h++) for (const d of SIDE) {
      const j = q[h] + d;
      if (seen[j - base] === k || m[j] !== M.EMPTY) continue;
      seen[j - base] = k;
      if (m[j - YS] === M.EMPTY) { this.a[i] = 0; this.swap(i, j - YS); return; }
      q[n++] = j;
    }
  }

  private lava(i: number): boolean {
    const m = this.m;
    this.stay(i);
    let air = 0;
    for (const d of N6) {
      const q = m[i + d];
      if (q === M.EMPTY) { air++; continue; }
      if (q === M.LAVA || q === M.STONE || q === M.BEDROCK) continue;
      if (q === M.WATER) {
        this.put(i + d, M.EMPTY, 0, 0); this.emit("steam", i + d, 2);
        if (Math.random() < 0.6) { this.put(i, M.STONE); this.emit("obsidian", i); return true; }
      } else if (q === M.ICE || q === M.SNOW) { this.put(i + d, M.WATER); this.emit("melt", i + d); }
      else if (q === M.SAND) { if (Math.random() < 0.02) { this.put(i + d, M.MOLTEN); this.emit("glass", i + d); } }
      else if (q === M.HONEY) { this.put(i + d, M.FIRE, 30); }
      else if (q === M.TURF) { if (Math.random() < 0.08) this.put(i + d, M.DIRT); }
      else if (BURN[q] && Math.random() < 0.05 + BURN[q] * 0.5) this.ignite(i + d);
    }
    if (air && Math.random() < 0.0011) { this.put(i, M.STONE); this.emit("sizzle", i); return true; }
    if (m[i + YS] === M.EMPTY && Math.random() < 0.002) this.put(i + YS, M.FIRE, 14);
    return false;
  }

  private acid(i: number): boolean {
    const m = this.m;
    for (const d of N6) {
      const q = m[i + d];
      if (q === M.EMPTY || PROOF[q] || LIQUID[q] || q === M.FIRE) continue;
      this.stay(i);
      if (Math.random() < 0.09 * (1.1 - TOUGH[q])) {
        this.put(i + d, M.EMPTY, 0, 0); this.emit("acid", i + d, 1, q);
        if (Math.random() < 0.42) { this.put(i, M.EMPTY, 0, 0); return true; }
        return false;
      }
    }
    return false;
  }

  private fire(i: number) {
    const m = this.m;
    this.active++;
    this.stay(i);
    const left = this.a[i]; if (this.hot.length < 260 && ((this.tick + i) & 15) === 0) this.hot.push(i);
    if (left >= OILY) { this.slick(i, left); return; }
    if (left <= 1) { this.put(i, M.EMPTY, 0, 0); return; }
    this.a[i] = left - 1;
    const wet = this.raining > 0 ? 0.6 : 1;
    let fed = false;
    for (let k = 0; k < 6; k++) {
      const j = i + N6[k], q = m[j];
      if (q === M.EMPTY) continue;
      if (BURN[q]) { fed = true; if (Math.random() < (BURN[q] === 1 ? 0.7 : BURN[q] * (k === 4 ? 0.16 : 0.07) * wet)) this.ignite(j); }
      else if (q === M.SNOW || q === M.ICE) { if (Math.random() < 0.15) { this.put(j, M.WATER); this.emit("melt", j); } }
      else if (q === M.THERMITE) { if (Math.random() < 0.02) this.ignite(j); }
      else if (q === M.SAND && Math.random() < 0.0006) { this.put(j, M.GLASS); this.emit("glass", j); }
    }
    const u = i + YS;
    if (m[u] === M.EMPTY && Math.random() < (fed ? 0.22 : 0.45)) {
      /* (a flame does not float off powder without having lit it) */ if (m[i - YS] === M.GUNPOWDER) this.ignite(i - YS);
      if (fed && Math.random() < 0.6) this.put(u, M.FIRE, 6 + irnd(10));
      else { const j = Math.random() < 0.35 && m[u + SIDE[left & 3]] === M.EMPTY ? u + SIDE[left & 3] : u; const t = this.a[i]; this.swap(i, j); this.a[j] = Math.max(1, t - 3); }
    }
  }

  /* burning oil lies where it is, and burns for a good while, with a tall flame over it */
  hot: number[] = [];
  private slick(i: number, left: number) {
    const m = this.m; if (left <= OILY + 1) { this.put(i, M.EMPTY, 0, 0); return; } if (this.tick & 1) this.a[i] = left - 1; if (m[i - YS] === M.EMPTY) { this.swap(i, i - YS); return; }
    for (let k = 0; k < 6; k++) { const j = i + N6[k], q = m[j]; if (q === M.OIL) { if (Math.random() < 0.34) this.ignite(j); } else if (BURN[q] && Math.random() < BURN[q] * 0.1) this.ignite(j); else if ((q === M.SNOW || q === M.ICE) && Math.random() < 0.15) { this.put(j, M.WATER); this.emit("melt", j); } }
    /* (a film of it on water is all islands. the flames lean over) */
    if (left & 1) for (let k = 0; k < 5; k++) { const p = irnd(13) - 6, q = irnd(13) - 6, x = xOf(i) + p, z = zOf(i) + q; if (x < 1 || z < 1 || x > W - 2 || z > D - 2) continue; for (const d of [0, YS, -YS]) { const j = i + p + q * SX + d; if (m[j] === M.OIL && Math.random() < 0.6) this.ignite(j); } }
    if (m[i + YS] === M.EMPTY && Math.random() < 0.3) this.put(i + YS, M.FIRE, 8 + irnd(16));
  }

  private gas(i: number, c: number) {
    const m = this.m;
    this.stay(i);
    for (const d of N6) if (HURTS[m[i + d]] || m[i + d] === M.LAMP) { this.ignite(i); return; }
    if (Math.random() < 0.002) { this.put(i, M.EMPTY, 0, 0); return; }
    const d = Math.random() < 0.55 ? YS : SIDE[irnd(4)];
    if (m[i + d] === M.EMPTY && yOf(i + d) < H - 1) this.swap(i, i + d);
    else if (yOf(i) >= H - 2) this.put(i, M.EMPTY, 0, 0);
  }

  private solid(i: number, c: number): void {
    const m = this.m;
    this.active++;
    if (c === M.EMBER) {
      this.stay(i);
      const v = this.a[i];
      if (v < 4) { const turf = v & 1; this.put(i, turf ? M.DIRT : Math.random() < 0.3 ? M.ASH : M.EMPTY); if (!turf) this.emit("burntdown", i); return; }
      if (this.tick & 1) this.a[i] = v - 2;
      if (this.raining && Math.random() < 0.02 && this.sky(xOf(i), yOf(i), zOf(i))) { this.put(i, M.ASH); return; }
      const k = irnd(6), j = i + N6[k], q = m[j];
      if (q === M.EMPTY) { if (Math.random() < (k === 4 ? 0.5 : 0.12)) this.put(j, M.FIRE, 8 + irnd(14)); }
      else if (BURN[q] && Math.random() < BURN[q] * (k === 5 ? 0.12 : 0.3)) this.ignite(j);
      return;
    }
    if (c === M.FAUCET) {
      this.stay(i);
      if (m[i - YS] === M.EMPTY) { if (Math.random() < 0.5) this.put(i - YS, M.WATER); }
      else { const j = i + SIDE[irnd(4)]; if (m[j] === M.EMPTY && Math.random() < 0.3) this.put(j, M.WATER); }
      return;
    }
    if (c === M.DRAIN) {
      for (const d of N6) { const q = m[i + d]; if (LIQUID[q] || (KINDS[q] === KIND.POWDER && d === YS)) { this.put(i + d, M.EMPTY, 0, 0); this.stay(i); } }
      return;
    }
    if (c === M.CLONER) {
      this.stay(i);
      if (!this.a[i]) {
        for (const d of N6) { const q = m[i + d]; if (q > 1 && q !== M.CLONER && KINDS[q] !== KIND.SOLID) { this.a[i] = q; this.emit("clone", i, 1, q); return; } }
      } else {
        const j = i + N6[irnd(6)];
        if (m[j] === M.EMPTY && Math.random() < 0.3) this.put(j, this.a[i], this.a[i] === M.FIRE ? 30 : 0);
      }
      return;
    }
    if (c === M.ICE) {
      for (const d of N6) if (HURTS[m[i + d]]) { this.stay(i); if (Math.random() < 0.06) { this.put(i, M.WATER); this.emit("melt", i); } return; }
      return;
    }
    /* little plants come down with what they stood on */
    if (c === M.STEM || c === M.FLOWER || c === M.TUFT || c === M.CROP || c === M.WHEAT || c === M.GLOWCAP || c === M.PUFFBALL || c === M.REED) {
      const b = m[i - YS];
      if (b === M.EMPTY || b === M.FIRE || b === M.VOID) this.put(i, M.EMPTY, 0, 0);
    }
  }

  /* ---- growing things ---- */
  private sprout(i: number): boolean {
    const m = this.m, b = m[i - YS];
    if (b !== M.TURF && b !== M.DIRT && b !== M.SAND && b !== M.ASH && b !== M.SOIL) return false;
    /* a drop of water touching it wakes it */
    for (const d of SIDES8) if (m[i + d] === M.WATER || m[i + d - YS] === M.WATER) {
      if (Math.random() < 0.05) { this.grow(i); return true; }
      this.stay(i); return false;
    }
    if (m[i + YS] === M.WATER) { this.put(i + YS, M.EMPTY, 0, 0); this.grow(i); return true; }
    if (b === M.TURF || b === M.DIRT) { this.a[i] = Math.min(250, this.a[i] + 1); if (this.a[i] < 240) this.stay(i); else if (Math.random() < 0.3) { this.put(i, M.FLOWER); this.emit("bloom", i); return true; } }
    return false;
  }
  private grow(i: number) {
    const x = xOf(i), y = yOf(i), z = zOf(i), b = this.m[i - YS];
    if (this.warmth < -0.35) return;
    /* drink */
    let drunk = 0;
    for (let dy = 0; dy >= -1 && drunk < 2; dy--) for (const d of SIDES8) { const j = i + d + dy * YS; if (this.m[j] === M.WATER && drunk < 2) { this.put(j, M.EMPTY, 0, 0); drunk++; } }
    const near = this.trees.some(t => !t.dead && Math.abs(t.x - x) + Math.abs(t.z - z) < 7);
    if (!near && this.sky(x, y, z) && x > 3 && z > 3 && x < W - 4 && z < D - 4) {
      if (b === M.SAND) this.put(i - YS, M.DIRT);
      this.plantTree(x, y, z, this.wood ? this.wood[irnd(this.wood.length)] : irnd(3));
      return;
    }
    this.emit("nogrow", i, near ? 1 : this.sky(x, y, z) ? 3 : 2);
    const kind = Math.random();
    if (kind < 0.7) { const n = irnd(3); for (let k = 0; k < n; k++) if (this.m[i + k * YS] === M.EMPTY || k === 0) this.put(i + k * YS, M.STEM); this.put(i + n * YS, M.FLOWER); }
    else this.put(i, M.TUFT);
    this.emit("bloom", i);
  }

  /* a tree that grows, a few voxels at a time. kind 0: broad, 1: pine, 2: blossom, 3: palm */
  /* what comes up here, from a seed */
  wood: number[] | null = null;
  growing: { t: Tree; list: number[]; k: number }[] = [];
  plantTree(x: number, y: number, z: number, kind: number, grown = false, size = 1, roll = Math.random) {
    const list: number[] = [], add = (X: number, Y: number, Z: number, mat: number) => {
      if (this.inside(X, Y, Z)) list.push(at(X, Y, Z) * 256 + mat);
    };
    const h = kind === 3 ? Math.round((9 + Math.floor(roll() * 5)) * size) : kind === 1 ? Math.round((13 + Math.floor(roll() * 6)) * size) : Math.round((7 + Math.floor(roll() * 4)) * size);
    if (kind === 1) {
      for (let k = 0; k < h - 2; k++) add(x, y + k, z, M.WOOD);
      for (let k = 3; k <= h; k++) {
        const t = (h - k) / h, tier = (h - k) % 4, r = t * 3.6 * size + (tier / 3) * 1.25 + 0.1, R = Math.ceil(r);
        for (let dz = -R; dz <= R; dz++) for (let dx = -R; dx <= R; dx++)
          if (Math.hypot(dx, dz) <= r + (roll() - 0.5) * 0.5 && (dx || dz || k >= h - 2)) add(x + dx, y + k, z + dz, M.PINE);
      }
    } else if (kind === 3) {
      /* it leans, because of the view */
      const a = roll() * 6.283, b = 1.5 + roll() * 2.5, X = x + Math.round(Math.cos(a) * b), Z = z + Math.round(Math.sin(a) * b); let px = x, pz = z; for (let k = 0; k < h; k++) { const u = (k / h) ** 1.6, qx = x + Math.round(Math.cos(a) * b * u), qz = z + Math.round(Math.sin(a) * b * u); if (qx !== px && qz !== pz) add(qx, y + k, pz, M.WOOD); if (qx !== px || qz !== pz) add(qx, y + k - 1, qz, M.WOOD); add(qx, y + k, qz, M.WOOD); px = qx; pz = qz; }
      add(X, y + h, Z, M.LEAF); for (let q = 0; q < 8; q++) { const c = (q / 8) * 6.283 + 0.2, L = 5 + (q & 1); for (let k = 0.5; k <= L; k += 0.5) { const Y = y + h + (k < 2 ? 1 : k < 3.6 ? 0 : k < 5 ? -1 : -2), P = Math.round(X + Math.cos(c) * k), Q = Math.round(Z + Math.sin(c) * k); add(P, Y, Q, M.LEAF); if (k < 4 && k > 1) add(P + (Math.abs(Math.cos(c)) > 0.7 ? 0 : 1), Y, Q + (Math.abs(Math.cos(c)) > 0.7 ? 1 : 0), M.LEAF); } }
    } else {
      const leaf = kind === 2 ? M.BLOSSOM : M.LEAF;
      const lx = (roll() - 0.5) * 2, lz = (roll() - 0.5) * 2;
      for (let k = 0; k < h; k++) add(x + Math.round(lx * (k / h) ** 2), y + k, z + Math.round(lz * (k / h) ** 2), M.WOOD);
      const blobs = [[lx, h, lz, 3.4], [lx + 2, h - 2, lz + 1, 2.5], [lx - 2, h - 1.5, lz - 1, 2.6], [lx + 0.5, h - 2, lz - 2.4, 2.3], [lx - 1, h - 2.4, lz + 2.4, 2.2]];
      for (let dy = -5; dy <= 5; dy++) for (let dz = -6; dz <= 6; dz++) for (let dx = -6; dx <= 6; dx++) {
        for (const b of blobs) {
          const q = Math.hypot(dx - b[0], (h + dy - b[1]) * 1.25, dz - b[2]);
          if (q < b[3] * size + (roll() - 0.5) * 0.7) { add(x + dx, y + h + dy, z + dz, leaf); break; }
        }
      }
    }
    const wood = list.filter(v => (v & 255) === M.WOOD).length;
    const t: Tree = { x, y, z, kind, cells: Int32Array.from(list, v => Math.floor(v / 256)), born: this.tick, chop: 0, wood };
    this.trees.push(t);
    if (grown) for (const v of list) this.leafPut(v);
    else {
      list.sort((p, q) => { const a = Math.floor(p / 256), b = Math.floor(q / 256); return (yOf(a) - yOf(b)) + ((p & 255) === M.WOOD ? -3 : 0) - ((q & 255) === M.WOOD ? -3 : 0) || Math.random() - 0.5; });
      this.growing.push({ t, list, k: 0 });
      this.emitAt("tree", x + 0.5, y, z + 0.5, 1, kind);
    }
    return t;
  }
  private leafPut(v: number) {
    const i = Math.floor(v / 256), mat = v % 256, c = this.m[i];
    if (c === M.EMPTY || c === M.TUFT || c === M.SEED || c === M.STEM || c === M.FLOWER || (mat === M.WOOD && (SOFT[c] || c === M.WATER))) this.put(i, mat);
  }
  /* down it comes: the leaves drift off as bits, the logs are for whoever cut it */
  fell(t: Tree) {
    if (t.dead) return 0;
    t.dead = true;
    let logs = 0;
    for (const i of t.cells) {
      const c = this.m[i];
      if (c === M.WOOD) { this.clear(i); logs++; }
      else if (c === M.LEAF || c === M.PINE || c === M.BLOSSOM) {
        this.clear(i);
        if (Math.random() < 0.3) this.emit("puff", i, 1, c);
      }
    }
    this.growing = this.growing.filter(g => g.t !== t);
    this.trees = this.trees.filter(q => q !== t);
    return logs;
  }
  private weather() {
    const m = this.m;
    for (let q = this.growing.length - 1; q >= 0; q--) {
      const g = this.growing[q];
      for (let n = Math.max(1, (g.list.length / 170) | 0); n > 0 && g.k < g.list.length; n--) this.leafPut(g.list[g.k++]);
      if (g.k >= g.list.length) this.growing.splice(q, 1);
    }
    /* a few columns a turn see what the sky is doing to them */
    for (let k = 0; k < perArea(90); k++) {
      const x = irnd(W), z = irnd(D), y = this.top(x, z);
      if (y < 0) continue;
      const i = at(x, y, z), c = m[i];
      if (c === M.WATER) {
        const deep = m[i - YS] === M.WATER;
        if (!deep && this.soaks?.(i)) { if (Math.random() < 0.5) this.clear(i); } else if (this.warmth < -0.4) { if (Math.random() < 0.3 && m[i - YS] !== M.EMPTY) { this.put(i, M.ICE); this.emit("freeze", i); } }
        else if (!deep && Math.random() < 0.10) { let n = 0; for (const d of SIDE) if (m[i + d] === M.WATER) n++; if (n < 3) this.clear(i); }
      } else if (c === M.ICE && this.warmth > 0) { if (Math.random() < 0.5 * this.warmth) { this.put(i, M.WATER); this.emit("melt", i); } }
      else if (c === M.SNOW && this.warmth > -0.1 && y < 44) { if (Math.random() < 0.4) this.put(i, Math.random() < 0.25 ? M.WATER : M.EMPTY); }
      else if (c === M.ASH && Math.random() < 0.25) this.clear(i);
      else if (c === M.DIRT && this.warmth > -0.2 && Math.random() < 0.3) {
        for (const d of SIDES8) if (m[i + d] === M.TURF || m[i + d - YS] === M.TURF || m[i + d + YS] === M.TURF) { this.put(i, M.TURF); break; }
      } else if (c === M.TURF && this.warmth > 0.1 && Math.random() < 0.012 && y < H - 2 && ((x * 7 + z * 13 + (x * z) % 11) & 7) < 2) {
        /* (grass comes up in one place in four and no more, and flowers next to flowers: a meadow, not a carpet of confetti) */
        let fl = 0; for (const d of SIDES8) if (m[i + YS + d] === M.FLOWER) fl++; this.put(i + YS, Math.random() < (fl ? 0.6 : 0.03) ? M.FLOWER : M.TUFT);
      } else if ((c === M.TUFT || c === M.FLOWER) && this.warmth < -0.5 && Math.random() < 0.03) this.clear(i);
      else if (c === M.SPRINGMOSS && this.warmth > -0.2 && Math.random() < 0.2) {
        const j = i + SIDES8[irnd(8)] + (irnd(3) - 1) * YS;
        if ((m[j] === M.TURF || m[j] === M.DIRT || m[j] === M.SAND) && m[j + YS] === M.EMPTY && this.wetBy(j)) { this.put(j, M.SPRINGMOSS); this.emit("moss", j); }
      }
    }
    if (this.tick % 40 === 0 && this.trees.length) {
      /* a tree with no foot left comes to bits */
      const t = this.trees[irnd(this.trees.length)];
      let foot = false;
      for (let k = 0; k < 3; k++) if (m[at(t.x, t.y + k, t.z)] === M.WOOD) foot = true;
      if (!foot && this.tick - t.born > 400) this.fell(t);
    }
  }
  wetBy(i: number) {
    for (const d of SIDES8) for (const e of [0, -YS, YS]) if (this.m[i + d + e] === M.WATER) return true;
    return false;
  }

  /* what a bolt does where it lands */
  strike(x: number, z: number) {
    const y = Math.max(0, this.top(x, z)), c = this.get(x, y, z);
    this.emitAt("zap", x + 0.5, y + 0.5, z + 0.5, 1, c);
    for (let dy = -3; dy <= 2; dy++) for (let dz = -3; dz <= 3; dz++) for (let dx = -3; dx <= 3; dx++) {
      if (dx * dx + dy * dy + dz * dz > 11 || !this.inside(x + dx, y + dy, z + dz)) continue;
      const i = at(x + dx, y + dy, z + dz), q = this.m[i];
      if (q === M.SAND && Math.random() < 0.55) { this.put(i, M.GLASS); this.emit("glass", i); }
      else if (q === M.EMPTY) { if (Math.random() < 0.1) this.put(i, M.FIRE, 12 + irnd(20)); }
      else if (BURN[q] && Math.random() < 0.55) this.ignite(i);
    }
    return y;
  }
  name(i: number) { return DEF[this.m[i]].name; }
}

/* these never do anything of their own accord, so a turn skips straight over them */
const QUIET = new Uint8Array(64);
for (const q of [M.STONE, M.BEDROCK, M.DIRT, M.TURF, M.WOOD, M.LEAF, M.PINE, M.PLANK, M.THATCH, M.BRICK, M.GLASS, M.METAL, M.LAMP,
  M.SPRINGMOSS, M.COAL, M.ORE, M.GOLD, M.SOIL, M.BERRY, M.PLASTER, M.CLOTH, M.WINDOW, M.TILE, M.SLATE, M.SHINGLE, M.OCHRE, M.BLUSH, M.BLOSSOM, M.PATH]) QUIET[q] = 1;
