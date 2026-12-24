import { test } from "node:test";
import assert from "node:assert/strict";
import { TPS, Valley } from "../src/game/valley.ts";
import { DISCOVERIES, UNLOCKS, Wishes } from "../src/game/wishes.ts";
import { pack, unpack } from "../src/save.ts";
import { PER } from "../src/game/plans.ts";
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
  const v = new Valley(7), w = new Wishes(v); run(v, w, 3); assert.ok(w.open.some(o => o.id === "look")); w.turned = w.zoomed = 1; run(v, w, 6); assert.ok(w.granted.includes("look")); assert.ok(w.open.some(o => o.id === "fire"));
  light(v); run(v, w, 6); assert.ok(!w.granted.includes("fire"), "a fire that lit itself is nobody's doing"); for (let k = 0; k < 5; k++) { light(v); w.act("match", v.hearth().x + 3, v.hearth().z + 3); run(v, w, 1); } run(v, w, 1); assert.ok(w.granted.includes("fire")); assert.ok(w.unlocked.has("stone")); const l = w.open.find(o => o.id === "lift")!, f = v.folk.find(q => q.id === l.folk)!; v.note("lifted", f.x, f.y, f.z, 14, f); run(v, w, 1); assert.ok(w.granted.includes("lift"));
  const [px, py, pz] = v.pond; w.act("water", px, pz); for (let k = 0; k < 260; k++) v.w.throwBit(px + (k % 5) - 2, py + 9 + k * 0.05, pz + ((k / 5) % 5 | 0) - 2, 0, -0.4, 0, M.WATER); run(v, w, 6); assert.ok(w.granted.includes("pond"), "pond " + w.open.find(o => o.id === "pond")?.have);
});
test("somebody thrown lands, and the throw is measured", () => { const v = new Valley(7), f = v.folk[0]; v.drop(f); f.y += 6; v.toss(f, 0.8, 0.9, 0.2); f.thrown = true; run(v, null, 8); assert.ok(v.best > 8, `went ${v.best}`); });
test("a valley survives being put away and taken out again", () => {
  const v = new Valley(5), w = new Wishes(v); light(v); w.turned = w.zoomed = 1; run(v, w, 60); const d = structuredClone(pack(v, w, {})), q = unpack(d);
  assert.equal(q.v.folk.length, v.folk.length); assert.equal(q.w.stars, w.stars); assert.deepEqual(q.v.w.m, v.w.m); assert.deepEqual(q.w.open.map(o => o.id).sort(), w.open.filter(o => !o.done && !o.trouble).map(o => o.id).sort()); run(q.v, q.w, 20); assert.ok(q.v.folk.length > 0);
});
test("every tool can be earned", () => { assert.ok(Math.max(...UNLOCKS.map(u => u[1])) <= DISCOVERIES.length + 40); assert.equal(new Set(UNLOCKS.map(u => u[0])).size, UNLOCKS.length); });
test("nobody is thanked for doing nothing", () => { const v = new Valley(11), w = new Wishes(v); light(v); run(v, w, 420); assert.ok(w.stars <= 3, `stars: ${w.stars}`); assert.ok(v.folk.length <= 8, `people: ${v.folk.length}`); });
/* what a player does: put a house wherever there is room for one, as long as there is no more than one waiting */
const houses = (v: Valley, most = 99) => { if (v.count("house") + v.count("stonehouse") >= most || v.sites.filter(s => s.ordered && !s.once).length > 1) return; const [x, z] = v.land.village; for (let r = 12; r < 46; r += 4) for (let a = 0; a < 12; a++) { const f = v.fit("house", x + Math.cos(a * 0.52) * r, z + Math.sin(a * 0.52) * r); if (f.ok) { v.order("house", f); return; } } };
test("stars bring people, if there are beds for them", () => { const v = new Valley(11), w = new Wishes(v); w.star(30); v.stock.food = 300; v.stock.wood = 300; light(v); w.troubleT = 1e9; for (let k = 0; k < 30; k++) { houses(v); run(v, w, 10); } assert.ok(v.folk.length > 9, `people: ${v.folk.length}`); });
test("an order is checked, paid for and built", () => {
  const v = new Valley(7), [x, z] = v.land.village; light(v); assert.equal(v.fit("house", 1, 1).ok, false); assert.equal(v.fit("house", v.land.lake[0], v.land.lake[1]).ok, false); const h = v.hearth(); assert.equal(v.fit("house", h.x + 3, h.z + 3).ok, false); void x; void z;
  v.stock.wood = 100; v.stock.food = 100; const n = v.sites.length; houses(v); assert.equal(v.sites.length, n + 1); const s = v.sites[n]; run(v, null, 100); assert.ok(s.once, `built ${s.built} of ${s.cells.length}`); assert.ok(v.stock.wood < 100 - s.wood * 0.5 + 40, `wood ${v.stock.wood}`);
  /* knocked flat, it is a ruin: nobody lives there, and it has to be built all over again */
  for (const i of s.cells) if (v.w.m[i] !== M.EMPTY) v.w.clear(i); run(v, null, 12); assert.equal(s.once, false); assert.ok(!v.folk.some(f => f.home === s));
});
test("everybody goes for stone when told to", () => { const dig = (first: "stone" | null) => { const v = new Valley(9); light(v); v.stock.food = 200; v.stock.stone = 0; if (first) v.wants.add(first); run(v, null, 120); return v.stock.stone; }; const a = dig("stone") + dig("stone"), b = dig(null) + dig(null); assert.ok(a > b + 16, `told: ${a}, not told: ${b}`); });
test("the big one is not forgotten by lunchtime", () => { const v = new Valley(5), [x, z] = v.land.village; light(v); const n = v.folk.length; run(v, null, 5); const at0 = v.sites.filter(s => s.once && s.beds).length; v.nuke(x + 14, z); run(v, null, 25); let coal = 0; for (const c of v.w.m) if (c === M.COAL) coal++; assert.ok(v.sites.filter(s => s.once && s.beds).length < at0, "a house still stands"); assert.ok(v.folk.length <= n); assert.ok(coal > 300, `black ground: ${coal}`); });
test("spills dry up and the lake does not", () => {
  const v = new Valley(4), [x, z] = v.land.village, wet = (m: number) => { let n = 0; for (const c of v.w.m) if (c === m) n++; return n; }; const lake = wet(M.WATER);
  for (let k = 0; k < 400; k++) v.w.throwBit(x + (k % 9) - 4, 40 + k * 0.03, z + 8 + (((k / 9) | 0) % 9), 0, -0.4, 0, M.HONEY); run(v, null, 10); const h = wet(M.HONEY); assert.ok(h > 100, `honey ${h}`); run(v, null, 170); assert.ok(wet(M.HONEY) < h * 0.35, `honey ${h} then ${wet(M.HONEY)}`); assert.ok(wet(M.WATER) > lake * 0.93, `lake ${lake} then ${wet(M.WATER)}`);
});

