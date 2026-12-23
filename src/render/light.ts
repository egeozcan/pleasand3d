/* light that is not the sun: a coarse box of light (one cell to 4x4x4 voxels) that glowing things feed and that spreads
   a little further every frame. alpha is how much open sky a place can see, so it is dim under a roof and dark in a cave. */
import * as THREE from "three";
import { W, D, H, C, CX, CZ, at, World, NCH } from "../sim/world.ts";
import { DEF, GLOWS, M, OPAQUE } from "../sim/mats.ts";

const Q = 4, LX = W / Q, LZ = D / Q, LY = H / Q, LN = LX * LY * LZ, YS = LX * LZ, PER = C / Q;
const GR = Float32Array.from(DEF, d => d.glow?.[0] ?? 0), GG = Float32Array.from(DEF, d => d.glow?.[1] ?? 0), GB = Float32Array.from(DEF, d => d.glow?.[2] ?? 0);

export class LightBox {
  cur = new Float32Array(LN * 4); nxt = new Float32Array(LN * 4);
  emit = new Float32Array(LN * 3); extra = new Float32Array(LN * 3); block = new Float32Array(LN).fill(1);
  data = new Uint16Array(LN * 4);
  tex: THREE.Data3DTexture;
  windows = 1;
  constructor() {
    this.tex = new THREE.Data3DTexture(this.data, LX, LZ, LY);
    this.tex.format = THREE.RGBAFormat; this.tex.type = THREE.HalfFloatType;
    this.tex.minFilter = this.tex.magFilter = THREE.LinearFilter;
    this.tex.wrapS = this.tex.wrapT = this.tex.wrapR = THREE.ClampToEdgeWrapping;
    this.tex.needsUpdate = true;
  }
  /* what a chunk gives out and shuts in, read again when it changes */
  scan(w: World, c: number) {
    const cx = c % CX, cz = ((c / CX) | 0) % CZ, cy = (c / (CX * CZ)) | 0, m = w.m;
    for (let qy = 0; qy < PER; qy++) for (let qz = 0; qz < PER; qz++) for (let qx = 0; qx < PER; qx++) {
      let r = 0, g = 0, b = 0, solid = 0;
      const X = cx * C + qx * Q, Y = cy * C + qy * Q, Z = cz * C + qz * Q;
      for (let y = 0; y < Q; y++) for (let z = 0; z < Q; z++) {
        let i = at(X, Y + y, Z + z);
        for (let x = 0; x < Q; x++, i++) {
          const k = m[i];
          if (k === 0) continue;
          if (OPAQUE[k]) solid++;
          if (GLOWS[k]) { const f = k === M.WINDOW ? this.windows : 1; r += GR[k] * f; g += GG[k] * f; b += GB[k] * f; }
        }
      }
      const l = ((cy * PER + qy) * LZ + cz * PER + qz) * LX + cx * PER + qx;
      /* a whole lake of lava is not eighty times as bright as a spoonful */
      const s = Math.max(r, g, b), k = s > 0 ? (2.6 * s / (s + 4)) / s : 0;
      this.emit[l * 3] = r * k; this.emit[l * 3 + 1] = g * k; this.emit[l * 3 + 2] = b * k;
      this.block[l] = Math.max(0, 1 - solid / 40);
    }
  }
  scanAll(w: World) { for (let c = 0; c < NCH; c++) this.scan(w, c); }
  /* a light that moves about: a lantern in the hand, a rocket, a flash */
  add(x: number, y: number, z: number, r: number, g: number, b: number) {
    const X = (x / Q) | 0, Y = (y / Q) | 0, Z = (z / Q) | 0;
    if (X < 0 || Y < 0 || Z < 0 || X >= LX || Y >= LY || Z >= LZ) return;
    const l = ((Y * LZ + Z) * LX + X) * 3;
    this.extra[l] += r; this.extra[l + 1] += g; this.extra[l + 2] += b;
  }
  spread() {
    const { cur, nxt, emit, extra, block } = this;
    for (let y = 0, l = 0; y < LY; y++) for (let z = 0; z < LZ; z++) for (let x = 0; x < LX; x++, l++) {
      const b = block[l], o = l * 4;
      const xm = x > 0 ? o - 4 : o, xp = x < LX - 1 ? o + 4 : o, zm = z > 0 ? o - LX * 4 : o, zp = z < LZ - 1 ? o + LX * 4 : o;
      const ym = y > 0 ? o - YS * 4 : o, yp = y < LY - 1 ? o + YS * 4 : -1, up = yp < 0 ? o : yp;
      const k = (0.1 + 0.9 * b) * 0.151;
      for (let c = 0; c < 3; c++)
        nxt[o + c] = (cur[xm + c] + cur[xp + c] + cur[zm + c] + cur[zp + c] + cur[ym + c] + cur[up + c]) * k + emit[l * 3 + c] + extra[l * 3 + c];
      const above = yp < 0 ? 1 : cur[yp + 3];
      const side = (cur[xm + 3] + cur[xp + 3] + cur[zm + 3] + cur[zp + 3]) * 0.25;
      nxt[o + 3] = b * Math.max(above * (0.35 + 0.65 * b), 0.62 * above + 0.36 * side) + (1 - b) * 0.25 * above;
    }
    this.cur = nxt; this.nxt = cur;
    extra.fill(0);
  }
  upload() {
    const { cur, data } = this, h = THREE.DataUtils.toHalfFloat;
    for (let i = 0; i < data.length; i++) data[i] = h(cur[i] < 40 ? cur[i] : 40);
    this.tex.needsUpdate = true;
  }
}
