import { test } from "node:test";
import assert from "node:assert/strict";
import { TPS, Valley } from "../src/game/valley.ts";
import { Wishes } from "../src/game/wishes.ts";
import { begin, moments, spotOf, type MomentKind } from "../src/game/moments.ts";
import { helps, later } from "../src/game/ahead.ts";
import { M } from "../src/sim/mats.ts";
const run = (v: Valley, w: Wishes, s: number) => { for (let k = 0; k < s * TPS; k++) { v.step(); v.w.events.length = 0; v.w.hot.length = 0; v.cues.length = 0; w.step(); } };
const start = (seed: number) => { const v = new Valley(seed), w = new Wishes(v), h = v.hearth(); v.w.set(h.x + 3, h.y + 2, h.z + 3, M.FIRE, 40); v.stock.food = 60; v.stock.wood = 300; w.granted.push("fire"); w.cool = 1e9; w.troubleT = 1e9; w.momentT = 1e9; w.star(5); w.open.length = 0; for (let k = 0; k < 3; k++) v.addFolk(v.land.village[0] + k * 2, v.land.village[1] + 6); run(v, w, 70); return { v, w }; };
/* the small things in between */
test("each of the small things can begin, says where it is, and is over in the end by itself", () => {
  for (const k of ["treed", "goldstar", "lost"] as MomentKind[]) { const { v, w } = start(7); v.clock = Math.floor(v.clock / 9000) * 9000 + 3600; assert.ok(begin(w, k), k); assert.ok(spotOf(w), k); const n = v.folk.length; for (let s = 0; s < 120 && w.moment; s++) run(v, w, 1); assert.equal(w.moment, null, k); if (k === "lost") assert.equal(v.folk.length, n - 1); assert.equal(w.helped, 0, k); }
});
test("a stranger who is carried in stays, with a trade", () => {
  const { v, w } = start(7), s = w.stars; assert.ok(begin(w, "lost")); const f = w.moment!.f!; run(v, w, 1); f.x = v.land.village[0] + 6; f.z = v.land.village[1] + 6; f.y = v.nav.surface(Math.floor(f.x), Math.floor(f.z)); moments(w); assert.equal(w.moment, null); assert.ok(v.folk.includes(f)); assert.ok(f.trade); assert.equal(w.stars, s + 1);
});
test("a golden star caught in the air pays, and one that is not leaves its gold in the hills", () => {
  const { v, w } = start(3), g = v.stock.gold; assert.ok(begin(w, "goldstar")); run(v, w, 1); v.meteors.find(m => m.gold)!.hit = true; run(v, w, 1); assert.equal(v.stock.gold, g + 6); assert.equal(w.moment, null);
  const count = () => { let n = 0; for (const m of v.w.m) if (m === M.GOLD) n++; return n; }, a = count(); assert.ok(begin(w, "goldstar")); for (let s = 0; s < 60 && w.moment; s++) run(v, w, 1); run(v, w, 3); assert.ok(count() > a, `${count()} of ${a}`);
});
test("nobody is told to build what nobody has thought of", () => {
  const { v } = start(7); v.ideas.clear(); for (let k = 0; k < 10; k++) { const l = helps(v, k, null); assert.ok(l.length > 1, `${k}`); assert.ok(!l.some(h => /WATCHTOWER|Stone houses|LIGHTHOUSE|scarf/.test(h.text)), `${k}`); } assert.ok(later(v, 0, null).includes("a watchtower"));
});