test("told to go for stone, they still fetch enough wood to build with", () => { const v = new Valley(9); light(v); v.stock.food = 300; v.stock.wood = 0; v.wants.add("stone"); const w0 = () => v.sites.filter(s => s.beds).reduce((a, s) => a + s.built, 0), b0 = w0(); run(v, null, 240); assert.ok(w0() > b0 + 150, `laid ${w0() - b0}`); assert.ok((v.seenOf.stone ?? 0) > 0, "nobody quarried any"); });
test("a priority is let go of when there is plenty", () => { const v = new Valley(9); light(v); v.stock.food = 300; v.stock.stone = 400; v.wants.add("stone"); v.wants.add("wood"); run(v, null, 12); assert.ok(!v.wants.has("stone")); assert.ok(v.wants.has("wood")); });
test("a building can be taken down, and half of it comes back", () => { const v = new Valley(7); light(v); v.stock.wood = 200; houses(v); const s = v.sites.at(-1)!; run(v, null, 110); assert.ok(s.once); const w = v.stock.wood; v.pull(s); assert.ok(!v.sites.includes(s)); assert.ok(v.stock.wood - w > s.wood * 0.25 && v.stock.wood - w < s.wood * 0.6, `${v.stock.wood - w} of ${s.wood}`); void PER; });
test("a house goes to the nearest place that will have it", () => { const v = new Valley(7), h = v.hearth(), f = v.nearest("house", h.x + 3, h.z + 13); assert.ok(f.ok, f.why); assert.equal(v.nearest("house", -20, -20).ok, false); });

