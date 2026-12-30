import { test } from "node:test";
import assert from "node:assert/strict";
import { MeshBasicMaterial } from "three";
import { Actors } from "../src/render/actors.ts";
import { Boxes } from "../src/render/boxes.ts";
import { MAX_INK, SIDE, blank, brushes, layer, shape } from "../src/game/blueprints.ts";
import { preview, stamp, type Aim } from "../src/game/stamp.ts";
import { follyAt } from "../src/game/extras.ts";
import { Valley } from "../src/game/valley.ts";
import { Wishes } from "../src/game/wishes.ts";
import { pack, unpack } from "../src/save.ts";
import { M } from "../src/sim/mats.ts";
import { mulberry } from "../src/sim/util.ts";
import { CX, CZ, D, H, W, at } from "../src/sim/world.ts";

const spot: Aim = { x: 32, y: 54, z: 32, turns: 0 };

function request(w: Wishes, id: string) {
  const { makers } = w as unknown as { makers: { id: string; make(): Parameters<Wishes["add"]>[0] }[] };
  w.add(makers.find(m => m.id === id)!.make(), id);
}

test("the same asymmetric, even-width plan previews and lands exactly after each turn", () => {
  const v = new Valley(7), w = new Wishes(v);
  const p = blank("Three high");
  assert.equal(shape(p).w, 0);
  layer(p, 9)[12 + 3 * SIDE] = M.PLANK;
  layer(p, 9)[15 + 3 * SIDE] = M.SAND;
  layer(p, 11)[12 + 5 * SIDE] = M.WATER;
  const before = p.cells.slice(), stock = { ...v.stock };
  const corners = [
    [[-1, -1], [2, -1], [-1, 1]],
    [[1, -1], [1, 2], [-1, -1]],
    [[1, 1], [-2, 1], [1, -1]],
    [[-1, 1], [-1, -2], [1, 1]],
  ];
  for (let turns = 0; turns <= 4; turns++) {
    const aim = { ...spot, turns, x: spot.x + 8 * turns, y: spot.y + turns };
    const expected = corners[turns % 4].map(([x, z], k) => ({
      x: aim.x + x, y: aim.y + (k === 2 ? 2 : 0), z: aim.z + z, m: [M.PLANK, M.SAND, M.WATER][k],
    }));
    const shapeAt = shape(p, turns);
    assert.deepEqual([shapeAt.w, shapeAt.d, shapeAt.h], turns & 1 ? [3, 4, 3] : [4, 3, 3]);
    assert.deepEqual(preview(v, w, p, aim), { error: "", blocks: expected });
    const result = stamp(v, w, p, aim);
    assert.equal(result.error, "");
    assert.deepEqual(result.undo, expected.flatMap(b => [at(b.x, b.y, b.z), M.EMPTY, b.m]));
    for (const b of expected) assert.equal(v.w.get(b.x, b.y, b.z), b.m);
    assert.equal(v.w.get(aim.x, aim.y + 1, aim.z), M.EMPTY);
  }
  assert.deepEqual(p.cells, before);
  assert.deepEqual(v.stock, stock);
  assert.equal(v.seenOf.painted, 5);
  assert.ok(w.near(spot.x, spot.z, 3, 1, "water"));
  assert.ok(w.near(spot.x, spot.z, 3, 1, "sand"));
});

test("discovery credit covers both ends of a wide blueprint and skips the gap", t => {
  t.mock.method(Math, "random", mulberry(13));
  const v = new Valley(7), w = new Wishes(v);
  const p = blank("Two orchards");
  v.tick = 10;
  v.w.set(spot.x - 15, spot.y - 1, spot.z, M.PLANK);
  v.w.set(spot.x + 16, spot.y - 1, spot.z, M.TURF);
  for (const i of [0, SIDE - 1]) {
    layer(p, 0)[i] = M.SEED;
    layer(p, 1)[i] = M.WATER;
  }
  for (let y = 2; y <= 8; y++) layer(p, y)[0] = M.WATER;
  assert.equal(stamp(v, w, p, spot).error, "");
  const tree = (x: number) => w.mine({ k: "tree", x, z: spot.z });
  assert.ok(tree(spot.x - 15) && tree(spot.x + 16));
  assert.equal(tree(spot.x), false);
  assert.equal(w.acts.length, 2, "one action each for seeds and water");
  const saved = unpack(structuredClone(pack(v, w, {})));
  for (const { v: valley, w: wishes } of [{ v, w }, saved]) {
    valley.step();
    assert.ok(valley.notes.some(n => n.k === "tree" && n.x === spot.x + 16.5));
    wishes.step();
    assert.ok(wishes.found.has("tree"), "the tree grew at the far end of the stamp");
    assert.equal(wishes.stars, 1);
  }
});

test("ice painted while paused still counts towards the skating wish once after reload", t => {
  const random = Math.random;
  Math.random = mulberry(8191);
  t.after(() => { Math.random = random; });
  const v = new Valley(7), w = new Wishes(v);
  w.unlocked.add("ice");
  request(w, "rink");
  const p = blank("Skating rink");
  for (let z = 0; z < 6; z++) p.cells.fill(M.ICE, z * SIDE, z * SIDE + 10);
  assert.equal(stamp(v, w, p, spot).error, "");
  const saved = pack(v, w, {});
  const rewards = (w: Wishes) => w.bag.filter(e => e.k === "wish" && e.s === "rink").map(e => e.n);
  // Ice can also earn a separate Meltwater discovery on either turn.
  for (const seed of [1, 3, 5]) {
    Math.random = mulberry(seed);
    const first = unpack(structuredClone(saved));
    first.v.step(); first.w.step();
    assert.equal(first.w.open.find(o => o.id === "rink")?.have, 60);
    assert.deepEqual(rewards(first.w), [2]);
    const next = unpack(structuredClone(pack(first.v, first.w, {})));
    assert.equal(next.v.notes.length, 0);
    next.v.step(); next.w.step();
    assert.equal(next.v.seenOf.painted, 60);
    assert.deepEqual(rewards(next.w), []);
    assert.equal(next.w.granted.filter(id => id === "rink").length, 1);
    assert.equal(next.w.stars, 2 + Number(next.w.found.has("melt")));
  }
});

