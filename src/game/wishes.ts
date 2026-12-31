/* what there is to do up here: wishes from below, things to discover, stars for both, and what the stars unlock.
   also the troubles: a storm, a grumbling hill, a hard winter, something falling out of the sky. */
import { LOOKS } from "../sim/looks.ts";
import { moments, type Moment } from "./moments.ts";
import type { Folk, Valley } from "./valley.ts";
import { DAY, TPS, YEAR } from "./valley.ts";
import { at, W, D } from "../sim/world.ts";
import { FLOOR, LIQUID, M } from "../sim/mats.ts";
import { asks, type Ask } from "./asks.ts";
import { clamp, irnd, pick, rnd } from "../sim/util.ts";
import { LAKE_Y } from "../sim/gen.ts";
import { PERKS, type PerkId } from "./perks.ts";
import { waits } from "./tasks.ts";
import { AWAY, burst, CALLED, FOLLY_LIMIT, FOLLY_SIZE, grassy, launch, raiseSpooks, recoverAnchors, rollBall, startBlaze, stepBalls, stepBlaze, stepSpooks, stillStanding, survey, surveyAt, WHAT } from "./extras.ts";
import { across, COMING, helps, lampBy, round, type Help, type Line } from "./ahead.ts";
import type { SiteKind } from "./plans.ts";
import type { IdeaId } from "./ideas.ts";

export const LOOK_TEXT = "With CAMERA (L), drag to pan. Hold Shift and drag to turn and tilt. Scroll to zoom.";

export type ToolId = "hand" | "dig" | "sand" | "water" | "seed" | "match" | "wood" | "stone" | "rain" | "honey" | "gunpowder" | "moss" | "oil" | "snow" | "firework" | "lava" | "lightning" | "popseed" | "ice" | "duck" | "lamp"
  | "acid" | "glass" | "soap" | "gas" | "cloner" | "thermite" | "meteor" | "spring" | "drain" | "peasant" | "nuke" | "glowcap" | "turf" | "berry";
/* how many stars each is worth waiting for; nought is there from the start */
export const UNLOCKS: [ToolId, number][] = [
  ["hand", 0], ["dig", 0], ["sand", 0], ["water", 0], ["seed", 0], ["match", 0], ["wood", 0], ["stone", 2], ["rain", 4], ["honey", 6], ["gunpowder", 8], ["moss", 10], ["firework", 12], ["popseed", 14], ["lightning", 16], ["lamp", 18], ["oil", 19], ["snow", 20],
  ["berry", 21], ["ice", 22], ["lava", 24], ["duck", 25], ["glass", 26], ["soap", 27], ["turf", 28], ["acid", 30], ["spring", 31], ["drain", 32], ["glowcap", 33], ["gas", 34], ["peasant", 36], ["cloner", 38], ["thermite", 40], ["meteor", 43], ["nuke", 46],
];

export interface Discovery { id: string; name: string; hint: string; on: string; min?: number; }
export const DISCOVERIES: Discovery[] = [
  { id: "tree", name: "A tree from a seed", hint: "Seeds, and a splash of water.", on: "tree" },
  { id: "steam", name: "Tssss", hint: "Water on something hot.", on: "steam" },
  { id: "fly", name: "Peasants can fly", hint: "Throw one a good 40 paces.", on: "landed", min: 40 },
  { id: "chute", name: "They packed parachutes", hint: "Let go of somebody very high up.", on: "chute" },
  { id: "space", name: "Peasants in space", hint: "Up. More up.", on: "space" },
  { id: "duckfly", name: "Ducks fly better", hint: "Throw a duck.", on: "duckflight", min: 12 },
  { id: "duckling", name: "A duckling", hint: "A well-fed duck. They like seeds.", on: "duckling" },
  { id: "boom", name: "Boom", hint: "A heap of gunpowder and a match.", on: "boom" },
  { id: "bounce", name: "Boing", hint: "Drop somebody on springmoss.", on: "bounce" },
  { id: "honey", name: "Breakfast in my boots", hint: "Leave honey where they walk.", on: "honey" },
  { id: "glass", name: "Glass", hint: "Sand, and lightning. Or lava.", on: "glass" },
  { id: "obsidian", name: "New stone", hint: "Lava meets water.", on: "obsidian" },
  { id: "pop", name: "The pond jumped", hint: "Popseed does not like water.", on: "pop" },
  { id: "freeze", name: "Ice on the pond", hint: "Wait for winter.", on: "freeze" },
  { id: "melt", name: "Meltwater", hint: "Something hot, something frozen.", on: "melt" },
  { id: "gold", name: "Gold!", hint: "It is in the rock. Dig, or blast.", on: "goldseen" },
  { id: "firework", name: "Ooooh", hint: "Light the sky up.", on: "firework" },
  { id: "bath", name: "Bath time", hint: "Soap, water, a peasant.", on: "bath" },
  { id: "acid", name: "It tingles", hint: "Pour acid on nearly anything.", on: "acid" },
  { id: "gas", name: "Do not strike a match", hint: "Gas, and a match.", on: "gasflash" },
  { id: "thermite", name: "Hotter than hot", hint: "Light some thermite. Stand back.", on: "thermite" },
  { id: "clone", name: "More of the same", hint: "Give the cloner a taste of something.", on: "clone" },
  { id: "moss", name: "It spreads", hint: "Springmoss likes a wet bank.", on: "moss" },
  { id: "meteor", name: "Delivery from space", hint: "Meteors are full of useful things.", on: "meteor" },
];

const WET = ["water", "rain", "stone", "dig", "sand", "wood", "ice", "snow", "glass", "spring", "drain", "turf", "soap"];
export interface Wish {
  id: string; who: string; folk?: number; title: string; text: string; hint: string; stars: number; need: number; have: number; tool?: ToolId;
  where?: () => [number, number, number] | null; check: (n: { k: string; n: number; f?: Folk; x: number; y: number; z: number; s?: string } | null, w: Wish) => void; born: number; done?: number; limit?: number; trouble?: boolean; over?: () => boolean;
  /* how a trouble ended, and where to stand to see it all */
  ring?: () => [number, number, number];
  /* where something is still missing: marked on the ground, one post for each */
  posts?: () => [number, number, number][];
  /* everywhere else it is needed as well */ more?: () => [number, number, number][];
  /* it is a matter of who does what */ folks?: boolean;
  /* what a drag had better make, for this */ shape?: "roof" | "wall";
  verdict?: string; failed?: boolean; luck?: boolean; status?: string; frame?: () => [number, number, number, number, number] | null;
}
type Maker = { id: string; ready: () => boolean; make: () => Partial<Wish> & Pick<Wish, "title" | "text" | "hint" | "need" | "check"> };

/* The old save format counted only the interior, excluding the last row
   on each side. Both sizes use a padded border. */
export function exposedGold(m: Uint8Array, width: number, depth: number) {
  const row = width + 2, layer = row * (depth + 2);
  let n = 0;
  // Only a few thousand of the valley's six million blocks are gold.
  // Search layers 1 through 57 and exclude the padded rim and outermost tiles.
  for (let i = m.indexOf(M.GOLD, 2 * layer); i >= 0 && i < 59 * layer; i = m.indexOf(M.GOLD, i + 1)) {
    const x = i % row, z = Math.floor((i % layer) / row);
    if (x >= 2 && x < width && z >= 2 && z < depth &&
      (!m[i + 1] || !m[i - 1] || !m[i + row] || !m[i - row] || !m[i + layer])) n++;
  }
  return n;
}

export const ACTION_LIMIT = 160;
interface Stamp { columns: Uint32Array; starts: Uint32Array[] }
interface Action { x: number; z: number; k: string; t: number; stamp?: Stamp }

// A brush stroke has one location. A blueprint can use the same material
// in several places, any of which might have helped a wish along.
function distanceTo(a: Action, x: number, z: number) {
  let best = (a.x - x) ** 2 + (a.z - z) ** 2;
  const columns = a.stamp?.columns;
  if (columns) for (let i = 1; i < columns.length && best; i++) {
    const k = columns[i];
    best = Math.min(best, (k % W - x) ** 2 + (Math.floor(k / W) - z) ** 2);
  }
  return Math.sqrt(best);
}

export class Wishes {
  v: Valley; stars = 0; open: Wish[] = []; granted: string[] = []; found = new Set<string>(); unlocked = new Set<ToolId>(); fresh = new Set<ToolId>();
  sandbox = false; won = false; bag: { k: "star" | "tool" | "found" | "wish" | "trouble" | "win" | "level" | "newwish" | "paces" | "verdict" | "gain" | "year" | "gift" | "folly" | "bet" | "aloft" | "moon" | "feather" | "heart" | "lost" | "minus"; s: string; more?: string; n?: number; x?: number; y?: number; z?: number }[] = [];
  looked = 0; turned = 0; zoomed = 0; cool = TPS * 2; troubleT = TPS * 252; troubles = 0; level = 0; winterDeaths = 0;
  private makers: Maker[]; private gold1 = -1; private record = 0;
  /* the first ten tools have a number each, and keep it. the rest live in the bag */
  bar: ToolId[] = ["hand", "dig", "sand", "water", "seed", "match", "wood", "stone", "rain", "honey"]; spare: ToolId[] = [];
  /* what the hand has been up to lately, and where: only what comes of that earns a star */
  acts: Action[] = [];
  act(k: string, x: number, z: number, stamp?: Stamp) {
    const a = this.acts, t = this.v.tick;
    // A wide stamp is one action per brush. A later dab mustn't extend
    // the lifetime of every distant point in the same stamp.
    if (!stamp) for (let q = a.length - 1; q >= 0 && q > a.length - 6; q--) {
      if (!a[q].stamp && a[q].k === k && Math.hypot(a[q].x - x, a[q].z - z) < 5) { a[q].t = t; return; }
    }
    a.push({ k, x, z, t, stamp }); if (a.length > ACTION_LIMIT) a.shift();
  }
  near(x: number, z: number, r: number, secs: number, ...kinds: string[]) {
    const t = this.v.tick - secs * TPS;
    return this.acts.some(a => a.t >= t && (!kinds.length || kinds.includes(a.k)) && distanceTo(a, x, z) <= r);
  }
  mine(n: { k: string; f?: Folk; x: number; z: number }) {
    const { x, z, f } = n; if (this.sandbox) return true;
    if (f && ["landed", "chute", "space", "bounce", "swim"].includes(n.k)) return this.v.tick - (f.handT ?? -9999) < TPS * 25 || this.near(f.fromX, f.fromZ, 34, 25);
    switch (n.k) {
      case "honey": return this.near(x, z, 16, 400, "honey", "spring", "cloner"); case "bath": return this.near(x, z, 20, 400, "soap", "cloner"); case "tree": return this.near(x, z, 11, 420, "seed", "water", "rain", "spring", "cloner");
      case "duckling": return this.near(x, z, 24, 150, "seed", "cloner"); case "moss": return this.near(x, z, 26, 600, "moss", "water", "rain"); case "wheat": return this.near(x, z, 20, 100, "rain", "water", "spring"); case "meteor": return this.near(x, z, 40, 30, "meteor");
      case "freeze": case "goldseen": case "duckflight": return true; default: return this.near(x, z, 34, 60);
    }
  }
  constructor(v: Valley, sandbox = false) {
    this.v = v; this.sandbox = sandbox; for (const [t, n] of UNLOCKS) if (sandbox || n === 0) this.unlocked.add(t);
    this.makers = this.script();
  }
  get next() { return UNLOCKS.find(u => !this.unlocked.has(u[0])) ?? null; }
  static LEVELS: [number, string][] = [[0, "a camp"], [4, "a hamlet"], [8, "a village"], [13, "a market town"], [18, "a proper town"], [24, "a small kingdom"]];
  /* a town is still a town when two people have gone home. it takes more than that */
  get rank() { const L = Wishes.LEVELS, n = this.v.folk.length; for (let k = L.length - 1; k > 0; k--) if (n >= L[k][0] * (k < this.level ? 0.6 : 1)) return L[k][1]; return L[0][1]; }

  /* presents waiting to be opened, and what is in the one on top: it stays the same until one of the three is taken */
  gifts = 0; private offer: PerkId[] = []; private lucky = 0; private passed: PerkId[] = [];
  choices() { const v = this.v, l = PERKS.filter(p => !v.perks.has(p.id) && (!p.ready || p.ready(v))).map(p => p.id); this.offer = this.offer.filter(p => l.includes(p)); /* one of the three is something to look at, if there is any left; and what was turned down goes to the back of the queue */
    while (this.offer.length < Math.min(3, l.length)) { const left = l.filter(p => !this.offer.includes(p)), see = (p: PerkId) => !!PERKS.find(q => q.id === p)!.sight, late = this.passed.slice(-4), sights = left.filter(p => see(p) && (!late.includes(p) || left.length < 5)), kind = !this.offer.some(see) && sights.length ? sights : left.some(p => !see(p)) ? left.filter(p => !see(p)) : left, best = Math.min(...kind.map(p => this.passed.lastIndexOf(p))); this.offer.push(pick(kind.filter(p => this.passed.lastIndexOf(p) === best))); } return this.offer.map(id => PERKS.find(p => p.id === id)!); }
  private gift(why: string) { if (this.sandbox || !this.choices().length || this.gifts > 2) return; this.gifts++; this.bag.push({ k: "gift", s: why }); }
  take(id: PerkId) { const v = this.v, p = PERKS.find(q => q.id === id); if (!p || !this.gifts || v.perks.has(id)) return false; v.perks.add(id); if (id === "damp") v.w.damp = 0.5; if (p.sight) v.bestow(id); this.gifts--; this.passed.push(...this.offer.filter(q => q !== id)); this.offer = []; this.star(0); v.tell(p.sight ? `${p.name.toLowerCase()}!` : `from now on: ${p.name.toLowerCase()}`, "good"); this.tale(`the big hand chose ${p.name.toLowerCase()}`, "idea"); v.note("perk", 0, 0, 0, 1, undefined, id); return true; }

  /* three disasters without so much as a kind word in between, and they are off */
  lost = false;
  private kind_ = 0;
  private loseHeart() { const v = this.v; if (this.sandbox) return; this.kind_ = 0; v.hearts--; this.bag.push({ k: "heart", s: "-", n: v.hearts }); if (v.hearts > 0) return; this.lost = true; this.tale("they packed up and left", "bad"); this.bag.push({ k: "lost", s: "" }); }
  private takeHeart() { const v = this.v; if (v.hearts >= 3) return; v.hearts++; this.bag.push({ k: "heart", s: "+", n: v.hearts }); }
  star(n: number, x?: number, y?: number, z?: number) {
    this.stars += n; if (n > 0) this.bag.push({ k: "star", s: "", n, x, y, z }); else if (n < 0) this.bag.push({ k: "minus", s: "", n: -n }); if (!this.sandbox) this.v.room = Math.min(26, 6 + Math.floor(this.stars * 0.55));
    this.v.stars = this.stars;
    /* when there are no more tools to be had, there are presents */
    if (n > 0 && !this.sandbox) for (let k = Math.floor((this.stars - n) / 8); k < Math.floor(this.stars / 8); k++) if ((k + 1) * 8 > 46) this.gift(`for ${(k + 1) * 8} stars`);
  }
  /* wishes that somebody had, and somebody up here granted */
  get kindly() { return this.granted.filter(g => !/^(look|heart|storm|stars|lava|giant|geese|blaze|spooks|snow|balls|winter.*)$/.test(g)).length; }
  /* new tools come one at a time, with long enough in between to try the last one, and not in the middle of an emergency */
  private gaveT = -9999;
  private give() {
    const u = this.next; if (!u || this.stars < u[1] || this.sandbox || this.open.some(w => w.trouble && !w.done) || this.v.tick - this.gaveT < TPS * (this.unlocked.size < 11 ? 14 : this.stars > u[1] + 4 ? 22 : 40)) return;
    this.gaveT = this.v.tick; this.unlocked.add(u[0]); this.fresh.add(u[0]); this.bag.push({ k: "tool", s: u[0] });
  }
  private who(): Folk | undefined { const used = new Set(this.open.map(w => w.folk)); const l = this.v.folk.filter(f => !used.has(f.id) && f.mode === "ground"); return l.length ? pick(l) : pick(this.v.folk); }
  /* one that has been round before has a few words to say about that */
  private second(m: ReturnType<Maker["make"]>, id: string) { if (!this.shelved.delete(id)) return m; const i = m.text.indexOf("” "); return i < 0 ? m : { ...m, text: pick(["“I know nobody got round to it last time.” ", "“About that thing we never did.” ", "“It was my idea first, you know.” ", "“Is it too late to ask again?” "]) + m.text.slice(i + 2) }; }
  add(m: Partial<Wish> & Pick<Wish, "title" | "text" | "hint" | "need" | "check">, id: string, f?: Folk) {
    f ??= this.who();
    const w: Wish = { id, who: f?.name ?? "THE VILLAGE", folk: f?.id, stars: 1, have: 0, born: this.v.tick, ...m };
    if (!w.where && f) w.where = () => { const q = this.v.folk.find(p => p.id === w.folk); return q ? [q.x, q.y + 6, q.z] : null; };
    this.open.push(w); this.bag.push({ k: w.trouble ? "trouble" : "newwish", s: w.id });
  }

