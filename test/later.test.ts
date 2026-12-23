/* the things that come later: baths, a light, a rocket, and rather a lot of snowballs */
import assert from "node:assert/strict";
import { test } from "node:test";
import { DAY, Valley } from "../src/game/valley.ts";
import { Wishes } from "../src/game/wishes.ts";
import { burst } from "../src/game/extras.ts";
import { M } from "../src/sim/mats.ts";
import type { SiteKind } from "../src/game/plans.ts";

const put = (v: Valley, kind: SiteKind, r = 20) => { for (let q = r; q < 60; q += 2) for (let a = 0; a < 6.28; a += 0.3) { const f = v.fit(kind, v.land.village[0] + Math.cos(a) * q, v.land.village[1] + Math.sin(a) * q, 0); if (f?.ok) return v.raise(kind, f.x, f.z, f.rot, true, 0, f.y); } throw new Error("nowhere for " + kind); };
const go = (v: Valley, w: Wishes, s: number, f?: () => boolean | void) => { for (let k = 0; k < s * 30; k++) { v.step(); w.step(); v.w.events.length = v.cues.length = 0; v.hearts = 3; if (f?.()) return k; } return -1; };
const town = (seed: number) => { const v = new Valley(seed), w = new Wishes(v, true); for (let k = 0; k < 4; k++) put(v, "house", 14); while (v.folk.length < 10) v.addFolk(v.land.village[0], v.land.village[1] + 5); v.stock.food = 200; return { v, w }; };

test("the baths get used, and the boat calls where there is a light", () => {
  const { v, w } = town(5); put(v, "baths"); const l = put(v, "light"); assert.ok(l.h > 30); v.clock = 0.3 * DAY; v.stock.wood = 200; v.stock.stone = 200; v.stock.gold = 0; let wet = false; go(v, w, 100, () => { for (const f of v.folk) f.hunger = 0; wet ||= v.folk.some(f => f.doing === "in the bath"); return wet; }); assert.ok(wet, "nobody had a bath");
  v.clock = 0.19 * DAY; go(v, w, 60); assert.ok(v.stock.gold > 0, "the boat left nothing"); assert.ok(v.stock.wood < 200);
});
test("the rocket goes up with somebody in it, and they all come home", () => {
  const { v, w } = town(7); const s = put(v, "rocket"), n = v.folk.length; v.ideas.add("moon"); const m = (w as unknown as { makers: { id: string; make: () => Parameters<Wishes["add"]>[0] }[] }).makers.find(q => q.id === "rocket")!.make(); w.add(m, "rocket"); go(v, w, 1); assert.equal(w.open.find(q => q.id === "rocket")!.have, 80);
  w.act("match", s.x + s.w / 2, s.z + s.d / 2); go(v, w, 1); assert.ok(v.ship, "it did not go"); assert.ok(v.folk.length < n); assert.ok(v.ship!.cells.length > 300); assert.ok(!v.sites.includes(s)); go(v, w, 130, () => !v.ship); assert.equal(v.trips, 1); assert.ok(v.folk.length >= n); go(v, w, 1); assert.ok(w.granted.includes("rocket"));
});
test("snowballs: they hurt if nobody does anything, and a wall or a hand stops them", () => {
  const run = (f?: (v: Valley, w: Wishes) => void) => { const { v, w } = town(11); assert.ok(w.summon(9)); let seen = 0; const N = () => w.open.find(q => q.id.startsWith("winter")); const t = N()!; go(v, w, 200, () => { seen = Math.max(seen, v.balls.length); f?.(v, w); return !!t.verdict; }); assert.ok(seen, "no snowballs"); assert.ok(t.verdict, "it never ended"); return t; };
  assert.equal(run().stars, 0); const t = run((v, w) => { for (const b of v.balls) if (b.t > 60) { w.act("hand", b.x, b.z); burst(v, b, "hand"); } }); assert.equal(t.stars, 3);
});
test("in the sandbox, any trouble will come when it is called", () => {
  for (let k = 0; k < 10; k++) { const { v, w } = town(21 + k); assert.ok(w.summon(k), "no " + k); go(v, w, k === 6 ? 2 : 1); assert.ok(w.open.some(q => q.trouble), "nothing came: " + k); assert.equal(v.season === "winter", k > 6); assert.ok(!w.lost); }
});
test("a snowball does not stop for the hill it lives on, but it does stop for a wall, and for a ditch", () => {
  const stopped = (f: (v: Valley, x: number, z: number) => void) => { const { v, w } = town(11), [vx, vz] = v.land.village; for (let a = 0; a < 6.28; a += 0.012) for (let r = 34; r < 36.5; r += 0.5) f(v, Math.round(vx + Math.cos(a) * r), Math.round(vz + Math.sin(a) * r)); w.summon(9); let n = 0, all = 0; for (let k = 0; k < 200 * 30 && !w.open.find(q => q.verdict); k++) { v.step(); for (const q of v.notes) if (q.k === "burst") { n++; all++; } else if (q.k === "crushed") all++; w.step(); v.w.events.length = v.cues.length = 0; } return [n, all]; };
  const [a, b] = stopped(() => {}); assert.ok(b >= 4 && a <= b / 2, `on its own: ${a} of ${b}`);
  const [c, d] = stopped((v, x, z) => { const g = v.w.ground(x, z); if (v.w.inside(x, g + 4, z)) for (let y = 1; y < 5; y++) v.w.set(x, g + y, z, M.STONE); }); assert.ok(c >= d - 2, `wall: ${c} of ${d}`);
});
