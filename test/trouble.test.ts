import { test } from "node:test";
import assert from "node:assert/strict";
import { TPS, Valley } from "../src/game/valley.ts";
import { Wishes } from "../src/game/wishes.ts";
import { M } from "../src/sim/mats.ts";
const light = (v: Valley) => { const h = v.hearth(); v.w.set(h.x + 3, h.y + 2, h.z + 3, M.FIRE, 40); };
const run = (v: Valley, w: Wishes | null, s: number) => { for (let k = 0; k < s * TPS; k++) { v.step(); v.w.events.length = 0; v.cues.length = 0; if (w) w.step(); else v.notes.length = 0; } };
const houses = (v: Valley, most = 99) => { if (v.count("house") + v.count("stonehouse") >= most || v.sites.filter(s => s.ordered && !s.once).length > 1) return; const [x, z] = v.land.village; for (let r = 12; r < 46; r += 4) for (let a = 0; a < 12; a++) { const f = v.fit("house", x + Math.cos(a * 0.52) * r, z + Math.sin(a * 0.52) * r); if (f.ok) { v.order("house", f); return; } } };
/* the troubles: what they do when nobody lifts a finger, and what a player can do about them */
const trouble = (kind: number, seed: number, play: (v: Valley, w: Wishes, t: number) => void, secs = 170) => {
  const v = new Valley(seed), w = new Wishes(v); w.stars = 12; v.room = 6; light(v); v.stock.food = 400; v.stock.wood = 400; w.troubleT = 1e9; for (let k = 0; k < 10; k++) { houses(v, 5); run(v, null, 14); } w.cool = 1e9; w.open.length = 0;
  const n = v.sites.filter(s => s.beds && s.once).length; w.troubles = [0, 3, 2, 4, 1][kind]; w.troubleT = 1; run(v, w, 0.1); const t0 = v.tick, o = w.open.find(q => q.trouble); assert.ok(o, "no trouble came"); w.troubleT = 1e9;
  for (let k = 0; k < secs * 6 && !o.verdict; k++) { play(v, w, (v.tick - t0) / TPS); run(v, w, 1 / 6); } assert.ok(o.verdict, "it never ended"); const lost = n - v.sites.filter(s => s.beds && s.once).length; return { v, w, o, n, lost };
};
const idle = () => {};
test("a trouble left alone earns nothing, however it ends", () => { for (const k of [0, 1, 2, 3, 4]) { const { o, lost } = trouble(k, 11, idle); assert.equal(o.stars, 0, o.title); assert.equal(!!o.failed, !o.luck, o.title); if (lost > 0) assert.ok(o.failed, `${o.title}: lost ${lost}, ${o.verdict}`); } });
test("the very large duck can be bought", () => {
  const { v, o } = trouble(1, 11, (v, w, t) => { const g = v.giant; if (!g || t < 3 || t % 1 > 0.17) return; const [vx, vz] = v.land.village, x = g.x + Math.sign(g.x - vx) * 3, z = g.z + Math.sign(g.z - vz) * 3; for (let k = 0; k < 14; k++) v.w.throwBit(Math.min(140, Math.max(3, x)) + (k % 4), v.w.ground(Math.min(140, Math.max(3, x)) | 0, Math.min(140, Math.max(3, z)) | 0) + 6, Math.min(138, Math.max(3, z)) + (k >> 2), 0, -0.3, 0, M.SEED); w.act("seed", x, z); });
  assert.ok(o.stars >= 2, `${o.stars}: ${o.verdict}`); let gold = 0; for (const c of v.w.m) if (c === M.GOLD) gold++; assert.ok(gold > 20);
});
test("a storm thrown out three times stays out", () => { const { o } = trouble(2, 11, (v, w, t) => { const c = v.clouds.find(q => q.kind === "storm"); if (!c || t % 5 > 0.2) return; const a = Math.atan2(c.z - v.land.village[1], c.x - v.land.village[0]); c.dx = Math.cos(a) * 0.95; c.dz = Math.sin(a) * 0.95; c.pushed = v.tick; w.act("cloud", c.x, c.z); }); assert.equal(o.stars, 3, o.verdict); });
test("the hill can be corked", () => { const { o, v } = trouble(3, 11, (v, w) => { const q = v.vent; if (!q || q.warn > 0) return; for (let y = 1; y < 4; y++) for (let z = -3; z <= 3; z++) for (let x = -3; x <= 3; x++) v.w.set((q.x | 0) + x, Math.round(q.y) + y, (q.z | 0) + z, M.BRICK); w.act("stone", q.x, q.z); }); assert.equal(v.vent, null); assert.ok(o.stars === 3, `${o.stars}: ${o.verdict}`); });
test("geese thrown out one by one stay out, and earn a feather", () => {
  const { v, o } = trouble(4, 11, (v, w, t) => { if (t % 2 > 0.17) return; const g = v.geese.find(d => d.mode === "ground"); if (!g) return; const a = Math.atan2(g.x - v.land.village[0], g.z - v.land.village[1]); /* (the hand lifts it clear of the roofs first) */ g.y = Math.max(g.y, v.w.top(g.x | 0, g.z | 0) + 2); v.toss(g, Math.sin(a) * 1.2, 0.9, Math.cos(a) * 1.2); g.thrown = true; w.act("hand", g.x, g.z); });
  assert.ok(o.stars >= 2, `${o.stars}: ${o.verdict}`); assert.equal(v.feathers, 1); assert.equal(v.geese.length, 0);
});
test("three troubles left alone, and they pack up", () => {
  const v = new Valley(11), w = new Wishes(v); light(v); w.stars = 12; w.cool = 1e9; let bad = 0;
  for (let k = 0; k < 60 * 30 && !w.lost; k++) { w.cool = 1e9; for (const o of w.open) if (o.id === "heart") o.have = 0; v.stock.food = Math.max(v.stock.food, 60); run(v, w, 1); if (v.hearts < 3 - bad) bad++; }
  assert.ok(w.lost, `hearts ${v.hearts}`); assert.equal(v.hearts, 0);
});
