import { test } from "node:test";
import assert from "node:assert/strict";
import { Valley } from "../src/game/valley.ts";
import { think } from "../src/game/tasks.ts";
import { country } from "../src/sim/country.ts";
import { LAKE_Y, sort } from "../src/sim/gen.ts";
import { FLOOR, M } from "../src/sim/mats.ts";
import { mulberry, noise2, noise3 } from "../src/sim/util.ts";
import { CORE, W, H, D, WEST, NORTH, inCore, at, xOf, yOf, zOf } from "../src/sim/world.ts";

test("terrain and ore noise keep the same values for existing seeds", () => {
  // Sample both sides of the old map origin and a whole-number height.
  assert.equal(noise2(-88 / 14, 102 / 14, 1080), 0.6328092463899725);
  assert.equal(noise3(-13 / 11, 23 / 2.6, -71 / 11, 44), 0.3627030851945231);
  assert.equal(noise3(26.5, 3, -7, 123), 0.531596765271388);
  assert.equal(noise3(320 / 3, 63 / 2.6, -88 / 2.6, 566), 0.3535705744866963);
});

test("the valley has nearly five times the ground and the same ceiling", () => {
  assert.deepEqual([W, H, D], [320, 64, 320]);
  assert.ok(W * D / (CORE * CORE) > 4.9);
  for (const x of [0, W - 1]) for (const z of [0, D - 1]) for (const y of [0, H - 1]) {
    const i = at(x, y, z);
    assert.deepEqual([xOf(i), yOf(i), zOf(i)], [x, y, z]);
  }
});

for (const seed of [7, 30]) for (let look = 0; look < 4; look++) {
  test(`look ${look}, seed ${seed} has a familiar centre and its own destination`, () => {
    const v = new Valley(seed, false, look), { w, land: l } = v;
    const [x, z] = l.landmark, dir = sort(seed).flip ? -1 : 1;
    const [a, b] = country(seed, look).landmark;
    assert.deepEqual(l.landmark, [dir === 1 ? WEST + a : W - 1 - WEST - a, NORTH + b]);
    assert.ok(!inCore(x, z));
    for (const [X, Z] of [l.village, l.peak, l.mesa, l.island, l.lake]) assert.ok(inCore(X, Z));
    assert.deepEqual(l.village, seed === 7 ? [183, 172] : [139, 175]);
    // Mirroring the terrain must also move any previously measured heights.
    for (let Z = 0; Z < D; Z += 13) for (let X = 0; X < W; X += 13) {
      let y = H - 1;
      while (y >= 0 && !FLOOR[w.get(X, y, Z)]) y--;
      assert.equal(w.ground(X, Z), y);
    }
    assert.ok(v.localTrees >= 30 && w.trees.length > v.localTrees);
    assert.ok(w.trees.filter(t => !inCore(t.x, t.z)).every(t => t.cells.every(i => !inCore(xOf(i), zOf(i)))));
    for (const [X, Z] of [[1, 1], [1, D - 2], [W - 2, 1], [W - 2, D - 2]]) {
      assert.equal(w.get(X, 0, Z), M.BEDROCK);
      const y = w.top(X, Z);
      w.set(X, y, Z, M.GLASS); assert.equal(w.get(X, y, Z), M.GLASS);
      w.clear(at(X, y, Z)); assert.equal(w.get(X, y, Z), M.EMPTY);
    }
    /* A seam would run for a whole edge. The odd natural cliff is fine. */
    for (const [X, Z, dx, dz] of [[WEST, NORTH, -1, 0], [WEST + CORE - 1, NORTH, 1, 0], [WEST, NORTH, 0, -1], [WEST, NORTH + CORE - 1, 0, 1]]) {
      let cliffs = 0;
      for (let k = 0; k < CORE; k++) {
        const i = (Z + Math.abs(dx) * k) * W + X + Math.abs(dz) * k;
        if (Math.abs(v.wasY[i] - v.wasY[i + dz * W + dx]) > 3) cliffs++;
      }
      assert.ok(cliffs < CORE / 8);
    }
    const [ix, iz] = l.island;
    for (let k = 0; k < 48; k++) {
      /* A boulder may break the surface, but no spoke can be waded across. */
      assert.ok([12, 13, 14, 15, 16, 17].some(r => {
        const X = ix + Math.round(Math.cos(k * Math.PI / 24) * r), Z = iz + Math.round(Math.sin(k * Math.PI / 24) * r);
        return w.get(X, LAKE_Y - 2, Z) === M.WATER;
      }));
    }
    if (look === 0 || look === 3) {
      const fit = v.fit(look === 0 ? "house" : "tower", x, z);
      assert.ok(fit.ok, fit.why);
      const f = v.folk[0], path = v.nav.path(f.x, f.y, f.z, x, fit.y + 1, z, { near: 2 });
      assert.ok(path && path.length > 70);
      if (look === 0) assert.ok(w.trees.filter(t => t.kind === 2 && Math.hypot(t.x - x, t.z - z) < 26).length >= 6);
      else {
        assert.equal(w.get(x, 47, z - 12), M.STONE);
        assert.equal(w.get(x, 40, z - 12), M.EMPTY);
      }
    } else if (look === 1) {
      assert.equal(w.get(x, LAKE_Y, z), M.WATER);
      assert.equal(w.get(x, 30, z), M.EMPTY);
      assert.equal(w.get(x, 41, z), M.STONE);
    } else {
      assert.ok(w.trees.some(t => t.x === x && t.z === z && t.kind === 1));
      assert.equal(w.get(x + dir * 12, LAKE_Y - 2, z - 8), M.WATER);
      assert.ok(w.ground(x + dir * 23, z - 15) > LAKE_Y);
    }
  });
}

test("a villager can walk to the far grove and put a roof up", () => {
  const random = Math.random;
  try {
    Math.random = mulberry(1986);
    const v = new Valley(7), [x, z] = v.land.landmark;
    const f = v.folk[0], site = v.order("house", v.fit("house", x, z));
    v.stock.wood = v.stock.stone = v.stock.food = 800;
    v.tick = 100; v.mend(site); v.wants.add("build"); f.trade = "builder";
    /* Let a willing builder run their usual tasks to completion, without
       spending the test simulating several minutes of weather. */
    for (let k = 0; k < 20 && !site.done; k++) {
      const job = think(v, f);
      for (let n = 0; n < 8000; n++) {
        v.pathBudget = 2;
        const next = job.next();
        if (next.done) break;
        v.tick += 1 + next.value;
      }
    }
    assert.ok(site.done && site.once);
    assert.ok(Math.hypot(f.x - x, f.z - z) < 18);
    assert.ok(site.cells.some(i => v.w.m[i] === M.THATCH));
  } finally { Math.random = random; }
});
