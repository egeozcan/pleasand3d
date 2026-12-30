import { test } from "node:test";
import assert from "node:assert/strict";
import { Nav } from "../src/game/nav.ts";
import { Valley } from "../src/game/valley.ts";
import { exposedGold, Wishes } from "../src/game/wishes.ts";
import { pack, unpack } from "../src/save.ts";
import { M } from "../src/sim/mats.ts";
import { mulberry } from "../src/sim/util.ts";
import { D, H, W, World, at } from "../src/sim/world.ts";

test("a route can end directly above its start, and the next route sees changed terrain", () => {
  const w = new World(), nav = new Nav(w);
  // A staircase up to a bridge over the first step.
  for (const [x, y, z] of [
    [10, 3, 10], [11, 3, 10], [12, 3, 10], [13, 3, 10], [14, 4, 10], [14, 5, 11],
    [14, 6, 12], [13, 7, 12], [12, 8, 12], [11, 9, 12], [10, 10, 12], [10, 11, 11], [10, 12, 10],
  ]) w.set(x, y - 1, z, M.STONE);
  const climb = (toes = false) => nav.path(10, 3, 10, 10, 12, 10, { dry: true, toes });
  const path = climb();
  assert.equal(path?.at(0), at(10, 3, 10));
  assert.equal(path?.at(-1), at(10, 12, 10));
  w.set(11, 3, 10, M.WATER);
  assert.equal(climb(), null);
  assert.deepEqual(climb(true), path);
  w.set(11, 4, 10, M.WATER);
  assert.equal(climb(true), null);
  w.clear(at(11, 2, 10));
  assert.equal(nav.stand(11, 3, 10), 3);
  assert.ok(nav.path(10, 3, 10, 10, 12, 10));
});

test("a blocked route reports the same hint as a shorter partial search", () => {
  const w = new World(), nav = new Nav(w);
  for (let x = 1; x <= 8; x++) w.set(x, 2, 10, M.TURF);
  for (const max of [3, 20]) {
    const partial = nav.path(1, 3, 10, 10, 3, 10, { partial: true, max });
    const hints: number[] = [], hint = { max, show: (i: number) => hints.push(i) };
    assert.equal(nav.path(1, 3, 10, 10, 3, 10, { hint }), null);
    assert.deepEqual(hints, [partial!.at(-1)]);
    assert.ok(nav.path(1, 3, 10, 8, 3, 10, { hint }));
    assert.equal(hints.length, 1, "no hint for a complete path");
  }
});

test("the building search stays inside the valley and sees a new pass on its next survey", () => {
  const v = new Valley(11), { w } = v;
  for (let z = 0; z < D; z++) {
    for (let y = 0; y < H; y++) w.m.fill(y === 4 ? M.TURF : M.EMPTY, at(0, y, z), at(0, y, z) + W);
    w.m[at(35, 10, z)] = M.STONE;
  }
  w.resetTerrainCache();
  v.tick = 200;
  assert.ok(v.reachable(W - 20, D - 20, 4, 4));
  assert.equal(v.reachable(15, 15, 4, 4), false, "the cliff separates the two sides");
  w.clear(at(35, 10, 30));
  v.tick += 151;
  assert.ok(v.reachable(15, 15, 4, 4));
});

test("a busy turn needs one island search and one gold scan, including the discovery check", t => {
  const random = Math.random;
  t.after(() => { Math.random = random; });
  Math.random = mulberry(11);
  const v = new Valley(11), w = new Wishes(v), f = v.folk[0];
  const open = ["island", "gold"].map(id => ({ id, who: f.name, folk: f.id, text: id, born: 0, have: 0 }));
  w.restore({ ...w.keep(), open, gold0: 1 });
  const paths = t.mock.method(v.nav, "path"), scans = t.mock.method(w, "goldOpen");
  v.tick = 360;
  w.act("dig", ...v.land.lake);
  for (let i = 0; i < 10; i++) v.note("painted");
  v.note("golddug", 0, 0, 0, 4);
  w.step();
  assert.equal(paths.mock.callCount(), 1);
  assert.ok(w.halt, "the unfinished bridge still gets a marker");
  assert.equal(scans.mock.callCount(), 1);
  assert.ok(w.found.has("gold"));
  assert.equal(w.open.find(o => o.id === "gold")?.have, 4);
});

