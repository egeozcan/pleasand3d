/* finding the way: A* over the places a pair of feet can be. a body is one voxel wide and five tall; it steps up two,
   drops three, wades, and swims if it must. */
import { World, at, xOf, yOf, zOf, SX, YS, W, D, H } from "../sim/world.ts";
import { FLOOR, HURTS, LIQUID, M } from "../sim/mats.ts";

export const TALL = 5;
const DX = [1, -1, 0, 0, 1, 1, -1, -1], DZ = [0, 0, 1, -1, 1, -1, 1, -1], DY = [0, 1, -1, 2, -2, -3, -4, -5, -6, -7, -8];

export interface PathOpts {
  max?: number; dry?: boolean; near?: number; partial?: boolean;
  /* wet toes are all right, wet knees are not */ toes?: boolean;
  /* On failure, point out where a shorter search would have stopped. */
  hint?: { max: number; show: (i: number) => void };
}

/* Most journeys visit a few hundred cells, even when there are millions of voxels.
   Keep the search records for reuse and index only the current journey. */
interface Step { i: number; g: number; f: number; from: Step | null; slot: number; stand: number; nextInColumn?: Step; }
export class Nav {
  w: World;
  /* Usually one floor per column. Under a bridge or a roof there can be
     several, so link those steps together and compare the full voxel index. */
  private seen = new Array<Step | undefined>(YS);
  private used = 0;
  private pool: Step[] = [];
  private heap: Step[] = [];
  constructor(w: World) { this.w = w; }

  /* 0: no. 1: dry floor. 2: wading. 3: swimming */
  stand(x: number, y: number, z: number): number {
    if (x < 1 || z < 1 || x >= W - 1 || z >= D - 1 || y < 1 || y >= H - TALL) return 0;
    const m = this.w.m, i = at(x, y, z), floor = FLOOR[m[i - YS]];
    if (!floor && !(LIQUID[m[i]] && LIQUID[m[i + YS]] && !LIQUID[m[i + 2 * YS]])) return 0;
    for (let k = 0; k < TALL; k++) if (FLOOR[m[i + k * YS]]) return 0;
    if (HURTS[m[i]] || HURTS[m[i + YS]] || HURTS[m[i - YS]]) return 0;
    if (!floor) return 3;
    let d = 0; while (d < 3 && LIQUID[m[i + d * YS]]) d++;
    return d >= 3 ? 0 : d ? 2 : 1;
  }
  /* the nearest place to stand to (x, y, z), looking up and down its column */
  foot(x: number, y: number, z: number, up = 3, down = 8) {
    x |= 0; z |= 0; y = Math.round(y);
    for (let k = 0; k <= Math.max(up, down); k++) {
      if (k <= down && this.stand(x, y - k, z)) return y - k;
      if (k && k <= up && this.stand(x, y + k, z)) return y + k;
    }
    return -1;
  }
  /* how far somebody could wander from here, up to a point: a small number is a hole, or a roof */
  roam(x: number, y: number, z: number, most: number) {
    if (!this.stand(x, y, z)) { y = this.foot(x, y, z, 3, 3); if (y < 0) return 0; } const seen = new Set<number>([at(x, y, z)]), q = [[x, y, z]];
    for (let k = 0; k < q.length && q.length < most; k++) { const [a, b, c] = q[k]; for (let d = 0; d < 4; d++) { const X = a + DX[d], Z = c + DZ[d]; for (const dy of DY) { if (dy < -3 && this.w.get(X, b, Z) !== M.EMPTY) break; if (!this.stand(X, b + dy, Z)) continue; if (dy > 0 && FLOOR[this.w.get(a, b + TALL + dy - 1, c)]) break; const i = at(X, b + dy, Z); if (!seen.has(i)) { seen.add(i); q.push([X, b + dy, Z]); } break; } } }
    return q.length;
  }
  /* on top of whatever is highest here */
  surface(x: number, z: number) { const g = this.w.ground(x, z); return g < 0 ? -1 : this.foot(x, g + 1, z, 2, 3); }

  /* When we find a shorter route, move the existing entry up. Pushing a
     duplicate would spend the search budget visiting the same cells twice. */
  private push(i: number, g: number, f: number, from: Step | null, stand: number, known?: Step) {
    const h = this.heap;
    const step = known ?? (this.pool[this.used] ??= { i, g, f, from, slot: 0, stand, nextInColumn: undefined });
    if (!known) {
      this.used++;
      step.i = i; step.stand = stand;
      step.nextInColumn = this.seen[i % YS];
      this.seen[i % YS] = step;
    }
    let k = known ? known.slot : h.length;
    step.g = g; step.f = f; step.from = from;
    while (k > 0) {
      const p = (k - 1) >> 1;
      if (h[p].f <= f) break;
      h[k] = h[p]; h[k].slot = k; k = p;
    }
    h[k] = step; step.slot = k;
    return step;
  }
  private pop() {
    const h = this.heap, top = h[0], last = h.pop()!;
    const n = h.length;
    top.slot = -1;
    if (n) {
      let k = 0;
      for (;;) {
        let c = 2 * k + 1;
        if (c >= n) break;
        if (c + 1 < n && h[c + 1].f < h[c].f) c++;
        if (h[c].f >= last.f) break;
        h[k] = h[c]; h[k].slot = k; k = c;
      }
      h[k] = last; last.slot = k;
    }
    return top;
  }

