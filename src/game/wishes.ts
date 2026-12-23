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
  ["hand", 0], ["dig", 0], ["sand", 0], ["water", 0], ["seed", 0], ["match", 0], ["wood", 0], ["stone", 2], ["rain", 4], ["honey", 6], ["gunpowder", 8], ["moss", 10], ["firework", 12], ["popseed", 14], ["lightning", 16], ["lamp", 18], ["oil", 20], ["snow", 22],
  ["berry", 24], ["ice", 26], ["lava", 28], ["duck", 30], ["glass", 32], ["soap", 34], ["turf", 36], ["acid", 38], ["spring", 40], ["drain", 40], ["glowcap", 42], ["gas", 44], ["peasant", 46], ["cloner", 48], ["thermite", 51], ["meteor", 55], ["nuke", 60],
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
  verdict?: string; failed?: boolean; frame?: () => [number, number, number, number, number] | null;
}
type Maker = { id: string; ready: () => boolean; make: () => Partial<Wish> & Pick<Wish, "title" | "text" | "hint" | "need" | "check"> };

export class Wishes {
  v: Valley; stars = 0; open: Wish[] = []; granted: string[] = []; found = new Set<string>(); unlocked = new Set<ToolId>(); fresh = new Set<ToolId>();
  sandbox = false; won = false; bag: { k: "star" | "tool" | "found" | "wish" | "trouble" | "win" | "level" | "newwish" | "paces" | "verdict" | "gain"; s: string; n?: number; x?: number; y?: number; z?: number }[] = [];
  looked = 0; cool = TPS * 2; troubleT = TPS * 60 * 6; troubles = 0; level = 0; winterDeaths = 0;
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
  get rank() { let s = "a camp"; for (const [n, k] of Wishes.LEVELS) if (this.v.folk.length >= n) s = k; return s; }

