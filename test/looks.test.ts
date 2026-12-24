import { test } from "node:test";
import assert from "node:assert/strict";
import { TPS, Valley } from "../src/game/valley.ts";
import { Wishes } from "../src/game/wishes.ts";
import { LOOKS, paint } from "../src/sim/looks.ts";
import { DEF, M } from "../src/sim/mats.ts";
const run = (v: Valley, w: Wishes, s: number) => { for (let k = 0; k < s * TPS; k++) { v.step(); v.w.events.length = 0; v.w.hot.length = 0; v.cues.length = 0; w.step(); } };
/* four sorts of valley */
test("people can live in every sort of valley: dry ground, wood within reach, a goat, a lake, a cave with something in it", () => {
  for (const l of LOOKS) for (const seed of [1, 7, 30, 444]) {
    const v = new Valley(seed, false, l.id), [vx, vz] = v.land.village, say = `${l.name} ${seed}`;
    let wet = 0, n = 0; for (let z = -14; z <= 14; z += 2) for (let x = -14; x <= 14; x += 2) { n++; if (v.w.get(vx + x, v.w.ground(vx + x, vz + z) + 1, vz + z) === M.WATER) wet++; } assert.ok(wet < n * 0.12, `${say}: ${wet} of ${n} wet`);
    assert.ok(v.w.trees.filter(t => Math.hypot(t.x - vx, t.z - vz) < 80).length >= 24, `${say}: ${v.w.trees.length} trees`);
    assert.ok(v.goat.y > 20, say); assert.equal(v.stock.wood, l.wood, say); for (const k of l.knows) assert.ok(v.ideas.has(k), say);
    let lake = 0; for (let z = -20; z <= 20; z += 2) for (let x = -20; x <= 20; x += 2) if (v.w.get(v.land.lake[0] + x, 12, v.land.lake[1] + z) === M.WATER) lake++; assert.ok(lake > 45, `${say}: a puddle, ${lake}`); assert.ok(v.fit("house", vx + 14, vz + 4).ok || v.fit("house", vx - 14, vz + 8).ok || v.fit("house", vx, vz + 14).ok || v.fit("house", vx, vz - 14).ok, say);
  }
});
test("in every sort of valley the first house goes up, and nobody drowns or starves", () => {
  for (const l of LOOKS) { const v = new Valley(7, false, l.id), w = new Wishes(v), h = v.hearth(); v.w.set(h.x + 3, h.y + 2, h.z + 3, M.FIRE, 40); w.troubleT = 1e9; run(v, w, 240); assert.ok(v.sites.filter(s => s.beds && s.once).length >= 2, l.name); assert.ok(v.folk.length >= 5, l.name); assert.equal(v.graves.length, 0, l.name); }
});
test("a wish that is waved away is gone, and is not asked again straight off. the great ones cannot be", () => {
  const v = new Valley(7), w = new Wishes(v), h = v.hearth(); v.w.set(h.x + 3, h.y + 2, h.z + 3, M.FIRE, 40); w.troubleT = 1e9; w.star(14); w.granted.push("look", "fire", "lift"); for (let k = 0; k < 90 && !w.open.some(o => w.canDrop(o)); k++) run(v, w, 2);
  const o = w.open.find(q => w.canDrop(q))!; assert.ok(o, w.open.map(q => q.id).join()); w.drop(o); assert.ok(!w.open.some(q => q.id === o.id)); run(v, w, 60); assert.ok(!w.open.some(q => q.id === o.id), o.id);
  const big = new Wishes(new Valley(3)); run(big.v, big, 8); const q = big.open[0]; assert.equal(big.canDrop(q), false); big.drop(q); assert.ok(big.open.includes(q));
});
test("paint goes on, and comes off again", () => { const c = DEF[M.STONE].cols; paint(1); assert.notDeepEqual(DEF[M.STONE].cols, c); paint(3); paint(0); assert.equal(DEF[M.STONE].cols, c); });
test("what hangs in the air with nothing under it comes down. houses, trees and what somebody built stay up", () => {
  const v = new Valley(7), [vx, vz] = v.land.village, y = 50; for (let k = 0; k < 6; k++) v.w.set(vx + k, y, vz, M.DIRT); const x = vx - 8, g = v.w.ground(x, vz + 12); for (let k = 1; k < 9; k++) v.w.set(x, g + k, vz + 12, M.PLANK); for (let k = 1; k < 6; k++) v.w.set(x + k, g + 8, vz + 12, M.PLANK);
  const wood = () => { let n = 0; for (const t of v.w.trees) for (const i of t.cells) if (v.w.m[i] === M.WOOD) n++; return n; }, a = wood(); for (let k = 0; k < 60 * TPS; k++) { v.step(); v.w.events.length = 0; v.cues.length = 0; }
  /* (or it has become part of a roof: people build where they like) */ assert.notEqual(v.w.get(x + 5, g + 8, vz + 12), M.EMPTY); assert.ok(wood() > a * 0.8, `${wood()} of ${a}`); let n = 0; for (let k = 0; k < 6; k++) if (v.w.get(vx + k, y, vz) !== M.EMPTY) n++; /* (nor may it turn into a floating lawn) */ assert.equal(n, 0);
});
