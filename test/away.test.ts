import { test } from "node:test";
import assert from "node:assert/strict";
import { TPS, Valley, YEAR } from "../src/game/valley.ts";
import { Wishes } from "../src/game/wishes.ts";
import { pack, unpack } from "../src/save.ts";
import { M } from "../src/sim/mats.ts";
const run = (v: Valley, w: Wishes, s: number) => { for (let k = 0; k < s * TPS; k++) { v.step(); v.w.events.length = 0; v.w.hot.length = 0; v.cues.length = 0; w.step(); } };
/* going away in the middle of it */
for (const [k, name] of ["stars", "giant", "storm", "lava", "geese", "blaze", "spooks", "frost", "snowed in", "snowballs"].entries()) test(`leaving in the middle is no way out: ${name}`, () => {
  let v = new Valley(7), w = new Wishes(v, true); const h = v.hearth(); v.w.set(h.x + 3, h.y + 2, h.z + 3, M.FIRE, 40); v.stock.food = 60; run(v, w, 20); assert.ok(w.summon(k)); run(v, w, k === 6 ? 16 : 35);
  const a = w.open.find(o => o.trouble)!; assert.ok(a, "it has not begun"); assert.ok(!a.verdict, a.verdict); const was = { id: a.id, title: a.title, have: a.have, geese: v.geese.length, spooks: v.spooks.length, blaze: v.blaze.length, vent: v.vent?.t, giant: !!v.giant, shut: v.shut.size, bad: v.clouds.filter(c => c.kind === "storm").length };
  ({ v, w } = unpack(structuredClone(pack(v, w, {})))); run(v, w, 1 / TPS);
  const b = w.open.filter(o => o.trouble); assert.equal(b.length, 1); assert.equal(b[0].id, was.id); assert.equal(b[0].title, was.title); assert.ok(Math.abs(b[0].have - was.have) <= 1, `${b[0].have}, and it was ${was.have}`);
  assert.equal(v.geese.length, was.geese); assert.equal(v.spooks.length, was.spooks); assert.equal(v.blaze.length, was.blaze); assert.equal(!!v.giant, was.giant); assert.equal(v.shut.size, was.shut); assert.equal(v.clouds.filter(c => c.kind === "storm").length, was.bad); if (was.vent) assert.ok(Math.abs(v.vent!.t - was.vent) < 5);
  for (let s = 0; s < 240 && !b[0].verdict; s++) run(v, w, 1); assert.ok(b[0].verdict, "it never ended"); run(v, w, 12); assert.ok(!w.open.some(o => o.trouble && !o.verdict));
});
/* the second time round they have learned something */
const later = (k: number, s = 0) => { const v = new Valley(7), w = new Wishes(v, true); const h = v.hearth(); v.w.set(h.x + 3, h.y + 2, h.z + 3, M.FIRE, 40); v.stock.food = 60; run(v, w, 20); w.troubles = 12; if (k > 6) v.year += YEAR * 3; assert.ok(w.summon(k)); run(v, w, s); return { v, w, o: w.open.find(q => q.trouble)! }; };
test("the king of the geese has to be thrown out twice", () => {
  const { v, o } = later(4, 25), g = v.geese.find(q => q.goose!.boss)!; assert.match(o.text, /KING/); assert.ok(g); for (let k = 0; k < 9; k++) v.swat(g, v.folk[0]); assert.ok(!g.goose!.gone); v.offWith(g); assert.ok(!g.goose!.gone); v.offWith(g); assert.ok(g.goose!.gone);
});
test("with a wind behind it, a fire jumps a ditch, but never a wall", () => {
  const far = (wall: boolean) => { const { v, w } = later(5, 1), [vx, vz] = v.land.village; for (let a = 0; a < 6.284; a += 0.008) for (const r of [24, 24.5, 25, 25.5, 26]) { const x = Math.round(vx + Math.cos(a) * r), z = Math.round(vz + Math.sin(a) * r), g = v.w.ground(x, z); if (wall) { if (g === v.wasY[z * 144 + x]) for (let y = 1; y < 5; y++) v.w.set(x, g + y, z, M.STONE); } else if (g === v.wasY[z * 144 + x]) for (let y = 0; y < 3; y++) v.w.set(x, g - y, z, 0); } const L = v.blaze.filter(b => Math.hypot(b.x - vx, b.z - vz) > 28); /* (one or two may have started on this side of it) */ assert.ok(L.length > 2); let near = 99; for (let s = 0; s < 120 && v.blaze.length; s++) { run(v, w, 1); for (const b of L) near = Math.min(near, Math.hypot(b.x - vx, b.z - vz)); } return near; };
  assert.ok(far(true) > 22, "it got over a wall"); assert.ok(far(false) < 22, "it did not jump");
});
test("nightcaps blow lanterns out, and big stars take two", () => {
  const a = later(6, 2); assert.ok(a.v.spooks.some(s => s.cap)); assert.ok(a.v.spooks.some(s => !s.cap)); const b = later(0); let big = 0; for (let s = 0; s < 120; s++) { run(b.v, b.w, 1); if (b.v.meteors.some(m => m.hp === 2)) big++; } assert.ok(big > 3); const c = later(9); let core = 0; for (let s = 0; s < 60; s++) { run(c.v, c.w, 1); if (c.v.balls.some(q => q.core)) core++; } assert.ok(core > 3);
});
