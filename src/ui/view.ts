/* Camera geometry shared by wheel zoom, dragging and two-finger gestures.
   North is -Z. At yaw zero the camera is south of the point it looks at. */
import { clamp, smooth } from "../sim/util.ts";
import { D, W } from "../sim/world.ts";

export const CLOSE = 22, FAR = 400, HIGH = 1.45;
export const deltaAngle = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));
export const lowPitch = (distance: number) => 0.09 + 0.49 * smooth(50, 215, distance) + 0.27 * smooth(185, FAR, distance);
export const boundX = (x: number) => clamp(x, 0.5, W - 0.5);
export const boundZ = (z: number) => clamp(z, 0.5, D - 0.5);

export function viewOf(view: Record<string, number>, [x, z]: [number, number]) {
  const valid = (n: number, fallback: number) => Number.isFinite(n) ? n : fallback;
  const dist = clamp(valid(view.dist, 78), CLOSE, FAR);
  return {
    x: boundX(valid(view.x, x)), z: boundZ(valid(view.z, z)),
    yaw: deltaAngle(valid(view.yaw, 0)), pitch: clamp(valid(view.pitch, 0.62), lowPitch(dist), HIGH), dist,
  };
}

/* Intersection with a horizontal plane, relative to the camera's focus. u and
   v are image-plane offsets at unit depth. Stop at the horizon, where a few
   pixels would otherwise send the camera across the whole valley. */
export function groundOffset(u: number, v: number, height: number, yaw: number, pitch: number, dist: number) {
  const sin = Math.sin(pitch), cos = Math.cos(pitch), down = sin - v * cos;
  if (down < 0.025) return null;
  const depth = (height + dist * sin) / down;
  if (depth < 0 || depth > dist * 4) return null;
  const right = depth * u, back = dist * cos - depth * (cos + v * sin);
  const a = Math.sin(yaw), b = Math.cos(yaw);
  return { x: right * b + back * a, z: back * b - right * a };
}
