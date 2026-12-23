/* the hour: what colour everything is, and where the sun has got to. */
import * as THREE from "three";
import { clamp, smooth } from "../sim/util.ts";

/* hour, sky top / middle / low, sun, how strong, mist, how much night */
type Key = [number, string, string, string, string, number, string, number];
const KEYS: Key[] = [
  [0.00, "#0f1a4a", "#25397e", "#5868ae", "#93aaff", 0.85, "#2c3f80", 1.0],
  [0.17, "#121d50", "#2d4087", "#6a6cae", "#93aaff", 0.85, "#36488a", 1.0],
  [0.24, "#34489a", "#93789f", "#ffab80", "#ffb98a", 1.5, "#93809f", 0.35],
  [0.31, "#4a86d8", "#a9c4ee", "#ffdcb8", "#ffdcb4", 2.7, "#9fb6ea", 0.0],
  [0.42, "#2f86e6", "#74bcf6", "#d2effc", "#fff2de", 2.75, "#5fb0f0", 0.0],
  [0.60, "#4186dc", "#94c3f0", "#ffe9c4", "#ffeccc", 2.7, "#74b4ea", 0.0],
  [0.70, "#4a7ccc", "#c4b4c4", "#ffcf90", "#ffdcaa", 2.65, "#c3b0b4", 0.03],
  [0.77, "#3f5aa6", "#b48c96", "#ffb068", "#ffc88e", 2.2, "#9c8498", 0.22],
  [0.84, "#25367e", "#6a5a92", "#ec8e6c", "#ffb48e", 1.3, "#5c5890", 0.62],
  [0.90, "#141f54", "#2f3f86", "#8a6496", "#93aaff", 0.8, "#36468a", 1.0],
  [1.00, "#0f1a4a", "#25397e", "#5868ae", "#93aaff", 0.85, "#2c3f80", 1.0],
];
const A = new THREE.Color(), B = new THREE.Color();
const mixTo = (v: THREE.Vector3, a: string, b: string, t: number, k = 1) => { A.set(a); B.set(b); A.lerp(B, t); v.set(A.r * k, A.g * k, A.b * k); };

export interface Hour { night: number; sunUp: number; }
export function setHour(h: number, u: Record<string, THREE.IUniform>, gloom: number, winter: number): Hour {
  h = ((h % 1) + 1) % 1;
  let k = 0; while (k < KEYS.length - 2 && h > KEYS[k + 1][0]) k++;
  const a = KEYS[k], b = KEYS[k + 1], t = clamp((h - a[0]) / (b[0] - a[0]), 0, 1);
  mixTo(u.uSkyTop.value, a[1], b[1], t); mixTo(u.uSkyMid.value, a[2], b[2], t); mixTo(u.uSkyLow.value, a[3], b[3], t);
  mixTo(u.uSunCol.value, a[4], b[4], t, a[5] + (b[5] - a[5]) * t); mixTo(u.uMist.value, a[6], b[6], t);
  const night = a[7] + (b[7] - a[7]) * t;
  u.uNight.value = night;
  /* cloud over: everything towards a soft slate */
  if (gloom > 0) {
    const g = gloom * 0.62;
    for (const n of ["uSkyTop", "uSkyMid", "uSkyLow", "uMist"]) { const v = u[n].value as THREE.Vector3, l = v.x * 0.3 + v.y * 0.5 + v.z * 0.2; v.lerp(new THREE.Vector3(l * 0.72, l * 0.8, l * 0.98), g); }
    (u.uSunCol.value as THREE.Vector3).multiplyScalar(1 - gloom * 0.65);
  }
  if (winter > 0) { (u.uSunCol.value as THREE.Vector3).multiply(new THREE.Vector3(1 - winter * 0.27, 1 - winter * 0.23, 1 - winter * 0.15)); }
  /* the sun goes over from the right-hand side to the left; the moon takes the same road at night. the light itself is
     never let down to the ground, or the whole valley would be one long shadow */
  const day = clamp((h - 0.2) / 0.64, 0, 1), sunny = night < 0.75;
  const ang = sunny ? day : ((h + 1 - 0.86) % 1) / 0.36;
  const az = 0.55 - ang * 2.5, el = Math.max(sunny ? 0.34 : 0.55, Math.sin(clamp(ang, 0, 1) * Math.PI) * 1.02);
  (u.uSun.value as THREE.Vector3).set(Math.cos(el) * Math.cos(az), Math.sin(el), Math.cos(el) * Math.sin(az) * -0.9 ).normalize();
  /* where the sun and moon are seen to be: low, behind the mountains */
  const ma = -1.95 + (((h + 1 - 0.8) % 1) / 0.45) * 0.9;
  (u.uMoon.value as THREE.Vector3).set(Math.cos(ma), 0.16 + 0.12 * Math.sin(clamp(((h + 1 - 0.8) % 1) / 0.45, 0, 1) * Math.PI), Math.sin(ma)).normalize();
  return { night, sunUp: smooth(0.2, 0.3, h) * (1 - smooth(0.78, 0.86, h)) };
}
