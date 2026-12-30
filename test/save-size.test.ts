import { test } from "node:test";
import assert from "node:assert/strict";
import { pack, unpack } from "../src/save.ts";
import { Valley } from "../src/game/valley.ts";
import { Wishes } from "../src/game/wishes.ts";
import { W, D, H, at, inCore, xOf, zOf } from "../src/sim/world.ts";
import { M } from "../src/sim/mats.ts";

/* A tiny manufactured v1 settlement. Use explicit old strides and the old
   coordinates so a change to the new indexing cannot change both sides. */
function legacy() {
  const v = new Valley(7), w = new Wishes(v, true);
  w.glint = [84, 23];
  const d = structuredClone(pack(v, w, { x: 51.5, z: 92.5, yaw: 1.2, pitch: 0.6, dist: 82 }));
  d.version = 1; Reflect.deleteProperty(d, "dimensions");
  const old = (x: number, y: number, z: number) => (y + 1) * 146 ** 2 + (z + 1) * 146 + x + 1;
  for (const k of ["m", "a", "s"] as const) d.world[k] = new Uint8Array(146 ** 2 * 66);
  d.world.m[old(143, 63, 0)] = M.GLASS; d.world.m[old(0, 0, 143)] = M.BEDROCK;
  d.world.a[old(143, 63, 0)] = 77; d.world.s[old(143, 63, 0)] = 250;
  d.world.trees = [{ x: 9, y: 20, z: 130, born: 0, chop: 0, kind: 2, wood: 1, cells: Int32Array.of(old(9, 20, 130)) }];
  d.world.m[old(9, 20, 130)] = M.WOOD;
  const site = { ...v.hearth(), x: 48, z: 86, door: [51, 22, 87], cells: Int32Array.of(old(50, 22, 89)), why: { x: 50, y: 23, z: 83, s: "blocked" } };
  const folk = { ...v.folk[0], x: 34.2, ox: 34, z: 94, oz: 95, fromX: 31, fromZ: 57, vx: 0.5, home: site };
  Object.assign(d.valley, {
    land: { seed: 7, village: [51, 89], lake: [99, 90], island: [109, 91], peak: [30, 25], mesa: [119, 31], spring: [44, 35, 38], cave: [32, 29, 46], dunes: [22, 128] },
    sites: [site], folk: [folk], ducks: [], bushes: [[51, 26, 34]], shores: [[62, 18, 87]], pond: [70, 22, 98, 6], flow: [60, 79],
    ship: { x: 40, y: 60, z: 20, cells: [[-1, 0, 2, M.PLANK]], crew: [{ ...folk, home: site }] },
    tread: new Uint8Array(144 ** 2), scar: new Uint8Array(144 ** 2),
  });
  (d.valley.tread as Uint8Array)[143 * 144 + 1] = 224;
  (d.valley.scar as Uint8Array)[142] = 5;
  for (const key of ["wasY", "wasM", "wasS", "blueprints"]) delete d.valley[key];
  return d;
}

test("v1 rows, coordinates and shared references move once, even on a second load", () => {
  const d = legacy(), migrated = unpack(d), next = structuredClone(pack(migrated.v, migrated.w, migrated.view));
  assert.equal(next.version, 2);
  assert.deepEqual(next.dimensions, [W, H, D]);
  assert.equal((next.valley.scar as Uint8Array)[88 * W + 230], 5);
  for (const { v, w, view } of [migrated, unpack(next), unpack(d)]) {
    assert.deepEqual(v.blueprints, []);
    assert.equal(v.w.get(231, 63, 88), M.GLASS);
    assert.equal(v.w.top(231, 88), 63);
    assert.equal(v.w.ground(88, 231), 0);
    assert.equal(v.w.get(88, 0, 231), M.BEDROCK);
    assert.equal(v.w.a[at(231, 63, 88)], 77);
    assert.equal(v.w.s[at(231, 63, 88)], 250);
    assert.equal(v.w.get(232, 0, 231), M.BEDROCK);
    assert.equal(v.tread[231 * W + 89], 224);
    assert.deepEqual(v.land.village, [139, 177]);
    assert.deepEqual(v.land.spring, [132, 35, 126]);
    assert.deepEqual(v.land.cave, [120, 29, 134]);
    assert.deepEqual(v.pond, [158, 22, 186, 6]);
    assert.deepEqual(v.flow, [148, 167]);
    assert.deepEqual(v.bushes, [[139, 26, 122]]);
    assert.deepEqual(v.shores, [[150, 18, 175]]);
    const s = v.sites[0], f = v.folk[0];
    assert.equal(f.home, s); assert.equal(v.ship!.crew[0].home, s);
    assert.deepEqual([f.x, f.z, f.ox, f.oz, f.fromX, f.fromZ, f.vx], [122.2, 182, 122, 183, 119, 145, 0.5]);
    assert.deepEqual(s.door, [139, 22, 175]); assert.equal(s.cells[0], at(138, 22, 177));
    assert.deepEqual(s.why, { x: 138, y: 23, z: 171, s: "blocked" });
    assert.equal(v.w.trees[0].cells[0], at(97, 20, 218)); assert.ok(v.w.trees.some(t => !inCore(t.x, t.z)));
    assert.deepEqual(v.ship!.cells, [[-1, 0, 2, M.PLANK]]);
    assert.equal(v.ship!.crew[0].x, 122.2);
    assert.deepEqual(w.glint, [172, 111]);
    assert.deepEqual(view, { x: 139.5, z: 180.5, yaw: 1.2, pitch: 0.6, dist: 82 });
  }
});

