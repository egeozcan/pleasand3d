/* what there is to do up here: wishes from below, things to discover, stars for both, and what the stars unlock.
   also the troubles: a storm, a grumbling hill, a hard winter, something falling out of the sky. */
import type { Folk, Valley } from "./valley.ts";
import { TPS, YEAR } from "./valley.ts";
import { at, W, D } from "../sim/world.ts";
import { FLOOR, M } from "../sim/mats.ts";
import { clamp, irnd, pick, rnd } from "../sim/util.ts";
import { LAKE_Y } from "../sim/gen.ts";
import { PERKS, type PerkId } from "./perks.ts";
import { waits } from "./tasks.ts";
import type { SiteKind } from "./plans.ts";
import type { IdeaId } from "./ideas.ts";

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
  verdict?: string; failed?: boolean; luck?: boolean; status?: string; frame?: () => [number, number, number, number, number] | null;
}
type Maker = { id: string; ready: () => boolean; make: () => Partial<Wish> & Pick<Wish, "title" | "text" | "hint" | "need" | "check"> };

export class Wishes {
  v: Valley; stars = 0; open: Wish[] = []; granted: string[] = []; found = new Set<string>(); unlocked = new Set<ToolId>(); fresh = new Set<ToolId>();
  sandbox = false; won = false; bag: { k: "star" | "tool" | "found" | "wish" | "trouble" | "win" | "level" | "newwish" | "paces" | "verdict" | "gain" | "year" | "gift" | "feather" | "heart" | "lost" | "minus"; s: string; n?: number; x?: number; y?: number; z?: number }[] = [];
  looked = 0; turned = 0; zoomed = 0; cool = TPS * 2; troubleT = TPS * 60 * 6; troubles = 0; level = 0; winterDeaths = 0;
  private makers: Maker[]; private gold1 = -1; private record = 0;
  /* the first ten tools have a number each, and keep it. the rest live in the bag */
  bar: ToolId[] = ["hand", "dig", "sand", "water", "seed", "match", "wood", "stone", "rain", "honey"]; spare: ToolId[] = [];
  /* what the hand has been up to lately, and where: only what comes of that earns a star */
  acts: { k: string; x: number; z: number; t: number }[] = [];
  act(k: string, x: number, z: number) {
    const a = this.acts, t = this.v.tick; for (let q = a.length - 1; q >= 0 && q > a.length - 6; q--) if (a[q].k === k && Math.hypot(a[q].x - x, a[q].z - z) < 5) { a[q].t = t; return; }
    a.push({ k, x, z, t }); if (a.length > 160) a.shift();
  }
  near(x: number, z: number, r: number, secs: number, ...kinds: string[]) { const t = this.v.tick - secs * TPS; return this.acts.some(a => a.t >= t && (!kinds.length || kinds.includes(a.k)) && Math.hypot(a.x - x, a.z - z) <= r); }
  mine(n: { k: string; f?: Folk; x: number; z: number }) {
    const { x, z, f } = n; if (this.sandbox) return true;
    if (f && ["landed", "chute", "space", "bounce", "swim"].includes(n.k)) return this.v.tick - (f.handT ?? -9999) < TPS * 25 || this.near(f.fromX, f.fromZ, 34, 25);
    switch (n.k) {
      case "honey": return this.near(x, z, 16, 400, "honey", "spring", "cloner"); case "bath": return this.near(x, z, 20, 400, "soap", "cloner"); case "tree": return this.near(x, z, 11, 420, "seed", "water", "rain", "spring", "cloner");
      case "duckling": return this.near(x, z, 24, 400, "seed", "cloner"); case "moss": return this.near(x, z, 26, 600, "moss", "water", "rain"); case "wheat": return this.near(x, z, 20, 100, "rain", "water", "spring"); case "meteor": return this.near(x, z, 40, 30, "meteor");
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
  gifts = 0; private offer: PerkId[] = []; private lucky = 0;
  choices() { const v = this.v, l = PERKS.filter(p => !v.perks.has(p.id) && (!p.ready || p.ready(v))).map(p => p.id); this.offer = this.offer.filter(p => l.includes(p)); while (this.offer.length < Math.min(3, l.length)) { const q = pick(l); if (!this.offer.includes(q)) this.offer.push(q); } return this.offer.map(id => PERKS.find(p => p.id === id)!); }
  private gift(why: string) { if (this.sandbox || !this.choices().length || this.gifts > 2) return; this.gifts++; this.bag.push({ k: "gift", s: why }); }
  take(id: PerkId) { const v = this.v, p = PERKS.find(q => q.id === id); if (!p || !this.gifts || v.perks.has(id)) return false; v.perks.add(id); if (id === "damp") v.w.damp = 0.5; this.gifts--; this.offer = []; this.star(0); v.tell(`from now on: ${p.name.toLowerCase()}`, "good"); this.tale(`the big hand chose ${p.name.toLowerCase()}`, "idea"); v.note("perk", 0, 0, 0, 1, undefined, id); return true; }

  /* three disasters without so much as a kind word in between, and they are off */
  lost = false;
  private loseHeart() { const v = this.v; v.hearts--; this.bag.push({ k: "heart", s: "-", n: v.hearts }); if (v.hearts > 0) return; this.lost = true; this.tale("they packed up and left", "bad"); this.bag.push({ k: "lost", s: "" }); }
  private takeHeart() { const v = this.v; if (v.hearts >= 3) return; v.hearts++; this.bag.push({ k: "heart", s: "+", n: v.hearts }); }
  star(n: number, x?: number, y?: number, z?: number) {
    this.stars += n; if (n > 0) this.bag.push({ k: "star", s: "", n, x, y, z }); else if (n < 0) this.bag.push({ k: "minus", s: "", n: -n }); if (!this.sandbox) this.v.room = Math.min(26, 6 + Math.floor(this.stars * 0.55));
    this.v.stars = this.stars;
  }
  /* new tools come one at a time, with long enough in between to try the last one, and not in the middle of an emergency */
  private gaveT = -9999;
  private give() {
    const u = this.next; if (!u || this.stars < u[1] || this.sandbox || this.open.some(w => w.trouble && !w.done) || this.v.tick - this.gaveT < TPS * (this.unlocked.size < 11 ? 14 : this.stars > u[1] + 4 ? 14 : 26)) return;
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
    const self = (id: string) => this.open.find(w => w.id === id);
    const L: Maker[] = [
      { id: "look", ready: () => true, make: () => ({ who: "FIRST THINGS FIRST", folk: -1, title: "Look around", text: "This is your valley. Drag with the right mouse button to turn it, and scroll to get closer.", hint: "WASD and Q, E work as well.", need: 100, where: () => null, check: () => { const w = self("look"); if (w) { const a = Math.min(1, this.turned / 0.7), b = Math.min(1, this.zoomed / 0.25); w.have = Math.floor(a * 50 + b * 50); w.status = a < 1 && b < 1 ? undefined : a < 1 ? "✓ closer. Now TURN it round a bit." : b < 1 ? "✓ turned. Now get CLOSER, or further away." : undefined; } } }) },
      { id: "fire", ready: () => this.granted.includes("look"), make: () => ({ title: "Light the campfire", text: "“Anybody got a light?” Take the MATCH and touch the logs in the middle of the village.", hint: "Pick the match from the bar at the bottom, then click the logs.", need: 1, tool: "match", where: () => { const h = v.hearth(); return [h.x + 3.5, h.y + 5, h.z + 3.5]; }, check: () => { const w = self("fire"); const h = v.hearth(); if (w && h.lit && this.near(h.x + 3, h.z + 3, 14, 40, "match", "lava", "lightning", "meteor", "gunpowder", "thermite")) w.have = 1; } }) },
      { id: "lift", ready: () => this.granted.includes("fire"), make: () => { const f = this.who()!; return { who: f?.name, folk: f?.id, title: "The view from up there", text: `“I'd like to see my house from the sky.” Pick ${f?.name ?? "somebody"} up with the HAND, and lift.`, hint: "Hold the mouse button down on them, move the mouse up, and let go when you like. They bounce.", need: 1, tool: "hand" as ToolId, check: n => { if (n && n.k === "lifted" && n.f?.id === self("lift")?.folk && n.n > 9) self("lift")!.have = 1; } }; } },
      { id: "plot", ready: () => this.granted.includes("lift"), make: () => { const f = v.folk.find(q => !q.home && !v.sites.some(s => s.owner === q.name)) ?? v.folk.find(q => !q.home) ?? this.who()!; return { who: f?.name, folk: f?.id, title: "Somewhere to live", text: `“I've been sleeping under a duck.” Press BUILD, choose a house, and pick a good spot for ${f?.name ?? "them"}. They do the rest.`, hint: "Flat ground near the trees saves them a walk. T turns the house round.", need: 1, stars: 1, where: () => [vx, v.w.ground(vx, vz) + 8, vz + 10], check: n => { const w = self("plot"); if (w && n?.k === "ordered" && n.s?.includes("house")) { w.have = 1; /* and it is theirs, not the next one's in the queue */ const s = v.sites.filter(q => q.ordered && q.beds && !q.once).at(-1); if (s && !v.sites.some(q => q !== s && q.owner === w.who)) { s.owner = w.who; s.name = w.who[0] + w.who.slice(1).toLowerCase() + "'s house"; } } } }; } },
      { id: "pond", ready: () => this.granted.includes("fire"), make: () => ({ who: "THREE DUCKS", folk: -1, title: "The duck pond is dry", text: "“Quack.” (The big lake is full of fish, and fish are rude.) Pour WATER into the small sandy hollow by the village.", hint: "Hold the button down over the hollow. A bigger brush pours faster.", need: 70, tool: "water", where: () => [v.pond[0], v.pond[1] + 5, v.pond[2]], check: () => { const w = self("pond"); if (!w || v.tick % 10) return; const n = this.wetIn(v.pond[0], v.pond[1], v.pond[2], 7); if (this.pond0 < 0) this.pond0 = 0; /* rain counts, so that the card says what the eye sees, but rain alone is nobody's doing */ const mine = this.near(v.pond[0], v.pond[2], 18, 900, "water", "rain", "spring", "ice", "snow"); w.have = clamp(n, 0, mine ? 70 : 55); } }) },
      { id: "trees", ready: () => this.granted.includes("pond"), make: () => ({ title: "Somewhere to sit", text: "“It could do with some shade.” Scatter SEEDS on open ground, then water them. Grow three trees.", hint: "Seeds need a little gap from other trees, and just a splash of water.", need: 3, stars: 2, tool: "seed", check: this.sowing() }) },
      { id: "island", ready: () => this.granted.includes("lift"), make: () => { const f = this.who()!; if (f) f.islander = true; const [ix, iz] = v.land.island; return { who: f?.name, folk: f?.id, title: "The island", text: `${f?.name ?? "Somebody"} has always wanted a picnic on the island in the lake, but can't stand wet socks. Get them across.`, hint: "Build a WOOD bridge, heap up sand, or just throw them. There is no wrong way.", need: 1, stars: 2, tool: "wood" as ToolId, where: () => { const y = v.w.ground(ix, iz); return [ix + 0.5, y + 12, iz + 0.5]; }, check: () => { const w = self("island"); if (!w || v.tick % 12) return; let q = v.folk.find(p => p.id === w.folk); if (!q) { q = this.who(); if (q) { w.folk = q.id; w.who = q.name; q.islander = true; } return; } q.islander = true; const d = Math.hypot(q.x - ix, q.z - iz); if (d < 8 && q.mode === "ground" && q.y > LAKE_Y && (v.tick - (q.handT ?? -9999) < TPS * 90 || q.job === "cross" || v.tick - this.crossT < TPS * 60)) { w.have = 1; q.joy = 100; w.verdict = v.tick - (q.handT ?? -9999) < TPS * 90 ? `${q.name} landed on the island` : `${q.name} walked over, with dry socks`; } else if (v.tick % 60 === 0 && q.mode === "ground" && !q.stun) this.across(q, ix, iz, d < 18 && v.tick - (q.handT ?? -9999) < TPS * 90); } }; } },
      { id: "goat", ready: () => this.granted.includes("trees") || this.granted.includes("island"), make: () => { const f = this.who()!; return { who: f?.name, folk: f?.id, title: "Anyone seen my goat?", text: "“I miss my goat.” It is up on the tall rock at the back of the valley. Nobody knows how. Bring it home.", hint: "Pick the goat up with the HAND and carry it (or lob it) to the campfire.", need: 1, stars: 2, tool: "hand" as ToolId, where: () => [v.goat.x, v.goat.y + 6, v.goat.z], check: () => { const w = self("goat"); if (w && v.goat.home) w.have = 1; } }; } },
      { id: "houses", ready: () => this.granted.includes("trees"), make: () => ({ who: "THE VILLAGE", folk: -1, title: "A roof each", text: "BUILD houses until there are four with a roof on. A house is 45 wood or so, and two beds.", hint: "Short of wood? Click the logs in the top left corner, and everybody goes for wood first.", need: 4, stars: 2, where: () => null, check: () => { const w = self("houses"); if (w) w.have = Math.min(4, v.sites.filter(s => s.beds && s.once).length); } }) },
      { id: "fly", ready: () => this.stars >= 6, make: () => { const f = this.who()!; return { who: f?.name, folk: f?.id, title: "The long jump", text: `“Bet I could fly 60 paces.” Throw ${f?.name ?? "anybody"} (or anybody else) that far.`, hint: "Grab, swing the mouse, let go on the way up. The further the swing, the further they go.", need: 60, stars: 2, tool: "hand" as ToolId, check: n => { const w = self("fly"); if (w && n && n.k === "landed" && n.f && this.mine(n)) w.have = Math.max(w.have, Math.min(60, Math.round(n.n))); } }; } },
      { id: "gold", ready: () => this.unlocked.has("gunpowder"), make: () => (this.glint ??= this.vein(), { title: "Something glitters", text: "“There's gold in that mountain, my gran said.” And there it is, shining in the rock. DIG it out, or blast it with GUNPOWDER: two dozen lumps.", hint: "It is right under the arrow. DIG takes it straight to the village. Or pour a heap of gunpowder on it, and touch that with a match.", need: 24, stars: 2, tool: "dig", where: () => { const [x, z] = this.glint ?? this.vein(); return [x + 0.5, v.w.ground(x, z) + 4, z + 0.5]; }, check: n => { const w = self("gold"); if (n && n.k === "golddug" && w) { w.have = clamp(w.have + n.n, 0, 24); return; } if (w && v.tick % 40 === 0) { const g = this.goldOpen(); if (this.gold1 >= 0 && this.blasting()) w.have = Math.min(24, w.have + Math.max(0, g - this.gold1)); this.gold1 = g; } } }) },
      { id: "bounce", ready: () => this.unlocked.has("moss"), make: () => ({ title: "Boing", text: "“What does that green stuff do?” Paint a patch of SPRINGMOSS and drop people on it. Five good bounces.", hint: "The higher you let go, the higher they bounce. Every bounce counts.", need: 5, stars: 2, tool: "moss", check: on("bounce") }) },
      { id: "breakfast", ready: () => this.unlocked.has("honey"), make: () => ({ title: "Breakfast", text: "“Honey. HONEY. Is that too much to ask?” Spill some HONEY where they walk, and let three of them find it.", hint: "Around the campfire is a good place. A little goes a long way.", need: 3, tool: "honey", check: on("honey") }) },
      { id: "wheat", ready: () => v.sites.some(s => s.kind === "farm" && s.once) && this.unlocked.has("rain"), make: () => ({ title: "Rain, please", text: "“The wheat's gone thirsty.” Send a RAIN cloud over the field, and see 30 stalks ripen.", hint: "Rain and wet ground ripen wheat three times as fast.", need: 30, tool: "rain", where: () => { const s = v.sites.find(q => q.kind === "farm" && q.once); return s ? [s.x + s.w / 2, s.y + 7, s.z + s.d / 2] : null; }, check: on("wheat") }) },
      { id: "show", ready: () => this.unlocked.has("firework") && (v.hour > 0.72 || v.hour < 0.1), make: () => { const f = this.who()!; return { who: f?.name, folk: f?.id, title: "It's my birthday", text: `${f?.name ?? "Somebody"} is ${20 + irnd(50)} today. Five FIREWORKS over the village, please.`, hint: "One click, one rocket.", need: 5, stars: 2, tool: "firework" as ToolId, check: on("firework") }; } },
      { id: "window", ready: () => this.unlocked.has("lightning"), make: () => ({ title: "A window", text: "“I hear sand turns to GLASS if you hit it hard enough.” Make 25 panes out of sand.", hint: "Throw LIGHTNING at a beach. Lava does it too, slowly.", need: 25, stars: 2, tool: "lightning", check: n => { const w = self("window"); if (w && n?.k === "glass") w.have++; } }) },
      { id: "town", ready: () => this.granted.includes("houses"), make: () => ({ who: "THE VILLAGE", folk: -1, title: "Room for more", text: "Word gets round about a valley where wishes come true. The more stars you have, the more people come. Grow to sixteen.", hint: "They need a bed and something to eat as well: trees for wood, rain for wheat.", need: 16, stars: 3, where: () => null, check: () => { const w = self("town"); if (w) w.have = Math.min(16, v.folk.length); } }) },
      { id: "ideas", ready: () => this.granted.includes("houses"), make: () => ({ who: "THE VILLAGE", folk: -1, title: "Put ideas in their heads", text: "Well-fed folk think of things, but something has to happen first. Open the BOOK to see what would give them the next few.", hint: "Rubble gives them masonry. Fire gives them buckets. A swim gives them fishing.", need: 8, stars: 2, where: () => null, check: () => { const w = self("ideas"); if (w) w.have = Math.min(8, v.ideas.size); } }) },
      ...([
        ["market", "market", 11, null, "Somewhere to haggle", "“I've got eggs, she's got cheese, and we keep missing each other.” They want a MARKET. Where shall it go?", "A market makes everybody happier, and happy people have ideas nearly half as fast again.", 2],
        ["mill", "mill", 0, "milling", "Round and round", "“If the wind did the grinding, I could sit down.” They want a WINDMILL, and they want you to choose the spot.", "A windmill makes twice the bread out of the same wheat.", 2],
        ["tower1", "tower", 0, "watch", "Somebody ought to keep a lookout", "“Things keep falling on us, and we're always looking the other way.” They want a WATCHTOWER.", "With a watchtower there is nearly twice as long to get ready for trouble.", 2],
        ["hall", "hall", 16, "masonry", "There was a meeting", "It was about having somewhere to hold meetings. They want a TOWN HALL.", "A town hall makes room for four more people.", 3],
        ["duck1", "duck", 0, "goldwork", "Something enormous", "“It should be a duck,” said somebody, and it went very quiet. “A GOLDEN one.” Find a place for it.", "It takes gold, and a golden feather for every quarter: they come down when a trouble is seen off with two stars or more.", 2],
      ] as [string, SiteKind, number, IdeaId | null, string, string, string, number][]).map(([id, kind, pop, idea, title, text, hint, stars]): Maker => ({ id, ready: () => v.folk.length >= pop && (!idea || v.ideas.has(idea)) && !v.sad && v.sites.filter(s => s.beds && s.once).length >= 3 && !(v.sites.some(s => s.kind === kind)) && !this.open.some(w => /^(market|mill|tower1|hall|duck1)$/.test(w.id)), make: () => ({ who: "THE VILLAGE", folk: -1, title, text, hint, need: 100, stars, where: () => { const s = v.sites.find(q => q.kind === kind); return s ? [s.x + s.w / 2, s.y + s.h + 3, s.z + s.d / 2] : null; },
        check: () => { const w = self(id); if (!w || v.tick % 15) return; const s = v.sites.find(q => q.kind === kind); /* (the duck is a wish of its own once there is a place for it) */ w.have = !s ? 0 : s.once || kind === "duck" ? 100 : clamp(Math.round((s.built / s.cells.length) * 100), 1, 99); w.status = s && w.have < 100 ? "They are at it." : undefined; } }) })),
      { id: "duck", ready: () => v.sites.some(s => s.kind === "duck"), make: () => ({ who: "EVERYBODY", folk: -1, title: "THE GOLDEN DUCK", text: "They are building it at last. It takes a great deal of GOLD, and four GOLDEN FEATHERS: a quarter of the duck for each.", hint: "Gold lies in the mountain, the cave, the tall rock and deep down everywhere. A feather comes down whenever you see off a trouble with two stars or more.", need: 100, stars: 5, where: () => { const s = v.sites.find(q => q.kind === "duck"); return s ? [s.x + 6.5, s.y + 22, s.z + 6.5] : null; }, check: () => { const w = self("duck"), s = v.sites.find(q => q.kind === "duck"); if (w && s) { w.have = s.once ? 100 : Math.min(99, Math.round((s.built / s.cells.length) * 100)); w.status = s.once ? undefined : waits(v, s) ? `It wants another golden feather: ${v.feathers} of 4. See off a trouble.` : v.stock.gold < 3 ? "They are short of gold." : `Golden feathers: ${v.feathers} of 4.`; } } }) },
    ];
    /* what a village needs when it has given up */
    L.push({ id: "heart", ready: () => false, make: () => { let bangs = 0; return ({ who: "THE VILLAGE", folk: -1, title: "They have lost heart", text: "Nobody sings. Nobody builds, nobody has ideas, and nobody new comes. Cheer them up.", hint: "What helps most is a wish granted. A house finished or put right, a feast or a parcel does some good. Fireworks, a little, and not for long.", need: 3, stars: 1, where: () => null, check: (n: Parameters<Wish["check"]>[0], w: Wish) => { if (n) { const k = ({ granted: 1, feast: 1, goat: 1, built: n.s === "lamp" ? 0 : 0.5, repaired: 0.5, firework: 0.2, parcel: 0.5, born: 1 } as Record<string, number>)[n.k]; if (n.k === "firework" && ++bangs > 5) { w.status = "They have seen enough fireworks. They want something DONE."; return; } if (k) { w.have = Math.min(3, w.have + k); if (w.have < 3) w.status = w.have >= 2 ? "Somebody was heard whistling." : "That helped a bit."; } } v.sad = Math.max(0, Math.ceil(w.need - w.have)); } }); } });
    const seat = v.land.peak, tall = (f: Folk) => { let n = 0; const x = Math.floor(f.x), z = Math.floor(f.z); for (let y = Math.round(f.y) - 1; y > 0; y--) { const c = v.w.get(x, y, z); if (c !== M.PLANK && c !== M.BRICK && c !== M.GLASS && c !== M.ICE) break; n++; } return n; };
    /* and when the duck stands? then they get ideas above their station */
    const late = (id: string, m: () => Omit<ReturnType<Maker["make"]>, "who" | "folk">): Maker => ({ id, ready: () => this.won, make: () => ({ who: "THE VILLAGE", folk: -1, ...m() }) });
    L.push(
      late("unbeaten", () => ({ title: "Let them come", text: "“We have a golden duck now. We fear nothing.” See off three troubles in a row with three stars each.", hint: "They get bigger every time round. Stone houses, a watchtower and a tidy fire help.", need: 3, stars: 5, where: () => null, check: () => { const w = self("unbeaten"); if (w) w.have = Math.min(3, this.streak); } })),
      late("stonetown", () => ({ title: "Nothing left to burn", text: "Eight STONE houses. Thatch is pretty, but you have seen what it does.", hint: "Click an old house to take it down, and half of it comes back. DIG for stone, or tell them to.", need: 8, stars: 4, where: () => null, check: () => { const w = self("stonetown"); if (w && v.tick % 15 === 0) w.have = Math.min(8, v.sites.filter(q => q.kind === "stonehouse" && q.once).length); } })),
      late("skyline", () => ({ title: "Higher than the duck", text: "“It looks down on us. It LOOKS DOWN on us.” Build anything thirty high, and stand somebody on top.", hint: "Hold the button still with STONE or WOOD, and the stack grows.", need: 30, stars: 4, tool: "stone", where: () => null, check: () => { const w = self("skyline"); if (!w || v.tick % 10) return; for (const f of v.folk) if (f.mode === "ground") w.have = Math.max(w.have, Math.min(30, tall(f))); } })),
      late("full", () => ({ title: "Standing room only", text: "Twenty-six people, all with a bed. The valley doesn't get any fuller than that.", hint: "Beds first. Then food, or nobody stays.", need: 26, stars: 5, where: () => null, check: () => { const w = self("full"); if (w) w.have = Math.min(26, v.folk.filter(f => f.home).length); } })),
      late("flock", () => ({ title: "A golden age of ducks", text: "It started something. Hatch six DUCKLINGS.", hint: "Three seeds to a duck, and keep the seeds coming.", need: 6, stars: 3, tool: "seed", where: () => [v.pond[0], v.pond[1] + 5, v.pond[2]], check: on("duckling") })),
    );
    L.splice(L.findIndex(q => q.id === "duck"), 0,
      { id: "summit", ready: () => this.granted.includes("fly") || this.stars >= 14, make: () => { const f = this.who()!; return { who: f?.name, folk: f?.id, title: "On top of the world", text: `“Nobody has ever stood on top of the mountain.” Put ${f?.name ?? "somebody"} (or anybody) on the very top, and let them stand there.`, hint: "Carry them up: hold, lift with SPACE, and set them down gently.", need: 1, stars: 2, tool: "hand" as ToolId, where: () => [seat[0], v.w.ground(seat[0], seat[1]) + 8, seat[1]], check: () => { const w = self("summit"); if (!w || v.tick % 10) return; const top = v.w.ground(seat[0], seat[1]), q = v.folk.find(p => p.mode === "ground" && !p.stun && Math.hypot(p.x - seat[0], p.z - seat[1]) < 9 && p.y > top - 7 && v.tick - (p.handT ?? -9999) < TPS * 60); if (q) { w.have = 1; q.joy = 100; v.say(q, "nohands", true); } } }; } },
      { id: "lamps", ready: () => this.unlocked.has("lamp"), make: () => ({ title: "Afraid of the dark", text: "“It isn't the dark. It's what's IN it.” Put up four LANTERNS around the village.", hint: "Close to the paths is best. They keep people warm in winter, too.", need: 4, stars: 2, tool: "lamp", check: on("lamp") }) },
      { id: "dive", ready: () => this.stars >= 18, make: () => ({ title: "Cannonball!", text: "“Last one in is a turnip.” Throw three people into the lake, from at least 20 paces off.", hint: "A flick up and away. Watch where they land.", need: 3, stars: 2, tool: "hand", where: () => [v.land.lake[0], LAKE_Y + 8, v.land.lake[1]], check: (n, w) => { if (n && n.k === "landed" && n.s === "water" && n.n >= 20 && this.mine(n)) w.have++; } }) },
      { id: "tower", ready: () => this.stars >= 22, make: () => ({ title: "A room with a view", text: "“I want to look DOWN on the trees.” Build a tower of WOOD, STONE or anything, 14 high, and stand somebody on top.", hint: "Hold the button still and the stack grows. Then carry somebody up and set them down.", need: 14, stars: 3, tool: "stone", check: () => { const w = self("tower"); if (!w || v.tick % 10) return; for (const f of v.folk) if (f.mode === "ground") w.have = Math.max(w.have, Math.min(14, tall(f))); } }) },
      { id: "rink", ready: () => this.unlocked.has("ice"), make: () => ({ title: "The ducks want to skate", text: "“Quack.” (Indoors, ideally, but the pond will do.) Lay sixty blocks of ICE.", hint: "Drag the ice over the water. It melts in summer, so be quick about it.", need: 60, stars: 2, tool: "ice", where: () => [v.pond[0], v.pond[1] + 5, v.pond[2]], check: (n, w) => { if (n && n.k === "painted" && n.s === String(M.ICE)) w.have += n.n; } }) },
      { id: "further", ready: () => this.granted.includes("fly") && this.stars >= 26, make: () => ({ title: "The longer jump", text: "“SIXTY paces? My gran did sixty paces.” Get somebody to fly a hundred and twenty.", hint: "Throw them from one corner of the valley to the other. Or use gunpowder.", need: 120, stars: 3, tool: "hand", check: n => { const w = self("further"); if (w && n && n.k === "landed" && n.f && this.mine(n)) w.have = Math.max(w.have, Math.min(120, Math.round(n.n))); } }) },
    );
    /* these come round again */
    const nth = (id: string) => Math.min(2, this.granted.filter(g => g === id).length);
    const again: [string, () => boolean, () => Omit<ReturnType<Maker["make"]>, never>][] = [
      /* (every one of these is a bit more of a wish the second time, and more again the third) */
      ["trees2", () => v.w.trees.length < 34 && v.winter < 0.2, () => { const k = nth("trees2"); return { title: ["Running out of trees", "The hills look bald", "A proper forest"][k], text: ["“We may have got carried away with the axe.” Grow five more trees.", "“You can see Norway from here.” Grow eight trees, wherever you like.", "“I want to get lost in it.” Grow twelve trees."][k], hint: "Scatter seeds, then send rain.", need: [5, 8, 12][k], stars: k + 1, tool: "seed" as ToolId, check: this.sowing() }; }],
      ["family2", () => v.folk.some(f => f.kid > 0) && v.goat.home, () => { const f = pick(v.folk.filter(q => q.kid > 0)); return { who: f.name, folk: f.id, title: "Giddy up", text: `“I want to ride the GOAT.” ${f.name} is small, and the goat is patient. Set the one down on top of the other.`, hint: "Pick the little one up with the HAND, hold it over the goat, and let go.", need: 1, stars: 2, tool: "hand" as ToolId, where: () => { const q = v.folk.find(p => p.id === f.id); return !q ? null : q.mode === "held" ? [v.goat.x, v.goat.y + 6, v.goat.z] : [q.x, q.y + 5, q.z]; }, over: () => f.dead || !f.kid, check: n => { const w = self("family2"); if (w && n?.k === "landed" && n.f === f && Math.hypot(f.x - v.goat.x, f.z - v.goat.z) < 4) { w.have = 1; w.verdict = "Best day ever, says one of them. The goat has no comment"; f.joy = 100; v.goat.bleat = 0; v.toss(v.goat, 0, 0.5, 0); } } }; }],
      ["hungry2", () => v.stock.food < v.folk.length * 0.5, () => ({ title: "Bare cupboards", text: "“Is there anything? Anything at all?” Get the pantry up to 20 meals.", hint: "Rain on the fields, breadberry bushes near the houses, honey on the path.", need: 20, tool: "berry", check: () => { const w = self("hungry2"); if (w) w.have = Math.min(20, v.stock.food); } })],
      ["show2", () => v.hour > 0.76 && this.unlocked.has("firework"), () => { const k = nth("show2"); return { title: ["Something for the evening", "The big one", "Wake the neighbours"][k], text: ["“Do the sparkly thing again!” Four fireworks.", "“You call that a show?” Ten fireworks, before anybody goes to bed.", "“They have had it quiet for too long, over the hill.” Twenty fireworks."][k], hint: "One click, one rocket.", need: [4, 10, 20][k], stars: 1 + (k >> 1), tool: "firework" as ToolId, check: on("firework") }; }],
      ["fly2", () => this.unlocked.has("popseed") && v.tick - this.spaceT > TPS * 60 * 5, () => ({ title: "Higher!", text: this.spaceT > 0 ? "“You said I could go next.” Get somebody into space again." : "“I want to see the top of the sky.” Get somebody into space.", hint: "Popseed under a pond, a good blast, or a very good throwing arm.", need: 1, stars: 2, tool: "hand", check: on("space") })],
      ["ducks2", () => v.ducks.length < 10, () => { const k = nth("ducks2"); return { title: ["Tiny ducks", "More tiny ducks", "Duck, duck, duck, duck"][k], text: ["“They'd have ducklings if they were fed.” Scatter SEEDS by the ducks until there are two ducklings.", "“They get lonely.” Three more ducklings.", "“I just think they're neat.” Four ducklings."][k], hint: "Three seeds to a duck.", need: 2 + k, stars: 1 + (k >> 1), tool: "seed" as ToolId, check: on("duckling") }; }],
      /* a mark on the grass, and somebody who is sure they can hit it */
      ["mark2", () => this.granted.includes("fly") && v.winter < 0.6, () => { const k = nth("mark2"), far = [22, 34, 48][k], n = k + 1; let at0 = this.spotFor(far); let was = 0; return { title: ["Bullseye", "Bullseye, again", "The great bullseye"][k], text: `“See that ring? I bet you can't land me in it.” Throw somebody into the RING from ${far} paces off.${n > 1 ? ` ${n} times: it moves.` : ""}`, hint: "Turn the view so that the ring is straight ahead, then flick upwards. A longer flick goes further.", need: n, stars: k + 2, tool: "hand" as ToolId, ring: () => [at0[0], at0[1], 6 - k] as [number, number, number], where: () => [at0[0], v.w.ground(at0[0], at0[1]) + 5, at0[1]] as [number, number, number],
        check: (q: Parameters<Wish["check"]>[0], w: Wish) => { if (!q || q.k !== "landed" || !q.f || !this.mine(q) || v.tick === was) return; const d = Math.hypot(q.x - at0[0], q.z - at0[1]); if (d < 7 - k && q.n >= far) { was = v.tick; w.have++; v.tell(`${q.f.name}, right in the middle!`, "good"); v.cue("fanfare", q.x, q.y + 3, q.z, 1); if (w.have < w.need) at0 = this.spotFor(far); } else if (d < 16 && q.n >= far * 0.6) w.status = q.n < far ? "In it, but from too close. Stand further off." : `So close! ${Math.round(d)} paces out.`; } }; }],
      /* and these want something put up that the villagers would never think of themselves */
      ["bath2", () => this.stars >= 14, () => { const k = nth("bath2"), up = [8, 14, 20][k], n = [40, 80, 120][k]; return { title: ["A bath with a view", "A bath with a better view", "A bath in the clouds"][k], text: `“I want to look down on people while I wash.” Put a pool of ${n} blocks of WATER at least ${up} high, anywhere near the village.`, hint: "A floor and four walls out of WOOD or STONE, up on something, and then fill it. It must not leak.", need: n, stars: k + 2, tool: "stone" as ToolId, check: () => { const w = self("bath2"); if (!w || v.tick % 20) return; const g = v.hearth().y + up, m = v.w.m; let c = 0, still = 0; for (let y = g; y < Math.min(62, g + 24); y++) for (let z = Math.max(1, vz - 34); z < Math.min(D - 1, vz + 34); z++) for (let x = Math.max(1, vx - 34); x < Math.min(W - 1, vx + 34); x++) if (m[at(x, y, z)] === M.WATER) { c++; const f = m[at(x, y - 1, z)]; if (f) still++; } w.have = Math.min(n, still); w.status = c ? `${Math.min(c, 999)} blocks up there${c > still + 6 ? ", and some of it is on the way down" : ""}.` : undefined; } }; }],
      ["roof2", () => this.stars >= 12 && !this.granted.includes("roof2") && v.hearth().lit > 0, () => { const h = v.hearth(); return { title: "A roof for the fire", text: "“It's hard to sing when it's raining in your mouth.” Put a roof over the campfire, high enough to stand under, and leave the sides open.", hint: "Four posts of STONE, seven or more high, and a floor on top. Hold the button still and the stack grows. Wood would burn.", need: 36, stars: 3, tool: "stone" as ToolId, where: () => [h.x + 3.5, h.y + 13, h.z + 3.5] as [number, number, number], check: () => { const w = self("roof2"); if (!w || v.tick % 20) return; let n = 0; for (let z = 0; z < 7; z++) for (let x = 0; x < 7; x++) for (let y = 6; y < 26; y++) if (FLOOR[v.w.get(h.x + x, h.y + y, h.z + z)]) { n++; break; } w.have = Math.min(36, n); } }; }],
      ["light2", () => this.unlocked.has("lamp") && this.stars >= 20, () => { const k = nth("light2"), up = [12, 18, 24][k]; return { title: ["A lighthouse", "A taller lighthouse", "A star of our own"][k], text: `“So that we can find our way home.” Build a tower at least ${up} high, and put a LANTERN on top.`, hint: "STONE, held still, makes a pillar. Then take the lantern, and click the top.", need: 1, stars: k + 2, tool: "lamp" as ToolId, check: (n: Parameters<Wish["check"]>[0], w: Wish) => { if (!n || n.k !== "lamp") return; let c = 0; for (let y = Math.round(n.y) - 1; y > 0; y--) { const m = v.w.get(n.x | 0, y, n.z | 0); if (m !== M.BRICK && m !== M.PLANK && m !== M.GLASS && m !== M.ICE && m !== M.TILE) break; c++; } if (c >= up) w.have = 1; else w.status = `That one is ${c} up. It wants ${up}.`; } }; }],
      ["road2", () => this.stars >= 24 && !this.granted.includes("road2"), () => { const [mx, mz] = v.land.mesa; return { title: "A road up the rock", text: "“The goat got up there. Why can't we?” Make a way up the tall rock that people can WALK.", hint: "Steps, one block at a time: they can climb one, and no more. DIG them out of the side, or heap up a ramp.", need: 1, stars: 4, tool: "dig" as ToolId, where: () => [mx, v.w.ground(mx, mz) + 6, mz] as [number, number, number], check: () => { const w = self("road2"); if (!w || v.tick % 120) return; const h = v.hearth(), y0 = v.nav.surface(h.x - 1, h.z + 3), y1 = v.nav.surface(mx, mz); if (y0 < 0 || y1 < 0) return; if (v.nav.path(h.x - 1, y0, h.z + 3, mx, y1, mz, { near: 4, max: 26000 })) { w.have = 1; w.verdict = "They have been up and down it three times already"; } } }; }],
      ["snow2", () => v.winter > 0.6, () => { const k = nth("snow2"), n = [6, 9, 12][k]; return { title: ["A snowman", "A bigger snowman", "A snowman to frighten children"][k], text: `“It's only cold if you're not doing anything.” Heap up SNOW ${n} high, near the campfire.`, hint: "Pick up snow with the HAND and drop it all in one place, or pour it from the bag.", need: n, stars: k + 1, tool: "hand" as ToolId, over: () => v.season !== "winter" && v.season !== "spring", check: () => { const w = self("snow2"); if (!w || v.tick % 15) return; let most = 0; for (let z = vz - 26; z <= vz + 26; z += 1) for (let x = vx - 26; x <= vx + 26; x += 1) { let y = v.w.top(x, z), c = 0; while (y > 0 && v.w.get(x, y, z) === M.SNOW) { c++; y--; } if (c > most) most = c; } w.have = Math.min(n, most); } }; }],
      ["perch2", () => v.ducks.length > 0 && v.sites.some(q => q.beds && q.once) && this.stars >= 12, () => { const q = pick(v.sites.filter(k => k.beds && k.once)); return { title: "A weather duck", text: `“Posh houses have something on the roof.” Put a DUCK on top of ${q.name}, and have it stay there.`, hint: "Pick up a duck with the HAND, carry it over the roof, and let go gently.", need: 1, stars: 2, tool: "hand" as ToolId, where: () => [q.x + q.w / 2, q.y + q.h + 4, q.z + q.d / 2] as [number, number, number], over: () => !v.sites.includes(q), check: () => { const w = self("perch2"); if (!w || v.tick % 10) return; if (v.ducks.some(d => d.mode === "ground" && d.y > q.y + 6 && d.x > q.x - 1 && d.x < q.x + q.w + 1 && d.z > q.z - 1 && d.z < q.z + q.d + 1)) { w.have = 1; w.verdict = "It points north. Mostly"; } } }; }],
      ["walker2", () => v.hour > 0.9 && v.folk.some(f => f.job === "sleep" && f.home), () => { const f = pick(v.folk.filter(q => q.job === "sleep" && q.home)); f.walker = true; v.drop(f); return { who: f.name, folk: f.id, title: "Sleepwalker", text: `${f.name} is out of bed, fast asleep, and heading somewhere silly. Carry them back to their own front door.`, hint: "Pick them up with the HAND, and let go beside their house. They won't remember a thing.", need: 1, tool: "hand" as ToolId, where: () => { const q = v.folk.find(p => p.id === f.id), s = q?.home; return !q ? null : q.mode === "held" && s ? [s.x + s.w / 2, s.y + s.h + 3, s.z + s.d / 2] : [q.x, q.y + 6, q.z]; },
        check: n => { const w = self("walker2"), s = f.home; if (w && n && n.k === "landed" && n.f === f && s && f.x > s.x - 4 && f.x < s.x + s.w + 4 && f.z > s.z - 4 && f.z < s.z + s.d + 4) { w.have = 1; f.walker = false; } }, over: () => { if (v.hour > 0.22 && v.hour < 0.8 || !f.home || f.dead) { f.walker = false; return true; } return false; } }; }],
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
  private blasting() { const t = this.v.tick - TPS * 25; return this.acts.some(a => a.t >= t && /dig|gunpowder|lightning|meteor|nuke|thermite|acid|popseed|gas|lava/.test(a.k)); }
  /* the wishes hold on to all sorts of things, so what is kept is only which they were, and how far along */
  keep() { return { stars: this.stars, granted: this.granted, found: this.found, unlocked: this.unlocked, sandbox: this.sandbox, won: this.won, looked: this.looked, troubleT: Math.max(this.troubleT, TPS * 40), troubles: this.troubles, level: this.level, winterDeaths: this.winterDeaths, gold0: this.gold0, pond0: this.pond0, bar: this.bar, spare: this.spare, record: this.record, story: this.story, seenOff: this.seenOff, gifts: this.gifts, offer: this.offer, lucky: this.lucky, glint: this.glint, yearNo: this.yearNo, streak: this.streak, again: this.nowKind,
    open: this.open.filter(w => !w.trouble && !w.done).map(w => ({ id: w.id, who: w.who, folk: w.folk, text: w.text, have: w.have, born: w.born })) }; }
  restore(d: ReturnType<Wishes["keep"]>) {
    const { open, ...rest } = d; Object.assign(this, rest); this.open = []; if (!this.sandbox) this.v.room = Math.min(26, 6 + Math.floor(this.stars * 0.55)); this.v.stars = this.stars; this.v.gusty = false; this.v.vent = null; this.v.giant = null; this.v.shut.clear(); this.v.ducks = this.v.ducks.filter(d => !d.goose); this.v.w.damp = this.v.perks.has("damp") ? 0.5 : 1; this.nowKind = -1; this.v.clouds = this.v.clouds.filter(c => c.kind !== "storm"); this.v.meteors.length = 0;
    /* going away in the middle of it does not make it go away: it starts again from the beginning */
    if (this.again >= 0) this.troubleT = TPS * 5;
    for (const o of open) { const m = this.makers.find(q => q.id === o.id); if (!m) continue; const f = this.v.folk.find(q => q.id === o.folk) ?? (o.folk === -1 ? undefined : this.who()); if (o.id === "goat" && this.v.goat.home) continue; this.add({ ...m.make(), who: o.who, text: o.text, have: o.have, folk: o.folk }, o.id, f); const w = this.open[this.open.length - 1]; w.born = o.born; if (f && o.folk !== -1) { w.folk = f.id; w.who = f.name; } }
    this.bag.length = 0;
  }
  private wetIn(x: number, y: number, z: number, r: number) { let n = 0; for (let dy = -6; dy <= 2; dy++) for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) { const c = this.v.w.get(x + dx, y + dy, z + dz); if (c === M.WATER || c === M.ICE) n++; } return n; }
  goldOpen() { const m = this.v.w.m; let n = 0; for (let y = 1; y < 58; y++) for (let z = 1; z < D - 1; z++) { let i = at(1, y, z); for (let x = 1; x < W - 1; x++, i++) if (m[i] === M.GOLD && (m[i + 1] === 0 || m[i - 1] === 0 || m[i + W + 2] === 0 || m[i - W - 2] === 0 || m[i + (W + 2) * (D + 2)] === 0)) n++; } return n; }
  /* what has been paid for with stars can't be put back in the ground */
  spent = false;
  /* a wish that nobody has touched for ages is put away for a while, if somebody else has a better idea */
  private shelf: Record<string, number> = {}; private shelved = new Set<string>(); streak = 0;
  private stale(w: Wish) {
    if (w.trouble || w.done || this.v.tick - w.born < TPS * 60 * (w.have > 0 ? 7 : 4) || this.v.tick % 30 || this.stars < 8 || /^(heart|look|fire|lift|pond|plot|houses|town|ideas|duck|unbeaten|stonetown|full|gold|market|hall|mill|tower1|duck1)$/.test(w.id)) return false;
    const free = (m: Maker) => m.id !== w.id && !(this.shelf[m.id] > this.v.tick) && !this.open.some(o => o.id === m.id) && (/2$/.test(m.id) || !this.granted.includes(m.id)) && m.ready();
    if (!this.makers.some(free)) return false; this.shelf[w.id] = this.v.tick + TPS * 60 * 9; this.shelved.add(w.id); this.v.tell(`${w.who === "THE VILLAGE" ? "they have" : w.who + " has"} thought of something better`); return true;
  }
  private crossT = -99999; private spaceT = -1e9;
  /* off to the island, if there is a dry way */
  private across(f: Folk, ix: number, iz: number, wet = false) {
    const v = this.v; if (f.job === "cross") return;
    /* somewhere to put the blanket: on the ground, and not on top of the tree */
    let X = -1, Y = -1, Z = -1, best = 1e9; for (let z = -6; z <= 6; z++) for (let x = -6; x <= 6; x++) { const y = v.nav.surface(ix + x, iz + z); if (y <= LAKE_Y || y > LAKE_Y + 9 || v.nav.stand(ix + x, y, iz + z) !== 1) continue; let k = y - 1; while (k > LAKE_Y && (v.w.get(ix + x, k, iz + z) === M.SNOW)) k--; const c = v.w.get(ix + x, k, iz + z); if (c === M.LEAF || c === M.PINE || c === M.BLOSSOM) continue; const s = Math.hypot(x, z) + (y - LAKE_Y) * 0.4; if (s < best) { best = s; X = ix + x; Y = y; Z = iz + z; } }
    if (Y < 0) return; const p = v.nav.path(f.x, f.y, f.z, X, Y, Z, { dry: !wet, near: 3, max: 22000 });
    if (p) { this.crossT = v.tick; v.drop(f); f.job = "cross"; f.doing = "off to the island!"; v.say(f, wet ? "nearly!" : "there's a way across!", true); f.task = (function* () { let k = 0; for (const i of p) { const [X, Y, Z] = v.xyz(i); if (k++ && !v.nav.stand(X, Y, Z)) return; for (let q = 0; q < 60; q++) { const dx = X + 0.5 - f.x, dz = Z + 0.5 - f.z, d = Math.hypot(dx, dz); if (d < 0.1 && Math.abs(f.y - Y) < 0.6) break; f.anim = "walk"; f.yaw = Math.atan2(dx, dz); const s = Math.min(d, 0.13); if (d > 0) { f.x += dx / d * s; f.z += dz / d * s; } f.moved = s; f.gait += s * 2.6; f.y += clamp(Y - f.y, -0.34, 0.3); yield 0; } } })(); }
  }

  step() {
    const v = this.v; if (this.lost) { v.notes.length = 0; return; }
    if (!this.gold0 || (v.tick < 300 && v.tick % 30 === 0)) this.gold0 = this.goldOpen();
    if (v.tick % 60 === 0 && v.tick > 300 && !this.found.has("gold") && this.blasting() && this.goldOpen() > this.gold0 + 2) v.note("goldseen");
    for (const n of v.notes) {
      for (const w of this.open) if (!w.done) w.check(n, w);
      for (const d of DISCOVERIES) if (d.on === n.k && !this.found.has(d.id) && (!d.min || n.n >= d.min) && !(d.id === "steam" && v.tick < 300) && !(d.id === "tree" && v.tick < 5) && this.mine(n)) {
        this.found.add(d.id); this.bag.push({ k: "found", s: d.id, x: n.x, y: n.y, z: n.z }); this.star(1, n.x, n.y, n.z);
      }
      if (n.k === "space") this.spaceT = v.tick;
      if (n.k === "landed" && n.f && n.n >= 12 && this.mine(n)) { this.bag.push({ k: "paces", s: n.n > this.record ? "record" : "", n: Math.round(n.n), x: n.x, y: n.y + 5, z: n.z }); this.record = Math.max(this.record, n.n); }
      if (n.k === "death" && v.winter > 0.4) this.winterDeaths++;
      if (n.k === "built" && n.s && n.s !== "lamp") this.tale(n.s === "duck" ? "THE GOLDEN DUCK is finished" : n.s === "farm" ? "a new wheat field" : n.s.includes("house") ? "another roof is on" : `the ${n.s === "tower" ? "watchtower" : n.s === "mill" ? "windmill" : n.s} is finished`, "good");
      if (n.k === "idea" && n.f) this.tale(`${n.f.name} thought of ${n.s === "watch" ? "the watchtower" : n.s}`, "idea"); if (n.k === "death" && n.f) this.tale(`goodbye, ${n.f.name}`, "bad"); if (n.k === "goat") this.tale("the goat came home", "good");
      if (n.k === "built" && n.s === "duck" && !this.won) { this.won = true; this.bag.push({ k: "win", s: "" }); }
    }
    v.notes.length = 0;
    for (let k = this.open.length - 1; k >= 0; k--) {
      const w = this.open[k];
      /* whoever wished for it is gone? then it is somebody else's dearest wish */
      if (!w.done && w.folk !== undefined && w.folk >= 0 && !v.folk.some(f => f.id === w.folk)) { const f = this.who(); if (f) { const re = (s: string) => s.split(w.who).join(f.name); w.title = re(w.title); w.text = re(w.text); w.folk = f.id; w.who = f.name; if (w.id === "island") f.islander = true; } }
      if (w.done) { if (v.tick - w.done > TPS * (w.trouble ? 6 : 3)) { this.open.splice(k, 1); this.cool = Math.max(this.cool, TPS * 2); } continue; }
      w.check(null, w);
      if (w.have >= w.need) {
        w.done = v.tick; this.granted.push(w.id); if (w.id === "gold") this.spent = true; if (!w.trouble) { if (v.perks.has("stars") && ++this.lucky % 3 === 0) w.stars++; if (w.id === "heart") { v.sad = 0; this.takeHeart(); this.party(); this.tale("they found their songs again", "good"); } else v.note("granted"); } this.bag.push({ k: "wish", s: w.id, n: w.stars }); const p = w.where?.(); this.star(w.stars, p?.[0], p?.[1], p?.[2]);
        const f = v.folk.find(q => q.id === w.folk); if (f && f.mode === "ground" && f.job !== "sleep") { v.drop(f); f.job = "cheer"; f.joy = 100; v.say(f, "ooh", true); if (w.id !== "island") f.islander = false; }
      } else if (w.over?.() || this.stale(w)) { this.open.splice(k, 1); this.bag.push({ k: "newwish", s: "" }); this.cool = Math.min(this.cool, TPS * 2); }
    }
    if (!this.sandbox && --this.cool <= 0 && this.open.filter(w => !w.trouble && !w.done && w.id !== "heart").length < 3 && v.folk.length) {
      const scripted = this.makers.find(m => !(this.shelf[m.id] > v.tick) && !this.granted.includes(m.id) && !this.open.some(w => w.id === m.id) && !/2$/.test(m.id) && m.ready());
      const rest = this.makers.filter(m => !(this.shelf[m.id] > v.tick) && /2$/.test(m.id) && !this.open.some(w => w.id === m.id) && this.granted.slice(-5).every(g => g !== m.id) && m.ready());
      /* one of the everyday ones now and then, in between the great plans */
      const spare = this.stars >= 12 && rest.length && this.granted.length % 3 === 2 && !this.open.some(w => /2$/.test(w.id)); const least = () => { const n = (m: Maker) => this.granted.filter(g => g === m.id).length + (this.shelved.has(m.id) ? 0.5 : 0) + Math.random() * 0.9; return rest.map(m => [n(m), m] as const).sort((a, b) => a[0] - b[0])[0][1]; };
      const m = (spare ? least() : scripted) ?? (this.open.filter(w => !w.trouble && !w.done).length < 2 && rest.length ? least() : null);
      if (m) { const q = this.second(m.make(), m.id), f = q.folk === -1 ? undefined : v.folk.find(p => p.id === q.folk) ?? this.who(); this.add(q.folk === -1 ? { ...q } : { ...q, who: f?.name, folk: f?.id }, m.id, f); }
      this.cool = TPS * (this.stars < 4 ? 1 : 5);
    }
    if (this.ending) this.ending(); if (v.tick % 15 === 0) this.give();
    if (!this.sandbox) this.trouble();
    let l = 0; for (const [n] of Wishes.LEVELS) if (v.folk.length >= n) l++;
    if (l > this.level) { this.level = l; if (l > 2) { this.bag.push({ k: "level", s: this.rank }); this.star(1); this.gift(`now that this is ${this.rank}`); this.tale(`this is ${this.rank} now`, "good"); } }
    const yr = Math.floor(v.year / YEAR); if (yr > this.yearNo) { this.yearNo = yr; if (!this.sandbox) { this.bag.push({ k: "year", s: String(yr) }); this.gift("for the new year"); } }
    if (v.ideas.has("rockets") && v.hour > 0.8 && v.hour < 0.86 && v.tick % 200 === 0 && v.folk.length) { const [x, z] = v.land.village; v.rocket(x + rnd(-12, 12), z + rnd(-14, 4)); }
  }

  /* ---- trouble ---- */
  /* everybody is delighted, or nobody is */
  private party() { const v = this.v, [vx, vz] = v.land.village; for (const f of v.folk) if (f.mode === "ground" && !f.inside && !f.burning) { v.drop(f); f.job = "cheer"; f.joy = 100; v.say(f, "saved", true); } for (let k = 0; k < 5; k++) v.rocket(clamp(vx + (k - 2) * 9, 4, W - 4), clamp(vz - 6 + (k % 2) * 14, 4, D - 4), true); v.cue("fanfare", vx, v.w.ground(vx, vz) + 12, vz, 2); }
  /* what each house looked like when it started, and what it came to at its worst */
  private before = new Map<number, number>(); private worst = new Map<number, number>(); private burnt = new Set<number>(); private eye = 0;
  private count0() { this.before.clear(); this.worst.clear(); this.burnt.clear(); for (const s of this.v.sites) if (s.beds && s.once) { const q = this.v.sound(s); if (q > 0.6) { this.before.set(s.id, q); this.worst.set(s.id, q); } } }
  private see(s: { id: number }) { const q = this.v.sites.find(k => k.id === s.id); if (!q) { this.worst.set(s.id, 0); return; } const k = q.once ? this.v.sound(q) : 0; if (k < this.worst.get(s.id)!) this.worst.set(s.id, k); if (q.alarm) this.burnt.add(s.id); }
  private houses() { return this.v.sites.filter(s => s.beds && s.once && s.built >= s.cells.length * 0.55).length; }
  /* one rule for all of them, and it is on the card while it lasts: three stars, and one off for every house that goes. three houses gone is a disaster, whoever was trying */
  private tally(_h0: number, d0: number) {
    const ids = [...this.before.keys()]; if (ids.length) this.see({ id: ids[this.eye++ % ids.length] }); const gone: string[] = [], sore: string[] = [], name = (id: number) => this.v.sites.find(s => s.id === id)?.name ?? "a house";
    for (const id of ids) { const w = this.worst.get(id)!, b = this.before.get(id)!; if (w < 0.55) gone.push(name(id)); else if (w < b - 0.04 || this.burnt.has(id)) sore.push(name(id)); }
    const lost = gone.length, dead = Math.max(0, this.v.deaths - d0), l = [lost ? (lost === 1 ? gone[0] : lost + " houses") : "", sore.length ? (sore.length === 1 ? `a hole in ${sore[0]}` : `holes in ${sore.length} houses`) : "", dead ? (dead === 1 ? "one of them" : dead + " people") : ""].filter(Boolean).join(" and "); return { lost, dead, sore: sore.length, list: l, stars: lost > 2 ? 0 : Math.max(1, 3 - lost - (dead ? 1 : 0) - (sore.length > 1 ? 1 : 0)) }; }
  private sofar(w: Wish, h0: number, d0: number, most = 3, more = "") { if (this.v.tick % 5 || this.ending) return; const t = this.tally(h0, d0); w.stars = Math.min(most, t.stars); w.status = (t.list ? `Lost so far: ${t.list}.` : "Nothing lost so far.") + (more ? " " + more : ""); }
  private ending: (() => void) | null = null; private endT = 0;
  private over(w: Wish, h0: number, d0: number, t0: number, with_: string[], good = "Not a straw out of place", most = 3, again = false) {
    if (w.done || w.verdict || this.ending && (!again || this.v.tick % 15)) return;
    /* it isn't over while something is still burning: what is counted is what is left when the smoke clears */
    this.endT ||= this.v.tick; if (this.v.sites.some(s => s.beds && s.alarm) && this.v.tick - this.endT < TPS * 40) { this.ending = () => this.over(w, h0, d0, t0, with_, good, most, true); if (this.v.tick % 15 === 0 || !w.status?.includes("smoke")) { const t = this.tally(h0, d0); w.stars = Math.min(most, t.stars); w.status = `It is over, but there are still fires. ${t.list ? `Lost so far: ${t.list}.` : "Put them out!"} Waiting for the smoke to clear.`; } return; }
    this.ending = null; this.endT = 0; const [vx, vz] = this.v.land.village, F = this.v.flow, acted = (this.eye = 0, [...this.before.keys()].forEach(id => this.see({ id })), true) && this.acts.some(a => a.t > t0 && with_.includes(a.k) && (!WET.includes(a.k) || Math.hypot(a.x - vx, a.z - vz) < 46 || F && Math.hypot(a.x - F[0], a.z - F[1]) < 26)), t = this.tally(h0, d0);
    if (!acted) { if (t.list) this.judge(w, 0, `Nobody lifted a finger. It cost ${t.list}`); else { w.luck = true; this.judge(w, 0, "It missed. That was luck, not judgement"); } }
    else if (!t.stars) this.judge(w, 0, `You tried. It cost ${t.list} all the same`);
    else this.judge(w, Math.min(most, t.stars), t.list ? t.lost || t.dead ? `It cost ${t.list}, but the rest still stand` : `Everything still stands. Just ${t.list}, and that will mend` : good);
  }
  private judge(w: Wish, stars: number, verdict: string) {
    const v = this.v; w.stars = stars; w.have = w.need; w.verdict = verdict; w.status = undefined; if (!w.luck) this.streak = stars > 2 ? this.streak + 1 : 0; w.failed = stars === 0 && !w.luck; if (stars > 1) { this.gift(`for ${stars > 2 ? "saving everything" : "saving nearly everything"}`); if (v.ideas.has("goldwork") || v.count("duck")) { const h = v.hearth(), n = 5 * stars; v.stock.gold += n; this.bag.push({ k: "gain", s: "gold", n, x: h.x + 3, y: h.y + 9, z: h.z + 3 }); } } this.nowKind = -1; this.bag.push({ k: "verdict", s: verdict, n: w.luck ? -1 : stars }); this.tale(`${w.title}: ${verdict[0].toLowerCase() + verdict.slice(1)}`, stars > 1 ? "good" : stars ? "plain" : "bad"); if (stars) this.seenOff++;
    if (stars > 1) { this.party(); if (stars > 2) this.takeHeart(); if (v.feathers < 4) { v.feathers++; this.bag.push({ k: "feather", s: "", n: v.feathers }); this.tale(`a golden feather came down: ${v.feathers} of 4`, "good"); } } else if (w.failed) { const l = v.folk.filter(f => f.mode === "ground" && !f.dead); for (const f of v.folk) f.joy = Math.max(0, f.joy - 40); const go = Math.min(l.length - 4, l.length > 12 ? 3 : 2); for (let k = 0; k < go; k++) v.leave(l.splice(irnd(l.length), 1)[0]);
      /* and word gets round: nobody new comes for a good while */
      v.shun = v.tick + TPS * 60 * 2; this.star(-Math.min(2, this.stars)); this.loseHeart(); v.sad = 3; { const o = this.open.find(q => q.id === "heart"); if (o && !o.done) o.have = 0; else { const m = this.makers.find(q => q.id === "heart")!; this.add(m.make(), "heart"); } } this.tale("they have lost heart", "bad"); if (go > 0) v.tell(`${go === 1 ? "one of them has" : go + " of them have"} had enough, and nobody new will come for a while`, "bad"); }
    /* time to put things right before the next one */
    this.troubleT = Math.max(this.troubleT, TPS * 60 * (stars > 1 ? 2.8 : 4));
  }
  /* what will go in the book about all this */
  story: { y: number; se: string; s: string; k: string }[] = []; seenOff = 0; private nowKind = -1; private again = -1; private waited = 0; private yearNo = 0;
  tale(s: string, k = "plain") { const v = this.v; this.story.push({ y: Math.floor(v.year / YEAR) + 1, se: v.season, s, k }); if (this.story.length > 90) this.story.shift(); }
  /* how much of a windbreak there is round the fire: in how many of sixteen directions something three high stands in the way */
  shelter() { const v = this.v, h = v.hearth(); let n = 0; for (let k = 0; k < 16; k++) { const a = (k / 16) * 6.283; for (let r = 4.2; r < 14; r += 0.8) { const x = Math.floor(h.x + 3.5 + Math.cos(a) * r), z = Math.floor(h.z + 3.5 + Math.sin(a) * r); let c = 0; for (let y = 1; y <= 4; y++) if (FLOOR[v.w.get(x, h.y + y, z)]) c++; if (c >= 3) { n++; break; } } } return n; }
  private brew(hard = 0) {
    const v = this.v, [vx, vz] = v.land.village, far = this.acts.filter(a => a.k === "cloud").at(-1), a0 = far ? Math.atan2(far.z - vz, far.x - vx) + 1.6 + Math.random() * 1.6 : 0.5; let x = vx, z = vz; for (let r = 20; r < 62; r += 2) { const X = vx + Math.cos(a0) * r, Z = vz + Math.sin(a0) * r; if (X < 14 || Z < 14 || X > W - 14 || Z > D - 14) break; x = X; z = Z; }
    v.cloud(x, z, "storm", TPS * 90); const c = v.clouds[v.clouds.length - 1]; const T = 620 - hard * 90; c.dx = (vx - c.x) / T; c.dz = (vz - c.z) / T; return c;
  }
  private trouble() {
    const v = this.v, [vx, vz] = v.land.village;
    if (this.open.some(w => w.trouble)) return;
    const wid = "winter" + Math.floor(v.year / YEAR), d0 = v.deaths;
    if (v.season === "winter" && v.winter > 0.9 && v.seasonLeft > 100 && !this.granted.includes(wid)) {
      if (Math.floor(v.year / YEAR) % 2 && v.sites.filter(s => s.beds && s.once && s.done).length > 2) { this.snowedIn(wid); return; }
      const t0 = v.tick, need = 60, half = 9; let lit = 0, gust = TPS * 12, last = v.hearth().lit > 0;
      this.add({ who: "TROUBLE", folk: -1, title: "A hard frost", text: "A wind is getting up, and it blows the campfire out. People freeze without it. Keep it burning for a minute before the thaw.", hint: "A MATCH lights it again. Better: put WOOD or STONE walls three high around it, and the wind can't get in. Houses close by count.", stars: 3, need, trouble: true, tool: "match", where: () => { const h = v.hearth(); return [h.x + 3.5, h.y + 6, h.z + 3.5]; }, frame: () => { const h = v.hearth(); return [h.x + 3.5, h.y + 2, h.z + 3.5, 48, 0.75]; },
        check: n => {
          const w = this.open.find(q => q.id === wid); if (n || !w || w.done || w.verdict) return; const h = v.hearth(), calm = v.tick % 15 === 0 ? (this.calm = this.shelter()) : this.calm; v.gusty = calm < half;
          if (h.lit) { lit++; if (!last) this.act("match", h.x + 3, h.z + 3); if (calm < half && --gust <= 0) { gust = TPS * (15 + irnd(9)); h.lit = 0; for (let y = 1; y < 4; y++) for (let z = 1; z < 6; z++) for (let x = 1; x < 6; x++) if (v.w.get(h.x + x, h.y + y, h.z + z) === M.FIRE) v.w.set(h.x + x, h.y + y, h.z + z, 0); v.cue("whoosh", h.x + 3, h.y + 4, h.z + 3); v.cue("steam", h.x + 3, h.y + 2, h.z + 3); v.tell("the wind has blown the campfire out!", "bad"); } }
          last = h.lit > 0; w.have = Math.min(need, Math.floor(lit / TPS)); const dead = v.deaths - d0, k = w.have / need, st = Math.max(k > 0.25 ? 1 : 0, (k >= 1 ? 3 : k >= 0.6 ? 2 : k > 0.25 ? 1 : 0) - (dead ? 1 : 0));
          w.stars = dead ? 2 : 3; w.status = calm >= half ? "Out of the wind. It will stay lit now." : `Windbreak: ${calm} of ${half} parts. ${h.lit ? "" : "THE FIRE IS OUT."}`;
          if (w.have >= need || v.season !== "winter") { v.gusty = false; const acted = this.near(h.x + 3, h.z + 3, 18, (v.tick - t0) / TPS, "match", "lava", "lightning", "wood", "stone", "glass", "ice", "snow", "build", "sand") || k >= 0.6; this.judge(w, acted ? st : 0, !acted ? "The fire went out, and nobody came" : !st ? "The fire was out nearly all winter" : dead ? `${dead === 1 ? "One" : dead} of them froze, but the rest are warm` : k >= 1 ? (calm >= half ? "The wind couldn't get in. Everybody is warm" : "Everybody is warm") : "Spring came just in time"); }
        } }, wid);
      return;
    }
    if (--this.troubleT > 0 || v.folk.length < 5 || v.season === "winter") return;
    /* not while they are still picking up the pieces of the last one */
    if (this.again < 0 && v.sites.filter(s => s.ruin).length > 1 && this.waited < TPS * 200) { this.troubleT = TPS * 10; this.waited += TPS * 10; return; }
    /* every time round there is more of it */
    const hard = Math.min(3, Math.floor(this.troubles / 5) + (this.won ? 1 : 0)), early = v.sites.some(s => s.kind === "tower" && s.once) || v.ideas.has("watch"), h0 = this.houses(), kind = this.again >= 0 ? this.again : [0, 4, 2, 1, 3][(this.troubles + Math.floor(this.troubles++ / 5)) % 5]; this.again = -1; this.waited = 0; this.nowKind = kind; this.count0();
    this.troubleT = TPS * 60 * 4; v.note("disaster");
    const warn = TPS * ((early ? 50 : 28) + (v.perks.has("bell") ? 20 : 0)), t0 = v.tick, find = (id: string) => { const w = this.open.find(q => q.id === id); return w && !w.done && !w.verdict ? w : null; }; v.cue("bell", v.hearth().x, v.hearth().y, v.hearth().z, early ? 1 : 0);
    if (kind === 3) {
      /* the hill */
      const [px, pz] = v.land.peak, a = Math.atan2(vx - px, vz - pz); let x = px, z = pz;
      for (let r = 10; r < 30; r++) { const X = Math.round(px + Math.sin(a) * r), Z = Math.round(pz + Math.cos(a) * r); if (v.w.ground(X, Z) < 36) break; x = X; z = Z; }
      const last = warn + TPS * (46 + hard * 9); v.vent = { x: x + 0.5, y: v.w.ground(x, z) + 1, z: z + 0.5, t: last, warn }; v.flow = [x, z];
      this.add({ who: "TROUBLE", folk: -1, title: ["The hill is grumbling", "The hill is grumbling louder", "The hill is furious", "THE HILL HAS HAD ENOUGH"][hard], text: "Lava is coming out of the mountain, on the village side. Turn it aside with a wall or a ditch, meet it with water, or put a cork in it: bury the hole in STONE.", hint: "Water and RAIN turn lava to stone, and that stone makes a fine wall. Work at the arrow, where it comes out.", stars: 3, need: 100, trouble: true, tool: "water", where: () => [x, v.w.ground(x, z) + 7, z], frame: () => [(x * 2 + vx) / 3, 30, (z * 2 + vz) / 3, 104, 0.6],
        check: n => { const w = find("lava"); if (!w) return; if (n) { if (n.k === "corked") this.over(w, h0, d0, t0, WET, "Corked! It never got out"); return; } const gone = (v.tick - t0) / (last + TPS * 12); w.have = Math.min(99, Math.round(gone * 100)); this.sofar(w, h0, d0, 3, v.vent && v.vent.warn <= 0 && v.cork > 0.12 ? `The hole is ${Math.min(99, Math.round(v.cork * 100))}% stopped up.` : v.vent && v.vent.warn > 0 ? "It has not come out yet." : ""); if (gone >= 1) this.over(w, h0, d0, t0, WET); } }, "lava");
    } else if (kind === 2) {
      let next = 0; this.brew(hard);
      this.add({ who: "TROUBLE", folk: -1, title: ["A thunderstorm", "A bigger thunderstorm", "The mother of all storms", "THE GRANDMOTHER OF ALL STORMS"][hard], text: "It is making for the village, and thatch burns. Grab the CLOUD with the HAND and throw it off the edge of the valley. It will be back, twice.", hint: "Drag it all the way to the edge and let go. WATER or RAIN puts out what it lights.", stars: 3, need: 3, trouble: true, tool: "hand", where: () => { const s = v.clouds.find(q => q.kind === "storm"); return s ? [s.x, s.y - 2, s.z] : null; }, frame: () => { const s = v.clouds.find(q => q.kind === "storm"); return s ? [(s.x + vx) / 2, 42, (s.z + vz) / 2, 150, 0.6] : null; },
        check: n => {
          const w = find("storm"); if (!w) return; if (n) { if (n.k === "blown") { if (w.have + 1 >= w.need) this.over(w, h0, d0, t0, ["cloud", ...WET], "Three times thrown out, and it has got the message"); else { w.have++; next = v.tick + TPS * 5; v.tell(w.have === 1 ? "gone! no, wait, it's coming back" : "once more!", "good"); } } return; }
          if (next && v.tick >= next) { next = 0; this.brew(hard); } this.sofar(w, h0, d0, 3, next ? "It is coming round again." : "");
          if (!next && !v.clouds.some(c => c.kind === "storm") || v.tick - t0 > TPS * 125) { for (const c of v.clouds) if (c.kind === "storm") c.t = Math.min(c.t, 60); this.over(w, h0, d0, t0, ["cloud", ...WET], w.have > 1 ? "Twice thrown out, and then it rained itself out" : "It rained itself out, mostly on you", Math.max(1, w.have)); }
        } }, "storm");
    } else if (kind === 1) {
      const g = v.hatch(); g.need = Math.round(g.need * (1 + hard * 0.3)); let boo = 0;
      this.add({ who: "TROUBLE", folk: -1, title: ["A very large duck", "A very large, very hungry duck", "The duck has told its friends", "A DUCK WITH A GRUDGE"][hard], text: "It wants a nest, and it likes the look of the roofs. Ducks will do anything for SEEDS: lay a trail, and feed it up well away from the village.", hint: "It goes for whatever seeds are nearest. Pour a good heap. Bangs and FIREWORKS send it packing for a while.", stars: 3, need: g.need, trouble: true, tool: "seed", where: () => v.giant ? [v.giant.x, v.giant.y + 19, v.giant.z] : null, frame: () => v.giant ? [(v.giant.x * 2 + vx) / 3, 26, (v.giant.z * 2 + vz) / 3, 96, 0.5] : null,
        check: n => {
          const w = find("giant"); if (!w) return; const A = ["seed", "firework", "gunpowder", "match", "lightning", "meteor", "popseed", "thermite"]; if (n) { if (n.k === "egg") this.over(w, h0, d0, t0, A, "Full to the beak, and it paid in gold"); else if (n.k === "shooed" && ++boo >= 5) { if (v.giant) v.giant.fly = 1; this.over(w, h0, d0, t0, A, "It has had enough of you", 2); } return; }
          const q = v.giant; if (q) { w.have = Math.min(w.need - 1, q.fed); this.sofar(w, h0, d0, 3, q.scared ? "It has taken fright." : q.seed ? "It has seen the seeds." : "It is making for a roof."); } if (!q || v.tick - t0 > TPS * (150 + hard * 20)) { if (q) q.fly = 1; this.over(w, h0, d0, t0, A, "It got bored and flew away", 2); }
        } }, "giant");
    } else if (kind === 4) {
      const N = 6 + hard * 3, limit = TPS * (105 + hard * 15); let n = 0, ate = 0, bit = 0, came = false, spot: number[] | null = null; const land = v.tick + TPS * (early ? 12 : 5) + (v.perks.has("bell") ? TPS * 8 : 0);
      this.add({ who: "TROUBLE", folk: -1, title: ["The geese are back", "More geese", "A great many geese", "ALL THE GEESE THERE ARE"][hard], text: `${N} of them, and they have come for the pantry. Pick each GOOSE up with the HAND, and throw it out of the village.`, hint: "Well away from the houses, or it walks straight back. Loud bangs work too, three to a goose. The GOAT, if it is at home, has strong feelings about geese.", stars: 3, need: N, trouble: true, tool: "hand", where: () => { const [hx, hz] = [vx, vz], g = v.geese.sort((a, b) => Math.hypot(a.x - hx, a.z - hz) - Math.hypot(b.x - hx, b.z - hz))[0]; return g ? [g.x, g.y + 5, g.z] : spot ? [spot[0], 30, spot[1]] : null; }, frame: () => [vx + 4, 24, vz + 3, 84, 0.72],
        check: q => { const w = find("geese"); if (!w) return; if (q) { if (q.k === "stolen") ate++; else if (q.k === "bitten") bit++; return; }
          if (!came) { w.status = "That honking is getting louder."; if (v.tick >= land) { came = true; spot = v.flock(N); } return; }
          const left = v.geese.length; n = N - left; w.have = Math.min(N - 1, n); const late = v.tick - land > limit; w.stars = ate > 14 + hard * 4 ? 2 : 3; w.status = `${left} still here. ${ate ? `${ate} dinner${ate === 1 ? "" : "s"} gone` : "Nothing eaten yet"}${bit ? `, ${bit} ankle${bit === 1 ? "" : "s"} bitten` : ""}.`; if (left && !late) return;
          const acted = this.acts.some(a => a.t > t0 && ["hand", "firework", "lightning", "gunpowder", "match", "build", "wood", "stone"].includes(a.k)); for (const g of v.geese) v.offWith(g); const k = n / N;
          this.judge(w, !acted ? 0 : k >= 1 ? w.stars : k >= 0.6 ? 1 : 0, k >= 1 && acted ? (ate ? `All ${N} shown the door. It cost ${ate} dinner${ate === 1 ? "" : "s"}` : `All ${N} shown the door, and not a crumb gone`) : acted ? `${n} thrown out. The others left when they were full: ${ate} dinners` : `Nobody said boo. They ate ${ate} dinners, and bit ${bit} of the diners`); } }, "geese");
    } else {
      let n = 0, hit = 0; const N = 6 + hard * 2, want = 4 + hard, gap = TPS * (8 - hard);
      this.add({ who: "TROUBLE", folk: -1, title: ["Falling stars", "More falling stars", "A shower of stars", "THE SKY IS FALLING"][hard], text: `They are coming down on the village! Swat them out of the sky: click on a falling star with the HAND before it lands. ${["Four", "Five", "Six", "Seven"][hard]} will do.`, hint: "Look towards the hills: they come in slowly. A red ring shows where each one will land.", stars: 3, need: want, trouble: true, tool: "hand", where: () => { const m = v.meteors.find(q => !q.hit); return m ? [m.x, m.y + 3, m.z] : null; }, frame: () => [vx, 28, vz, 118, 0.6],
        check: q => { const w = find("stars"); if (!w) return; if (q) { if (q.k === "swat") { hit++; if (hit < want) w.have = hit; else this.over(w, h0, d0, t0, ["hand"], `${["Four", "Five", "Six", "Seven"][hard]} out of the sky, and nobody singed`); } return; } this.sofar(w, h0, d0, 3, n ? `${N - n} still to come.` : "The first is on its way."); const k = Math.floor((v.tick - t0 - warn * 0.6) / gap); if (k >= 0 && n < N && k >= n) { n++; const a = Math.random() * 6.28, r = 6 + Math.random() * 24; v.star(clamp(vx + Math.cos(a) * r, 8, W - 9), clamp(vz + Math.sin(a) * r, 8, D - 9), 2.5); } if (n >= N && !v.meteors.length) this.over(w, h0, d0, t0, hit ? ["hand", ...WET] : WET, `${hit} swatted, and the rest missed the roofs`, 2); } }, "stars");
    }
  }
  private calm = 0;
  /* why it is not coming up: there is always a reason, and somebody ought to say so */
  private sowing(): Wish["check"] {
    const v = this.v; let hint = 0; return (n, w) => {
      if (n?.k === "tree" && this.mine(n)) { w.have++; w.status = undefined; hint = 0; return; }
      if (n?.k === "nogrow" && this.near(n.x, n.z, 11, 420, "seed")) { w.status = n.s === "near" ? "Only flowers: too close to another tree. Try more open ground." : n.s === "roof" ? "Only flowers: no sky above it. Try open ground." : "Only flowers: too near the edge of the valley."; hint = v.tick + TPS * 12; return; }
      if (n || v.tick % 20 || v.tick < hint) return; const t = v.tick - TPS * 45, last = (k: RegExp) => this.acts.filter(a => k.test(a.k)).reduce((a, b) => Math.max(a, b.t), -1e9), s = last(/^seed$/), wet = last(/^(water|rain|spring)$/);
      w.status = v.w.warmth < -0.35 ? "Nothing comes up in winter. Wait for spring." : s > t && wet < s ? "The seeds are down. Now a splash of WATER on them, or RAIN." : s > t ? "Coming along..." : undefined;
    };
  }
  /* the other sort of winter: so much of it that nobody can open the door */
  private drift(s: { door: [number, number, number]; x: number; z: number; w: number; d: number }, put: boolean) {
    const v = this.v, w = v.w, [dx, dy, dz] = s.door, ox = Math.sign(dx - (s.x + (s.w - 1) / 2)) * (Math.abs(dx - (s.x + (s.w - 1) / 2)) / s.w > Math.abs(dz - (s.z + (s.d - 1) / 2)) / s.d ? 1 : 0), oz = ox ? 0 : Math.sign(dz - (s.z + (s.d - 1) / 2)); let n = 0;
    for (let q = -3; q <= 3; q++) for (let p = -3; p <= 3; p++) for (let y = -1; y < 6; y++) { const X = dx + ox * 2 + p, Z = dz + oz * 2 + q, Y = dy + y; if (!w.inside(X, Y, Z)) continue; const c = w.get(X, Y, Z); if (put && c === M.EMPTY && y >= 0 && y < 6 - Math.hypot(p, q) * 0.8) { w.set(X, Y, Z, M.SNOW); n++; } else if (!put && c === M.SNOW) n++; }
    return n;
  }
  private snowedIn(wid: string) {
    const v = this.v, d0 = v.deaths, t0 = v.tick, L = v.sites.filter(s => s.beds && s.once && s.done).slice(0, 8), need = L.length, limit = TPS * 100; let down = false, n = 0; const [vx, vz] = v.land.village;
    for (const s of L) { v.shut.set(s.id, 0); v.cloud(s.door[0], s.door[2], "snow", TPS * 12); } for (const f of v.folk) if (f.home && v.shut.has(f.home.id) && f.mode === "ground") v.drop(f);
    v.note("disaster"); v.cue("bell", vx, 30, vz, 1);
    this.add({ who: "TROUBLE", folk: -1, title: "Snowed in", text: "It came down all at once, and nobody can open the door. Clear the snow away from every house.", hint: "DIG it away, melt it with a MATCH, or scoop it up with the HAND. A bigger brush is quicker.", stars: 3, need, trouble: true, tool: "dig", where: () => { const s = v.sites.find(q => v.shut.has(q.id)); return s ? [s.door[0] + 0.5, s.y + 9, s.door[2] + 0.5] : null; }, frame: () => { const s = v.sites.find(q => v.shut.has(q.id)); return s ? [s.door[0], s.y + 3, s.door[2], 72, 0.8] : [vx, 24, vz, 80, 0.75]; },
      check: q => { const w = this.open.find(o => o.id === wid); if (q || !w || w.done || w.verdict) return; const t = v.tick - t0;
        if (!down && t > TPS * 6) { down = true; for (const s of L) if (v.sites.includes(s)) { this.drift(s, true); v.cue("thud", s.door[0], s.y + 3, s.door[2], 3); } v.shake = Math.max(v.shake, 0.8); }
        if (down && t > TPS * 9 && t % 6 === 0) for (const s of L) { const k = v.shut.get(s.id); if (k === undefined) continue; if (!v.sites.includes(s)) { v.shut.delete(s.id); continue; } const c = this.drift(s, false); if (!k) { v.shut.set(s.id, Math.max(12, c)); continue; } if (c < k * 0.35) { v.shut.delete(s.id); n++; w.have = Math.min(need - 1, n); v.cue("fanfare", s.door[0], s.y + 5, s.door[2], 1); v.tell(`${s.name} is open again`, "good"); } }
        const left = Math.max(0, Math.ceil((limit - t) / TPS)), k = n / need; w.stars = 3; w.status = down ? `${v.shut.size} door${v.shut.size === 1 ? "" : "s"} still shut. ${left} seconds before they freeze.` : "Here it comes. Everybody is running home.";
        if (down && !v.shut.size || t > limit) { const shut = v.shut.size, dead = v.deaths - d0; v.shut.clear(); this.judge(w, Math.max(0, (k >= 1 ? 3 : k >= 0.65 ? 2 : k >= 0.3 ? 1 : 0) - (dead && k >= 0.65 ? 1 : 0)), k >= 1 ? "Every door open, and hot soup for everybody" : n ? `${n} of ${need} dug out. The others climbed out of a window, blue in the face` : `Nobody came. ${shut} families spent the night in the dark`); }
      } }, wid);
  }
}