test("the road and digging wishes survey the valley once even with many queued events", t => {
  const v = new Valley(11), w = new Wishes(v), f = v.folk[0];
  const open = ["road2", "deep2"].map(id => ({ id, who: f.name, folk: f.id, text: id, born: 0, have: 0 }));
  w.restore({ ...w.keep(), open, gold0: 1 });
  const paths = t.mock.method(v.nav, "path");
  const floor = v.wasY[8 * W + 8], top = v.w.top.bind(v.w);
  for (let y = H - 1; y > floor - 6; y--) v.w.clear(at(8, y, 8));
  // Count visits to the hole without retaining a mock call for every tile.
  let visits = 0;
  v.w.top = (x, z) => {
    if (x === 8 && z === 8) visits++;
    return top(x, z);
  };
  v.tick = 360;
  for (let i = 0; i < 8; i++) v.note("painted");
  w.step();
  assert.equal(paths.mock.callCount(), 1);
  assert.equal(visits, 1);
  assert.equal(w.open.find(o => o.id === "deep2")?.have, 6);
});

test("a measured zero survives saving between exposing gold and the next discovery check", t => {
  const v = new Valley(7), w = new Wishes(v, true);
  const m = v.w.m;
  for (let i = m.indexOf(M.GOLD); i >= 0; i = m.indexOf(M.GOLD, i + 1)) m[i] = M.STONE;
  v.tick = 320;
  const scans = t.mock.method(w, "goldOpen");
  for (; v.tick < 359; v.tick++) w.step();
  assert.equal(scans.mock.callCount(), 1);
  assert.equal(w.keep().gold0, 0);
  for (let x = 20; x < 23; x++) v.w.set(x, 57, 20, M.GOLD);
  const restored = unpack(structuredClone(pack(v, w, {})), "sandbox");
  for (const game of [{ v, w }, restored]) {
    assert.equal(game.v.tick, 359);
    game.v.tick++;
    game.w.act("dig", 20, 20); game.w.step();
    assert.ok(game.w.found.has("gold"));
    assert.equal(game.w.keep().gold0, 0);
  }
  assert.equal(scans.mock.callCount(), 2);
});

test("older saves without the measurement flag keep nonzero baselines and recheck zero", () => {
  const v = new Valley(7), w = new Wishes(v, true);
  v.tick = 360;
  assert.ok(w.goldOpen() > 3);
  for (const gold0 of [0, 1]) {
    const saved = structuredClone(w.keep());
    Reflect.deleteProperty(saved, "goldMeasured");
    const loaded = new Wishes(v, true);
    loaded.restore({ ...saved, gold0 });
    loaded.act("dig", 20, 20); loaded.step();
    assert.equal(loaded.found.has("gold"), gold0 !== 0);
    assert.equal(loaded.keep().gold0, gold0 || w.goldOpen());
  }
});

test("gold counts exclude the padded rim and only check sides and the top for air", () => {
  const width = 8, depth = 11, row = width + 2, layer = row * (depth + 2);
  const m = new Uint8Array(layer * 66);
  const cell = (x: number, y: number, z: number) => (y + 1) * layer + (z + 1) * row + x + 1;
  m[cell(1, 1, 1)] = m[cell(width - 2, 57, depth - 2)] = M.GOLD;
  for (const x of [-1, 0, width - 1, width]) m[cell(x, 12, 3)] = M.GOLD;
  for (const z of [-1, 0, depth - 1, depth]) m[cell(2, 13, z)] = M.GOLD;
  for (const y of [0, 58]) m[cell(2, y, 4)] = M.GOLD;
  const i = cell(4, 20, 4);
  m[i] = M.GOLD;
  for (const d of [1, -1, row, -row, layer]) m[i + d] = M.STONE;
  assert.equal(exposedGold(m, width, depth), 2);
  m[i + layer] = M.EMPTY;
  assert.equal(exposedGold(m, width, depth), 3);
});
