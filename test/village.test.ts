import { test } from "node:test";
import assert from "node:assert/strict";
import { TPS, Valley } from "../src/game/valley.ts";
import { DISCOVERIES, UNLOCKS, Wishes } from "../src/game/wishes.ts";
import { pack, unpack } from "../src/save.ts";
import { M } from "../src/sim/mats.ts";
const light = (v: Valley) => { const h = v.hearth(); v.w.set(h.x + 3, h.y + 2, h.z + 3, M.FIRE, 40); };
const run = (v: Valley, w: Wishes | null, s: number) => { for (let k = 0; k < s * TPS; k++) { v.step(); v.w.events.length = 0; v.cues.length = 0; if (w) w.step(); else v.notes.length = 0; } };

test("left alone, a village eats, builds and grows", () => {
  const v = new Valley(11); light(v); run(v, null, 240);
  assert.ok(v.count("house") >= 3, `houses: ${v.count("house")}`); assert.ok(v.folk.length >= 5, `people: ${v.folk.length}`); assert.ok(v.ideas.size >= 1); assert.equal(v.deaths, 0);
  for (const f of v.folk) assert.ok(Number.isFinite(f.x + f.y + f.z) && f.y > 5, f.name + " is somewhere sensible");
});
test("nobody starts underground", () => { for (const s of [1, 2, 3, 4]) { const v = new Valley(s); for (const f of v.folk) { const g = v.w.ground(f.x | 0, f.z | 0); assert.ok(f.y >= g - 9 && f.y > 12, `${f.name} at ${f.y}, ground ${g}`); } } });
test("the first wishes can be granted, in order, and unlock tools", () => {
  const v = new Valley(7), w = new Wishes(v); run(v, w, 3); assert.ok(w.open.some(o => o.id === "look")); w.looked = 1; run(v, w, 6); assert.ok(w.granted.includes("look")); assert.ok(w.open.some(o => o.id === "fire"));
  light(v); run(v, w, 6); assert.ok(w.granted.includes("fire")); assert.ok(w.unlocked.has("stone")); const l = w.open.find(o => o.id === "lift")!, f = v.folk.find(q => q.id === l.folk)!; v.note("lifted", f.x, f.y, f.z, 14, f); run(v, w, 1); assert.ok(w.granted.includes("lift"));
  const [px, py, pz] = v.pond; for (let k = 0; k < 260; k++) v.w.throwBit(px + (k % 5) - 2, py + 9 + k * 0.05, pz + ((k / 5) % 5 | 0) - 2, 0, -0.4, 0, M.WATER); run(v, w, 6); assert.ok(w.granted.includes("pond"), "pond " + w.open.find(o => o.id === "pond")?.have);
});
test("somebody thrown lands, and the throw is measured", () => { const v = new Valley(7), f = v.folk[0]; v.drop(f); f.y += 6; v.toss(f, 0.8, 0.9, 0.2); f.thrown = true; run(v, null, 8); assert.ok(v.best > 8, `went ${v.best}`); });
test("a valley survives being put away and taken out again", () => {
  const v = new Valley(5), w = new Wishes(v); light(v); w.looked = 1; run(v, w, 60); const d = structuredClone(pack(v, w, {})), q = unpack(d);
  assert.equal(q.v.folk.length, v.folk.length); assert.equal(q.w.stars, w.stars); assert.deepEqual(q.v.w.m, v.w.m); assert.deepEqual(q.w.open.map(o => o.id).sort(), w.open.filter(o => !o.done && !o.trouble).map(o => o.id).sort()); run(q.v, q.w, 20); assert.ok(q.v.folk.length > 0);
});
test("every tool can be earned", () => { const all = DISCOVERIES.length; assert.ok(Math.max(...UNLOCKS.map(u => u[1])) <= all + 20); });
