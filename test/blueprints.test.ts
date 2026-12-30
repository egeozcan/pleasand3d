import { test } from "node:test";
import assert from "node:assert/strict";
import {
  AREA, History, MAX_FILE, MAX_INK, MAX_PLANS, SIDE, VOLUME, blank, brushes, duckBath,
  exportPlan, importPlan, layer, readLibrary, stroke, validName,
} from "../src/game/blueprints.ts";
import { Valley } from "../src/game/valley.ts";
import { Wishes, type ToolId } from "../src/game/wishes.ts";
import { M } from "../src/sim/mats.ts";
import { pack, unpack } from "../src/save.ts";
import { TOOL } from "../src/ui/tools.ts";
import { Paper } from "../src/ui/drawing.ts";

const early = new Set<ToolId>(["wood", "water", "sand"]);

test("the paper stays on grid, zooms around the pointer and reaches all four corners", () => {
  const paper = new Paper();
  assert.deepEqual(paper.at(0.5, 0.5), { x: 16, z: 16 });
  assert.equal(paper.at(1, 0.1), null);
  assert.equal(paper.at(0.2, -0.01), null);
  const anchor = paper.at(0.75, 0.25);
  paper.zoom(8, 0.75, 0.25);
  assert.deepEqual(paper.at(0.75, 0.25), anchor);
  paper.zoom(1);
  assert.equal(paper.span, 4);
  for (const u of [0, 0.99]) for (const v of [0, 0.99]) {
    paper.pan(u * SIDE, v * SIDE);
    assert.deepEqual(paper.at(u, v), { x: u ? 31 : 0, z: v ? 31 : 0 });
  }
  paper.zoom(64);
  assert.deepEqual([paper.x, paper.z, paper.span], [0, 0, SIDE]);
});

test("a whole stroke is reversible, even across a skipped event or another floor", () => {
  const p = blank("Steps"), h = new History(p);
  const a = { x: 2, z: 3 }, b = { x: 6, z: 7 }, i = a.x + a.z * SIDE;
  const pixels = layer(p, 0).slice();
  stroke(pixels, a, b, M.PLANK);
  stroke(pixels, b, b, M.WATER);
  assert.ok(p.cells.every(m => !m), "the valley never sees a stroke in progress");
  assert.ok(h.commit(0, pixels, early));
  assert.deepEqual([...layer(p, 0)].filter(Boolean), [M.PLANK, M.PLANK, M.PLANK, M.PLANK, M.WATER]);
  h.commit(2, layer(p, 0), early);
  stroke(pixels, b, a, M.EMPTY);
  h.commit(2, pixels, early);
  assert.equal(layer(p, 0)[i], M.PLANK);
  assert.equal(layer(p, 2)[i], M.EMPTY);
  assert.equal(h.apply(false), 2);
  assert.deepEqual(layer(p, 2), layer(p, 0));
  assert.equal(h.apply(false), 2);
  assert.equal(h.apply(false), 0);
  assert.ok(p.cells.every(m => !m));
  assert.equal(h.apply(true), 0);
  assert.equal(h.commit(2, pixels, early), false);
  assert.equal(h.apply(true), 2, "a no-op did not destroy redo");
  pixels[i] = M.SAND;
  h.commit(0, pixels, early);
  assert.equal(h.apply(true), undefined);
  for (let k = 0; k < 60; k++) h.commit(0, pixels.fill(k % 2 ? M.EMPTY : M.PLANK), early);
  assert.equal(h.past.length, 50);
});

test("layer copy checks unlocks and over-budget strokes leave no stray blocks or history", () => {
  const p = blank("Imported"), h = new History(p);
  layer(p, 0)[0] = M.GLASS;
  assert.throws(() => h.commit(1, layer(p, 0), early), /locked/);
  assert.ok(h.commit(0, new Uint8Array(AREA), early), "locked ink may still be erased");
  assert.equal(h.apply(false), 0);
  assert.equal(p.cells[0], M.GLASS);
  p.cells.fill(M.PLANK, 0, MAX_INK - 1);
  const before = p.cells.slice(), y = Math.floor(MAX_INK / AREA);
  assert.throws(() => h.commit(y, new Uint8Array(AREA).fill(M.WATER), early), /4096/);
  assert.deepEqual(p.cells, before);
  assert.equal(h.past.length, 0);
  assert.equal(h.future.length, 1);
});

