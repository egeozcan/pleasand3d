import { test } from "node:test";
import assert from "node:assert/strict";
import { TPS, Valley } from "../src/game/valley.ts";
import { Wishes } from "../src/game/wishes.ts";
import { ASKS, asks, can, reply } from "../src/game/asks.ts";
import { pack, unpack } from "../src/save.ts";
import { M } from "../src/sim/mats.ts";
const run = (v: Valley, w: Wishes, s: number) => { for (let k = 0; k < s * TPS; k++) { v.step(); v.w.events.length = 0; v.w.hot.length = 0; v.cues.length = 0; w.step(); } };
const ready = () => { const v = new Valley(7), w = new Wishes(v), h = v.hearth(); v.w.set(h.x + 3, h.y + 2, h.z + 3, M.FIRE, 40); run(v, w, 10); w.stars = 12; w.granted.push("fire"); w.troubleT = TPS * 600; w.momentT = 1e9; v.stock = { food: 90, wood: 90, stone: 90, gold: 20 }; for (let k = 0; k < 4; k++) v.addFolk(h.x + k, h.z + 10); w.bag.length = 0; return { v, w }; };
const put = (w: Wishes, id: string) => { w.ask = { id, f: w.v.folk[0].id, t: 9999 }; w.said = null; asks(w); assert.ok(w.said, id); return w.said!; };

test("somebody comes with a question, and whoever gets no answer decides for themselves", () => {
  const { v, w } = ready(); w.askT = 5; run(v, w, 1); assert.ok(w.ask, "nobody asked"); assert.ok(w.said!.opts.length > 1); const n = w.asked.length; w.ask!.t = 3; run(v, w, 0.5); assert.equal(w.ask, null); assert.equal(w.asked.length, n); assert.ok(v.news.some(q => /nobody answered/.test(q.s)));
});
test("every answer to every question does something, and costs what it says", () => {
  for (const k of ASKS) for (let n = 0; n < 3; n++) { const { v, w } = ready(), q = put(w, k.id), c = q.opts[n].cost ?? {}, had = { ...v.stock }; assert.ok(can(w, q.opts[n])); const s = reply(w, n); assert.ok(s && s.length > 10, `${k.id} ${n}`); assert.equal(w.ask, null); for (const g of ["food", "wood", "stone", "gold"] as const) assert.ok(v.stock[g] >= had[g] - (c[g] ?? 0), `${k.id} ${n} ${g}`); for (const g of Object.keys(c) as "food"[]) assert.equal(v.stock[g], had[g] - c[g]!, `${k.id} ${n} ${g}`); run(v, w, 1); }
});
test("what they can't pay for, they can't have", () => { const { v, w } = ready(); put(w, "pedlar"); v.stock.wood = 3; assert.equal(reply(w, 0), null); assert.ok(w.ask); assert.ok(reply(w, 2)); });
test("a bet makes the next trouble worse, and pays if it goes well; and a question is still there after a rest", () => {
  const { v, w } = ready(); put(w, "bet"); const q = unpack(structuredClone(pack(v, w, {}))); asks(q.w); assert.equal(q.w.said?.id, "bet"); reply(q.w, 0); assert.equal(q.w.dare, 1); q.v.year = 100; q.w.troubleT = 1; run(q.v, q.w, 0.2); const t = q.w.open.find(o => o.trouble)!; assert.ok(t); assert.equal(q.w.dare, 0); assert.ok(q.w.daring); assert.match(t.title, /More|friends|hungry|again|worse|two|big|another/i);
  const n = q.w.stars; (q.w as unknown as { judge(w: typeof t, s: number, v: string): void }).judge(t, 3, "well done"); assert.ok(q.w.stars >= n + 4);
});
test("the geese keep to a treaty", () => { const { v, w } = ready(); put(w, "geese"); reply(w, 0); assert.ok(w.truce); w.troubles = 1; w.troubleT = 1; v.year = 100; run(v, w, 0.3); assert.ok(!w.truce); assert.ok(!v.ducks.some(d => d.goose)); assert.equal(w.troubles, 2); });
test("walled in, they knock a door in it, and the rest of the wall still keeps the wind off", () => {
  const v = new Valley(11), w = new Wishes(v, true), h = v.hearth(); run(v, w, 1); for (let y = 1; y < 6; y++) for (let k = -5; k <= 11; k++) for (const [x, z] of [[k, -5], [k, 11], [-5, k], [11, k]]) v.w.set(h.x + x, h.y + y, h.z + z, M.BRICK); const all = w.shelter();
  run(v, w, 20); assert.ok(v.news.some(q => /knocked a doorway/.test(q.s)), "no door"); assert.ok(w.shelter() >= Math.max(9, all - 4), `${w.shelter()} of ${all}`); const said = v.news.filter(q => /doorway/.test(q.s)).length; run(v, w, 100); assert.equal(v.news.filter(q => /doorway/.test(q.s)).length, said, "and another, and another");
});
test("a roof over the fire is not a wall round it, and nobody knocks a hole in it", () => {
  const v = new Valley(7), w = new Wishes(v, true), h = v.hearth(); run(v, w, 1); for (let z = -2; z < 9; z++) for (let x = -2; x < 9; x++) { v.w.set(h.x + x, h.y + 10, h.z + z, M.BRICK); if ((x === -2 || x === 8) && (z === -2 || z === 8)) for (let y = 1; y < 10; y++) v.w.set(h.x + x, h.y + y, h.z + z, M.BRICK); }
  run(v, w, 30); assert.ok(!v.news.some(q => /doorway/.test(q.s))); let n = 0; for (let z = -2; z < 9; z++) for (let x = -2; x < 9; x++) if (v.w.get(h.x + x, h.y + 10, h.z + z) === M.BRICK) n++; assert.equal(n, 121);
});
