import { test } from "node:test";
import assert from "node:assert/strict";
import { TPS, Valley, YEAR } from "../src/game/valley.ts";
import { Wishes } from "../src/game/wishes.ts";
import { M } from "../src/sim/mats.ts";
const light = (v: Valley) => { const h = v.hearth(); v.w.set(h.x + 3, h.y + 2, h.z + 3, M.FIRE, 40); };
const run = (v: Valley, w: Wishes, s: number) => { for (let k = 0; k < s * TPS; k++) { v.step(); v.w.events.length = 0; v.cues.length = 0; w.step(); } };
const quiet = (seed: number) => { const v = new Valley(seed), w = new Wishes(v); light(v); v.stock.food = 200; w.troubleT = 1e9; w.cool = 1e9; w.open.length = 0; return { v, w }; };

test("a fire behind a good wall sees the winter out by itself", () => {
  const { v, w } = quiet(11), h = v.hearth(); for (let y = 1; y < 6; y++) for (let k = -5; k <= 11; k++) for (const [x, z] of [[k, -5], [k, 11], [-5, k], [11, k]]) v.w.set(h.x + x, h.y + y, h.z + z, M.BRICK);
  v.year = Math.round((YEAR * 8) / 14); for (let k = 0; k < 90 && !w.open.some(o => o.trouble); k++) run(v, w, 1); const o = w.open.find(q => q.trouble)!; assert.ok(o, "no frost"); for (let k = 0; k < 170 && !o.verdict; k++) { if (!h.lit) light(v); run(v, w, 1); } assert.equal(o.stars, 3, o.verdict); assert.ok(!o.failed);
});
test("a duck is only judged once", () => {
  const { v, w } = quiet(7); w.stars = 12; w.troubles = 1; for (let k = 0; k < 3; k++) v.addFolk(70 + k, 70); w.troubleT = 1; run(v, w, 0.1); const o = w.open.find(q => q.trouble)!; assert.equal(o.id, "giant"); w.troubleT = 1e9;
  const n = w.stars; let told = 0; w.act("seed", v.giant!.x, v.giant!.z); v.note("egg"); for (let k = 0; k < 60 * TPS; k++) { if (k === 8) v.giant = null; v.step(); v.w.events.length = 0; v.cues.length = 0; w.step(); told += w.bag.filter(b => b.k === "verdict").length; w.bag.length = 0; }
  assert.equal(told, 1); assert.equal(w.story.filter(s => /duck/i.test(s.s)).length, 1); assert.ok(w.stars >= n + o.stars, `${n} and ${o.stars} make ${w.stars}`);
});
test("tools come one at a time, however many stars there are", () => {
  const { v, w } = quiet(3); const had = w.unlocked.size; w.star(20); run(v, w, 1); assert.equal(w.unlocked.size, had + 1); run(v, w, 6); assert.equal(w.unlocked.size, had + 1); run(v, w, 40); assert.ok(w.unlocked.size > had + 2 && w.unlocked.size < had + 6, String(w.unlocked.size - had));
});
test("a wish nobody wants is put away for another one", () => {
  const { v, w } = quiet(5); w.stars = 12; w.granted.push("look", "fire", "lift", "pond", "trees", "plot", "houses"); w.cool = 1; run(v, w, 14); const o = w.open.find(q => ["island", "goat", "fly"].includes(q.id))!; assert.ok(o); o.born -= TPS * 60 * 9; o.have = 0; run(v, w, 3); assert.ok(!w.open.includes(o), o.id); run(v, w, 20); assert.ok(!w.open.some(q => q.id === o.id), "back already");
});
