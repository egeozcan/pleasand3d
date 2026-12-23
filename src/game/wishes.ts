/* what there is to do up here: wishes from below, things to discover, stars for both, and what the stars unlock.
   also the troubles: a storm, a grumbling hill, a hard winter, something falling out of the sky. */
import type { Folk, Valley } from "./valley.ts";
import { TPS } from "./valley.ts";
import { at, W, D } from "../sim/world.ts";
import { M } from "../sim/mats.ts";
import { clamp, irnd, pick, rnd } from "../sim/util.ts";
import { LAKE_Y } from "../sim/gen.ts";

export type ToolId = "hand" | "dig" | "sand" | "water" | "seed" | "match" | "wood" | "stone" | "rain" | "honey" | "gunpowder" | "moss" | "oil" | "snow" | "firework" | "lava" | "lightning" | "popseed" | "ice" | "duck" | "lamp"
  | "acid" | "glass" | "soap" | "gas" | "cloner" | "thermite" | "meteor" | "spring" | "drain" | "peasant" | "nuke" | "glowcap" | "turf" | "berry";
/* how many stars each is worth waiting for; nought is there from the start */
export const UNLOCKS: [ToolId, number][] = [
  ["hand", 0], ["dig", 0], ["sand", 0], ["water", 0], ["seed", 0], ["match", 0], ["wood", 0], ["stone", 2], ["rain", 3], ["honey", 4], ["gunpowder", 5], ["moss", 6], ["turf", 7], ["firework", 8], ["oil", 9], ["popseed", 10],
  ["lightning", 11], ["berry", 12], ["snow", 13], ["lava", 14], ["duck", 15], ["lamp", 16], ["ice", 17], ["glass", 18], ["soap", 19], ["acid", 20], ["spring", 21], ["drain", 21], ["glowcap", 22], ["gas", 23], ["peasant", 24], ["cloner", 26], ["thermite", 28], ["meteor", 30], ["nuke", 34],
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

export interface Wish {
  id: string; who: string; folk?: number; title: string; text: string; hint: string; stars: number; need: number; have: number; tool?: ToolId;
  where?: () => [number, number, number] | null; check: (n: { k: string; n: number; f?: Folk; x: number; y: number; z: number; s?: string } | null, w: Wish) => void; born: number; done?: number; limit?: number; trouble?: boolean; over?: () => boolean;
}
type Maker = { id: string; ready: () => boolean; make: () => Partial<Wish> & Pick<Wish, "title" | "text" | "hint" | "need" | "check"> };

export class Wishes {
  v: Valley; stars = 0; open: Wish[] = []; granted: string[] = []; found = new Set<string>(); unlocked = new Set<ToolId>(); fresh = new Set<ToolId>();
  sandbox = false; won = false; bag: { k: "star" | "tool" | "found" | "wish" | "trouble" | "win" | "level" | "newwish"; s: string; n?: number; x?: number; y?: number; z?: number }[] = [];
  looked = 0; cool = TPS * 2; troubleT = TPS * 60 * 6; troubles = 0; level = 0; winterDeaths = 0;
  private makers: Maker[];
  constructor(v: Valley, sandbox = false) {
    this.v = v; this.sandbox = sandbox; for (const [t, n] of UNLOCKS) if (sandbox || n === 0) this.unlocked.add(t);
    this.makers = this.script();
  }
  get next() { return UNLOCKS.find(u => !this.unlocked.has(u[0])) ?? null; }
  static LEVELS: [number, string][] = [[0, "a camp"], [4, "a hamlet"], [8, "a village"], [13, "a market town"], [18, "a proper town"], [24, "a small kingdom"]];
  get rank() { let s = "a camp"; for (const [n, k] of Wishes.LEVELS) if (this.v.folk.length >= n) s = k; return s; }

  star(n: number, x?: number, y?: number, z?: number) {
    this.stars += n; this.bag.push({ k: "star", s: "", n, x, y, z });
    for (const [t, need] of UNLOCKS) if (this.stars >= need && !this.unlocked.has(t)) { this.unlocked.add(t); this.fresh.add(t); this.bag.push({ k: "tool", s: t }); }
  }
  private who(): Folk | undefined { const used = new Set(this.open.map(w => w.folk)); const l = this.v.folk.filter(f => !used.has(f.id) && f.mode === "ground"); return l.length ? pick(l) : pick(this.v.folk); }
  add(m: Partial<Wish> & Pick<Wish, "title" | "text" | "hint" | "need" | "check">, id: string, f?: Folk) {
    f ??= this.who();
    const w: Wish = { id, who: f?.name ?? "THE VILLAGE", folk: f?.id, stars: 1, have: 0, born: this.v.tick, ...m };
    if (!w.where && f) w.where = () => { const q = this.v.folk.find(p => p.id === w.folk); return q ? [q.x, q.y + 6, q.z] : null; };
    this.open.push(w); this.bag.push({ k: w.trouble ? "trouble" : "newwish", s: w.id });
  }

  private script(): Maker[] {
    const v = this.v, [vx, vz] = v.land.village;
    const on = (k: string): Wish["check"] => (n, w) => { if (n && n.k === k) w.have++; };
    const self = (id: string) => this.open.find(w => w.id === id);
    const L: Maker[] = [
      { id: "look", ready: () => true, make: () => ({ who: "FIRST THINGS FIRST", folk: -1, title: "Look around", text: "This is your valley. Drag with the right mouse button (or two fingers) to turn it, and scroll (or pinch) to get closer.", hint: "WASD and Q, E work as well.", need: 100, where: () => null, check: () => { const w = self("look"); if (w) w.have = Math.min(100, this.looked * 100); } }) },
      { id: "fire", ready: () => this.granted.includes("look"), make: () => ({ title: "Light the campfire", text: "“Anybody got a light?” Take the MATCH and touch the logs in the middle of the village.", hint: "Pick the match from the bar at the bottom, then click the logs.", need: 1, tool: "match", where: () => { const h = v.hearth(); return [h.x + 3.5, h.y + 5, h.z + 3.5]; }, check: () => { const w = self("fire"); if (w && v.hearth().lit) w.have = 1; } }) },
      { id: "lift", ready: () => this.granted.includes("fire"), make: () => { const f = this.who()!; return { who: f?.name, folk: f?.id, title: "The view from up there", text: `“I'd like to see my house from the sky.” Pick ${f?.name ?? "somebody"} up with the HAND, and lift.`, hint: "Hold the mouse button down on them, move the mouse up, and let go when you like. They bounce.", need: 1, tool: "hand" as ToolId, check: n => { if (n && n.k === "lifted" && n.f?.id === self("lift")?.folk && n.n > 9) self("lift")!.have = 1; } }; } },
      { id: "pond", ready: () => this.granted.includes("fire"), make: () => ({ who: "THREE DUCKS", folk: -1, title: "The pond is dry", text: "“Quack.” (They would like it filled.) Pour WATER into the hollow beside the village.", hint: "Hold the button down over the hollow. A bigger brush pours faster.", need: 70, tool: "water", where: () => [v.pond[0], v.pond[1] + 5, v.pond[2]], check: () => { const w = self("pond"); if (!w || v.tick % 10) return; const n = this.wetIn(v.pond[0], v.pond[1], v.pond[2], 7); if (this.pond0 < 0) this.pond0 = n; w.have = clamp(n - this.pond0, 0, 70); } }) },
      { id: "trees", ready: () => this.granted.includes("pond"), make: () => ({ title: "Somewhere to sit", text: "“It could do with some shade.” Scatter SEEDS on open ground, then water them. Grow three trees.", hint: "Seeds need a little gap from other trees, and just a splash of water.", need: 3, stars: 2, tool: "seed", check: on("tree") }) },
      { id: "island", ready: () => this.granted.includes("lift"), make: () => { const f = this.who()!; if (f) f.islander = true; const [ix, iz] = v.land.island; return { who: f?.name, folk: f?.id, title: "The island", text: `${f?.name ?? "Somebody"} has always wanted a picnic on the island in the lake, but can't stand wet socks. Get them across.`, hint: "Build a WOOD bridge, heap up sand, or just throw them. There is no wrong way.", need: 1, stars: 2, tool: "wood" as ToolId, where: () => { const y = v.w.ground(ix, iz); return [ix + 0.5, y + 12, iz + 0.5]; }, check: () => { const w = self("island"); if (!w || v.tick % 12) return; let q = v.folk.find(p => p.id === w.folk); if (!q) { q = this.who(); if (q) { w.folk = q.id; w.who = q.name; q.islander = true; } return; } q.islander = true; const d = Math.hypot(q.x - ix, q.z - iz); if (d < 8 && q.mode === "ground" && q.y > LAKE_Y) { w.have = 1; q.joy = 100; } else if (v.tick % 90 === 0 && q.mode === "ground" && !q.stun) this.across(q, ix, iz); } }; } },
      { id: "goat", ready: () => this.granted.includes("trees") || this.granted.includes("island"), make: () => { const f = this.who()!; return { who: f?.name, folk: f?.id, title: "Anyone seen my goat?", text: "“I miss my goat.” It is up on the tall rock at the back of the valley. Nobody knows how. Bring it home.", hint: "Pick the goat up with the HAND and carry it (or lob it) to the campfire.", need: 1, stars: 2, tool: "hand" as ToolId, where: () => [v.goat.x, v.goat.y + 6, v.goat.z], check: () => { const w = self("goat"); if (w && v.goat.home) w.have = 1; } }; } },
      { id: "houses", ready: () => this.granted.includes("trees"), make: () => ({ who: "THE VILLAGE", folk: -1, title: "A roof each", text: "They will build by themselves, if they are fed, safe and have trees to cut. Watch over them until there are four houses.", hint: "Grow trees nearby so they needn't go far for wood. You can speed time up, top right.", need: 4, stars: 2, where: () => null, check: () => { const w = self("houses"); if (w) w.have = Math.min(4, v.sites.filter(s => s.beds && s.once).length); } }) },
      { id: "fly", ready: () => this.stars >= 6, make: () => { const f = this.who()!; return { who: f?.name, folk: f?.id, title: "The long jump", text: `“Bet I could fly 50 paces.” Throw ${f?.name ?? "anybody"} (or anybody else) that far.`, hint: "Grab, swing the mouse, let go on the way up. The further the swing, the further they go.", need: 50, stars: 2, tool: "hand" as ToolId, check: n => { const w = self("fly"); if (w && n && n.k === "landed" && n.f) w.have = Math.max(w.have, Math.min(50, Math.round(n.n))); } }; } },
      { id: "gold", ready: () => this.stars >= 7, make: () => ({ title: "Something glitters", text: "“There's gold in that mountain, my gran said.” DIG, or blast with GUNPOWDER, until 25 lumps of it are out in the open.", hint: "Pour a heap of gunpowder against the rock, then touch it with a match from the edge.", need: 25, stars: 2, tool: "gunpowder", where: () => { const [x, z] = v.land.peak; return [x, v.w.ground(x, z) + 6, z]; }, check: () => { const w = self("gold"); if (w && v.tick % 40 === 0) w.have = Math.min(25, Math.max(0, this.goldOpen() - this.gold0)); } }) },
      { id: "bounce", ready: () => this.unlocked.has("moss") && this.stars >= 8, make: () => ({ title: "Boing", text: "“What does that green stuff do?” Paint a patch of SPRINGMOSS and drop people on it. Five good bounces.", hint: "Lift somebody up over the moss and let go. They keep bouncing.", need: 5, stars: 1, tool: "moss", check: on("bounce") }) },
      { id: "breakfast", ready: () => this.unlocked.has("honey"), make: () => ({ title: "Breakfast", text: "“Honey. HONEY. Is that too much to ask?” Spill some HONEY where they walk, and let three of them find it.", hint: "Around the campfire is a good place. A little goes a long way.", need: 3, tool: "honey", check: on("honey") }) },
      { id: "wheat", ready: () => v.sites.some(s => s.kind === "farm" && s.once) && this.unlocked.has("rain"), make: () => ({ title: "Rain, please", text: "“The wheat's gone thirsty.” Send a RAIN cloud over the field, and see 30 stalks ripen.", hint: "Rain and wet ground ripen wheat three times as fast.", need: 30, tool: "rain", where: () => { const s = v.sites.find(q => q.kind === "farm" && q.once); return s ? [s.x + s.w / 2, s.y + 7, s.z + s.d / 2] : null; }, check: on("wheat") }) },
      { id: "show", ready: () => this.unlocked.has("firework") && (v.hour > 0.72 || v.hour < 0.1), make: () => { const f = this.who()!; return { who: f?.name, folk: f?.id, title: "It's my birthday", text: `${f?.name ?? "Somebody"} is ${20 + irnd(50)} today. Five FIREWORKS over the village, please.`, hint: "One click, one rocket.", need: 5, stars: 2, tool: "firework" as ToolId, check: on("firework") }; } },
      { id: "window", ready: () => this.unlocked.has("lightning"), make: () => ({ title: "A window", text: "“I hear sand turns to GLASS if you hit it hard enough.” Make 25 panes out of sand.", hint: "Throw LIGHTNING at a beach. Lava does it too, slowly.", need: 25, stars: 2, tool: "lightning", check: n => { const w = self("window"); if (w && n?.k === "glass") w.have++; } }) },
      { id: "town", ready: () => this.granted.includes("houses"), make: () => ({ who: "THE VILLAGE", folk: -1, title: "Room for more", text: "New people drop in whenever there is a spare bed and something to eat. Grow to sixteen.", hint: "Food matters: berries, wheat, fish. Keep the fires in the campfire, not on the roofs.", need: 16, stars: 3, where: () => null, check: () => { const w = self("town"); if (w) w.have = Math.min(16, v.folk.length); } }) },
      { id: "ideas", ready: () => this.granted.includes("houses"), make: () => ({ who: "THE VILLAGE", folk: -1, title: "Put ideas in their heads", text: "Well-fed folk think of things, but something has to happen first. Open the BOOK to see what might give them six ideas.", hint: "Rubble gives them masonry. Fire gives them buckets. A swim gives them fishing.", need: 6, stars: 2, where: () => null, check: () => { const w = self("ideas"); if (w) w.have = Math.min(6, v.ideas.size); } }) },
      { id: "duck", ready: () => v.sites.some(s => s.kind === "duck"), make: () => ({ who: "EVERYBODY", folk: -1, title: "THE GOLDEN DUCK", text: "They are building it at last. It wants a great deal of gold: uncover all you can, wherever there is rock.", hint: "Gold lies in the mountain, the cave, the tall rock and deep down everywhere. Meteors bring some too.", need: 100, stars: 5, where: () => { const s = v.sites.find(q => q.kind === "duck"); return s ? [s.x + 6.5, s.y + 22, s.z + 6.5] : null; }, check: () => { const w = self("duck"), s = v.sites.find(q => q.kind === "duck"); if (w && s) { w.have = s.once ? 100 : Math.min(99, Math.round((s.built / s.cells.length) * 100)); } } }) },
    ];
    /* these come round again */
    const again: [string, () => boolean, () => ReturnType<Maker["make"]>][] = [
      ["trees2", () => v.w.trees.length < 34, () => ({ title: "Running out of trees", text: "“We may have got carried away with the axe.” Grow five more trees.", hint: "Scatter seeds, then send rain.", need: 5, tool: "seed", check: on("tree") })],
      ["hungry2", () => v.stock.food < v.folk.length * 0.5, () => ({ title: "Bare cupboards", text: "“Is there anything? Anything at all?” Get the pantry up to 20 meals.", hint: "Rain on the fields, breadberry bushes near the houses, honey on the path.", need: 20, tool: "berry", check: () => { const w = self("hungry2"); if (w) w.have = Math.min(20, v.stock.food); } })],
      ["show2", () => v.hour > 0.76 && this.unlocked.has("firework"), () => ({ title: "Something for the evening", text: "“Do the sparkly thing again!” Four fireworks.", hint: "One click, one rocket.", need: 4, tool: "firework", check: on("firework") })],
      ["fly2", () => this.unlocked.has("popseed"), () => ({ title: "Higher!", text: `“I want to see the top of the sky.” Get somebody into space.`, hint: "Popseed under a pond, a good blast, or a very good throwing arm.", need: 1, stars: 2, tool: "hand", check: on("space") })],
      ["ducks2", () => v.ducks.length < 10, () => ({ title: "Tiny ducks", text: "“They'd have ducklings if they were fed.” Scatter SEEDS by the ducks until there are two ducklings.", hint: "Three seeds to a duck.", need: 2, tool: "seed", check: on("duckling") })],
      ["bath2", () => this.unlocked.has("soap"), () => ({ title: "Bath night", text: "“You could plant turnips behind their ears.” SOAP plus water. Get four of them foamy.", hint: "Sprinkle soap on a puddle near the campfire.", need: 4, tool: "soap", check: on("bath") })],
    ];
    for (const [id, ready, make] of again) L.push({ id, ready: () => this.stars >= 13 && ready(), make });
    void vx; void vz;
    return L;
  }
  private gold0 = 0; private pond0 = -1;
  /* the wishes hold on to all sorts of things, so what is kept is only which they were, and how far along */
  keep() { return { stars: this.stars, granted: this.granted, found: this.found, unlocked: this.unlocked, sandbox: this.sandbox, won: this.won, looked: this.looked, troubleT: Math.max(this.troubleT, TPS * 40), troubles: this.troubles, level: this.level, winterDeaths: this.winterDeaths, gold0: this.gold0, pond0: this.pond0,
    open: this.open.filter(w => !w.trouble && !w.done).map(w => ({ id: w.id, who: w.who, folk: w.folk, text: w.text, have: w.have, born: w.born })) }; }
  restore(d: ReturnType<Wishes["keep"]>) {
    const { open, ...rest } = d; Object.assign(this, rest); this.open = [];
    for (const o of open) { const m = this.makers.find(q => q.id === o.id); if (!m) continue; const f = this.v.folk.find(q => q.id === o.folk) ?? (o.folk === -1 ? undefined : this.who()); if (o.id === "goat" && this.v.goat.home) continue; this.add({ ...m.make(), who: o.who, text: o.text, have: o.have, folk: o.folk }, o.id, f); const w = this.open[this.open.length - 1]; w.born = o.born; if (f && o.folk !== -1) { w.folk = f.id; w.who = f.name; } }
    this.bag.length = 0;
  }
  private wetIn(x: number, y: number, z: number, r: number) { let n = 0; for (let dy = -6; dy <= 2; dy++) for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) { const c = this.v.w.get(x + dx, y + dy, z + dz); if (c === M.WATER || c === M.ICE) n++; } return n; }
  goldOpen() { const m = this.v.w.m; let n = 0; for (let y = 1; y < 58; y++) for (let z = 1; z < D - 1; z++) { let i = at(1, y, z); for (let x = 1; x < W - 1; x++, i++) if (m[i] === M.GOLD && (m[i + 1] === 0 || m[i - 1] === 0 || m[i + W + 2] === 0 || m[i - W - 2] === 0 || m[i + (W + 2) * (D + 2)] === 0)) n++; } return n; }
  /* off to the island, if there is a dry way */
  private across(f: Folk, ix: number, iz: number) {
    const v = this.v, y = v.nav.surface(ix + 1, iz + 1); if (y < 0 || f.job === "cross") return;
    const p = v.nav.path(f.x, f.y, f.z, ix + 1, y, iz + 1, { dry: true, near: 4, max: 16000 });
    if (p) { v.drop(f); f.job = "cross"; f.doing = "off to the island!"; v.say(f, "there's a way across!", true); f.task = (function* () { let k = 0; for (const i of p) { const [X, Y, Z] = v.xyz(i); if (k++ && !v.nav.stand(X, Y, Z)) return; for (let q = 0; q < 60; q++) { const dx = X + 0.5 - f.x, dz = Z + 0.5 - f.z, d = Math.hypot(dx, dz); if (d < 0.1 && Math.abs(f.y - Y) < 0.6) break; f.anim = "walk"; f.yaw = Math.atan2(dx, dz); const s = Math.min(d, 0.13); if (d > 0) { f.x += dx / d * s; f.z += dz / d * s; } f.moved = s; f.gait += s * 2.6; f.y += clamp(Y - f.y, -0.34, 0.3); yield 0; } } })(); }
  }

  step() {
    const v = this.v;
    if (!this.gold0 || (v.tick < 300 && v.tick % 30 === 0)) this.gold0 = this.goldOpen();
    if (v.tick % 60 === 0 && v.tick > 300 && !this.found.has("gold") && (v.seenOf.dug || v.seenOf.boom || v.seenOf.meteor || v.seenOf.stone) && this.goldOpen() > this.gold0 + 2) v.note("goldseen");
    for (const n of v.notes) {
      for (const w of this.open) if (!w.done) w.check(n, w);
      for (const d of DISCOVERIES) if (d.on === n.k && !this.found.has(d.id) && (!d.min || n.n >= d.min) && !(d.id === "steam" && v.tick < 300) && !(d.id === "tree" && v.tick < 5)) {
        this.found.add(d.id); this.bag.push({ k: "found", s: d.id, x: n.x, y: n.y, z: n.z }); this.star(1, n.x, n.y, n.z);
      }
      if (n.k === "death" && v.winter > 0.4) this.winterDeaths++;
      if (n.k === "built" && n.s === "duck" && !this.won) { this.won = true; this.bag.push({ k: "win", s: "" }); }
    }
    v.notes.length = 0;
    for (let k = this.open.length - 1; k >= 0; k--) {
      const w = this.open[k];
      if (w.done) { if (v.tick - w.done > TPS * 3) { this.open.splice(k, 1); this.cool = Math.max(this.cool, TPS * 2); } continue; }
      w.check(null, w);
      if (w.have >= w.need) {
        w.done = v.tick; this.granted.push(w.id); this.bag.push({ k: "wish", s: w.id, n: w.stars }); const p = w.where?.(); this.star(w.stars, p?.[0], p?.[1], p?.[2]);
        const f = v.folk.find(q => q.id === w.folk); if (f && f.mode === "ground" && f.job !== "sleep") { v.drop(f); f.job = "cheer"; f.joy = 100; v.say(f, "ooh", true); if (w.id !== "island") f.islander = false; }
      } else if (w.over?.()) { this.open.splice(k, 1); this.bag.push({ k: "newwish", s: "" }); }
    }
    if (!this.sandbox && --this.cool <= 0 && this.open.filter(w => !w.trouble && !w.done).length < 3 && v.folk.length) {
      const scripted = this.makers.find(m => !this.granted.includes(m.id) && !this.open.some(w => w.id === m.id) && !/2$/.test(m.id) && m.ready());
      const rest = this.makers.filter(m => /2$/.test(m.id) && !this.open.some(w => w.id === m.id) && this.granted.slice(-2).every(g => g !== m.id) && m.ready());
      const m = scripted ?? (this.open.length < 2 && rest.length ? pick(rest) : null);
      if (m) { const q = m.make(), f = q.folk === -1 ? undefined : v.folk.find(p => p.id === q.folk) ?? this.who(); this.add(q.folk === -1 ? { ...q } : { ...q, who: f?.name, folk: f?.id }, m.id, f); }
      this.cool = TPS * (this.stars < 4 ? 1 : 5);
    }
    if (!this.sandbox) this.trouble();
    let l = 0; for (const [n] of Wishes.LEVELS) if (v.folk.length >= n) l++;
    if (l > this.level) { this.level = l; if (l > 2) { this.bag.push({ k: "level", s: this.rank }); this.star(1); } }
    if (v.ideas.has("rockets") && v.hour > 0.8 && v.hour < 0.86 && v.tick % 200 === 0 && v.folk.length) { const [x, z] = v.land.village; v.rocket(x + rnd(-12, 12), z + rnd(-14, 4)); }
  }

  /* ---- trouble ---- */
  private trouble() {
    const v = this.v;
    if (this.open.some(w => w.trouble)) return;
    if (v.season === "winter" && v.winter > 0.9 && !this.granted.includes("winter" + Math.floor(v.year / (TPS * 840)))) {
      const id = "winter" + Math.floor(v.year / (TPS * 840)), d0 = this.winterDeaths, p0 = v.folk.length;
      this.add({ who: "TROUBLE", folk: -1, title: "A hard frost", text: "It is bitter out. Keep everybody warm until the thaw: the campfire lit, food in the pantry, a roof for each.", hint: "LANTERNS and fires warm whoever is near. Clear snow off paths with a match.", stars: 3, need: 100, trouble: true, where: () => { const h = v.hearth(); return [h.x + 3.5, h.y + 6, h.z + 3.5]; },
        check: () => { const w = this.open.find(q => q.id === id); if (!w) return; if (v.season !== "winter") { w.have = 100; if (this.winterDeaths > d0) w.stars = 1; } else w.have = Math.min(99, Math.round(100 - (v.seasonLeft / 160) * 100)); } }, id);
      void p0; return;
    }
    if (--this.troubleT > 0 || v.folk.length < 5) return;
    const early = v.ideas.has("watch"), houses = () => v.sites.filter(s => s.beds && s.once && s.built > s.cells.length * 0.7).length, h0 = houses(), kind = this.troubles++ % 3;
    this.troubleT = TPS * 60 * 5; v.note("disaster");
    const warn = TPS * (early ? 55 : 32), t0 = v.tick; v.cue("bell", v.hearth().x, v.hearth().y, v.hearth().z, early ? 1 : 0);
    if (kind === 0) {
      /* the hill */
      const [px, pz] = v.land.peak, [vx, vz] = v.land.village, a = Math.atan2(vx - px, vz - pz); let x = px, z = pz;
      for (let r = 10; r < 30; r++) { const X = Math.round(px + Math.sin(a) * r), Z = Math.round(pz + Math.cos(a) * r); if (v.w.ground(X, Z) < 36) break; x = X; z = Z; }
      v.vent = { x: x + 0.5, y: v.w.ground(x, z) + 1, z: z + 0.5, t: warn + TPS * 34, warn };
      this.add({ who: "TROUBLE", folk: -1, title: "The hill is grumbling", text: "Lava is coming out of the mountain, on the village side. Turn it aside with a wall or a ditch, or meet it with water. Don't lose a house.", hint: "Water turns lava to stone, and that stone makes a fine wall. RAIN works. So does digging a trench.", stars: 3, need: 100, trouble: true, tool: "water", where: () => [x, v.w.ground(x, z) + 7, z],
        check: () => { const w = this.open.find(q => q.id === "lava"); if (!w) return; const gone = (v.tick - t0) / (warn + TPS * 50); w.have = Math.min(99, Math.round(gone * 100)); if (gone >= 1) { w.have = 100; if (houses() < h0) w.stars = 1; } } }, "lava");
    } else if (kind === 1) {
      const [vx, vz] = v.land.village;
      setStorm(v, vx + 14, vz - 6, warn);
      this.add({ who: "TROUBLE", folk: -1, title: "A thunderstorm", text: "Lightning is coming, and thatch burns. Have WATER ready and put the fires out before they spread.", hint: "RAIN over a burning roof does it quickly. A village that knows about buckets will help.", stars: 3, need: 100, trouble: true, tool: "water", where: () => { const a = v.alarm; return a && v.tick - a.t < 200 ? [a.x, a.y + 8, a.z] : null; },
        check: () => { const w = this.open.find(q => q.id === "storm"); if (!w) return; const gone = (v.tick - t0) / (TPS * 58), burning = v.sites.some(s => s.alarm); w.have = Math.min(99, Math.round(gone * 100)); if (gone >= 1 && !burning) { w.have = 100; if (houses() < h0) w.stars = 1; } } }, "storm");
    } else {
      const [vx, vz] = v.land.village; let n = 0;
      this.add({ who: "TROUBLE", folk: -1, title: "Falling stars", text: "Something is falling out of the sky. It will hit hard, burn, and leave gold behind. Put the fires out.", hint: "Pick people up and move them out of the way of the whistling.", stars: 3, need: 4, trouble: true, tool: "hand", where: () => { const m = v.meteors[0]; return m ? [m.x, m.y, m.z] : null; },
        check: () => { const w = this.open.find(q => q.id === "stars"); if (!w) return; const k = Math.floor((v.tick - t0 - warn) / (TPS * 7)); if (k >= 0 && n < 4 && k >= n) { n++; const a = Math.random() * 6.28, r = 26 + Math.random() * 26; v.meteor(clamp(vx + Math.cos(a) * r, 8, W - 9), clamp(vz + Math.sin(a) * r, 8, D - 9), 5); } w.have = Math.min(4, v.meteors.length ? n - 1 : n); } }, "stars");
    }
  }
}
function setStorm(v: Valley, x: number, z: number, _warn: number) { v.cloud(clamp(x, 10, W - 10), clamp(z, 10, D - 10), "storm", TPS * 46); }
