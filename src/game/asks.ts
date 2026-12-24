/* now and then somebody comes to the big hand with a question. there is no right answer, only one that costs
   something else. whoever gets none works it out for themselves, and that is usually the last thing on the list. */
import type { Folk } from "./valley.ts";
import { TPS } from "./valley.ts";
import type { Wishes } from "./wishes.ts";
import { irnd, pick } from "../sim/util.ts";

type Good = "food" | "wood" | "stone" | "gold";
export interface Answer { name: string; icon: string; text: string; cost?: Partial<Record<Good, number>>; do: () => string; }
export interface Ask { id: string; who: string; icon: string; title: string; text: string; opts: Answer[]; }
interface Kind { id: string; icon: string; ready: (w: Wishes) => boolean; make: (w: Wishes, f: Folk) => Omit<Ask, "id" | "who" | "icon">; }
const LIFE = TPS * 240;
const cheer = (w: Wishes, n: number) => { for (const f of w.v.folk) { f.joy = Math.max(0, Math.min(100, f.joy + n)); if (n > 20) w.v.say(f, "dance", Math.random() < 0.4); } };
const gain = (w: Wishes, s: Good, n: number) => { const h = w.v.hearth(); w.v.stock[s] += n; w.bag.push({ k: "gain", s, n, x: h.x + 3, y: h.y + 8, z: h.z + 3 }); };
const grown = (w: Wishes) => w.v.folk.filter(f => !f.kid && f.mode === "ground");

