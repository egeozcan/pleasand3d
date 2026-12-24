/* the small things that happen in between. nobody puts them on a card, and nothing is lost if you miss one: somebody
   has lost their way, somebody can't get down, a star comes off its nail. a mark over it, and a minute to see to it. */
import type { Folk } from "./valley.ts";
import { TPS } from "./valley.ts";
import type { Wishes } from "./wishes.ts";
import { TRADES } from "./trades.ts";
import { M } from "../sim/mats.ts";
import { W, D } from "../sim/world.ts";
import { irnd, rnd } from "../sim/util.ts";

export type MomentKind = "lost" | "treed" | "goldstar" | "goat";
export interface Moment { k: MomentKind; t: number; y0: number; f?: Folk; name: string; say: string; }
const LIFE: Record<MomentKind, number> = { lost: 75, treed: 60, goldstar: 60, goat: 60 };
const NEXT: MomentKind[] = ["treed", "goldstar", "lost", "goat"];

export const spotOf = (w: Wishes): [number, number, number] | null => {
  const m = w.moment, v = w.v; if (!m) return null; if (m.f) return [m.f.x, m.f.y + 7, m.f.z]; if (m.k === "goat") return [v.goat.x, v.goat.y + 6, v.goat.z];
  const s = v.meteors.find(q => q.gold && !q.hit); return s ? [s.x, s.y + 4, s.z] : null;
};
/* somebody standing about by themselves, for as long as nobody comes */
function* waiting(v: Wishes["v"], f: Folk, lines: string[]) { for (let k = 0; ; k++) { f.anim = k % 2 ? "cheer" : "stand"; f.yaw += 0.5; if (k % 4 === 0) v.say(f, lines[(k >> 2) % lines.length], true); yield 40; } }

