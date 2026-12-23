/* what is holding them up, in one sentence each, and the one thing that would help. nobody should have to read forty
   people's minds to find out why there is no wood. */
import type { Folk, Valley, Want } from "./valley.ts";
import { TPS } from "./valley.ts";
import type { SiteKind } from "./plans.ts";
import { waits } from "./tasks.ts";

export type Cure = { t: "want"; k: Want } | { t: "build"; k: SiteKind } | { t: "go"; x: number; y: number; z: number } | { t: "people" };
export interface Woe { id: string; icon: string; say: string; more: string; cure?: Cure; btn?: string; }
const cap = (s: string) => s[0] + s.slice(1).toLowerCase();

/* whoever is at the bottom of something */
export const sunk = (v: Valley): Folk[] => v.folk.filter(f => f.hole && v.tick - f.hole < TPS * 12 && f.mode === "ground");
/* how much of each thing the building sites are still waiting for */
export function wanted(v: Valley) { const n = { wood: 0, stone: 0, gold: 0, sites: 0 }; for (const s of v.sites) if (!s.done && s.fails < 6 && !waits(v, s)) { const q = v.left(s); n.wood += q.wood; n.stone += q.stone; n.gold += q.gold; n.sites++; } return n; }

export function woes(v: Valley): Woe[] {
  const l: Woe[] = [], n = v.folk.length, up = (k: SiteKind) => v.sites.filter(s => s.kind === k && s.once).length, at = (j: string) => v.folk.filter(f => f.job === j).length; if (!n) return l;
  const S = sunk(v); if (S.length) l.push({ id: "hole", icon: "dig", say: S.length === 1 ? `${cap(S[0].name)} is stuck down a hole` : `${S.length} people are stuck down a hole`, more: "They pile up earth to climb out, and that takes a while. A lift with the HAND is quicker, and so is a load of SAND in the hole.", cure: { t: "go", x: S[0].x, y: S[0].y, z: S[0].z }, btn: "show me" });
  const F = v.stock.food, farms = up("farm"), marked = v.count("farm"), enough = Math.max(1, Math.ceil(n / 6)), cold = v.winter > 0.4;
  if (v.tick > TPS * 90 && F < n * 0.4) {
    const say = !F ? "The pantry is empty" : "The pantry is nearly empty", shut = n > 5 && v.beds > n ? " Nobody new moves in while it is." : "", w = (more: string, cure?: Cure, btn?: string) => l.push({ id: "food", icon: "food", say, more: more + shut, cure, btn });
    if (v.ideas.has("farming") && marked < enough) w(`${n} people want ${enough} wheat field${enough === 1 ? "" : "s"}, and there ${farms === 1 ? "is one" : "are " + (farms || "none")}.`, { t: "build", k: "farm" }, "mark out a field");
    else if (!v.wants.has("food")) w(cold ? "Nothing grows in winter. Fish, and whatever is left on the bushes, will have to do." : v.ideas.has("farming") ? "There are enough fields, but not enough people in them. RAIN makes the wheat grow, too." : "They live on berries, and nobody is picking any.", { t: "want", k: "food" }, "fetch food first");
    else w(cold ? "Nothing grows in winter. It gets better in spring." : v.ideas.has("farming") ? "They are at it. RAIN on the fields would help, and so would a FARMER or two." : "They are picking berries. SEEDS make more bushes.", { t: "people" }, "who does what");
  }
  const N = wanted(v);
  if (N.wood > v.stock.wood && v.stock.wood < 5 && N.sites) { const c = at("chop"), t = v.w.trees.length, only = v.wants.size && !v.wants.has("wood"); l.push({ id: "wood", icon: "wood", say: `No wood, and ${N.sites === 1 ? "a building is" : N.sites + " buildings are"} waiting`, more: t < 4 ? "There is hardly a tree left. Sow SEEDS in the open, and water them." : only ? `Most people were told to fetch ${[...v.wants].join(" and ")} first.` : c ? `${c === 1 ? "One is" : c + " are"} off to cut some. They want ${N.wood} in all.` : `They want ${N.wood}, and nobody is cutting any just now.`, cure: v.wants.has("wood") ? { t: "people" } : { t: "want", k: "wood" }, btn: v.wants.has("wood") ? "who does what" : "fetch wood first" }); }
  if (N.stone > v.stock.stone && v.stock.stone < 3 && !(N.wood > v.stock.wood && v.stock.wood < 5)) { const c = at("mine"); l.push({ id: "stone", icon: "stone", say: "No stone, and somebody is waiting for it", more: c ? `${c === 1 ? "One is" : c + " are"} off to the quarry. They want ${N.stone} in all. The SPADE brings some in, too.` : `They want ${N.stone}. The SPADE brings some in, too: dig where the rock shows.`, cure: v.wants.has("stone") ? { t: "people" } : { t: "want", k: "stone" }, btn: v.wants.has("stone") ? "who does what" : "fetch stone first" }); }
  if (N.gold > v.stock.gold && !l.some(o => o.id === "wood" || o.id === "stone")) l.push({ id: "gold", icon: "gold", say: `A building wants ${N.gold - v.stock.gold} more gold`, more: "It glitters in the rock of the mountain. Dig it out with the SPADE, or blow it out. The LOOKING GLASS shows where it is.", cure: { t: "go", x: v.land.peak[0], y: 30, z: v.land.peak[1] }, btn: "where?" });
  const out = v.folk.filter(f => !f.home && !f.kid).length, coming = v.sites.some(s => s.beds && !s.once);
  if (out > 1 && !coming && v.tick > TPS * 120) l.push({ id: "beds", icon: "home", say: `${out} people have no bed`, more: "And nobody new comes until there is one to spare.", cure: { t: "build", k: "house" }, btn: "build a house" });
  return l;
}
/* what comes in and what goes out, in about a day */
export function traffic(v: Valley, k: "wood" | "stone") {
  const b = v.books[k], N = wanted(v)[k], jobs = v.folk.filter(f => f.job === (k === "wood" ? "chop" : "mine")).length, out = Math.round(b.out), got = Math.round(b.in);
  return `<b>${k[0].toUpperCase() + k.slice(1)}: ${v.stock[k]}.</b> ${got > 2 || out > 2 ? `Lately ${got} came in and ${out} went out. ` : ""}${jobs ? `${jobs} ${jobs === 1 ? "is" : "are"} fetching more. ` : ""}<span>${N ? `The building sites still want ${N}. ` : ""}${v.wants.has(k) ? "Click: as you were." : `Click: everybody fetches ${k} first.`}</span>`;
}
