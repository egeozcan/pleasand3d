import test from "node:test";
import assert from "node:assert/strict";
import { World, at, W, D, H, YS } from "../src/sim/world.ts";
import { M } from "../src/sim/mats.ts";

const flat = (h = 10, mat: number = M.STONE) => { const w = new World(); for (let y = 0; y < h; y++) for (let z = 0; z < D; z++) for (let x = 0; x < W; x++) w.m[at(x, y, z)] = mat; return w; };
const count = (w: World, mat: number) => { let n = 0; for (const c of w.m) if (c === mat) n++; return n; };
const run = (w: World, n: number) => { for (let k = 0; k < n; k++) { w.step(); w.events.length = 0; } };

test("column heights follow edits and falling material, even with multiple floors", () => {
  const w = new World(), x = W - 1, z = 0;
  assert.equal(w.top(x, z), -1);
  assert.equal(w.ground(x, z), -1);
  w.set(x, 2, z, M.STONE);
  w.set(x, 10, z, M.STONE);
  w.set(x, 12, z, M.WATER);
  assert.equal(w.top(x, z), 12);
  assert.equal(w.ground(x, z), 10);
  assert.equal(w.ground(x, z, 9), 2);
  assert.equal(w.ground(x, z), 10);
  w.clear(at(x, 12, z));
  w.set(x, H - 1, z, M.SAND);
  assert.equal(w.top(x, z), H - 1);
  assert.equal(w.ground(x, z), H - 1);
  w.step();
  assert.equal(w.top(x, z), H - 3);
  assert.equal(w.ground(x, z), H - 3);
  assert.equal(w.top(0, 1), -1);
  assert.equal(w.ground(W, z), -1);
});

test("sleeping rows wake for an edit and for material falling in from another chunk", () => {
  const w = new World();
  w.set(7, 0, 7, M.STONE);
  w.set(7, 17, 7, M.STONE);
  run(w, 2);
  assert.ok(w.wake.every(n => !n));
  w.set(7, 17, 7, M.SAND);
  for (let y = 15; y > 0; y -= 2) {
    w.step();
    assert.equal(w.get(7, y, 7), M.SAND);
    assert.equal(w.top(7, 7), y);
  }
});

test("settled sand and water still find a diagonal opening across a chunk corner", t => {
  const random = t.mock.method(Math, "random", () => 0);
  for (const mat of [M.SAND, M.WATER]) {
    const w = new World(), i = at(15, 16, 15), gap = at(16, 15, 16);
    for (let x = 14; x <= 16; x++) for (let z = 14; z <= 16; z++) {
      w.set(x, 15, z, mat === M.SAND ? M.STONE : M.WATER);
      if (mat === M.WATER) w.set(x, 16, z, M.WATER, 60);
    }
    // Let just the centre take a turn, as if its neighbours just landed.
    w.stamp.fill(1);
    w.put(i, mat, 60);
    random.mock.resetCalls();
    w.step();
    const settledRolls = random.mock.callCount();
    assert.equal(w.active, 1);
    assert.equal(w.m[i], mat);
    assert.ok(w.wake.every(n => !n));

    // Sand can displace water. Water needs a clear path through the corner.
    const displaced = mat === M.SAND ? M.WATER : M.EMPTY;
    w.clear(gap + YS);
    w.put(gap, displaced);
    w.stamp.fill(2);
    w.put(i, mat, 60);
    random.mock.resetCalls();
    w.step();
    assert.equal(w.m[gap], mat);
    assert.equal(w.m[i], displaced);
    // Both turns roll for direction. Only sliding sand adds a slip roll.
    assert.equal(random.mock.callCount(), settledRolls + (mat === M.SAND ? 1 : 0));
  }
});

