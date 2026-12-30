import { test } from "node:test";
import assert from "node:assert/strict";
import { LightBox } from "../src/render/light.ts";
import { M } from "../src/sim/mats.ts";
import { C, CX, CZ, D, H, W, World } from "../src/sim/world.ts";

function cell(x: number, y: number, z: number) {
  return (((y >> 2) * (D / 4) + (z >> 2)) * (W / 4) + (x >> 2)) * 4;
}
function chunk(x: number, y: number, z: number) {
  return (Math.floor(y / C) * CZ + Math.floor(z / C)) * CX + Math.floor(x / C);
}
function advance(l: LightBox, n: number) {
  for (let k = 0; k < n; k++) l.spread();
  l.upload();
}

test("settled lighting and non-emitting liquid edits don't re-upload the light volume", () => {
  const w = new World(), l = new LightBox();
  advance(l, 32);
  assert.equal(l.cur[cell(10, 0, 3) + 3], 1);
  const version = l.tex.version;
  w.set(3, 5, 1, M.WATER);
  l.scan(w, 0);
  advance(l, 2);
  assert.equal(l.tex.version, version);
});

test("light crosses chunk boundaries a cell at a time, then fades when its source is removed", () => {
  const w = new World(), l = new LightBox(), i = cell(16, 16, 16);
  w.set(15, 16, 16, M.LAMP);
  l.scan(w, chunk(15, 16, 16));
  advance(l, 1);
  assert.equal(l.cur[i], 0);
  advance(l, 1);
  assert.ok(l.cur[i] > 0.05 && l.data[i] > 0);
  w.set(15, 16, 16, M.EMPTY);
  l.scan(w, chunk(15, 16, 16));
  advance(l, 80);
  assert.ok(l.cur[i] < 0.001);
  const version = l.tex.version;
  advance(l, 1);
  assert.equal(l.tex.version, version);
});

test("a flash at a world corner has no wrap-around, fades, and leaves no light in the next valley", () => {
  const l = new LightBox();
  l.add(0, H - 1, 0, 10, 5, 1);
  advance(l, 1);
  const i = cell(0, H - 1, 0);
  assert.equal(l.cur[i], 10);
  advance(l, 1);
  assert.ok(l.cur[i] < 10 && l.cur[i + 4] > 0);
  assert.equal(l.cur[cell(W - 1, H - 1, 0)], 0);
  assert.equal(l.cur[cell(0, H - 1, D - 1)], 0);
  l.add(0, H - 1, 0, 20, 2, 1);
  l.reset(false);
  advance(l, 24);
  assert.equal(l.cur[i], 0);
  assert.equal(l.data[i], 0);
  assert.equal(l.cur[i + 3], 1);
});

test("a roof changes the skylight below it and windows respond to dusk and dawn", () => {
  const w = new World(), l = new LightBox(), i = cell(0, 8, 0);
  l.reset(false);
  advance(l, 24);
  assert.equal(l.cur[i + 3], 1);
  for (let y = 12; y < 16; y++) for (let z = 0; z < 4; z++) for (let x = 0; x < 4; x++) w.set(x, y, z, M.STONE);
  w.set(0, 8, 0, M.WINDOW);
  l.scan(w, 0);
  advance(l, 32);
  assert.ok(l.cur[i + 3] < 0.9);
  const day = l.cur[i];
  l.setNight(w, true);
  advance(l, 32);
  assert.ok(l.cur[i] > 3 * day);
  l.setNight(w, false);
  advance(l, 64);
  assert.ok(Math.abs(l.cur[i] - day) < 0.001);
});