export const ASKS: Kind[] = [
  { id: "pedlar", icon: "bag", ready: w => w.v.stock.wood + w.v.stock.food > 40, make: w => ({ title: "A pedlar, with a cart", text: "“Everything must go. So must I, before dark.”", opts: [
    { name: "The yellow stuff", icon: "gold", text: "8 gold, no questions asked.", cost: { wood: 30 }, do: () => { gain(w, "gold", 8); return "swapped a shed full of wood for a small bag of gold"; } },
    { name: "A book", icon: "bulb", text: "They will have a NEW IDEA by supper.", cost: { food: 16 }, do: () => { w.v.thought += 90 + w.v.ideas.size * 55; return "bought a book, and passed it round"; } },
    { name: "Good day to you", icon: "arrow", text: "Nothing bought, nothing lost.", do: () => "sent the pedlar on" }] }) },
  { id: "family", icon: "people", ready: w => !w.v.sad && w.v.folk.length > 5 && w.v.folk.length < w.v.most + 2, make: w => { const n = 2 + (w.ask?.n ?? 0) % 2; return { title: `${n === 2 ? "Two" : "Three"} of them, and no luggage`, text: "“Our village had a visit from a very large duck. Is there room by your fire?” There are no beds for them yet.", opts: [
    { name: "Come in, come in", icon: "home", text: `${n} new villagers, tonight. They are hungry, and need a roof.`, cost: { food: n * 4 }, do: () => { const h = w.v.hearth(); for (let k = 0; k < n; k++) { const f = w.v.addFolk(h.x - 2 + k * 3, h.z + 9); f.joy = 90; f.hunger = 40; w.v.say(f, "camp", true); } return `took in ${n} strangers, and moved up a bit`; } },
    { name: "A parcel for the road", icon: "food", text: "They will speak well of you: 1 star.", cost: { food: 5 }, do: () => { w.star(1); return "sent some travellers off with a pie"; } },
    { name: "We are full", icon: "close", text: "Nobody feels very good about it.", do: () => { cheer(w, -18); return "turned some travellers away, and were quiet all evening"; } }] }; } },
  { id: "bet", icon: "flag", ready: w => !!w.coming() && w.troubles > 1 && w.dare === 0, make: w => ({ title: "Somebody wants to bet on you", text: "“Two of us think you could handle worse than what is coming. The others would like a quiet life.”", opts: [
    { name: "Let it be worse", icon: "skull", text: "The next trouble is a step HARDER. See it off well, and it is worth 4 stars more.", do: () => { w.dare = 1; return "put everything they have on the big hand"; } },
    { name: "A quiet life", icon: "bell", text: "They dig in. The next trouble comes 2 minutes LATER.", cost: { wood: 20 }, do: () => { w.later(120); return "boarded up the windows, to be on the safe side"; } },
    { name: "No bets", icon: "close", text: "It comes when it comes.", do: () => "put their purses away again" }] }) },
  { id: "geese", icon: "feather", ready: w => w.troubles > 2 && !w.truce, make: w => ({ title: "An ambassador from the geese", text: "It has a very small hat. It is willing to talk.", opts: [
    { name: "Sign the treaty", icon: "book", text: "Next time it is the GEESE that are coming, they will stay at home.", cost: { food: 24 }, do: () => { w.truce = true; return "signed a treaty with the geese, in gravy"; } },
    { name: "Steal the hat", icon: "hand", text: "Everybody laughs for a week. The next trouble is a step HARDER.", do: () => { cheer(w, 60); w.dare = Math.max(w.dare, 1); return "stole an ambassador's hat"; } },
    { name: "Bow, and close the door", icon: "home", text: "It leaves. It looks back twice.", do: () => "were polite to a goose" }] }) },
  { id: "feast", icon: "food", ready: w => w.v.stock.food > w.v.folk.length + 14 && !w.v.night, make: (w, f) => ({ title: "It is somebody's birthday", text: "“I looked it up. It is always somebody's birthday.”", opts: [
    { name: "A proper feast", icon: "firework", text: "Everybody is delighted, and happy people have IDEAS sooner.", cost: { food: 18, wood: 6 }, do: () => { cheer(w, 100); w.v.thought += 70; const [x, z] = w.v.land.village; for (let k = 0; k < 6; k++) w.v.rocket(x + (k - 2.5) * 8, z - 8 + (k % 2) * 16, true); if (w.v.sad) w.v.sad = Math.max(0.5, w.v.sad - 1); return `had a feast because ${f.name} said so`; } },
    { name: "Everybody to the woods", icon: "wood", text: "35 wood by tonight, and a lot of grumbling.", do: () => { gain(w, "wood", 35); cheer(w, -25); return "spent a birthday chopping wood"; } },
    { name: "One candle", icon: "match", text: "It is the thought that counts.", do: () => { f.joy = 100; return `gave ${f.name} one candle`; } }] }) },
  { id: "climb", icon: "star", ready: w => grown(w).length > 5 && w.v.season !== "winter", make: (w, f) => { const go = (luck: number) => { if (Math.random() < luck) { gain(w, "gold", 10); w.star(1); f.joy = 100; return `${f.name} came down the hill with ten gold and a very long story`; } if (w.v.folk.includes(f)) { w.v.drop(f); f.stun = TPS * 40; f.hunger = 80; f.joy = 10; } return `${f.name} came down the hill faster than planned, and needs a lie-down`; }; return { title: "Somebody is off up the hill", text: `“There is something shiny at the top,” says ${f.name}. “I am nearly sure.”`, opts: [
    { name: "Off you go, then", icon: "flag", text: "An even chance: 10 gold and a star, or a very sore leg.", do: () => go(0.5) },
    { name: "Take a rope", icon: "wood", text: "Nine times out of ten it goes well: 10 gold and a star.", cost: { wood: 24 }, do: () => go(0.9) },
    { name: "Sit down", icon: "home", text: "They sulk, but they are in one piece.", do: () => { f.joy = 20; return `${f.name} was told to sit down`; } }] }; } },
  { id: "trees", icon: "tree", ready: w => w.v.w.trees.filter(t => !t.dead).length > 24 && w.v.season !== "winter", make: w => ({ title: "What are trees for, really?", text: "There are two schools of thought, and they are no longer speaking.", opts: [
    { name: "Firewood", icon: "wood", text: "Ten trees come down, and the shed is full: 60 wood.", do: () => { const [x, z] = w.v.land.village; for (const t of w.v.w.trees.filter(t => !t.dead && !w.v.siteAt(t.x, t.z, 1)).sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z)).slice(0, 10)) { w.v.cue("timber", t.x + 0.5, t.y + 6, t.z + 0.5, t.kind); w.v.w.fell(t); } gain(w, "wood", 60); return "cut down ten trees in one go"; } },
    { name: "Looking at", icon: "blossom", text: "An orchard goes up round the village, and everybody is happier for it.", cost: { food: 14 }, do: () => { w.v.bestow("orchard"); cheer(w, 40); return "planted an orchard"; } },
    { name: "Both", icon: "close", text: "Nobody is satisfied, which is what a compromise is.", do: () => "agreed to differ about trees" }] }) },
  { id: "moat", icon: "stone", ready: w => w.v.sites.filter(s => s.beds && s.once && s.done).length > 3 && w.v.stock.stone > 20, make: w => ({ title: "Straw burns, somebody has noticed", text: "“I only say what everybody is thinking.”", opts: [
    { name: "Wet it down every night", icon: "bucket", text: "Until the next trouble is over, houses hardly catch FIRE at all.", cost: { food: 10 }, do: () => { w.soaked = true; w.v.w.damp = 0.15; return "went round with buckets every evening"; } },
    { name: "Stone round the doors", icon: "brick", text: "The next trouble comes a minute later, and they feel safe: 1 star.", cost: { stone: 30 }, do: () => { w.later(60); w.star(1); return "put stone round every door"; } },
    { name: "It has been fine so far", icon: "close", text: "It has, too.", do: () => "decided that straw is fine" }] }) },
];

