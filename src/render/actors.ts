/* everybody and everything that moves, as boxes: folk with their hats, ducks, the goat, sparks and smoke, the wood pile
   by the campfire, the windmill's sails, and the ghost of what the hand is about to do. */
import { Boxes, rgb } from "./boxes.ts";
import type { LightBox } from "./light.ts";
import type { Ship } from "../game/extras.ts";
import type { Cloud, Duck, Folk, Giant, Goat, Valley, Site } from "../game/valley.ts";
import type { Body } from "../game/body.ts";
import { DEF, M, LIQUID, KIND, KINDS } from "../sim/mats.ts";
import { W, D, H, OILY, xOf, yOf, zOf, type World } from "../sim/world.ts";
import { clamp, irnd, lerp, pick, rnd, TAU } from "../sim/util.ts";

interface Puff { x: number; y: number; z: number; vx: number; vy: number; vz: number; t: number; life: number; s: number; grow: number; c: ArrayLike<number>; glow: number; g: number; a: number; spin: number; }
const MAXP = 2600;
const E16 = new Float32Array(16);
const DARK = rgb("#20182a"), WHITE = rgb("#ffffff"), BELT = rgb("#5a3a22"), SHOE = rgb("#33241c"), WOODC = rgb("#8a5a36"), IRON = rgb("#c4ccd8"), ORANGE = rgb("#f08a24"), CHUTE = [rgb("#f4f0e4"), rgb("#e0574f")];
const HOT: ArrayLike<number>[] = [rgb("#ffd257"), rgb("#ff9a30"), rgb("#ff5a1c")];

function frame(x: number, y: number, z: number, yaw: number, roll: number, k: number, cy: number, squash = 1) {
  /* a body's own axes: turned about y, tumbled about its middle, sized k */
  const c = Math.cos(yaw), s = Math.sin(yaw), cr = Math.cos(roll), sr = Math.sin(roll), e = E16;
  e[0] = c * k; e[1] = 0; e[2] = -s * k;
  e[4] = s * sr * k * squash; e[5] = cr * k * squash; e[6] = c * sr * k * squash;
  e[8] = s * cr * k; e[9] = -sr * k; e[10] = c * cr * k;
  e[12] = x - e[4] * cy; e[13] = y + cy * k * squash - e[5] * cy; e[14] = z - e[6] * cy; e[15] = 1;
  return e;
}

export class Actors {
  p: Puff[] = [];
  private lastHammer = 0;
  puff(x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, s: number, c: ArrayLike<number>, glow = 0, g = 0, grow = 0, a = 1) {
    if (this.p.length < MAXP) this.p.push({ x, y, z, vx, vy, vz, t: 0, life, s, grow, c, glow, g, a, spin: Math.random() * 6 });
  }
  burst(x: number, y: number, z: number, n: number, v: number, life: number, s: number, c: ArrayLike<number> | ArrayLike<number>[], glow = 0, g = 14) {
    for (let k = 0; k < n; k++) { const a = Math.random() * TAU, u = Math.random() * 2 - 1, r = Math.sqrt(1 - u * u), q = v * (0.4 + Math.random() * 0.6); this.puff(x, y, z, Math.cos(a) * r * q, Math.abs(u) * q, Math.sin(a) * r * q, life * (0.6 + Math.random() * 0.6), s * (0.6 + Math.random() * 0.7), Array.isArray(c) && typeof c[0] !== "number" ? pick(c as ArrayLike<number>[]) : (c as ArrayLike<number>), glow, g); }
  }
  /* a rolling cloud of many small lumps, hot at the heart, spreading and then rising */
  billow(x: number, y: number, z: number, n: number, R: number, s: number, dark: number, up: number) {
    n = Math.round(n * 1.7); s *= 0.68;
    for (let k = 0; k < n; k++) {
      const a = Math.random() * TAU, u = Math.random() * 1.5 - 0.5, r = Math.sqrt(Math.max(0, 1 - u * u)), q = Math.cbrt(Math.random()) * R, sh = dark * rnd(0.75, 1.5), hot = Math.random() < 0.3 * (1 - q / R) + 0.06;
      this.puff(x + Math.cos(a) * r * q, y + u * q, z + Math.sin(a) * r * q, Math.cos(a) * r * q * 0.55, Math.max(0, u) * q * 0.4 + up * rnd(0.5, 1.3), Math.sin(a) * r * q * 0.55, rnd(0.9, 2.5), s * rnd(0.45, 1.15), hot ? pick(HOT) : [sh * (1.25 + 0.5 * (1 - q / R)), sh * (0.96 + 0.12 * (1 - q / R)), sh], hot ? 1.8 : 0, -0.3, s * 0.32, 0.7);
    }
  }
  smoke(x: number, y: number, z: number, n: number, s = 1, c: ArrayLike<number> = [0.32, 0.3, 0.38], up = 2) { for (let k = 0; k < n; k++) this.puff(x + rnd(-s, s) * 0.5, y, z + rnd(-s, s) * 0.5, rnd(-0.6, 0.6), up * rnd(0.6, 1.4), rnd(-0.6, 0.6), rnd(0.9, 2), s * rnd(0.28, 0.58), c, 0, -0.4, 0.26, 0.7); }