test("no voxel belongs to two buildings, however close the roofs", () => {
  const v = new Valley(1); const h = v.sites.find(s => s.kind === "house")!; for (const [dx, dz] of [[h.w + 1, 0], [-10, 0], [0, h.d + 1]]) v.raise("house", h.x + dx, h.z + dz, h.rot, true, 0, h.y);
  const seen = new Set<number>(); for (const s of v.sites) for (const i of s.cells) { assert.ok(!seen.has(i), `${s.name} wants a voxel that is somebody else's`); seen.add(i); }
});
test("nobody is sent to build where nobody can climb", () => {
  for (const seed of [3, 9, 21]) { const v = new Valley(seed), [px, pz] = v.land.peak, f = v.nearest("hall", px, pz), h = v.hearth(); if (!f.ok) continue; const y = v.nav.surface(f.x + (f.w >> 1), f.z - 2), p = [[f.w >> 1, -2], [f.w >> 1, f.d + 1], [-2, f.d >> 1], [f.w + 1, f.d >> 1]].some(([a, b]) => { const Y = v.nav.surface(f.x + a, f.z + b); return Y > 0 && v.nav.path(h.x + 3, h.y + 1, h.z - 1, f.x + a, Y, f.z + b, { near: 2, max: 40000 }); }); assert.ok(p, `seed ${seed}: ${f.x},${f.z} at ${y}`); }
});
test("the golden duck waits for its feathers", () => {
  const v = new Valley(9); light(v); v.stock.gold = 400; v.stock.stone = 200; v.ideas.add("goldwork"); v.feathers = 1; const [x, z] = v.land.village, f = v.nearest("duck", x + 24, z); assert.ok(f.ok); const s = v.order("duck", f);
  const go = (n: number) => { for (let k = 0; k < n; k++) { v.stock.food = 200; run(v, null, 1); } }; go(200); const k = s.next / s.cells.length; assert.ok(k > 0.15 && k < 0.3, `one feather: ${k}`); v.feathers = 4; go(300); assert.ok(s.next / s.cells.length > 0.6, `four feathers: ${s.next / s.cells.length}`);
});
test("a trade is what somebody mostly does", () => {
  const v = new Valley(12); light(v); for (let k = 0; k < 6; k++) v.addFolk(v.land.village[0] + k, v.land.village[1] + 5); for (const f of v.folk) { f.kid = 0; f.trade = f.id % 2 ? "singer" : "miner"; } const n: Record<string, number> = {};
  for (let k = 0; k < 200; k++) { v.stock.food = 90; v.stock.stone = 0; run(v, null, 1); if (v.night) continue; for (const f of v.folk) n[f.trade + ":" + f.job] = (n[f.trade + ":" + f.job] ?? 0) + 1; }
  assert.ok((n["singer:sing"] ?? 0) > 40, JSON.stringify(n)); assert.ok((n["miner:mine"] ?? 0) > 40, JSON.stringify(n)); assert.ok((n["singer:mine"] ?? 0) * 4 < n["singer:sing"], JSON.stringify(n));
});
test("lava goes cold, and grass comes back", () => {
  const v = new Valley(12), [x, z] = v.land.village, X = x + 14, Z = z - 14; for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) { const g = v.w.ground(X + a, Z + b); v.w.set(X + a, g + 1, Z + b, M.LAVA); } run(v, null, 150);
  let hot = 0; for (let a = -9; a <= 9; a++) for (let b = -9; b <= 9; b++) for (let y = 1; y < 60; y++) if (v.w.get(X + a, y, Z + b) === M.LAVA) hot++; assert.equal(hot, 0);
});
test("a hotfoot is a warning", () => {
  let hurt = 0; for (let k = 0; k < 6; k++) { const v = new Valley(12 + k), f = v.folk[0], x = Math.floor(f.x), y = Math.floor(f.y), z = Math.floor(f.z); for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) v.w.set(x + a, y - 1, z + b, M.LAVA); run(v, null, 1); assert.ok(!f.dead); if (f.hp < 80) hurt++; }
  /* (once in a while somebody is quick on their feet) */ assert.ok(hurt > 3, `${hurt} of 6`);
});
test("a singer sings, whether or not the campfire is lit", () => {
  const v = new Valley(12); for (const f of v.folk) { f.kid = 0; f.trade = "singer"; } let n = 0; for (let k = 0; k < 60; k++) { v.stock.food = 90; run(v, null, 1); if (!v.hearth().lit) for (const f of v.folk) if (f.job === "sing") n++; } assert.ok(n > 20, `${n}`);
});
test("a present that can be seen is there at once", () => { const v = new Valley(12); for (const id of ["flock", "garden", "orchard", "lights", "statue"]) { const d = v.ducks.length, l = v.count("lamp"), n = (m: number) => { let c = 0; for (const q of v.w.m) if (q === m) c++; return c; }, fl = n(M.FLOWER), br = n(M.BRICK); v.bestow(id); run(v, null, 1); if (id === "flock") assert.equal(v.ducks.length, d + 7); if (id === "garden") assert.ok(n(M.FLOWER) > fl + 60); if (id === "lights") assert.ok(v.count("lamp") > l + 5); if (id === "statue") assert.ok(n(M.BRICK) > br + 60); } });
test("whatever the hand builds gets a name, and visitors", () => {
  const v = new Valley(12), w = new Wishes(v), [vx, vz] = v.land.village; light(v); w.troubleT = 1e9; w.cool = 1e9; w.open.length = 0; const x = vx - 12, z = vz + 13, g = v.w.top(x, z); for (let y = 1; y < 15; y++) for (let q = 0; q < 2; q++) for (let p = 0; p < 2; p++) v.w.set(x + p, g + y, z + q, M.BRICK); w.act("stone", x, z); const go = (s: number) => { for (let k = 0; k < s * TPS; k++) { v.step(); v.w.events.length = 0; v.cues.length = 0; w.step(); } }; go(12);
  assert.equal(v.follies.length, 1); assert.equal(v.follies[0].kind, "tower"); const s = w.stars; assert.ok(s >= 1); v.stock.food = 90; go(200); assert.ok(v.follies[0].picnics > 0, "nobody went"); assert.equal(v.follies.length, 1);
});
test("a building put first gets built, and what it still wants is what it takes", () => {
  for (const seed of [5, 31]) { const v = new Valley(seed), h = v.hearth(); light(v); for (let k = 0; k < 8; k++) v.addFolk(v.land.village[0] + k, v.land.village[1] + 5); run(v, null, 5); v.feathers = 4; v.stock = { wood: 300, stone: 300, food: 200, gold: 300 }; const f = v.nearest("duck", h.x + 14, h.z + 14); assert.ok(f.ok); const s = v.order("duck", f); v.mend(s); const want = v.left(s), had = v.stock.gold; for (let k = 0; k < 150 && !s.done; k++) run(v, null, 1); assert.ok(s.done, `${s.built} of ${s.cells.length}: ${s.why?.s}`); assert.ok(Math.abs(had - v.stock.gold - want.gold) < 4, `${had - v.stock.gold} for ${want.gold}`); assert.deepEqual(v.left(s).gold, 0); }
});
