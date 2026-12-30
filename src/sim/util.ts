/* small maths, a seeded generator for the land, and value noise. Nothing here knows about the game. */

export const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const irnd = (n: number) => (Math.random() * n) | 0;
export const rnd = (a: number, b: number) => a + Math.random() * (b - a);
export const pick = <T>(a: readonly T[]): T => a[(Math.random() * a.length) | 0];
export const smooth = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
export const TAU = Math.PI * 2;

export function mulberry(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash(h: number) {
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function noiseRow(x0: number, x1: number, yz: number, u: number) {
  return lerp(hash(x0 ^ yz), hash(x1 ^ yz), u);
}
const fade = (t: number) => t * t * (3 - 2 * t);

export function noise3(x: number, y: number, z: number, s = 0) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  const u = fade(x - xi), v = fade(y - yi), w = fade(z - zi);
  /* The eight corners share the same two coordinates on each axis.
     Mix each once, keeping the interpolation order for existing seeds. */
  const seed = Math.imul(s, 1274126177);
  const x0 = Math.imul(xi, 374761393) ^ seed, x1 = Math.imul(xi + 1, 374761393) ^ seed;
  const z0 = Math.imul(zi, 2147483647), z1 = Math.imul(zi + 1, 2147483647);
  const y0 = Math.imul(yi, 668265263);
  const front = noiseRow(x0, x1, y0 ^ z0, u), back = noiseRow(x0, x1, y0 ^ z1, u);
  if (v === 0) return lerp(front, back, w); // noise2 only uses the lower plane
  const y1 = Math.imul(yi + 1, 668265263);
  return lerp(
    lerp(front, noiseRow(x0, x1, y1 ^ z0, u), v),
    lerp(back, noiseRow(x0, x1, y1 ^ z1, u), v), w);
}
export const noise2 = (x: number, z: number, s = 0) => noise3(x, 0, z, s);
export function fbm2(x: number, z: number, s = 0, oct = 4) {
  let a = 0, f = 1, g = 0.5, n = 0;
  for (let i = 0; i < oct; i++) { a += noise2(x * f, z * f, s + i * 17) * g; n += g; f *= 2; g *= 0.5; }
  return a / n;
}