test("the palette agrees with real brushes, and all materials survive a file round trip", () => {
  const p = blank("Moss & <mud>"), n = brushes.size;
  assert.equal(new Set(brushes.values()).size, n);
  for (const [id, m] of brushes) {
    if (TOOL[id].mat !== undefined) assert.equal(m, TOOL[id].mat, id);
    p.cells[m] = m;
  }
  p.cells[VOLUME - 1] = M.PLANK;
  const other = importPlan(exportPlan(p));
  assert.deepEqual(other, p);
  other.cells.fill(0);
  assert.equal(p.cells[VOLUME - 1], M.PLANK);
  const bath = duckBath();
  assert.deepEqual(importPlan(exportPlan(bath)), bath);
  assert.deepEqual(new Set(bath.cells), new Set([M.EMPTY, M.WATER, M.PLANK]));
});

test("2D imports stand upright and use Pleasand material IDs, never the 3D numbering", () => {
  const cells = Array(AREA).fill(0);
  cells[0] = 4; cells[16] = 14; cells[AREA - 1] = 2;
  const file = () => JSON.stringify({ format: "pleasand-blueprint", version: 1, blueprint: { name: "Canal", cells } });
  const p = importPlan(file());
  assert.equal(layer(p, 31)[16 * SIDE], M.PLANK);
  assert.equal(layer(p, 31)[16 * SIDE + 16], M.FAUCET);
  assert.equal(layer(p, 0)[16 * SIDE + 31], M.WATER);
  assert.equal(p.cells.filter(Boolean).length, 3);
  cells[5] = 26;
  assert.throws(() => importPlan(file()), /2D/);
  cells.pop();
  assert.throws(() => importPlan(file()), /32/);
});

test("files and saved libraries are bounded and fail as a whole", () => {
  const p = blank("Gate"), file = (cells: unknown) => JSON.stringify({
    format: "pleasand3d-blueprint", version: 1, blueprint: { name: p.name, cells },
  });
  for (const cells of [null, [null], [[0]], [[0, "wood", 1]], [[0, "water"], [0, "wood"]],
    [[0.1, "wood"]], [["0", "wood"]], [[0, "__proto__"]], [[0, "nuke"]], [[0, 3]], [[-1, "wood"]],
    [[VOLUME, "wood"]], Array.from({ length: MAX_INK + 1 }, (_, k) => [k, "water"])])
    assert.throws(() => importPlan(file(cells)));
  for (const t of ["", "null", "false", "{", "[]", "x".repeat(MAX_FILE + 1), file([]).replace("version\":1", "version\":2")])
    assert.throws(() => importPlan(t));
  for (const name of ["", " One", "A\nB", "a".repeat(41)]) {
    assert.equal(validName(name), false);
    assert.throws(() => importPlan(exportPlan({ ...p, name })));
  }
  assert.ok(validName("a".repeat(40)));
  assert.equal(readLibrary(Array(MAX_PLANS).fill(p)).length, MAX_PLANS);
  for (const bad of [null, {}, Array(MAX_PLANS + 1).fill(p), [p, null], [{ ...p, cells: new Uint8Array(AREA) }]])
    assert.throws(() => readLibrary(bad));
  p.cells[0] = M.GOLD;
  assert.throws(() => readLibrary([p]));
  p.cells.fill(M.PLANK, 0, MAX_INK + 1);
  assert.throws(() => readLibrary([p]));
});

test("blueprints belong to a valley, with an empty library on pre-editor saves", () => {
  const v = new Valley(7), w = new Wishes(v);
  v.blueprints.push(duckBath(), blank("New"));
  const d = structuredClone(pack(v, w, {})), again = unpack(d);
  assert.deepEqual(again.v.blueprints, v.blueprints);
  again.v.blueprints[0].cells.fill(0);
  assert.deepEqual(unpack(d).v.blueprints, v.blueprints);
  assert.equal(again.w.unlocked.has("glass"), false);
  delete d.valley.blueprints;
  assert.deepEqual(unpack(d).v.blueprints, []);
  d.valley.blueprints = [{ name: "Broken", cells: [] }];
  assert.throws(() => unpack(d), /blueprint/);
});