test("replacing the Dunes centre leaves no detached palm fronds in the new land", () => {
  const d = legacy();
  d.valley.look = 1;
  const { v } = unpack(d, "sandbox");
  const leaves = new Set<number>();
  for (const t of v.w.trees) for (const i of t.cells) leaves.add(i);
  for (let i = 0; i < v.w.m.length; i++) {
    if (v.w.m[i] === M.LEAF && !inCore(xOf(i), zOf(i))) assert.ok(leaves.has(i), `detached leaf at ${i}`);
  }
});

test("v2 saves keep the actual first day and reject incomplete or incompatible data", () => {
  const v = new Valley(30, false, 2), w = new Wishes(v);
  v.wasY[351] = 47; v.wasM[351] = M.PLANK; v.wasS[351] = 35;
  const d = structuredClone(pack(v, w, {})), { v: q } = unpack(d);
  assert.deepEqual([q.wasY[351], q.wasM[351], q.wasS[351]], [47, M.PLANK, 35]);
  assert.throws(() => unpack({ ...d, version: 3 }), /version/);
  assert.throws(() => unpack({ ...d, dimensions: [144, 64, 144] }), /size/);
  assert.throws(() => unpack({ ...d, world: { ...d.world, m: d.world.m.subarray(1) } }), /Incomplete/);
  assert.throws(() => unpack({ ...d, valley: { ...d.valley, land: { ...v.land, landmark: [] } } }), /Incomplete/);
  assert.throws(() => unpack({ ...d, valley: { ...d.valley, sites: [] } }), /Incomplete/);
  assert.throws(() => unpack({ ...d, valley: { ...d.valley, wasS: undefined } }), /Incomplete/);
  for (const key of ["ids", "stock", "goat", "tick", "hearts", "ideas", "scar"]) {
    assert.throws(() => unpack({ ...d, valley: { ...d.valley, [key]: undefined } }), /Incomplete/, key);
  }
  for (const key of ["stars", "granted", "found", "unlocked", "bar"]) {
    assert.throws(() => unpack({ ...d, wishes: { ...d.wishes, [key]: undefined } }), /Incomplete/, key);
  }
});

function originalMeadow(d: ReturnType<typeof legacy>) {
  delete d.valley.look;
  for (const key of ["dropped", "once", "side", "live"]) Reflect.deleteProperty(d.wishes, key);
}

test("saves from the original Meadow predate landscape selection and terrain scars", () => {
  const d = legacy();
  delete d.valley.scar;
  assert.throws(() => unpack(d, "sandbox"), /Incomplete/);
  originalMeadow(d);
  for (const slot of ["sandbox", "valley"] as const) {
    d.wishes.sandbox = slot === "sandbox";
    const { v, w } = unpack(d, slot);
    assert.equal(v.look, 0); assert.equal(v.scar.length, W * D);
    assert.ok(!v.scar.some(Boolean));
    assert.equal(v.tread[231 * W + 89], 224);
    assert.doesNotThrow(() => unpack(pack(v, w, {}), w.sandbox ? slot : 0));
  }
});

test("the first story checkpoints can retry in the original Meadow only", () => {
  const d = legacy();
  originalMeadow(d);
  delete d.valley.scar;
  d.wishes.sandbox = false;
  const { v, w } = unpack(d, "before");
  assert.equal(v.look, 0); assert.equal(v.seed, 7); assert.equal(w.sandbox, false);
  assert.throws(() => unpack(d, 1), /Incomplete/);
  delete d.valley.hearts;
  assert.throws(() => unpack(d, "before"), /Incomplete/);
});

test("a save must belong to the requested slot before play can autosave it", () => {
  const d = legacy();
  assert.throws(() => unpack(d, 0), /slot/);
  assert.throws(() => unpack(d, "before"), /slot/);
  assert.throws(() => unpack(d, "valley"), /slot/);
  Reflect.deleteProperty(d.wishes, "sandbox");
  assert.throws(() => unpack(d, "sandbox"), /Incomplete/);
  d.wishes.sandbox = false;
  assert.throws(() => unpack(d, "sandbox"), /slot/);
  assert.throws(() => unpack(d, 2), /slot/);
  const { v, w, view } = unpack(d, 0);
  const story = pack(v, w, view);
  assert.doesNotThrow(() => unpack(story, "before"));
  assert.throws(() => unpack(story, 2), /slot/);
  delete story.valley.folk;
  assert.throws(() => unpack(story, 0), /Incomplete/);
  delete d.valley.look;
  assert.throws(() => unpack(d, "before"), /Incomplete/);
  assert.throws(() => unpack(d, 0), /Incomplete/);
  assert.throws(() => unpack(d, "valley"), /Incomplete/);
  originalMeadow(d);
  assert.equal(unpack(d, "valley").v.look, 0);
  Object.assign(d.valley.land as object, { look: 2 });
  assert.throws(() => unpack(d, "valley"), /Incomplete/);
  d.valley.look = 0;
  assert.throws(() => unpack(d, "before"), /Incomplete/);
  Object.assign(d.valley.land as object, { look: 0, seed: 70 });
  assert.throws(() => unpack(d, "before"), /Incomplete/);
});

test("migration credits only gold uncovered by the player", () => {
  const d = legacy();
  d.wishes.gold0 = 1;
  for (const x of [3, 5]) d.world.m[11 * 146 ** 2 + 11 * 146 + x + 1] = M.GOLD;
  const { v, w } = unpack(d, "sandbox");
  assert.ok(w.goldOpen() > 5);
  assert.equal(w.goldOpen() - w.keep().gold0, 1);
  v.tick = 900; w.act("dig", 120, 120); w.step();
  assert.ok(!w.found.has("gold"));
  for (const x of [100, 102]) v.w.set(x, 10, 100, M.GOLD);
  v.tick += 60; w.act("dig", 120, 120); w.step();
  assert.ok(w.found.has("gold"));
});