  /* from far away they are drawn a little larger than life, or nobody would ever find them */
  private big = 1;
  folk(b: Boxes, v: Valley, f: Folk, al: number, t: number, near: boolean) {
    const x = lerp(f.ox, f.x, al), z = lerp(f.oz, f.z, al); let y = lerp(f.oy, f.y, al);
    const lying = f.anim === "sleep" && f.mode === "ground", sit = f.anim === "sit", hop = f.moved ? Math.abs(Math.sin(f.gait)) * 0.22 : 0;
    const roll = lying && Math.abs(f.roll) < 0.1 ? 1.45 : f.roll, breathe = 1 + Math.sin(t * 2.4 + f.id) * 0.012;
    let sq = breathe; if (f.anim === "cheer") y += Math.abs(Math.sin(t * 9 + f.id)) * 0.8; if (f.anim === "swim") y -= 0.5;
    if (f.mode === "held") sq = 1.04;
    const e = frame(x, y + hop - (sit ? 0.75 : 0) + (lying ? 0.35 : 0), z, f.yaw, roll, (f.kid ? 0.62 : 1) * (f.inside || lying ? 1 : this.big), lying ? 0.6 : 2.4, sq);
    const skin = rgb(f.burning ? "#4a3a34" : f.skin), shirt = f.burning ? rgb("#3a2a26") : rgb(f.shirt), pants = rgb(f.pants), hat = rgb(f.hatCol), P = (a: number, c: number, d: number, sx: number, sy: number, sz: number, col: ArrayLike<number>, g = 1, rx = 0, py = 0, pz = 0, rz = 0, px = 0) => b.part(e, a, c, d, sx, sy, sz, col, g === 1 ? 1.13 : g, rx, py, pz, rz, px);
    const run = f.anim === "run" || f.anim === "panic", air = f.mode !== "ground";
    let sw = f.moved ? Math.sin(f.gait) * (run ? 1 : 0.7) : 0; if (air) sw = Math.sin(t * 13 + f.id) * 0.8; if (f.anim === "swim") sw = Math.sin(t * 7) * 0.7;
    /* legs, body */
    const leg = sit ? -1.45 : 0;
    P(-0.38, 0.75, 0, 0.56, 1.2, 0.6, pants, 1, sw + leg, 1.3, 0); P(0.38, 0.75, 0, 0.56, 1.2, 0.6, pants, 1, -sw + leg, 1.3, 0);
    P(-0.38, 0.17, 0.1, 0.62, 0.34, 0.85, SHOE, 1, sw + leg, 1.3, 0); P(0.38, 0.17, 0.1, 0.62, 0.34, 0.85, SHOE, 1, -sw + leg, 1.3, 0);
    P(0, 2.05, 0, 1.5, 1.45, 0.95, shirt); P(0, 1.42, 0, 1.56, 0.26, 1.0, BELT); P(0, 1.42, 0.5, 0.3, 0.28, 0.06, rgb("#e8c050"));
    /* arms */
    let la = -sw * 0.9, ra = sw * 0.9, lz = -0.08, rz = 0.08; const act = f.act;
    if (f.mode === "held" || (air && f.chute <= 0)) { la = -2.8 + Math.sin(t * 15 + f.id) * 0.5; ra = -2.8 + Math.cos(t * 14 + f.id) * 0.5; }
    else if (f.chute > 0) { la = ra = -3; }
    else if (f.anim === "cheer" || run && f.anim === "panic") { la = -2.7 + Math.sin(t * 16) * 0.4; ra = -2.7 - Math.sin(t * 16) * 0.4; }
    else if (f.anim === "hammer" || f.anim === "chop" || f.anim === "pick") { ra = -2.6 + Math.sin(clamp(1 - act, 0, 1) * Math.PI) * 2.1; la = f.anim === "hammer" ? -0.6 : ra; }
    else if (f.anim === "sow") { ra = -1.1 + Math.sin(t * 8) * 0.3; la = -0.9; } else if (f.anim === "fish") { ra = la = -1.25; } else if (f.anim === "throw") { ra = la = -2.2 + (1 - act) * 1.6; } else if (f.carry) { ra = la = -1.45; } else if (sit) { ra = la = -1.1 + Math.sin(t * 1.5 + f.id) * 0.06; }
    P(-0.98, 2.15, 0, 0.44, 1.25, 0.52, shirt, 1, la, 2.65, 0, lz, -0.98); P(0.98, 2.15, 0, 0.44, 1.25, 0.52, shirt, 1, ra, 2.65, 0, rz, 0.98);
    P(-0.98, 1.42, 0, 0.42, 0.36, 0.48, skin, 1, la, 2.65, 0, lz, -0.98); P(0.98, 1.42, 0, 0.42, 0.36, 0.48, skin, 1, ra, 2.65, 0, rz, 0.98);
    /* a scarf when it's cold */
    if (f.scarf) { P(0, 2.88, 0, 1.3, 0.34, 1.15, rgb("#e0574f")); P(0.35, 2.4, 0.56, 0.34, 0.8, 0.12, rgb("#e0574f"), 1, Math.sin(t * 3) * 0.15, 2.8, 0.5); }
    /* a head: too big, as heads should be */
    const nod = sit || f.anim === "fish" ? 0.08 : f.anim === "cheer" ? -0.3 : 0, H = (a: number, c: number, d: number, sx: number, sy: number, sz: number, col: ArrayLike<number>, g = 1) => P(a, c, d, sx, sy, sz, col, g, nod, 2.8, 0);
    H(0, 3.55, 0, 1.55, 1.4, 1.4, f.cold > 70 ? rgb("#a9c6e8") : skin);
    if (near) {
      const shut = lying || Math.sin(t * 0.9 + f.id * 7) > 0.985, wide = air || f.burning || f.anim === "panic";
      for (const s of [-0.34, 0.34]) { H(s, 3.6, 0.71, 0.26, shut ? 0.07 : wide ? 0.42 : 0.32, 0.05, DARK); if (!shut) H(s + 0.06, 3.7, 0.745, 0.09, 0.1, 0.03, WHITE); }
      H(0, 3.4, 0.78, 0.26, 0.24, 0.2, skin); H(-0.52, 3.3, 0.7, 0.22, 0.13, 0.05, rgb("#ee9a86")); H(0.52, 3.3, 0.7, 0.22, 0.13, 0.05, rgb("#ee9a86"));
      if (wide) H(0, 3.12, 0.71, 0.3, 0.26, 0.05, rgb("#5a1e22")); else if (f.sayT > 0 && Math.sin(t * 18) > 0) H(0, 3.14, 0.71, 0.26, 0.16, 0.05, rgb("#5a1e22"));
    }
    /* a trade has a hat of its own, so that you can tell who is who from up there */
    switch (f.kid ? "" : f.trade ?? "") {
      case "builder": { const y = rgb("#ffc21f"); H(0, 4.45, 0, 1.75, 0.6, 1.65, y); H(0, 4.22, 0.25, 1.95, 0.16, 2.0, y); H(0, 4.8, 0, 0.4, 0.2, 1.6, rgb("#ffdd70")); break; }
      case "farmer": { const y = rgb("#ecc65a"); H(0, 4.26, 0, 3.1, 0.17, 3.0, y); H(0, 4.55, 0, 1.4, 0.45, 1.3, y); H(0, 4.4, 0, 1.46, 0.18, 1.36, rgb("#4d9a3f")); P(0, 2.0, 0.5, 1.1, 1.3, 0.1, rgb("#4f6fae")); break; }
      case "woodcutter": { const y = rgb("#c23a34"); H(0, 4.4, 0, 1.7, 0.55, 1.6, y); H(0, 4.14, 0.02, 1.8, 0.24, 1.68, rgb("#f2ead8")); H(0, 4.82, 0, 0.5, 0.4, 0.5, rgb("#f2ead8")); for (const q of [1.8, 2.3]) P(0, q, 0, 1.54, 0.14, 0.99, rgb("#5c1c22")); break; }
      case "miner": { const y = rgb("#7d8596"); H(0, 4.45, 0, 1.75, 0.6, 1.65, y); H(0, 4.22, 0.1, 1.9, 0.16, 1.8, y); P(0, 4.5, 0.95, 0.5, 0.42, 0.24, rgb("#fff3a8"), 2.2, nod, 2.8, 0); break; }
      case "thinker": { const y = rgb("#33315e"); H(0, 4.35, 0, 1.5, 0.4, 1.4, y); H(0, 4.64, 0, 2.3, 0.14, 2.3, y); H(1.05, 4.35, 1.05, 0.14, 0.6, 0.14, rgb("#ffd23f")); for (const s of [-0.34, 0.34]) H(s, 3.6, 0.77, 0.44, 0.44, 0.03, rgb("#e8f2ff")); break; }
      case "singer": { const y = rgb("#a33fc4"); H(0, 4.36, -0.05, 1.9, 0.34, 1.8, y); H(0.2, 4.6, -0.1, 1.3, 0.24, 1.2, y); H(-0.7, 4.95, -0.3, 0.16, 1.1, 0.5, rgb("#ffd23f")); P(0, 2.9, 0.05, 1.4, 0.26, 1.2, rgb("#ffd23f")); break; }
      case "guard": { const y = rgb("#b9c2d4"); H(0, 4.4, 0, 1.74, 0.66, 1.64, y); H(0, 3.75, -0.7, 1.7, 1.0, 0.2, y); H(0, 4.95, 0, 0.26, 0.6, 1.5, rgb("#d8402f")); P(0, 2.25, 0, 1.6, 0.9, 1.02, rgb("#8f98ac")); break; }
      default: switch (f.hat) {
      case 0: H(0, 4.4, 0, 1.68, 0.5, 1.55, hat); H(0, 4.25, 0.95, 1.4, 0.16, 0.55, hat); break;
      case 1: H(0, 4.35, -0.05, 1.75, 0.5, 1.6, hat); H(0, 3.6, -0.62, 1.75, 1.5, 0.35, hat); H(0, 4.75, -0.35, 1.0, 0.45, 1.0, hat); H(-0.82, 3.7, -0.1, 0.15, 1.2, 1.2, hat); H(0.82, 3.7, -0.1, 0.15, 1.2, 1.2, hat); break;
      case 2: H(0, 4.28, 0, 2.7, 0.18, 2.6, hat); H(0, 4.62, 0, 1.4, 0.55, 1.3, hat); H(0, 4.42, 0, 1.46, 0.16, 1.36, rgb("#a8432a")); break;
      case 3: H(0, 4.32, -0.08, 1.72, 0.42, 1.62, hat); H(0, 3.7, -0.68, 1.7, 1.1, 0.25, hat); H(0.5, 4.2, 0.68, 0.55, 0.35, 0.2, hat); break;
      case 5: H(0, 4.28, 0, 2.2, 0.16, 2.1, hat); H(0, 4.95, 0, 1.35, 1.25, 1.25, hat); H(0, 4.5, 0, 1.41, 0.24, 1.31, rgb("#c23a3a")); break;
    } }
    /* tools and armfuls */
    const T = (a: number, c: number, d: number, sx: number, sy: number, sz: number, col: ArrayLike<number>) => P(a, c, d, sx, sy, sz, col, 1, ra, 2.65, 0, rz, 0.98);
    if (f.tool === 1) { T(0.98, 1.3, 0.75, 0.16, 0.16, 1.3, WOODC); T(0.98, 1.3, 1.4, 0.34, 0.75, 0.36, IRON); }
    else if (f.tool === 2) { T(0.98, 1.3, 0.9, 0.18, 0.18, 1.9, WOODC); T(0.98, 1.0, 1.65, 0.16, 0.85, 0.6, IRON); }
    else if (f.tool === 3) { T(0.98, 1.3, 0.9, 0.18, 0.18, 1.9, WOODC); T(0.98, 1.3, 1.7, 0.2, 1.7, 0.24, IRON); }
    else if (f.tool === 5) { T(0.98, 1.3, 0.9, 0.16, 0.16, 2.6, WOODC); T(0.98, 1.3, 2.4, 0.75, 0.4, 0.8, rgb("#dcb75c")); }
    else if (f.tool === 4) { T(0.98, 0.9, 1.9, 0.12, 0.12, 4.4, WOODC); const q = Math.sin(t * 2) * 0.1; b.box(x + Math.sin(f.yaw) * 5.6, y + 1.2 + q, z + Math.cos(f.yaw) * 5.6, 0.05, 4.2, 0.05, 1, 1, 1); b.box(x + Math.sin(f.yaw) * 5.6, y - 0.9 + q, z + Math.cos(f.yaw) * 5.6, 0.4, 0.4, 0.4, 0.8, 0.08, 0.06); }
    if (f.carry) {
      const c = f.carry;
      if (c === M.WOOD) for (const [a, d] of [[1.7, 0.9], [1.7, 1.35], [2.1, 1.1]]) P(0, a, d, 2.4, 0.4, 0.4, rgb("#8a5a36"));
      else if (c === M.WATER) { P(0, 1.75, 1.05, 0.95, 0.85, 0.95, rgb("#8f6a46")); P(0, 2.1, 1.05, 0.8, 0.2, 0.8, rgb("#4fb8f0")); }
      else { const q = rgb(DEF[c].cols[0]); P(-0.3, 1.8, 1.0, 0.75, 0.7, 0.7, q, c === M.GOLD ? 1.5 : 1); P(0.4, 1.8, 1.05, 0.7, 0.6, 0.7, rgb(DEF[c].cols[1]), c === M.GOLD ? 1.5 : 1); P(0.05, 2.3, 1.0, 0.65, 0.55, 0.6, q, c === M.GOLD ? 1.5 : 1); }
    }
    if (f.chute > 0) {
      for (let a = -3; a <= 3; a++) for (let d = -2; d <= 2; d++) { const r = Math.hypot(a, d * 1.2); if (r > 3.3) continue; b.box(x + a * 1.35, y + 10.4 - r * r * 0.16, z + d * 1.35, 1.36, 0.4, 1.36, ...(CHUTE[(a + 9) & 1] as unknown as [number, number, number])); }
      for (const [a, d] of [[-3, 0], [3, 0], [0, -2], [0, 2]]) for (let k = 0; k < 5; k++) b.box(x + a * 1.2 * (k / 5), y + 4.6 + k * 1.0, z + d * 1.2 * (k / 5), 0.08, 1.05, 0.08, 0.9, 0.88, 0.8);
    }
    if (f.honey > 0 && near) { P(-0.38, 0.17, 0.12, 0.7, 0.42, 0.95, rgb("#f5a623"), 1.25, sw, 1.3, 0); P(0.38, 0.17, 0.12, 0.7, 0.42, 0.95, rgb("#f5a623"), 1.25, -sw, 1.3, 0); }
    if (f.burning && Math.random() < 0.7) { this.puff(x + rnd(-0.7, 0.7), y + rnd(0.5, 4.5), z + rnd(-0.7, 0.7), 0, rnd(2, 5), 0, 0.4, rnd(0.5, 1), pick(HOT), 2.4, 0); if (Math.random() < 0.3) this.smoke(x, y + 4.5, z, 1, 0.8); }
    if (lying && f.mode === "ground" && !f.stun && Math.random() < 0.012) this.puff(x, y + 2, z, 0.3, 1.1, 0, 2.2, 0.35, WHITE, 0.6, 0, 0.1);
  }
  dark = 0;
  /* longer in the neck, and in the temper */
  private goose(b: Boxes, d: Duck, al: number, t: number) {
    const x = lerp(d.ox, d.x, al), y = lerp(d.oy, d.y, al), z = lerp(d.oz, d.z, al), g = d.goose!, up = g.gone > 0 || d.mode !== "ground" || d.flap > 0, e = frame(x, y, z, d.yaw, d.roll + (d.moved ? Math.sin(d.gait * 3) * 0.06 : 0), 1.45, 0.9), A = rgb("#aca8b0"), B0 = rgb("#e6e1d8"), N = rgb("#2a2630"), /* (they are up to something, and have to be found in the dark) */ own = 1.06 + this.dark * 0.42, P = (a: number, c: number, q: number, sx: number, sy: number, sz: number, col: ArrayLike<number>, rx = 0, py = 0, pz = 0, rz = 0, px = 0) => b.part(e, a, c, q, sx, sy, sz, col, own, rx, py, pz, rz, px);
    P(0, 1.05, 0, 1.3, 1.0, 2.1, A); P(0, 0.72, 0.1, 1.1, 0.4, 1.8, B0); P(0, 1.35, -1.15, 0.8, 0.45, 0.55, B0); P(0, 1.45, -1.4, 0.5, 0.25, 0.4, N);
    const lunge = d.quack > 130 || g.scared ? 0 : 0.7 + Math.sin(t * 9 + d.id) * 0.12, H = (a: number, c: number, q: number, sx: number, sy: number, sz: number, col: ArrayLike<number>) => P(a, c, q, sx, sy, sz, col, lunge, 1.3, 0.8);
    H(0, 2.1, 0.95, 0.5, 1.9, 0.5, N); H(0, 3.05, 1.1, 0.7, 0.62, 0.85, N); H(0, 2.85, 1.12, 0.74, 0.26, 0.5, B0); H(0, 2.98, 1.75, 0.4, 0.2, 0.55, ORANGE); for (const s of [-0.36, 0.36]) { H(s, 3.16, 1.24, 0.05, 0.16, 0.18, WHITE); H(s * 1.02, 3.29, 1.2, 0.06, 0.09, 0.32, rgb("#c23a3a")); }
    const w = up ? Math.sin(t * 24 + d.id) * 0.9 + 0.3 : 0.08; for (const s of [-1, 1]) { P(s * (up ? 1.35 : 0.76), 1.25, -0.1, up ? 1.5 : 0.25, up ? 0.16 : 0.75, 1.5, rgb("#77747e"), 0, 0, 0, s * w, s * 0.65); if (up) P(s * 2.4, 1.25, -0.2, 0.8, 0.13, 1.1, N, 0, 0, 0, s * w, s * 0.65); }
    const q = Math.sin(d.gait * 3) * 0.3; P(-0.3, 0.22, q, 0.2, 0.5, 0.34, ORANGE); P(0.3, 0.22, -q, 0.2, 0.5, 0.34, ORANGE);
    if (g.got && !g.gone) P(0, 1.7, -0.3, 0.6, 0.5, 0.6, rgb("#c98a4a"));
    if (g.boss) { const G = [1, 0.8, 0.2]; H(0, 3.5, 1.05, 0.95, 0.24, 0.95, G); for (const [p, r] of [[-0.36, 0.7], [0.36, 0.7], [-0.36, 1.4], [0.36, 1.4]]) H(p, 3.75, r, 0.22, 0.34, 0.22, G); }
  }
  /* what the eye is resting on: a cloud does not hang about in front of that */
  look = { x: 0, y: 0, z: 0 };
  duck(b: Boxes, d: Duck, al: number, t: number) {
    if (d.goose) { this.goose(b, d, al, t); return; }
    const x = lerp(d.ox, d.x, al), y = lerp(d.oy, d.y, al), z = lerp(d.oz, d.z, al), k = d.kid ? 0.55 : 1;
    const e = frame(x, y, z, d.yaw, d.roll + (d.moved ? Math.sin(d.gait * 3) * 0.05 : 0), k, 0.9);
    const body = d.kid ? rgb("#ffe070") : [rgb("#ffffff"), rgb("#f5ead2"), rgb("#e9eef6")][d.hue], P = (a: number, c: number, q: number, sx: number, sy: number, sz: number, col: ArrayLike<number>, rz = 0, px = 0) => b.part(e, a, c, q, sx, sy, sz, col, 1 + this.dark * 0.22, 0, 0, 0, rz, px);
    P(0, 0.95, 0, 1.25, 0.95, 1.9, body); P(0, 1.25, -1.0, 0.8, 0.5, 0.5, body);
    P(0, 1.75, 0.7, 0.75, 1.0, 0.7, body); P(0, 2.25, 0.78, 0.95, 0.8, 0.95, body); P(0, 2.12, 1.45, 0.6, 0.24, 0.6, ORANGE);
    for (const s of [-0.38, 0.38]) P(s * 1.27, 2.38, 0.95, 0.06, 0.2, 0.2, DARK);
    const w = d.flap || d.mode !== "ground" ? Math.sin(t * 34 + d.id) * 1.1 + 0.5 : 0.08;
    P(-1.0, 1.05, -0.05, d.flap || d.mode !== "ground" ? 1.2 : 0.25, 0.25 + (w < 0.1 ? 0.4 : 0), 1.3, body, -w, -0.6); P(1.0, 1.05, -0.05, d.flap || d.mode !== "ground" ? 1.2 : 0.25, 0.25 + (w < 0.1 ? 0.4 : 0), 1.3, body, w, 0.6);
    const g = Math.sin(d.gait * 3) * 0.25; P(-0.3, 0.2, g, 0.2, 0.5, 0.3, ORANGE); P(0.3, 0.2, -g, 0.2, 0.5, 0.3, ORANGE);
  }
  /* the same duck again, seen from much nearer than anybody would like */
  giant(b: Boxes, g: Giant, al: number, t: number) {
    const x = lerp(g.ox, g.x, al), y = lerp(g.oy, g.y, al), z = lerp(g.oz, g.z, al), s = Math.sin(g.gait), air = g.fly > 0 || g.oy - g.y > 0.3, e = frame(x, y + (air ? 0 : Math.abs(s) * 0.7), z, g.yaw, s * 0.06, 5.4, 0.9), nod = g.peck > 0 ? Math.sin((g.peck / 14) * Math.PI) * 1.25 : g.scared ? -0.25 : Math.sin(t * 1.4) * 0.05;
    const W0 = rgb("#fbf6ea"), W1 = rgb("#ece2cc"), W2 = rgb("#dccfb4"), P = (a: number, c: number, q: number, sx: number, sy: number, sz: number, col: ArrayLike<number>, rx = 0, py = 0, pz = 0, rz = 0, px = 0) => b.part(e, a, c, q, sx, sy, sz, col, 1, rx, py, pz, rz, px);
    P(0, 1.0, 0, 1.3, 0.95, 1.9, W0); P(0, 0.62, 0.05, 1.05, 0.4, 1.5, W1); P(0, 1.42, -0.15, 1.05, 0.3, 1.3, W0); P(0, 1.35, -1.02, 0.85, 0.5, 0.5, W0); P(0, 1.62, -1.28, 0.6, 0.35, 0.34, W1); P(0, 1.1, 0.95, 0.95, 0.7, 0.3, W0);
    for (let k = 0; k < 5; k++) P((k - 2) * 0.24, 1.6, -0.6 + (k & 1) * 0.2, 0.18, 0.07, 0.34, W1);
    const H = (a: number, c: number, q: number, sx: number, sy: number, sz: number, col: ArrayLike<number>) => P(a, c, q, sx, sy, sz, col, nod, 1.5, 0.7);
    H(0, 1.9, 0.75, 0.7, 1.1, 0.65, W0); H(0, 1.62, 0.77, 0.78, 0.22, 0.72, rgb("#6cb7e8")); H(0, 2.5, 0.82, 0.98, 0.86, 0.98, W0); H(0, 2.96, 0.78, 0.7, 0.14, 0.7, W0); H(0, 3.1, 0.7, 0.12, 0.24, 0.12, W1); H(0.12, 3.14, 0.62, 0.1, 0.26, 0.1, W1);
    const open = g.honk < 12 || g.honk > 330 || g.peck > 4 ? 0.12 : 0; H(0, 2.42 + open, 1.5, 0.64, 0.17, 0.62, ORANGE); H(0, 2.27 - open, 1.44, 0.56, 0.12, 0.5, rgb("#d9701c")); H(-0.13, 2.53 + open, 1.66, 0.06, 0.04, 0.08, DARK); H(0.13, 2.53 + open, 1.66, 0.06, 0.04, 0.08, DARK);
    const shut = Math.sin(t * 0.8) > 0.985; for (const q of [-1, 1]) { H(q * 0.5, 2.64, 1.02, 0.05, shut ? 0.05 : 0.26, 0.24, DARK); if (!shut) H(q * 0.53, 2.7, 1.07, 0.03, 0.09, 0.08, WHITE); H(q * 0.485, 2.46, 1.1, 0.05, 0.1, 0.18, rgb("#ffb8a0")); }
    const f = air || g.scared ? Math.sin(t * (g.fly ? 11 : 17)) * 0.9 + 0.4 : 0.06; for (const q of [-1, 1]) { const wide = air || g.scared ? 1.3 : 0.22; P(q * (0.68 + wide / 2), 1.1, -0.1, wide, 0.55 - (wide > 1 ? 0.35 : 0), 1.35, W1, 0, 0, 0, q * f, q * 0.65); P(q * (0.7 + wide / 2), 0.98, -0.5, wide * 0.9, 0.4 - (wide > 1 ? 0.22 : 0), 0.8, W2, 0, 0, 0, q * f, q * 0.65); }
    for (const q of [-1, 1]) { const st = q * s * 0.34; P(q * 0.34, 0.32, st, 0.2, 0.62, 0.2, ORANGE); P(q * 0.34, 0.06, st + 0.18, 0.5, 0.11, 0.62, ORANGE); }
    if (g.scared && Math.random() < 0.3) this.puff(x + rnd(-4, 4), y + rnd(4, 9), z + rnd(-4, 4), rnd(-3, 3), rnd(0, 3), rnd(-3, 3), 2.2, 0.7, WHITE, 0, 1.6);
  }
  goat(b: Boxes, g: Goat, al: number, t: number) {
    const x = lerp(g.ox, g.x, al), y = lerp(g.oy, g.y, al), z = lerp(g.oz, g.z, al), e = frame(x, y, z, g.yaw, g.roll, 1, 1.5), C = rgb("#f2ece0"), P = (a: number, c: number, q: number, sx: number, sy: number, sz: number, col: ArrayLike<number>, rx = 0, py = 0, pz = 0) => b.part(e, a, c, q, sx, sy, sz, col, 1, rx, py, pz);
    const s = g.moved ? Math.sin(g.gait * 3) * 0.6 : g.mode !== "ground" ? Math.sin(t * 14) * 0.8 : 0, nod = g.chew > 0 ? 0.9 : Math.sin(t * 1.3) * 0.08;
    P(0, 1.85, 0, 1.4, 1.25, 2.5, C); P(0, 2.3, -1.4, 0.35, 0.5, 0.3, C, 0.4, 2.2, -1.3);
    for (const [a, q, w] of [[-0.45, 0.9, s], [0.45, 0.9, -s], [-0.45, -0.9, -s], [0.45, -0.9, s]]) { P(a, 0.7, q, 0.36, 1.4, 0.4, rgb("#d9cfbd"), w, 1.4, q); P(a, 0.12, q, 0.4, 0.26, 0.46, DARK, w, 1.4, q); }
    P(0, 2.75, 1.45, 0.85, 1.1, 0.85, C, nod, 2.2, 1.1); P(0, 3.05, 1.95, 0.75, 0.75, 0.9, C, nod, 2.2, 1.1); P(0, 2.45, 2.2, 0.28, 0.6, 0.24, rgb("#cfc3ae"), nod, 2.2, 1.1);
    for (const a of [-0.3, 0.3]) { P(a, 3.75, 1.5, 0.2, 0.8, 0.26, rgb("#6a5a4a"), nod - 0.4, 2.2, 1.1); P(a * 2.1, 3.15, 1.6, 0.5, 0.2, 0.3, C, nod, 2.2, 1.1); P(a * 1.28, 3.2, 2.1, 0.05, 0.2, 0.2, DARK, nod, 2.2, 1.1); }
    P(0, 2.2, 1.2, 1.0, 0.2, 1.0, rgb("#c23a3a"), nod, 2.2, 1.1); P(0, 2.0, 1.75, 0.26, 0.28, 0.2, rgb("#ffcf40"), nod, 2.2, 1.1);
  }
  private sails(b: Boxes, s: Site, t: number) {
    const cx = s.x + s.w / 2, cz = s.z + s.d / 2, dx = [0, 1, 0, -1][s.rot], dz = [1, 0, -1, 0][s.rot], a0 = t * 0.7, hx = cx + dx * 5.1, hz = cz + dz * 5.1, hy = s.y + 14.5, ux = -dz, uz = dx;
    b.box(hx, hy, hz, 1.2, 1.2, 1.2, ...(WOODC as unknown as [number, number, number]));
    for (let k = 0; k < 4; k++) for (let r = 1; r < 10; r++) {
      const a = a0 + (k * Math.PI) / 2, c = Math.cos(a), q = Math.sin(a);
      b.box(hx + ux * c * r, hy + q * r, hz + uz * c * r, 0.45, 0.45, 0.45, ...(WOODC as unknown as [number, number, number]));
      if (r > 2) for (let w = 1; w < 3; w++) b.box(hx + ux * (c * r - q * w * 0.9), hy + q * r + c * w * 0.9, hz + uz * (c * r - q * w * 0.9), 0.92, 0.92, 0.92, 0.88, 0.82, 0.68);
    }
  }
  /* a storm is somebody, and it is in a bad mood */
  private storm(b: Boxes, c: Cloud, ex: number, ey: number, ez: number, t: number, id: number, light: LightBox) {
    const n = Math.min(1, c.t / 40), r = (c.wee ? 8.5 : 13) * n, q = clamp((c.y - this.look.y) / Math.max(1, ey - this.look.y), 0, 1), off = Math.hypot(lerp(this.look.x, ex, q) - c.x, lerp(this.look.z, ez, q) - c.z), close = Math.hypot(ex - c.x, ey - c.y, ez - c.z), /* (and when it is right in front of your nose, it lets you see past it) */ al = Math.min(clamp(0.9 + (off - r * 0.8) / r, 0.9, 1), clamp((close - r * 1.5) / (r * 1.8), 0.12, 1));
    this.cloud(al < 1 ? this.veil! : b, c.x, c.y, c.z, r, 1.16, t, id, al);
    const yaw = Math.atan2(ex - c.x, ez - c.z), k = c.wee ? 0.62 : 1, dist = Math.hypot(ex - c.x, ez - c.z), up = clamp(Math.atan2(ey - c.y - 4, dist), 0, 1.1), R = r * 0.86, x = c.x + Math.sin(yaw) * R * Math.cos(up), z = c.z + Math.cos(yaw) * R * Math.cos(up) * 0.86, y = c.y + 3.4 * k + Math.sin(up) * r * 0.42 + Math.sin(t * 1.7) * 0.4, e = frame(x, y, z, yaw, Math.sin(t * 1.3) * 0.05 + (c.held ? Math.sin(t * 22) * 0.05 : 0), k * 1.5 * n, 0), Y = [1, 0.86, 0.25], O = [0.07, 0.05, 0.12], P = (a: number, h: number, d: number, sx: number, sy: number, sz: number, col: ArrayLike<number>, g = 1, rz = 0) => b.part(e, a, h, d, sx, sy, sz, col, g, -up * 0.7, 0, 0, rz, a);
    if (al < 0.6) return; const shut = Math.sin(t * 0.9 + id) > 0.98;
    for (const s of [-1, 1]) { P(s * 2.1, 0.6, 0, 2.3, c.held ? 2.5 : shut ? 0.3 : 1.7, 0.7, Y, 3.2); if (!shut) P(s * 1.75, 0.5, 0.42, 0.8, 0.9, 0.3, O, 1); P(s * 2.1, c.held ? 2.9 : 1.75, 0.3, 3, 0.75, 0.9, O, 1, s * (c.held ? -0.3 : 0.42)); }
    if (c.held) P(0, -2, 0.1, 1.7, 1.8, 0.6, O, 1); else { P(0, -1.7, 0.1, 2.6, 0.55, 0.6, O, 1); for (const s of [-1, 1]) P(s * 1.6, -2.1, 0.1, 0.8, 0.8, 0.6, O, 1); }
    light.add(clamp(c.x, 0, W - 1), clamp(c.y - 5, 0, H - 1), clamp(c.z, 0, D - 1), 0.35, 0.35, 0.7);
  }
  /* what is alight, with tongues to it */
  private tongues(w: World, light: LightBox, ex: number, ey: number, ez: number) {
    const l = w.hot; for (let k = 0; k < l.length; k++) { const i = l[k], x = xOf(i) + 0.5, y = yOf(i), z = zOf(i) + 0.5, d = Math.hypot(x - ex, y - ey, z - ez); if (w.m[i] !== M.FIRE || d > 170 || (l.length > 90 && Math.random() > 90 / l.length)) continue; const oil = w.a[i] >= OILY;
      this.puff(x + rnd(-0.4, 0.4), y + 0.8, z + rnd(-0.4, 0.4), rnd(-0.5, 0.5), rnd(4, 8) * (oil ? 1.35 : 1), rnd(-0.5, 0.5), rnd(0.35, 0.75) * (oil ? 1.3 : 1), rnd(0.5, 0.95) * (oil ? 1.3 : 1), pick(HOT), 3, -2, -0.9);
      if (k % 5 === 0) this.smoke(x, y + 4, z, 1, oil ? 1.7 : 1.1, oil ? [0.13, 0.11, 0.15] : [0.36, 0.33, 0.38], 4); if (k % 9 === 0) light.add(x, y + 1, z, 1.3, 0.55, 0.12); }
    l.length = 0;
  }
  /* heaps of small blocks, white on top and dark below, with a flat bottom */
  private cloud(b: Boxes, x: number, y: number, z: number, r: number, dark: number, t: number, id: number, a = 1) {
    const solid = 1, st = r > 14 ? 2.3 : 1.7, n = Math.ceil(r / st) + 1, rand = (a: number) => { const q = Math.sin(a * 12.9898 + id * 78.233 + 1.3) * 43758.5453; return q - Math.floor(q); };
    const flash = dark > 0.9 && Math.sin(t * 13.7) * Math.sin(t * 3.1 + 1) > 0.93 ? 0.4 : 0, B: number[][] = [[0, 0, r * 0.46]];
    for (let k = 0; k < 9; k++) { const a = k * 0.698 + rand(k) * 0.4, d = r * (0.5 + rand(k + 20) * 0.16); B.push([Math.cos(a) * d, Math.sin(a) * d * 0.72, r * (0.24 + rand(k + 40) * 0.14)]); }
    for (let q = -n; q <= n; q++) for (let p = -n; p <= n; p++) {
      const px = p * st, pz = q * st; let hh = 0; for (const c of B) { const e = c[2] * c[2] - (px - c[0]) ** 2 - (pz - c[1]) ** 2; if (e > hh) hh = e; } if (hh <= 0) continue;
      const top = Math.max(1, Math.round(Math.sqrt(hh) * 1.1 / st)), bob = Math.sin(t * 0.5 + p * 0.2 + q * 0.3) * 0.2;
      for (let k = Math.max(0, top - 3); k < top; k++) {
        const f = Math.min(1, k / (r * 0.46 / st)), lo = 0.8 - dark * 0.56, l = lo + (1.1 - dark * 0.68 - lo) * f + (rand(p * 7 + q * 13 + k) - 0.5) * 0.05, g = flash;
        b.box(x + px, y + k * st + bob, z + pz, st, st, st, l * (1 - dark * 0.08) + g, l * (1 - dark * 0.04) + g, l * (1.04 + dark * 0.12) + g, a);
      }
      if (top > 3 && solid >= 1) b.box(x + px, y + bob, z + pz, st, st, st, 0.8 - dark * 0.56 + flash, 0.8 - dark * 0.55 + flash, 0.84 - dark * 0.52 + flash, a);
    }
  }

