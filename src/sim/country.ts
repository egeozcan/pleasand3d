/* Beyond the old valley. Keep coordinates relative to its north-west corner, so
   the same seed still has the same spring, goat, ore veins and walks to work. */
import { CORE } from "./world.ts";
import { lerp, mulberry, noise2, smooth } from "./util.ts";

export function country(seed: number, look: number) {
  const dunes = look === 1, sea = look === 2, moor = look === 3;
  const roll = mulberry(seed ^ 0x5319), drift = () => Math.round(roll() * 12 - 6);
  const [x0, z0] = [[40, 188], [188, 151], [188, 55], [-43, 74]][look];
  const X = x0 + drift(), Z = z0 + drift();
  const landmark: [number, number] = [X, Z];
  const isles = [[-29, 10, 10], [0, 0, 14], [23, -15, 8], [12, -38, 9], [-13, -51, 10]];

  /* A ragged coastline, high on the northern side, falls away into quite
     different country. The outer slopes meet the old land over a broad skirt. */
  function extend(x: number, z: number, h: number, rock: number, sand: number, n: number, fine: number) {
    const beyond = Math.max(-x, -z, x - CORE + 1, z - CORE + 1);
    const blend = smooth(0, 23 + 16 * (n - 0.5), beyond);
    const broad = noise2(x / 52, z / 48, seed + 118);
    const bend = (broad - 0.5) * 32 + (n - 0.5) * 12;
    const ridge = smooth(44, 3, Math.abs(z + 53 + Math.sin(x / 35) * 12 + bend));
    const hills = Math.max(ridge, smooth(0.58, 0.96, broad) * 0.75);
    let y = 22 + (n - 0.5) * (moor ? 19 : 10) + 2 * (fine - 0.5);
    let stone = 0, beach = 0;
    const dx = x - X, dz = z - Z, d = Math.hypot(dx, dz);

    if (sea) {
      /* One big headland and scattered skerries. The chain is close enough
         for short bridges but there is deep water between each pair. */
      const coast = Math.max(x - 50, z - 92, -x - 37, -z - 52) + bend;
      const shoal = smooth(0.51, 0.8, 0.45 * broad + 0.55 * n);
      y = lerp(y + 17 * hills, 8 + n * 6 + shoal * 21, smooth(-18, 19, coast));
      if (d < 85) {
        y = lerp(y, 10 + fine * 2, smooth(85, 60, d));
        for (const [a, b, r] of isles) {
          const q = Math.hypot(dx - a, dz - b) + (fine - 0.5) * 4;
          y = Math.max(y, 10 + 15 * smooth(r + 6, 1, q));
        }
      }
      stone = smooth(24, 33, y) * 0.9;
      beach = smooth(21, 18, y);
    } else if (dunes) {
      const wind = Math.sin(z * 0.31 + x * 0.076 + n * 6);
      y = 23 + (n - 0.5) * 7 + wind * 2.8;
      const mesa = smooth(0.52, 0.73, broad + (fine - 0.5) * 0.18) * smooth(24, 52, d);
      y += (14 + n * 10) * Math.max(mesa, ridge * 0.75);
      stone = Math.max(mesa, ridge) * 0.85;
      beach = 1.2;
      /* A spring-fed basin under the span, with two firm banks for its feet. */
      if (d < 36) {
        const pool = Math.hypot(dx * 1.2, dz * 0.7) + (fine - 0.5) * 5;
        y = lerp(y, 22 - 10 * smooth(16, 5, pool), smooth(36, 21, d));
        beach = 1.2 * smooth(19, 24, pool); stone = 0;
      }
    } else {
      const height = hills * (moor ? 27 : 21) * (0.7 + n * 0.55);
      y += Math.floor(height * 0.5) * 2;
      stone = smooth(8, 19, height);
      /* A long, winding arm of water. In the south it curls round the grove. */
      const stream = Math.abs(x + 33 + Math.sin(z / 33) * 14 + bend * 0.65);
      const bendLake = Math.abs(Math.hypot(dx - 5, (dz + 8) * 1.3) - 36 + (n - 0.5) * 12);
      const water = moor ? smooth(0.36, 0.18, broad + (n - 0.5) * 0.3) :
        Math.max(smooth(16, 4, stream), smooth(15, 4, bendLake) * smooth(-25, 4, dz - dx * 0.3));
      y = lerp(y, 12 + fine * 3, water); stone *= 1 - water;
      beach = smooth(21, 18, y);
      const level = smooth(moor ? 40 : 25, moor ? 17 : 12, d);
      y = lerp(y, moor ? 34 : 22, level);
      stone *= 1 - level; beach *= 1 - level;
    }
    return [lerp(h, y, blend), lerp(rock, stone, blend), lerp(sand, beach, blend)];
  }
  return { dunes, sea, moor, landmark, isles, extend };
}