  star(n: number, x?: number, y?: number, z?: number) {
    this.stars += n; if (n > 0) this.bag.push({ k: "star", s: "", n, x, y, z }); if (!this.sandbox) this.v.room = Math.min(26, 6 + Math.floor(this.stars * 0.55));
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
    const on = (k: string): Wish["check"] => (n, w) => { if (n && n.k === k && this.mine(n)) w.have++; };
    const self = (id: string) => this.open.find(w => w.id === id);
    const L: Maker[] = [
      { id: "look", ready: () => true, make: () => ({ who: "FIRST THINGS FIRST", folk: -1, title: "Look around", text: "This is your valley. Drag with the right mouse button to turn it, and scroll to get closer.", hint: "WASD and Q, E work as well.", need: 100, where: () => null, check: () => { const w = self("look"); if (w) w.have = Math.min(100, this.looked * 100); } }) },
      { id: "fire", ready: () => this.granted.includes("look"), make: () => ({ title: "Light the campfire", text: "“Anybody got a light?” Take the MATCH and touch the logs in the middle of the village.", hint: "Pick the match from the bar at the bottom, then click the logs.", need: 1, tool: "match", where: () => { const h = v.hearth(); return [h.x + 3.5, h.y + 5, h.z + 3.5]; }, check: () => { const w = self("fire"); const h = v.hearth(); if (w && h.lit && this.near(h.x + 3, h.z + 3, 14, 40)) w.have = 1; } }) },
      { id: "lift", ready: () => this.granted.includes("fire"), make: () => { const f = this.who()!; return { who: f?.name, folk: f?.id, title: "The view from up there", text: `“I'd like to see my house from the sky.” Pick ${f?.name ?? "somebody"} up with the HAND, and lift.`, hint: "Hold the mouse button down on them, move the mouse up, and let go when you like. They bounce.", need: 1, tool: "hand" as ToolId, check: n => { if (n && n.k === "lifted" && n.f?.id === self("lift")?.folk && n.n > 9) self("lift")!.have = 1; } }; } },
      { id: "plot", ready: () => this.granted.includes("lift"), make: () => { const f = v.folk.find(q => !q.home) ?? this.who()!; return { who: f?.name, folk: f?.id, title: "Somewhere to live", text: `“I've been sleeping under a duck.” Press BUILD, choose a house, and pick a good spot for ${f?.name ?? "them"}. They do the rest.`, hint: "Flat ground near the trees saves them a walk. T turns the house round.", need: 1, stars: 1, where: () => [vx, v.w.ground(vx, vz) + 8, vz + 10], check: n => { const w = self("plot"); if (w && n?.k === "ordered" && n.s?.includes("house")) w.have = 1; } }; } },
      { id: "pond", ready: () => this.granted.includes("fire"), make: () => ({ who: "THREE DUCKS", folk: -1, title: "The duck pond is dry", text: "“Quack.” (The big lake is full of fish, and fish are rude.) Pour WATER into the small sandy hollow by the village.", hint: "Hold the button down over the hollow. A bigger brush pours faster.", need: 70, tool: "water", where: () => [v.pond[0], v.pond[1] + 5, v.pond[2]], check: () => { const w = self("pond"); if (!w || v.tick % 10) return; const n = this.wetIn(v.pond[0], v.pond[1], v.pond[2], 7); if (this.pond0 < 0) this.pond0 = n; /* what the rain brings does not count */ else if (n - this.pond0 > w.have && !this.near(v.pond[0], v.pond[2], 16, 20)) this.pond0 = n - w.have; w.have = clamp(n - this.pond0, 0, 70); } }) },
      { id: "trees", ready: () => this.granted.includes("pond"), make: () => ({ title: "Somewhere to sit", text: "“It could do with some shade.” Scatter SEEDS on open ground, then water them. Grow three trees.", hint: "Seeds need a little gap from other trees, and just a splash of water.", need: 3, stars: 2, tool: "seed", check: on("tree") }) },
      { id: "island", ready: () => this.granted.includes("lift"), make: () => { const f = this.who()!; if (f) f.islander = true; const [ix, iz] = v.land.island; return { who: f?.name, folk: f?.id, title: "The island", text: `${f?.name ?? "Somebody"} has always wanted a picnic on the island in the lake, but can't stand wet socks. Get them across.`, hint: "Build a WOOD bridge, heap up sand, or just throw them. There is no wrong way.", need: 1, stars: 2, tool: "wood" as ToolId, where: () => { const y = v.w.ground(ix, iz); return [ix + 0.5, y + 12, iz + 0.5]; }, check: () => { const w = self("island"); if (!w || v.tick % 12) return; let q = v.folk.find(p => p.id === w.folk); if (!q) { q = this.who(); if (q) { w.folk = q.id; w.who = q.name; q.islander = true; } return; } q.islander = true; const d = Math.hypot(q.x - ix, q.z - iz); if (d < 8 && q.mode === "ground" && q.y > LAKE_Y && (v.tick - (q.handT ?? -9999) < TPS * 90 || this.near(ix, iz, 46, 900, "wood", "stone", "sand", "ice", "glass", "snow", "dig", "gunpowder", "popseed"))) { w.have = 1; q.joy = 100; w.verdict = v.tick - (q.handT ?? -9999) < TPS * 90 ? `${q.name} landed on the island` : `${q.name} walked over, with dry socks`; } else if (v.tick % 90 === 0 && q.mode === "ground" && !q.stun) this.across(q, ix, iz); } }; } },
      { id: "goat", ready: () => this.granted.includes("trees") || this.granted.includes("island"), make: () => { const f = this.who()!; return { who: f?.name, folk: f?.id, title: "Anyone seen my goat?", text: "“I miss my goat.” It is up on the tall rock at the back of the valley. Nobody knows how. Bring it home.", hint: "Pick the goat up with the HAND and carry it (or lob it) to the campfire.", need: 1, stars: 2, tool: "hand" as ToolId, where: () => [v.goat.x, v.goat.y + 6, v.goat.z], check: () => { const w = self("goat"); if (w && v.goat.home) w.have = 1; } }; } },
      { id: "houses", ready: () => this.granted.includes("trees"), make: () => ({ who: "THE VILLAGE", folk: -1, title: "A roof each", text: "BUILD houses until there are four with a roof on. A house is 45 wood or so, and two beds.", hint: "Short of wood? Click the logs in the top left corner, and everybody goes for wood first.", need: 4, stars: 2, where: () => null, check: () => { const w = self("houses"); if (w) w.have = Math.min(4, v.sites.filter(s => s.beds && s.once).length); } }) },
      { id: "fly", ready: () => this.stars >= 6, make: () => { const f = this.who()!; return { who: f?.name, folk: f?.id, title: "The long jump", text: `“Bet I could fly 60 paces.” Throw ${f?.name ?? "anybody"} (or anybody else) that far.`, hint: "Grab, swing the mouse, let go on the way up. The further the swing, the further they go.", need: 60, stars: 2, tool: "hand" as ToolId, check: n => { const w = self("fly"); if (w && n && n.k === "landed" && n.f && this.mine(n)) w.have = Math.max(w.have, Math.min(60, Math.round(n.n))); } }; } },
      { id: "gold", ready: () => this.unlocked.has("gunpowder"), make: () => ({ title: "Something glitters", text: "“There's gold in that mountain, my gran said.” DIG, or blast with GUNPOWDER, until 25 lumps of it are out in the open.", hint: "Pour a heap of gunpowder against the rock, then touch it with a match from the edge.", need: 25, stars: 2, tool: "gunpowder", where: () => { const [x, z] = v.land.peak; return [x, v.w.ground(x, z) + 6, z]; }, check: () => { const w = self("gold"); if (w && v.tick % 40 === 0) { const g = this.goldOpen(); if (this.gold1 >= 0 && this.blasting()) w.have = Math.min(25, w.have + Math.max(0, g - this.gold1)); this.gold1 = g; } } }) },
      { id: "bounce", ready: () => this.unlocked.has("moss"), make: () => ({ title: "Boing", text: "“What does that green stuff do?” Paint a patch of SPRINGMOSS and drop people on it. Five good bounces.", hint: "The higher you let go, the higher they bounce. Every bounce counts.", need: 5, stars: 2, tool: "moss", check: on("bounce") }) },
      { id: "breakfast", ready: () => this.unlocked.has("honey"), make: () => ({ title: "Breakfast", text: "“Honey. HONEY. Is that too much to ask?” Spill some HONEY where they walk, and let three of them find it.", hint: "Around the campfire is a good place. A little goes a long way.", need: 3, tool: "honey", check: on("honey") }) },
      { id: "wheat", ready: () => v.sites.some(s => s.kind === "farm" && s.once) && this.unlocked.has("rain"), make: () => ({ title: "Rain, please", text: "“The wheat's gone thirsty.” Send a RAIN cloud over the field, and see 30 stalks ripen.", hint: "Rain and wet ground ripen wheat three times as fast.", need: 30, tool: "rain", where: () => { const s = v.sites.find(q => q.kind === "farm" && q.once); return s ? [s.x + s.w / 2, s.y + 7, s.z + s.d / 2] : null; }, check: on("wheat") }) },
      { id: "show", ready: () => this.unlocked.has("firework") && (v.hour > 0.72 || v.hour < 0.1), make: () => { const f = this.who()!; return { who: f?.name, folk: f?.id, title: "It's my birthday", text: `${f?.name ?? "Somebody"} is ${20 + irnd(50)} today. Five FIREWORKS over the village, please.`, hint: "One click, one rocket.", need: 5, stars: 2, tool: "firework" as ToolId, check: on("firework") }; } },
      { id: "window", ready: () => this.unlocked.has("lightning"), make: () => ({ title: "A window", text: "“I hear sand turns to GLASS if you hit it hard enough.” Make 25 panes out of sand.", hint: "Throw LIGHTNING at a beach. Lava does it too, slowly.", need: 25, stars: 2, tool: "lightning", check: n => { const w = self("window"); if (w && n?.k === "glass") w.have++; } }) },
      { id: "town", ready: () => this.granted.includes("houses"), make: () => ({ who: "THE VILLAGE", folk: -1, title: "Room for more", text: "Word gets round about a valley where wishes come true. The more stars you have, the more people come. Grow to sixteen.", hint: "They need a bed and something to eat as well: trees for wood, rain for wheat.", need: 16, stars: 3, where: () => null, check: () => { const w = self("town"); if (w) w.have = Math.min(16, v.folk.length); } }) },
      { id: "ideas", ready: () => this.granted.includes("houses"), make: () => ({ who: "THE VILLAGE", folk: -1, title: "Put ideas in their heads", text: "Well-fed folk think of things, but something has to happen first. Open the BOOK to see what would give them the next few.", hint: "Rubble gives them masonry. Fire gives them buckets. A swim gives them fishing.", need: 8, stars: 2, where: () => null, check: () => { const w = self("ideas"); if (w) w.have = Math.min(8, v.ideas.size); } }) },
      { id: "duck", ready: () => v.sites.some(s => s.kind === "duck"), make: () => ({ who: "EVERYBODY", folk: -1, title: "THE GOLDEN DUCK", text: "They are building it at last. It wants a great deal of gold: uncover all you can, wherever there is rock.", hint: "Gold lies in the mountain, the cave, the tall rock and deep down everywhere. Meteors bring some too.", need: 100, stars: 5, where: () => { const s = v.sites.find(q => q.kind === "duck"); return s ? [s.x + 6.5, s.y + 22, s.z + 6.5] : null; }, check: () => { const w = self("duck"), s = v.sites.find(q => q.kind === "duck"); if (w && s) { w.have = s.once ? 100 : Math.min(99, Math.round((s.built / s.cells.length) * 100)); } } }) },
    ];
    const seat = v.land.peak, tall = (f: Folk) => { let n = 0; const x = Math.floor(f.x), z = Math.floor(f.z); for (let y = Math.round(f.y) - 1; y > 0; y--) { const c = v.w.get(x, y, z); if (c !== M.PLANK && c !== M.BRICK && c !== M.GLASS && c !== M.ICE) break; n++; } return n; };
    L.splice(L.length - 1, 0,
      { id: "summit", ready: () => this.granted.includes("fly") || this.stars >= 14, make: () => { const f = this.who()!; return { who: f?.name, folk: f?.id, title: "On top of the world", text: `“Nobody has ever stood on top of the mountain.” Put ${f?.name ?? "somebody"} (or anybody) on the very top, and let them stand there.`, hint: "Carry them up: hold, lift with SPACE, and set them down gently.", need: 1, stars: 2, tool: "hand" as ToolId, where: () => [seat[0], v.w.ground(seat[0], seat[1]) + 8, seat[1]], check: () => { const w = self("summit"); if (!w || v.tick % 10) return; const top = v.w.ground(seat[0], seat[1]), q = v.folk.find(p => p.mode === "ground" && !p.stun && Math.hypot(p.x - seat[0], p.z - seat[1]) < 9 && p.y > top - 7 && v.tick - (p.handT ?? -9999) < TPS * 60); if (q) { w.have = 1; q.joy = 100; v.say(q, "nohands", true); } } }; } },
      { id: "lamps", ready: () => this.unlocked.has("lamp"), make: () => ({ title: "Afraid of the dark", text: "“It isn't the dark. It's what's IN it.” Put up four LANTERNS around the village.", hint: "Close to the paths is best. They keep people warm in winter, too.", need: 4, stars: 2, tool: "lamp", check: on("lamp") }) },
      { id: "dive", ready: () => this.stars >= 18, make: () => ({ title: "Cannonball!", text: "“Last one in is a turnip.” Throw three people into the lake, from at least 20 paces off.", hint: "A flick up and away. Watch where they land.", need: 3, stars: 2, tool: "hand", where: () => [v.land.lake[0], LAKE_Y + 8, v.land.lake[1]], check: (n, w) => { if (n && n.k === "landed" && n.s === "water" && n.n >= 20 && this.mine(n)) w.have++; } }) },
      { id: "tower", ready: () => this.stars >= 22, make: () => ({ title: "A room with a view", text: "“I want to look DOWN on the trees.” Build a tower of WOOD, STONE or anything, 14 high, and stand somebody on top.", hint: "Hold the button still and the stack grows. Then carry somebody up and set them down.", need: 14, stars: 3, tool: "stone", check: () => { const w = self("tower"); if (!w || v.tick % 10) return; for (const f of v.folk) if (f.mode === "ground") w.have = Math.max(w.have, Math.min(14, tall(f))); } }) },
      { id: "rink", ready: () => this.unlocked.has("ice"), make: () => ({ title: "The ducks want to skate", text: "“Quack.” (Indoors, ideally, but the pond will do.) Lay sixty blocks of ICE.", hint: "Drag the ice over the water. It melts in summer, so be quick about it.", need: 60, stars: 2, tool: "ice", where: () => [v.pond[0], v.pond[1] + 5, v.pond[2]], check: (n, w) => { if (n && n.k === "painted" && n.s === String(M.ICE)) w.have += n.n; } }) },
      { id: "further", ready: () => this.granted.includes("fly") && this.stars >= 26, make: () => ({ title: "The longer jump", text: "“SIXTY paces? My gran did sixty paces.” Get somebody to fly a hundred and twenty.", hint: "Throw them from one corner of the valley to the other. Or use gunpowder.", need: 120, stars: 3, tool: "hand", check: n => { const w = self("further"); if (w && n && n.k === "landed" && n.f && this.mine(n)) w.have = Math.max(w.have, Math.min(120, Math.round(n.n))); } }) },
    );
    /* these come round again */
    const again: [string, () => boolean, () => ReturnType<Maker["make"]>][] = [
      ["trees2", () => v.w.trees.length < 34, () => ({ title: "Running out of trees", text: "“We may have got carried away with the axe.” Grow five more trees.", hint: "Scatter seeds, then send rain.", need: 5, tool: "seed", check: on("tree") })],
      ["hungry2", () => v.stock.food < v.folk.length * 0.5, () => ({ title: "Bare cupboards", text: "“Is there anything? Anything at all?” Get the pantry up to 20 meals.", hint: "Rain on the fields, breadberry bushes near the houses, honey on the path.", need: 20, tool: "berry", check: () => { const w = self("hungry2"); if (w) w.have = Math.min(20, v.stock.food); } })],
      ["show2", () => v.hour > 0.76 && this.unlocked.has("firework"), () => ({ title: "Something for the evening", text: "“Do the sparkly thing again!” Four fireworks.", hint: "One click, one rocket.", need: 4, tool: "firework", check: on("firework") })],
      ["fly2", () => this.unlocked.has("popseed"), () => ({ title: "Higher!", text: `“I want to see the top of the sky.” Get somebody into space.`, hint: "Popseed under a pond, a good blast, or a very good throwing arm.", need: 1, stars: 2, tool: "hand", check: on("space") })],
      ["ducks2", () => v.ducks.length < 10, () => ({ title: "Tiny ducks", text: "“They'd have ducklings if they were fed.” Scatter SEEDS by the ducks until there are two ducklings.", hint: "Three seeds to a duck.", need: 2, tool: "seed", check: on("duckling") })],
      ["bath2", () => this.unlocked.has("soap"), () => ({ title: "Bath night", text: "“You could plant turnips behind their ears.” SOAP plus water. Get four of them foamy.", hint: "Sprinkle soap on a puddle near the campfire.", need: 4, tool: "soap", check: on("bath") })],
    ];
    for (const [id, ready, make] of again) L.push({ id, ready: () => this.stars >= 12 && ready(), make });
    void vx; void vz;
    return L;
  }
  private gold0 = 0; private pond0 = -1;
  private blasting() { const t = this.v.tick - TPS * 25; return this.acts.some(a => a.t >= t && /dig|match|gunpowder|lightning|meteor|nuke|thermite|acid|popseed|gas|lava/.test(a.k)); }
  /* the wishes hold on to all sorts of things, so what is kept is only which they were, and how far along */
  keep() { return { stars: this.stars, granted: this.granted, found: this.found, unlocked: this.unlocked, sandbox: this.sandbox, won: this.won, looked: this.looked, troubleT: Math.max(this.troubleT, TPS * 40), troubles: this.troubles, level: this.level, winterDeaths: this.winterDeaths, gold0: this.gold0, pond0: this.pond0, bar: this.bar, spare: this.spare, record: this.record,
    open: this.open.filter(w => !w.trouble && !w.done).map(w => ({ id: w.id, who: w.who, folk: w.folk, text: w.text, have: w.have, born: w.born })) }; }
  restore(d: ReturnType<Wishes["keep"]>) {
    const { open, ...rest } = d; Object.assign(this, rest); this.open = []; if (!this.sandbox) this.v.room = Math.min(26, 6 + Math.floor(this.stars * 0.55)); this.v.gusty = false; this.v.vent = null;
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
    if (v.tick % 60 === 0 && v.tick > 300 && !this.found.has("gold") && this.blasting() && this.goldOpen() > this.gold0 + 2) v.note("goldseen");
    for (const n of v.notes) {
      for (const w of this.open) if (!w.done) w.check(n, w);
      for (const d of DISCOVERIES) if (d.on === n.k && !this.found.has(d.id) && (!d.min || n.n >= d.min) && !(d.id === "steam" && v.tick < 300) && !(d.id === "tree" && v.tick < 5) && this.mine(n)) {
        this.found.add(d.id); this.bag.push({ k: "found", s: d.id, x: n.x, y: n.y, z: n.z }); this.star(1, n.x, n.y, n.z);
      }
      if (n.k === "landed" && n.f && n.n >= 12 && this.mine(n)) { this.bag.push({ k: "paces", s: n.n > this.record ? "record" : "", n: Math.round(n.n), x: n.x, y: n.y + 5, z: n.z }); this.record = Math.max(this.record, n.n); }
      if (n.k === "death" && v.winter > 0.4) this.winterDeaths++;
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
  /* everybody is delighted, or nobody is */
  private party() { const v = this.v, [vx, vz] = v.land.village; for (const f of v.folk) if (f.mode === "ground" && !f.inside && !f.burning) { v.drop(f); f.job = "cheer"; f.joy = 100; v.say(f, "saved", true); } for (let k = 0; k < 5; k++) v.rocket(clamp(vx + (k - 2) * 9, 4, W - 4), clamp(vz - 6 + (k % 2) * 14, 4, D - 4), true); v.cue("fanfare", vx, v.w.ground(vx, vz) + 12, vz, 2); }
  private houses() { return this.v.sites.filter(s => s.beds && s.once && s.built > s.cells.length * 0.7).length; }
  /* three stars for seeing it off, one if it cost a house, none for looking the other way */
  private over(w: Wish, h0: number, t0: number, ...with_: string[]) {
    if (w.have >= w.need) return; const acted = this.acts.some(a => a.t > t0 && (!with_.length || with_.includes(a.k))), lost = Math.max(0, h0 - this.houses());
    this.judge(w, !acted ? 0 : lost ? 1 : 3, !acted ? "Nobody lifted a finger" : lost ? `It cost ${lost === 1 ? "a house" : lost + " houses"}, but the rest still stand` : "Not a straw out of place");
  }
  private judge(w: Wish, stars: number, verdict: string) {
    const v = this.v; w.stars = stars; w.have = w.need; w.verdict = verdict; w.failed = stars === 0; this.bag.push({ k: "verdict", s: verdict, n: stars });
    if (stars > 1) this.party(); else if (!stars) { const l = v.folk.filter(f => f.mode === "ground" && !f.dead); for (const f of v.folk) f.joy = Math.max(0, f.joy - 40); if (l.length > 4) v.leave(pick(l)); }
  }
  private trouble() {
    const v = this.v;
    if (this.open.some(w => w.trouble)) return;
    const wid = "winter" + Math.floor(v.year / (TPS * 840));
    if (v.season === "winter" && v.winter > 0.9 && v.seasonLeft > 100 && !this.granted.includes(wid)) {
      const d0 = this.winterDeaths, t0 = v.tick, need = 60; let lit = 0, gust = TPS * 12;
      this.add({ who: "TROUBLE", folk: -1, title: "A hard frost", text: "The wind keeps blowing the campfire out, and people freeze without it. Keep it burning, for a minute all told, before the thaw.", hint: "Touch the logs with a MATCH each time it goes out. Stone or wood walls make no difference: this wind means it.", stars: 3, need, trouble: true, tool: "match", where: () => { const h = v.hearth(); return [h.x + 3.5, h.y + 6, h.z + 3.5]; }, frame: () => { const h = v.hearth(); return [h.x + 3.5, h.y + 2, h.z + 3.5, 48, 0.75]; },
        check: () => {
          const w = this.open.find(q => q.id === wid); if (!w || w.done) return; const h = v.hearth(); v.gusty = true;
          if (h.lit) { lit++; if (--gust <= 0) { gust = TPS * (11 + irnd(8)); h.lit = 0; for (let y = 1; y < 4; y++) for (let z = 1; z < 6; z++) for (let x = 1; x < 6; x++) if (v.w.get(h.x + x, h.y + y, h.z + z) === M.FIRE) v.w.set(h.x + x, h.y + y, h.z + z, 0); v.cue("whoosh", h.x + 3, h.y + 4, h.z + 3); v.cue("steam", h.x + 3, h.y + 2, h.z + 3); v.tell("the wind has blown the campfire out!", "bad"); } }
          w.have = Math.min(need, Math.floor(lit / TPS));
          if (w.have >= need || v.season !== "winter") { v.gusty = false; const k = w.have / need, acted = this.near(h.x + 3, h.z + 3, 16, (v.tick - t0) / TPS, "match", "lava", "lightning"); const dead = this.winterDeaths - d0, st = !acted ? 0 : dead ? 1 : k >= 1 ? 3 : k > 0.5 ? 2 : 1; w.have = Math.min(w.have, need - 1); this.judge(w, st, !acted ? "The fire went out, and nobody came" : dead ? `${dead} froze, but the rest are warm` : k >= 1 ? "Everybody is warm" : "Spring came just in time"); }
        } }, wid);
      return;
    }
    if (--this.troubleT > 0 || v.folk.length < 5 || v.season === "winter") return;
    const early = v.ideas.has("watch"), h0 = this.houses(), kind = this.troubles++ % 3;
    this.troubleT = TPS * 60 * 4; v.note("disaster");
    const warn = TPS * (early ? 50 : 28), t0 = v.tick; v.cue("bell", v.hearth().x, v.hearth().y, v.hearth().z, early ? 1 : 0);
    if (kind === 0) {
      /* the hill */
      const [px, pz] = v.land.peak, [vx, vz] = v.land.village, a = Math.atan2(vx - px, vz - pz); let x = px, z = pz;
      for (let r = 10; r < 30; r++) { const X = Math.round(px + Math.sin(a) * r), Z = Math.round(pz + Math.cos(a) * r); if (v.w.ground(X, Z) < 36) break; x = X; z = Z; }
      const last = warn + TPS * 46; v.vent = { x: x + 0.5, y: v.w.ground(x, z) + 1, z: z + 0.5, t: last, warn };
      this.add({ who: "TROUBLE", folk: -1, title: "The hill is grumbling", text: "Lava is coming out of the mountain, on the village side. Turn it aside with a wall or a ditch, or meet it with water. Don't lose a house.", hint: "Water turns lava to stone, and that stone makes a fine wall. RAIN works. So does digging a trench.", stars: 3, need: 100, trouble: true, tool: "water", where: () => [x, v.w.ground(x, z) + 7, z], frame: () => [(x * 2 + vx) / 3, 30, (z * 2 + vz) / 3, 104, 0.6],
        check: () => { const w = this.open.find(q => q.id === "lava"); if (!w || w.done) return; const gone = (v.tick - t0) / (last + TPS * 12); w.have = Math.min(99, Math.round(gone * 100)); if (gone >= 1) this.over(w, h0, t0, ...WET); } }, "lava");
    } else if (kind === 1) {
      const [vx, vz] = v.land.village; v.cloud(clamp(vx + (vx < W / 2 ? 58 : -58), 8, W - 8), clamp(vz + 30, 8, D - 8), "storm", warn + TPS * 40);
      const c = v.clouds[v.clouds.length - 1]; c.dx = (vx - c.x) / 700; c.dz = (vz - c.z) / 700;
      this.add({ who: "TROUBLE", folk: -1, title: "A thunderstorm", text: "It is making for the village, and thatch burns. Get hold of the CLOUD with the HAND, and shove it away over the hills.", hint: "It keeps coming back, so keep shoving. WATER or RAIN puts out what it lights.", stars: 3, need: 100, trouble: true, tool: "hand", where: () => { const s = v.clouds.find(q => q.kind === "storm"); return s ? [s.x, s.y - 2, s.z] : null; }, frame: () => { const s = v.clouds.find(q => q.kind === "storm"); return s ? [(s.x + vx) / 2, 42, (s.z + vz) / 2, 150, 0.6] : null; },
        check: () => { const w = this.open.find(q => q.id === "storm"); if (!w || w.done) return; const gone = (v.tick - t0) / (warn + TPS * 42), burning = v.sites.some(s => s.alarm); w.have = Math.min(99, Math.round(gone * 90)); if (gone >= 1 && (!burning || gone > 1.1)) this.over(w, h0, t0, "hand", ...WET); } }, "storm");
    } else {
      const [vx, vz] = v.land.village; let n = 0; const N = 6;
      this.add({ who: "TROUBLE", folk: -1, title: "Falling stars", text: "They are coming down on the village! Swat them out of the sky: click on a falling star with the HAND before it lands. Four will do.", hint: "Look towards the hills: they come in slowly. A red ring shows where each one will land.", stars: 3, need: 4, trouble: true, tool: "hand", where: () => { const m = v.meteors.find(q => !q.hit); return m ? [m.x, m.y + 3, m.z] : null; }, frame: () => [vx, 28, vz, 118, 0.6],
        check: (q) => { const w = this.open.find(o => o.id === "stars"); if (!w || w.done) return; if (q?.k === "swat") { if (w.have < 3) w.have++; else this.judge(w, this.houses() < h0 ? 2 : 3, this.houses() < h0 ? "Four swatted. One of them got a roof" : "Four out of the sky, and nobody singed"); return; } if (q) return; const k = Math.floor((v.tick - t0 - warn * 0.6) / (TPS * 8)); if (k >= 0 && n < N && k >= n) { n++; const a = Math.random() * 6.28, r = 6 + Math.random() * 24; v.star(clamp(vx + Math.cos(a) * r, 8, W - 9), clamp(vz + Math.sin(a) * r, 8, D - 9), 3.4); } if (n >= N && !v.meteors.length && w.have < 4) this.judge(w, w.have ? 1 : 0, w.have ? `${w.have} swatted, and the rest landed` : "They all came down"); } }, "stars");
    }
  }
}