test("a single mixed stamp cannot exhaust the village's recent brush history", () => {
  const v = new Valley(7), w = new Wishes(v);
  const p = blank("Seed and many towers");
  for (const id of brushes.keys()) w.unlocked.add(id);
  layer(p, 0)[0] = M.SEED;
  layer(p, 1)[0] = M.WATER;
  const mats = [M.PLANK, M.BRICK, M.ICE, M.GLASS, M.SAND, M.OIL, M.TURF, M.SPRINGMOSS, M.GLOWCAP, M.ACID, M.HONEY];
  for (let x = 0; x < SIDE; x += 10) for (let z = 0; z < SIDE; z += 10) {
    if (x || z) mats.forEach((m, y) => layer(p, 2 + y)[x + z * SIDE] = m);
  }
  assert.equal(stamp(v, w, p, { ...spot, y: 48 }).error, "");
  assert.ok(w.mine({ k: "tree", x: spot.x - 15, z: spot.z - 15 }));
  assert.ok(w.near(spot.x + 15, spot.z + 15, 2, 1, "honey"));
  assert.equal(w.acts.length, mats.length + 2);
  v.tick += 100;
  const start = w.acts.find(a => a.k === "honey")!;
  w.act("honey", start.x, start.z);
  assert.equal(w.near(spot.x + 15, spot.z + 15, 2, 1, "honey"), false);
});

test("the same two lava spots light the rocket from either orientation", () => {
  const p = blank("Two sparks");
  p.cells[0] = p.cells[8] = M.LAVA;
  for (const turns of [0, 2]) {
    const v = new Valley(7), w = new Wishes(v);
    v.raise("rocket", 46, 289, 0, true, 0, 35);
    request(w, "rocket");
    w.unlocked.add("lava");
    assert.equal(stamp(v, w, p, { x: 41, y: 36, z: 295, turns }).error, "");
    for (const x of [37, 45]) assert.ok(w.near(x, 295, 0, 1, "lava"));
    assert.equal(w.near(41, 295, 0, 1, "lava"), false);
    v.step(); w.step();
    assert.ok(v.ship);
  }
});

test("the flower wish notices seeds at the far end of a wide plan even after a reload", t => {
  const random = Math.random;
  Math.random = mulberry(8191);
  t.after(() => { Math.random = random; });
  const v = new Valley(7), w = new Wishes(v);
  w.troubleT = 1e9;
  request(w, "meadow2");
  const p = blank("Flower beds");
  p.cells[0] = p.cells[SIDE - 1] = M.SEED;
  assert.equal(stamp(v, w, p, { x: 174, y: 23, z: 157, turns: 0 }).error, "");
  v.step(); w.step();
  const saved = unpack(structuredClone(pack(v, w, {})));
  for (const { v: valley, w: wishes } of [{ v, w }, saved]) {
    while (valley.tick < 300) {
      valley.step(); valley.w.events.length = valley.cues.length = 0; wishes.step();
    }
    assert.equal(valley.w.get(190, 23, 157), M.FLOWER);
    assert.ok(wishes.open.find(q => q.id === "meadow2")!.have > 0);
  }
});

test("the village names both halls stamped on one turn despite their detached wooden posts", () => {
  const v = new Valley(7), w = new Wishes(v);
  w.unlocked.add("stone");
  const p = blank("Hall and signpost");
  p.cells[0] = M.PLANK;
  for (let z = 0; z < 5; z++) for (let x = 15; x < 25; x++) p.cells[z * SIDE + x] = M.BRICK;
  for (const x of [40, 80]) assert.equal(stamp(v, w, p, { x, y: 48, z: 40, turns: 0 }).error, "");
  for (v.tick = 60; v.tick <= 420; v.tick += 60) w.step();
  assert.deepEqual(v.follies.map(f => [f.x, f.kind, f.n]), [[43, "hall", 50], [83, "hall", 50]]);
  assert.deepEqual(w.bag.filter(e => e.k === "folly").map(e => e.n), [1, 0], "only the first hall earns a star");
});

test("a later post does not cancel earlier halls waiting for a name", () => {
  const v = new Valley(7), w = new Wishes(v);
  const p = blank("Hall");
  for (let z = 0; z < 7; z++) p.cells.fill(M.PLANK, z * SIDE, z * SIDE + 7);
  const place = (x: number) => assert.equal(stamp(v, w, p, { x, y: 42, z: 299, turns: 0 }).error, "");
  place(40); place(60);
  v.tick = 30;
  p.cells.fill(M.EMPTY, 1); place(80);
  for (v.tick = 60; v.tick <= 180; v.tick += 60) w.step();
  assert.equal(v.follies.length, 0, "wait until construction pauses");
  for (; v.tick <= 720; v.tick += 60) w.step();
  assert.deepEqual(v.follies.map(f => [f.x, f.n]), [[37, 49], [57, 49]]);
  assert.deepEqual(w.bag.filter(e => e.k === "folly").map(e => e.n), [1, 0]);
});