export const can = (w: Wishes, a: Answer) => (Object.entries(a.cost ?? {}) as [Good, number][]).every(([k, n]) => w.v.stock[k] >= n);
/* once a tick. a question is only what it is called, who asks it, and how long they will wait: the rest is made up on the spot */
export function asks(w: Wishes) {
  const v = w.v; if (w.sandbox || w.lost) return; const bad = w.open.some(o => o.trouble && !o.done);
  if (w.ask) { if (!w.said) { const k = ASKS.find(q => q.id === w.ask!.id), f = v.folk.find(q => q.id === w.ask!.f) ?? v.folk[0]; if (!k || !f) { w.ask = null; return; } w.said = { id: k.id, icon: k.icon, who: f.name, ...k.make(w, f) }; } if (!bad && --w.ask.t <= 0) reply(w, w.said.opts.length - 1, true); return; }
  if (bad || w.stars < 7 || --w.askT > 0) return; const c = w.coming(); if (c && c.secs < 30) { w.askT = TPS * 20; return; }
  const l = grown(w); if (!l.length) return; const can_ = ASKS.filter(k => !w.asked.slice(-4).includes(k.id) && k.ready(w)); if (!can_.length) { w.askT = TPS * 30; return; }
  const k = can_.sort((a, b) => w.asked.filter(q => q === a.id).length - w.asked.filter(q => q === b.id).length || Math.random() - 0.5)[0], f = pick(l); w.asked.push(k.id); w.ask = { id: k.id, f: f.id, t: LIFE, n: irnd(1000) }; w.said = null; w.askT = TPS * (170 + irnd(70)); v.cue("bell", f.x, f.y, f.z, 0); v.say(f, "hello", true);
}
export function reply(w: Wishes, n: number, late = false) {
  const q = w.said, a = q?.opts[n]; if (!q || !a || !late && !can(w, a)) return null; for (const [k, c] of Object.entries(a.cost ?? {}) as [Good, number][]) w.v.stock[k] -= c;
  const s = a.do(); w.ask = null; w.said = null; const said = /^[A-Z]{2}/.test(s) ? s : `they ${s}`; w.v.tell(late ? `nobody answered ${q.who}. ${said}` : said, late ? "plain" : "good"); w.tale(said, "plain"); w.act("answer", 0, 0); return said;
}