  /* whose roof is off */
  lids = new Set<number>(); private static shell: number[][] = [];
  private ball(b: Boxes, g: { x: number; y: number; z: number; ox: number; oy: number; oz: number; r: number; roll: number; yaw: number; id: number; back: number; core?: boolean }, al: number) {
    const S = Actors.shell; if (!S.length) for (let x = -4; x <= 4; x++) for (let y = -4; y <= 4; y++) for (let z = -4; z <= 4; z++) { const d = Math.hypot(x, y, z); if (d < 4.4 && d > 3.05) S.push([x, y, z, ((x * 7 + y * 13 + z * 29) & 7) / 7]); }
    const e = frame(lerp(g.ox, g.x, al), lerp(g.oy, g.y, al), lerp(g.oz, g.z, al), g.yaw, 0, 1, 0), k = g.r / 4.3, s = k * 1.04;
    for (const [x, y, z, h] of S) b.part(e, x * k, y * k, z * k, s, s, s, h < (g.core ? 0.5 : 0.12) ? [0.32, 0.25, 0.2] : [0.66 + h * 0.16, 0.74 + h * 0.13, 0.88 + h * 0.08], 1, g.roll, 0, 0);
  }
  private ship(b: Boxes, s: Ship, al: number, t: number, light: LightBox) {
    if (s.t < 150 || s.y < 320) { const y = lerp(s.oy, s.y, al), j = s.t > 40 && s.t < 190 ? 0.12 : 0; for (const [a, c, d, m] of s.cells) { const q = rgb(DEF[m].cols[(a * 7 + c * 13 + d * 5 & 3) % DEF[m].cols.length]); b.box(s.x + a + rnd(-j, j), y + c, s.z + d + rnd(-j, j), 1, 1, 1, q[0], q[1], q[2], m === M.WINDOW ? 2.2 : 1); }
      if (s.t > 60) { for (let k = 0; k < 9; k++) { const h = k * 1.5 + rnd(0, 0.6), r = (s.t < 150 ? 0.7 : 1.9) * (1 - k / 11) + rnd(0, 0.3); b.box(s.x, y + 2.4 - h, s.z, r * 2, 1.6, r * 2, 1, 0.85 - k * 0.07, 0.35 - k * 0.03, 3.4); } light.add(clamp(s.x, 0, W - 1), clamp(y, 0, H - 1), clamp(s.z, 0, D - 1), 9, 5, 1.6); } }
    void t;
  }
  /* and one more, that nobody down there believes in */ also: ((b: Boxes, t: number) => void) | null = null;
  posts: [number, number, number][] = []; veil: Boxes | null = null;
  private spook(b: Boxes, g: { x: number; y: number; z: number; ox: number; oy: number; oz: number; yaw: number; t: number; hp: number; gone: number; id: number; cap?: boolean }, al: number, t: number, light: LightBox) {
    const k = g.gone ? 1 - g.gone / 60 : 1, sc = 1.25 * (0.4 + 0.6 * k), x = lerp(g.ox, g.x, al), y = lerp(g.oy, g.y, al), z = lerp(g.oz, g.z, al), e = frame(x + (g.hp < 60 ? rnd(-0.18, 0.18) : 0), y, z, g.yaw, Math.sin(t * 1.6 + g.id) * 0.12, sc, 1), W0 = [0.3, 0.52, 0.66] as const, gl = 2 + 0.7 * k, P = (a: number, c: number, q: number, sx: number, sy: number, sz: number, col: ArrayLike<number>, u = gl, rx = 0, py = 0, pz = 0) => b.part(e, a, c, q, sx, sy, sz, col, u, rx, py, pz);
    P(0, 4.3, 0, 1.9, 1.7, 1.7, W0); P(0, 2.7, 0, 2.3, 1.9, 1.9, W0); for (let q = 0; q < 6; q++) { const a = q * 1.047, w = Math.sin(t * 3 + q * 1.9 + g.id) * 0.25; P(Math.cos(a) * 0.8, 1.35 + w, Math.sin(a) * 0.65, 0.72, 1.3, 0.72, W0, gl); }
    for (const s of [-0.45, 0.45]) P(s, 4.5, 0.87, 0.42, 0.6, 0.08, [0.06, 0.05, 0.14], 0.95 * k); P(0, 3.75, 0.87, 0.5, 0.35 + Math.abs(Math.sin(t * 2 + g.id)) * 0.35, 0.08, [0.06, 0.05, 0.14], 0.95 * k);
    if (g.cap) { P(0, 5.35, 0, 2.1, 0.5, 1.9, rgb("#c23a3a"), 1.3); P(0.2, 5.9, -0.1, 1.5, 0.8, 1.4, rgb("#c23a3a"), 1.3); P(0.8, 6.4, -0.3, 0.9, 0.6, 0.9, rgb("#c23a3a"), 1.3); P(1.4, 6.1, -0.4, 0.6, 0.6, 0.6, [1, 1, 1], 1.6); }
    const r = Math.sin(t * 2.3 + g.id) * 0.3; for (const s of [-1, 1]) P(s * 1.35, 3.1 + r * s, 0.8, 0.55, 0.55, 1.5, W0, gl, -0.5, 3, 0.4); light.add(clamp(x, 0, W - 1), clamp(y + 2, 0, H - 1), clamp(z, 0, D - 1), 0.25 * k, 0.45 * k, 0.7 * k);
  }
  /* where there is gold to be seen, if somebody is asking for it */
  glint: [number, number] | null = null;
  /* a frame of everything */
  draw(b: Boxes, bits: Boxes, v: Valley, al: number, t: number, dt: number, light: LightBox, eye: { x: number; y: number; z: number }) {
    const w = v.w, night = v.hour > 0.8 || v.hour < 0.22; this.dark = clamp(night ? this.dark + dt * 0.4 : this.dark - dt * 0.4, 0, 1);
    for (const f of v.folk) { if (f.inside && f.anim === "sleep" && !(f.home && this.lids.has(f.home.id))) continue; const dd = Math.hypot(f.x - eye.x, f.y - eye.y, f.z - eye.z); /* (nobody wants a hat in the eye) */ if (dd < 14 && f.mode === "ground") continue; this.big = 1 + 0.5 * clamp((dd - 70) / 90, 0, 1); this.folk(b, v, f, al, t, dd < 210); if (night && v.ideas.has("lanterns") && f.moved) { light.add(f.x, f.y + 2, f.z, 0.5, 0.3, 0.12); b.box(f.x + Math.cos(f.yaw) * 1.3, f.y + 1.3, f.z - Math.sin(f.yaw) * 1.3, 0.5, 0.6, 0.5, 1, 0.7, 0.3, 2.6); } if (f.burning) light.add(f.x, f.y + 2, f.z, 1.1, 0.5, 0.12); }
    for (const d of v.ducks) if (!d.dead) this.duck(b, d, al, t);
    this.goat(b, v.goat, al, t); if (v.giant) this.giant(b, v.giant, al, t); this.also?.(b, t); b.alive = b.n;
    for (const g of v.ghosts) { const q = 0.75 * (1 - g.t / 240), x = g.x + Math.sin(g.t * 0.05) * 0.8; b.box(x, g.y + 3, g.z, 1.6, 2.2, 1.4, 0.85, 0.92, 1, q); b.box(x, g.y + 1.7, g.z, 1.8, 0.8, 1.5, 0.85, 0.92, 1, q * 0.7); b.box(x, g.y + 5.4, g.z, 1.6, 0.2, 1.6, 1, 0.85, 0.3, 2); }
    /* hot water: only ever seen, never spilt */
    for (const s of v.sites) if (s.kind === "baths" && s.once) { const y = s.y + 1.55 + Math.sin(t * 1.3 + s.x) * 0.06; this.veil!.box(s.x + s.w / 2, y, s.z + s.d / 2, s.w - 6, 1.1, s.d - 6, 0.16, 0.62, 0.86, 0.62); if (Math.random() < 0.12) this.smoke(s.x + 3 + rnd(0, s.w - 6), y + 1, s.z + 3 + rnd(0, s.d - 6), 1, 1.2, [0.9, 0.94, 1], 1.6); }
    for (const g of v.balls) this.ball(b, g, al); if (v.ship) this.ship(b, v.ship, al, t, light);
    for (const g of v.spooks) this.spook(this.veil!, g, al, t, light);
    /* where something is still wanted: a striped post for each */
    for (const [k, p] of this.posts.entries()) { const u = 1.7 + Math.sin(t * 4 + k) * 0.35; for (let y = 0; y < 4; y++) b.box(p[0], p[1] + 0.4 + y * 0.8, p[2], 0.62, 0.8, 0.62, ...((y & 1 ? [1, 0.98, 0.9] : [1, 0.16, 0.14]) as [number, number, number]), u); b.box(p[0], p[1] + 4.1 + Math.sin(t * 4 + k) * 0.2, p[2], 1.1, 0.5, 1.1, 1, 0.75, 0.1, u); }
    /* bits in flight */
    const ex = eye.x, ey = eye.y, ez = eye.z;
    for (let k = 0; k < w.nb; k++) {
      /* (a drop right in front of the eye is a bar across the picture) */
      if (Math.abs(w.bx[k] - ex) < 22 && Math.abs(w.by[k] - ey) < 22 && Math.abs(w.bz[k] - ez) < 22) continue;
      const m = w.bm[k]; if (!m) { bits.box(w.bx[k], w.by[k] - w.vy[k] * (1 - al), w.bz[k], 0.1, 1.8, 0.1, 0.5, 0.65, 0.9, 1.2); continue; }
      const c = rgb(DEF[m].cols[w.bs[k] % DEF[m].cols.length]), q = 1 - al, liq = LIQUID[m], s = m === M.SNOW ? 0.5 : m === M.LAVA ? 1.3 : liq ? (m === M.WATER ? 0.72 : 1.05) - Math.min(0.32, Math.abs(w.vy[k]) * 0.34) : KINDS[m] === KIND.POWDER ? 0.8 : 0.95, gl = DEF[m].glow ? 1 + DEF[m].glow![0] * 0.8 : 1, st = liq ? Math.min(3, Math.abs(w.vy[k]) * 1.9) : 0;
      bits.box(w.bx[k] - w.vx[k] * q, w.by[k] - w.vy[k] * q, w.bz[k] - w.vz[k] * q, s, s + st, s, m === M.WATER ? 0.3 : c[0], m === M.WATER ? 0.62 : c[1], m === M.WATER ? 0.95 : c[2], m === M.WATER ? 1.12 : gl);
      if (m === M.LAVA && (k & 15) === 0) light.add(w.bx[k], w.by[k], w.bz[k], 0.8, 0.3, 0.06);
    }
    this.tongues(w, light, ex, ey, ez);
    /* the weather */
    v.clouds.forEach((c, k) => { if (c.kind === "storm") { this.storm(b, c, ex, ey, ez, t, k * 2, light); return; } const n = Math.min(1, c.t / 40), q = clamp((c.y - this.look.y) / Math.max(1, ey - this.look.y), 0, 1), S = 10, /* (the thinnest it gets is right over whatever is being looked at) */ al = c.held ? 0.3 : clamp(0.1 + (Math.hypot(lerp(this.look.x, ex, q) - c.x, lerp(this.look.z, ez, q) - c.z) - S * 1.15) / (S * 1.3), 0.1, 1); this.cloud(al < 1 ? this.veil! : b, c.x, c.y, c.z, 10 * n, c.kind === "snow" ? 0.1 : 0.5, t, k * 2, al); });
    if (v.balloon) { const q = v.balloon, y = q.y + Math.sin(t * 0.9) * 0.6, C = [["#e0523f", "#fff1d8"], ["#4f86d8", "#ffe28a"], ["#4fae78", "#fff1d8"], ["#b05ac8", "#ffd9ea"]][q.hue].map(c => rgb(c) as unknown as [number, number, number]);
      const R = [1.6, 3, 4, 4.6, 4.8, 4.6, 4, 3, 1.6]; for (let k = 0; k < 9; k++) for (let a = 0; a < 8; a++) { const an = a * 0.785 + 0.39, r = R[k] * 0.72; b.box(q.x + Math.cos(an) * r, y + 4 + k * 1.15, q.z + Math.sin(an) * r, R[k] * 0.72, 1.16, R[k] * 0.72, ...C[a & 1], 1.12); }
      for (const [a, c] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) b.box(q.x + a * 0.9, y + 2, q.z + c * 0.9, 0.14, 3.6, 0.14, 0.4, 0.28, 0.18);
      if (!q.got) { b.box(q.x, y - 0.4, q.z, 2.6, 2.2, 2.6, 0.72, 0.48, 0.25); b.box(q.x, y - 0.4, q.z, 2.7, 0.4, 2.7, 0.9, 0.2, 0.2, 1.1); b.box(q.x, y + 0.85, q.z, 0.5, 0.5, 1.4, 0.95, 0.3, 0.3, 1.2); } }
    for (const m of v.meteors) { if (m.gold) { const a = t * 3, c = Math.cos(a) * 1.6, s = Math.sin(a) * 1.6; b.box(m.x, m.y, m.z, 3.2, 3.2, 3.2, 1, 0.8, 0.2, 2.6); for (const q of [-1, 1]) { b.box(m.x + c * q * 1.4, m.y, m.z + s * q * 1.4, 1.5, 1.5, 1.5, 1, 0.9, 0.4, 2.6); b.box(m.x, m.y + q * 2.3, m.z, 1.5, 1.5, 1.5, 1, 0.9, 0.4, 2.6); } light.add(clamp(m.x, 0, W - 1), clamp(m.y, 0, H - 1), clamp(m.z, 0, D - 1), 2.4, 1.9, 0.5); for (let k = 0; k < 3; k++) this.puff(m.x + rnd(-1.5, 1.5), m.y + rnd(-1.5, 1.5), m.z + rnd(-1.5, 1.5), rnd(-1, 1), rnd(-1, 1), rnd(-1, 1), rnd(1, 2.4), rnd(0.4, 1), rgb(pick(["#ffd23f", "#fff2a8", "#ffffff"])), 2.2, 0, -0.4); continue; } { const q = (m.hp ?? 1) > 1 ? 7 : 4; b.box(m.x, m.y, m.z, q, q, q, 1, 0.5, 0.15, 4); } light.add(clamp(m.x, 0, W - 1), clamp(m.y, 0, H - 1), clamp(m.z, 0, D - 1), 3, 1.3, 0.3); for (let k = 0; k < 5; k++) this.puff(m.x + rnd(-1.5, 1.5), m.y + rnd(-1.5, 1.5), m.z + rnd(-1.5, 1.5), rnd(-1, 1), rnd(0, 2), rnd(-1, 1), rnd(0.5, 1.3), rnd(1.4, 3), pick(HOT), 2.4, 0, -0.9); }
    for (const r of v.rockets) { if (r.nuke) { b.box(r.x, r.y + 2, r.z, 2.6, 6, 2.6, 0.25, 0.3, 0.32); b.box(r.x, r.y + 5.6, r.z, 4, 1.4, 0.5, 0.7, 0.1, 0.1); b.box(r.x, r.y + 5.6, r.z, 0.5, 1.4, 4, 0.7, 0.1, 0.1); b.box(r.x, r.y - 1, r.z, 2, 1.2, 2, 0.9, 0.75, 0.1); } else { b.box(r.x, r.y, r.z, 0.6, 1.8, 0.6, 0.9, 0.2, 0.2); light.add(clamp(r.x, 0, W - 1), clamp(r.y, 0, H - 1), clamp(r.z, 0, D - 1), 0.9, 0.6, 0.3); for (let k = 0; k < 2; k++) this.puff(r.x, r.y - 1, r.z, rnd(-1, 1), rnd(-5, -2), rnd(-1, 1), 0.6, 0.45, pick(HOT), 2.6, 3); } }
    /* the village's own bits and pieces */
    const h = v.hearth();
    if (h) {
      const px = h.x + 8.6, pz = h.z + 1.2, n = Math.min(24, Math.ceil(v.stock.wood / 3)); let q = 0;
      for (let row = 0; row < 6 && q < n; row++) for (let k = 0; k < 6 - row && q < n; k++, q++) b.box(px, h.y + 1.35 + row * 0.62, pz + k * 0.7 + row * 0.35, 2.8, 0.6, 0.6, ...(rgb(q % 2 ? "#8a5a36" : "#7a4c30") as unknown as [number, number, number]));
      const sn = Math.min(18, Math.ceil(v.stock.stone / 4)); for (let k = 0; k < sn; k++) b.box(h.x - 1.6 - (k % 3) * 0.85, h.y + 1.4 + ((k / 9) | 0) * 0.8, h.z + 1 + (((k / 3) | 0) % 3) * 0.85, 0.8, 0.8, 0.8, 0.3, 0.27, 0.36);
      const gn = Math.min(24, v.stock.gold); for (let k = 0; k < gn; k++) b.box(h.x - 1.6 - (k % 3) * 0.7, h.y + 1.35 + ((k / 9) | 0) * 0.6, h.z + 5 + (((k / 3) | 0) % 3) * 0.7, 0.62, 0.55, 0.62, 1, 0.68, 0.1, 1.35);
      const fn = Math.min(12, Math.ceil(v.stock.food / 3)); for (let k = 0; k < fn; k++) { const X = h.x + 8.2 + (k % 3) * 1.1, Z = h.z + 6.2 + (((k / 3) | 0) % 2) * 1.1, Y = h.y + 1.45 + ((k / 6) | 0) * 0.95; b.box(X, Y, Z, 0.95, 0.9, 0.95, 0.42, 0.24, 0.12); b.box(X, Y + 0.42, Z, 0.75, 0.25, 0.75, ...(rgb(["#f0435a", "#f6cf52", "#8fcf4a"][k % 3]) as unknown as [number, number, number])); }
      if (h.lit) { if (Math.random() < dt * 14) this.puff(h.x + 3.5 + rnd(-0.8, 0.8), h.y + 3, h.z + 3.5 + rnd(-0.8, 0.8), rnd(-0.8, 0.8), rnd(3, 7), rnd(-0.8, 0.8), rnd(0.8, 2), 0.22, pick(HOT), 3, -1); if (Math.random() < dt * 3) this.smoke(h.x + 3.5, h.y + 5, h.z + 3.5, 1, 0.6, [0.62, 0.6, 0.66], 1.6); }
    }
    for (const s of v.sites) {
      if (s.kind === "mill" && s.once && s.built > s.cells.length * 0.8) this.sails(b, s, t);
      if (s.beds && s.once && s.built > s.cells.length * 0.8 && Math.random() < dt * (night || v.winter > 0.4 ? 3 : 0.7)) { const c = turnBack(s); this.smoke(c[0], s.y + 13, c[1], 1, 0.9, [0.5, 0.48, 0.55], 1.8); }
      if (!s.done) {
        /* marked out with stakes and string, and the next few voxels shown where they will go */
        if (!s.once && s.kind !== "jetty") {
          const X1 = s.x + s.w, Z1 = s.z + s.d, Y = s.y + 1; for (const [a, c] of [[s.x, s.z], [X1, s.z], [s.x, Z1], [X1, Z1]]) { b.box(a, Y + 1.9, c, 0.42, 4.2, 0.42, ...(WOODC as unknown as [number, number, number])); const wv = Math.sin(t * 3 + a + c) * 0.15; b.box(a + 0.75, Y + 3.5 + wv, c, 1.3, 0.85, 0.12, ...((s.why && s.fails > 3 ? [0.95, 0.25, 0.2] : [1, 0.78, 0.15]) as [number, number, number]), 1.25); }
          /* a string of bunting all the way round, so that nobody can miss it */
          const N = s.w + s.d, on = s.why && s.fails > 3; for (let q = 0; q < N * 2; q++) { const l = q < N ? q : q - N, x0 = l < s.w, px = x0 ? s.x + l + 0.5 : q < N ? X1 : s.x, pz = x0 ? (q < N ? s.z : Z1) : s.z + l - s.w + 0.5, u = q & 1; b.box(px, Y + 3.1, pz, x0 ? 1 : 0.13, 0.13, x0 ? 0.13 : 1, 1, 0.95, 0.8, 1.2); b.box(px, Y + 2.65, pz, x0 ? 0.6 : 0.12, 0.75, x0 ? 0.12 : 0.6, ...((on ? (u ? [0.95, 0.25, 0.2] : [1, 0.6, 0.5]) : u ? [1, 0.78, 0.15] : [1, 0.98, 0.92]) as [number, number, number]), 1.15); }
        }
        /* what is left of a house has a sign over it that says how far along it is */
        if (s.ruin || s.urgent || s.ordered) { const X = s.x + s.w / 2, Z = s.z + s.d / 2, Y = s.y + 9.5 + Math.sin(t * 2 + s.id) * 0.3, a = t * 0.8, k = clamp(s.built / s.cells.length, 0, 1), C = s.urgent ? rgb("#ffd23f") : rgb("#f3ecff"); const e = frame(X, Y, Z, a, 0, 1, 0), Q = (p: number, q: number, w: number, h: number, c: ArrayLike<number>, gl = 1.5) => b.part(e, p, q, 0, w, h, 0.5, c, gl); Q(0, 0, 0.5, 2.6, rgb("#8a5a36"), 1.2); Q(0, 1.5, 2.2, 0.95, C); for (let q = 0; q < 8; q++) { const an = q * 0.785; b.box(X + Math.cos(an) * 2.4, Y - 2.2, Z + Math.sin(an) * 2.4, 0.5, 0.35, 0.5, ...(q / 8 < k ? [0.45, 1, 0.5] : [0.25, 0.2, 0.32]) as [number, number, number], q / 8 < k ? 1.9 : 1); } }
        const pulse = 0.34 + Math.sin(t * 4) * 0.07; for (let k = s.next, q = 0; k < s.cells.length && q < 26; k++) { const m = s.mats[k], i = s.cells[k]; if (m === M.EMPTY || m === M.DIRT || w.m[i] === m) continue; q++; const p = v.xyz(i); b.box(p[0] + 0.5, p[1] + 0.5, p[2] + 0.5, pulse, pulse, pulse, 0.45, 0.8, 1.0, 1.7); }
      }
    }
    if (this.glint && Math.random() < dt * 9) { const [x, z] = this.glint, X = x + irnd(5) - 2, Z = z + irnd(5) - 2, g = w.ground(clamp(X, 0, W - 1), clamp(Z, 0, D - 1)); if (w.get(X, g, Z) === M.GOLD) this.puff(X + rnd(0, 1), g + 1.2, Z + rnd(0, 1), 0, rnd(0.6, 1.6), 0, rnd(0.5, 1), 0.34, rgb("#fff0a0"), 3.4, 0); }
    if (v.vent && v.vent.warn > 0 && Math.random() < 0.6) this.smoke(v.vent.x, v.vent.y, v.vent.z, 1, 2, [0.2, 0.17, 0.2], 5);
    /* small life: fireflies after dark, butterflies by day, blown leaves, snow */
    if (Math.random() < dt * (night && v.winter < 0.3 ? 9 : 0)) { const x = rnd(4, W - 4), z = rnd(4, D - 4), g = w.ground(x | 0, z | 0); this.puff(x, g + rnd(2, 6), z, rnd(-0.6, 0.6), rnd(-0.2, 0.3), rnd(-0.6, 0.6), rnd(3, 6), 0.26, [0.8, 1, 0.35], 3.4, 0); }
    if (!night && v.winter < 0.2 && Math.random() < dt * 1.4) { const x = rnd(4, W - 4), z = rnd(4, D - 4), g = w.ground(x | 0, z | 0); if (w.get(x | 0, g, z | 0) === M.TURF) this.puff(x, g + 2, z, rnd(-1.2, 1.2), rnd(0.1, 0.5), rnd(-1.2, 1.2), rnd(4, 7), 0.42, pick([rgb("#ffd23f"), rgb("#ffffff"), rgb("#7fb4ff"), rgb("#ff8fb0")]), 0.1, 0); }
    if (v.autumn > 0.2 && v.winter < 0.5 && w.trees.length && Math.random() < dt * 9 * v.autumn) { const q = pick(w.trees); if (q.kind !== 1) this.puff(q.x + rnd(-3, 3), q.y + rnd(7, 11), q.z + rnd(-3, 3), rnd(0.4, 1.8), rnd(-1.6, -0.7), rnd(-0.4, 0.8), rnd(3, 5), 0.38, pick([rgb("#d9642a"), rgb("#e8a03a"), rgb("#b8402a")]), 0, 0); }
    if (v.winter > 0.4 && Math.random() < dt * 90 * v.winter) this.puff(rnd(0, W), rnd(44, 60), rnd(0, D), rnd(-0.8, 0.4), rnd(-5, -3), rnd(-0.4, 0.6), 8, 0.3, WHITE, 0.15, 0);
    if (w.trees.length && Math.random() < dt * 1.6 && v.winter < 0.2) { const q = pick(w.trees); if (q.kind === 2) this.puff(q.x + rnd(-3, 3), q.y + 8, q.z + rnd(-3, 3), rnd(0.2, 1.2), -1, rnd(-0.4, 0.6), 5, 0.3, rgb("#ffb0cc"), 0.1, 0); }
    /* puffs */
    for (let k = this.p.length - 1; k >= 0; k--) {
      const p = this.p[k]; p.t += dt;
      if (p.t > p.life) { this.p[k] = this.p[this.p.length - 1]; this.p.pop(); continue; }
      p.vy -= p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; if (p.g > 2) { p.vx *= 1 - dt * 0.8; p.vz *= 1 - dt * 0.8; if (p.y > 0 && p.y < H && w.get(p.x | 0, p.y | 0, p.z | 0) && !p.glow) { p.vy *= -0.3; p.y += 0.2; } }
      const q = p.t / p.life, s = Math.max(0.02, (p.s + p.grow * p.t) * (p.a < 1 ? Math.min(1, q * 8 + 0.3) * (1 - q ** 3) : 1 - q * q)), a = p.a < 1 ? 1 + p.glow * (1 - q) : 1 + p.glow * (1 - q * 0.6);
      bits.box(p.x, p.y, p.z, s, s, s, p.c[0], p.c[1], p.c[2], a);
    }
  }
  /* what a cue from the valley looks like */
  cue(c: { t: string; x: number; y: number; z: number; n?: number; s?: string }, light: LightBox) {
    const { x, y, z } = c, n = c.n ?? 1;
    switch (c.t) {
      case "place": this.burst(x, y, z, 4, 2.4, 0.5, 0.35, rgb(DEF[n]?.cols[1] ?? "#c0a080")); break;
      case "chop": this.burst(x, y, z, 6, 4, 0.6, 0.32, [rgb("#d9a066"), rgb("#b57a45")]); break;
      case "timber": this.burst(x, y, z, 70, 7, 1.6, 0.8, n === 1 ? [rgb("#2f7a56"), rgb("#388961")] : n === 2 ? [rgb("#ffa8c8"), rgb("#ffc0d8")] : [rgb("#5aa845"), rgb("#6cb84e")], 0, 6); this.smoke(x, y - 5, z, 10, 2, [0.5, 0.44, 0.38], 1); break;
      case "pick": this.burst(x, y, z, 6, 4, 0.5, 0.35, rgb(DEF[n]?.cols[0] ?? "#8a8299")); this.burst(x, y, z, 2, 5, 0.25, 0.2, HOT, 2); break;
      case "thud": this.smoke(x, y + 0.4, z, Math.min(12, 3 + n * 5), 1.2, [0.55, 0.47, 0.38], 0.8); break;
      case "splash": this.burst(x, y + 0.6, z, Math.min(40, 6 + n * 9), 4 + n * 1.5, 0.8, 0.42, [[0.35, 0.7, 0.95], [0.75, 0.92, 1]], 0.25); break;
      case "think": this.puff(x, y, z, 0, 2.2, 0, 1.3, 0.5, rgb("#ffe680"), 1.8, 0, -0.2); break;
      case "tune": for (const s of [-1, 1]) this.puff(x + s, y, z, s * 0.6, 2.4, rnd(-0.5, 0.5), 1.4, 0.42, rgb(pick(["#ff9ab8", "#6fd3ff", "#ffd23f", "#b6f0a0"])), 1.5, 0, -0.15); break;
      case "wince": this.burst(x, y, z, 5, 5, 0.5, 0.35, rgb("#ffe9a0")); break;
      case "steam": this.smoke(x, y, z, 6, 1.3, [0.86, 0.9, 0.96], 4); break;
      case "puffsnow": this.smoke(x, y + 0.5, z, 3, 1.8, [0.86, 0.9, 0.98], 1.4); break;
      case "snowball": this.burst(x, y, z, 60, 9, 1, 0.55, [[0.95, 0.97, 1], [0.8, 0.88, 1]], 0.1, 13); this.smoke(x, y, z, 16, 2.6, [0.88, 0.92, 1], 2.4); break;
      case "exhaust": this.smoke(x, y - 1, z, n > 1 ? 7 : 3, n > 1 ? 4.5 : 2, [0.72, 0.68, 0.7], n > 1 ? 1.2 : -2); if (n) for (let k = 0; k < 6; k++) { const a = rnd(0, TAU); this.puff(x, y, z, Math.cos(a) * 11, rnd(0, 2), Math.sin(a) * 11, rnd(1, 2.2), rnd(1, 2), [0.8, 0.76, 0.78], 0, -0.2, 0.7, 0.7); } this.burst(x, y, z, 5, 6, 0.5, 0.6, HOT, 2.6, 4); break;
      case "boing": this.burst(x, y, z, 14, 6, 0.6, 0.35, rgb("#62f092"), 0.8); break;
      case "idea": this.burst(x, y, z, 26, 5, 1, 0.34, rgb("#ffe27a"), 2.4, 4); break;
      case "feathers": this.burst(x, y + 1, z, 30, 4, 2, 0.4, WHITE, 0, 1.4); break;
      case "fanfare": for (let k = 0; k < 70 * n; k++) this.puff(x + rnd(-5, 5), y + rnd(-2, 3), z + rnd(-5, 5), rnd(-4, 4), rnd(4, 11), rnd(-4, 4), rnd(1.4, 2.6), 0.42, pick([rgb("#ff6f91"), rgb("#ffd23f"), rgb("#62d0ff"), rgb("#7ee07a")]), 0.5, 8); break;
      case "bigboom": this.burst(x, y, z, 90, 22, 1.4, 1.2, HOT, 2.6, 16); this.billow(x, y + 3, z, 70, 7, 2.3, 0.26, 6); light.add(clamp(x, 0, W - 1), clamp(y, 0, H - 1), clamp(z, 0, D - 1), 40, 24, 9); break;
      case "nuke": for (let k = 0; k < 380; k++) { const a = Math.random() * TAU, r = rnd(0, 12); this.puff(x + Math.cos(a) * r, y + rnd(0, 6), z + Math.sin(a) * r, Math.cos(a) * rnd(1, 7), rnd(8, 34), Math.sin(a) * rnd(1, 7), rnd(1.2, 3), rnd(1.4, 3.4), pick(HOT), 2.4, 2, 0.4); } this.billow(x, y + 5, z, 260, 15, 3, 0.3, 5); this.billow(x, y + 17, z, 380, 19, 3.8, 0.34, 11); light.add(clamp(x, 0, W - 1), clamp(y + 6, 0, H - 1), clamp(z, 0, D - 1), 200, 130, 60); break;
      case "firework": {
        const hue = n, f = (o: number) => [Math.max(0.05, Math.cos((hue + o) * TAU) * 0.5 + 0.5), Math.max(0.05, Math.cos((hue + o + 0.33) * TAU) * 0.5 + 0.5), Math.max(0.05, Math.cos((hue + o + 0.66) * TAU) * 0.5 + 0.5)], c1 = f(0), c2 = f(0.18), kind = irnd(3);
        for (let k = 0; k < 190; k++) { const u = Math.random() * 2 - 1, a = Math.random() * TAU, r = Math.sqrt(1 - u * u), q = kind === 0 ? rnd(15, 18) : kind === 1 ? (k % 2 ? 17 : 9) : rnd(5, 19); this.puff(x, y, z, Math.cos(a) * r * q, u * q, Math.sin(a) * r * q, rnd(1.4, 2.5), rnd(0.45, 0.8), k % 2 ? c1 : c2, 4, 4.5); }
        light.add(clamp(x, 0, W - 1), clamp(y, 0, H - 1), clamp(z, 0, D - 1), c1[0] * 30, c1[1] * 30, c1[2] * 30); break;
      }
      case "store": this.burst(x, y + 3, z, 6, 3, 0.6, 0.3, rgb("#ffe27a"), 1); break;
      case "reap": this.burst(x, y, z, 5, 3, 0.7, 0.3, rgb("#f6cf52")); break;
      case "pluck": this.burst(x, y, z, 5, 3, 0.6, 0.3, rgb("#f0435a")); break;
      case "star": this.burst(x, y, z, 40, 8, 1.4, 0.45, rgb("#ffe27a"), 3, 5); break;
      case "yelp": case "peck": case "munch": this.burst(x, y + 2, z, 3, 2, 0.4, 0.2, rgb("#ffe9c4")); break;
    }
  }
  /* and what the world's own events look like */
  event(e: { t: string; x: number; y: number; z: number; n: number; mat: number }, light: LightBox) {
    const { x, y, z } = e;
    switch (e.t) {
      case "boom": this.burst(x, y, z, Math.min(110, 20 + e.n * 8), 7 + e.n * 1.5, 0.9, 0.4 + e.n * 0.07, HOT, 2.6, 12); this.billow(x, y + 1, z, Math.min(230, 14 + e.n * 14), 1.5 + e.n * 0.62, Math.min(2.6, 1 + e.n * 0.1), 0.3, 3.2); light.add(x, clamp(y, 0, H - 1), z, 14 + e.n * 3, 8 + e.n * 1.6, 3 + e.n * 0.5); break;
      case "steam": case "obsidian": case "sizzle": if (Math.random() < 0.32) this.smoke(x, y + 0.6, z, 1, 1, [0.86, 0.9, 0.96], 4); break;
      case "douse": if (Math.random() < 0.4) this.smoke(x, y, z, 1, 1, [0.7, 0.72, 0.78], 3); break;
      case "ignite": this.burst(x, y, z, 3, 4, 0.5, 0.25, HOT, 2.4, -2); break;
      case "burntdown": if (Math.random() < 0.3) this.smoke(x, y, z, 2, 1.2, [0.16, 0.15, 0.18], 3.4); break;
      case "bloom": case "moss": this.burst(x, y + 0.5, z, 6, 2.4, 0.8, 0.26, e.t === "moss" ? rgb("#62f092") : [rgb("#ff9ab8"), rgb("#ffd23f")], 0.5, 3); break;
      case "tree": this.burst(x, y + 1, z, 16, 4, 1, 0.34, [rgb("#8ccc55"), rgb("#ffe27a")], 0.7, 4); break;
      case "glass": if (Math.random() < 0.4) this.burst(x, y + 0.5, z, 2, 2, 0.5, 0.22, rgb("#d6ffff"), 1.4); break;
      case "acid": if (Math.random() < 0.5) this.smoke(x, y + 0.4, z, 1, 0.8, [0.5, 0.75, 0.2], 2); break;
      case "pop": this.burst(x, y + 1, z, 16, 10, 0.8, 0.35, [rgb("#bff4ff"), rgb("#4fe0a0")], 0.8, 14); break;
      case "thermite": this.burst(x, y + 0.5, z, 3, 12, 0.6, 0.24, [rgb("#ffffff"), rgb("#ffe9a0")], 4, 16); break;
      case "gasflash": this.burst(x, y, z, 2, 5, 0.4, 0.7, HOT, 2.6, -3); break;
      case "puff": this.puff(x, y, z, rnd(-1, 1), rnd(-0.5, 1), rnd(-1, 1), rnd(1.2, 3), 0.75, rgb(DEF[e.mat]?.cols[0] ?? "#88aa66"), 0, 3.5); break;
      case "splash": if (Math.random() < 0.35) this.burst(x, y + 1, z, 3, 3.5, 0.5, 0.26, e.mat === M.WATER ? [0.6, 0.85, 1] : rgb(DEF[e.mat].cols[0]), 0.2); break;
      case "foam": this.burst(x, y + 0.5, z, 5, 2, 1.2, 0.4, WHITE, 0.2, 1); break;
      case "melt": if (Math.random() < 0.3) this.burst(x, y + 0.5, z, 2, 1.6, 0.5, 0.2, [0.7, 0.9, 1], 0.3); break;
      case "zap": this.burst(x, y, z, 34, 14, 0.7, 0.34, [rgb("#ffffff"), rgb("#bcd4ff")], 4, 14); break;
    }
  }
  body(b: Body) { return b; }
}
function turnBack(s: Site): [number, number] { const w = s.rot & 1 ? s.d : s.w, d = s.rot & 1 ? s.w : s.d, x = 1.5, z = 1.5; const [a, b] = s.rot === 0 ? [x, z] : s.rot === 1 ? [z, w - x] : s.rot === 2 ? [w - x, d - z] : [d - z, x]; return [s.x + a, s.z + b]; }