test("reloading a paused valley keeps unfinished inspections, but never repeats a finished one", () => {
  const v = new Valley(7), w = new Wishes(v);
  const p = blank("New roof");
  for (let z = 0; z < 7; z++) p.cells.fill(M.PLANK, z * SIDE, z * SIDE + 7);
  assert.equal(stamp(v, w, p, { x: 46, y: 34, z: 299, turns: 0 }).error, "");
  const opened = unpack(structuredClone(pack(v, w, {})));
  for (opened.v.tick = 60; opened.v.tick <= 480; opened.v.tick += 60) opened.w.step();
  assert.deepEqual(opened.v.follies.map(f => [f.kind, f.n]), [["hall", 49]]);
  assert.deepEqual(opened.w.bag.filter(e => e.k === "folly").map(e => e.n), [1]);
  const again = unpack(structuredClone(pack(opened.v, opened.w, {})));
  assert.equal(again.w.acts.some(a => a.stamp?.starts.length), false);
  for (again.v.tick = 540; again.v.tick <= 1080; again.v.tick += 60) again.w.step();
  assert.deepEqual(again.v.follies, opened.v.follies);
  assert.equal(again.w.bag.some(e => e.k === "folly"), false);
});

test("a roof saved before blueprints keeps its name and visits under a new floor", () => {
  const v = new Valley(7), w = new Wishes(v);
  for (let x = 27; x <= 33; x++) for (let z = 296; z <= 302; z++) v.w.set(x, 42, z, M.PLANK);
  w.act("wood", 30, 299);
  for (const tick of [60, 120, 180, 240]) { v.tick = tick; w.step(); }
  const roof = v.follies[0];
  roof.picnics = 7;
  delete roof.anchors;
  const legacy = structuredClone(pack(v, w, {}));
  delete legacy.valley.blueprints;
  Reflect.deleteProperty(legacy.wishes, "acts");
  const opened = unpack(legacy);
  assert.equal(opened.v.follies[0].anchors?.length, 49);
  const p = blank("New floor");
  for (let z = 0; z < 7; z++) p.cells.fill(M.PLANK, z * SIDE, z * SIDE + 7);
  assert.equal(stamp(opened.v, opened.w, p, { x: 30, y: 49, z: 299, turns: 0 }).error, "");
  for (let t = 270; t <= 900; t += 30) { opened.v.tick = t; opened.w.step(); }
  assert.deepEqual(opened.v.follies.map(f => f.y), [42, 49]);
  const lower = opened.v.follies[0];
  assert.equal(lower.name, roof.name);
  assert.equal(lower.picnics, 7);
  assert.equal(lower.anchors?.length, 49);
});

test("each stacked wall can be identified on its own level", () => {
  const v = new Valley(7), w = new Wishes(v);
  const p = blank("Wall");
  for (let y = 0; y < 5; y++) layer(p, y).fill(M.PLANK, 0, 11);
  for (const y of [34, 43]) assert.equal(stamp(v, w, p, { x: 46, y, z: 299, turns: 0 }).error, "");
  for (v.tick = 60; v.tick <= 480; v.tick += 60) w.step();
  assert.deepEqual(v.follies.map(f => [f.kind, f.y]), [["wall", 34], ["wall", 43]]);
  assert.equal(follyAt(v, { x: 46, y: 46, z: 299 }), v.follies[1]);
  assert.deepEqual(w.bag.filter(e => e.k === "folly").map(e => e.n), [1, 0]);
});

test("a small addition can finish a building even with twelve larger detached pieces", () => {
  const v = new Valley(7), w = new Wishes(v);
  const floor = blank("Almost there");
  for (let z = 0; z < 4; z++) floor.cells.fill(M.PLANK, z * SIDE, z * SIDE + 11);
  assert.equal(stamp(v, w, floor, { x: 45, y: 45, z: 271, turns: 0 }).error, "");
  for (v.tick = 60; v.tick <= 480; v.tick += 60) w.step();
  assert.equal(v.follies.length, 0);
  const posts = blank("Last plank");
  for (const z of [0, 2, 4]) for (const x of [0, 6, 13, 19])
    posts.cells.fill(M.PLANK, z * SIDE + x, z * SIDE + x + 2);
  posts.cells[6 * SIDE + 10] = M.PLANK;
  assert.equal(stamp(v, w, posts, { x: 45, y: 45, z: 266, turns: 0 }).error, "");
  assert.equal(v.w.get(45, 45, 269), M.PLANK);
  for (; v.tick <= 960; v.tick += 60) w.step();
  assert.deepEqual(v.follies.map(f => f.n), [45]);
});

test("several full-size copies that form one continuous roof get one name", () => {
  const v = new Valley(7), w = new Wishes(v);
  const p = blank("Slab");
  p.cells.fill(M.PLANK, 0, MAX_INK);
  for (const x of [45, 109, 77]) assert.equal(stamp(v, w, p, { x, y: 50, z: 180, turns: 0 }).error, "");
  for (v.tick = 60; v.tick <= 480; v.tick += 60) w.step();
  assert.deepEqual(v.follies.map(f => [f.w, f.n]), [[96, MAX_INK * 3]]);
});

test("joining named halls keeps one name and the visits to both halls", () => {
  const v = new Valley(7), w = new Wishes(v);
  const p = blank("Twin halls");
  for (let z = 0; z < 7; z++) p.cells.fill(M.PLANK, z * SIDE, z * SIDE + 7);
  for (const x of [40, 50]) assert.equal(stamp(v, w, p, { x, y: 42, z: 299, turns: 0 }).error, "");
  for (v.tick = 60; v.tick <= 480; v.tick += 60) w.step();
  assert.equal(v.follies.length, 2);
  const first = v.follies[0].name;
  v.follies[0].picnics = 3; v.follies[1].picnics = 5;
  p.cells.fill(M.EMPTY, 3);
  assert.equal(stamp(v, w, p, { x: 45, y: 42, z: 299, turns: 0 }).error, "");
  for (; v.tick <= 3000; v.tick += 60) w.step();
  assert.deepEqual(v.follies.map(f => [f.name, f.n, f.picnics]), [[first, 101, 8]]);
  assert.deepEqual(w.bag.filter(e => e.k === "folly").map(e => e.n), [1, 0]);
});

