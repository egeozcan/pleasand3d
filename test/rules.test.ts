import { test } from "node:test";
import assert from "node:assert/strict";
import { TPS, Valley, YEAR } from "../src/game/valley.ts";
import { Wishes } from "../src/game/wishes.ts";
import { M } from "../src/sim/mats.ts";
import { LAKE_Y } from "../src/sim/gen.ts";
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
test("a bridge gets somebody to the island, however long ago it was built", () => {
  const { v, w } = quiet(7), [ix, iz] = v.land.island, [vx, vz] = v.land.village, y = LAKE_Y + 1; for (let k = 0; k <= 80; k++) { const x = Math.round(vx + (ix - vx) * (k / 80)), z = Math.round(vz + (iz - vz) * (k / 80)); if (k < 16) continue; for (let q = -2; q <= 2; q++) for (let p = -2; p <= 2; p++) { const g = v.w.ground(x + p, z + q); if (g <= LAKE_Y || v.w.get(x + p, y, z + q) === M.WATER || v.w.get(x + p, LAKE_Y, z + q) === M.WATER) v.w.set(x + p, y, z + q, M.PLANK); } }
  w.granted.push("look", "fire", "lift", "plot", "pond", "trees", "goat"); w.stars = 5; w.cool = 1; run(v, w, 3); assert.ok(w.open.some(o => o.id === "island"), w.open.map(o => o.id).join()); for (let k = 0; k < 150 && !w.granted.includes("island"); k++) run(v, w, 1); assert.ok(w.granted.includes("island"));
});
test("a feast is eaten, and nobody misses it", () => { const { v, w } = quiet(4); for (let k = 0; k < 4; k++) v.addFolk(v.land.village[0] + k, v.land.village[1]); for (let k = 0; k < 20 && !v.hearth().lit; k++) { light(v); run(v, w, 1); } assert.ok(v.hearth().lit, "no campfire"); v.clock = Math.round(9000 * 0.785); v.stock.food = 60; const n = v.folk.length; run(v, w, 12); assert.ok(v.feast > v.tick, "no feast"); assert.ok(v.stock.food < 60 - n, String(v.stock.food)); });
test("wishes that come round again ask for more", () => {
  const { v, w } = quiet(2); w.stars = 40; w.granted.push("fly"); const make = (id: string) => (w as unknown as { makers: { id: string; make: () => { title: string; text: string; need: number } }[] }).makers.find(m => m.id === id)!.make();
  for (const id of ["trees2", "ducks2", "mark2", "bath2", "snow2"]) { const a = make(id); w.granted.push(id); const b = make(id); assert.notEqual(a.title, b.title, id); assert.notEqual(a.text, b.text, id); assert.ok(b.need > a.need, id); } void v;
});
test("a pool on stilts is a bath with a view", () => {
  const { v, w } = quiet(6); w.stars = 14; const [vx, vz] = v.land.village, y = v.w.ground(vx, vz) + 11; for (let z = -6; z <= 6; z++) for (let x = -6; x <= 6; x++) { v.w.set(vx + x, y, vz + z, M.BRICK); if (Math.abs(x) === 6 || Math.abs(z) === 6) v.w.set(vx + x, y + 1, vz + z, M.BRICK); else v.w.set(vx + x, y + 1, vz + z, M.WATER); }
  const m = (w as unknown as { makers: { id: string; make: () => Parameters<Wishes["add"]>[0] }[] }).makers.find(q => q.id === "bath2")!.make(); w.add(m, "bath2"); run(v, w, 3); assert.ok(w.granted.includes("bath2"));
});
