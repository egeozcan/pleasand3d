import { test } from "node:test";
import assert from "node:assert/strict";
import { TPS, Valley } from "../src/game/valley.ts";
import { Wishes } from "../src/game/wishes.ts";
import { traffic, woes } from "../src/game/woes.ts";
import { M } from "../src/sim/mats.ts";
import { H } from "../src/sim/world.ts";
const run = (v: Valley, w: Wishes | null, s: number) => { for (let k = 0; k < s * TPS; k++) { v.step(); v.w.events.length = 0; v.w.hot.length = 0; v.cues.length = 0; if (w) w.step(); else v.notes.length = 0; } };
const start = (seed: number) => { const v = new Valley(seed), w = new Wishes(v); const h = v.hearth(); v.w.set(h.x + 3, h.y + 2, h.z + 3, M.FIRE, 40); w.granted.push("fire"); w.cool = 1e9; w.troubleT = 1e9; w.open.length = 0; run(v, w, 1); return { v, w }; };
/* being stuck, saying so, and getting out of it */
test("whoever is down a hole climbs out of it, and the village says so", () => {
  const { v } = start(7), f = v.folk[0], x = Math.floor(v.land.village[0]) + 18, z = Math.floor(v.land.village[1]) - 4; let g = H - 1; while (![M.TURF, M.DIRT, M.SOIL, M.SAND, M.STONE].includes(v.w.get(x, g, z))) g--; /* (the ground itself, and not the top of a tree that happens to stand there) */
  for (let y = g - 8; y < H; y++) for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) v.w.set(x + a, y, z + b, M.EMPTY);
  v.drop(f); f.x = x + 0.5; f.z = z + 0.5; f.y = g - 8; f.mode = "ground"; assert.ok(v.nav.roam(x, g - 8, z, 130) < 130, "that is no hole"); let told = false, out = false;
  for (let s = 0; s < 150 && !out; s++) { run(v, null, 1); told ||= woes(v).some(o => o.id === "hole" && o.cure?.t === "go"); out = v.nav.roam(Math.floor(f.x), Math.round(f.y), Math.floor(f.z), 130) >= 130; }
  assert.ok(told, "nobody mentioned it"); assert.ok(out, `still at ${f.y} of ${g}`);
});
test("an empty shed and an empty pantry are explained, with something to be done about it", () => {
  const { v } = start(3); run(v, null, 100); v.stock.food = 0; v.stock.wood = 0; const h = v.nearest("house", v.land.village[0] + 20, v.land.village[1] + 10); if (h.ok) v.order("house", h);
  const l = woes(v); for (const id of ["food", "wood"]) { const o = l.find(q => q.id === id); assert.ok(o, `not a word about ${id}`); assert.ok(o.say && o.more && o.cure && o.btn); } assert.match(traffic(v, "wood"), /still want \d+/);
});
test("oil burns on water, and is gone when it has", () => {
  const { v } = start(7), w = v.w, x = Math.round(v.land.lake[0]) + 16, z = Math.round(v.land.lake[1]), top = (X: number, Z: number) => { let y = 60; while (!w.get(X, y, Z)) y--; return y; };
  /* (a duck kicks up a drop here and leaves a dent there, so every column goes by its own surface) */
  let wet = 0; for (let a = -4; a <= 4; a++) for (let b = -4; b <= 4; b++) { const y = top(x + a, z + b); if (w.get(x + a, y, z + b) === M.WATER) { w.set(x + a, y + 1, z + b, M.OIL); wet++; } } assert.ok(wet > 60, `${wet}`);
  const oil = () => { let n = 0; for (let i = 0; i < w.m.length; i++) if (w.m[i] === M.OIL) { n++; at = i; } return n; }; let at = -1; run(v, null, 2); const n = oil(); assert.ok(n > 25); let hot = 0; for (let k = 0; k < 4; k++) { oil(); w.ignite(at); for (let s = 0; s < 30 * 4; s++) { v.step(); hot = Math.max(hot, w.hot.length); w.hot.length = 0; w.events.length = 0; v.notes.length = 0; v.cues.length = 0; } } assert.ok(oil() < n * 0.4, `${oil()} of ${n} left`); assert.ok(hot > 8, `${hot} flames`);
});
test("the guards alone are worth a star, and no more", () => {
  const { v, w } = start(5); v.stock.food = 200; for (let k = 0; k < 14; k++) { w.troubles = k; w.troubleT = TPS * 99; if (w.coming()?.kind === 4) break; } assert.equal(w.coming()?.kind, 4);
  w.troubleT = 1; run(v, w, 1); const o = w.open.find(q => q.trouble)!; assert.ok(o); for (let s = 0; s < 40 && !v.geese.length; s++) run(v, w, 1); assert.ok(v.geese.length);
  for (let s = 0; s < 200 && !o.done; s++) { for (const g of v.geese) v.offWith(g); v.note("swept", 0, 0, 0); run(v, w, 1); } assert.ok(o.done); assert.ok(o.stars <= 1, `${o.stars} stars for nothing`);
});