test("a nearby plank cannot hide a separate wooden tower from the village", () => {
  const v = new Valley(7), w = new Wishes(v);
  const p = blank("Tower");
  p.cells[0] = M.PLANK;
  for (let y = 0; y < 12; y++) for (const z of [0, 1]) for (const x of [5, 6])
    layer(p, y)[z * SIDE + x] = M.PLANK;
  assert.equal(stamp(v, w, p, { x: 40, y: 48, z: 40, turns: 0 }).error, "");
  for (v.tick = 60; v.tick <= 420; v.tick += 60) w.step();
  assert.deepEqual(v.follies.map(f => [f.x, f.kind, f.n]), [[42, "tower", 48]]);
});

test("the village can inspect two full-width mixed buildings in the same visit", () => {
  const v = new Valley(7), w = new Wishes(v, true);
  const p = blank("Three floors");
  layer(p, 0).fill(M.PLANK); layer(p, 1).fill(M.BRICK); layer(p, 2).fill(M.GLASS);
  for (const x of [40, 90]) assert.equal(stamp(v, w, p, { x, y: 48, z: 40, turns: 0 }).error, "");
  for (v.tick = 60; v.tick <= 420; v.tick += 60) w.step();
  assert.deepEqual(v.follies.map(f => f.x), [25, 75]);
});

test("the village sees a high turret at the far end of a broad platform", t => {
  t.mock.method(Math, "random", mulberry(8191));
  const v = new Valley(7), w = new Wishes(v);
  const p = blank("Fort");
  for (let y = 0; y < 6; y++) for (let z = 0; z < 25; z++)
    layer(p, y).fill(M.PLANK, z * SIDE, z * SIDE + 25);
  for (let y = 6; y < SIDE; y++) layer(p, y)[24 + 24 * SIDE] = M.PLANK;
  assert.equal(stamp(v, w, p, { x: 246, y: 30, z: 264, turns: 0 }).error, "");
  for (v.tick = 60; v.tick <= 300; v.tick += 60) w.step();
  assert.deepEqual(v.follies.map(f => [f.kind, f.n, f.h]), [["tower", 3776, 32]]);
});

test("a covered wooden floor keeps its name and earns just one star across inspections", t => {
  const random = Math.random;
  Math.random = mulberry(8191);
  t.after(() => { Math.random = random; });
  const v = new Valley(7), w = new Wishes(v);
  w.troubleT = 1e9;
  const p = blank("Sandpit");
  for (let x = 0; x < 9; x++) for (let z = 0; z < 9; z++) {
    const i = x + z * SIDE;
    if (!x || !z || x === 8 || z === 8) p.cells[i] = M.SAND;
    else { p.cells[i] = M.PLANK; layer(p, 1)[i] = M.SAND; }
  }
  assert.equal(stamp(v, w, p, { x: 46, y: 25, z: 299, turns: 0 }).error, "");
  for (let i = 0; i < 960; i++) {
    v.step(); v.w.events.length = v.cues.length = 0; w.step();
  }
  assert.deepEqual(w.bag.filter(e => e.k === "folly").map(e => e.n), [1]);
  assert.equal(v.follies.length, 1);
  assert.equal(v.follies[0].n, 49);
  const saved = unpack(structuredClone(pack(v, w, {})));
  saved.v.tick = 1350; saved.w.step();
  assert.equal(saved.v.follies[0]?.name, v.follies[0].name, "the covered floor survives a reload");
  for (let x = 43; x <= 49; x++) for (let z = 296; z <= 302; z++) v.w.clear(at(x, 25, z));
  v.tick = 1350; w.step();
  assert.equal(v.follies.length, 0, "a demolished floor is still forgotten");
});

test("a melted first block does not hide the rest of a structure", t => {
  const random = Math.random;
  Math.random = mulberry(8191);
  t.after(() => { Math.random = random; });
  const v = new Valley(7), w = new Wishes(v, true);
  const p = blank("Canopy");
  p.cells[0] = M.ICE; p.cells[1] = M.LAVA;
  for (let x = 0; x < 7; x++) for (let z = 0; z < 7; z++) layer(p, 1)[x + z * SIDE] = M.BRICK;
  assert.equal(stamp(v, w, p, { x: 46, y: 25, z: 299, turns: 0 }).error, "");
  for (let i = 0; i < 240; i++) {
    v.step(); v.w.events.length = v.cues.length = 0; w.step();
  }
  assert.notEqual(v.w.get(43, 25, 296), M.ICE);
  assert.deepEqual(v.follies.map(f => f.n), [49]);
});

test("a roof survives losing the first, middle and last blocks of its inspection", t => {
  const random = Math.random;
  Math.random = mulberry(8191);
  t.after(() => { Math.random = random; });
  const v = new Valley(7), w = new Wishes(v, true);
  const p = blank("Roof");
  for (let z = 0; z < 7; z++) p.cells.fill(M.BRICK, z * SIDE, z * SIDE + 7);
  for (const k of [0, 3, 6]) {
    p.cells[k * SIDE + k] = M.ICE;
    layer(p, 1)[k * SIDE + k] = M.LAVA;
  }
  assert.equal(stamp(v, w, p, { x: 46, y: 34, z: 299, turns: 0 }).error, "");
  for (let i = 0; i < 540; i++) {
    v.step(); v.w.events.length = v.cues.length = 0; w.step();
  }
  assert.deepEqual(v.follies.map(f => f.n), [46]);
});

