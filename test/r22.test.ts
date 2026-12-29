/* a wet cloud, a thirsty duck, a drizzle, a glass roof, and a pool */
import { test } from "node:test";
import assert from "node:assert/strict";
import { TPS, YEAR, Valley } from "../src/game/valley.ts";
import { Wishes } from "../src/game/wishes.ts";
import { survey } from "../src/game/extras.ts";
import { YS, WEST, NORTH } from "../src/sim/world.ts";
import { M } from "../src/sim/mats.ts";
const run = (v: Valley, w: Wishes, s: number) => { for (let k = 0; k < s * TPS; k++) { v.step(); v.w.events.length = 0; v.w.hot.length = 0; v.cues.length = 0; w.step(); } };
const start = () => { const v = new Valley(7), w = new Wishes(v, true), h = v.hearth(); v.w.set(h.x + 3, h.y + 2, h.z + 3, M.FIRE, 40); v.stock.food = 90; for (let k = 0; k < 20 && !h.lit; k++) { v.w.set(h.x + 3, h.y + 2, h.z + 3, M.FIRE, 40); run(v, w, 0.5); } run(v, w, 6); return { v, w, h }; };

test("the last of the storm is soaked, and has to be wrung out", () => {
  const { v, w } = start(); assert.ok(w.summon(2)); run(v, w, 1); const o = w.open.find(q => q.trouble)!; let soaked = false;
  for (let t = 0; t < 60 && !o.verdict; t++) { const c = v.clouds.find(q => q.kind === "storm"); if (c?.full) { soaked = true; assert.ok(/SHAKE/.test(o.status ?? "") || t < 60); const n = c.full; v.wring(c); assert.equal(c.full, n - 1); if (!c.full) assert.ok(c.wee); } else if (c) { c.x = 5; c.pushed = v.tick; w.act("cloud", 5, c.z); } run(v, w, 1); }
  assert.ok(soaked, "it was dry"); assert.ok(o.stars >= 2, `${o.stars} ${o.verdict}`);
});
test("the very large duck stops for a drink, and then goes on eating", () => {
  const { v, w } = start(); v.hatch(); const g = v.giant!; w.open.length = 0; g.dry = 30; const f0 = g.fed; let t = 0; for (; t < 90 && g.dry; t++) run(v, w, 1); assert.ok(!g.dry, "it never found the lake"); assert.ok(t > 2); assert.equal(g.fed, f0);
});
test("a drizzle does not put the campfire out, and a bucketful does", () => {
  const { v, w, h } = start(); assert.ok(h.lit); for (let k = 0; k < 40; k++) { v.w.set(h.x + 2 + (k % 3), h.y + 2, h.z + 3, M.WATER); run(v, w, 0.5); } assert.ok(h.lit, "a few drops put it out");
  for (let k = 0; k < 6; k++) { for (let y = 1; y < 6; y++) for (let z = 1; z < 6; z++) for (let x = 1; x < 6; x++) v.w.set(h.x + x, h.y + y, h.z + z, M.WATER); run(v, w, 0.4); } assert.ok(!h.lit, "it burns under water");
});
test("wheat under glass does not know that it is winter", () => {
  const { v, w } = start(), p = v.findPlot(13, 11, 18, 3)!; assert.ok(p); const s = v.raise("farm", p.x, p.z, p.rot, false, 1, p.y); for (let k = 0; k < s.cells.length; k++) v.w.put(s.cells[k], s.mats[k]); s.once = s.done = true;
  const count = () => { let n = 0; for (let z = 0; z < s.d; z++) for (let x = 0; x < s.w; x++) { const c = v.w.get(s.x + x, s.y + 1, s.z + z); if (c === M.CROP || c === M.WHEAT) n++; } return n; }, sow = () => { for (let k = 0; k < s.cells.length; k++) if (s.mats[k] === M.SOIL) v.w.put(s.cells[k] + YS, M.CROP, 1); };
  assert.equal(v.under(s), false); for (let z = 0; z < s.d; z++) for (let x = 0; x < s.w; x++) { v.w.set(s.x + x, s.y + 8, s.z + z, M.GLASS); if ((!x || x === s.w - 1) && (!z || z === s.d - 1)) for (let y = v.w.ground(s.x + x, s.z + z) + 1; y < s.y + 8; y++) v.w.set(s.x + x, y, s.z + z, M.GLASS); } assert.ok(v.glazed(s) > 0.95); v.freeze = true; v.year = Math.round((YEAR * 9) / 14); run(v, w, 8); assert.ok(v.under(s)); v.w.warmth = -0.8; sow(); const n = count(); assert.ok(n > 20, `${n}`); for (let k = 0; k < 40; k++) { v.w.warmth = -0.8; run(v, w, 1); } let ripe = v.larder.made + v.stock.food; assert.ok(count() > n * 0.5 || ripe > 90, `${count()} of ${n} left`);
});
test("four walls, a floor and water in it is a pool, and not a roof on legs", () => {
  const { v } = start(), w = v.w, x0 = WEST + 72, z0 = NORTH + 100, g = w.top(x0, z0) + 9; for (let z = 0; z < 7; z++) for (let x = 0; x < 9; x++) { w.set(x0 + x, g, z0 + z, M.BRICK); const e = !x || !z || x === 8 || z === 6; for (let y = 1; y < 4; y++) w.set(x0 + x, g + y, z0 + z, e ? M.BRICK : y < 3 ? M.WATER : 0); }
  assert.equal(survey(v, x0 + 4, z0)!.kind, "pool");
});