export function begin(w: Wishes, k: MomentKind): boolean {
  const v = w.v, [vx, vz] = v.land.village, put = (m: Omit<Moment, "t" | "k">) => { w.moment = { ...m, k, t: TPS * LIFE[k] }; v.tell(m.say, "good"); v.cue("bell", vx, 40, vz, 0); return true; };
  if (k === "goldstar") {
    /* well outside the village, whatever happens */
    for (let n = 0; n < 60; n++) { const x = 12 + irnd(W - 24), z = 12 + irnd(D - 24); if (Math.hypot(x - vx, z - vz) < 40 || v.siteAt(x, z, 8) || Math.hypot(x - v.land.lake[0], z - v.land.lake[1]) < 14) continue; v.star(x, z, 2); const s = v.meteors.at(-1)!; s.gold = true; s.vx *= 0.8; s.vy *= 0.8; s.vz *= 0.8; return put({ y0: 0, name: "A golden star", say: "a golden star has come loose! catch it with the HAND" }); } return false;
  }
  if (k === "goat") {
    const G = v.goat, l = v.sites.filter(s => s.beds && s.once && s.done && !s.alarm); if (!G.home || G.mode !== "ground" || !l.length) return false; const s = l[irnd(l.length)], x = Math.round(s.x + s.w / 2), z = Math.round(s.z + s.d / 2), y = v.w.ground(x, z) + 1; if (y < s.y + 5) return false;
    G.x = G.ox = x + 0.5; G.z = G.oz = z + 0.5; G.y = G.oy = y; G.vx = G.vy = G.vz = 0; G.bleat = 0; v.cue("feathers", x, y, z); return put({ y0: y, name: "The goat is on a roof", say: `the goat is on the roof of ${s.name}. again` });
  }
  if (k === "treed") {
    const f = v.folk.filter(q => q.mode === "ground" && !q.burning && !q.dead && !q.stun && q.job !== "sleep" && q.id !== w.v.folk[0]?.id && !w.open.some(o => o.folk === q.id)).sort((a, b) => Math.hypot(b.x - vx, b.z - vz) - Math.hypot(a.x - vx, a.z - vz))[0]; if (!f || v.night) return false;
    let best = -1, X = 0, Y = 0, Z = 0; for (const t of v.w.trees) { const d = Math.hypot(t.x - vx, t.z - vz); if (t.dead || d < 14 || d > 52) continue; const y = v.w.top(t.x, t.z); if (y - t.y < 8 || y > 58) continue; const q = y - t.y - d * 0.2 + rnd(0, 3); if (best < 0 || q > best) { best = Math.max(0, q); X = t.x; Y = y + 1; Z = t.z; } } if (!Y) return false;
    v.drop(f); f.inside = false; f.x = f.ox = X + 0.5; f.y = f.oy = Y; f.z = f.oz = Z + 0.5; f.vx = f.vy = f.vz = 0; f.mode = "ground"; f.job = "treed"; f.doing = "stuck up a tree"; f.task = waiting(v, f, ["HELP!", "i saw an egg", "it was easier going up", "don't tell mother"]); v.cue("timber", X, Y, Z, 0); return put({ y0: Y, f, name: `${f.name} is stuck up a tree`, say: `${f.name} is up a tree, and can't get down` });
  }
  if (v.folk.length < 6 || v.sad || v.folk.length >= v.most + 1) return false;
  for (let n = 0; n < 80; n++) { const a = Math.random() * 6.283, r = 44 + Math.random() * 24, x = Math.round(vx + Math.cos(a) * r), z = Math.round(vz + Math.sin(a) * r); if (x < 6 || z < 6 || x > W - 7 || z > D - 7) continue; const y = v.nav.surface(x, z), c = v.w.get(x, y - 1, z); if (y < 1 || v.nav.stand(x, y, z) !== 1 || c === M.LEAF || c === M.PINE || c === M.BLOSSOM) continue;
    const f = v.addFolk(x, z); f.job = "lost"; f.doing = "lost: take them to the campfire"; f.task = waiting(v, f, ["is this the way to the seaside?", "HELLO?", "i've been past that rock before", "anybody?"]); return put({ y0: y, f, name: `${f.name} is lost: to the campfire, please`, say: `there is a stranger out there, and they are lost. pick them up with the HAND, and put them down by the campfire` }); }
  return false;
}
function reward(w: Wishes, s: "food" | "gold" | "star" | "wood", n: number, x: number, y: number, z: number, said: string) {
  const v = w.v; if (s === "star") w.star(1, x, y, z); else { v.stock[s] += n; w.bag.push({ k: "gain", s, n, x, y, z }); } v.tell(said, "good"); v.cue("fanfare", x, y, z, 1); w.helped++; w.tale(said, "good"); w.moment = null;
}
/* once a tick. true while there is one */
export function moments(w: Wishes) {
  const v = w.v, m = w.moment, bad = w.open.some(o => o.trouble && !o.done);
  if (!m) {
    if (w.sandbox || w.stars < 3 || bad || --w.momentT > 0) return; const c = w.coming(); if (c && c.secs < 50 || w.gifts || w.ask) { w.momentT = TPS * 30; return; }
    for (let n = 0; n < NEXT.length; n++) { const k = NEXT[w.momentN++ % NEXT.length]; if (begin(w, k)) break; } w.momentT = TPS * (110 + irnd(70)); return;
  }
  m.t--; const [vx, vz] = v.land.village, f = m.f, gone = f && (f.dead || !v.folk.includes(f));
  if (gone) { w.moment = null; return; }
  if (m.k === "goldstar") {
    const s = v.meteors.find(q => q.gold); if (s?.hit) { v.meteors.splice(v.meteors.indexOf(s), 1); v.cue("firework", s.x, s.y, s.z, 1); reward(w, "gold", 6, s.x, s.y, s.z, "a golden star, caught in the air"); } else if (!s) { v.tell("it came down in the hills. there is gold in the hole", "good"); w.moment = null; } return;
  }
  if (m.k === "goat") { const G = v.goat; if (G.mode === "ground" && G.y < m.y0 - 3) reward(w, "food", 6, G.x, G.y + 4, G.z, "the goat is down, and there is cheese"); else if (m.t <= 0) w.moment = null; return; }
  const b = f!; if (b.mode !== "ground") return;
  if (m.k === "treed") {
    if (b.y < m.y0 - 4) { b.joy = 100; v.say(b, "never again", true); reward(w, "food", 9, b.x, b.y + 5, b.z, `${b.name} is down from the tree, with nine eggs`); if (b.job === "treed") v.drop(b); }
    else if (m.t <= 0) { v.drop(b); b.hole = 0; v.tell(`${b.name} jumped, in the end`); w.moment = null; v.toss(b, rnd(-0.2, 0.2), 0.2, rnd(-0.2, 0.2)); } else if (b.job !== "treed") { b.job = "treed"; b.doing = "stuck up a tree"; b.task = waiting(v, b, ["HELP!", "it was easier going up"]); }
    return;
  }
  if (Math.hypot(b.x - vx, b.z - vz) < 24 || v.sites.some(s => s.once && b.x > s.x - 7 && b.z > s.z - 7 && b.x < s.x + s.w + 7 && b.z < s.z + s.d + 7)) { const t = TRADES[irnd(TRADES.length)]; b.trade = t.id; b.joy = 100; v.drop(b); v.say(b, "oh, this will do", true); w.bag.push({ k: "gain", s: "people", n: 1, x: b.x, y: b.y + 6, z: b.z }); reward(w, "star", 1, b.x, b.y + 5, b.z, `${b.name} is staying, and turns out to be a ${t.name.toLowerCase()}`); }
  else if (m.t <= 0) { v.folk = v.folk.filter(q => q !== b); b.dead = true; v.cue("steam", b.x, b.y + 2, b.z); v.tell(`${b.name} went to look for the seaside`); w.moment = null; }
  else if (b.job !== "lost") { v.drop(b); b.job = "lost"; b.doing = "lost: take them to the campfire"; b.task = waiting(v, b, ["HELLO?", "was that a hand?", "anybody?"]); }
}