test("the village names both buildings when the ice linking them melts", t => {
  const random = Math.random;
  Math.random = mulberry(8191);
  t.after(() => { Math.random = random; });
  const v = new Valley(7), w = new Wishes(v);
  w.unlocked.add("stone").add("ice").add("lava");
  const p = blank("Breakaway");
  for (let z = 0; z < 7; z++) p.cells.fill(M.BRICK, z * SIDE, z * SIDE + 7);
  for (let y = 0; y < 12; y++) for (const z of [3, 4]) layer(p, y).fill(M.BRICK, z * SIDE + 8, z * SIDE + 10);
  p.cells[3 * SIDE + 7] = M.ICE;
  layer(p, 1)[3 * SIDE + 7] = M.LAVA;
  assert.equal(stamp(v, w, p, { x: 46, y: 48, z: 299, turns: 0 }).error, "");
  for (let i = 0; i < 480; i++) {
    v.step(); v.w.events.length = v.cues.length = 0; w.step();
  }
  assert.deepEqual(v.follies.map(f => [f.kind, f.n]), [["hall", 49], ["tower", 48]]);
  assert.deepEqual(w.bag.filter(e => e.k === "folly").map(e => e.n), [1, 1]);
  assert.equal(w.acts.some(a => a.stamp?.starts.length), false);
});

test("a tower inside a separate courtyard has its own hover label at ground level", () => {
  const v = new Valley(7), w = new Wishes(v);
  const p = blank("Courtyard");
  for (let z = 0; z < 15; z++) for (let x = 0; x < 15; x++)
    if (!x || !z || x === 14 || z === 14) p.cells[z * SIDE + x] = M.PLANK;
  for (let y = 0; y < 12; y++) for (const z of [7, 8]) layer(p, y).fill(M.PLANK, z * SIDE + 7, z * SIDE + 9);
  assert.equal(stamp(v, w, p, { x: 46, y: 48, z: 299, turns: 0 }).error, "");
  for (v.tick = 60; v.tick <= 480; v.tick += 60) w.step();
  assert.equal(follyAt(v, { x: 39, y: 48, z: 299 })?.kind, "hall");
  assert.equal(follyAt(v, { x: 46, y: 48, z: 299 })?.kind, "tower");
});

test("an extension keeps a roof's name when several old blocks are gone", () => {
  const v = new Valley(7), w = new Wishes(v);
  const p = blank("Roof");
  for (let z = 0; z < 7; z++) p.cells.fill(M.PLANK, z * SIDE, z * SIDE + 7);
  assert.equal(stamp(v, w, p, { x: 46, y: 42, z: 299, turns: 0 }).error, "");
  for (v.tick = 60; v.tick <= 480; v.tick += 60) w.step();
  const name = v.follies[0].name;
  for (const k of [0, 3, 6]) v.w.clear(at(43 + k, 42, 296 + k));
  p.cells.fill(M.EMPTY, 1);
  assert.equal(stamp(v, w, p, { x: 50, y: 42, z: 299, turns: 0 }).error, "");
  for (; v.tick <= 960; v.tick += 60) w.step();
  assert.deepEqual(v.follies.map(f => [f.name, f.n]), [[name, 47]]);
});

test("stacked structures keep distinct names without awarding growth for each inspection", t => {
  const random = Math.random;
  Math.random = mulberry(8191);
  t.after(() => { Math.random = random; });
  const v = new Valley(7), w = new Wishes(v);
  w.troubleT = w.cool = 1e9; // Isolate building rewards from timed tutorial wishes.
  for (const [width, depth, height, y] of [[7, 7, 1, 34], [9, 8, 1, 39], [3, 3, 12, 44]]) {
    const p = blank("Skyline");
    for (let h = 0; h < height; h++) for (let z = 0; z < depth; z++)
      layer(p, h).fill(M.PLANK, z * SIDE, z * SIDE + width);
    assert.equal(stamp(v, w, p, { x: 46, y, z: 299, turns: 0 }).error, "");
  }
  for (let i = 0; i < 2760; i++) {
    v.step(); v.w.events.length = v.cues.length = 0; w.step();
  }
  assert.equal(w.stars, 2, "one star for the first hall and one for the tower");
  assert.deepEqual(w.bag.filter(e => e.k === "folly").map(e => e.n), [1, 0, 1]);
  assert.deepEqual(v.follies.map(f => [f.kind, f.n]), [["hall", 49], ["hall", 72], ["tower", 108]]);
  const label = (y: number) => follyAt(v, { x: 46, y, z: 299 })?.name;
  assert.equal(label(34), v.follies[0].name);
  assert.equal(label(39), v.follies[1].name);
  assert.equal(label(55), v.follies[2].name);
  assert.equal(label(43), undefined, "a gap has no building label");
});

test("a neighbouring roof cannot keep a demolished hall on the map", () => {
  const v = new Valley(7), w = new Wishes(v);
  const p = blank("Twin halls");
  for (let z = 0; z < 7; z++) p.cells.fill(M.PLANK, z * SIDE, z * SIDE + 7);
  const halls = [40, 50].map(x => stamp(v, w, p, { x, y: 42, z: 299, turns: 0 }));
  for (v.tick = 60; v.tick <= 480; v.tick += 60) w.step();
  assert.equal(v.follies.length, 2);
  for (let i = 0; i < halls[1].undo.length; i += 3) v.w.clear(halls[1].undo[i]);
  for (v.tick = 510; v.tick <= 1440; v.tick += 30) w.step();
  assert.deepEqual(v.follies.map(f => f.x), [37]);
});

