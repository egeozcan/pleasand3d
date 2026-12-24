/* anything with feet: folk, ducks and the goat all fall, fly, bounce and splash the same way. */
import { World, W, D, H, at, YS } from "../sim/world.ts";
import { FLOOR, HURTS, LIQUID, M, SOFT } from "../sim/mats.ts";
import { clamp } from "../sim/util.ts";

export interface Body {
  id: number; x: number; y: number; z: number; vx: number; vy: number; vz: number; yaw: number; tall: number;
  mode: "ground" | "air" | "held"; spin: number; roll: number; chute: number; air: number; peak: number; fromX: number; fromZ: number; thrown: boolean; bounces: number;
  /* where it was a turn ago, so the picture can glide between turns */
  ox: number; oy: number; oz: number;
  /* when the hand last had hold of it */
  handT?: number;
}
export function newBody(id: number, x: number, y: number, z: number, tall: number): Body {
  return { id, x, y, z, vx: 0, vy: 0, vz: 0, yaw: Math.random() * 6.28, tall, mode: "ground", spin: 0, roll: 0, chute: 0, air: 0, peak: y, fromX: x, fromZ: z, thrown: false, bounces: 0, ox: x, oy: y, oz: z };
}
export interface Land { kind: "floor" | "water" | "moss" | "soft"; speed: number; }
const PADDED = new Uint8Array(64); PADDED[M.SNOW] = PADDED[M.FOAM] = PADDED[M.CLOTH] = PADDED[M.THATCH] = PADDED[M.HONEY] = 1;

/* one turn in the air. says how it landed, once it has */
export function fly(w: World, b: Body): Land | null {
  b.air++;
  b.vy -= b.chute > 0 ? 0.012 : 0.042;
  if (b.chute > 0) { b.vy = Math.max(b.vy, -0.17); b.vx *= 0.96; b.vz *= 0.96; b.roll *= 0.85; }
  else { b.vx *= 0.996; b.vz *= 0.996; b.roll += b.spin; }
  if (b.y > b.peak) b.peak = b.y;
  const n = Math.ceil(Math.max(Math.abs(b.vx), Math.abs(b.vy), Math.abs(b.vz)) / 0.8) || 1;
  const wall = (x: number, y: number, z: number) => { for (let k = 0; k < b.tall; k++) { const Y = Math.floor(y + k + 0.3); if (Y >= H) continue; if (x < 1 || z < 1 || x >= W - 1 || z >= D - 1) return true; if (FLOOR[w.get(Math.floor(x), Y, Math.floor(z))]) return true; } return false; };
  /* (at the edge of the world there is nothing to bounce off: they slide down the inside of it, and it still counts as far) */
  const edge = (x: number, z: number) => x < 1 || z < 1 || x >= W - 1 || z >= D - 1;
  for (let q = 0; q < n; q++) {
    const nx = b.x + b.vx / n, nz = b.z + b.vz / n;
    if (wall(nx, b.y, b.z)) b.vx = edge(nx, b.z) && !edge(b.x, b.z) ? 0 : b.vx * -0.45; else b.x = nx;
    if (wall(b.x, b.y, nz)) b.vz = edge(b.x, nz) && !edge(b.x, b.z) ? 0 : b.vz * -0.45; else b.z = nz;
    const ny = b.y + b.vy / n, Y = Math.floor(ny);
    if (Y >= H) { b.y = ny; continue; }
    const X = Math.floor(b.x), Z = Math.floor(b.z);
    if (b.vy > 0) { if (FLOOR[w.get(X, Math.floor(ny + b.tall), Z)]) { b.vy *= -0.3; } else b.y = ny; continue; }
    const c = Y < 0 ? M.STONE : w.get(X, Y, Z);
    if (LIQUID[c] && Y >= 0 && LIQUID[w.get(X, Y - 1, Z)]) {
      const v = -b.vy;
      if (b.y - Y > 0.6 || v < 0.3) { b.y = Y - 0.2; b.vx = b.vy = b.vz = 0; return { kind: "water", speed: v }; }
    }
    if (FLOOR[c] || Y < 0) {
      const v = -b.vy; b.y = Y + 1;
      if (c === M.SPRINGMOSS && v > 0.18) { b.vy = Math.min(1.75, v * 0.97 + 0.22); b.bounces++; b.chute = 0; b.peak = b.y; return { kind: "moss", speed: v }; }
      if (PADDED[c]) { b.vx = b.vy = b.vz = 0; return { kind: "soft", speed: v }; }
      if (v > 0.75 && b.chute <= 0 && Math.random() < 0.6) { b.vy = v * 0.24; b.vx *= 0.55; b.vz *= 0.55; if (b.vy > 0.2) return { kind: "floor", speed: v }; }
      b.vx = b.vy = b.vz = 0;
      return { kind: "floor", speed: v };
    }
    if (SOFT[c] && c !== M.EMPTY && c !== M.FIRE && c !== M.GAS && b.vy < -0.4) { b.vy *= 0.8; b.vx *= 0.9; b.vz *= 0.9; }
    b.y = ny;
  }
  return null;
}
/* keep whoever is standing on something, standing on it; false if there is nothing there any more */
const FEET = [[0.42, 0], [-0.42, 0], [0, 0.42], [0, -0.42], [0.42, 0.42], [-0.42, 0.42], [0.42, -0.42], [-0.42, -0.42]];
export function settle(w: World, b: Body): "ok" | "fall" | "buried" {
  const X = clamp(Math.floor(b.x), 0, W - 1), Z = clamp(Math.floor(b.z), 0, D - 1), Y = Math.floor(b.y + 0.35);
  if (Y >= H - 1) return "fall";
  const i = at(X, Math.max(0, Y), Z), m = w.m;
  if (FLOOR[m[i]]) { if (!FLOOR[m[i + YS]]) { b.y = Math.min(Y + 1, b.y + 0.5); return "ok"; } return "buried"; }
  if (FLOOR[m[i - YS]] || FLOOR[m[i - 2 * YS]] || LIQUID[m[i]] || LIQUID[m[i - YS]]) return "ok";
  /* feet have a width: cutting the corner of a bridge is not walking off it */
  for (const [p, q] of FEET) { const a = Math.floor(b.x + p), c = Math.floor(b.z + q); if (a < 0 || c < 0 || a >= W || c >= D) continue; const j = at(a, Math.max(1, Y), c); if (!FLOOR[m[j]] && FLOOR[m[j - YS]]) return "ok"; }
  return "fall";
}
export const hurtAt = (w: World, b: Body) => { for (let k = -1; k < b.tall; k++) { const c = w.get(Math.floor(b.x), Math.floor(b.y + 0.2) + k, Math.floor(b.z)); if (HURTS[c]) return c; } return 0; };