  private script(): Maker[] {
    const v = this.v, [vx, vz] = v.land.village;
    const on = (k: string): Wish["check"] => (n, w) => { if (n && n.k === k && this.mine(n)) w.have++; };
    /* the nearest bit of sand with nothing on it: where the lightning should go */
    let sand: [number, number, number] | null = null; const beach = () => { if (sand && v.w.get(sand[0] | 0, sand[1] - 4, sand[2] | 0) === M.SAND) return sand; if (sand && v.tick % 40) return sand; let best = 1e9; const [vx, vz] = v.land.village; for (let z = 4; z < D - 4; z += 2) for (let x = 4; x < W - 4; x += 2) { const y = v.w.ground(x, z), d = Math.hypot(x - vx, z - vz); if (d > 20 && d < best && v.w.get(x, y, z) === M.SAND && v.w.get(x, y - 1, z) === M.SAND && v.w.get(x + 2, v.w.ground(x + 2, z), z) === M.SAND && v.w.sky(x, y + 2, z)) { best = d; sand = [x + 0.5, y + 4, z + 0.5]; } } return sand; };
    const self = (id: string) => this.open.find(w => w.id === id), on2 = (k: string): Wish["check"] => (n, w) => { if (n?.k === k) w.have++; };
    const L: Maker[] = [
      { id: "look", ready: () => true, make: () => ({ who: "FIRST THINGS FIRST", folk: -1, title: "Look around", text: LOOK_TEXT, hint: "WASD moves. N opens the map. Home takes you back.", need: 100, where: () => null, check: () => { const w = self("look"); if (w) { const a = Math.min(1, this.turned / 0.7), b = Math.min(1, this.zoomed / 0.25); w.have = Math.floor(a * 50 + b * 50); /* some people never look round, and get on with it */ if (v.tick - w.born > TPS * (this.acts.length ? 45 : 90)) w.have = 100; w.status = a < 1 && b < 1 ? undefined : a < 1 ? "✓ closer. Now TURN it round a bit." : b < 1 ? "✓ turned. Now get CLOSER, or further away." : undefined; } } }) },
      { id: "fire", ready: () => this.past("look"), make: () => ({ title: "Light the campfire", text: "“Anybody got a light?” Take the MATCH and touch the logs in the middle of the village.", hint: "Pick the match from the bar at the bottom, then click the logs.", need: 1, tool: "match", where: () => { const h = v.hearth(); return [h.x + 3.5, h.y + 5, h.z + 3.5]; }, check: () => { const w = self("fire"); const h = v.hearth(); if (w && h.lit && (this.v.tick - w.born > TPS * 20 || this.near(h.x + 3, h.z + 3, 14, 40, "match", "lava", "lightning", "meteor", "gunpowder", "thermite"))) w.have = 1; } }) },
      { id: "lift", ready: () => this.past("fire"), make: () => { const f = this.who()!; return { who: f?.name, folk: f?.id, title: "The view from up there", text: `“I'd like to see my house from the sky.” Pick ${f?.name ?? "somebody"} up with the HAND, and lift.`, hint: "Hold the mouse button down on them, and turn the WHEEL (or press SPACE) to go up. Let go when you like. They bounce.", need: 1, tool: "hand" as ToolId, check: n => { if (n && n.k === "lifted" && n.f?.id === self("lift")?.folk && n.n > 9) self("lift")!.have = 1; } }; } },
      { id: "plot", ready: () => this.past("lift"), make: () => { const f = v.folk.find(q => !q.home && !v.sites.some(s => s.owner === q.name)) ?? v.folk.find(q => !q.home) ?? this.who()!; return { who: f?.name, folk: f?.id, title: "Somewhere to live", text: `“I've been sleeping under a duck.” Press BUILD, choose a house, and pick a good spot for ${f?.name ?? "them"}. They do the rest.`, hint: "Flat ground near the trees saves them a walk. T turns the house round.", need: 1, stars: 1, where: () => [vx, v.w.ground(vx, vz) + 8, vz + 10], check: n => { const w = self("plot"); if (w && n?.k === "ordered" && n.s?.includes("house")) { w.have = 1; /* and it is theirs, not the next one's in the queue */ const s = v.sites.filter(q => q.ordered && q.beds && !q.once).at(-1); if (s && !v.sites.some(q => q !== s && q.owner === w.who)) { s.owner = w.who; s.name = w.who[0] + w.who.slice(1).toLowerCase() + "'s house"; } } } }; } },
      { id: "pond", ready: () => this.past("lift"), make: () => ({ who: "THREE DUCKS", folk: -1, title: "The duck pond is dry", text: "“Quack.” (The big lake is full of fish, and fish are rude.) Pour WATER into the small sandy hollow by the village.", hint: "Hold the button down over the hollow. A bigger brush pours faster.", need: 70, tool: "water", where: () => [v.pond[0], v.pond[1] + 5, v.pond[2]], check: () => { const w = self("pond"); if (!w || v.tick % 10) return; const n = this.wetIn(v.pond[0], v.pond[1], v.pond[2], 7); if (this.pond0 < 0) this.pond0 = 0; /* rain counts, so that the card says what the eye sees, but rain alone is nobody's doing */ const mine = this.near(v.pond[0], v.pond[2], 18, 900, "water", "rain", "spring", "ice", "snow"); w.have = clamp(n, 0, mine ? 70 : 55); } }) },
      { id: "trees", ready: () => this.past("pond"), make: () => ({ title: "Somewhere to sit", text: "“It could do with some shade.” Scatter SEEDS on open ground, then water them. Grow three trees.", hint: "Seeds need a little gap from other trees, and just a splash of water.", need: 3, stars: 2, tool: "seed", check: this.sowing() }) },
      { id: "island", ready: () => this.past("lift"), make: () => { const f = this.who()!; if (f) f.islander = true; const [ix, iz] = v.land.island; return { who: f?.name, folk: f?.id, title: "The island", text: `${f?.name ?? "Somebody"} has always wanted a picnic on the island in the lake, but can't stand wet socks. Get them across.`, hint: "Build a WOOD bridge, heap up sand, or just throw them. There is no wrong way.", need: 1, stars: 2, tool: "wood" as ToolId, posts: () => (this.halt ? [this.halt] : []), where: () => { const y = v.w.ground(ix, iz); return [ix + 0.5, y + 12, iz + 0.5]; }, check: n => { const w = self("island"); if (!w || v.tick % 12) return; let q = v.folk.find(p => p.id === w.folk); if (!q) { q = this.who(); if (q) { w.folk = q.id; w.who = q.name; q.islander = true; } return; } q.islander = true; const d = Math.hypot(q.x - ix, q.z - iz); if (d < 8 && q.mode === "ground" && q.y > LAKE_Y && (v.tick - (q.handT ?? -9999) < TPS * 90 || q.job === "cross" || v.tick - this.crossT < TPS * 60)) { w.have = 1; q.joy = 100; w.verdict = v.tick - (q.handT ?? -9999) < TPS * 90 ? `${q.name} landed on the island` : `${q.name} walked over, with dry socks`; } else if (!n && v.tick % 60 === 0 && q.mode === "ground" && !q.stun) this.across(q, ix, iz, d < 18 && v.tick - (q.handT ?? -9999) < TPS * 90); } }; } },
      { id: "goat", ready: () => this.past("trees") || this.past("island"), make: () => { const f = this.who()!; return { who: f?.name, folk: f?.id, title: "Anyone seen my goat?", text: "“I miss my goat.” It is up on the tall rock at the back of the valley. Nobody knows how. Bring it home.", hint: "Pick the goat up with the HAND and carry it (or lob it) to the campfire.", need: 1, stars: 2, tool: "hand" as ToolId, where: () => [v.goat.x, v.goat.y + 6, v.goat.z], check: () => { const w = self("goat"); if (w && v.goat.home) w.have = 1; } }; } },
      { id: "houses", ready: () => this.past("trees"), make: () => ({ who: "THE VILLAGE", folk: -1, title: "A roof each", text: "BUILD houses until there are four with a roof on. A house is 45 wood or so, and two beds.", hint: "Short of wood? Click the logs in the top left corner, and everybody goes for wood first.", need: 4, stars: 2, where: () => null, check: () => { const w = self("houses"); if (w) w.have = Math.min(4, v.sites.filter(s => s.beds && s.once).length); } }) },
      { id: "fly", ready: () => this.stars >= 6, make: () => { const f = this.who()!, best = Math.round(this.record), n = best < 60 ? 60 : Math.min(150, Math.ceil((best + 8) / 5) * 5); return { who: f?.name, folk: f?.id, title: best < 60 ? "The long jump" : "Beat the record", text: best < 60 ? `“Bet I could fly 60 paces.” Throw ${f?.name ?? "anybody"} (or anybody else) that far.` : `“${best} paces? Is that all?” Throw ${f?.name ?? "anybody"} (or anybody else) ${n} paces.`, hint: best < 60 ? "Grab, swing the mouse, let go on the way up. The further the swing, the further they go." : "A long swing, and let go high up. Starting from a hill helps.", need: n, stars: 2, tool: "hand" as ToolId, check: n => { const w = self("fly"); if (!w) return; /* (what has been flown has been flown) */ if (!w.have && this.record >= 12) { w.have = Math.min(w.need - 1, Math.round(this.record)); w.status = `${Math.round(this.record)} is the best so far.`; } if (n && n.k === "landed" && n.f && n.n >= 4 && this.mine(n)) { w.have = Math.max(w.have, Math.min(w.need, Math.round(n.n))); w.status = `${Math.round(n.n)} paces. ${this.howTo() || "Further!"}.`; } } }; } },
      { id: "gold", ready: () => this.unlocked.has("gunpowder"), make: () => (this.glint ??= this.vein(), { title: "Something glitters", text: "“There's gold in that mountain, my gran said.” And there it is, shining in the rock. DIG it out, or blast it with GUNPOWDER: two dozen lumps.", hint: "It is right under the arrow. DIG takes it straight to the village. Or pour a heap of gunpowder on it, and touch that with a match.", need: 24, stars: 2, tool: "dig", where: () => { const [x, z] = this.glint ?? this.vein(); return [x + 0.5, v.w.ground(x, z) + 4, z + 0.5]; }, check: n => { const w = self("gold"); if (n && n.k === "golddug" && w) { w.have = clamp(w.have + n.n, 0, 24); return; } if (w && v.tick % 40 === 0) { const g = this.countGold(); if (this.gold1 >= 0 && this.blasting()) w.have = Math.min(24, w.have + Math.max(0, g - this.gold1)); this.gold1 = g; } } }) },
      { id: "bounce", ready: () => this.unlocked.has("moss"), make: () => ({ title: "Boing", text: "“What does that green stuff do?” Paint a patch of SPRINGMOSS and drop people on it. Five good bounces.", hint: "The higher you let go, the higher they bounce. Every bounce counts.", need: 5, stars: 2, tool: "moss", check: on("bounce") }) },
      { id: "breakfast", ready: () => this.unlocked.has("honey"), make: () => ({ title: "Breakfast", text: "“Honey. HONEY. Is that too much to ask?” Spill some HONEY where they walk, and let three of them find it.", hint: "Around the campfire is a good place. A little goes a long way.", need: 3, tool: "honey", check: on("honey") }) },
      { id: "wheat", ready: () => v.sites.some(s => s.kind === "farm" && s.once) && this.unlocked.has("rain"), make: () => ({ title: "Rain, please", text: "“The wheat's gone thirsty.” Send a RAIN cloud over the field, and see 30 stalks ripen.", hint: "Rain and wet ground ripen wheat three times as fast.", need: 30, tool: "rain", where: () => { const s = v.sites.find(q => q.kind === "farm" && q.once); return s ? [s.x + s.w / 2, s.y + 7, s.z + s.d / 2] : null; }, check: on("wheat") }) },
      { id: "show", ready: () => this.unlocked.has("firework") && (v.hour > 0.72 || v.hour < 0.1), make: () => { const f = this.who()!; return { who: f?.name, folk: f?.id, title: "It's my birthday", text: `${f?.name ?? "Somebody"} is ${20 + irnd(50)} today. Five FIREWORKS over the village, please.`, hint: "One click, one rocket.", need: 5, stars: 2, tool: "firework" as ToolId, check: on("firework") }; } },
      { id: "window", ready: () => this.unlocked.has("lightning"), make: () => ({ where: () => beach(), title: "A window", text: "“I hear sand turns to GLASS if you hit it hard enough.” Make 25 panes out of sand.", hint: "Throw LIGHTNING at a beach. Lava does it too, slowly.", need: 25, stars: 2, tool: "lightning", check: n => { const w = self("window"); if (w && n?.k === "glass") w.have++; } }) },
      { id: "town", ready: () => this.past("houses"), make: () => ({ who: "THE VILLAGE", folk: -1, title: "Room for more", text: "Word gets round about a valley where wishes come true. The more stars you have, the more people come. Grow to sixteen.", hint: "They need a bed and something to eat as well: trees for wood, rain for wheat.", need: 16, stars: 3, where: () => null, check: () => { const w = self("town"); if (w) w.have = Math.min(16, v.folk.length); } }) },
      { id: "ideas", ready: () => this.past("houses"), make: () => ({ who: "THE VILLAGE", folk: -1, title: "Put ideas in their heads", text: "Well-fed folk think of things, but something has to happen first. Open the BOOK to see what would give them the next few.", hint: "Rubble gives them masonry. Fire gives them buckets. A swim gives them fishing.", need: 8, stars: 2, where: () => null, check: () => { const w = self("ideas"); if (w) w.have = Math.min(8, v.ideas.size); } }) },
      ...([
        ["market", "market", 11, null, "Somewhere to haggle", "“I've got eggs, she's got cheese, and we keep missing each other.” They want a MARKET. Where shall it go?", "A market makes everybody happier, and happy people have ideas nearly half as fast again.", 2],
        ["mill", "mill", 0, "milling", "Round and round", "“If the wind did the grinding, I could sit down.” They want a WINDMILL, and they want you to choose the spot.", "A windmill makes twice the bread out of the same wheat.", 2],
        ["tower1", "tower", 0, "watch", "Somebody ought to keep a lookout", "“Things keep falling on us, and we're always looking the other way.” They want a WATCHTOWER.", "With a watchtower there is nearly twice as long to get ready for trouble.", 2],
        ["hall", "hall", 16, "masonry", "There was a meeting", "It was about having somewhere to hold meetings. They want a TOWN HALL.", "A town hall makes room for four more people.", 3],
        ["baths1", "baths", 12, "baths", "Behind the ears", "“When did you last wash?” “What year is it?” They want BATHS, with hot water.", "Whoever has had a bath is happy for hours. In a village that has lost heart, it helps a great deal.", 2],
        ["light1", "light", 15, "beacon", "Ships in the night", "There are boats out there, and they all go somewhere else. They want a LIGHTHOUSE.", "A boat will call every morning. It takes some of whatever there is too much of, and leaves what is short. Ghosts can't bear the thing.", 3],
        ["duck1", "duck", 0, "goldwork", "Something enormous", "“It should be a duck,” said somebody, and it went very quiet. “A GOLDEN one.” Find a place for it.", "It takes gold, and a golden feather for every quarter: they come down when a trouble is seen off with two stars or more.", 2],
      ] as [string, SiteKind, number, IdeaId | null, string, string, string, number][]).map(([id, kind, pop, idea, title, text, hint, stars]): Maker => ({ id, ready: () => v.folk.length >= pop && (!idea || v.ideas.has(idea)) && !v.sad && v.sites.filter(s => s.beds && s.once).length >= 3 && !(v.sites.some(s => s.kind === kind)) && !this.open.some(w => /^(market|mill|tower1|hall|duck1|baths1|light1|rocket1)$/.test(w.id)), make: () => ({ who: "THE VILLAGE", folk: -1, title, text, hint, need: 100, stars, where: () => { const s = v.sites.find(q => q.kind === kind); return s ? [s.x + s.w / 2, s.y + s.h + 3, s.z + s.d / 2] : null; },
        check: () => { const w = self(id); if (!w || v.tick % 15) return; const s = v.sites.find(q => q.kind === kind); /* (the duck is a wish of its own once there is a place for it) */ w.have = !s ? 0 : s.once || kind === "duck" ? 100 : clamp(Math.round((s.built / s.cells.length) * 100), 1, 99); w.status = s && w.have < 100 ? "They are at it." : undefined; } }) })),
      { id: "folly", ready: () => this.stars >= 9 && this.unlocked.has("stone"), make: () => ({ title: "Something of your own", text: "“You never build anything for YOURSELF.” Put something up, anywhere: fifty blocks or so of WOOD or STONE. A tower, a bridge, a wall, a mistake.", hint: "Hold the button still and it grows upwards. Then stand back for a moment: they will think of a name for it, and go there for picnics.", need: 1, stars: 2, tool: "stone", check: on2("folly") }) },
      { id: "trade", ready: () => v.folk.filter(f => !f.kid).length >= 6 && this.stars >= 4, make: () => ({ title: "What do you want to be?", text: "“What am I FOR?” Click on somebody with the HAND, and give them a TRADE. Do it for two of them.", hint: "Just a click, with no throwing. A FARMER fills the pantry, a BUILDER is quick, a THINKER has ideas, and a GUARD goes for geese.", need: 2, stars: 1, tool: "hand", where: () => { const f = v.folk.find(q => !q.kid && !q.trade && q.mode === "ground" && !q.inside); return f ? [f.x, f.y + 6, f.z] : null; }, check: () => { const w = self("trade"); if (w) w.have = Math.min(2, v.folk.filter(f => f.trade).length); } }) },
      { id: "duck", ready: () => v.sites.some(s => s.kind === "duck"), make: () => ({ who: "EVERYBODY", folk: -1, title: "THE GOLDEN DUCK", text: "They are building it at last. It takes a great deal of GOLD, and four GOLDEN FEATHERS: a quarter of the duck for each.", hint: "Gold lies in the mountain, the cave, the tall rock and deep down everywhere. A feather comes down whenever you see off a trouble with two stars or more.", need: 100, stars: 5, where: () => { const s = v.sites.find(q => q.kind === "duck"); return s ? [s.x + 6.5, s.y + 22, s.z + 6.5] : null; }, check: () => { const w = self("duck"), s = v.sites.find(q => q.kind === "duck"); if (w && s) { w.have = s.once ? 100 : Math.min(99, Math.round((s.built / s.cells.length) * 100)); w.status = s.once ? undefined : waits(v, s) ? `It wants another golden feather: ${v.feathers} of 4. See off a trouble.` : v.stock.gold < 3 ? "They are short of gold." : `Golden feathers: ${v.feathers} of 4.`; } } }) },
    ];
    /* what a village needs when it has given up */
    L.push({ id: "heart", ready: () => false, make: () => { let bangs = 0; return ({ who: "THE VILLAGE", folk: -1, title: "They have lost heart", text: "Ideas come slowly, nobody new comes, and they drag their feet. Cheer them up.", hint: "A wish granted helps most, and so does seeing off the next trouble. A house put right or a feast does some good, and a SINGER or two help it along. If all you do is wait they get over it, but the heart is gone.", need: 3, stars: 1, where: () => null, check: (n: Parameters<Wish["check"]>[0], w: Wish) => { if (n) { const k = ({ granted: 1, feast: 1, goat: 1, built: n.s === "lamp" ? 0 : 0.5, repaired: 0.5, firework: 0.2, parcel: 0.5, born: 1, song: 0.12, traded: 0.25 } as Record<string, number>)[n.k]; if (n.k === "firework" && ++bangs > 5) { w.status = "They have seen enough fireworks. They want something DONE."; return; } if (k) { /* (a new hat for somebody is nice. it is not a deed) */ if (["granted", "firework", "feast", "repaired", "built"].includes(n.k)) this.kind_ += n.k === "firework" ? 0.1 : n.k === "granted" ? 1 : this.acts.some(a => v.tick - a.t < TPS * 40) ? k * 0.5 : 0; w.have = Math.min(3, w.have + k); if (w.have < 3) w.status = w.have >= 2 ? "Somebody was heard whistling." : n.k === "song" ? "The singing is helping." : "That helped a bit."; } } else if (v.tick % (TPS * 20) === 0) w.have = Math.min(3, w.have + 0.2); v.sad = Math.max(0, Math.ceil(w.need - w.have)); } }); } });
    const seat = v.land.peak, tall = (f: Folk) => { let n = 0; const x = Math.floor(f.x), z = Math.floor(f.z); for (let y = Math.round(f.y) - 1; y > 0; y--) { const c = v.w.get(x, y, z); if (c !== M.PLANK && c !== M.BRICK && c !== M.GLASS && c !== M.ICE) break; n++; } return n; };
    /* and when the duck stands? then they get ideas above their station */
    const late = (id: string, m: () => Omit<ReturnType<Maker["make"]>, "who" | "folk">): Maker => ({ id, ready: () => this.won, make: () => ({ who: "THE VILLAGE", folk: -1, ...m() }) });
    L.push(
      { id: "rocket1", ready: () => v.ideas.has("moon") && !v.ship && !v.sites.some(s => s.kind === "rocket"), make: () => ({ who: "EVERYBODY", folk: -1, title: ["One more thing", "It has another side", "And that one, there"][Math.min(2, v.trips)], text: `“You see that?” They have seen it. They want to go to ${AWAY[Math.min(2, v.trips)]}. Find a place for THE ROCKET.`, hint: "It is a very great deal of wood, stone and gold. That is what it was all for.", need: 1, stars: 3, where: () => null, check: () => { const w = self("rocket1"); if (w && v.sites.some(s => s.kind === "rocket")) w.have = 1; } }) },
      { id: "rocket", ready: () => v.sites.some(s => s.kind === "rocket") && !v.ship, make: () => { let up = false; const at_ = () => v.sites.find(q => q.kind === "rocket"); return { who: "EVERYBODY", folk: -1, title: "THE ROCKET", text: "They are building it, with a golden duck on the end for luck. When it is finished, somebody has to light the fuse. They are all looking at you.", hint: "MATCH, at the bottom of it. Then get out of the way.", need: 100, stars: 8, tool: "match" as ToolId, where: () => { const s = at_(); return s ? [s.x + s.w / 2, s.y + (s.once ? 4 : 14), s.z + s.d / 2] : null; }, over: () => !up && !at_(), check: n => { const w = self("rocket"); if (!w) return; if (n) { if (n.k === "aloft") this.bag.push({ k: "aloft", s: AWAY[Math.min(2, v.trips)], n: n.n }); if (n.k === "home") { w.have = 100; w.verdict = `Back from ${AWAY[Math.min(2, v.trips - 1)]}, with cheese`; this.bag.push({ k: "moon", s: AWAY[Math.min(2, v.trips - 1)], n: v.trips }); this.gift("for a very long walk"); this.tale(`some of them went to ${AWAY[Math.min(2, v.trips - 1)].toLowerCase()}, and came back`, "good"); } return; }
        if (w.have >= 100) return; if (up) { w.status = !v.ship || v.ship.y < 190 ? "There she goes!" : "They are up there somewhere. You can wave."; w.have = v.ship ? Math.min(99, 80 + Math.floor(v.ship.t / 170)) : 99; return; } const s = at_(); if (!s) return; if (!s.once || !s.done) { w.have = clamp(Math.round((s.built / s.cells.length) * 80), 0, 79); w.status = undefined; return; } w.have = 80; w.status = "It is ready. Light the fuse, at the bottom of it, with a MATCH."; if (this.acts.some(a => v.tick - a.t < 40 && ["match", "lava", "lightning"].includes(a.k) && distanceTo(a, s.x + s.w / 2, s.z + s.d / 2) < 11)) { up = true; w.tool = undefined; launch(v, s); } } }; } },
      late("unbeaten", () => ({ title: "Let them come", text: "“We have a golden duck now. We fear nothing.” See off three troubles in a row with three stars each.", hint: "They get bigger every time round. Stone houses, a watchtower and a tidy fire help.", need: 3, stars: 5, where: () => null, check: () => { const w = self("unbeaten"); if (w) w.have = Math.min(3, this.streak); } })),
      late("stonetown", () => ({ title: "Nothing left to burn", text: "Eight STONE houses. Thatch is pretty, but you have seen what it does.", hint: "Click an old house to take it down, and half of it comes back. DIG for stone, or tell them to.", need: 8, stars: 4, where: () => null, check: () => { const w = self("stonetown"); if (w && v.tick % 15 === 0) w.have = Math.min(8, v.sites.filter(q => q.kind === "stonehouse" && q.once).length); } })),
      late("skyline", () => ({ title: "Higher than the duck", text: "“It looks down on us. It LOOKS DOWN on us.” Build anything thirty high, and stand somebody on top.", hint: "Hold the button still with STONE or WOOD, and the stack grows.", need: 30, stars: 4, tool: "stone", where: () => null, check: () => { const w = self("skyline"); if (!w || v.tick % 10) return; for (const f of v.folk) if (f.mode === "ground") w.have = Math.max(w.have, Math.min(30, tall(f))); } })),
      late("full", () => ({ title: "Standing room only", text: "Twenty-six people, all with a bed. The valley doesn't get any fuller than that.", hint: "Beds first. Then food, or nobody stays.", need: 26, stars: 5, where: () => null, check: () => { const w = self("full"); if (w) w.have = Math.min(26, v.folk.filter(f => f.home).length); } })),
      late("flock", () => ({ title: "A golden age of ducks", text: "It started something. Hatch six DUCKLINGS.", hint: "Three seeds to a duck, and keep the seeds coming.", need: 6, stars: 3, tool: "seed", where: () => [v.pond[0], v.pond[1] + 5, v.pond[2]], check: on("duckling") })),
    );
    L.splice(L.findIndex(q => q.id === "duck"), 0,
      { id: "summit", ready: () => this.past("fly") || this.stars >= 14, make: () => { const f = this.who()!; return { who: f?.name, folk: f?.id, title: "On top of the world", text: `“Nobody has ever stood on top of the mountain.” Put ${f?.name ?? "somebody"} (or anybody) on the very top, and let them stand there.`, hint: "Carry them up: hold, lift with SPACE, and set them down gently.", need: 1, stars: 2, tool: "hand" as ToolId, where: () => [seat[0], v.w.ground(seat[0], seat[1]) + 8, seat[1]], check: () => { const w = self("summit"); if (!w || v.tick % 10) return; const top = v.w.ground(seat[0], seat[1]), q = v.folk.find(p => p.mode === "ground" && !p.stun && Math.hypot(p.x - seat[0], p.z - seat[1]) < 9 && p.y > top - 7 && v.tick - (p.handT ?? -9999) < TPS * 60); if (q) { w.have = 1; q.joy = 100; v.say(q, "nohands", true); } } }; } },
      { id: "lamps", ready: () => this.unlocked.has("lamp"), make: () => ({ title: "Afraid of the dark", text: "“It isn't the dark. It's what's IN it.” Put up four LANTERNS around the village.", hint: "Close to the paths is best. They keep people warm in winter, too.", need: 4, stars: 2, tool: "lamp", check: on("lamp") }) },
      { id: "dive", ready: () => this.stars >= 18, make: () => ({ title: "Cannonball!", text: "“Last one in is a turnip.” Throw three people into the lake, from at least 20 paces off.", hint: "A flick up and away. Watch where they land.", need: 3, stars: 2, tool: "hand", where: () => [v.land.lake[0], LAKE_Y + 8, v.land.lake[1]], check: (n, w) => { if (!n || n.k !== "landed" || !n.f || !this.mine(n)) return; if (n.s === "water" && n.n >= 20) { w.have++; w.status = `SPLASH! ${Math.round(n.n)} paces.`; } else if (n.n > 4) w.status = n.s === "water" ? `In, but from ${Math.round(n.n)} paces. Stand 20 off or more.` : `${Math.round(n.n)} paces, and bone dry. The LAKE, please.`; } }) },
      { id: "tower", ready: () => this.stars >= 22, make: () => ({ title: "A room with a view", text: "“I want to look DOWN on the trees.” Build a tower of WOOD, STONE or anything, 14 high, and stand somebody on top.", hint: "Hold the button still and the stack grows. Then carry somebody up and set them down.", need: 14, stars: 3, tool: "stone", check: () => { const w = self("tower"); if (!w || v.tick % 10) return; for (const f of v.folk) if (f.mode === "ground") w.have = Math.max(w.have, Math.min(14, tall(f))); } }) },
      { id: "rink", ready: () => this.unlocked.has("ice"), make: () => ({ title: "The ducks want to skate", text: "“Quack.” (Indoors, ideally, but the pond will do.) Lay sixty blocks of ICE.", hint: "Drag the ice over the water. It melts in summer, so be quick about it.", need: 60, stars: 2, tool: "ice", where: () => [v.pond[0], v.pond[1] + 5, v.pond[2]], check: (n, w) => { if (n && n.k === "painted" && n.s === String(M.ICE)) w.have += n.n; } }) },
      { id: "further", ready: () => this.past("fly") && this.stars >= 26, make: () => ({ title: "The longer jump", text: "“SIXTY paces? My gran did sixty paces.” Get somebody to fly a hundred and twenty.", hint: "Throw them from one corner of the valley to the other. Or use gunpowder.", need: 120, stars: 3, tool: "hand", check: n => { const w = self("further"); if (w && n && n.k === "landed" && n.f && this.mine(n)) w.have = Math.max(w.have, Math.min(120, Math.round(n.n))); } }) },
    );
    /* these come round again */
    const nth = (id: string) => Math.min(2, this.granted.filter(g => g === id).length);
    const fire = (): [number, number, number] => { const h = v.hearth(); return [h.x + 3.5, h.y + 8, h.z + 3.5]; }, made = new Set<number>([M.PLANK, M.BRICK, M.GLASS, M.ICE, M.WOOD, M.STONE]);
    /* how much of something there is to be seen round the houses; and how much of the grass is gone */
    const lit = (mat: number) => { let n = 0; for (let z = vz - 26; z <= vz + 26; z++) for (let x = vx - 26; x <= vx + 26; x++) { if (x < 0 || z < 0 || x >= W || z >= D) continue; const y = v.w.top(x, z); if (v.w.get(x, y, z) === mat || v.w.get(x, y - 1, z) === mat) n++; } return n; };
    const bare = () => { let n = 0; for (let z = vz - 26; z <= vz + 26; z++) for (let x = vx - 26; x <= vx + 26; x++) { if (x < 1 || z < 1 || x > W - 2 || z > D - 2 || v.wasM[z * W + x] !== M.TURF || v.siteAt(x, z, 1)) continue; const c = v.w.get(x, v.w.ground(x, z), z); if (c === M.DIRT || c === M.SAND || c === M.RUBBLE || c === M.ASH || c === M.STONE) n++; } return n; };
    const again: [string, () => boolean, () => Omit<ReturnType<Maker["make"]>, never>][] = [
      /* (every one of these is a bit more of a wish the second time, and more again the third) */
      ["trees2", () => v.localTrees < 34 && v.winter < 0.2, () => { const k = nth("trees2"); return { title: ["Running out of trees", "The hills look bald", "A proper forest"][k], text: ["“We may have got carried away with the axe.” Grow five more trees.", "“You can see Norway from here.” Grow eight trees, wherever you like.", "“I want to get lost in it.” Grow twelve trees."][k], hint: "Scatter seeds, then send rain.", need: [5, 8, 12][k], stars: k + 1, tool: "seed" as ToolId, check: this.sowing() }; }],
      ["family2", () => v.folk.some(f => f.kid > 0) && v.goat.home, () => { const f = pick(v.folk.filter(q => q.kid > 0)); return { who: f.name, folk: f.id, title: "Giddy up", text: `“I want to ride the GOAT.” ${f.name} is small, and the goat is patient. Set the one down on top of the other.`, hint: "Pick the little one up with the HAND, hold it over the goat, and let go.", need: 1, stars: 2, tool: "hand" as ToolId, where: () => { const q = v.folk.find(p => p.id === f.id); return !q ? null : q.mode === "held" ? [v.goat.x, v.goat.y + 6, v.goat.z] : [q.x, q.y + 5, q.z]; }, over: () => f.dead || !f.kid, check: n => { const w = self("family2"); if (w && n?.k === "landed" && n.f === f && Math.hypot(f.x - v.goat.x, f.z - v.goat.z) < 4) { w.have = 1; w.verdict = "Best day ever, says one of them. The goat has no comment"; f.joy = 100; v.goat.bleat = 0; v.toss(v.goat, 0, 0.5, 0); } } }; }],
      ["hungry2", () => v.stock.food < v.folk.length * 0.5, () => ({ title: "Bare cupboards", text: "“Is there anything? Anything at all?” Get the pantry up to 20 meals.", hint: "Rain on the fields, breadberry bushes near the houses, honey on the path.", need: 20, tool: "berry", check: () => { const w = self("hungry2"); if (w) w.have = Math.min(20, v.stock.food); } })],
      ["show2", () => v.hour > 0.76 && this.unlocked.has("firework"), () => { const k = nth("show2"); return { title: ["Something for the evening", "The big one", "Wake the neighbours"][k], text: ["“Do the sparkly thing again!” Four fireworks.", "“You call that a show?” Ten fireworks, before anybody goes to bed.", "“They have had it quiet for too long, over the hill.” Twenty fireworks."][k], hint: "One click, one rocket.", need: [4, 10, 20][k], stars: 1 + (k >> 1), tool: "firework" as ToolId, check: on("firework") }; }],
      ["fly2", () => this.unlocked.has("popseed") && v.tick - this.spaceT > TPS * 60 * 5, () => ({ title: "Higher!", text: this.spaceT > 0 ? "“You said I could go next.” Get somebody into space again." : "“I want to see the top of the sky.” Get somebody into space.", hint: "Popseed under a pond, a good blast, or a very good throwing arm.", need: 1, stars: 2, tool: "hand", check: on("space") })],
      ["ducks2", () => v.ducks.length < 10, () => { const k = nth("ducks2"); return { title: ["Tiny ducks", "More tiny ducks", "Duck, duck, duck, duck"][k], text: ["“They'd have ducklings if they were fed.” Scatter SEEDS by the ducks until there are two ducklings.", "“They get lonely.” Three more ducklings.", "“I just think they're neat.” Four ducklings."][k], hint: "Three seeds to a duck.", need: 2 + k, stars: 1 + (k >> 1), tool: "seed" as ToolId, check: on("duckling") }; }],
      /* a mark on the grass, and somebody who is sure they can hit it */
      ["mark2", () => this.past("fly") && v.winter < 0.6, () => { const k = nth("mark2"), far = [22, 34, 48][k], n = k + 1; let at0 = this.spotFor(far); let was = 0; return { title: ["Bullseye", "Bullseye, again", "The great bullseye"][k], text: `“See that ring? I bet you can't land me in it.” Throw somebody into the RING from ${far} paces off.${n > 1 ? ` ${n} times: it moves.` : ""}`, hint: "Turn the view so that the ring is straight ahead, then flick upwards. A longer flick goes further.", need: n, stars: k + 2, tool: "hand" as ToolId, ring: () => [at0[0], at0[1], 6 - k] as [number, number, number], where: () => [at0[0], v.w.ground(at0[0], at0[1]) + 5, at0[1]] as [number, number, number],
        check: (q: Parameters<Wish["check"]>[0], w: Wish) => { if (!q || q.k !== "landed" || !q.f || !this.mine(q) || v.tick === was) return; const d = Math.hypot(q.x - at0[0], q.z - at0[1]); if (d < 7 - k && q.n >= far) { was = v.tick; w.have++; v.tell(`${q.f.name}, right in the middle!`, "good"); v.cue("fanfare", q.x, q.y + 3, q.z, 1); if (w.have < w.need) at0 = this.spotFor(far); } else if (d < 16 && q.n >= far * 0.6) w.status = q.n < far ? "In it, but from too close. Stand further off." : `So close! ${Math.round(d)} paces out.`; } }; }],
      /* and these want something put up that the villagers would never think of themselves */
      ["bath2", () => this.stars >= 14, () => { const k = nth("bath2"), up = [8, 14, 20][k], n = [40, 80, 120][k]; let leak: [number, number, number] | null = null; return { where: () => leak, title: ["A bath with a view", "A bath with a better view", "A bath in the clouds"][k], text: `“I want to look down on people while I wash.” Put a pool of ${n} blocks of WATER at least ${up} high, anywhere near the village.`, hint: "SPACE sets how high you build. X makes a drag a FLOOR or four WALLS: put one on the other, and fill it. If it leaks, the arrow shows where.", need: n, stars: k + 2, tool: "stone" as ToolId, check: () => { const w = self("bath2"); if (!w || v.tick % 20) return; const g = v.hearth().y + up, m = v.w.m; let c = 0, still = 0, hole: [number, number, number] | null = null; for (let y = g; y < Math.min(62, g + 24); y++) for (let z = Math.max(1, vz - 34); z < Math.min(D - 1, vz + 34); z++) for (let x = Math.max(1, vx - 34); x < Math.min(W - 1, vx + 34); x++) if (m[at(x, y, z)] === M.WATER) { c++; const f = m[at(x, y - 1, z)]; if (f) still++; else if (!hole || y > hole[1]) hole = [x + 0.5, y + 2, z + 0.5]; } w.have = Math.min(n, still); w.status = c ? `${Math.min(c, 999)} blocks up there${c > still + 3 ? ". IT LEAKS: the arrow shows where" : ""}.` : undefined; leak = c > still + 3 ? hole : null; } }; }],
      ["roof2", () => this.stars >= 12 && !this.past("roof2") && v.hearth().lit > 0, () => { const h = v.hearth(); return { title: "A roof for the fire", text: "“It's hard to sing when it's raining in your mouth.” Put a roof over the campfire, high enough to stand under, and leave the sides open.", hint: "Pick ROOF in the SHAPE strip, and drag from one corner to the other, right across the campfire. STONE: wood would burn.", need: 36, stars: 3, tool: "stone" as ToolId, shape: "roof" as const, where: () => [h.x + 3.5, h.y + 13, h.z + 3.5] as [number, number, number], check: () => { const w = self("roof2"); if (!w || v.tick % 20) return; let n = 0; for (let z = 0; z < 7; z++) for (let x = 0; x < 7; x++) for (let y = 6; y < 26; y++) if (FLOOR[v.w.get(h.x + x, h.y + y, h.z + z)]) { n++; break; } w.have = Math.min(36, n); } }; }],
      ["light2", () => this.unlocked.has("lamp") && this.stars >= 20, () => { const k = nth("light2"), up = [12, 18, 24][k]; return { title: ["A lighthouse", "A taller lighthouse", "A star of our own"][k], text: `“So that we can find our way home.” Build a tower at least ${up} high, and put a LANTERN on top.`, hint: "STONE, held still, makes a pillar. Then take the lantern, and click the top.", need: 1, stars: k + 2, tool: "lamp" as ToolId, check: (n: Parameters<Wish["check"]>[0], w: Wish) => { if (!n || n.k !== "lamp") return; let c = 0; for (let y = Math.round(n.y) - 1; y > 0; y--) { const m = v.w.get(n.x | 0, y, n.z | 0); if (m !== M.BRICK && m !== M.PLANK && m !== M.GLASS && m !== M.ICE && m !== M.TILE) break; c++; } if (c >= up) w.have = 1; else w.status = `That one is ${c} up. It wants ${up}.`; } }; }],
      ["road2", () => this.stars >= 24 && !this.past("road2"), () => { const [mx, mz] = v.land.mesa; return { title: "A road up the rock", text: "“The goat got up there. Why can't we?” Make a way up the tall rock that people can WALK.", hint: "Steps, one block at a time: they can climb one, and no more. DIG them out of the side, or heap up a ramp.", need: 1, stars: 4, tool: "dig" as ToolId, where: () => [mx, v.w.ground(mx, mz) + 6, mz] as [number, number, number], check: n => { const w = self("road2"); if (n || !w || v.tick % 120) return; const h = v.hearth(), y0 = v.nav.surface(h.x - 1, h.z + 3), y1 = v.nav.surface(mx, mz); if (y0 < 0 || y1 < 0) return; if (v.nav.path(h.x - 1, y0, h.z + 3, mx, y1, mz, { near: 4, max: 26000 })) { w.have = 1; w.verdict = "They have been up and down it three times already"; } } }; }],
      ["snow2", () => v.winter > 0.6, () => { const k = nth("snow2"), n = [6, 9, 12][k]; return { title: ["A snowman", "A bigger snowman", "A snowman to frighten children"][k], text: `“It's only cold if you're not doing anything.” Heap up SNOW ${n} high, near the campfire.`, hint: "Pick up snow with the HAND and drop it all in one place, or pour it from the bag.", need: n, stars: k + 1, tool: "hand" as ToolId, over: () => v.season !== "winter" && v.season !== "spring", check: () => { const w = self("snow2"); if (!w || v.tick % 15) return; let most = 0; for (let z = vz - 26; z <= vz + 26; z += 1) for (let x = vx - 26; x <= vx + 26; x += 1) { let y = v.w.top(x, z), c = 0; while (y > 0 && v.w.get(x, y, z) === M.SNOW) { c++; y--; } if (c > most) most = c; } w.have = Math.min(n, most); } }; }],
      ["perch2", () => v.ducks.length > 0 && v.sites.some(q => q.beds && q.once) && this.stars >= 12, () => { const q = pick(v.sites.filter(k => k.beds && k.once)); let was = -1e9; return { title: "A weather duck", text: `“Posh houses have something on the roof.” Put a DUCK on top of ${q.name}, and have it stay there.`, hint: "Pick up a duck with the HAND, carry it over the roof, and let go gently.", need: 1, stars: 2, tool: "hand" as ToolId, where: () => [q.x + q.w / 2, q.y + q.h + 4, q.z + q.d / 2] as [number, number, number], over: () => !v.sites.includes(q), check: () => { const w = self("perch2"); if (!w || v.tick % 3) return; for (const d of v.ducks) { if (d.goose) continue; const off = Math.max(q.x - d.x, d.x - q.x - q.w, q.z - d.z, d.z - q.z - q.d); if (d.mode === "ground" && d.y > q.y + 5 && off < 2) { w.have = 1; w.verdict = "It points north. Mostly"; return; } if (d.mode === "held") { w.status = off > 0 ? `Now over ${q.name}, and let go.` : d.y < q.y + q.h ? "Higher: SPACE or the wheel." : "Just there. Let go, gently."; was = v.tick; } else if (d.mode === "ground" && off < 9 && v.tick - was < TPS * 8) w.status = "It slid off! Let go right over the ridge, from just above it."; } } }; }],
      ["walker2", () => v.hour > 0.9 && v.folk.some(f => f.job === "sleep" && f.home), () => { const f = pick(v.folk.filter(q => q.job === "sleep" && q.home)); f.walker = true; v.drop(f); return { who: f.name, folk: f.id, title: "Sleepwalker", text: `${f.name} is out of bed, fast asleep, and heading somewhere silly. Carry them back to their own front door.`, hint: "Pick them up with the HAND, and let go beside their house. They won't remember a thing.", need: 1, tool: "hand" as ToolId, where: () => { const q = v.folk.find(p => p.id === f.id), s = q?.home; return !q ? null : q.mode === "held" && s ? [s.x + s.w / 2, s.y + s.h + 3, s.z + s.d / 2] : [q.x, q.y + 6, q.z]; },
        check: n => { const w = self("walker2"), s = f.home; if (w && n && n.k === "landed" && n.f === f && s && f.x > s.x - 4 && f.x < s.x + s.w + 4 && f.z > s.z - 4 && f.z < s.z + s.d + 4) { w.have = 1; f.walker = false; } }, over: () => { if (v.hour > 0.22 && v.hour < 0.8 || !f.home || f.dead) { f.walker = false; return true; } return false; } }; }],
      ["race2", () => v.ducks.filter(d => !d.goose && !d.kid).length > 2, () => { const k = nth("race2"), n = [20, 32, 45][k]; return { title: ["The great duck race", "The great duck race, again", "The duck olympics"][k], text: `“Mine is the fast one.” Throw three ducks, ${n} paces or more each.`, hint: "Pick one up with the HAND and flick it. Ducks don't mind: they were going that way anyway.", need: 3, stars: 1 + k, tool: "hand" as ToolId, where: () => { const d = v.ducks.find(q => !q.goose && !q.kid && q.mode === "ground"); return d ? [d.x, d.y + 4, d.z] as [number, number, number] : null; }, check: (q: Parameters<Wish["check"]>[0], w: Wish) => { if (q?.k === "duckflight") { if (q.n >= n) { w.have++; w.status = `${Math.round(q.n)} paces! The crowd goes mild.`; } else if (q.n > 6) w.status = `${Math.round(q.n)} paces. The judges want ${n}.`; } } }; }],
      ["hop2", () => this.unlocked.has("moss") && this.past("bounce"), () => { const k = nth("hop2"), n = [4, 6, 8][k]; return { title: "And again, and again", text: `“I bet you can't do it ${n} times without stopping.” One person, ${n} bounces in a row.`, hint: "A good wide patch of SPRINGMOSS, a drop from as high as you can lift, and a steady hand.", need: n, stars: 2 + (k >> 1), tool: "moss" as ToolId, check: (q: Parameters<Wish["check"]>[0], w: Wish) => { if (q?.k === "bounce" && q.f) { w.have = Math.max(w.have, Math.min(n, q.f.bounces)); w.status = `Best so far: ${w.have} in a row.`; } } }; }],
      ["feast2", () => v.folk.length > 7 && v.count("farm") > 0 && v.season !== "winter", () => { const want = () => Math.round(v.folk.length * 4.5 + 8), n = want(); return { title: "A table that groans", text: `“When I was small there was a feast every night.” Fill the pantry: ${n} dinners at once.`, hint: "Make somebody a FARMER, tell them FOOD at the top, build a field, and send RAIN over the wheat.", need: n, stars: 2, check: () => { const w = self("feast2"); if (w) w.have = Math.min(n, v.stock.food); } }; }],
      ["choir2", () => v.folk.length > 8, () => { const sung = new Map<number, number>(); return { folks: true, title: "A proper choir", text: "“One is a noise. Three is a CHOIR.” Give three people the job of SINGER, and hear them out.", hint: "Open the list of PEOPLE, and give three of them the musical note. They can go back to work afterwards.", need: 3, stars: 2, where: () => { const h = v.hearth(); return [h.x + 3.5, h.y + 7, h.z + 3.5] as [number, number, number]; }, check: () => { const w = self("choir2"); if (w && v.tick % 15 === 0) { for (const f of v.folk) if (f.job === "sing" && f.anim !== "walk") sung.set(f.id, v.tick); w.have = Math.min(3, v.folk.filter(f => v.tick - (sung.get(f.id) ?? -1e9) < TPS * 40).length); const n = v.folk.filter(f => f.trade === "singer").length; w.status = n < 3 ? `${n} of 3 singers so far.` : `${w.have} of them in good voice. The others are on their way to the campfire.`; } } }; }],
      ["meadow2", () => v.winter < 0.3 && v.autumn < 0.5, () => { const k = nth("meadow2"), n = [18, 30, 45][k], old = new Set<number>(), sown: Action[] = [], count = (all = false) => { let c = 0; for (let z = Math.max(1, vz - 24); z <= Math.min(D - 2, vz + 24); z++) for (let x = Math.max(1, vx - 24); x <= Math.min(W - 2, vx + 24); x++) { /* (under a tree as well) */ let y = v.wasY[z * W + x] - 1, up = 0; for (; up < 6 && v.w.get(x, y + up, z) !== M.FLOWER; up++); if (up > 5) continue; if (all) old.add(z * W + x); else if (!old.has(z * W + x) && sown.some(a => distanceTo(a, x, z) < 9)) c++; } return c; }; let since: number | undefined; count(true); return { where: () => { const h = v.hearth(); return [h.x + 3.5, h.y + 7, h.z + 3.5]; }, title: "Something nice to look at", text: `“It's all mud and boots round here.” ${n} new flowers, round the campfire.`, hint: "Hold SEEDS in one place, so that they lie close together: thick seeds come up as flowers, far apart they are trees. Then WATER or RAIN.", need: n, stars: 1 + k, tool: "seed" as ToolId, check: () => { const w = self("meadow2"); if (w && v.tick % 30 === 0) { /* (they come up by themselves, too: only where somebody has been sowing does it count. one that has been eaten was still planted) */ for (const a of this.acts) if (a.t >= (since ?? w.born) && /^(seed|popseed)$/.test(a.k) && !sown.includes(a)) sown.push(a); since = v.tick; if (sown.length > 60) sown.splice(0, sown.length - 60); w.have = clamp(Math.max(w.have, count()), 0, n); w.status = "Anywhere within 24 paces of the campfire counts."; } } }; }],
      /* everything in the bag is good for something */
      ["glow2", () => this.unlocked.has("glowcap") && lit(M.GLOWCAP) < 6, () => ({ title: "Mushrooms by the path", text: "“They light up. Why do we not have those?” Sprinkle GLOWCAPS among the houses: twelve of them.", hint: "A few at a time, anywhere within a stone's throw of the campfire. Ghosts don't care for the light.", need: 12, stars: 2, tool: "glowcap" as ToolId, where: fire, check: () => { const w = self("glow2"); if (w && v.tick % 20 === 0) w.have = Math.min(12, lit(M.GLOWCAP)); } })],
      ["turf2", () => this.unlocked.has("turf") && bare() > 60 && v.winter < 0.3, () => { const was = bare(), n = Math.min(70, Math.floor(was * 0.6)); return { title: "It used to be green", text: `“I remember GRASS.” There are bald patches all round the village. Lay TURF over ${n} of them.`, hint: "Paint it over bare earth, sand and rubble, near the houses.", need: n, stars: 2, tool: "turf" as ToolId, where: fire, check: () => { const w = self("turf2"); if (w && v.tick % 20 === 0) w.have = clamp(was - bare(), 0, n); } }; }],
      ["spring2", () => this.unlocked.has("spring"), () => ({ title: "A fountain", text: "“The rich have one.” Put a SPRING near the campfire, on top of something at least four high, and let it run.", hint: "Hold STONE still to make a pillar, then click the top of it with the SPRING. A DRAIN at the bottom keeps everybody's feet dry.", need: 1, stars: 3, tool: "spring" as ToolId, where: fire, check: () => { const w = self("spring2"); if (!w || v.tick % 20) return; for (let z = vz - 30; z <= vz + 30; z++) for (let x = vx - 30; x <= vx + 30; x++) { const y = v.w.top(x, z); for (let k = 0; k < 4; k++) if (v.w.get(x, y - k, z) === M.FAUCET) { let c = 0; for (let q = y - k - 1; q > 0 && made.has(v.w.get(x, q, z)); q--) c++; if (c >= 4) w.have = 1; else w.status = `That one is ${c} up. Four, please.`; } } } })],
      ["clone2", () => this.unlocked.has("cloner"), () => ({ title: "More of the same", text: "“If ONE is nice...” Put down a CLONER, and give it something to copy.", hint: "Click the ground, then pour a little of anything on it. Mind what you pick: it doesn't stop.", need: 1, stars: 2, tool: "cloner" as ToolId, check: on("clone") })],
      ["house2", () => this.unlocked.has("glass") && !this.past("house2") && v.sites.some(s => s.kind === "farm" && s.once && !v.under(s)), () => { const F = () => v.sites.filter(s => s.kind === "farm" && s.once).map(s => [v.glazed(s), s] as const).sort((a, b) => b[0] - a[0])[0]; return { title: "Summer in a box", text: "“If the snow can't get in, does the wheat know it's winter?” Put a roof of GLASS over a wheat field. What grows under glass grows all year.", hint: "GLASS, and the ROOF in the SHAPE strip: drag it from one corner of the field to the other. Posts and all, it stands up by itself.", need: 100, stars: 4, tool: "glass" as ToolId, shape: "roof" as const, where: () => { const q = F(); return q ? [q[1].x + q[1].w / 2, q[1].y + 9, q[1].z + q[1].d / 2] as [number, number, number] : null; }, check: () => { const w = self("house2"), q = v.tick % 20 ? null : F(); if (w && q) { w.have = Math.min(100, Math.round((q[0] / 0.7) * 100)); w.status = q[0] > 0 ? `${Math.round(q[0] * 100)}% of ${q[1].name} is under glass. 70 will do.` : ""; } } }; }],
      ["glass2", () => this.unlocked.has("lava"), () => ({ title: "Shiny things", text: "“It was SAND, and now you can see through it!” Make eight pieces of GLASS.", hint: "A heap of SAND, well away from the houses, and then LIGHTNING on top of it, or a little LAVA.", need: 8, stars: 2, tool: "lightning" as ToolId, check: on("glass") })],
      ["white2", () => this.unlocked.has("snow") && v.season === "summer", () => ({ title: "Snow in summer", text: "“We never get a white summer.” Cover the village in SNOW, for as long as it lasts.", hint: "Two or three clouds of it over the campfire, one after the other.", need: 50, stars: 2, tool: "snow" as ToolId, where: fire, over: () => v.season === "winter", check: () => { const w = self("white2"); if (w && v.tick % 20 === 0) w.have = Math.max(w.have, Math.min(50, lit(M.SNOW))); } })],
      ["oil2", () => this.unlocked.has("oil") && v.hour > 0.7 && v.hour < 0.86 && v.winter < 0.4, () => ({ title: "Candles on the water", text: "“It would look so nice, all lit up.” Pour OIL on the LAKE, and put a MATCH to it.", hint: "It floats. Pour a good puddle of it well out from the shore, then touch it with the match.", need: 25, stars: 2, tool: "oil" as ToolId, where: () => [v.land.lake[0], LAKE_Y + 6, v.land.lake[1]] as [number, number, number], check: (n: Parameters<Wish["check"]>[0], w: Wish) => { if (n && n.k === "fire" && Math.abs(n.y - LAKE_Y) < 3 && (v.w.get(n.x | 0, Math.max(1, (n.y | 0) - 1), n.z | 0) === M.WATER || Math.hypot(n.x - v.land.lake[0], n.z - v.land.lake[1]) < 14)) w.have = Math.min(25, w.have + 1); } })],
      ["deep2", () => this.stars >= 16, () => { const k = nth("deep2"), n = [12, 16, 20][k]; return { title: ["How deep is it?", "Deeper", "What is down there?"][k], text: `“If you go far enough, do you fall out?” Make a hole ${n} deep, anywhere but in the village.`, hint: "Where the ground is high. DIG it, blow it open with GUNPOWDER, or let THERMITE or ACID eat its way down.", need: n, stars: 2 + (k >> 1), tool: "dig" as ToolId, check: note => { const w = self("deep2"); if (note || !w || v.tick % 20) return; let d = 0; for (let z = 3; z < D - 3; z++) for (let x = 3; x < W - 3; x++) if (Math.hypot(x - vx, z - vz) > 22) d = Math.max(d, v.wasY[z * W + x] - v.w.top(x, z)); w.have = clamp(d, 0, n); } }; }],
      ["bang2", () => this.unlocked.has("gunpowder") && v.w.warmth > -2, () => { const k = nth("bang2"), n = [6, 8, 10][k]; return { title: ["A proper bang", "A bigger bang", "The biggest bang"][k], text: `“That last one was more of a cough.” Set off a heap of GUNPOWDER that people will talk about.`, hint: "One big heap, a good way from the houses, and then a MATCH. Small heaps make small bangs.", need: n, stars: 2, tool: "gunpowder" as ToolId, check: (q: Parameters<Wish["check"]>[0], w: Wish) => { if (q?.k !== "boom") return; if (Math.hypot(q.x - vx, q.z - vz) < 26) { w.status = "Not HERE! Further off."; return; } const s = Math.round(q.n); w.have = Math.max(w.have, Math.min(n, s)); if (s < n) w.status = `That was a ${s}. They want a ${n}.`; } }; }],
      ["soap2", () => this.unlocked.has("soap"), () => ({ title: "Bath night", text: "“You could plant turnips behind their ears.” SOAP plus water. Get four of them foamy.", hint: "Sprinkle soap on a puddle near the campfire.", need: 4, tool: "soap", check: on("bath") })],
    ];
    for (const [id, ready, make] of again) L.push({ id, ready: () => this.stars >= 12 && ready(), make });
    void vx; void vz;
    return L;
  }
  /* a seam of it, near enough to the top to see, on the side that faces the village (but not where the hill keeps its lava) */
  glint: [number, number] | null = null;
  private vein(): [number, number] {
    const v = this.v, w = v.w, [px, pz] = v.land.peak, [vx, vz] = v.land.village, a = Math.atan2(vx - px, vz - pz); let best = -1e9, X = px, Z = pz;
    for (let k = 0; k < 260; k++) { const o = (0.55 + Math.random() * 0.7) * (k & 1 ? -1 : 1), r = 6 + Math.random() * 20, x = Math.round(px + Math.sin(a + o) * r), z = Math.round(pz + Math.cos(a + o) * r); if (x < 5 || z < 5 || x > W - 6 || z > D - 6) continue; const y = w.ground(x, z); if (w.get(x, y, z) !== M.STONE || y < 24) continue; const s = -Math.abs(y - 36) - Math.abs(o) * 6 + Math.random() * 4; if (s > best) { best = s; X = x; Z = z; } }
    const y0 = w.ground(X, Z); for (let y = -5; y <= 3; y++) for (let z = -3; z <= 3; z++) for (let x = -3; x <= 3; x++) { const c = w.get(X + x, y0 + y, Z + z); if (Math.hypot(x, (y + 1) * 0.8, z) < 2.9 && (c === M.STONE || c === M.ORE || c === M.COAL) && Math.random() < 0.85) w.set(X + x, y0 + y, Z + z, M.GOLD); }
    this.gold1 = -1; return (this.glint = [X, Z]);
  }
  /* open ground, a throw away from the campfire */
  private spotFor(far: number): [number, number] { const v = this.v, [vx, vz] = v.land.village; let out: [number, number] = [vx + 20, vz - 20], best = 1e9; for (let k = 0; k < 120; k++) { const a = Math.random() * 6.283, r = 24 + Math.random() * (10 + far * 0.5), x = Math.round(vx + Math.cos(a) * r), z = Math.round(vz + Math.sin(a) * r); if (x < 12 || z < 12 || x > W - 12 || z > D - 12 || Math.hypot(x - vx, z - vz) < 24 || v.occupied(x - 4, z - 4, 8, 8, 5) || v.w.trees.some(t => Math.hypot(t.x - x, t.z - z) < 8)) continue; const y = v.nav.surface(x, z); if (y < LAKE_Y || v.nav.stand(x, y, z) !== 1) continue; let s = Math.random() * 3; for (let q = -6; q <= 6; q += 2) for (let p = -6; p <= 6; p += 2) for (let k = 0; k < 3; k++) { const c = v.w.get(x + p, y + k, z + q); if (c === M.BERRY || c === M.LEAF || c === M.WATER) s += 2; } for (const [p, q] of [[4, 0], [-4, 0], [0, 4], [0, -4]]) s += Math.abs(v.nav.surface(x + p, z + q) - y); if (s < best) { best = s; out = [x, z]; } } return out; }
  private gold0 = 0; private pond0 = -1;
  private goldMeasured = false;
  private goldThisTurn?: number;
  private blasting() { const t = this.v.tick - TPS * 25; return this.acts.some(a => a.t >= t && /dig|gunpowder|lightning|meteor|nuke|thermite|acid|popseed|gas|lava/.test(a.k)); }
  /* the wishes hold on to all sorts of things, so what is kept is only which they were, and how far along */
  keep() {
    // Effects can happen later, from naming a hall to a tree growing from
    // a stamped seed. A live trouble already keeps the whole action list.
    const live = this.living();
    const acts = live ? [] : this.acts.filter(a => a.stamp);
    return { stars: this.stars, granted: this.granted, found: this.found, unlocked: this.unlocked, sandbox: this.sandbox, won: this.won, looked: this.looked, troubleT: Math.max(this.troubleT, TPS * 40), troubles: this.troubles, level: this.level, winterDeaths: this.winterDeaths, gold0: this.gold0, pond0: this.pond0, bar: this.bar, spare: this.spare, record: this.record, story: this.story, seenOff: this.seenOff, gifts: this.gifts, offer: this.offer, passed: this.passed, lucky: this.lucky, kinds: this.kinds, glint: this.glint, yearNo: this.yearNo, roofs: this.roofs, streak: this.streak, again: this.nowKind, live, acts, dropped: this.dropped, once: this.once, side: this.side, ask: this.ask, askT: this.askT, asked: this.asked, dare: this.dare, daring: this.daring, truce: this.truce, soaked: this.soaked,
    // Nonzero counts already imply a measurement. Only a measured zero
    // needs distinguishing from an untouched valley in an older save.
    ...(this.gold0 === 0 && this.goldMeasured ? { goldMeasured: true } : {}),
    open: this.open.filter(w => !w.trouble && !w.done).map(w => ({ id: w.id, who: w.who, folk: w.folk, text: w.text, have: w.have, born: w.born })) }; }
  private living() { const l = this.live, w = l && this.open.find(q => q.id === l.id && !q.done && !q.verdict); return w ? { ...l, w: { have: w.have, stars: w.stars, born: w.born, title: w.title }, before: this.before, worst: this.worst, burnt: this.burnt, own: this.own, set: this.set, early: this.early, acts: this.acts.slice(-ACTION_LIMIT) } : null; }
  restore(d: ReturnType<Wishes["keep"]>) {
    const { open, live, goldMeasured, ...rest } = d;
    this.goldMeasured = !!d.gold0 || goldMeasured === true;
    Object.assign(this, rest); this.open = []; if (!this.sandbox) this.v.room = Math.min(26, 6 + Math.floor(this.stars * 0.55)); this.v.stars = this.stars; this.v.gusty = false; if (!live) { this.v.vent = null; this.v.giant = null; this.v.shut.clear(); this.v.blaze = []; this.v.spooks = []; this.v.balls = []; this.v.ducks = this.v.ducks.filter(d => !d.goose); this.v.clouds = this.v.clouds.filter(c => c.kind !== "storm"); this.v.meteors.length = 0; } this.v.follies ??= []; this.dropped ??= []; this.once ??= new Set(); this.v.w.damp = this.soaked ? 0.15 : this.v.perks.has("damp") ? 0.5 : 1; this.nowKind = -1; this.said = null;
    for (const q of this.v.follies) if (!q.anchors) recoverAnchors(this.v, q);
    /* going away in the middle of it does not make it go away: it goes on from where it was. (an older book only says which one it was, and that one starts again) */
    if (live) { this.again = -1; Object.assign(this, { before: live.before, worst: live.worst, burnt: live.burnt, own: live.own, set: live.set, early: live.early, acts: live.acts }); this.live = { id: live.id, kind: live.kind, hard: live.hard, s: live.s, w: live.w }; this.goOn(); }
    else if (this.again >= 0) { this.troubleT = 1; this.resume = this.sandbox; }
    for (const o of open) { const m = this.makers.find(q => q.id === o.id); if (!m) continue; const f = this.v.folk.find(q => q.id === o.folk) ?? (o.folk === -1 ? undefined : this.who()); if (o.id === "goat" && this.v.goat.home) continue; this.add({ ...m.make(), who: o.who, text: o.id === "look" ? LOOK_TEXT : o.text, have: o.have, folk: o.folk }, o.id, f); const w = this.open[this.open.length - 1]; w.born = o.born; if (f && o.folk !== -1) { w.folk = f.id; w.who = f.name; } }
    this.bag.length = 0; this.moment = null; this.momentT = TPS * 40;
  }
  private wetIn(x: number, y: number, z: number, r: number) { let n = 0; for (let dy = -6; dy <= 2; dy++) for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) { const c = this.v.w.get(x + dx, y + dy, z + dz); if (c === M.WATER || c === M.ICE) n++; } return n; }
  goldOpen() { return exposedGold(this.v.w.m, W, D); }
  private countGold() { return this.goldThisTurn ??= this.goldOpen(); }
  /* what has been paid for with stars can't be put back in the ground */
  spent = false;
  /* a wish that nobody has touched for ages is put away for a while, if somebody else has a better idea */
  /* asked for twice, and put away twice: they take the hint. whatever was waiting for it need not wait any longer */
  dropped: string[] = []; past(id: string) { return this.granted.includes(id) || this.dropped.includes(id); }
  private shelf: Record<string, number> = {}; private shelved = new Set<string>(); private once = new Set<string>(); streak = 0;
  private static readonly KEEP = /^(heart|look|fire|lift|pond|plot|houses|town|ideas|duck|unbeaten|stonetown|full|gold|market|hall|mill|tower1|duck1)$/;
  /* "not now". they are peasants: they are used to it */
  canDrop(w: Wish) { return !w.trouble && !w.done && !Wishes.KEEP.test(w.id) && this.open.includes(w); }
  drop(w: Wish) {
    if (!this.canDrop(w)) return; this.open.splice(this.open.indexOf(w), 1); this.shelve(w, 6);
    this.cool = TPS * 8;
  }
  private shelve(w: Wish, min: number) { this.shelf[w.id] = this.v.tick + TPS * 60 * min; const again = !/2$/.test(w.id) && this.once.has(w.id); if (again) this.dropped.push(w.id); else { this.once.add(w.id); this.shelved.add(w.id); } }
  /* the great day, and nothing else on it */ private due = false; private wonT = -1e9;
  private stale(w: Wish) {
    if (w.trouble || w.done || this.v.tick - w.born < TPS * 60 * (w.have > 0 ? 14 : 9) || this.v.tick % 30 || this.stars < 8 || Wishes.KEEP.test(w.id)) return false;
    const free = (m: Maker) => m.id !== w.id && !(this.shelf[m.id] > this.v.tick) && !this.open.some(o => o.id === m.id) && (/2$/.test(m.id) || !this.past(m.id)) && m.ready();
    if (!this.makers.some(free) || this.acts.some(a => this.v.tick - a.t < TPS * 75 && (a.k === w.tool || w.have > 0 && ["wood", "stone", "sand", "hand", "build"].includes(a.k)))) return false; this.shelve(w, 9); this.v.tell(`${w.who === "THE VILLAGE" ? "they have" : w.who + " has"} thought of something better`); return true;
  }
  /* somebody with a question; and what was answered, for as long as it lasts: worse next time, no geese, wet roofs */
  ask: { id: string; f: number; t: number; n?: number } | null = null; said: Ask | null = null; askT = TPS * 60; asked: string[] = []; dare = 0; daring = false; truce = false; soaked = false;
  /* (whoever does the throwing knows what was wrong with it) */ howTo = () => "";
  private palT = 0;
  private pal() { if (this.palT <= 0 || --this.palT > 0) return; const v = this.v; if (!this.open.some(o => o.trouble && !o.done && !o.verdict)) return; this.brew(0, 1); const c = v.clouds[v.clouds.length - 1]; v.cue("rumble", c.x, 40, c.z, 1); v.tell("and here comes a little storm, to see what the noise is about", "bad"); }
  later(secs: number) { this.troubleT += TPS * secs; }
  /* small things, in between */
  moment: Moment | null = null; momentT = TPS * 45; momentN = 0; helped = 0;
  private crossT = -99999; private spaceT = -1e9;
  /* not yet? then where does it stop, and what is wrong with it there. nobody should have to guess */
  halt: [number, number, number] | null = null; private nearest = 1e9;
  private gap(f: Folk, X: number, Z: number, closest: number) {
    const v = this.v, w = this.open.find(q => q.id === "island"); if (!w || w.have) return;
    /* (from the water, or from the island itself, there is no telling) */
    if (LIQUID[v.w.get(Math.floor(f.x), Math.floor(f.y), Math.floor(f.z))]) { this.halt = null; w.status = `${f.name} is swimming for the bank.`; return; }
    const [x, y, z] = v.xyz(closest), left = Math.hypot(x - X, z - Z); this.halt = null; const been = this.nearest; if (left < been) this.nearest = left;
    /* (nobody has started on it: there is nothing to say yet) */
    if (!this.acts.some(a => ["wood", "stone", "sand", "ice", "glass", "snow", "turf", "dig"].includes(a.k) && distanceTo(a, v.land.lake[0], v.land.lake[1]) < 48)) { w.status = undefined; return; }
    if (left > been + 7) { this.halt = [x + 0.5, y, z + 0.5]; w.status = "They got further than this before: something is IN THE WAY at the striped post. They step up two blocks, no more. Z takes back what was built last."; return; }
    const dx = (X - x) / left, dz = (Z - z) / left; let wet = 0, step = 0, was = y; for (let k = 1; k < left - 2; k++) { const a = Math.round(x + dx * k), c = Math.round(z + dz * k), g = v.w.ground(a, c) + 1; if (LIQUID[v.w.get(a, g, c)] && LIQUID[v.w.get(a, g + 1, c)] || g <= LAKE_Y - 1) wet++; else { if (!wet && Math.abs(g - was) > 2 && !step) step = Math.round(g - was); if (wet) break; was = g; } }
    this.halt = [x + 0.5, y, z + 0.5]; w.status = step ? `The way stops at the striped post: the next step is ${Math.abs(step)} blocks ${step > 0 ? "up" : "down"}, and they can manage two.` : wet ? `The way stops at the striped post: ${wet} block${wet === 1 ? "" : "s"} of water still to go.` : "They can't get past the striped post. Something is in the way there, or too narrow.";
  }
  /* off to the island, if there is a dry way */
  private across(f: Folk, ix: number, iz: number, wet = false) {
    const v = this.v; if (f.job === "cross") return; const card = this.open.find(q => q.id === "island"); if (!card || card.have) return; /* nobody sets off for a picnic in a blizzard, or in the middle of a disaster */ if (!wet && (f.cold > 45 || v.winter > 0.6 && f.cold > 20 || this.open.some(o => o.trouble && !o.done && !o.verdict))) { this.halt = null; card.status = `${f.name} is waiting for ${f.cold > 20 ? "warmer weather" : "things to quieten down"}.`; return; }
    /* somewhere to put the blanket: on the ground, and not on top of the tree */
    let X = -1, Y = -1, Z = -1, best = 1e9; for (let z = -6; z <= 6; z++) for (let x = -6; x <= 6; x++) { const y = v.nav.surface(ix + x, iz + z); if (y <= LAKE_Y || y > LAKE_Y + 9 || v.nav.stand(ix + x, y, iz + z) !== 1) continue; let k = y - 1; while (k > LAKE_Y && (v.w.get(ix + x, k, iz + z) === M.SNOW)) k--; const c = v.w.get(ix + x, k, iz + z); if (c === M.LEAF || c === M.PINE || c === M.BLOSSOM) continue; const s = Math.hypot(x, z) + (y - LAKE_Y) * 0.4; if (s < best) { best = s; X = ix + x; Y = y; Z = iz + z; } }
    if (Y < 0) return;
    const p = v.nav.path(f.x, f.y, f.z, X, Y, Z, {
      dry: !wet, near: 3, max: 45000, toes: true,
      hint: wet ? undefined : { max: 22000, show: i => this.gap(f, X, Z, i) },
    });
    if (p || wet) this.halt = null; if (p) card.status = `There is a way across! ${f.name} is on it.`;
    if (p) { this.crossT = v.tick; v.drop(f); f.job = "cross"; f.doing = "off to the island!"; v.say(f, wet ? "nearly!" : "there's a way across!", true); f.task = (function* () { let k = 0; for (const i of p) { const [X, Y, Z] = v.xyz(i); if (k++ && !v.nav.stand(X, Y, Z)) return; for (let q = 0; q < 60; q++) { const dx = X + 0.5 - f.x, dz = Z + 0.5 - f.z, d = Math.hypot(dx, dz); if (d < 0.1 && Math.abs(f.y - Y) < 0.6) break; f.anim = "walk"; f.yaw = Math.atan2(dx, dz); const s = Math.min(d, 0.13); if (d > 0) { f.x += dx / d * s; f.z += dz / d * s; } f.moved = s; f.gait += s * 2.6; f.y += clamp(Y - f.y, -0.34, 0.3); yield 0; } } })(); }
  }

  private resume = false;
  step() {
    const v = this.v; if (this.resume) { this.resume = false; this.troubleT = 1; this.trouble(); } if (this.lost) { v.notes.length = 0; return; } if (this.due && !this.open.some(w => w.trouble)) { this.due = false; this.wonT = v.tick; this.bag.push({ k: "win", s: "" }); }
    // Discovery and the mining wish may ask once per note on the same turn.
    this.goldThisTurn = undefined;
    if (!this.goldMeasured || (v.tick < 300 && v.tick % 30 === 0)) {
      this.gold0 = this.countGold();
      this.goldMeasured = true;
    }
    if (v.tick % 60 === 0 && v.tick > 300 && !this.found.has("gold") && this.blasting() && this.countGold() > this.gold0 + 2) v.note("goldseen");
    for (const n of v.notes) {
      for (const w of this.open) if (!w.done) w.check(n, w);
      for (const d of DISCOVERIES) if (d.on === n.k && !this.found.has(d.id) && (!d.min || n.n >= d.min) && !(d.id === "steam" && v.tick < 300) && !(d.id === "tree" && v.tick < 5) && this.mine(n)) {
        this.found.add(d.id); this.bag.push({ k: "found", s: d.id, x: n.x, y: n.y, z: n.z }); this.star(1, n.x, n.y, n.z);
      }
      if (n.k === "space") this.spaceT = v.tick; if (n.k === "housefire") this.scares++;
      if (n.k === "landed" && n.f && n.n >= 12 && this.mine(n)) { this.bag.push({ k: "paces", s: n.n > this.record ? "record" : "", n: Math.round(n.n), x: n.x, y: n.y + 5, z: n.z }); this.record = Math.max(this.record, n.n); }
      if (n.k === "death" && v.winter > 0.4) this.winterDeaths++;
      if (n.k === "built" && n.s && n.s !== "lamp") this.tale(n.s === "duck" ? "THE GOLDEN DUCK is finished" : n.s === "farm" ? "a new wheat field" : n.s.includes("house") ? `${v.sites.filter(s => s.kind === n.s).sort((a, b) => Math.hypot(a.x + a.w / 2 - n.x, a.z + a.d / 2 - n.z) - Math.hypot(b.x + b.w / 2 - n.x, b.z + b.d / 2 - n.z))[0]?.name ?? "a house"} has its roof on` : `the ${n.s === "tower" ? "watchtower" : n.s === "mill" ? "windmill" : n.s} is finished`, "good");
      if (n.k === "idea" && n.f) this.tale(`${n.f.name} thought of ${n.s === "watch" ? "the watchtower" : n.s}`, "idea"); if (n.k === "death" && n.f) this.tale(`goodbye, ${n.f.name}`, "bad"); if (n.k === "goat") this.tale("the goat came home", "good");
      if (n.k === "built" && n.s === "duck" && !this.won) { this.won = this.due = true; this.troubleT = Math.max(this.troubleT, TPS * 60 * 4); this.wonT = v.tick; }
    }
    v.notes.length = 0;
    for (let k = this.open.length - 1; k >= 0; k--) {
      const w = this.open[k];
      /* whoever wished for it is gone? then it is somebody else's dearest wish */
      if (!w.done && w.folk !== undefined && w.folk >= 0 && !v.folk.some(f => f.id === w.folk)) { const f = this.who(); if (f) { v.tell(`${f.name} would like to see “${w.title}” through, for ${w.who}`); const re = (s: string) => s.split(w.who).join(f.name); w.title = re(w.title); w.text = re(w.text); w.folk = f.id; w.who = f.name; if (w.id === "island") f.islander = true; } }
      if (w.done) { if (v.tick - w.done > TPS * (w.trouble ? 6 : 3)) { this.open.splice(k, 1); this.cool = Math.max(this.cool, TPS * 2); } continue; }
      w.check(null, w);
      if (w.have >= w.need) {
        w.done = v.tick; this.granted.push(w.id); if (w.id === "gold") this.spent = true; if (!w.trouble) { if (v.perks.has("stars") && ++this.lucky % 3 === 0) w.stars++; if (w.id === "heart") { v.sad = 0; /* they get over it by themselves, in the end. but a heart is only won back by somebody trying */ if (this.kind_ >= 1) { this.takeHeart(); this.party(); this.tale("they found their songs again", "good"); w.verdict = "They found their songs again"; } else { w.stars = 0; w.verdict = "They got over it, more or less. They have not forgotten"; this.tale("they got over it, but they have not forgotten", "plain"); } } else v.note("granted"); } this.bag.push({ k: "wish", s: w.id, n: w.stars }); const p = w.where?.(); this.star(w.stars, p?.[0], p?.[1], p?.[2]);
        const f = v.folk.find(q => q.id === w.folk); if (f && f.mode === "ground" && f.job !== "sleep") { v.drop(f); f.job = "cheer"; f.joy = 100; v.say(f, "ooh", true); if (w.id !== "island") f.islander = false; }
      } else if (w.over?.() || this.stale(w)) { if (w.over?.()) v.tell(`too late for “${w.title}”. Never mind`); this.open.splice(k, 1); this.bag.push({ k: "newwish", s: "" }); this.cool = Math.min(this.cool, TPS * 2); }
    }
    if (!this.sandbox && --this.cool <= 0 && this.open.filter(w => !w.trouble && !w.done && w.id !== "heart").length < (/* (two great ones do not hold everybody else up) */ this.stars >= 12 && !this.open.some(w => this.canDrop(w)) ? 3 : 2) && v.folk.length) {
      const scripted = this.makers.find(m => !(this.shelf[m.id] > v.tick) && !this.past(m.id) && !this.open.some(w => w.id === m.id) && !/2$/.test(m.id) && m.ready());
      const rest = this.makers.filter(m => !(this.shelf[m.id] > v.tick) && /2$/.test(m.id) && !this.open.some(w => w.id === m.id) && this.granted.slice(-5).every(g => g !== m.id) && m.ready());
      /* one of the everyday ones now and then, in between the great plans */
      const spare = this.stars >= 12 && rest.length && this.granted.length % 3 === 2 && !this.open.some(w => /2$/.test(w.id)); const least = () => { const n = (m: Maker) => this.granted.filter(g => g === m.id).length + (this.shelved.has(m.id) ? 0.5 : 0) + Math.random() * 0.9; return rest.map(m => [n(m), m] as const).sort((a, b) => a[0] - b[0])[0][1]; };
      const m = (spare ? least() : scripted) ?? (this.open.filter(w => !w.trouble && !w.done).length < 2 && rest.length ? least() : null);
      if (m) { const q = this.second(m.make(), m.id), f = q.folk === -1 ? undefined : v.folk.find(p => p.id === q.folk) ?? this.who(); this.add(q.folk === -1 ? { ...q } : { ...q, who: f?.name, folk: f?.id }, m.id, f); }
      this.cool = TPS * (this.stars < 4 ? 1 : 12);
    }
    if (this.ending) this.ending(); if (v.tick % 15 === 0) this.give(); this.admire(); if (v.spooks.length && !this.open.some(w => w.id === "spooks" && !w.done && !w.verdict)) { for (const g of v.spooks) g.gone ||= 1; stepSpooks(v, () => false); }
    if (!this.sandbox) this.trouble(); this.pal(); moments(this); asks(this);
    let l = 0; for (const [n] of Wishes.LEVELS) if (v.folk.length >= n) l++;
    if (l > this.level) { this.level = l; if (l > 2) { this.bag.push({ k: "level", s: this.rank }); this.star(1); this.gift(`now that this is ${this.rank}`); this.tale(`this is ${this.rank} now`, "good"); } }
    const yr = Math.floor(v.year / YEAR); if (yr > this.yearNo) { this.yearNo = yr; if (!this.sandbox) { this.bag.push({ k: "year", s: String(yr), n: v.raised - this.roofs }); this.roofs = v.raised; this.gift("for the new year"); } }
    if (v.ideas.has("rockets") && v.hour > 0.8 && v.hour < 0.86 && v.tick % 200 === 0 && v.folk.length) { const [x, z] = v.land.village; v.rocket(x + rnd(-12, 12), z + rnd(-14, 4)); }
  }

  /* ---- trouble ---- */
  /* everybody is delighted, or nobody is */
  private party() { const v = this.v, [vx, vz] = v.land.village; for (const f of v.folk) if (f.mode === "ground" && !f.inside && !f.burning) { v.drop(f); f.job = "cheer"; f.joy = 100; v.say(f, "saved", true); } for (let k = 0; k < 5; k++) v.rocket(clamp(vx + (k - 2) * 9, 4, W - 4), clamp(vz - 6 + (k % 2) * 14, 4, D - 4), true); v.cue("fanfare", vx, v.w.ground(vx, vz) + 12, vz, 2); }
  /* what each house looked like when it started, and what it came to at its worst */
  private before = new Map<number, number>(); private worst = new Map<number, number>(); private burnt = new Set<number>(); private eye = 0;
  /* (what was already on fire has nothing to do with it, and neither has what you do to them yourself) */
  private own = new Set<number>();
  private count0() { this.scorched = false; this.scares = 0; this.before.clear(); this.worst.clear(); this.burnt.clear(); this.own.clear(); for (const s of this.v.sites) if (s.beds && s.once && !s.alarm && !s.repair) { const q = this.v.sound(s); if (q > 0.6) { this.before.set(s.id, q); this.worst.set(s.id, q); } } }
  private see(s: { id: number }) { const q = this.v.sites.find(k => k.id === s.id); if (!q) { if (!this.own.has(s.id)) this.worst.set(s.id, 0); return; } const k = q.once ? this.v.sound(q) : 0, was = this.worst.get(s.id)!, me = this.acts.some(a => this.v.tick - a.t < TPS * 12 && (/* (somebody digging a ditch next door has not set it on fire) */ q.alarm ? ["gunpowder", "nuke", "thermite", "meteor", "lightning", "match", "lava", "gas"] : ["gunpowder", "nuke", "thermite", "meteor", "lightning", "acid", "match", "lava", "dig", "gas"]).includes(a.k) && distanceTo(a, q.x + q.w / 2, q.z + q.d / 2) < (a.k === "nuke" ? 40 : 15)); if (k < was) { if (me && k < was - 0.03) { this.own.add(s.id); this.before.set(s.id, k); } this.worst.set(s.id, k); } if (q.alarm && !me && !this.own.has(s.id)) this.burnt.add(s.id); }
  private houses() { return this.v.sites.filter(s => s.beds && s.once && s.built >= s.cells.length * 0.55).length; }
  /* one rule for all of them, and it is on the card while it lasts: three stars, and one off for every house that goes. three houses gone is a disaster, whoever was trying */
  private tally(_h0: number, d0: number) {
    /* (a house that is finished, or mended, while it goes on has as much to lose as the others) */ if (this.eye % 7 === 0) for (const s of this.v.sites) if (s.beds && s.once && !s.alarm && !s.repair && !this.before.has(s.id) && !this.own.has(s.id)) { const q = this.v.sound(s); if (q > 0.8) { this.before.set(s.id, q); this.worst.set(s.id, q); } }
    const ids = [...this.before.keys()]; if (ids.length) this.see({ id: ids[this.eye++ % ids.length] }); const gone: string[] = [], sore: string[] = [], name = (id: number) => this.v.sites.find(s => s.id === id)?.name ?? "a house";
    for (const id of ids) { const w = this.worst.get(id)!, b = this.before.get(id)!; if (w < 0.55 && !this.own.has(id)) gone.push(name(id)); else if (w < b - 0.04 || this.burnt.has(id)) sore.push(name(id)); }
    const lost = gone.length, dead = Math.max(0, this.v.deaths - d0), l = [lost ? (lost === 1 ? gone[0] : lost + " houses") : "", sore.length ? (sore.length === 1 ? `a hole in ${sore[0]}` : `holes in ${sore.length} houses`) : "", dead ? (dead === 1 ? "one of the villagers" : dead + " of the villagers") : ""].filter(Boolean), list = l.length > 2 ? `${l[0]}, ${l[1]} and ${l[2]}` : l.join(" and "); return { lost, dead, sore: sore.length, list, stars: lost > 2 || dead > 2 && dead >= this.v.folk.length ? 0 : Math.max(1, 3 - lost - Math.min(2, dead) - (sore.length > 1 ? 1 : 0)) }; }
  private scorched = false;
  private sofar(w: Wish, h0: number, d0: number, most = 3, more = "") { if (this.v.tick % 5 || this.ending) return; const t = this.tally(h0, d0); w.stars = Math.min(most, t.stars); const hot = this.v.sites.filter(s => s.beds && s.alarm && this.v.tick - s.alarm < TPS * 4); if (hot.length) this.scorched = true; w.status = (hot.length ? `${hot.length > 1 ? `${hot.length} houses are` : `${hot[0].name} is`} ON FIRE! ` : "") + (t.list ? `Lost so far: ${t.list}.` : hot.length ? "WATER!" : this.own.size ? "What burned was your own doing." : "Nothing lost so far.") + (more ? " " + more : ""); }
  private ending: (() => void) | null = null; private endT = 0;
  private over(w: Wish, h0: number, d0: number, t0: number, with_: string[], good = "Not a straw out of place", most = 3, again = false) {
    if (w.done || w.verdict || this.ending && (!again || this.v.tick % 15)) return;
    /* it isn't over while something is still burning: what is counted is what is left when the smoke clears */
    this.endT ||= this.v.tick; if (this.v.sites.some(s => s.beds && s.alarm) && this.v.tick - this.endT < TPS * 40) { this.ending = () => this.over(w, h0, d0, t0, with_, good, most, true); if (this.v.tick % 15 === 0 || !w.status?.includes("smoke")) { const t = this.tally(h0, d0); w.stars = Math.min(most, t.stars); w.status = `It is over, but there are still fires. ${t.list ? `Lost so far: ${t.list}.` : "Put them out!"} Waiting for the smoke to clear.`; } return; }
    this.ending = null; this.endT = 0; const [vx, vz] = this.v.land.village, F = this.v.flow, acted = (this.eye = 0, [...this.before.keys()].forEach(id => this.see({ id })), true) && this.acts.some(a => a.t > t0 && with_.includes(a.k) && (!WET.includes(a.k) || distanceTo(a, vx, vz) < 46 || F && distanceTo(a, F[0], F[1]) < 26)), t = this.tally(h0, d0);
    this.toll = Math.max(1, t.lost); /* a hole in a roof is not the end of the world, whoever was asleep at the time */
    if (!acted) { if (t.lost || t.dead) this.judge(w, 0, `Nobody lifted a finger. It cost ${t.list}`); else if (t.sore > 1 || t.sore && this.v.folk.length > 13) this.judge(w, 0, `Nobody lifted a finger. There ${t.sore > 1 ? "are" : "is"} ${t.list}`); else if (t.list) { w.luck = true; this.judge(w, 0, `Nobody lifted a finger, and it only cost ${t.list}. You got away with that one`); } else { w.luck = true; this.judge(w, 0, this.v.blaze.some(b => b.hit) ? "They put it out by themselves, with a lot of shouting. That was luck, not judgement" : this.own.size ? "It missed. What is broken, you broke yourself" : "It missed. That was luck, not judgement"); } }
    else if (this.own.size > 1 && t.stars) this.judge(w, 1, `It is over. So ${this.own.size > 2 ? `are ${this.own.size} houses` : "are two houses"}, and that was you, not them${t.dead ? `. It cost ${t.dead === 1 ? "one of the villagers" : t.dead + " of the villagers"}, too` : ""}`);
    else if (!t.stars) this.judge(w, 0, `You tried. It cost ${t.list} all the same`);
    else this.judge(w, Math.min(most, t.stars), t.list ? t.lost || t.dead ? `It cost ${t.list}, but the rest still stand` : `Everything still stands. Just ${t.list}, and that will mend` : good === "Not a straw out of place" && this.scares ? "It came as far as the houses, and went no further. Everything still stands" : good);
  }
  private toll = 1; private scares = 0; private lastT = -1e9;
  /* a trouble keeps what it knows in one place, so that going away in the middle of it and coming back is no way out of it: it goes on from there */
  private live: { id: string; kind: number; hard: number; s: object; w?: { have: number; stars: number; born: number; title: string } } | null = null; private back = false;
  private hold<T extends object>(id: string, kind: number, hard: number, s: T): T { if (this.back && this.live) { Object.assign(s, this.live.s); this.live.s = s; } else this.live = { id, kind, hard, s }; return s; }
  private goOn() {
    const l = this.live!; this.back = true; this.nowKind = l.kind; try { if (l.kind === 7) this.frost(l.id, 0); else if (l.kind === 8) this.snowedIn(l.id); else if (l.kind === 9) this.rolling(l.id); else this.raise(l.kind, l.hard); } finally { this.back = false; }
    const w = this.open.find(q => q.id === l.id); if (w && l.w) { w.have = l.w.have; w.stars = l.w.stars; w.born = l.w.born; w.title = l.w.title; }
  }
  private judge(w: Wish, stars: number, verdict: string) {
    const v = this.v; this.lastT = v.tick; w.stars = stars; w.have = w.need; w.verdict = verdict; w.status = undefined; if (!w.luck) this.streak = stars > 2 ? this.streak + 1 : 0; w.failed = stars === 0 && !w.luck; if (stars > 1) { this.gift(`for ${stars > 2 ? "saving everything" : "saving most of it"}`); if (v.ideas.has("goldwork") || v.count("duck")) { const h = v.hearth(), n = 5 * stars; v.stock.gold += n; this.bag.push({ k: "gain", s: "gold", n, x: h.x + 3, y: h.y + 9, z: h.z + 3 }); } } this.nowKind = -1; const extra: string[] = []; if (stars > 0 && !this.sandbox) { /* being ready for it, and asking for it, are each worth something. and what a feather takes ought to be said out loud */ if (this.set > 1) { this.star(1); extra.push("+1 star for being ready"); } if (this.early) { this.star(1); extra.push("+1 star for not waiting"); } if (v.feathers < 4 && !this.won) extra.push(stars > 1 ? "+1 golden feather" : "two stars would have brought a golden feather"); }
    if (w.failed && !this.sandbox) { const c = Math.min(this.toll > 1 ? 2 : 1, this.stars), n = Math.max(0, Math.min(v.folk.filter(f => f.mode === "ground" && !f.dead).length - 4, v.folk.length > 12 ? 3 : 2, this.toll)); extra.push("one heart lost"); if (c) extra.push(`${c} star${c > 1 ? "s" : ""} lost`); if (n > 0) extra.push(`${n} ${n > 1 ? "have" : "has"} packed up and gone`); extra.push("nobody new for two minutes"); }
    this.bag.push({ k: "verdict", s: verdict, n: w.luck ? -1 : stars, more: extra.join(" · ") }); this.tale(`${w.title}: ${verdict[0].toLowerCase() + verdict.slice(1)}`, stars > 1 ? "good" : stars ? "plain" : "bad"); if (stars) this.seenOff++;
    if (stars > 1) { this.party(); if (stars > 2) this.takeHeart(); if (v.feathers < 4) { v.feathers++; this.bag.push({ k: "feather", s: "", n: v.feathers }); this.tale(`a golden feather came down: ${v.feathers} of 4`, "good"); } } else if (w.failed && this.sandbox) for (const f of v.folk) f.joy = Math.max(0, f.joy - 30); else if (w.failed) { const l = v.folk.filter(f => f.mode === "ground" && !f.dead); for (const f of v.folk) f.joy = Math.max(0, f.joy - 40); const toll = this.toll, go = Math.min(l.length - 4, l.length > 12 ? 3 : 2, toll); for (let k = 0; k < go; k++) v.leave(l.splice(irnd(l.length), 1)[0]);
      /* and word gets round: nobody new comes for a good while */
      v.shun = v.tick + TPS * 60 * 2; this.star(-Math.min(toll > 1 ? 2 : 1, this.stars)); this.loseHeart(); v.sad = 3; { const o = this.open.find(q => q.id === "heart"); if (o && !o.done) o.have = 0; else { const m = this.makers.find(q => q.id === "heart")!; this.add(m.make(), "heart"); } } this.tale("they have lost heart", "bad"); if (go > 0) v.tell(`${go === 1 ? "one of them has" : go + " of them have"} had enough, and nobody new will come for a while`, "bad"); }
    if (this.daring) { this.daring = false; if (stars > 1) { this.star(4); this.bag.push({ k: "bet", s: "" }); this.tale("they won their bet on the big hand", "good"); } }
    if (this.soaked) { this.soaked = false; v.w.damp = v.perks.has("damp") ? 0.5 : 1; }
    /* time to put things right before the next one */
    this.live = null; this.toll = 1; this.set = 0; this.early = false; this.troubleT = Math.max(this.troubleT, TPS * 60 * (stars > 1 ? 2.3 : 3.6) + (v.year > YEAR ? TPS * 24 : 0));
    /* (with half a duck standing about, nobody wants to wait for the other half) */ if (stars > 1 && v.feathers < 4 && !this.won && !this.sandbox && v.sites.some(s => s.kind === "duck" && !s.once)) this.troubleT = Math.min(this.troubleT, TPS * 80);
  }
  /* what will go in the book about all this */
  story: { y: number; se: string; s: string; k: string }[] = []; seenOff = 0; private nowKind = -1; private again = -1; private waited = 0; private yearNo = 0; private roofs = 0;
  tale(s: string, k = "plain") { const v = this.v; this.story.push({ y: Math.floor(v.year / YEAR) + 1, se: v.season, s, k }); if (this.story.length > 90) this.story.shift(); }
  /* how much of a windbreak there is round the fire: in how many of sixteen directions something three high stands in the way */
  shelter() { const v = this.v, h = v.hearth(); let n = 0; this.gaps = []; this.mine_ = 0; for (let k = 0; k < 16; k++) { const a = (k / 16) * 6.283, n0 = n; for (let r = 4.2; r < 14; r += 0.8) { const x = Math.floor(h.x + 3.5 + Math.cos(a) * r), z = Math.floor(h.z + 3.5 + Math.sin(a) * r); let c = 0; for (let y = 1; y <= 4; y++) if (FLOOR[v.w.get(x, h.y + y, z)]) c++; if (c >= 3) { n++; if (!v.siteAt(x, z)) this.mine_++; break; } } if (n === n0) { const x = Math.floor(h.x + 3.5 + Math.cos(a) * 7.4), z = Math.floor(h.z + 3.5 + Math.sin(a) * 7.4); this.gaps.push([x + 0.5, v.w.ground(x, z) + 1, z + 0.5]); } } return n; }
  /* (and how much of that is somebody's wall, and not somebody's house) */ private mine_ = 0;
  private gaps: [number, number, number][] = [];
  private brew(hard = 0, wee = 0) {
    const v = this.v, [vx, vz] = v.land.village, far = this.acts.filter(a => a.k === "cloud").at(-1), a0 = (far ? Math.atan2(far.z - vz, far.x - vx) + 1.6 + Math.random() * 1.6 : 0.5) + wee * 1.9; let x = vx, z = vz; for (let r = 20; r < 62; r += 2) { const X = vx + Math.cos(a0) * r, Z = vz + Math.sin(a0) * r; if (X < 14 || Z < 14 || X > W - 14 || Z > D - 14) break; x = X; z = Z; }
    v.cloud(x, z, "storm", TPS * 90); const c = v.clouds[v.clouds.length - 1]; const T = (620 - hard * 90) * (wee ? 0.8 : 1); c.y = 47; if (wee) { c.wee = true; c.y = 43; } c.dx = (vx - c.x) / T; c.dz = (vz - c.z) / T; return c;
  }
  /* how much of a windbreak it takes: more of it every year or so */
  private get breeze() { const y = Math.floor(this.v.year / YEAR); return y < 1 ? 9 : y < 3 ? 11 : 12; }
  /* a wind that puts the fire out */
  private frost(wid: string, d00: number) {
    const v = this.v; if (!this.back) this.set = this.helps(7).filter(h => h.ok).length;
      const need = 60, half = this.breeze, S = this.hold(wid, 7, 0, { t0: v.tick, d0: d00, lit: 0, out: 0, froze: 0, gust: TPS * 12, last: v.hearth().lit > 0 });
      this.add({ who: "TROUBLE", folk: -1, title: half > 9 ? "A harder frost" : "A hard frost", text: `A wind blows the campfire out, and people freeze without it. Keep it burning for a minute.${half > 9 ? ` It has learned to come round corners: last time's windbreak will not do. It takes ${half} parts out of 16 now.` : ""}`, hint: "A MATCH lights it. Drag a STONE wall across the striped posts, one side at a time: that keeps the wind out.", stars: 3, need, trouble: true, tool: "match", posts: () => (this.calm < half ? this.gaps : []), where: () => { const h = v.hearth(); return [h.x + 3.5, h.y + 6, h.z + 3.5]; }, frame: () => { const h = v.hearth(); return [h.x + 3.5, h.y + 2, h.z + 3.5, 48, 0.75]; },
        check: n => {
          const w = this.open.find(q => q.id === wid); if (n || !w || w.done || w.verdict) return; const h = v.hearth(), calm = v.tick % 15 === 0 ? (this.calm = this.shelter()) : this.calm; v.gusty = calm < half;
          if (h.lit) { S.lit++; if (!S.last) this.act("match", h.x + 3, h.z + 3); if (calm < half && --S.gust <= 0) { S.gust = TPS * (15 + irnd(9)); h.lit = 0; for (let y = 1; y < 4; y++) for (let z = 1; z < 6; z++) for (let x = 1; x < 6; x++) if (v.w.get(h.x + x, h.y + y, h.z + z) === M.FIRE) v.w.set(h.x + x, h.y + y, h.z + z, 0); v.cue("whoosh", h.x + 3, h.y + 4, h.z + 3); v.cue("steam", h.x + 3, h.y + 2, h.z + 3); v.tell("the wind has blown the campfire out!", "bad"); } }
          /* no fire, no visitors, and the pantry goes the way of the pond */
          if (h.lit) S.out = 0; else { v.shun = Math.max(v.shun, v.tick + TPS * 25); if (++S.out % (TPS * 5) === 0 && S.out > TPS * 10 && v.stock.food > 0) { v.stock.food--; S.froze++; if (S.froze === 1) v.tell("the food is freezing solid!", "bad"); } if (S.out % (TPS * 9) === 0) { const f = v.folk[irnd(v.folk.length)]; if (f && f.mode === "ground") v.say(f, "c-c-cold", true); } }
          S.last = h.lit > 0; w.have = Math.min(need, Math.floor(S.lit / TPS)); const dead = v.deaths - S.d0, k = w.have / need, st = Math.max(k > 0.25 ? 1 : 0, (k >= 1 ? 3 : k >= 0.6 ? 2 : k > 0.25 ? 1 : 0) - (dead ? 1 : 0));
          w.stars = dead ? 2 : 3; const drowned = !h.lit && [0, 1, 2].some(y => v.w.get(h.x + 3, h.y + 1 + y, h.z + 3) === M.WATER); w.status = drowned ? "The fireplace is FULL OF WATER. They are bailing it out: DIG a gap in the wall to help, and then light it." : calm >= half ? (h.lit ? "Out of the wind, and burning nicely." : "Out of the wind, but the fire is OUT. Light it with a MATCH.") : `Windbreak: ${calm} of ${half} parts. The posts show where the wind gets in. ${h.lit ? "" : "THE FIRE IS OUT."}${S.froze ? ` ${S.froze} dinner${S.froze === 1 ? "" : "s"} frozen.` : ""}`;
          if (w.have >= need || S.out > TPS * 80 || v.season !== "winter") { v.gusty = false; const did = this.near(h.x + 3, h.z + 3, 18, (v.tick - S.t0) / TPS + 240, "match", "lava", "lightning", "wood", "stone", "glass", "ice", "snow", "build", "sand") || calm >= half && this.mine_ >= 5, acted = did || k >= 0.6; if (!acted || !st) this.toll = 2; this.judge(w, !acted ? 0 : did ? st : Math.min(st, 1), !acted ? `The fire went out and stayed out, and nobody came${S.froze ? `. ${S.froze} dinners froze solid` : ""}` : !st ? "The fire was out far too long" : dead ? `${dead === 1 ? "One" : dead} of them froze, but the rest are warm` : k >= 1 && !did ? "The houses kept the wind off by themselves. That was luck, mostly" : k >= 1 ? (calm >= half ? "The wind couldn't get in. Everybody is warm" : "Everybody is warm") : "Spring came just in time"); }
        } }, wid);
  }
  /* in the sandbox: any of them, whenever you like */
  summon(k: number) {
    const v = this.v; if (this.open.some(w => w.trouble)) return false; for (let n = v.folk.length; n < 6; n++) { const f = v.addFolk(v.land.village[0] - 4 + n * 2, v.land.village[1] + 6); f.joy = 80; }
    if (k > 6) { const y = Math.floor(v.year / YEAR); if (v.season !== "winter" || v.winter < 0.9) v.year = y * YEAR + Math.round((YEAR * 8.9) / 14); if (k > 7 && !v.sites.some(s => s.beds && s.once)) return false; this.count0(); const id = "winter" + (900 + this.acts.length + v.tick); if (k === 7) this.frost(id, v.deaths); else if (k === 8) this.snowedIn(id); else this.rolling(id); return true; }
    if (v.season === "winter" || v.season === "autumn") v.year = Math.floor(v.year / YEAR) * YEAR + YEAR + 300; if (k === 6) v.clock = Math.floor(v.clock / DAY) * DAY + Math.round(DAY * 0.835); this.again = k; this.troubleT = 1; this.trouble(); return true;
  }
  private trouble() {
    const v = this.v, [vx, vz] = v.land.village;
    if (this.open.some(w => w.trouble) || v.tick - this.wonT < TPS * 70 && v.tick >= this.wonT) return;
    const wid = "winter" + Math.floor(v.year / YEAR), d0 = v.deaths;
    if (v.season === "winter" && v.winter > 0.9 && v.seasonLeft > 88 && v.tick - this.lastT > TPS * 100 && !this.granted.includes(wid)) {
      const sort = v.sites.filter(s => s.beds && s.once && s.done).length > 2 ? Math.floor(v.year / YEAR) % 3 : 0; if (sort === 1) this.snowedIn(wid); else if (sort === 2) this.rolling(wid); else this.frost(wid, d0); return;
    }
    if (--this.troubleT > 0 || v.folk.length < 5 || v.season === "winter") return;
    /* the winter is trouble enough: nothing else starts just before it */
    if (v.season === "autumn" && v.seasonLeft < 100 && this.again < 0) { this.troubleT = TPS * 5; return; }
    /* not while they are still picking up the pieces of the last one */
    if (this.again < 0 && v.sites.filter(s => s.ruin).length > 1 && this.waited < TPS * 200) { this.troubleT = TPS * 10; this.waited += TPS * 10; return; }
    /* every time round there is more of it */
    const hard = Math.min(3, (this.troubles < 4 ? 0 : 1 + Math.floor((this.troubles - 4) / 5)) + (this.won ? 1 : 0) + (v.folk.length > 17 ? 1 : 0) + this.dare), kind = this.again >= 0 ? this.again : this.which(this.troubles);
    /* (some of them only come out at night) */
    if (kind === 6 && !(v.hour > 0.83 && v.hour < 0.95)) { this.troubleT = TPS; return; }
    if (kind === 4 && this.truce && this.again < 0) { this.truce = false; this.troubles++; this.troubleT = TPS * 100; v.tell("the geese flew over, very high up, and saluted. a treaty is a treaty", "good"); this.tale("the geese kept their word", "good"); return; }
    this.daring = this.dare > 0; this.dare = 0;
    if (this.again < 0) this.troubles++; this.again = -1; this.waited = 0; this.nowKind = kind; this.set = this.helps(kind).filter(h => h.ok).length; this.count0();
    /* (whoever is up there with a parcel makes themselves scarce) */ if (v.balloon && !v.balloon.got) { v.balloon.vx *= 7; v.balloon.vz *= 7; }
    /* later on they have friends, and the friends have heard about it */ this.palT = hard > 0 && (kind === 1 || kind === 4) && !this.sandbox ? TPS * 38 : 0;
    this.troubleT = TPS * 60 * 4; v.note("disaster"); this.raise(kind, hard);
  }
  private raise(kind: number, hard: number) {
    const v = this.v, [vx, vz] = v.land.village, fresh = !this.back, early = v.sites.some(s => s.kind === "tower" && s.once) || v.ideas.has("watch"), base = { t0: v.tick, d0: v.deaths, h0: this.houses(), warn: 0 };
    base.warn = TPS * ((early ? 50 : 28) + (v.perks.has("bell") ? 20 : 0) + (v.follies.some(q => q.kind === "tower") ? 15 : 0)); const find = (id: string) => { const w = this.open.find(q => q.id === id); return w && !w.done && !w.verdict ? w : null; }; if (fresh) v.cue("bell", v.hearth().x, v.hearth().y, v.hearth().z, early ? 1 : 0);
    if (kind === 5) this.fire(hard); else if (kind === 6) this.haunt(hard);
    else if (kind === 3) {
      /* the hill */
      const at0 = this.hole(), S = this.hold("lava", 3, hard, { ...base, x: at0[0], z: at0[1], last: base.warn + TPS * (46 + hard * 9) }), { x, z, last, warn } = S; if (fresh) v.vent = { x: x + 0.5, y: v.w.ground(x, z) + 1, z: z + 0.5, t: last, warn }; v.flow = [x, z];
      this.add({ who: "TROUBLE", folk: -1, title: ["The hill is grumbling", "The hill is grumbling louder", "The hill is furious", "THE HILL HAS HAD ENOUGH"][hard], text: "Lava is coming out of the mountain, on the village side. Turn it aside with a wall or a ditch, meet it with water, or put a cork in it: bury the hole in STONE.", hint: "Water and RAIN turn lava to stone, and that stone makes a fine wall. Work at the arrow, where it comes out.", stars: 3, need: 100, trouble: true, tool: "water", where: () => [x, v.w.ground(x, z) + 7, z], frame: () => [(x * 2 + vx) / 3, 30, (z * 2 + vz) / 3, 104, 0.6],
        check: n => { const w = find("lava"); if (!w) return; if (n) { if (n.k === "corked") this.over(w, S.h0, S.d0, S.t0, WET, this.scorched ? "Corked, and not a moment too soon" : "Corked! It never got out"); return; } const gone = (v.tick - S.t0) / (last + TPS * 12); w.have = Math.min(99, Math.round(gone * 100)); this.sofar(w, S.h0, S.d0, 3, v.vent && v.vent.warn <= 0 && v.cork > 0.12 ? `The hole is ${Math.min(99, Math.round(v.cork * 100))}% stopped up.` : v.vent && v.vent.warn > 0 ? "It has not come out yet." : ""); if (gone >= 1) this.over(w, S.h0, S.d0, S.t0, WET); } }, "lava");
    } else if (kind === 2) {
      /* a big one. then its two little ones. and then, later on, somebody's grandmother */
      const S = this.hold("storm", 2, hard, { ...base, next: 0, wave: 0 }), most = hard ? 5 : 4, come = () => { if (S.wave++ === 1) { this.brew(hard, 1); this.brew(hard, 2); v.tell("it has sent the children", "bad"); } else { const c = this.brew(hard); if (S.wave > 2) { c.full = 5 + hard; v.tell("this one is SOAKED. it weighs as much as the lake", "bad"); } } }; if (fresh) come();
      this.add({ who: "TROUBLE", folk: -1, title: ["A thunderstorm", "A bigger thunderstorm", "The mother of all storms", "THE GRANDMOTHER OF ALL STORMS"][hard], text: "It is making for the village, and thatch burns. Grab the CLOUD with the HAND and fling it away from the village. " + (hard ? "It has a large family." : "It has two little ones and an AUNT, and they come after it."), hint: "It is the dark one with the cross face. Flick it far from the houses and the wind will take it. WATER or RAIN puts out what it lights.", stars: 3, need: most, trouble: true, tool: "hand", where: () => { const s = v.clouds.find(q => q.kind === "storm"); return s ? [s.x, s.y + (s.wee ? 11 : 17), s.z] : null; }, frame: () => { const s = v.clouds.find(q => q.kind === "storm"); return s ? [(s.x * 3 + vx) / 4, 45, (s.z * 3 + vz) / 4, 118, 0.42] : null; },
        check: n => {
          const w = find("storm"); if (!w) return; if (n) { if (n.k === "blown") { if (w.have + 1 >= w.need) this.over(w, S.h0, S.d0, S.t0, ["cloud", ...WET], "All of them thrown out, and they have got the message"); else { w.have++; if (!v.clouds.some(c => c.kind === "storm")) { S.next = v.tick + TPS * 5; v.tell(w.have === 1 ? "gone! no, wait, what's that?" : "gone! but there is somebody behind them", "good"); } else v.tell("one gone! now the other one", "good"); } } return; }
          if (S.next && v.tick >= S.next) { S.next = 0; come(); } this.sofar(w, S.h0, S.d0, 3, S.next ? "There is more on the way." : (() => { const c = v.clouds.find(q => q.kind === "storm" && q.full), n = v.clouds.filter(q => q.wee && q.kind === "storm").length; return c ? `So full of rain that it hardly moves. Grab it, and SHAKE it from side to side: ${c.full} more.` : n > 1 ? "Two little ones. Drag one up to the other, and they hold hands." : ""; })());
          if (!S.next && !v.clouds.some(c => c.kind === "storm") || v.tick - S.t0 > TPS * 145) { for (const c of v.clouds) if (c.kind === "storm") c.t = Math.min(c.t, 60); this.over(w, S.h0, S.d0, S.t0, ["cloud", ...WET], w.have > 1 ? `${w.have} of ${w.need} thrown out, and the rest rained itself out` : "It rained itself out, mostly on you", w.have >= Math.max(2, w.need - 2) ? 2 : 1); }
        } }, "storm");
    } else if (kind === 1) {
      if (fresh) { const g = v.hatch(); g.need = Math.round(g.need * (1 + hard * 0.3)); } const g = v.giant ?? { need: 1 }, S = this.hold("giant", 1, hard, { ...base, need: g.need, boo: 0, pan: this.guards.length > 0, far: 0, note: "" });
      this.add({ who: "TROUBLE", folk: -1, title: ["A very large duck", "A very large, very hungry duck", "The duck has told its friends", "A DUCK WITH A GRUDGE"][hard], text: "It wants a nest, and it likes the look of the roofs. Ducks will do anything for SEEDS: lay a trail, and feed it up well away from the village.", hint: "It goes for whatever seeds are nearest. Pour a good heap. Bangs and FIREWORKS send it packing for a while.", stars: 3, need: S.need, trouble: true, tool: "seed", where: () => v.giant ? [v.giant.x, v.giant.y + 19, v.giant.z] : null, frame: () => v.giant ? [(v.giant.x * 2 + vx) / 3, 26, (v.giant.z * 2 + vz) / 3, 96, 0.5] : null,
        check: n => {
          const w = find("giant"); if (!w) return; const A = ["seed", "firework", "gunpowder", "match", "lightning", "meteor", "popseed", "thermite"]; if (n) { if (n.k === "egg") this.over(w, S.h0, S.d0, S.t0, A, "Full to the beak, and it paid in gold"); else if (n.k === "shooed" && ++S.boo >= 5) { if (v.giant) v.giant.fly = 1; this.over(w, S.h0, S.d0, S.t0, A, "It has had enough of you", 2); } else if (/^(firework|boom)$/.test(n.k) && this.acts.some(a => v.tick - a.t < TPS * 15 && /^(firework|gunpowder|match|lightning|meteor|nuke|gas|popseed|lava)$/.test(a.k)) && v.giant && !v.giant.scared && Math.hypot(n.x - v.giant.x, n.z - v.giant.z) > 30) { S.far = v.tick; S.note = `That bang was ${Math.round(Math.hypot(n.x - v.giant.x, n.z - v.giant.z))} paces away from it. Within 30, or it doesn't care.`; } return; }
          const q = v.giant; if (q) { w.have = Math.min(w.need - 1, q.fed); if (S.pan && !q.scared && Math.hypot(q.x - vx, q.z - vz) < 34) { S.pan = false; const g = this.guards[0]; if (g) { v.say(g, "SHOO!", true); v.cue("bell", g.x, g.y + 3, g.z, 1); v.shoo(q.x, q.z, 30); v.tell(`${g.name} went for it with a saucepan`, "good"); } }
            if (v.tick % 30 === 0 && !q.seed && !q.scared) { const s = this.acts.filter(a => a.k === "seed" && v.tick - a.t < TPS * 20).at(-1), e = s ? distanceTo(s, q.x, q.z) : 0; if (e > 50) { S.far = v.tick; S.note = `It can't smell those seeds: ${Math.round(e)} paces off. Within 50, please.`; } } this.sofar(w, S.h0, S.d0, 3, v.tick - S.far < TPS * 6 && S.far ? S.note : q.dry ? "All those seeds have made it THIRSTY. It wants WATER before it eats any more: pour some near it, or it goes looking." : q.scared ? "It has taken fright." : q.seed ? "It has seen the seeds." : `It has had ${Math.floor(q.fed)} of the ${w.need} seeds it wants${q.fed < 1 ? ": pour them on the ground in front of it" : ", and it is making for a roof"}.`); } if (!q || v.tick - S.t0 > TPS * (150 + hard * 20 + ((q?.course ?? 0) > 1 ? 25 : 0))) { if (q) q.fly = 1; this.over(w, S.h0, S.d0, S.t0, A, "It got bored and flew away", 2); }
        } }, "giant");
    } else if (kind === 4) {
      const N = 6 + hard * 3, limit = TPS * (105 + hard * 15); const S = this.hold("geese", 4, hard, { ...base, n: 0, ate: 0, bit: 0, swept: 0, butt: v.butted, came: false, spot: null as number[] | null, land: v.tick + TPS * (early ? 12 : 5) + (v.perks.has("bell") ? TPS * 8 : 0) });
      this.add({ who: "TROUBLE", folk: -1, title: ["The geese are back", "More geese", "A great many geese", "ALL THE GEESE THERE ARE"][hard], text: `${N} of them, and they have come for the pantry${hard ? ", with a KING. No broom will shift him, and he has to be thrown out twice" : ""}. Pick each GOOSE up with the HAND, and throw it out of the village.`, hint: "Well away from the houses, or it walks straight back. A GUARD with a broom can manage three: click somebody and give them the job. So are loud bangs, and the GOAT.", stars: 3, need: N, trouble: true, tool: "hand", where: () => { const [hx, hz] = [vx, vz], g = v.geese.sort((a, b) => Math.hypot(a.x - hx, a.z - hz) - Math.hypot(b.x - hx, b.z - hz))[0]; return g ? [g.x, g.y + 5, g.z] : S.spot ? [S.spot[0], 30, S.spot[1]] : null; }, frame: () => [vx + 4, 24, vz + 3, 84, 0.72],
        check: q => { const w = find("geese"); if (!w) return; if (q) { if (q.k === "stolen") S.ate++; else if (q.k === "bitten") S.bit++; else if (q.k === "swept") S.swept++; return; }
          if (!S.came) { w.status = "That honking is getting louder."; if (v.tick >= S.land) { S.came = true; S.spot = v.flock(N, hard ? 1 : 0); } return; }
          const left = v.geese.length; S.n = N - left; w.have = Math.min(N - 1, S.n); const late = v.tick - S.land > limit; w.stars = S.ate > 14 + hard * 4 ? 2 : 3; w.status = `${left} still here. ${S.ate ? `${S.ate} dinner${S.ate === 1 ? "" : "s"} gone` : "Nothing eaten yet"}${S.bit ? `, ${S.bit} ankle${S.bit === 1 ? "" : "s"} bitten` : ""}.${v.butted - S.butt ? ` The goat has seen to ${v.butted - S.butt}.` : ""}${S.swept ? ` The guards: ${S.swept} good sweep${S.swept === 1 ? "" : "s"}.` : ""}`; if (left && !late) return;
          const mine = this.acts.some(a => a.t > S.land && ["hand", "firework", "lightning", "gunpowder", "meteor"].includes(a.k)), acted = S.swept > 0 || mine; for (const g of v.geese) v.offWith(g); const k = S.n / N;
          this.judge(w, !acted ? 0 : k >= 1 ? Math.min(w.stars, mine ? 3 : 1) : k >= 0.6 ? 1 : 0, k >= 1 && acted && !mine ? `The guards saw to all ${N}. You might have helped` : k >= 1 && acted ? (S.ate ? `All ${N} shown the door. It cost ${S.ate} dinner${S.ate === 1 ? "" : "s"}` : `All ${N} shown the door, and not a crumb gone`) : acted ? `${S.n} thrown out. The others left when they were full: ${S.ate} dinners` : `Nobody said boo. They ate ${S.ate} dinners${S.bit ? `, and bit ${S.bit === 1 ? "an ankle" : S.bit + " ankles"}` : ""}`); } }, "geese");
    } else {
      const S = this.hold("stars", 0, hard, { ...base, n: 0, hit: 0, shot: 0 }), N = 6 + hard * 2, want = 4 + hard, gap = TPS * (8 - hard);
      this.add({ who: "TROUBLE", folk: -1, title: ["Falling stars", "More falling stars", "A shower of stars", "THE SKY IS FALLING"][hard], text: `They are coming down on the village! Swat them out of the sky: click on a falling star with the HAND before it lands. ${["Four", "Five", "Six", "Seven"][hard]} will do.${hard ? " The BIG ones need two swats." : ""}`, hint: "Look towards the hills: they come in slowly. A red ring shows where each one will land.", stars: 3, need: want, trouble: true, tool: "hand", where: () => { const m = v.meteors.find(q => !q.hit); return m ? [m.x, m.y + 3, m.z] : null; }, frame: () => [vx, 28, vz, 118, 0.6],
        check: q => { const w = find("stars"); if (!w) return; if (q) { if (q.k === "swat") { S.hit++; if (S.hit < want) w.have = S.hit; else this.over(w, S.h0, S.d0, S.t0, ["hand"], `${["Four", "Five", "Six", "Seven"][hard]} out of the sky, and nobody singed`); } return; } this.sofar(w, S.h0, S.d0, 3, S.n ? `${N - S.n} still to come.` : "The first is on its way."); const k = Math.floor((v.tick - S.t0 - S.warn * 0.6) / gap); if (k >= 0 && S.n < N && k >= S.n) { S.n++; /* (every third one has picked out a roof) */ /* (the very first time, the first few are for getting your eye in) */ const L = S.n % 3 === (hard ? 1 : 0) ? v.sites.filter(q => q.beds && q.once) : [], T0 = L.length ? pick(L) : null, a = Math.random() * 6.28, r = T0 ? Math.random() * 3 : !hard && S.n < 3 ? 18 + Math.random() * 10 : 6 + Math.random() * 24, [X0, Z0] = T0 ? [T0.x + T0.w / 2, T0.z + T0.d / 2] : [vx, vz]; v.star(clamp(X0 + Math.cos(a) * r, 8, W - 9), clamp(Z0 + Math.sin(a) * r, 8, D - 9), 2.5, hard && S.n % 3 === 2 ? 2 : 1); } /* every third one is the lookout's */ { const T = this.lookout; if (T && S.n && S.n % 3 === 0 && S.shot < S.n) { const m = v.meteors.find(m => !m.hit && m.y < 78); if (m) { S.shot = S.n; m.hit = true; const a = Math.atan2(m.x - vx, m.z - vz); m.vx = Math.sin(a) * 2; m.vz = Math.cos(a) * 2; m.vy = 1; v.cue("firework", m.x, m.y, m.z, 1); v.tell("the lookout got one!", "good"); v.note("swat", m.x, m.y, m.z); } } } if (S.n >= N && !v.meteors.length) this.over(w, S.h0, S.d0, S.t0, S.hit ? ["hand", ...WET] : WET, `${S.hit} swatted, and the rest missed the roofs`, S.hit * 2 >= want ? 2 : 1); } }, "stars");
    }
  }
  private calm = 0;
  /* ---- what is on its way ---- */
  /* how many of the things that help were in place when it started, and whether it was sent for */
  set = 0; early = false; side = 0; private sideN = -1; private lineT = -1e9; private line_: Line | null = null; private lineK = -1; private helpT = -1e9; private help_: Help[] = [];
  /* where the hill opens up: always on the village side */
  private hole(): [number, number] { const v = this.v, [vx, vz] = v.land.village, [px, pz] = v.land.peak, a = Math.atan2(vx - px, vz - pz); let x = px, z = pz; for (let r = 10; r < 30; r++) { const X = Math.round(px + Math.sin(a) * r), Z = Math.round(pz + Math.cos(a) * r); if (v.w.ground(X, Z) < 36) break; x = X; z = Z; } return [x, z]; }
  coming(): { kind: number; secs: number; can: boolean } | null {
    const v = this.v; if (this.sandbox || this.lost || !this.past("fire") || v.folk.length < 5 || this.open.some(w => w.trouble && !w.done)) return null; const left = v.seasonLeft, wid = "winter" + Math.floor(v.year / YEAR), t = this.troubleT / TPS;
    const cold = () => { const n = v.sites.filter(s => s.beds && s.once && s.done).length > 2 ? Math.floor(v.year / YEAR) % 3 : 0; return [7, 8, 9][n]; };
    if (v.season === "winter") { if (!this.granted.includes(wid) && left > 88) return { kind: cold(), secs: Math.max(0, left - 150), can: false }; const k = this.which(this.troubles); return { kind: k, secs: this.dark(k, Math.max(t, left)), can: false }; }
    const free = v.season === "summer" ? left + 80 : v.season === "autumn" ? left - 100 : 1e9; if (t >= free) return { kind: cold(), secs: (v.season === "summer" ? left + 180 : left) + 30, can: false };
    const kind = this.which(this.troubles); return { kind, secs: this.dark(kind, t), can: kind !== 6 && t > 6 && !v.sites.some(s => s.ruin) && !v.sad };
  }
  /* (some of them are only up at night) */
  private dark(k: number, t: number) { if (k !== 6) return t; const v = this.v, h = (v.hour + (t * TPS) / DAY) % 1; return t + (h > 0.83 && h < 0.95 ? 0 : ((0.83 - h + 1) % 1) * DAY / TPS); }
  bring() { const c = this.coming(); if (!c?.can) return false; this.early = true; this.troubleT = 1; return true; }
  private lineA = -1;
  /* how the wall is getting on */
  line(kind: number): Line | null {
    const v = this.v; if (kind === this.lineK && v.tick - this.lineT < 25 && this.lineA === this.acts.length) return this.line_; this.lineA = this.acts.length; this.lineK = kind; this.lineT = v.tick; const [vx, vz] = v.land.village, [px, pz] = v.land.peak;
    if (kind === 5 && this.sideN !== this.troubles) { this.sideN = this.troubles; this.side = grassy(v); }
    return (this.line_ = kind === 3 ? across(v, this.hole(), 8, 4, 22, 11) : kind === 5 ? round(v, this.side, 0.42, 9, 14, 38, 24, true) : kind === 9 ? round(v, Math.atan2(pz - vz, px - vx), 0.9, 12, 14, 40, 22, false) : kind === 7 ? { n: this.shelter(), of: 16, need: this.breeze, gaps: this.gaps } : null);
  }
  helps(kind: number): Help[] { if (this.v.tick - this.helpT < 25 && this.help_.length && this.lineK === kind && this.lineA === this.acts.length) return this.help_; this.helpT = this.v.tick; return (this.help_ = helps(this.v, kind, this.line(kind), Math.min(3, (this.troubles < 4 ? 0 : 1 + Math.floor((this.troubles - 4) / 5)) + (this.won ? 1 : 0)))); }
  private get guards() { return this.v.folk.filter(f => f.trade === "guard" && !f.dead && f.mode === "ground"); }
  private get lookout() { return this.v.sites.find(s => s.kind === "tower" && s.once && s.done); }
  /* the first five come one after another, to be got to know. after that there are more kinds of them, and no kind comes round again until the others have had a go */
  private kinds: number[] = [];
  private which(n: number) { const L = LOOKS[this.v.look] ?? LOOKS[0]; if (n < 5) return L.first[n]; if (!this.kinds.length || this.v.tick < 0) this.kinds = L.round.slice(); return this.kinds[(n - 5) % this.kinds.length]; }
  private fire(hard: number) {
    const v = this.v, [vx, vz] = v.land.village, n = 4 + hard, pace = 44 - hard * 5, A = ["water", "rain", "dig", "stone", "sand", "ice", "snow", "glass", "spring", "build"]; const S = this.hold("blaze", 5, hard, { t0: v.tick, d0: v.deaths, h0: this.houses(), late: v.tick + TPS * 7, p0: this.back ? [vx, vz] : startBlaze(v, n, (this.line(5), this.side), hard ? 2 : 0) }), go = () => { const l = v.blaze.filter(b => !b.out); return l.length ? l.reduce((a, b) => (Math.hypot(b.x - vx, b.z - vz) < Math.hypot(a.x - vx, a.z - vz) ? b : a)) : null; };
    this.add({ who: "TROUBLE", folk: -1, title: ["Something smells of smoke", "The grass is on fire", "The whole hillside is on fire", "EVERYTHING IS ON FIRE"][hard], text: `Somebody dropped a pipe. ${n} fires are coming through the grass, straight for the houses. RAIN or WATER in front of each will stop it.${hard ? " There is a WIND behind it: it jumps ditches, but not walls." : ""}`, hint: "A RAIN cloud stops several at once. Or take away what they eat: a ditch two wide, right across the way, with the spade.", stars: 3, need: n, trouble: true, tool: this.unlocked.has("rain") ? "rain" : "water", where: () => { const b = go(); return b ? [b.x, v.w.ground(b.x | 0, b.z | 0) + 8, b.z] : null; }, frame: () => { const b = go() ?? { x: S.p0[0], z: S.p0[1] }; return [(b.x * 2 + vx) / 3, 25, (b.z * 2 + vz) / 3, 84, 0.72]; },
      check: q => { const w = this.open.find(o => o.id === "blaze"); if (q || !w || w.done || w.verdict) return; if (v.tick > S.late) stepBlaze(v, pace); const left = v.blaze.filter(b => !b.out).length; w.have = Math.min(n - 1, v.blaze.filter(b => b.out && !b.hit).length); this.sofar(w, S.h0, S.d0, 3, left ? `${left} still coming.` : ""); if (!left || v.tick - S.t0 > TPS * 170) { this.over(w, S.h0, S.d0, S.t0, A, "It never got as far as the first doorstep"); v.blaze = []; } } }, "blaze");
  }
  private haunt(hard: number) {
    const v = this.v, [vx, vz] = v.land.village, n = 4 + hard * 2, A = ["match", "lamp", "firework", "lightning", "lava", "gunpowder", "thermite"]; const S = this.hold("spooks", 6, hard, { t0: v.tick, boo: 0, rest: 0, torch: false, p0: this.back ? [vx, vz] : raiseSpooks(v, n, hard) }), lit = (x: number, z: number) => this.near(x, z, 9, 0.7, ...A), go = () => { const l = v.spooks.filter(s => !s.gone); return l.length ? l.reduce((a, b) => (Math.hypot(b.x - vx, b.z - vz) < Math.hypot(a.x - vx, a.z - vz) ? b : a)) : null; };
    this.add({ who: "TROUBLE", folk: -1, title: ["A visit from the lake", "They came up the garden path", "The night shift", "THE LAKE IS EMPTY"][hard], text: `${n} ghosts, and they want to say BOO to everybody in bed. They can't stand the light: hold a MATCH right up to each one until it fades.${hard ? " Those in NIGHTCAPS blow lanterns out: see to them yourself." : ""}`, hint: "Keep the button down and follow it. LANTERNS by the doors do it by themselves, and so do FIREWORKS.", stars: 3, need: n, trouble: true, tool: "match", where: () => { const s = go(); return s ? [s.x, s.y + 7, s.z] : null; }, frame: () => { const s = go() ?? { x: S.p0[0], z: S.p0[1] }; return [(s.x * 2 + vx) / 3, 25, (s.z * 2 + vz) / 3, 78, 0.7]; },
      check: q => { const w = this.open.find(o => o.id === "spooks"); if (!w || w.done || w.verdict) return; if (q) { if (q.k === "boo") S.boo++; else if (q.k === "rest") S.rest++; return; } if (v.tick - S.t0 > TPS * 3) stepSpooks(v, lit); if (!S.torch && v.tick - S.t0 > TPS * 20 && this.guards.length) { S.torch = true; const s = go(), g = this.guards[0]; if (s) { s.gone = 1; v.cue("ghost", s.x, s.y, s.z); v.say(g, "HALT!", true); v.tell(`${g.name} saw one off with a torch`, "good"); v.note("rest", s.x, s.y, s.z); } } const left = v.spooks.filter(s => !s.gone).length, late = v.tick - S.t0 > TPS * 95; w.have = Math.min(n - 1, n - left); w.stars = Math.max(1, 3 - (S.boo > 0 ? 1 : 0) - (S.boo > 3 ? 1 : 0)); w.status = `${left} still about. ${S.boo ? `${S.boo} rude awakening${S.boo === 1 ? "" : "s"}.` : "Nobody has woken up yet."}`; if (left && !late) return;
        const acted = this.acts.some(a => a.t > S.t0 && A.includes(a.k)) || S.rest > 0 && v.count("lamp") > 0; for (const s of v.spooks) s.gone ||= 1; const k = S.rest / n; this.judge(w, !acted ? 0 : k >= 1 ? w.stars : k >= 0.5 ? Math.min(2, w.stars) : k > 0.2 ? 1 : 0, !acted ? S.boo ? `Nobody left a light on. ${S.boo} rude awakening${S.boo === 1 ? "" : "s"}` : "Nobody left a light on. They slept through it, which is more than they deserved" : k >= 1 ? (S.boo ? `All ${n} back in the lake. ${S.boo} rude awakening${S.boo === 1 ? "" : "s"}` : `All ${n} back in the lake, and nobody even woke up`) : `${S.rest} of ${n} seen off. The sun did the rest`); } }, "spooks");
  }
  /* what the hand has put up lately: if it is big enough, and nobody is still at it, it gets a name */
  private eyeT = 0; private sizes = new Map<string, number>();
  private inspect(made: Action[]) {
    // A stamp has a finite list of pieces. Inspect each once after the
    // building pause, allowing a few small or vanished pieces per visit.
    let remaining = 16;
    for (const { stamp } of made) {
      while (stamp?.starts.length) {
        if (!remaining--) return null;
        const s = surveyAt(this.v, stamp.starts[0]);
        if (!s) { stamp.starts.shift(); continue; }
        // Copies can join, or a link can melt before inspection. Retire
        // only the blocks that are part of the building we just found.
        for (const { stamp: other } of made) if (other?.starts.length) {
          other.starts = other.starts.map(part => part.some(i => s.blocks.has(i))
            ? part.filter(i => !s.blocks.has(i)) : part).filter(part => part.length);
        }
        return s;
      }
    }
    const brush = made.find(a => !a.stamp);
    return brush ? survey(this.v, brush.x, brush.z) : null;
  }
  private admire() {
    const v = this.v;
    /* what has been knocked down is no longer much of a view */
    if (v.tick % 450 === 0 && v.follies.length) {
      const q = v.follies[Math.floor(v.tick / 450) % v.follies.length];
      if (!stillStanding(v, q)) {
        v.follies = v.follies.filter(o => o !== q);
        v.tell(`there is not much left of ${q.name}`, "bad");
      }
    }
    if (v.tick % 60 || this.sandbox && this.eyeT > 40) return;
    const made = this.acts.filter(a => v.tick - a.t < TPS * 90 && ["wood", "stone", "glass", "ice"].includes(a.k));
    if (!made.length) return;
    const latest = Math.max(...made.map(a => a.t));
    if (v.tick - latest <= TPS * 5) return;
    // Check recent stamps once each, even if the player went on building.
    // For ordinary brush work keep looking at the last stroke as before.
    const result = this.inspect(made.filter(a => a.stamp || a.t === latest));
    if (!result || result.n < FOLLY_SIZE) return;
    const { blocks, ...s } = result;
    const by = (r: number) => (q: { x: number; z: number; w: number; d: number }) =>
      s.x < q.x + q.w + r && s.x + s.w > q.x - r && s.z < q.z + q.d + r && s.z + s.d > q.z - r;
    // A hall and a tower can stand over the same plot. A shared block
    // identifies an extension. Only older structures lack these anchors.
    const joined = v.follies.filter(q => q.anchors?.some(i => blocks.has(i)));
    const old = joined.find(q => q.kind === s.kind) ?? joined[0] ??
      v.follies.find(q => !q.anchors && by(3)(q) && s.y < q.y + q.h && s.y + s.h > q.y);
    // Linking two named structures leaves one building. Keep its visits
    // and prefer a name of the same kind to avoid a second growth reward.
    if (old && joined.length > 1) {
      old.picnics = joined.reduce((sum, q) => sum + q.picnics, 0);
      v.follies = v.follies.filter(q => q === old || !joined.includes(q));
    }
    /* another length of the same fence, a gap further on, is still the same fence */
    const wall = s.kind === "wall" && (!old || old.kind === "wall")
      ? old ?? v.follies.find(q => q.kind === "wall" && by(14)(q) && s.y < q.y + q.h && s.y + s.h > q.y) : null;
    if (wall) {
      const x = Math.min(wall.x, s.x), y = Math.min(wall.y, s.y), z = Math.min(wall.z, s.z);
      wall.w = Math.max(wall.x + wall.w, s.x + s.w) - x;
      wall.d = Math.max(wall.z + wall.d, s.z + s.d) - z;
      wall.h = Math.max(wall.y + wall.h, s.y + s.h) - y;
      wall.x = x; wall.y = y; wall.z = z;
      if (s.n >= wall.n) { wall.n = s.n; wall.anchors = s.anchors; }
      return;
    }
    // A changed structure keeps its name.
    if (old) { if (s.n > old.n * 1.4 && s.kind !== old.kind) { v.tell(`${old.name} is getting bigger. It is ${WHAT[s.kind]} now`, "good"); if (!v.follies.some(q => q.kind === s.kind)) this.star(1, s.x, s.y + s.h, s.z); old.kind = s.kind; } Object.assign(old, { x: s.x, y: s.y, z: s.z, w: s.w, d: s.d, h: s.h, n: s.n, anchors: s.anchors }); return; }
    if (v.follies.length >= FOLLY_LIMIT) return; const f = v.folk.filter(q => !v.follies.some(o => o.name.startsWith(q.name[0] + q.name.slice(1).toLowerCase()))); const who = (f.length ? pick(f) : pick(v.folk))?.name ?? "NOBODY", name = `${who[0] + who.slice(1).toLowerCase()}'s ${pick(CALLED[s.kind])}`, first = !v.follies.some(q => q.kind === s.kind);
    v.follies.push({ ...s, name, picnics: 0, t: v.tick }); this.eyeT++; this.bag.push({ k: "folly", s: name, n: first ? 1 : 0 }); if (first) this.star(1, s.x + s.w / 2, s.y + s.h + 3, s.z + s.d / 2); this.tale(`they have named something: ${name}`, "good"); v.note("folly", s.x + s.w / 2, s.y + s.h, s.z + s.d / 2, s.n, undefined, s.kind); for (const q of v.folk) q.joy = Math.min(100, q.joy + 10);
  }
  /* why it is not coming up: there is always a reason, and somebody ought to say so */
  private sowing(): Wish["check"] {
    const v = this.v; let hint = 0; return (n, w) => {
      if (n?.k === "tree" && this.mine(n)) { w.have++; w.status = undefined; hint = 0; return; }
      if (n?.k === "nogrow" && this.near(n.x, n.z, 11, 420, "seed")) { w.status = n.s === "near" ? "Only flowers: too close to another tree. Try more open ground." : n.s === "roof" ? "Only flowers: no sky above it. Try open ground." : "Only flowers: too near the edge of the valley."; hint = v.tick + TPS * 12; return; }
      if (n || v.tick % 20 || v.tick < hint) return; const t = v.tick - TPS * 45, last = (k: RegExp) => this.acts.filter(a => k.test(a.k)).reduce((a, b) => Math.max(a, b.t), -1e9), s = last(/^seed$/), wet = last(/^(water|rain|spring)$/);
      w.status = v.w.warmth < -0.35 ? "Nothing comes up in winter. Wait for spring." : s > t && wet < s ? "The seeds are down. Now a splash of WATER on them, or RAIN." : s > t ? "Coming along..." : undefined;
    };
  }
  /* the third sort: somebody up on the hill has started something */
  private rolling(wid: string) {
    const fresh = !this.back; if (fresh) this.set = this.helps(9).filter(h => h.ok).length;
    const v = this.v, S = this.hold(wid, 9, Math.min(3, Math.floor(v.year / YEAR / 3)), { d0: v.deaths, t0: v.tick, h0: this.houses(), n: 0, stop: 0, hit: 0, shot: 0, kick: false }), hard = this.live!.hard, N = 5 + hard * 2, gap = TPS * (9 - hard), A = ["hand", "match", "wood", "stone", "glass", "ice", "dig", "lava", "build", "thermite", "gunpowder", "lightning"]; if (fresh) this.count0(); const [vx, vz] = v.land.village, go = () => (v.balls.length ? v.balls.reduce((a, b) => (Math.hypot(b.x - vx, b.z - vz) < Math.hypot(a.x - vx, a.z - vz) ? b : a)) : null); if (fresh) { v.note("disaster"); v.cue("bell", vx, 30, vz, 1); } const p = v.land.peak;
    this.add({ who: "TROUBLE", folk: -1, title: ["Somebody threw a snowball", "Rather a lot of snowballs", "The hill is throwing things", "ALL OF THE SNOW"][hard], text: `${N} snowballs are rolling down on the houses. Click each one twice with the HAND.${hard ? " The dark ones have a ROCK in them, and go through the first wall they meet." : ""}`, hint: "A wall three high, a deep ditch or a fire stops them too.", stars: 3, need: N, trouble: true, tool: "hand", where: () => { const b = go(); return b ? [b.x, b.y + b.r + 3, b.z] : null; }, frame: () => { const b = go() ?? { x: p[0], z: p[1] }; return [(b.x + vx) / 2, 25, (b.z + vz) / 2, 92, 0.75]; },
      check: q => { const w = this.open.find(o => o.id === wid); if (!w || w.done || w.verdict) return; if (q) { if (q.k === "burst") S.stop++; else if (q.k === "crushed") S.hit++; return; } const t = v.tick - S.t0; if (S.n < N && t > TPS * 5 + S.n * gap) rollBall(v, S.n++, hard > 0 && S.n % 3 === 0); stepBalls(v); { const near = v.balls.filter(b => b.t > 60), T = this.lookout, G = this.guards[0], b = near[0]; if (b && T && Math.floor(S.n / 4) > S.shot) { S.shot++; burst(v, b, "hand"); v.tell("the lookout got one!", "good"); } else if (b && G && !S.kick && S.n > 1) { S.kick = true; burst(v, b, "hand"); v.say(G, "HAH!", true); v.tell(`${G.name} kicked one to pieces`, "good"); } } w.have = Math.min(N - 1, S.stop); this.sofar(w, S.h0, S.d0, 3, `${N - S.stop - S.hit} still to come.`); if (S.n >= N && !v.balls.length || t > TPS * 170) { v.balls = []; this.over(w, S.h0, S.d0, S.t0, A, `All ${N} stopped, and there is snow for everybody`); } } }, wid);
  }
  /* the other sort of winter: so much of it that nobody can open the door */
  private drift(s: { door: [number, number, number]; x: number; z: number; w: number; d: number }, put: boolean, away = false) {
    const v = this.v, w = v.w, [dx, dy, dz] = s.door, ox = Math.sign(dx - (s.x + (s.w - 1) / 2)) * (Math.abs(dx - (s.x + (s.w - 1) / 2)) / s.w > Math.abs(dz - (s.z + (s.d - 1) / 2)) / s.d ? 1 : 0), oz = ox ? 0 : Math.sign(dz - (s.z + (s.d - 1) / 2)), high = put && lampBy(v, dx, dy - 1, dz) ? 3 : 6; let n = 0;
    for (let q = -3; q <= 3; q++) for (let p = -3; p <= 3; p++) for (let y = -1; y < 6; y++) { const X = dx + ox * 2 + p, Z = dz + oz * 2 + q, Y = dy + y; if (!w.inside(X, Y, Z)) continue; const c = w.get(X, Y, Z); if (put && c === M.EMPTY && y >= 0 && y < high - Math.hypot(p, q) * 0.8) { w.set(X, Y, Z, M.SNOW); n++; } else if (!put && c === M.SNOW) { n++; if (away) w.set(X, Y, Z, M.EMPTY); } }
    return n;
  }
  private snowedIn(wid: string) {
    const fresh = !this.back; if (fresh) this.set = this.helps(8).filter(h => h.ok).length;
    const v = this.v, S = this.hold(wid, 8, 0, { d0: v.deaths, t0: v.tick, ids: v.sites.filter(s => s.beds && s.once && s.done).slice(0, 5).map(s => s.id), down: false, n: 0, dug: 0 }), L = v.sites.filter(s => S.ids.includes(s.id)), need = S.ids.length, limit = TPS * 100; if (fresh) this.count0(); const [vx, vz] = v.land.village;
    if (fresh) { for (const s of L) { v.shut.set(s.id, 0); v.cloud(s.door[0], s.door[2], "snow", TPS * 12); } for (const f of v.folk) if (f.home && v.shut.has(f.home.id) && f.mode === "ground") v.drop(f);
    v.note("disaster"); v.cue("bell", vx, 30, vz, 1); }
    this.add({ who: "TROUBLE", folk: -1, title: "Snowed in", text: "It came down all at once, and nobody can open the door. Clear the snow away at every striped POST.", hint: "DIG it away: the spade goes round the houses. Or scoop it up with the HAND. A bigger brush is quicker.", stars: 3, need, trouble: true, tool: "dig", where: () => { const s = v.sites.find(q => v.shut.has(q.id)); return s ? [s.door[0] + 0.5, s.y + 9, s.door[2] + 0.5] : null; }, more: () => S.down ? v.sites.filter(q => v.shut.has(q.id)).slice(1).map(s => [s.door[0] + 0.5, s.y + 9, s.door[2] + 0.5] as [number, number, number]) : [], frame: () => { const s = v.sites.find(q => v.shut.has(q.id)); return s ? [s.door[0], s.y + 3, s.door[2], 72, 0.8] : [vx, 24, vz, 80, 0.75]; }, posts: () => !S.down ? [] : L.filter(q => v.shut.has(q.id)).map(s => { const [x, , z] = s.door; return [x + 0.5, v.w.top(x, z) + 1, z + 0.5]; }),
      check: q => { const w = this.open.find(o => o.id === wid); if (q || !w || w.done || w.verdict) return; const t = v.tick - S.t0;
        if (!S.down && t > TPS * 6) { S.down = true; for (const s of L) if (v.sites.includes(s)) { this.drift(s, true); v.cue("thud", s.door[0], s.y + 3, s.door[2], 3); } v.shake = Math.max(v.shake, 0.8); }
        if (S.down && t > TPS * 9 && t % 6 === 0) for (const s of L) { const k = v.shut.get(s.id); if (k === undefined) continue; if (!v.sites.includes(s)) { v.shut.delete(s.id); continue; } const c = this.drift(s, false); if (!k) { v.shut.set(s.id, Math.max(12, c)); continue; } if (c < k * 0.35) { v.shut.delete(s.id); S.n++; w.have = Math.min(need - 1, S.n); v.cue("fanfare", s.door[0], s.y + 5, s.door[2], 1); v.tell(`${s.name} is open again`, "good"); } }
        if (S.down && t > TPS * (16 + S.dug * 16) && S.dug < this.guards.length) { const s = L.find(q => v.shut.has(q.id)), g = this.guards[S.dug++]; if (s && g) { this.drift(s, false, true); v.say(g, "coming through!", true); v.tell(`${g.name} is digging at ${s.name}`, "good"); } }
        const left = Math.max(0, Math.ceil((limit - t) / TPS)), k = S.n / need; w.stars = 3; w.status = S.down ? `${v.shut.size} door${v.shut.size === 1 ? "" : "s"} still shut. ${left} seconds before they freeze.` : "Here it comes. Everybody is running home.";
        if (S.down && !v.shut.size || t > limit) { const shut = v.shut.size, dead = v.deaths - S.d0; v.shut.clear(); for (const id of this.before.keys()) this.see({ id }); const T = this.tally(0, S.d0); this.judge(w, Math.max(0, (k >= 1 ? 3 : k >= 0.65 ? 2 : k >= 0.3 ? 1 : 0) - (dead && k >= 0.65 ? 1 : 0) - T.lost), k >= 1 && T.lost ? `Every door open, but it cost ${T.list}` : k >= 1 ? "Every door open, and hot soup for everybody" : S.n ? `${S.n} of ${need} dug out. The others climbed out of a window, blue in the face` : `Nobody came. ${shut === 1 ? "One family" : shut + " families"} spent the night in the dark`); }
      } }, wid);
  }
}