test("bad aims, bounds, materials and locks never write even a partial stamp", () => {
  const v = new Valley(7), w = new Wishes(v);
  const p = blank("Blocked"), stock = { ...v.stock }, before = v.w.m.slice(), notes = [...v.notes];
  v.w.dirty.fill(0); v.w.wake.fill(0);
  const reject = (aim: Aim | null, reason: RegExp) => {
    const { error } = preview(v, w, p, aim);
    assert.match(error, reason);
    assert.deepEqual(stamp(v, w, p, aim), { error, undo: [] });
  };
  reject(spot, /Draw/);
  p.cells[0] = M.PLANK;
  reject(null, /Pick/);
  reject({ ...spot, x: 2.5 }, /Pick/);
  reject({ ...spot, turns: NaN }, /Pick/);
  reject({ ...spot, y: 0 }, /in the way/);
  // A raw flat index here would alias a different, perfectly valid column.
  for (const x of [-1, W, W + 2]) reject({ ...spot, x }, /inside/);
  for (const z of [-1, D, D + 2]) reject({ ...spot, z }, /inside/);
  for (const y of [-1, H]) reject({ ...spot, y }, /inside/);
  p.cells[1] = M.PLANK;
  reject({ ...spot, x: W - 1 }, /inside/);
  p.cells[1] = M.GLASS;
  reject(spot, /locked/);
  p.cells[1] = M.GOLD;
  reject(spot, /Invalid/);
  p.cells.fill(M.WATER, 0, MAX_INK + 1);
  reject(spot, /Invalid/);
  assert.deepEqual(v.w.m, before);
  assert.ok(!v.w.dirty.some(Boolean) && !v.w.wake.some(Boolean));
  assert.deepEqual(v.notes, notes);
  assert.deepEqual(w.acts, []);
  assert.deepEqual(v.stock, stock);
  assert.equal(w.stars, 0);
});

test("a late obstruction, a building reservation or a body blocks ink but not holes", () => {
  const v = new Valley(7), w = new Wishes(v);
  const p = blank("Arch"), { x, y, z } = spot;
  // The opening leaves room for the whole animal, even turned sideways.
  p.cells[0] = p.cells[8] = M.PLANK;
  const first = at(x - 4, y, z), last = at(x + 4, y, z);
  v.w.put(first, M.TUFT, 12);
  v.w.set(x, y, z, M.BEDROCK);
  const check = (reason: RegExp) => {
    const result = stamp(v, w, p, spot);
    assert.match(result.error, reason);
    assert.equal(result.undo.length, 0);
    assert.equal(v.w.m[first], M.TUFT);
    assert.equal(v.w.a[first], 12);
    assert.ok(!w.acts.length);
  };
  assert.equal(preview(v, w, p, spot).error, "");
  for (const m of [M.WATER, M.PLANK, M.BEDROCK, M.STONE]) {
    v.w.put(last, m); check(/in the way/);
  }
  v.w.put(last, M.FLOWER);
  const site = { ...v.hearth(), x: x + 4, y: y - 1, z, w: 1, d: 1, done: false, cells: new Int32Array() };
  v.sites.push(site);
  check(/building/);
  site.x = x; site.cells = Int32Array.of(last);
  check(/building/);
  site.cells = Int32Array.of(at(x, y, z));
  for (const body of [v.folk[0], v.ducks[0], v.goat]) {
    Object.assign(body, { x: x + 4.5, y: y - 0.25, z: z + 0.5 });
    check(/Somebody/);
    body.x = x + 0.5;
  }
  const result = stamp(v, w, p, spot);
  assert.equal(result.error, "");
  assert.deepEqual(result.undo, [first, M.TUFT, M.PLANK, last, M.FLOWER, M.PLANK]);
  assert.equal(typeof result.cancel, "function");
  assert.equal(v.w.get(x, y, z), M.BEDROCK);
  assert.equal(v.w.a[first], 0);
  assert.equal(v.seenOf.painted, 2);
});

test("the duck's bill and the goat's muzzle turn with them", () => {
  const v = new Valley(7), w = new Wishes(v);
  const p = blank("One block");
  p.cells[0] = M.PLANK;
  for (const [animal, up, ahead] of [[v.ducks[0], 2, 1], [v.goat, 3, 2]] as const) {
    Object.assign(animal, { x: 40.5, y: 48, z: 40.5, yaw: 0 });
    const aim = { x: 40, y: 48 + up, z: 40 + ahead, turns: 0 };
    assert.match(preview(v, w, p, aim).error, /Somebody/);
    assert.match(stamp(v, w, p, aim).error, /Somebody/);
    assert.equal(v.w.get(aim.x, aim.y, aim.z), M.EMPTY);
    animal.yaw = Math.PI / 2;
    assert.equal(preview(v, w, p, aim).error, "");
    assert.match(preview(v, w, p, { ...aim, x: 40 + ahead, z: 40 }).error, /Somebody/);
    animal.x = 100;
  }
});

