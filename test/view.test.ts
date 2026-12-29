import { test } from "node:test";
import assert from "node:assert/strict";
import { PerspectiveCamera, Vector3 } from "three";
import { CLOSE, deltaAngle, FAR, groundOffset, lowPitch, viewOf } from "../src/ui/view.ts";
import { D, W } from "../src/sim/world.ts";

test("the cursor's ground point stays put through a change in distance, bearing and inclination", () => {
  for (const aspect of [320 / 730, 1, 16 / 9, 2.4]) {
    const cam = new PerspectiveCamera(36, aspect, 1, 1600), point = new Vector3(134.7, 37, 89.2);
    for (const [yaw, pitch, distance] of [[0, 0.22, 38], [2, 0.89, 72], [-3, 1.23, FAR]]) {
      const px = -0.3, py = 0.15, tan = Math.tan(cam.fov * Math.PI / 360);
      const q = groundOffset(px * tan * aspect, py * tan, 4, yaw, pitch, distance)!;
      const focus = new Vector3(point.x - q.x, point.y + 4, point.z - q.z);
      cam.position.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)).multiplyScalar(distance).add(focus);
      cam.lookAt(focus); cam.updateMatrixWorld();
      const p = point.clone().project(cam);
      assert.ok(Math.hypot(p.x - px, p.y - py) < 1e-6);
    }
  }
  assert.equal(groundOffset(0, 0.31, 0, 0, 0.15, 50), null);
});

test("views restore safely, keep their bearing and turn north by the shortest arc", () => {
  const view = viewOf({ x: -18, z: 901, dist: 800, pitch: -1, yaw: Math.PI * 20 - 0.1 }, [50, 80]);
  assert.deepEqual([view.x, view.z, view.dist, view.pitch], [0.5, D - 0.5, FAR, lowPitch(FAR)]);
  assert.ok(Math.abs(view.yaw + 0.1) < 1e-6);
  assert.ok(deltaAngle(Math.PI + 0.01) < 0);
  assert.ok(deltaAngle(-Math.PI - 0.01) > 0);
  assert.ok(lowPitch(CLOSE) < 0.1 && lowPitch(FAR) > 0.8);
  assert.deepEqual(viewOf({ x: NaN, dist: Infinity }, [W / 2, D / 2]), { x: W / 2, z: D / 2, yaw: 0, dist: 78, pitch: 0.62 });
});