  path(sx: number, sy: number, sz: number, tx: number, ty: number, tz: number, o: PathOpts = {}): Int32Array | null {
    sx |= 0; sz |= 0; tx |= 0; tz |= 0; sy = Math.round(sy); ty = Math.round(ty);
    if (!this.stand(sx, sy, sz)) { const q = this.foot(sx, sy, sz, 3, 3); if (q < 0) return null; sy = q; }
    const near = o.near ?? 0, max = o.max ?? 7000, m = this.w.m;
    for (let k = 0; k < this.used; k++) this.seen[this.pool[k].i % YS] = undefined;
    this.used = this.heap.length = 0;
    const hh = (x: number, y: number, z: number) => { const a = Math.abs(x - tx), b = Math.abs(z - tz); return Math.max(a, b) + Math.min(a, b) * 0.41 + Math.abs(y - ty) * 0.4; };
    let best = this.push(at(sx, sy, sz), 0, hh(sx, sy, sz), null, 0), bestH = best.f, n = 0;
    const hintMax = o.hint?.max ?? 0;
    let closest = best.i;
    while (this.heap.length && n++ < max) {
      const step = this.pop(), i = step.i;
      const x = xOf(i), y = yOf(i), z = zOf(i), h = hh(x, y, z);
      if (h < bestH) { bestH = h; best = step; if (n <= hintMax) closest = i; }
      if (Math.abs(x - tx) <= near && Math.abs(z - tz) <= near && Math.abs(y - ty) <= 2 + near) { best = step; bestH = 0; break; }
      for (let k = 0; k < 8; k++) {
        const nx = x + DX[k], nz = z + DZ[k];
        if (k > 3 && (FLOOR[m[i + 2 * YS + DX[k]]] || FLOOR[m[i + 2 * YS + DZ[k] * SX]])) continue;
        const level = i + DX[k] + DZ[k] * SX, head = this.seen[level % YS];
        for (let q = 0; q < DY.length; q++) {
          const dy = DY[q], j = level + dy * YS;
          let found = head;
          while (found && found.i !== j) found = found.nextInColumn;
          // A known place is walkable. All moves cost something, so a
          // route that already costs less can't be improved by this one.
          if (found && (found.slot === -1 || found.g <= step.g)) break;
          const st = found ? found.stand : this.stand(nx, y + dy, nz);
          if (!st) continue;
          if (st > 1 && o.dry && !(o.toes && st === 2 && !LIQUID[m[j + YS]])) break;
          if (dy > 0 && FLOOR[m[i + (TALL - 1 + dy) * YS]]) break;
          let c = k > 3 ? 1.41 : 1;
          if (dy === 1) c += 0.5; else if (dy === 2) c += 2.2; else if (dy < -3) { c += 6 - dy * 2; if (FLOOR[m[level]] || FLOOR[m[level + 2 * YS]]) break; } else if (dy < -1) c += 1.2;
          if (st === 2) c += 1.4; else if (st === 3) c += 3.5;
          const b = m[j - YS];
          if (b === M.PATH || b === M.PLANK) c *= 0.7; else if (b === M.SOIL) c += 2.5;
          if (FLOOR[m[j + 2 * YS + 1]] || FLOOR[m[j + 2 * YS - 1]] || FLOOR[m[j + 2 * YS + SX]] || FLOOR[m[j + 2 * YS - SX]]) c += 0.35;
          if (HURTS[m[j + 1]] || HURTS[m[j - 1]] || HURTS[m[j + SX]] || HURTS[m[j - SX]] || HURTS[m[j + 2]] || HURTS[m[j - 2]] || HURTS[m[j + 2 * SX]] || HURTS[m[j - 2 * SX]]) c += 9;
          const ng = step.g + c;
          if (found && found.g <= ng) break;
          this.push(j, ng, ng + hh(nx, y + dy, nz) * 1.02, step, st, found);
          break;
        }
      }
    }
    if (bestH > 0 && !o.partial) { o.hint?.show(closest); return null; }
    const out: number[] = [];
    for (let step: Step | null = best; step; step = step.from) out.push(step.i);
    return Int32Array.from(out.reverse());
  }
}