test("the goat's tail and the tips of flapping wings are clear of stamps", () => {
  const v = new Valley(7), w = new Wishes(v);
  const p = blank("One block");
  p.cells[0] = M.PLANK;
  const pose = { x: 40.9, y: 48, z: 40.5, yaw: 0, roll: 0, mode: "ground", moved: false };
  const check = (x: number, y: number, z: number) => {
    const aim = { x, y, z, turns: 0 };
    assert.match(preview(v, w, p, aim).error, /Somebody/);
    assert.match(stamp(v, w, p, aim).error, /Somebody/);
    assert.equal(v.w.get(x, y, z), M.EMPTY);
  };
  Object.assign(v.goat, pose, { z: 40.33, chew: 0 });
  check(40, 50, 38);
  v.goat.x = 100;
  const bird = v.ducks[0];
  for (const [goose, tip] of [[true, 45], [false, 43]] as const) {
    Object.assign(bird, pose, { kid: false, goose: goose ? { scared: 0, gone: 0 } : null, quack: 156, flap: 4 });
    check(tip, 48, 40);
    assert.equal(preview(v, w, p, { x: tip + 1, y: 48, z: 40, turns: 0 }).error, "");
    bird.flap = 0;
    assert.equal(preview(v, w, p, { x: tip, y: 48, z: 40, turns: 0 }).error, "");
  }
});

test("the goat's horns stay clear of a stamp when nodding and chewing", () => {
  const v = new Valley(7), w = new Wishes(v);
  const p = blank("One block");
  p.cells[0] = M.PLANK;
  const actors = new Actors(), boxes = new Boxes(new MeshBasicMaterial(), 64);
  for (const chew of [0, 20]) {
    const g = v.goat;
    Object.assign(g, { x: 40.5, y: chew ? 48.45 : 48, z: 40.25, yaw: 0, roll: 0, moved: false,
      mode: chew ? "air" : "ground", chew });
    boxes.begin();
    actors.goat(boxes, g, 1, 1.5 * Math.PI / 1.3);
    // Sample just inside each corner. A tilted horn can reach into an
    // adjacent cell even when the centre of its box is well clear.
    const seen = new Set<number>();
    for (let i = 0; i < boxes.n; i++) for (let corner = 0; corner < 8; corner++) {
      const side = (mask: number) => corner & mask ? 0.499 : -0.499;
      const [x, y, z] = [0, 1, 2].map(row => {
        const m = boxes.geo.getAttribute("m" + row);
        return Math.floor(m.getW(i) + m.getX(i) * side(1) + m.getY(i) * side(2) + m.getZ(i) * side(4));
      });
      if (seen.has(at(x, y, z))) continue;
      seen.add(at(x, y, z));
      assert.match(preview(v, w, p, { x, y, z, turns: 0 }).error, /Somebody/, `part ${i} in ${x},${y},${z}`);
    }
    const tip = { x: 40, y: 52, z: chew ? 42 : 40, turns: 0 };
    assert.ok(seen.has(at(tip.x, tip.y, tip.z)));
    if (!chew) assert.match(preview(v, w, p, { ...tip, y: 51 }).error, /Somebody/);
    assert.match(stamp(v, w, p, tip).error, /Somebody/);
    assert.equal(v.w.get(tip.x, tip.y, tip.z), M.EMPTY);
    assert.equal(preview(v, w, p, { ...tip, y: tip.y + 2 }).error, "");
  }
});

test("the goat's body and an outdoor sleeper extend beyond the walking column", () => {
  const v = new Valley(7), w = new Wishes(v);
  const p = blank("One block");
  p.cells[0] = M.PLANK;
  const pose = { x: 40.5, y: 48, z: 40.5, yaw: 0, roll: 0 };
  Object.assign(v.goat, pose);
  Object.assign(v.folk[0], { ...pose, kid: 0, anim: "sleep", mode: "ground" });
  for (const [y, z] of [[49, 39], [48, 43]]) {
    const aim = { x: 40, y, z, turns: 0 };
    assert.match(preview(v, w, p, aim).error, /Somebody/);
    assert.match(stamp(v, w, p, aim).error, /Somebody/);
    assert.equal(v.w.get(40, y, z), M.EMPTY);
  }
});

test("a stamp stays clear of hooves and moving feet down at ground level", () => {
  const v = new Valley(7), w = new Wishes(v);
  const p = blank("One block");
  p.cells[0] = M.PLANK;
  const pose = { x: 40.5, y: 48, z: 80.5, yaw: 0, roll: 0, mode: "ground", moved: false };
  const check = (x: number, z: number) => {
    const aim = { x, y: 48, z, turns: 0 };
    assert.match(preview(v, w, p, aim).error, /Somebody/);
    assert.match(stamp(v, w, p, aim).error, /Somebody/);
    assert.equal(v.w.get(x, 48, z), M.EMPTY);
  };
  Object.assign(v.goat, pose);
  check(40, 79); check(40, 81);
  assert.equal(preview(v, w, p, { x: 40, y: 48, z: 82, turns: 0 }).error, "");
  Object.assign(v.goat, { yaw: Math.PI / 2, moved: true, gait: Math.PI / 6 });
  check(38, 80); check(42, 80);
  Object.assign(v.folk[0], { ...pose, z: 40.5, kid: 0, anim: "run", moved: true, gait: Math.PI / 2 });
  check(40, 39); check(40, 41);
});

test("the centres of moving body parts in the renderer stay inside the protected area", () => {
  const v = new Valley(7), w = new Wishes(v);
  const p = blank("One block");
  p.cells[0] = M.PLANK;
  const actors = new Actors(), boxes = new Boxes(new MeshBasicMaterial(), 64);
  const f = v.folk[0];
  Object.assign(f, { x: 40.5, y: 48, z: 40.9, roll: 0, kid: 0, mode: "ground", moved: 0,
    trade: undefined, tool: 0, scarf: false, hat: 4, act: 0.5 });
  // The W components of the three transform rows are the part's world centre.
  const cell = (row: number, i: number) => Math.floor(boxes.geo.getAttribute("m" + row).getW(i));
  for (const anim of ["carry", "sow", "fish", "hammer", "sit", "swim", "cheer"] as const) {
    f.anim = anim; f.carry = anim === "carry" ? M.BERRY : 0;
    for (const yaw of [0, 0.7, Math.PI / 2]) {
      f.yaw = yaw;
      boxes.begin();
      actors.folk(boxes, v, f, 1, 0.2, false);
      assert.ok(boxes.n > 0);
      for (let i = 0; i < boxes.n; i++) {
        const aim = { x: cell(0, i), y: cell(1, i), z: cell(2, i), turns: 0 };
        assert.match(preview(v, w, p, aim).error, /Somebody/, `${anim}, part ${i} at ${f.yaw}`);
      }
    }
  }
  f.anim = "stand"; f.yaw = 0;
  assert.equal(preview(v, w, p, { x: 39, y: 50, z: 42, turns: 0 }).error, "");
});

