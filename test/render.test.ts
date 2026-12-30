import { test } from "node:test";
import assert from "node:assert/strict";
import { Frustum, InterleavedBufferAttribute, Matrix4, MeshBasicMaterial } from "three";
import { FramePacer, pixelRatio } from "../src/render/budget.ts";
import { Scenery } from "../src/render/boxes.ts";
import { Voxels } from "../src/render/voxels.ts";
import { Engine } from "../src/render/engine.ts";
import { M } from "../src/sim/mats.ts";
import { at, C, CX, CZ, World } from "../src/sim/world.ts";
import { TPS } from "../src/game/valley.ts";

test("the frame cap keeps real time across refresh rates, including uneven multiples", () => {
  for (const refresh of [60, 90, 120, 144, 165]) for (const limit of [15, 30, 60]) {
    const pacer = new FramePacer();
    let frames = 0, elapsed = 0;
    for (let k = 0; k < refresh * 10; k++) {
      const dt = pacer.step(Math.round(k * 10000 / refresh) / 10, limit);
      if (dt) { frames++; elapsed += dt; }
    }
    assert.ok(Math.abs(frames - limit * 10) <= 1, `${frames} frames in 10 seconds at ${refresh} Hz, limit ${limit}`);
    assert.ok(Math.abs(elapsed - 10) <= 1 / limit + 0.001);
    if (limit === 30) assert.ok(Math.abs(elapsed * TPS - 300) <= 1);
  }
});

test("a stall never triggers a burst of catch-up renders, sleeping time is discarded", () => {
  const pacer = new FramePacer();
  assert.ok(pacer.step(100, 30));
  assert.equal(pacer.step(108, 30), 0);
  assert.equal(pacer.step(900, 30), 0.4);
  assert.equal(pacer.step(910, 30), 0);
  pacer.reset();
  assert.ok(pacer.step(60000, 30) < 1 / TPS);
  assert.equal(pacer.step(60008, 30), 0);
  assert.ok(pacer.step(60033.3, 30) > 0.03);
});

test("the scene has a pixel budget on large and high-density displays", () => {
  for (const [w, h] of [[1440, 900], [1920, 1080], [3840, 2160], [810, 1440]]) {
    assert.ok(w * h * pixelRatio("medium", w, h, 2) ** 2 <= 1_500_001);
    assert.ok(w * h * pixelRatio("low", w, h, 3) ** 2 <= 750_001);
  }
  assert.equal(pixelRatio("medium", 1280, 720, 1), 1);
  assert.equal(pixelRatio("high", 1440, 900, 2), 2);
});

test("the hills outside the view don't go to the GPU, and stationary scenery isn't uploaded again", () => {
  const b = new Scenery(new MeshBasicMaterial(), 12);
  b.begin();
  b.box(-2, 0, 0, 3, 1, 1, 1, 1, 1);
  b.group();
  b.box(20, 0, 0, 1, 1, 1, 1, 1, 1);
  b.box(28, 0, 0, 1, 1, 1, 1, 1, 1);
  b.group(); b.end();
  const view = (x: number) => new Frustum().setFromProjectionMatrix(new Matrix4().makeTranslation(-x, 0, 0));
  b.cull(view(0));
  assert.equal(b.n, 1, "an edge of the first hill is visible");
  const attr = b.geo.getAttribute("m0") as InterleavedBufferAttribute;
  assert.equal(attr.getW(0), -2);
  const version = attr.data.version;
  b.cull(view(-1));
  assert.equal(attr.data.version, version);
  b.cull(view(20));
  assert.equal(b.n, 2);
  assert.equal(attr.getW(0), 20);
  b.cull(view(6));
  assert.equal(b.mesh.visible, false);
  b.cull(view(0));
  assert.equal(attr.getW(0), -2);
});

test("water crossing chunk edges updates both surfaces without rebuilding the land or lights", () => {
  const w = new World(), vox = new Voxels({}), scans: number[] = [];
  const engine = Object.assign(Object.create(Engine.prototype), { vox, light: { scan: (_: World, c: number) => scans.push(c) } });
  const flush = () => { scans.length = 0; engine.remesh(w, vox.origins[0], Infinity); };
  w.dirty.fill(0);
  w.set(C - 2, 1, 1, M.STONE);
  w.set(C, 1, 1, M.WATER);
  flush();
  const land = vox.solid[0].attr!, version = land.version;
  assert.equal(vox.clear[1].n, 6);
  w.set(C - 1, 1, 1, M.WATER);
  flush();
  assert.equal(vox.clear[1].n, 5);
  assert.equal(vox.clear[0].n, 4);
  assert.equal(land.version, version);
  assert.deepEqual(scans, []);
  w.set(C - 1, 1, 1, M.EMPTY);
  flush();
  assert.equal(vox.clear[0].n, 0);
  assert.equal(vox.clear[1].n, 6);
  assert.equal(land.version, version);
  assert.deepEqual(scans, []);

  // A solid change wins over water edits in either order, including neighbours.
  w.set(C - 1, C - 1, C - 1, M.WATER);
  w.set(C - 1, C - 1, C - 1, M.ICE);
  w.set(C - 1, C - 1, C - 2, M.WATER);
  flush();
  assert.deepEqual(scans, [0, 1, CX, CX * CZ]);
  assert.ok(land.version > version);
  w.set(C - 1, 1, 1, M.WATER);
  w.set(C - 2, 1, 1, M.LAMP);
  flush();
  assert.deepEqual(scans, [0]);
  w.set(C - 1, 1, 1, M.OIL);
  flush();
  assert.deepEqual(scans, []);
  w.set(C - 1, 1, 1, M.ACID);
  flush();
  assert.deepEqual(scans, [0, 1], "glowing liquids need a lighting update");
});

test("cutaway roofs change exposed faces without leaking into the valley's height cache", () => {
  const w = new World(), vox = new Voxels({}), roof = at(3, C + 3, 5);
  w.set(3, 4, 5, M.STONE);
  w.set(3, C + 3, 5, M.STONE);
  w.set(3, C + 6, 5, M.WATER);
  vox.mesh(w, 0);
  const sky = () => vox.solid[0].geo.getAttribute("a1").getZ(0);
  assert.equal(sky(), 0, "a transparent surface above the roof doesn't obscure the roof itself");
  w.clear(at(3, C + 6, 5));
  vox.cut = new Set([roof]);
  vox.withoutLids(w, () => vox.mesh(w, 0));
  assert.equal(sky(), 255);
  assert.equal(w.top(3, 5), C + 3);
  assert.equal(w.ground(3, 5), C + 3);
  vox.cut = null;
  vox.mesh(w, 0);
  assert.equal(sky(), 0);
});

test("a water update also picks up changes to corner shade and overhead cover", () => {
  const w = new World(), vox = new Voxels({});
  const engine = Object.assign(Object.create(Engine.prototype), { vox, light: { scan() {} } });
  const flush = () => engine.remesh(w, vox.origins[0], Infinity);
  w.dirty.fill(0);
  w.set(C - 1, 5, C - 1, M.STONE);
  flush();
  const shade = () => vox.solid[0].geo.getAttribute("a1");
  assert.equal(shade().getX(0), 255);
  assert.equal(shade().getZ(0), 255);
  w.set(C, 5, C, M.STONE);
  flush();
  w.set(4, 4, 4, M.WATER);
  flush();
  assert.notEqual(shade().getX(0), 255);
  w.set(C - 1, 2 * C + 1, C - 1, M.STONE);
  flush();
  w.set(4, 4, 4, M.EMPTY);
  flush();
  assert.equal(shade().getZ(0), 0);
});
