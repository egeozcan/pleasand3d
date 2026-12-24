import { test } from "node:test"; import assert from "node:assert/strict";
import { Valley, TPS } from "../src/game/valley.ts"; import { Wishes } from "../src/game/wishes.ts"; import { M } from "../src/sim/mats.ts"; import { survey } from "../src/game/extras.ts"; import { LAKE_Y } from "../src/sim/gen.ts";

/* a crooked bridge, three wide, from the shore to the island */
const bridge = (v: Valley, ang: number) => {
  const [ix, iz] = v.land.island, c = Math.cos(ang), s = Math.sin(ang); let r = 13; for (; r < 60; r++) { const X = Math.round(ix + c * r), Z = Math.round(iz + s * r); if (v.w.ground(X, Z) > LAKE_Y && v.nav.stand(X, v.w.ground(X, Z) + 1, Z) === 1) break; }
  const y = v.w.ground(Math.round(ix + c * r), Math.round(iz + s * r)) + 1; for (let q = r + 2; q > 5; q -= 0.4) { const X = Math.round(ix + c * q), Z = Math.round(iz + s * q); for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) if (v.w.ground(X + a, Z + b) < y) v.w.set(X + a, y, Z + b, M.PLANK, 0); }
  return [ix + c * r * 0.6, iz + s * r * 0.6] as const;
};
test("a crooked bridge is still a bridge: over they go, and nobody falls off the corners", () => {
  let over = 0, wet = 0, n = 0; for (const ang of [1.05, 0.52, 4.2]) {
    const v = new Valley(7), w = new Wishes(v); w.cool = 1e9; w.troubleT = 1e9; w.momentT = 1e9; v.stock.food = 60; const [ix, iz] = v.land.island; bridge(v, ang); const f = v.folk[0]; w.granted.push("look", "fire", "lift", "plot");
    const m = w.makers.find(q => q.id === "island")!; w.add(m.make(), "island"); const o = w.open[0], who = v.folk.find(q => q.id === o.folk) ?? f; who.fromX = who.x; n++;
    for (let k = 0; k < TPS * 150 && !o.have; k++) { v.step(); v.w.events.length = 0; v.cues.length = 0; for (const e of v.notes) if (e.k === "swim" && e.f?.id === o.folk) wet++; w.step(); w.bag.length = 0; }
    if (o.have) over++; void ix; void iz;
  }
  assert.equal(over, n, `only ${over} of ${n} got across`); assert.ok(wet < 2, `${wet} swims on the way`);
});
test("what stands over water is called a bridge, however high above it", () => { const v = new Valley(7); const [x, z] = bridge(v, 1.05); assert.equal(survey(v, x, z)?.kind, "bridge"); });