test("ink must clear the giant duck as well as the ordinary flock", () => {
  const v = new Valley(7), w = new Wishes(v);
  const p = blank("Fence"), { x, y, z } = spot;
  p.cells[0] = p.cells[10] = M.PLANK;
  const giant = v.hatch();
  Object.assign(giant, { x: x + 5.5, y: y - 5, oy: y - 5, z: z + 0.5, yaw: 0 });
  const head = { ...spot, y: y + 8, z: z + 4 };
  for (const aim of [spot, head]) {
    const { error } = preview(v, w, p, aim);
    assert.match(error, /duck/i);
    assert.deepEqual(stamp(v, w, p, aim), { error, undo: [] });
    assert.equal(v.w.get(x - 5, aim.y, aim.z), M.EMPTY);
  }
  assert.equal(w.acts.length, 0);
  const bill = { ...spot, z: z + 8 };
  assert.equal(preview(v, w, p, bill).error, "");
  giant.peck = 7;
  assert.match(preview(v, w, p, bill).error, /duck/i);
  assert.match(stamp(v, w, p, bill).error, /duck/i);
  assert.equal(v.w.get(x - 5, y, z + 8), M.EMPTY);
  giant.peck = 0;
  const wing = { ...spot, x: x - 8 };
  assert.equal(preview(v, w, p, wing).error, "");
  giant.scared = 1;
  assert.match(preview(v, w, p, wing).error, /duck/i);
  giant.scared = 0;
  giant.yaw = Math.PI / 2;
  assert.equal(preview(v, w, p, head).error, "");
  assert.match(preview(v, w, p, { ...head, z, x: x + 4 }).error, /duck/i);
  giant.x += 16;
  assert.equal(stamp(v, w, p, spot).error, "");
  Object.assign(giant, { x: 40.5, y: 40, oy: 40, z: 40.5, yaw: Math.PI / 4, gait: Math.PI / 2 });
  p.cells[10] = M.EMPTY;
  for (const [x, z] of [[42, 47], [47, 42]]) {
    const eye = { x, y: 54, z, turns: 0 };
    assert.match(preview(v, w, p, eye).error, /duck/i);
    assert.match(stamp(v, w, p, eye).error, /duck/i);
  }
});

test("the full sweep of either giant wing is reserved until the duck folds it", () => {
  const v = new Valley(7), w = new Wishes(v), g = v.hatch(), p = blank("Wingtip");
  p.cells[0] = M.PLANK;
  Object.assign(g, { x: 40.5, y: 40, z: 40.5, ox: 40.5, oy: 40, oz: 40.5, gait: 0 });
  // At the bottom of the downstroke the wing covers the centre of a
  // voxel twelve blocks out. The same point turns with the body.
  for (const yaw of [0, Math.PI / 4, Math.PI / 2]) for (const side of [-1, 1]) {
    g.yaw = yaw;
    const tip = { x: Math.floor(g.x + side * 12 * Math.cos(yaw)), y: 42,
      z: Math.floor(g.z - side * 12 * Math.sin(yaw)), turns: 0 };
    v.w.clear(at(tip.x, tip.y, tip.z)); // Keep the treetops out of this check.
    g.scared = 0;
    assert.equal(preview(v, w, p, tip).error, "");
    g.scared = 30;
    assert.match(preview(v, w, p, tip).error, /duck/i);
    assert.match(stamp(v, w, p, tip).error, /duck/i);
    assert.equal(v.w.get(tip.x, tip.y, tip.z), M.EMPTY);
    assert.equal(preview(v, w, p, { ...tip, y: 54 }).error, "");
  }
  assert.equal(w.acts.length, 0);
});

test("a stamp wakes resting chunks, invalidates the terrain cache and releases water and sand", t => {
  t.mock.method(Math, "random", mulberry(13));
  const v = new Valley(7), w = new Wishes(v), world = v.w;
  const p = blank("Falling"), { x, y, z } = spot;
  p.cells[0] = M.WATER; p.cells[2] = M.PLANK; p.cells[4] = M.SAND;
  assert.ok(world.top(x, z) < y && world.ground(x, z) < y);
  world.wake.fill(0); world.dirty.fill(0); world.solidDirty.fill(0);
  assert.equal(stamp(v, w, p, spot).error, "");
  const chunk = ((y >> 4) * CZ + (z >> 4)) * CX + (x >> 4);
  for (const i of [chunk, chunk - 1, chunk - CX]) {
    assert.ok(world.wake[i] && world.dirty[i] && world.solidDirty[i]);
  }
  assert.equal(world.top(x, z), y);
  assert.equal(world.ground(x, z), y);
  world.step();
  for (const [offset, m] of [[-2, M.WATER], [2, M.SAND]]) {
    assert.equal(world.get(x + offset, y, z), M.EMPTY);
    assert.ok([1, 2, 3, 4].some(d => world.get(x + offset, y - d, z) === m));
  }
  assert.equal(world.get(x, y, z), M.PLANK);
});
