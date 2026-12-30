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
  private windows = 1;
  private windowChunks = new Set<number>();
  private queue = new Uint32Array(LN);
  private queued = new Uint8Array(LN);
  private changed = new Uint32Array(LN);
  private count = 0;
  private dirty = false;
  constructor() {
    this.tex = new THREE.Data3DTexture(this.data, LX, LZ, LY);
    this.tex.format = THREE.RGBAFormat; this.tex.type = THREE.HalfFloatType;
    this.tex.minFilter = this.tex.magFilter = THREE.LinearFilter;
    this.tex.wrapS = this.tex.wrapT = this.tex.wrapR = THREE.ClampToEdgeWrapping;
    this.reset(false);
  }
  reset(night: boolean) {
    this.windows = night ? 1 : 0.15; this.windowChunks.clear();
    this.cur.fill(0); this.extra.fill(0); this.emit.fill(0); this.block.fill(1);
    this.data.fill(0); this.dirty = true;
    this.queued.fill(0); this.count = 0;
    /* Skylight enters through the open top. Everything else is woken by
       scanning the new valley or by light reaching it from a neighbour. */
    for (let l = LN - YS; l < LN; l++) this.wake(l);
  }
  private wake(l: number) {
    if (this.queued[l]) return;
    this.queued[l] = 1; this.queue[this.count++] = l;
  }
  setNight(w: World, night: boolean) {
    const level = night ? 1 : 0.15;
    if (this.windows === level) return;
    this.windows = level;
    for (const c of this.windowChunks) this.scan(w, c);
  }
  /* what a chunk gives out and shuts in, read again when it changes */
  scan(w: World, c: number) {
    const cx = c % CX, cz = ((c / CX) | 0) % CZ, cy = (c / (CX * CZ)) | 0, m = w.m;
    let hasWindow = false;
    for (let qy = 0; qy < PER; qy++) for (let qz = 0; qz < PER; qz++) for (let qx = 0; qx < PER; qx++) {
      let r = 0, g = 0, b = 0, solid = 0;
      const X = cx * C + qx * Q, Y = cy * C + qy * Q, Z = cz * C + qz * Q;
      for (let y = 0; y < Q; y++) for (let z = 0; z < Q; z++) {
        let i = at(X, Y + y, Z + z);
        for (let x = 0; x < Q; x++, i++) {
          const k = m[i];
          if (k === 0) continue;
          if (OPAQUE[k]) solid++;
          if (GLOWS[k]) {
            if (k === M.WINDOW) hasWindow = true;
            const f = k === M.WINDOW ? this.windows : 1;
            r += GR[k] * f; g += GG[k] * f; b += GB[k] * f;
          }
        }
      }
      const l = ((cy * PER + qy) * LZ + cz * PER + qz) * LX + cx * PER + qx;
      /* a whole lake of lava is not eighty times as bright as a spoonful */
      const s = Math.max(r, g, b), k = s > 0 ? (2.6 * s / (s + 4)) / s : 0;
      const i = l * 3, e = this.emit, R = e[i], G = e[i + 1], B = e[i + 2], open = this.block[l];
      e[i] = r * k; e[i + 1] = g * k; e[i + 2] = b * k;
      this.block[l] = Math.max(0, 1 - solid / 40);
      if (R !== e[i] || G !== e[i + 1] || B !== e[i + 2] || open !== this.block[l]) this.wake(l);
    }
    if (hasWindow) this.windowChunks.add(c); else this.windowChunks.delete(c);
  }
  scanAll(w: World) { for (let c = 0; c < NCH; c++) this.scan(w, c); }
  /* a light that moves about: a lantern in the hand, a rocket, a flash */
  add(x: number, y: number, z: number, r: number, g: number, b: number) {
    const X = (x / Q) | 0, Y = (y / Q) | 0, Z = (z / Q) | 0;
    if (X < 0 || Y < 0 || Z < 0 || X >= LX || Y >= LY || Z >= LZ) return;
    const l = (Y * LZ + Z) * LX + X, i = l * 3;
    this.extra[i] += r; this.extra[i + 1] += g; this.extra[i + 2] += b;
    this.wake(l);
  }
  spread() {
    if (!this.count) return;
    const { cur, nxt, emit, extra, block, changed } = this;
    let n = 0;
    /* Read the old field throughout the pass, even across a chunk edge. */
    for (let j = 0; j < this.count; j++) {
      const l = this.queue[j], x = l % LX, z = ((l / LX) | 0) % LZ, y = (l / YS) | 0;
      this.queued[l] = 0;
      const b = block[l], o = l * 4;
      const xm = x > 0 ? o - 4 : o, xp = x < LX - 1 ? o + 4 : o, zm = z > 0 ? o - LX * 4 : o, zp = z < LZ - 1 ? o + LX * 4 : o;
      const ym = y > 0 ? o - YS * 4 : o, yp = y < LY - 1 ? o + YS * 4 : -1, up = yp < 0 ? o : yp;
      const k = (0.1 + 0.9 * b) * 0.151;
      for (let c = 0; c < 3; c++)
        nxt[o + c] = (cur[xm + c] + cur[xp + c] + cur[zm + c] + cur[zp + c] + cur[ym + c] + cur[up + c]) * k + emit[l * 3 + c] + extra[l * 3 + c];
      const above = yp < 0 ? 1 : cur[yp + 3];
      const side = (cur[xm + 3] + cur[xp + 3] + cur[zm + 3] + cur[zp + 3]) * 0.25;
      nxt[o + 3] = b * Math.max(above * (0.35 + 0.65 * b), 0.62 * above + 0.36 * side) + (1 - b) * 0.25 * above;
      /* Stop diffusion below a small fraction of a colour level. A pulse
         always needs a second pass without the temporary source. */
      const i = l * 3;
      if (extra[i] || extra[i + 1] || extra[i + 2]) extra[i] = extra[i + 1] = extra[i + 2] = 0;
      else if (Math.abs(nxt[o] - cur[o]) < 0.00005 && Math.abs(nxt[o + 1] - cur[o + 1]) < 0.00005 &&
               Math.abs(nxt[o + 2] - cur[o + 2]) < 0.00005 && Math.abs(nxt[o + 3] - cur[o + 3]) < 0.00005) continue;
      changed[n++] = l;
    }
    this.count = 0;
    for (let j = 0; j < n; j++) {
      const l = changed[j], x = l % LX, z = ((l / LX) | 0) % LZ;
      for (let i = l * 4; i < l * 4 + 4; i++) {
        cur[i] = nxt[i];
        const half = THREE.DataUtils.toHalfFloat(Math.min(40, cur[i]));
        if (this.data[i] !== half) { this.data[i] = half; this.dirty = true; }
      }
      this.wake(l);
      if (x > 0) this.wake(l - 1);
      if (x < LX - 1) this.wake(l + 1);
      if (z > 0) this.wake(l - LX);
      if (z < LZ - 1) this.wake(l + LX);
      if (l >= YS) this.wake(l - YS);
      if (l < LN - YS) this.wake(l + YS);
    }
  }
  upload() {
    if (!this.dirty) return;
    this.dirty = false;
    this.tex.needsUpdate = true;
  }
}
