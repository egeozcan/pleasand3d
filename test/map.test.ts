import { test } from "node:test";
import assert from "node:assert/strict";
import { D, H, W, World, at } from "../src/sim/world.ts";
import { M } from "../src/sim/mats.ts";
import { LOOKS } from "../src/sim/looks.ts";
import { LANDMARKS, mapPoint, terrain } from "../src/ui/map.ts";
import { iconNames, pixels } from "../src/ui/icons.ts";
import { TOOL } from "../src/ui/tools.ts";

test("the field map covers every tile, including the last row and column", () => {
  assert.deepEqual(mapPoint(0, 0), [0, 0]);
  assert.deepEqual(mapPoint(1, 1), [W - 1, D - 1]);
  assert.deepEqual(mapPoint(-0.2, 1.1), [0, D - 1]);
  for (let x = 0; x < W; x++) {
    const z = D - x - 1;
    assert.deepEqual(mapPoint((x + 0.5) / W, (z + 0.5) / D), [x, z]);
  }
});

test("the map shows edits, tree crowns and water depth in the valley's own colours", () => {
  const w = new World();
  for (let z = 0; z < 5; z++) for (let x = 0; x < 5; x++) {
    w.set(x, 20, z, M.STONE);
    w.set(x, 21, z, M.WATER);
  }
  for (let y = 12; y <= 20; y++) w.set(2, y, 2, M.WATER);
  w.set(W - 1, 40, D - 1, M.STONE);
  const read = (map: Uint8ClampedArray, x: number, z: number) => {
    const pos = (z * W + x) * 4;
    return Array.from(map.slice(pos, pos + 3));
  };
  const last = (map: Uint8ClampedArray) => read(map, W - 1, D - 1);
  const first = terrain(w, 0);
  assert.equal(first.length, W * D * 4);
  assert.equal(first.at(-1), 255);
  const shore = read(first, 4, 1), shallow = read(first, 1, 1), deep = read(first, 2, 2);
  assert.ok(shore[0] > shallow[0] && shallow[0] > deep[0]);
  assert.notDeepEqual(last(first), last(terrain(w, 1)));
  w.set(W - 1, H - 2, D - 1, M.BLOSSOM);
  w.set(W - 1, H - 1, D - 1, M.GAS);
  const blossom = last(terrain(w, 0));
  assert.ok(blossom[0] > blossom[2] && blossom[2] > blossom[1]);
  w.set(W - 1, H - 2, D - 1, M.THATCH);
  const thatch = last(terrain(w, 0));
  assert.ok(thatch[0] > thatch[1] && thatch[1] > thatch[2]);
  w.set(W - 1, H - 2, D - 1, M.EMPTY);
  assert.deepEqual(last(terrain(w, 0)), last(first));
});

test("the map keeps an empty column at ground level as its cached top changes", () => {
  const w = new World();
  w.set(0, 1, 0, M.STONE);
  const strip = () => terrain(w, 0).slice(0, 12);
  const empty = strip();
  w.set(1, H - 1, 0, M.FIRE);
  w.set(1, 3, 0, M.FLOWER);
  assert.deepEqual(strip(), empty);
  w.set(1, 2, 0, M.BRICK);
  assert.notDeepEqual(strip(), empty);
  for (const y of [H - 1, 3, 2]) w.clear(at(1, y, 0));
  assert.deepEqual(strip(), empty);
});

test("all tools, speeds and map controls have distinct sprites with a transparent border around the corners", () => {
  const names = iconNames();
  assert.equal(LANDMARKS.length, LOOKS.length);
  const expected = [...Object.values(TOOL).map(t => t.icon), ...LANDMARKS.map(([id]) => id), "peak", "island", "map", "home",
    "needle", "tilt", "bag", "lock", "build", "undo", "pause", "play", "fast", "faster", "world", "book", "gear", "roofs"];
  assert.equal(new Set(expected).size, expected.length);
  for (const id of expected) assert.ok(names.includes(id), id);
  const seen = new Set<string>();
  for (const id of names) {
    const art = pixels(id);
    assert.equal(art.length, 256, id);
    assert.ok(art.every(c => c === "" || /^#[0-9a-f]{6}$/i.test(c)), id);
    assert.ok(art.filter(Boolean).length > 20, id);
    assert.ok([0, 15, 240, 255].every(k => !art[k]), id);
    assert.ok(!seen.has(art.join(",")), id);
    seen.add(art.join(","));
  }
});
