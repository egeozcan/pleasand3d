import { test } from "node:test"; import assert from "node:assert/strict";
import { Valley, TPS } from "../src/game/valley.ts"; import { Wishes } from "../src/game/wishes.ts"; import { M } from "../src/sim/mats.ts"; import { fly, newBody } from "../src/game/body.ts"; import { World, W, D, SX, at } from "../src/sim/world.ts";

/* a house of one sort or the other, and flames all round it and through the front door */
const burn = (kind: "house" | "stonehouse") => {
  const v = new Valley(7), w = new Wishes(v); w.cool = w.troubleT = w.momentT = 1e9; let f = v.fit(kind, 1, 1); for (let r = 14; r < 46 && !f.ok; r += 3) for (let a = 0; a < 6.2 && !f.ok; a += 0.4) f = v.fit(kind, Math.round(v.land.village[0] + Math.cos(a) * r), Math.round(v.land.village[1] + Math.sin(a) * r)); assert.ok(f.ok, f.why); const s = v.order(kind, f, 0);
  for (let k = 0; k < s.cells.length; k++) v.w.put(s.cells[k], s.mats[k]); s.next = s.built = s.cells.length; s.done = s.once = true; const was = v.sound(s), name = s.name, said: string[] = [];
  for (let t = 0; t < TPS * 25; t++) { if (t % 10 === 0) for (const i of s.cells) if (Math.random() < 0.05) for (const d of [1, -1, SX, -SX]) if (!v.w.m[i + d]) v.w.put(i + d, M.FIRE, 30); v.step(); for (const q of v.news.splice(0)) said.push(q.s); v.w.events.length = 0; v.cues.length = 0; v.notes.length = 0; }
  return { was, now: v.sound(s), alarm: s.alarm, said: said.filter(q => /FIRE/.test(q) && q.includes(name)).length };
};
test("fire can't touch a stone house, beams and floorboards and all", () => { const a = burn("stonehouse"); assert.ok(a.now >= a.was - 0.01, `${a.was} -> ${a.now}`); assert.equal(a.alarm, 0); assert.equal(a.said, 0); });
test("and a wooden one burns as nicely as it says it does", () => { const a = burn("house"); assert.ok(a.now < a.was - 0.1, `${a.was} -> ${a.now}`); assert.ok(a.said > 0, "nobody said so"); });
test("whoever is thrown at the edge of the valley has flown that far, and not half of it", () => {
  const w = new World(); for (let z = 0; z < D; z++) for (let x = 0; x < W; x++) w.m[at(x, 4, z)] = M.STONE; const b = newBody(1, W - 60, 8, 60, 3); b.mode = "air"; b.vx = 2; b.vy = 1.4; let far = 0, land = null; for (let k = 0; k < 900 && !(land && b.vy <= 0.01); k++) { land = fly(w, b); far = Math.max(far, Math.hypot(b.x - b.fromX, b.z - b.fromZ)); }
  const at_ = Math.hypot(b.x - b.fromX, b.z - b.fromZ); assert.ok(far > 50, `only ${far}`); assert.ok(at_ > far - 1, `${far} in the air, ${at_} on the ground`);
});
test("the island is an island: nobody walks out to it until there is something to walk on", () => {
  for (const look of [0, 1, 2, 3]) for (const seed of [23757, 39595, 7919]) { const v = new Valley(seed, false, look), [ix, iz] = v.land.island, f = v.folk[0], y = v.nav.surface(ix + 4, iz); assert.ok(y > 0); assert.equal(v.nav.path(f.x, f.y, f.z, ix + 4, y, iz, { dry: true, near: 4, max: 90000, toes: true }), null, `valley ${seed}, sort ${look}`); }
});
