import { test } from "node:test";
import assert from "node:assert/strict";
import { TPS, Valley, YEAR } from "../src/game/valley.ts";
import { Wishes } from "../src/game/wishes.ts";
import { pack, unpack } from "../src/save.ts";
import { M } from "../src/sim/mats.ts";
const light = (v: Valley) => { const h = v.hearth(); v.w.set(h.x + 3, h.y + 2, h.z + 3, M.FIRE, 40); };
const run = (v: Valley, w: Wishes, s: number) => { for (let k = 0; k < s * TPS; k++) { v.step(); v.w.events.length = 0; v.cues.length = 0; w.step(); } };
const quiet = (seed: number) => { const v = new Valley(seed), w = new Wishes(v); light(v); v.stock.food = 200; w.troubleT = 1e9; w.cool = 1e9; w.open.length = 0; return { v, w }; };
const village = (v: Valley, w: Wishes, n: number) => { v.stock.wood = 400; const [x, z] = v.land.village; for (let q = 0; q < 14 && v.sites.filter(s => s.beds && s.once).length < n; q++) { if (v.sites.filter(s => s.ordered && !s.once).length < 2) for (let r = 16, ok = false; r < 50 && !ok; r += 4) for (let a = 0; a < 12 && !ok; a++) { const f = v.fit("house", x + Math.cos(a * 0.52) * r, z + Math.sin(a * 0.52) * r); if (f.ok) { v.order("house", f); ok = true; } } run(v, w, 12); } };

test("a village that has lost heart stands still until it is cheered up", () => {
  const { v, w } = quiet(7); village(v, w, 3); const m = (w as unknown as { makers: { id: string; make: () => Parameters<Wishes["add"]>[0] }[] }).makers.find(q => q.id === "heart")!.make(); v.sad = 3; w.add(m, "heart"); const n = v.folk.length, i = v.ideas.size;
  run(v, w, 60); assert.ok(v.folk.length <= n, "somebody moved in"); assert.ok(v.ideas.size <= i + 1, "they think as fast as ever"); assert.ok(v.sad > 0); for (let k = 0; k < 3; k++) { v.note("granted"); run(v, w, 0.2); } assert.equal(v.sad, 0); assert.ok(w.granted.includes("heart"));
});
test("presents: one of three, the same three until one is taken, and kept for good", () => {
  const { v, w } = quiet(3); (w as unknown as { gift(s: string): void }).gift("for nothing"); const a = w.choices().map(p => p.id); assert.equal(a.length, 3); assert.deepEqual(w.choices().map(p => p.id), a);
  const q = unpack(structuredClone(pack(v, w, {})))!; assert.deepEqual(q.w.choices().map(p => p.id), a); assert.ok(q.w.take(a[1])); assert.ok(!q.w.take(a[0])); assert.ok(q.v.perks.has(a[1])); assert.ok(!q.w.choices().some(p => p.id === a[1]));
  /* what was turned down does not come straight back */
  (q.w as unknown as { gift(s: string): void }).gift("again"); const b = q.w.choices().map(p => p.id); assert.ok(!b.includes(a[0]) && !b.includes(a[2]), `${a} then ${b}`);
});
test("every other winter it is the snow, and it can be dug away", () => {
  for (const dig of [true, false]) {
    const { v, w } = quiet(11); village(v, w, 4); v.stock.food = 400; v.year = Math.round(YEAR + (YEAR * 8) / 14); for (let k = 0; k < 90 && !w.open.some(o => o.trouble); k++) run(v, w, 1); const o = w.open.find(q => q.trouble)!; assert.ok(o, "no winter"); assert.equal(o.title, "Snowed in"); run(v, w, 11); assert.ok(v.shut.size > 1, "no doors shut");
    if (dig) for (const s of v.sites.filter(s => v.shut.has(s.id))) for (let y = -1; y < 9; y++) for (let z = -8; z <= 8; z++) for (let x = -8; x <= 8; x++) { const X = s.door[0] + x, Y = s.door[1] + y, Z = s.door[2] + z; if (v.w.inside(X, Y, Z) && v.w.get(X, Y, Z) === M.SNOW) v.w.set(X, Y, Z, 0); }
    for (let k = 0; k < 130 && !o.verdict; k++) run(v, w, 1); if (dig) assert.equal(o.stars, 3, o.verdict); else { assert.ok(o.failed, o.verdict); assert.ok(v.sad > 0); } assert.equal(v.shut.size, 0);
  }
});
test("small ones are born, run about, and grow up", () => {
  const { v, w } = quiet(4); village(v, w, 3); for (let k = 0; k < 60 && !v.folk.some(f => f.kid); k++) { light(v); for (const f of v.folk) f.joy = 90; (v as unknown as { cradle: number }).cradle = 1; run(v, w, 4); } const f = v.folk.find(q => q.kid)!; assert.ok(f, "nobody was born"); assert.match(f.of, / and /); run(v, w, 20); assert.ok(!f.dead); f.kid = 2; run(v, w, 1); assert.equal(f.kid, 0);
});
test("a name has to be earned, and only a better one takes its place", () => {
  const { v } = quiet(5), f = v.folk[0]; v.deed(f, "axe", 9, 10); assert.equal(f.title, ""); v.deed(f, "axe", 1, 10); assert.equal(f.title, "THE AXE"); v.deed(f, "swimmer"); assert.equal(f.title, "THE AXE"); v.deed(f, "space"); assert.equal(f.title, "THE ASTRONAUT");
});