test("sand piles up, keeps its count and goes to sleep", () => {
  const w = flat();
  for (let k = 0; k < 300; k++) { w.throwBit(70.5, 40 + (k % 20), 70.5, 0, -0.2, 0, M.SAND); w.step(); }
  run(w, 300);
  assert.equal(count(w, M.SAND), 300);
  assert.ok(w.top(70, 70) > 12, "it is a heap");
  assert.ok(w.wake.every(v => v === 0), "nothing left awake");
});
test("water finds its level in a basin", () => {
  const w = flat(20);
  for (let y = 12; y < 20; y++) for (let z = 40; z < 60; z++) for (let x = 40; x < 60; x++) w.m[at(x, y, z)] = M.EMPTY;
  for (let k = 0; k < 1200; k++) { w.throwBit(45 + Math.random() * 10, 30, 45 + Math.random() * 10, 0, 0, 0, M.WATER); if (k % 4 === 0) w.step(); }
  run(w, 500);
  assert.ok(count(w, M.WATER) > 1150, `kept ${count(w, M.WATER)}`);
  let hi = 0, lo = 99;
  for (let z = 40; z < 60; z++) for (let x = 40; x < 60; x++) { const y = w.top(x, z); hi = Math.max(hi, y); lo = Math.min(lo, y); }
  assert.ok(hi - lo <= 1, `level to a voxel (${lo}..${hi})`);
  assert.ok(w.wake.reduce((a, b) => a + b, 0) === 0, "and still");
});
test("lava and water make stone; sand by lava makes glass", () => {
  const w = flat();
  for (let z = 50; z < 60; z++) for (let x = 50; x < 60; x++) { w.put(at(x, 9, z), M.EMPTY); w.put(at(x, 8, z), M.SAND); w.put(at(x, 9, z), M.LAVA); }
  let glass = 0;
  for (let k = 0; k < 300; k++) { w.step(); glass += w.events.filter(e => e.t === "glass").length; w.events.length = 0; }
  assert.ok(glass > 0);
  const lava = count(w, M.LAVA), stone = count(w, M.STONE);
  for (let k = 0; k < 200; k++) w.throwBit(50 + Math.random() * 10, 20, 50 + Math.random() * 10, 0, 0, 0, M.WATER);
  run(w, 100);
  assert.ok(count(w, M.LAVA) < lava && count(w, M.STONE) > stone);
});
test("a heap of gunpowder goes off and bedrock does not mind", () => {
  const w = flat(10); for (let z = 0; z < D; z++) for (let x = 0; x < W; x++) w.m[at(x, 0, z)] = M.BEDROCK;
  for (let y = 10; y < 14; y++) for (let z = 70; z < 75; z++) for (let x = 70; x < 75; x++) w.put(at(x, y, z), M.GUNPOWDER);
  for (let x = 70; x < 75; x++) w.put(at(x, 14, 72), M.FIRE, 40);
  let boom = 0;
  for (let k = 0; k < 90; k++) { w.step(); boom += w.events.filter(e => e.t === "boom").length; w.events.length = 0; }
  assert.ok(boom > 0); assert.ok(w.ground(72, 72) < 9, "a crater"); assert.equal(count(w, M.BEDROCK), W * D);
});
test("a watered seed grows a tree, and fire eats it", () => {
  const w = flat(10, M.TURF);
  w.put(at(70, 10, 70), M.SEED); w.put(at(71, 10, 70), M.WATER); w.put(at(69, 10, 70), M.WATER);
  for (let k = 0; k < 40 && !w.trees.length; k++) { w.put(at(71, 10, 70), M.WATER); run(w, 10); }
  assert.equal(w.trees.length, 1);
  run(w, 400);
  assert.ok(count(w, M.WOOD) > 5);
  /* a single spark may go out by itself, so hold the match to it, as a player does */
  for (let k = 0; k < 6; k++) { for (let y = 10; y < 14; y++) if (w.get(70, y, 70) === M.WOOD) { w.ignite(at(70, y, 70)); w.touch(at(70, y, 70)); } run(w, 60); }
  run(w, 1200);
  assert.ok(count(w, M.WOOD) < 3);
});
test("nothing ever leaves the box", () => {
  const w = flat(8);
  for (let k = 0; k < 500; k++) w.throwBit(1, 20, 1, -1, 0.2, -1, M.SAND);
  w.explode(2, 9, 2, 9); run(w, 200);
  for (let y = -1; y <= H; y++) assert.equal(w.m[(y + 1) * YS], M.VOID);
});
test("a big spill fits in a frame", () => {
  const w = flat(20, M.SAND);
  for (let k = 0; k < 4000; k++) w.put(at(40 + (k % 40), 30 + ((k / 1600) | 0), 40 + (((k / 40) | 0) % 40)), M.WATER);
  const t = performance.now(); run(w, 120); const ms = (performance.now() - t) / 120;
  assert.ok(ms < 12, `${ms.toFixed(2)} ms a turn`); console.log(ms.toFixed(2), "ms/turn");
});
