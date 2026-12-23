import { test } from "node:test";
import assert from "node:assert/strict";
import { TPS, Valley } from "../src/game/valley.ts";
import { Wishes } from "../src/game/wishes.ts";
import { COMING, helps } from "../src/game/ahead.ts";
import { M } from "../src/sim/mats.ts";
const run = (v: Valley, w: Wishes | null, s: number) => { for (let k = 0; k < s * TPS; k++) { v.step(); v.w.events.length = 0; v.cues.length = 0; if (w) w.step(); else v.notes.length = 0; } };
const start = (seed: number) => { const v = new Valley(seed), w = new Wishes(v); const h = v.hearth(); v.w.set(h.x + 3, h.y + 2, h.z + 3, M.FIRE, 40); v.stock.food = 400; v.stock.wood = 400; w.granted.push("fire"); w.cool = 1e9; w.open.length = 0; run(v, w, 1); return { v, w }; };
/* what is on its way, and what is to be done about it */
test("what is announced is what comes, and it can be told to hurry up", () => {
  const { v, w } = start(7); w.troubleT = TPS * 100; for (let n = 0; n < 4; n++) { const h = v.nearest("house", v.land.village[0] + 14 * (n % 2 ? 1 : -1), v.land.village[1] + 14 * (n > 1 ? 1 : -1)); if (h.ok) { const s = v.order("house", h); if (s) v.w.touch(s.cells[0]); } }
  const c = w.coming()!; assert.ok(c, "nothing is coming"); assert.ok(c.secs > 60 && c.secs <= 100, String(c.secs)); assert.equal(c.can, true); assert.ok(COMING[c.kind]);
  assert.equal(w.bring(), true); run(v, w, 1); const o = w.open.find(q => q.trouble); assert.ok(o, "it never came"); assert.equal(o.title, "Falling stars"); assert.equal(c.kind, 0); assert.equal(w.coming(), null); assert.equal(w.bring(), false);
});
test("a guard, a wall and a heap of firewood are noticed", () => {
  const { v, w } = start(7); for (let k = 0; k < COMING.length; k++) { const l = helps(v, k, w.line(k)); assert.ok(l.length > 1, COMING[k].name); for (const q of l) assert.ok(q.text && q.icon); }
  const guard = (k: number) => helps(v, k, null).find(q => q.text.startsWith("A GUARD"))!.ok; assert.equal(guard(4), false); v.folk[0].trade = "guard"; assert.equal(guard(4), true); assert.equal(helps(v, 0, null).find(q => q.icon === "wood")!.ok, true); v.stock.wood = 3; assert.equal(helps(v, 0, null).find(q => q.icon === "wood")!.ok, false);
  /* the lava: posts show the gaps, and a wall two high where the posts are closes them */
  const l = w.line(3)!; assert.equal(l.n, 0); assert.ok(l.gaps.length > 4); const [a, b] = [l.gaps[0], l.gaps.at(-1)!]; for (let k = 0; k <= 60; k++) { const x = Math.round(a[0] + (b[0] - a[0]) * k / 60), z = Math.round(a[2] + (b[2] - a[2]) * k / 60); for (let q = 0; q < 2; q++) for (let p = 0; p < 2; p++) { const g = v.wasY[(z + q) * 144 + x + p]; for (let y = 1; y < 4; y++) v.w.set(x + p, g + y, z + q, M.BRICK); } }
  run(v, w, 1); const m = w.line(3)!; assert.ok(m.n >= m.need, `${m.n} of ${m.need}`);
});
test("lightning goes for the tall one", () => {
  const { v } = start(9), t = v.nearest("tower", v.land.village[0] + 16, v.land.village[1]); v.ideas.add("watch"); const s = v.order("tower", t); assert.ok(s); for (let k = 0; k < s.cells.length; k++) v.w.set(s.cells[k] % 144, Math.floor(s.cells[k] / (144 * 144)), Math.floor(s.cells[k] / 144) % 144, s.mats[k]); s.next = s.built = s.cells.length; s.done = s.once = true;
  assert.ok(v.rod()); let hit = 0; for (let k = 0; k < 40; k++) { v.w.events.length = 0; v.bolt(30, 30, true); if (v.w.events.some(e => e.t === "zap")) hit++; } assert.ok(hit < 20, `${hit} of 40 came down somewhere else`);
});
test("a wish that has been put away twice does not hold up the others", () => {
  const { w } = start(3); assert.equal(w.past("trees"), false); w.dropped.push("trees"); assert.equal(w.past("trees"), true); const k = JSON.parse(JSON.stringify(w.keep().dropped)); assert.deepEqual(k, ["trees"]);
});
test("nobody has their name on two doors", () => {
  const { v } = start(5); const [x, z] = v.land.village; for (let n = 0; n < 6; n++) { const f = v.nearest("house", x + Math.cos(n) * 24, z + Math.sin(n) * 24); if (f.ok) v.order("house", f); } run(v, null, 60); const l = v.sites.filter(s => s.beds && s.owner).map(s => s.owner); assert.equal(new Set(l).size, l.length, l.join());
});
