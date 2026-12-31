/* the valley as a place where people live: its seasons and weather, its village, its folk and beasts, and what the hand
   of whoever is up there may do to it. the picture and the sound hang off `cues`; the wishes hang off `note`. */
import { World, W, D, H, N, CORE, WEST, NORTH, inCore, perArea, resourceColumn, at, xOf, yOf, zOf, YS, SX, type WorldEvent } from "../sim/world.ts";
import { generate, bush, LAKE_Y, type Land } from "../sim/gen.ts";
import { BURN, DEF, FLOOR, HURTS, KIND, KINDS, LIQUID, M, SOFT, TOUGH, tiled, plastered } from "../sim/mats.ts";
import { clamp, irnd, pick, rnd, smooth, TAU } from "../sim/util.ts";
import { LOOKS } from "../sim/looks.ts";
import { Nav } from "./nav.ts";
import { type Body, fly, hurtAt, newBody, settle } from "./body.ts";
import { DEATH, NAMES, SAY } from "./words.ts";
import { think, type Task } from "./tasks.ts";
import type { Trade } from "./trades.ts";
import type { Blueprint } from "./blueprints.ts";
import * as plans from "./plans.ts";
const PER = plans.PER;
/* one house is, and the baths are */
const are = (s: Site) => (s.kind === "baths" ? "are" : "is");
const ROUGH = new Set<number>([M.STONE, M.ORE, M.DIRT, M.TURF, M.RUBBLE, M.COAL, M.SAND, M.ASH]);
const HANGS = new Uint8Array(256); for (const m of [...ROUGH, M.LEAF, M.PINE, M.BLOSSOM, M.WOOD, M.GOLD, M.BERRY]) HANGS[m] = 1;
import { IDEAS, type IdeaId } from "./ideas.ts";
import type { Ball, Folly, Lane, Ship, Spook } from "./extras.ts";
import { stepShip } from "./extras.ts";
import { QUIRKS, TITLES, type PerkId } from "./perks.ts";

export const TPS = 30;
export const DAY = TPS * 300;              /* a day and a night */
export const YEAR = TPS * 60 * 14;         /* summer 5, autumn 3, winter 3, spring 3 minutes */
export type Season = "summer" | "autumn" | "winter" | "spring";

export interface Folk extends Body {
  name: string; hat: number; hatCol: string; shirt: string; pants: string; skin: string; scarf: boolean;
  hp: number; hunger: number; cold: number; burning: number; stun: number; joy: number; age: number; thought: number;
  say: string; sayT: number; sayCD: number;
  task: Task | null; wait: number; job: string; doing: string; anim: "stand" | "walk" | "run" | "chop" | "hammer" | "pick" | "sow" | "sleep" | "sit" | "cheer" | "panic" | "fish" | "throw" | "carry" | "swim";
  gait: number; moved: number; carry: number; hole?: number; home: Site | null; inside: boolean; safe: number; buriedT: number; seenGoat: boolean; honey: number; dead: boolean; islander: boolean; walker?: boolean; tool: number; act: number; stuck: number;
  /* who they are: a quirk, a name they have earned (and how grand it is), what they did for it, how long until they are grown up, and whose they are */
  trade?: Trade; quirk: string; title: string; rank: number; mem: string; kid: number; of: string; did: Record<string, number>; starve: number; /* the hand is over them: they stop and look up, for a while */ eyed?: number; stare?: number;
}
export interface Duck extends Body { kid: number; hue: number; gait: number; moved: number; t: number; tx: number; tz: number; fed: number; flap: number; dead: boolean; quack: number; burning: number; goose?: Goose; eyed?: number; stare?: number; }
/* a duck with a criminal record: what it has had out of the pantry, how long until it does the next thing, how brave it still is, and whether it is on its way out */
export interface Goose { got: number; t: number; nerve: number; scared: number; side: number; gone: number; boss?: number; }
export interface Goat extends Body { gait: number; moved: number; t: number; tx: number; tz: number; home: boolean; bleat: number; chew: number; burning: number; }
export interface Site {
  id: number; kind: plans.SiteKind; name: string; x: number; y: number; z: number; rot: number; w: number; d: number; h: number;
  cells: Int32Array; mats: Uint8Array; next: number; built: number; done: boolean; once: boolean; door: [number, number, number]; workers: number; wood: number; stone: number; gold: number;
  paid: { wood: number; stone: number; gold: number }; beds: number; alarm: number; born: number; lit: number; look: number; fails: number; repair: boolean; owner: string; ordered?: boolean; urgent?: number; ruin?: boolean; /* what kept the last one who tried from getting there */ why?: { s: string; x: number; y: number; z: number };
}
/* twelve times the size of a duck, and with all of its table manners */
const COTTAGES = ["Duck End", "Nettle Cottage", "Crumb Hall", "The Lean-to", "Goat View", "Number Two", "Soggy Bottom", "The Old House", "Turnip Lodge", "Slightly Uphill", "Mud Manor", "The Wonky One", "Little Leaks", "Porridge Place", "Bees' Rest", "Upper Crust", "Badger's Mistake", "Draughty Hall", "The New Old House", "Pickle Cottage"];
export interface Giant { x: number; y: number; z: number; ox: number; oy: number; oz: number; yaw: number; gait: number; moved: number; fed: number; need: number; /* seeds are dry work */ dry?: number; t: number; tx: number; tz: number; seed: boolean; peck: number; fly: number; scared: number; honk: number; course?: number; no?: [number, number, number]; }
export type Want = "food" | "wood" | "stone" | "build";
export interface Fit { ok: boolean; why: string; x: number; y: number; z: number; w: number; d: number; rot: number; plan: plans.Plan; }
export interface Cue { t: string; x: number; y: number; z: number; n?: number; s?: string; }
export interface News { t: number; s: string; k: "good" | "bad" | "plain" | "idea"; }
export interface Grave { x: number; y: number; z: number; name: string; }
export interface Ghost { x: number; y: number; z: number; t: number; hat: string; }
export interface Cloud { wee?: boolean; x: number; z: number; y: number; t: number; dx: number; dz: number; kind: "rain" | "snow" | "storm"; held?: boolean; pushed?: number; /* so full of rain that it can hardly be shifted: how many good shakes it wants */ full?: number; }
export interface Meteor { x: number; y: number; z: number; vx: number; vy: number; vz: number; r: number; gx?: number; gz?: number; hit?: boolean; gold?: boolean; hp?: number; }
/* somebody else's balloon, with somebody else's parcel under it */
export interface Balloon { x: number; y: number; z: number; vx: number; vz: number; t: number; hue: number; got: number; }
export interface Rocket { x: number; y: number; z: number; vx: number; vy: number; vz: number; t: number; hue: number; nuke?: boolean; gift?: boolean; dull?: boolean; }

const SKINS = ["#f1c7a0", "#e0a878", "#c68650", "#8d5a34", "#5e3a22"], SHIRTS = ["#c84a3a", "#3a7ac8", "#4aa84a", "#d8c048", "#a85ac8", "#e08a3a", "#f0f0e0", "#4a8a8a", "#d86a9a"], PANTS = ["#4a3a2a", "#3a3a4a", "#5a4a30", "#2a3a5a"];
const HATS: [number, string[]][] = [[0, ["#7a4a22", "#2f5a2a", "#a8322a", "#2a4a8a", "#6a3a8a"]], [1, ["#5a4a3a", "#3a5a3a", "#7a2a2a", "#4a4a6a"]], [2, ["#e2bd5e"]], [3, ["#4a2a12", "#2a221e", "#e0c050", "#c8642a", "#b0b0b0"]], [2, ["#d8b054"]], [5, ["#26222e"]]];

const SIDES = [-YS, YS, 1, -1, SX, -SX], AROUND: number[] = []; for (const a of [0, -1, 1]) for (const b of [0, -1, 1]) for (const c of [0, -1, 1]) if (a || b || c) AROUND.push(a * YS + b * SX + c);
export class Valley {
  blueprints: Blueprint[] = [];
  w = new World(); nav: Nav; land: Land; seed: number;
  tick = 0; clock = 0.34 * DAY; year = TPS * 20;
  folk: Folk[] = []; ducks: Duck[] = []; goat: Goat; sites: Site[] = []; graves: Grave[] = []; ghosts: Ghost[] = [];
  clouds: Cloud[] = []; meteors: Meteor[] = []; rockets: Rocket[] = []; balloon: Balloon | null = null; private post = TPS * 60 * 4;
  stock = { wood: 14, stone: 0, food: 6, gold: 0 };
  ideas = new Set<IdeaId>(); thought = 0; seenOf: Record<string, number> = {};
  cues: Cue[] = []; news: News[] = [];
  notes: { k: string; n: number; f?: Folk; x: number; y: number; z: number; s?: string }[] = [];
  pathBudget = 0; ids = 1; claimed = new Set<number>(); shores: [number, number, number][] = [];
  tread = new Uint8Array(W * D); alarm: { x: number; y: number; z: number; t: number } | null = null;
  /* presents they have given, and how much cheering up they need: until then nobody builds, thinks, or moves in */
  perks = new Set<PerkId>(); sad = 0; private cradle = TPS * 200; private lean = 0;
  /* houses with the door under a snowdrift, and how much of it there was */
  shut = new Map<number, number>();
  /* how well thought of the place is: how many stars, and until when nobody will come near it */
  stars = 0; shun = 0; butted = 0;
  /* how many more disasters they will put up with before they pack; and what they have been given for the ones that were seen off */
  hearts = 3; feathers = 0; /* somebody has no bed, there is wood lying about, and nobody has said where to build */ asking = false;
  shake = 0; quietUntil = 0; arrive = TPS * 50; hand = { x: W / 2, y: 30, z: D / 2, on: false }; deaths = 0; born = 0; best = 0; watch: { x: number; z: number; t: number } | null = null;
  vent: { x: number; z: number; y: number; t: number; warn: number } | null = null; fishers = 0; bushes: [number, number, number][] = []; pond: [number, number, number, number]; freeze = false;
  /* how many people have heard that this is a good place to live; and whether the wind is putting fires out */
  /* what everybody has been told to see to first; and when the last building was marked out */
  wants = new Set<Want>(); sited = -1e9; fallout = 0; giant: Giant | null = null;
  /* where houses have been lost to the hill: nobody builds there again unless they are told to */
  flow: [number, number] | null = null;
  /* a fire in the grass; whoever comes up out of the lake at night; and what the hand has built that has a name */
  blaze: Lane[] = []; spooks: Spook[] = []; balls: Ball[] = []; ship: Ship | null = null; trips = 0; follies: Folly[] = [];
  /* what is eaten and what is brought in, over about a day */
  larder = { eaten: 0, made: 0, was: -1 }; books = { wood: { in: 0, out: 0, was: -1 }, stone: { in: 0, out: 0, was: -1 } }; puffed: Record<number, number> = {}; private boat = 0; private grit = 0;
  room = 26; gusty = false; lately: string[] = [];
  /* which way the player is looking, so that what falls out of the sky falls where it can be seen */
  ahead: [number, number, number] | null = null;

  look = 0; raised = 0;
  constructor(seed: number, bare = false, look = 0, savedLand?: Land) {
    this.seed = seed; this.look = look; this.land = savedLand ?? generate(this.w, seed, look); this.w.wood = look === 1 ? [3, 3, 0] : look === 3 ? [1, 1, 1, 0] : null; this.nav = new Nav(this.w);
    this.w.proof = i => { this.owned(i); return this.proof_.has(i); };
    this.w.soaks = i => { const x = xOf(i), z = zOf(i); return !this.wasS[z * W + x] && yOf(i) > LAKE_Y && yOf(i) <= this.wasY[z * W + x] + 1 && (this.wasM[z * W + x] === M.TURF || this.wasM[z * W + x] === M.DIRT) && Math.hypot(x - this.pond[0], z - this.pond[2]) > 10; };
    this.pond = [0, 0, 0, 0];
    if (!savedLand) for (let z = 0; z < D; z++) for (let x = 0; x < W; x++) { const g = this.w.ground(x, z); this.wasY[z * W + x] = g; { const t = this.w.top(x, z); this.wasS[z * W + x] = this.w.m[at(x, t, z)] === M.WATER ? t : 0; } this.wasM[z * W + x] = this.w.m[at(x, g + 1, z)] === M.LAVA ? M.LAVA : this.w.m[at(x, g, z)]; }
    this.goat = { ...newBody(this.ids++, this.land.mesa[0] + 0.5, 0, this.land.mesa[1] + 0.5, 3), gait: 0, moved: 0, t: 0, tx: 0, tz: 0, home: false, bleat: 200, chew: 0, burning: 0 };
    this.goat.y = this.w.ground(this.land.mesa[0], this.land.mesa[1]) + 1;
    if (!bare) { const L = LOOKS[look]; this.stock.wood = L.wood; this.stock.stone = L.stone; this.stock.food = L.food; for (const k of L.knows) this.ideas.add(k); this.settle(); }
  }
  private settle() {
    const [vx, vz] = this.land.village, w = this.w;
    /* the dry pond, east of the green */
    const px = vx + (this.land.lake[0] > vx ? 19 : -19), pz = vz + 9;
    for (const t of [...w.trees]) if (Math.hypot(t.x - px, t.z - pz) < 13) { for (const i of t.cells) w.clear(i); w.trees.splice(w.trees.indexOf(t), 1); }
    const py = w.ground(px, pz);
    this.pond = [px, py, pz, 6];
    for (let z = -7; z <= 7; z++) for (let x = -8; x <= 8; x++) {
      const d = Math.hypot(x / 1.15, z) + Math.sin(x * 1.3 + z) * 0.35, g = w.ground(px + x, pz + z); if (d > 6.6) continue;
      const dig = d < 3 ? 4 : d < 4.6 ? 3 : d < 5.7 ? 2 : 0;
      for (let y = g + 4; y > py - dig; y--) if (y > py - dig) w.set(px + x, y, pz + z, y > py && d > 5.7 ? w.get(px + x, y, pz + z) : M.EMPTY);
      for (let y = py - dig; y > py - dig - 3; y--) w.set(px + x, y, pz + z, M.SAND);
      if (d > 5.7) for (let y = g + 1; y <= py; y++) w.set(px + x, y, pz + z, M.TURF);
    }
    for (let k = 0; k < 9; k++) w.set(px - 2 + (k % 3), py - 3, pz - 1 + ((k / 3) | 0), M.WATER, 60);
    this.raise("hearth", vx - 3, vz - 3, 0, true);
    const h = this.findPlot(9, 9, 16, 0) ?? { x: vx - 16, z: vz - 14, rot: 0, y: w.ground(vx - 12, vz - 10) };
    this.raise("house", h.x, h.z, h.rot, true, 0);
    for (let k = 0; k < 5; k++) { const a = (k / 5) * TAU + 0.4; this.addFolk(vx + Math.cos(a) * 7, vz + Math.sin(a) * 7); }
    for (let k = 0; k < 3; k++) this.addDuck(px + k * 2 - 2, pz + 5);
    for (const f of this.folk) { f.hunger = 10 + irnd(25); f.wait = 30 + irnd(200); }
    for (let z = 2; z < D - 2; z++) for (let x = 2; x < W - 2; x++) { const y = w.top(x, z); for (let k = 0; k < 3; k++) if (w.get(x, y - k, z) === M.BERRY) { if (!this.bushes.some(b => Math.abs(b[0] - x) + Math.abs(b[2] - z) < 5)) this.bushes.push([x, y - k, z]); } }
    this.findShores(700);
    w.wake.fill(1);
  }

  /* ---- time ---- */
  get hour() { return (this.clock / DAY) % 1; }
  get night() { const h = this.hour; return h > 0.86 || h < 0.22; }
  /* Distant woods should not stop the village noticing a shortage of timber. */
  get localTrees() {
    let count = 0;
    for (const t of this.w.trees) if (!t.dead && inCore(t.x, t.z)) count++;
    return count;
  }
  get season(): Season { const y = (this.year % YEAR) / YEAR; return y < 5 / 14 ? "summer" : y < 8 / 14 ? "autumn" : y < 11 / 14 ? "winter" : "spring"; }
  get seasonLeft() { const y = ((this.year % YEAR) / YEAR) * 14, e = y < 5 ? 5 : y < 8 ? 8 : y < 11 ? 11 : 14; return (e - y) * 60; }
  /* 0 no snow lying .. 1 deep winter; and how turned the leaves are */
  get winter() { const y = ((this.year % YEAR) / YEAR) * 14; return smooth(7.7, 8.8, y) * (1 - smooth(10.7, 11.5, y)); }
  get autumn() { const y = ((this.year % YEAR) / YEAR) * 14; return smooth(5, 6.2, y) * (1 - smooth(9, 10.6, y)); }
  get gloom() { let g = Math.min(1, this.fallout / (TPS * 12)); for (const c of this.clouds) if (c.kind === "storm") g = Math.max(g, Math.min(1, c.t / 60)); return g; }

  cue(t: string, x: number, y: number, z: number, n = 1, s = "") { if (this.cues.length < 300) this.cues.push({ t, x, y, z, n, s }); }
  note(k: string, x = 0, y = 0, z = 0, n = 1, f?: Folk, s?: string) { this.seenOf[k] = (this.seenOf[k] ?? 0) + n; this.notes.push({ k, n, f, x, y, z, s }); }
  tell(s: string, k: News["k"] = "plain") { this.news.push({ t: this.tick, s, k }); if (this.news.length > 40) this.news.shift(); }
  private wailed = -9999;
  say(f: Folk, k: string, force = false, who?: string) {
    if (!force && (f.sayCD > 0 || (f.sayT > 0) || this.folk.filter(q => q.sayT > 0).length > 3)) return;
    /* one cry for help at a time, and now and then something to suit the day */
    if (k === "stuck") { if (this.tick - this.wailed < TPS * 25) return; this.wailed = this.tick; }
    if (k === "idle" && Math.random() < 0.4) k = pick([this.season, this.season, this.night ? "night" : this.season, this.stock.food > this.folk.length * 5 ? "full" : "idle", this.folk.length > 12 ? "big" : "idle"]);
    /* not what somebody else said a moment ago */
    let line = k; if (SAY[k]) { const fresh = SAY[k].filter(s => !this.lately.includes(s)); if (!fresh.length && !force) return; line = pick(fresh.length ? fresh : SAY[k]); this.lately.push(line); if (this.lately.length > 60) this.lately.shift(); }
    f.say = line.replace("{n}", who ?? (this.folk.length > 1 ? pick(this.folk.filter(q => q !== f)).name : "you")); f.sayT = 75 + f.say.length * 2; f.sayCD = 240 + irnd(500);
  }

  /* ---- people and beasts ---- */
  addFolk(x: number, z: number, y?: number): Folk {
    const used = new Set(this.folk.map(f => f.name)), free = NAMES.filter(n => !used.has(n)), hat = pick(HATS);
    const gy = y ?? Math.max(1, this.nav.surface(Math.floor(x), Math.floor(z)));
    const f: Folk = {
      ...newBody(this.ids++, Math.floor(x) + 0.5, gy, Math.floor(z) + 0.5, 5), name: free.length ? pick(free) : "TIM THE " + (this.ids % 9 + 2) + "TH",
      hat: hat[0], hatCol: pick(hat[1]), shirt: pick(SHIRTS), pants: pick(PANTS), skin: pick(SKINS), scarf: false,
      hp: 100, hunger: 15, cold: 0, burning: 0, stun: 0, joy: 60, age: 0, thought: 0, say: "", sayT: 0, sayCD: 100 + irnd(400), task: null, wait: irnd(40), job: "", doing: "having a think", anim: "stand",
      gait: Math.random() * 6, moved: 0, carry: 0, home: null, inside: false, safe: 0, buriedT: 0, seenGoat: false, honey: 0, dead: false, islander: false, tool: 0, act: 0, stuck: 0, quirk: "", title: "", rank: 0, mem: "", kid: 0, of: "", did: {}, starve: 0,
    };
    { const taken = new Set(this.folk.map(q => q.quirk)), l = QUIRKS.filter(q => !taken.has(q)); f.quirk = pick(l.length ? l : QUIRKS); }
    if (y !== undefined) f.mode = "air";
    this.folk.push(f); this.born++;
    return f;
  }
  addDuck(x: number, z: number, y?: number, kid = 0): Duck {
    const d: Duck = { ...newBody(this.ids++, x, y ?? this.w.ground(x | 0, z | 0) + 1, z, 2), kid, hue: irnd(3), gait: 0, moved: 0, t: irnd(60), tx: x, tz: z, fed: 0, flap: 0, dead: false, quack: irnd(400), burning: 0 };
    if (y !== undefined) d.mode = "air";
    this.ducks.push(d); return d;
  }
  /* what they did, counted; and at some point it goes in front of everything else about them */
  deed(f: Folk, k: string, n = 1, want = 1) { const T = TITLES[k], d = (f.did ??= {}); d[k] = (d[k] ?? 0) + n; /* (one of each at a time, or it would not be much of a name) */ if (!T || d[k] < want || f.rank >= T[1] || f.dead || T[1] < 4 && this.folk.some(q => q !== f && !q.dead && q.title === T[0])) return; f.rank = T[1]; f.title = T[0]; f.mem = T[2]; this.tell(`${f.name} is now known as ${f.name} ${T[0]}`, "good"); this.cue("idea", f.x, f.y + 7, f.z, 1); this.note("named", f.x, f.y, f.z, 1, f, k); }
  /* a small one, at home with two people who are happy enough about it */
  private family() {
    this.cradle -= 75; if (this.cradle > 0 || this.sad || this.folk.length >= this.most || this.folk.filter(f => f.kid).length > 4 || this.stock.food < 3) return;
    const l = this.sites.filter(s => s.beds && s.once && s.done && !this.folk.some(f => f.kid && f.home === s) && this.folk.filter(f => f.home === s && !f.kid && f.joy > 45).length > 1); if (!l.length) return;
    const s = pick(l), P = this.folk.filter(f => f.home === s && !f.kid), y = this.nav.surface(s.door[0], s.door[2]), f = this.addFolk(s.door[0], s.door[2], y > 0 ? undefined : s.y + 2); f.kid = TPS * 60 * 5; f.home = s; f.of = `${P[0].name} and ${P[1].name}`; f.skin = pick(P).skin; f.hatCol = P[0].hatCol; f.shirt = P[1].shirt;
    this.cradle = TPS * (170 + irnd(80)); for (const q of P) { q.joy = 100; q.mem = `has a little one, ${f.name[0] + f.name.slice(1).toLowerCase()}`; if (q.mode === "ground" && !q.inside) { this.drop(q); q.job = "cheer"; } } this.tell(`${P[0].name} and ${P[1].name} have a baby: ${f.name}!`, "good"); this.cue("fanfare", f.x, f.y + 5, f.z, 1); this.note("born", f.x, f.y, f.z, 1, f);
  }
  /* how many can live here, when all is said and done */
  get most() { return Math.min(26, this.room) + (this.sites.some(s => s.kind === "hall" && s.once) ? 4 : 0) + (this.sites.some(s => s.kind === "light" && s.once) ? 4 : 0) + (this.perks.has("word") ? 4 : 0); }
  drop(f: Folk) { const t = f.task; f.task = null; if (t) t.return(); f.wait = 0; f.job = ""; f.carry = 0; f.inside = false; f.anim = "stand"; }
  kill(f: Folk, how: string) {
    if (f.dead) return;
    this.drop(f); f.dead = true; this.deaths++; /* and nobody moves in on a day like that */ this.shun = Math.max(this.shun, this.tick + TPS * 100);
    this.folk = this.folk.filter(q => q !== f); if (f.home) f.home = null;
    this.tell(pick(DEATH[how] ?? DEATH.fall).replace("{n}", f.name), "bad"); this.note("death", f.x, f.y, f.z, 1, f, how);
    this.ghosts.push({ x: f.x, y: f.y, z: f.z, t: 0, hat: f.hatCol }); this.cue("ghost", f.x, f.y, f.z, 1, pick(SAY.ghost));
    let near = 0; for (const q of this.folk) if (Math.hypot(q.x - f.x, q.z - f.z) < 24 && near++ < 2) { this.say(q, "mourn", true, f.name); q.joy -= 12; }
    /* a cross, on the hill by the village, or as near as makes no difference */
    if (this.graves.length < 12) for (let k = 0; k < 60; k++) {
      const x = Math.round(this.land.village[0] - 24 + (this.graves.length % 6) * 4 + irnd(3)), z = Math.round(this.land.village[1] - 22 - ((this.graves.length / 6) | 0) * 5 - irnd(5)), y = this.w.ground(x, z);
      if (y < 0 || this.w.get(x, y, z) !== M.TURF || LIQUID[this.w.get(x, y + 1, z)] || this.occupied(x - 1, z - 1, 3, 3, 1)) continue;
      for (let q = 1; q < 4; q++) this.w.set(x, y + q, z, M.BRICK); this.w.set(x - 1, y + 2, z, M.BRICK); this.w.set(x + 1, y + 2, z, M.BRICK);
      this.graves.push({ x, y, z, name: f.name }); break;
    }
  }
  hurt(f: Folk, n: number, how: string) { f.hp -= n; if (f.hp <= 0) this.kill(f, how); }
  toss(b: Body, vx: number, vy: number, vz: number) {
    b.mode = "air"; b.vx = vx; b.vy = vy; b.vz = vz; b.air = 0; b.chute = 0; b.peak = b.y; b.fromX = b.x; b.fromZ = b.z; b.bounces = 0;
    b.spin = clamp(Math.hypot(vx, vz) * 0.22 + Math.abs(vy) * 0.05, 0, 0.35) * (Math.random() < 0.5 ? -1 : 1);
    if (Math.hypot(vx, vz) > 0.05) b.yaw = Math.atan2(vx, vz);
  }
  /* everybody near a bang goes with it */
  blast(x: number, y: number, z: number, r: number) {
    this.shoo(x, z, r * 3 + 14);
    this.shake = Math.max(this.shake, Math.min(2.4, r * 0.17));
    const go = (b: Body) => {
      const dx = b.x - x, dy = b.y + 2 - y, dz = b.z - z, d = Math.hypot(dx, dy, dz) || 1, R = r * 2.1 + 3;
      if (d > R || b.mode === "held") return 0;
      const f = (1 - d / R) * (0.7 + r * 0.09);
      this.toss(b, (dx / d) * f * 1.1, Math.abs(dy / d) * f * 0.6 + f * 0.75, (dz / d) * f * 1.1); b.thrown = true; return f;
    };
    for (const f of [...this.folk]) {
      const p = go(f);
      if (p) { this.drop(f); f.stun = 0; if (p > 0.9) this.hurt(f, (p - 0.9) * 90, "boom"); if (!f.dead) this.say(f, "thrown", true); }
      else if (Math.hypot(f.x - x, f.z - z) < 46 && r > 3) { this.scare(f, x, z); }
    }
    for (const d of this.ducks) if (go(d)) d.flap = 60;
    go(this.goat);
  }
  scare(f: Folk, x: number, z: number) {
    if (f.mode !== "ground" || f.safe > 0 || f.burning) return;
    this.drop(f); f.safe = 170; f.job = "flee"; this.watch = { x, z, t: 0 };
    if (Math.random() < 0.4) this.say(f, "panic", true);
  }

  /* bits that lie about on the grass go away again: soon round the houses, and everywhere in the end */
  private sweep() {
    const [vx, vz] = this.land.village, w = this.w, m = w.m;
    for (let k = 0; k < 10 + perArea(20); k++) {
      const far = k > 9, x = far ? 1 + irnd(W - 2) : clamp(Math.round(vx + rnd(-36, 36)), 1, W - 2), z = far ? 1 + irnd(D - 2) : clamp(Math.round(vz + rnd(-36, 36)), 1, D - 2), y = w.top(x, z); if (y < 2) continue; const i = at(x, y, z), c = m[i];
      /* (gold comes down in a heap, not in a pole) */ if (c === M.GOLD && m[i - YS] === M.GOLD && m[i - 2 * YS] === M.GOLD && [1, -1, SX, -SX].every(d => m[i + d] !== M.GOLD && m[i + d - YS] !== M.GOLD) && !this.owned(i)) { const a = Math.random() * TAU; w.clear(i); w.throwBit(x + 0.5, y + 0.5, z + 0.5, Math.cos(a) * 0.3, 0.15, Math.sin(a) * 0.3, c); continue; }
      if (c !== M.ASH && c !== M.RUBBLE && c !== M.COAL && c !== M.DIRT && c !== M.STONE && c !== M.SAND) continue;
      let bare = 0; for (const d of [1, -1, SX, -SX]) if (!FLOOR[m[i + d]]) bare++;
      /* (a heap is somebody's heap. crumbs are crumbs) */
      if (c === M.ASH || c === M.RUBBLE ? bare > (far ? 1 : 0) || !far : bare > 2 && FLOOR[m[i - YS]] && m[i - YS] !== c) if (!this.owned(i) && !this.siteAt(x, z)) w.put(i, M.EMPTY, 0, 0);
    }
  }
  /* ---- a turn ---- */
  step() {
    this.tick++; const h0 = this.hour; this.clock += h0 > 0.9 || h0 < 0.18 ? 2 : 1; if (h0 < 0.2 && this.hour >= 0.2) { this.seenOf.nights = (this.seenOf.nights ?? 0) + 1; this.note("dawn"); } if (!this.freeze) this.year++;
    this.pathBudget = 3;
    for (const l of [this.folk, this.ducks, [this.goat]] as Body[][]) for (const b of l) { b.ox = b.x; b.oy = b.y; b.oz = b.z; }
    const w = this.w, y = ((this.year % YEAR) / YEAR) * 14;
    w.warmth = y < 5 ? 1 : y < 8 ? 1 - (y - 5) * 0.4 : y < 11 ? -1 : -0.2 + (y - 11) * 0.45;
    w.raining = this.clouds.some(c => c.kind !== "snow") ? 1 : 0;
    w.step();
    for (const e of w.events) this.heard(e); if (this.ship) stepShip(this);
    { const l = this.larder, d = l.was < 0 ? 0 : this.stock.food - l.was; if (d > 0) l.made += d; else l.eaten -= d; l.was = this.stock.food; if (this.tick % 900 === 0) { l.made *= 0.9; l.eaten *= 0.9; } for (const k of ["wood", "stone"] as const) { const b = this.books[k], d = b.was < 0 ? 0 : this.stock[k] - b.was; if (d > 0) b.in += d; else b.out -= d; b.was = this.stock[k]; if (this.tick % 900 === 0) { b.in *= 0.88; b.out *= 0.88; } } }
    this.weather(); this.heal();
    for (let k = this.folk.length - 1; k >= 0; k--) { const f = this.folk[k]; if (f) this.stepFolk(f); }
    for (const d of this.ducks) this.stepDuck(d);
    if (this.tick % 60 === 0) this.ducks = this.ducks.filter(d => !d.dead);
    this.stepGoat(this.goat);
    for (let k = this.ghosts.length - 1; k >= 0; k--) { const g = this.ghosts[k]; g.t++; g.y += 0.07; if (g.t > 240) this.ghosts.splice(k, 1); }
    this.stepSky();
    if (this.tick % 15 === 0) this.audit();
    /* somebody always tidies up, a bit at a time */
    if (this.tick % 3 === 0) this.sweep();
    if (this.tick % 75 === 0) this.plan();
    if (this.tick % 240 === 0) this.findShores(120);
    if (this.tick % 4 === 0) this.fields();
    this.dry(); this.ashfall();
    this.keepHearth(); if (this.giant) this.stepGiant(this.giant);
    if (this.shake > 0) this.shake *= 0.93;
  }

  /* a spill does not lie about for ever: puddles soak away and honey gets eaten, but the lake, the river and the ponds stay */
  private dry() {
    const w = this.w;
    for (let k = 0; k < perArea(70); k++) {
      const x = irnd(W), z = irnd(D), y = w.top(x, z); if (y < 2) continue; const i = at(x, y, z), c = w.m[i], u = w.m[i - YS];
      /* the lake lies flat again after whatever fell in it: the odd drop on top goes, the odd dent fills */
      if (c === M.WATER && u === M.WATER && this.wasS[z * W + x]) { const s = this.wasS[z * W + x]; if (y === s + 1) { let n = 0; for (const d of [1, -1, SX, -SX]) if (w.m[i + d] === M.WATER) n++; if (n < 3) { w.clear(i); continue; } } else if (y === s - 1 && y < H - 2) { let n = 0; for (const d of [1, -1, SX, -SX]) if (w.m[i + YS + d] === M.WATER) n++; if (n > 1) { w.put(i + YS, M.WATER); continue; } } }
      if (c === M.SNOW && u === M.SPRINGMOSS) { w.clear(i); continue; }
      /* one lump by itself on the grass or the sand is what a bang left behind: it crumbles, wherever it is. a heap is somebody's idea, and stays */
      if ((c === M.RUBBLE || c === M.DIRT || c === M.SAND || c === M.STONE || c === M.ORE || c === M.COAL || c === M.ASH || c === M.GLASS || c === M.SEED) && y > this.wasY[z * W + x] && y <= this.wasY[z * W + x] + 2 && this.tick - this.flowed > TPS * 20 && Math.random() < 0.3 && x > 0 && z > 0 && x < W - 1 && z < D - 1 && [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([p, q]) => w.m[at(x + p, y, z + q)] !== M.EMPTY).length < 2 && !this.owned(i)) { if (c !== M.SEED || Math.random() < 0.1) w.clear(i); continue; }
      /* and people sweep up after themselves: loose rubble goes, scorched ground heals */
      if (Math.hypot(x - this.land.village[0], z - this.land.village[1]) < 200) { if (c === M.RUBBLE && Math.random() < 0.22) { w.clear(i); continue; } if (c === M.COAL && u !== M.COAL && this.wasM[z * W + x] === M.TURF && w.warmth > -0.2 && Math.random() < 0.07) { w.put(i, M.DIRT); continue; } }
      /* a tidy village: what has been spilt, dropped or blown about goes, from the grass and from the roofs. gold they keep */
      const dv = Math.hypot(x - this.land.village[0], z - this.land.village[1]), m0 = this.wasM[z * W + x], out = m0 !== c && (m0 === M.TURF || m0 === M.SAND) && y > this.wasY[z * W + x];
      if (dv < 44 && out && !this.vent && !this.giant && this.tick - this.flowed > TPS * 60) {
        if (c === M.GOLD && Math.random() < 0.12 && !this.owned(i)) { w.clear(i); if (++this.grit >= 4) { this.grit = 0; this.stock.gold++; this.seenOf.gold ??= 1; } continue; }
        if ((c === M.ORE || c === M.STONE || c === M.COAL || c === M.GLASS && y - this.wasY[z * W + x] < 2 && u === M.COAL) && Math.random() < 0.09 && !this.owned(i)) { w.clear(i); continue; }
        if ((c === M.SEED || c === M.GUNPOWDER || c === M.POPSEED || c === M.SOAP || c === M.THERMITE || c === M.PUFFBALL || c === M.GLOWCAP) && Math.random() < 0.035) { w.clear(i); continue; }
        if ((c === M.SAND || c === M.DIRT) && this.wasM[z * W + x] === M.TURF && y > this.wasY[z * W + x] && Math.random() < (this.owned(i - YS) ? 0.2 : 0.012) && !this.owned(i)) { w.clear(i); continue; }
        if ((c === M.FLOWER || c === M.TUFT || c === M.STEM || c === M.THATCH || c === M.PLANK) && (u === M.THATCH || tiled(u)) && this.owned(i - YS) && !this.owned(i) && Math.random() < 0.3) { w.clear(i); continue; }
      }
      /* what floats about on the lake after a bang sinks, sooner or later */
      if ((c === M.THATCH || c === M.PLANK || c === M.WOOD || c === M.BRICK || c === M.PLASTER || tiled(c)) && LIQUID[w.m[i - YS]] && [1, -1, SX, -SX].filter(d => w.m[i + d] && !LIQUID[w.m[i + d]]).length < (c === M.PLANK || c === M.BRICK ? 1 : 2) && !this.owned(i) && Math.random() < 0.3) { w.clear(i); continue; }
      if (!LIQUID[c] || c === M.LAVA) continue;
      if (c === M.HONEY) { if (Math.random() < 0.3) w.clear(i); continue; }
      if (u === c || y <= LAKE_Y || Math.random() > 0.3) continue;
      if (c === M.WATER && (Math.hypot(x - this.pond[0], z - this.pond[2]) < 10 || Math.hypot(x - this.land.lake[0], z - this.land.lake[1]) < 26)) continue;
      w.clear(i);
    }
  }
  private heard(e: WorldEvent) {
    if (e.t === "obsidian" || e.t === "sizzle") this.hurtGround(e.x, e.z, 1); else if (e.t === "boom") this.hurtGround(e.x, e.z, Math.round(e.n) + 4);
    switch (e.t) {
      case "boom": this.blast(e.x, e.y, e.z, e.n); this.note("boom", e.x, e.y, e.z, e.n); break;
      case "ignite": case "burntdown": {
        const s = this.siteAt(e.x, e.z, 1);
        /* (the grass by the back door is not the house) */
        if (s && s.kind !== "hearth" && s.kind !== "stonehouse" && e.t === "ignite" && (s.kind === "farm" || this.belongs(s, e.x, e.y, e.z))) { if (!s.alarm) this.cryFire(s); s.alarm = this.tick; this.alarm = { x: e.x, y: e.y, z: e.z, t: this.tick }; this.note("housefire", e.x, e.y, e.z); }
        this.note("fire", e.x, e.y, e.z); break;
      }
      case "pop": {
        for (const b of [...this.folk, ...this.ducks, this.goat]) if (b.mode === "ground" && Math.hypot(b.x - e.x, b.z - e.z) < 3.4) { if ("name" in b) { this.drop(b as Folk); this.say(b as Folk, "bounce", true); } this.toss(b, rnd(-0.2, 0.2), rnd(1.0, 1.5), rnd(-0.2, 0.2)); }
        this.note("pop", e.x, e.y, e.z); break;
      }
      case "nogrow": this.note("nogrow", e.x, e.y, e.z, 1, undefined, ["", "near", "roof", "edge"][e.n]); break;
      case "zap": this.note("zap", e.x, e.y, e.z); break;
      default: this.note(e.t, e.x, e.y, e.z, 1, undefined, String(e.mat));
    }
  }

  private stepFolk(f: Folk) {
    const w = this.w;
    f.age++; if (f.kid > 0 && --f.kid === 0) { f.home = null; this.tell(`${f.name} is all grown up`, "good"); this.cue("fanfare", f.x, f.y + 5, f.z, 1); this.say(f, "grown", true); }
    if (f.sayT > 0) f.sayT--; if (f.sayCD > 0) f.sayCD--; if (f.safe > 0) f.safe--; if (f.honey > 0) f.honey--;
    f.moved = 0; f.act = Math.max(0, f.act - 0.06);
    if (this.tick % 30 === f.id % 30) this.needs(f);
    if (f.dead) return;
    if (f.mode === "held") return;
    /* the hand is right over them, and that is worth stopping for: it also makes them a good deal easier to pick up */
    if (this.tick - (f.eyed ?? -99) < 6 && f.mode === "ground" && !f.burning && !f.safe && f.anim !== "sleep" && f.anim !== "swim") { f.stare = (f.stare ?? 0) + 1; if (f.stare < 110) { if (f.anim === "walk" || f.anim === "run") f.anim = "stand"; return; } } else if (f.stare) f.stare = Math.max(0, f.stare - 0.5);
    /* nobody needs telling twice about lava */
    if (this.tick % 12 === f.id % 12 && f.mode === "ground" && f.job !== "fleeing" && !f.stun && w.near(Math.floor(f.x), Math.floor(f.y), Math.floor(f.z), 3, M.LAVA)) { this.drop(f); this.watch = { x: f.x - Math.sin(f.yaw), z: f.z - Math.cos(f.yaw), t: 0 }; for (let k = 0; k < 40; k++) { const x = Math.floor(f.x) + irnd(9) - 4, z = Math.floor(f.z) + irnd(9) - 4; if (w.near(x, Math.floor(f.y), z, 1, M.LAVA)) { this.watch.x = x; this.watch.z = z; break; } } f.job = "flee"; f.wait = 0; }
    /* what is under and in them */
    const h = hurtAt(w, f);
    if (h) {
      if ((h === M.LAVA || h === M.MOLTEN) && f.mode === "air" && f.vy > 0) { /* on the way out of it already */ } else if (h === M.LAVA || h === M.MOLTEN) { /* the first touch is a hotfoot, and up they go, back the way they came. it takes three of those */ this.hurt(f, 34, "lava"); if (f.dead) return; this.drop(f); f.burning = Math.max(f.burning, 60); const [vx, vz] = this.land.village, a = Math.atan2(vx - f.x, vz - f.z) + rnd(-0.6, 0.6); this.toss(f, Math.sin(a) * 0.5, 1, Math.cos(a) * 0.5); this.say(f, "hot", true); this.cue("yelp", f.x, f.y, f.z); return; }
      else if (h === M.ACID) this.hurt(f, 1.6, "acid");
      else if (h === M.BURNTHERMITE) this.hurt(f, 5, "thermite");
      else if (f.burning < 20 && !this.byHearth(f)) { f.burning = 170; this.drop(f); this.say(f, "fire", true); this.cue("yelp", f.x, f.y, f.z); this.note("onfire", f.x, f.y, f.z, 1, f); }
      if (f.dead) return;
    }
    if (f.burning > 0) {
      f.burning--; this.hurt(f, 0.3, "fire"); if (f.dead) return;
      const c = w.get(Math.floor(f.x), Math.floor(f.y + 0.6), Math.floor(f.z)), c2 = w.get(Math.floor(f.x), Math.floor(f.y - 0.5), Math.floor(f.z));
      if (LIQUID[c] && c !== M.OIL && c !== M.LAVA || c2 === M.WATER || (w.raining && this.tick % 40 === 0) || c === M.SNOW || c === M.FOAM) { f.burning = 0; this.say(f, "phew", true); this.cue("steam", f.x, f.y + 2, f.z); this.note("doused", f.x, f.y, f.z, 1, f); this.deed(f, "singed"); }
    }
    if (f.mode === "air") {
      if (f.chute === 0 && f.vy < -0.95 && f.y - w.ground(clamp(f.x | 0, 0, W - 1), clamp(f.z | 0, 0, D - 1), clamp(f.y | 0, 0, H - 1)) > 9 && !this.mossBelow(f)) {
        if (Math.random() < 0.88) { f.chute = 1; this.say(f, "chute", true); this.cue("chute", f.x, f.y, f.z); this.note("chute", f.x, f.y, f.z, 1, f); } else { f.chute = -1; this.say(f, "chutefail", true); }
      }
      if (f.y > 96 && f.vy > 0 && !f.stun) { f.stun = 1; this.say(f, "launch", true); this.deed(f, "space"); this.note("space", f.x, f.y, f.z, 1, f); }
      const l = fly(w, f);
      if (l) this.landed(f, l.kind, l.speed);
      return;
    }
    const s = settle(w, f);
    if (s === "buried") {
      f.buriedT++; f.anim = "panic"; if (f.buriedT === 5) { this.drop(f); this.say(f, "buried", true); }
      if (f.buriedT % 12 === 0) f.y += 1;
      return;
    }
    f.buriedT = 0;
    if (s === "fall") { this.drop(f); this.toss(f, 0, 0, 0); f.spin = 0; return; }
    if (f.stun > 0) { f.stun--; f.anim = f.stun > 25 ? "sleep" : "stand"; if (f.stun === 0) f.roll = 0; return; }
    f.roll *= 0.7;
    if (f.wait > 0) { f.wait--; return; }
    if (f.task) { const r = f.task.next(); if (r.done) { f.task = null; f.job = ""; f.anim = "stand"; f.wait = 6 + irnd(18); } else f.wait = (r.value as number) | 0; return; }
    f.anim = "stand";
    f.task = think(this, f);
  }
  /* nobody wants a parachute over springmoss */
  private mossBelow(f: Folk) { const x = clamp(f.x + f.vx * 14 | 0, 0, W - 1), z = clamp(f.z + f.vz * 14 | 0, 0, D - 1), y = clamp(f.y | 0, 1, H - 1); for (const [X, Z] of [[x, z], [clamp(f.x | 0, 0, W - 1), clamp(f.z | 0, 0, D - 1)]]) { let g = this.w.ground(X, Z, y); if (this.w.get(X, g, Z) === M.SNOW) g--; if (this.w.get(X, g, Z) === M.SPRINGMOSS) return true; } return f.bounces > 0; }
  private landed(f: Folk, kind: string, v: number) {
    const far = Math.hypot(f.x - f.fromX, f.z - f.fromZ), up = f.peak;
    if (kind === "moss") { this.cue("boing", f.x, f.y, f.z, v); this.note("bounce", f.x, f.y, f.z, 1, f); f.joy = Math.min(100, f.joy + 4); if (f.bounces === 1) this.say(f, "bounce", true); return; }
    if (f.mode === "air" && f.vy > 0.2) { this.cue("thud", f.x, f.y, f.z, v); if (v > 1.5) this.hurt(f, (v - 1.5) * 40, "fall"); return; }
    if (f.thrown) { if (far > this.best) this.best = far; this.note("landed", f.x, f.y, f.z, far, f, kind); if (far > 20 && far > (f.did.far ?? 0)) { f.did.far = Math.round(far); if (f.rank < 4) f.mem = `flew ${Math.round(far)} paces`; } if (far >= 100) this.deed(f, "bold"); else if (far >= 60) this.deed(f, "flyer"); }
    f.mode = "ground"; f.thrown = false; f.vx = f.vy = f.vz = 0; f.spin = 0; f.x = clamp(f.x, 1.5, W - 1.5); f.z = clamp(f.z, 1.5, D - 1.5);
    const had = f.chute === 1; f.chute = 0; f.stun = 0; f.bounces = 0;
    if (kind === "water") { f.roll = 0; this.cue("splash", f.x, f.y, f.z, 1 + v * 3); if (v > 0.5) this.say(f, "swim"); this.note("swim", f.x, f.y, f.z, 1, f); return; }
    if (had) { f.roll = 0; this.say(f, "touchdown", true); f.joy = Math.min(100, f.joy + 10); return; }
    if (kind === "soft") { f.stun = 20; if (v > 0.7) this.say(f, "dizzy", true); return; }
    if (v > 0.55) { this.cue("thud", f.x, f.y, f.z, v); f.stun = 50 + v * 30; f.roll = Math.PI / 2 * Math.sign(f.spin || 1); this.say(f, v > 1 ? "dizzy" : "oof", true); }
    else f.roll = 0;
    if (v > 1.45) this.hurt(f, (v - 1.45) * 85, "fall");
    void up;
  }

  private needs(f: Folk) {
    const w = this.w, x = Math.floor(f.x), y = Math.floor(f.y + 1), z = Math.floor(f.z);
    f.hunger = Math.min(100, f.hunger + (f.anim === "sleep" ? 0.12 : 0.5) * (this.perks.has("seconds") ? 0.5 : 1) * (f.kid ? 0.6 : 1));
    if (f.hunger > 85) { f.joy -= 0.6; if (!this.stock.food && Math.random() < 0.07) this.say(f, "hungry", Math.random() < 0.4); }
    /* nobody starves here. they go where there are sandwiches */
    if (f.hunger > 97 && !this.stock.food) { if (++f.starve === 25) this.tell(`${f.name} is starving, and is thinking of leaving`, "bad"); if (f.starve > 65 && !f.kid && this.folk.length > 4 && this.tick - this.lean > TPS * 45) { this.lean = this.tick; this.leave(f, "off to find a sandwich"); return; } } else f.starve = 0;
    const out = w.sky(x, y + 4, z), h = this.sites.find(s => s.kind === "hearth");
    const byFire = h && h.lit && Math.hypot(f.x - h.x - 3.5, f.z - h.z - 3.5) < 9;
    let chill = w.warmth < 0 && out ? (this.perks.has("skin") ? 0.75 : 1.5) : 0;
    if (chill && this.ideas.has("coats")) { chill *= 0.4; }
    f.scarf = this.ideas.has("coats") && this.winter > 0.2;
    if (chill && LIQUID[w.get(x, y, z)]) chill += 3;
    if (byFire || !out || w.warmth >= 0 || w.near(x, y, z, 3, M.FIRE) || w.near(x, y, z, 2, M.LAMP)) f.cold = Math.max(0, f.cold - (byFire ? 7 : 3)); else f.cold = Math.min(100, f.cold + chill);
    if (f.cold > 60) { f.joy -= 0.5; if (Math.random() < 0.1) this.say(f, "cold"); }
    if (f.cold >= 100 && /* (nobody comes to harm on an errand for the big hand) */ !f.islander && f.job !== "cross") this.hurt(f, 1.4, "cold"); else if (f.hp < 100 && f.hunger < 90) f.hp = Math.min(100, f.hp + 1);
    if (f.dead) return;
    f.joy += ((this.sad ? 22 : 58) - f.joy) * 0.004 + (byFire ? 0.4 : 0);
    f.joy = clamp(f.joy, 0, 100);
    if (f.hunger < 70 && f.cold < 60 && !f.stun) this.thought += (this.sad ? 0.45 : 1) * (this.perks.has("heads") ? 1.5 : 1) * (0.4 + f.joy * 0.012) * (byFire ? 1.7 : 1) * this.bustle;
    /* honey underfoot is breakfast */
    const under = w.get(x, Math.floor(f.y), z), below = w.get(x, Math.floor(f.y) - 1, z);
    if ((under === M.HONEY || below === M.HONEY) && !f.honey) { f.honey = 900; f.hunger = Math.max(0, f.hunger - 50); f.joy = Math.min(100, f.joy + 18); this.say(f, "honey", true); this.note("honey", f.x, f.y, f.z, 1, f); const i = under === M.HONEY ? at(x, Math.floor(f.y), z) : at(x, Math.floor(f.y) - 1, z); w.clear(i); }
    if (under === M.FOAM || w.get(x, y, z) === M.FOAM) { this.note("bath", f.x, f.y, f.z, 1, f); this.say(f, "foam"); f.joy = Math.min(100, f.joy + 6); }
    if (this.nav.stand(x, Math.floor(f.y), z) === 3) { this.note("swim", f.x, f.y, f.z, 1, f); this.say(f, "swim"); }
    if (this.clouds.length && out && w.raining && Math.random() < 0.08) this.say(f, "rain");
  }

  private stepDuck(d: Duck) {
    const w = this.w; d.moved = 0;
    if (d.flap > 0) d.flap--;
    if (d.mode === "held" || d.dead) return;
    if (--d.quack < 0) { d.quack = 300 + irnd(900); this.cue("quack", d.x, d.y, d.z, d.kid ? 0 : 1); }
    if (hurtAt(w, d)) { d.burning++; if (d.mode !== "air") { this.toss(d, rnd(-0.4, 0.4), 0.95, rnd(-0.4, 0.4)); d.flap = 80; this.cue("quack", d.x, d.y, d.z, 2); if (d.burning > 6) { d.dead = true; this.cue("feathers", d.x, d.y, d.z); this.tell("a duck has left in a puff of feathers", "bad"); } } }
    if (d.mode === "air") {
      if (d.goose && d.air > 420) { this.offWith(d); return; }
      if (d.vy < 0) { d.flap = 8; d.vy += 0.028; d.roll *= 0.8; d.spin *= 0.9; }
      const l = fly(w, d); if (l && d.vy <= 0.01) { d.mode = "ground"; d.roll = 0; if (d.thrown && !d.goose) this.note("duckflight", d.x, d.y, d.z, Math.hypot(d.x - d.fromX, d.z - d.fromZ)); if (d.goose) { const out = Math.hypot(d.x - this.land.village[0], d.z - this.land.village[1]); if (d.thrown && out > 30) this.offWith(d); else if (d.thrown) { d.goose.scared = TPS * 3; this.cue("honk", d.x, d.y, d.z); } } d.thrown = false; if (l.kind === "water") this.cue("splash", d.x, d.y, d.z, 1); d.t = 30; }
      d.x = clamp(d.x, 1.2, W - 1.2); d.z = clamp(d.z, 1.2, D - 1.2);
      return;
    }
    if (this.tick - (d.eyed ?? -99) < 6 && !d.goose?.gone) { d.stare = (d.stare ?? 0) + 1; if (d.stare < (d.goose ? 60 : 110)) return; } else if (d.stare) d.stare = Math.max(0, d.stare - 0.5);
    const X = Math.floor(d.x), Z = Math.floor(d.z);
    let y = Math.floor(d.y + 0.5), i = at(X, clamp(y, 1, H - 2), Z);
    if (FLOOR[w.m[i]]) { d.y += 0.5; return; }
    const wet = LIQUID[w.m[i]] || LIQUID[w.m[i - YS]];
    if (LIQUID[w.m[i]]) d.y += 0.18; else if (wet) d.y += (y - 0.35 - d.y) * 0.2;
    else if (!FLOOR[w.m[i - YS]] && w.m[i - YS] !== M.EMPTY) d.y += (y - d.y) * 0.3;
    else if (w.m[i - YS] === M.EMPTY) { d.y -= 0.35; if (w.m[i - 2 * YS] === M.EMPTY) this.toss(d, 0, 0, 0); return; }
    else d.y += (y - d.y) * 0.4;
    if (d.goose && this.plunder(d, d.goose)) return;
    /* elbows out: one goose is a thing you can get hold of, a heap of them is not */
    if (d.goose) for (const o of this.ducks) if (o !== d && o.goose && o.mode === "ground") { const p = d.x - o.x, q = d.z - o.z, e = Math.hypot(p, q); if (e < 2.9) { const k = (0.06 * (2.9 - e)) / (e || 1), X = d.x + (e ? p : 1) * k, Z = d.z + q * k; if (!FLOOR[w.get(Math.floor(X), y, Math.floor(Z))] && FLOOR[w.get(Math.floor(X), y - 1, Math.floor(Z))]) { d.x = X; d.z = Z; } } }
    if (--d.t < 0) {
      d.t = 60 + irnd(160);
      /* to seed, else to water, else anywhere */
      let best = 99; d.tx = d.x + rnd(-7, 7); d.tz = d.z + rnd(-7, 7);
      for (let k = 0; k < 60; k++) { const x = X + irnd(21) - 10, z = Z + irnd(21) - 10, g = clamp(w.top(x < 0 || x >= W ? X : x, z < 0 || z >= D ? Z : z), 0, H - 1), q = Math.hypot(x - d.x, z - d.z); const c = w.get(x, g, z); const v = c === M.SEED ? q - 40 : c === M.WATER && w.get(x, g - 1, z) === M.WATER ? q + (wet ? 3 : -14) + rnd(0, 6) : 99; if (v < best) { best = v; d.tx = x + 0.5; d.tz = z + 0.5; } }
      if (d.kid) { const m = this.ducks.find(q => !q.kid && !q.dead); if (m) { d.tx = m.x + rnd(-2, 2); d.tz = m.z + rnd(-2, 2); } }
    }
    const dx = d.tx - d.x, dz = d.tz - d.z, r = Math.hypot(dx, dz);
    if (r > 0.6) {
      const v = d.goose ? (d.goose.scared > 0 ? 0.16 : 0.1) : wet ? 0.06 : 0.045, a = Math.atan2(dx, dz); let t = a - d.yaw; t = Math.atan2(Math.sin(t), Math.cos(t)); d.yaw += t * 0.15;
      const nx = d.x + Math.sin(d.yaw) * v, nz = d.z + Math.cos(d.yaw) * v, nX = Math.floor(nx), nZ = Math.floor(nz);
      let step = 9; for (const s of [0, 1, -1, 2, -2]) { const c = w.get(nX, y + s, nZ), b = w.get(nX, y + s - 1, nZ); if (!FLOOR[c] && !HURTS[c] && !HURTS[b] && (FLOOR[b] || LIQUID[b])) { step = s; break; } }
      if (step < 9 && nX > 0 && nZ > 0 && nX < W - 1 && nZ < D - 1) { d.x = nx; d.z = nz; d.moved = v; d.gait += v * 5; if (step > 0) d.y += 0.4; } else { d.t = 0; if (d.goose) d.goose.side = 30 + irnd(30); }
    } else {
      const g = at(X, clamp(Math.floor(d.y + 0.5), 0, H - 1), Z);
      for (const q of [g, g + 1, g - 1, g + SX, g - SX, g - YS]) if (w.m[q] === M.SEED) { w.clear(q); this.cue("peck", d.x, d.y, d.z); if (++d.fed >= 3 && this.ducks.length < 14) { d.fed = 0; this.addDuck(d.x, d.z, undefined, TPS * 150); this.cue("peep", d.x, d.y, d.z); this.tell("a duckling!", "good"); this.note("duckling", d.x, d.y, d.z); } d.t = 5; break; }
    }
    if (d.kid) d.kid--;
  }
  /* ---- the geese ---- */
  get geese() { return this.ducks.filter(d => d.goose && !d.dead && !d.goose.gone); }
  /* they come down out of the sky in a wedge, a little way off, and walk the rest. that is how you know they mean it */
  flock(n: number, boss = 0) {
    this.puffed = {};
    const [vx, vz] = this.land.village; let best = -1e9, X = vx + 30, Z = vz;
    for (let k = 0; k < 40; k++) { const a = Math.random() * TAU, x = vx + Math.cos(a) * 31, z = vz + Math.sin(a) * 31; if (x < 10 || z < 10 || x > W - 10 || z > D - 10) continue; const y = this.w.ground(x | 0, z | 0), s = -Math.abs(y - this.hearth().y) - (LIQUID[this.w.get(x | 0, y + 1, z | 0)] ? 4 : 0) + rnd(0, 3); if (s > best) { best = s; X = x; Z = z; } }
    for (let k = 0; k < n; k++) { const s = (k + 1) >> 1, q = k & 1 ? 1 : -1, d = this.addDuck(clamp(X + s * q * 2.2, 3, W - 3), clamp(Z + s * 2, 3, D - 3), this.w.ground(X | 0, Z | 0) + 34 + s * 3); d.hue = 0; d.flap = 90; d.goose = { got: 0, t: irnd(20), nerve: 2, scared: 0, side: 0, gone: 0, boss: k < boss ? 1 : 0 }; }
    this.cue("honk", X, 40, Z, 2); return [X, Z];
  }
  /* a valley gets over things. what was grass goes back to being grass, lava goes cold, and loose stones sink into the ground: slowly, and never through anybody's floor */
  private scar = new Uint8Array(W * D);
  private hurtGround(x: number, z: number, r: number) { for (let q = -r; q <= r; q++) for (let p = -r; p <= r; p++) { const X = Math.floor(x) + p, Z = Math.floor(z) + q; if (p * p + q * q <= r * r && X > 0 && Z > 0 && X < W && Z < D) this.scar[Z * W + X] = 60; } }
  /* where the lake, the river and the pond came up to on the first day */ wasS = new Uint8Array(W * D);
  wasY = new Uint8Array(W * D); wasM = new Uint8Array(W * D);
  /* bits of hillside and halves of trees that a bang has left hanging in the air come down. (what somebody has built stays where it was put) */
  private crumbT = 0; private firm = new Uint8Array(N); private pass = 1;
  /* (every column gets its turn, a few at a time and in no order anybody would notice: twice a minute, all the way round. what holds to the ground is not asked again until the next time) */
  /* is there still a trunk, all the way up, with this leaf near it? */
  private upheld(t: { cells: ArrayLike<number> }, leaf: number) {
    const w = this.w, all = new Set<number>(Array.from(t.cells)); if (!all.has(leaf)) return false; const up = [t.cells[0]], seen = new Set(up), X = xOf(leaf), Y = yOf(leaf), Z = zOf(leaf); for (let k = 0; k < up.length; k++) { const i = up[k]; if (Math.abs(xOf(i) - X) < 9 && Math.abs(zOf(i) - Z) < 9 && Math.abs(yOf(i) - Y) < 9) return true; for (const d of AROUND) { const j = i + d; if (!seen.has(j) && all.has(j) && w.m[j] === M.WOOD) { seen.add(j); up.push(j); } } } return false;
  }
  private crumble() {
    const n = this.crumbT++, N = (W - 2) * (D - 2); if (n % N === 0) { this.pass = (this.pass % 250) + 1; } const c0 = (n * 7919) % N, w = this.w, x = 1 + (c0 % (W - 2)), z = 1 + ((c0 / (W - 2)) | 0); let y = w.top(x, z); while (y > 4 && w.m[at(x, y - 1, z)]) y--; if (y < 6) return; let i = at(x, y, z); if (!HANGS[w.m[i]] || w.m[i - YS] || this.firm[i] === this.pass) return;
    const seen = new Set([i]), l = [i]; for (let k = 0; k < l.length; k++) { i = l[k]; const q0 = w.m[i], leafy = q0 === M.LEAF || q0 === M.PINE || q0 === M.BLOSSOM; /* (leaves hold on by their corners) */ for (const d of leafy ? AROUND : SIDES) { const j = i + d, c = w.m[j]; if (!c || seen.has(j) || LIQUID[c] || c === M.FIRE || c === M.SNOW || c === M.TUFT || c === M.FLOWER) continue; if (!HANGS[c] || l.length > 420 || this.firm[j] === this.pass || this.owned(j)) { for (const q of l) this.firm[q] = this.pass; return; } seen.add(j); l.push(j); } }
    /* (the tip of a palm leaf on a palm that is still standing is where it ought to be) */ { const c = w.m[l[0]]; if ((c === M.LEAF || c === M.PINE || c === M.BLOSSOM) && w.trees.some(t => !t.dead && w.m[t.cells[0]] === M.WOOD && Math.hypot(t.x - x, t.z - z) < 14 && this.upheld(t, l[0]))) { for (const q of l) this.firm[q] = this.pass; return; } }
    for (const j of l) { const c = w.m[j]; w.clear(j); if (w.nb < 2400 && Math.random() < (c === M.LEAF || c === M.PINE || c === M.BLOSSOM ? 0.12 : 0.5)) w.throwBit(xOf(j) + 0.5, yOf(j) + 0.5, zOf(j) + 0.5, rnd(-0.04, 0.04), 0, rnd(-0.04, 0.04), c === M.TURF ? M.DIRT : c === M.STONE ? M.RUBBLE : c); }
  }
  private heal() {
    /* gold, ore and coal are not good at hanging about in the air */
    for (let k = 0; k < perArea(5); k++) { const w = this.w, x = irnd(W), z = irnd(D); for (let y = 3; y < H - 1; y++) { const i = at(x, y, z), c = w.m[i]; if ((c === M.GOLD || c === M.ORE || c === M.COAL) && !w.m[i - YS] && ![[1, 0], [-1, 0], [0, 1], [0, -1]].some(([p, q]) => w.inside(x + p, y, z + q) && FLOOR[w.get(x + p, y, z + q)] && w.get(x + p, y, z + q) !== c) && !this.owned(i)) { w.clear(i); w.throwBit(x + 0.5, y, z + 0.5, x < 2 ? 0.2 : x > W - 3 ? -0.2 : 0, 0, z < 2 ? 0.2 : z > D - 3 ? -0.2 : 0, c); } } }
    for (let k = 0; k < perArea(24); k++) this.crumble();
    if (this.vent) this.flowed = this.tick; const w = this.w, hot = this.tick - this.flowed < TPS * 8;
    for (let k = 0; k < perArea(170); k++) {
      const x = 2 + irnd(W - 4), z = 2 + irnd(D - 4), c = z * W + x, g = w.ground(x, z), i = at(x, g, z), m = w.m[i], up = w.m[i + YS];
      /* and what an explosion or a lava flow leaves behind weathers down: lone spikes go, lone holes fill */
      if (this.scar[c]) { this.scar[c]--; if (g < H - 2 && ROUGH.has(m) && !LIQUID[up] && !this.siteAt(x, z, 1)) { const n = [w.ground(x + 1, z), w.ground(x - 1, z), w.ground(x, z + 1), w.ground(x, z - 1)]; if (n.filter(q => q < g).length > 2) { w.clear(i); continue; } if (up === M.EMPTY && n.filter(q => q > g).length > 2) { w.put(i + YS, m); continue; }
        /* and a hillside of odds and ends settles down into being one thing or another */ const o = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]].map(([p, q]) => w.get(x + p, w.ground(x + p, z + q), z + q)), like = o.reduce((a, b) => (o.filter(q => q === b).length > o.filter(q => q === a).length ? b : a)); if (like !== m && ROUGH.has(like) && !this.owned(i) && o.filter(q => q === like).length > 3 && !o.some(q => q === M.GOLD && m === M.GOLD)) { w.put(i, like); continue; } } }
      if ((m === M.LAVA || up === M.LAVA) && !hot && this.wasM[c] !== M.LAVA && (up === M.LAVA ? w.m[i + 3 * YS] : m) !== M.LAVA) { for (let y = 0; y < 3; y++) if (w.m[i + y * YS] === M.LAVA) w.put(i + y * YS, this.wasM[c] === M.TURF ? M.DIRT : M.STONE); this.scar[c] = 60; this.cue("steam", x, g + 1, z); continue; }
      if (this.wasM[c] !== M.TURF || up !== M.EMPTY && up !== M.TUFT && up !== M.SNOW) continue;
      if (m === M.ASH || m === M.RUBBLE) { if (Math.random() < 0.22) w.clear(i); continue; }
      if (g > this.wasY[c] + 1) { if (m === M.DIRT && Math.random() < 0.2 && w.warmth > -0.3) w.put(i, M.TURF); continue; }
      if (g <= this.wasY[c] && (m === M.DIRT || m === M.STONE || m === M.ORE || m === M.COAL) && Math.random() < 0.1 && w.warmth > -0.3 && w.sky(x, g + 2, z) && !this.siteAt(x, z, 1) && Math.hypot(x - this.pond[0], z - this.pond[2]) > 9) w.put(i, m === M.DIRT ? M.TURF : M.DIRT);
    }
  }
  private flowed = -99999;
  /* had enough: up, and away over the hills */
  /* one good sweep: over it goes, and after two of those it takes the hint */
  swat(d: Duck, f: Folk) { const [vx, vz] = this.land.village, a = Math.atan2(d.x - vx, d.z - vz) + rnd(-0.4, 0.4); this.toss(d, Math.sin(a) * 0.5, 0.6, Math.cos(a) * 0.5); d.flap = 40; d.goose!.scared = TPS * 4; this.cue("honk", d.x, d.y, d.z); this.cue("feathers", d.x, d.y + 1, d.z); this.note("swept", d.x, d.y, d.z, 1, f); if (d.goose!.boss) { this.say(f, "oof", true); return; } if (--d.goose!.nerve <= 0) { this.offWith(d); /* three geese is enough for anybody */ const n = this.puffed[f.id] = (this.puffed[f.id] ?? 0) + 1; if (n === 3) { this.say(f, "puffed", true); this.tell(`${f.name} is out of breath. The rest are yours`); } } }
  offWith(d: Duck) { const g = d.goose!; if (g.gone) return; /* the one with the crown does not take no for an answer the first time */ if (g.boss) { g.boss = 0; g.nerve = 3; g.scared = TPS * 5; d.flap = 60; this.cue("honk", d.x, d.y, d.z, 3); this.tell("the king of the geese has lost his crown, and is coming back for it", "bad"); return; } g.gone = 1; d.mode = "ground"; d.flap = 200; this.cue("honk", d.x, d.y, d.z); this.cue("feathers", d.x, d.y + 1, d.z); this.note("goose", d.x, d.y, d.z); const [vx, vz] = this.land.village; d.yaw = Math.atan2(d.x - vx, d.z - vz); }
  /* true: nothing left for the duck in it to decide */
  private plunder(d: Duck, g: Goose) {
    const h = this.hearth(), [vx, vz] = this.land.village; if (g.gone) { g.gone++; d.flap = 9; d.y += Math.min(0.5, g.gone * 0.02); d.x = clamp(d.x + Math.sin(d.yaw) * 0.3, 1.2, W - 1.2); d.z = clamp(d.z + Math.cos(d.yaw) * 0.3, 1.2, D - 1.2); if (g.gone > 150) d.dead = true; return true; }
    d.t = 99; if (d.quack > 160) d.quack = irnd(160); if (g.side > 0) { if (g.side-- % 30 === 0) { const a = d.yaw + (d.id & 1 ? 1.5 : -1.5); d.tx = d.x + Math.sin(a) * 9; d.tz = d.z + Math.cos(a) * 9; } return false; }
    /* the goat has views on geese */
    const G = this.goat; if (G.home && G.mode === "ground" && Math.hypot(G.x - d.x, G.z - d.z) < 6) { const a = Math.atan2(d.x - vx, d.z - vz) + rnd(-0.3, 0.3); this.toss(d, Math.sin(a) * 1.3, 0.95, Math.cos(a) * 1.3); d.thrown = true; d.flap = 40; G.bleat = 0; this.cue("thud", G.x, G.y, G.z, 2); this.cue("feathers", d.x, d.y + 1, d.z); this.butted++; this.tell("the goat has got one!", "good"); return true; }
    if (g.scared > 0) { g.scared--; const a = Math.atan2(d.x - vx, d.z - vz); d.tx = d.x + Math.sin(a) * 12; d.tz = d.z + Math.cos(a) * 12; return false; }
    if (--g.t > 0) return false; g.t = 12;
    /* round the pantry, each in its own place */ const flock = this.geese, seat = (flock.indexOf(d) / Math.max(1, flock.length)) * TAU, far = 3.4 + flock.length * 0.28 + (flock.indexOf(d) & 1) * 1.5, px = h.x + 9.5 + Math.cos(seat) * far, pz = h.z + 7 + Math.sin(seat) * far, near = Math.hypot(h.x + 9.5 - d.x, h.z + 7 - d.z) < 8.5;
    if (this.stock.food > 0) { d.tx = px; d.tz = pz; if (near) { g.t = 210; this.stock.food--; g.got++; d.yaw = Math.atan2(h.x + 9.5 - d.x, h.z + 7 - d.z); this.cue("peck", d.x, d.y, d.z); this.note("stolen", d.x, d.y, d.z); } return false; }
    /* cupboard bare? then somebody's ankles */
    let f: Folk | null = null, b = 34; for (const q of this.folk) if (q.mode === "ground" && !q.inside) { const e = Math.hypot(q.x - d.x, q.z - d.z); if (e < b) { b = e; f = q; } }
    if (!f) { d.tx = px; d.tz = pz; } else if (b > 2.2) { d.tx = f.x; d.tz = f.z; } else { g.t = 110; this.drop(f); const a = Math.atan2(f.x - d.x, f.z - d.z); this.toss(f, Math.sin(a) * 0.3, 0.6, Math.cos(a) * 0.3); f.joy = Math.max(0, f.joy - 14); this.say(f, "goose", true); this.cue("honk", d.x, d.y, d.z); this.note("bitten", f.x, f.y, f.z, 1, f); }
    return false;
  }
  private stepGoat(g: Goat) {
    const w = this.w; g.moved = 0;
    if (g.mode === "held") return;
    if (--g.bleat < 0) { g.bleat = 260 + irnd(500); this.cue("bleat", g.x, g.y, g.z); }
    if (g.mode === "air") { const l = fly(w, g); if (l && g.vy <= 0.01) { g.mode = "ground"; g.roll = 0; g.thrown = false; if (l.speed > 0.5) this.cue("bleat", g.x, g.y, g.z); if (l.kind === "water") this.cue("splash", g.x, g.y, g.z, 3); } g.x = clamp(g.x, 1.5, W - 1.5); g.z = clamp(g.z, 1.5, D - 1.5); return; }
    if (hurtAt(w, g)) { this.toss(g, rnd(-0.5, 0.5), 1.1, rnd(-0.5, 0.5)); this.cue("bleat", g.x, g.y, g.z); return; }
    const s = settle(w, g); if (s === "fall") { this.toss(g, 0, 0, 0); g.spin = 0; return; } if (s === "buried") { g.y += 0.2; return; }
    const [vx, vz] = this.land.village, atHome = Math.hypot(g.x - vx, g.z - vz) < 24;
    if (atHome && !g.home) { g.home = true; this.note("goat", g.x, g.y, g.z); this.tell("THE GOAT IS BACK!", "good"); for (const f of this.folk) { f.joy = Math.min(100, f.joy + 30); } const f = this.folk[0]; if (f) this.say(f, "GOAT! MY GOAT!", true); }
    if (--g.t < 0) {
      g.t = 70 + irnd(200); g.chew = irnd(2) ? 40 : 0;
      if (g.home && Math.random() < 0.6 && this.folk.length) { const f = pick(this.folk); g.tx = f.x + rnd(-3, 3); g.tz = f.z + rnd(-3, 3); } else { g.tx = g.x + rnd(-5, 5); g.tz = g.z + rnd(-5, 5); }
    }
    const dx = g.tx - g.x, dz = g.tz - g.z, r = Math.hypot(dx, dz), Y = Math.floor(g.y + 0.35);
    const X0 = Math.floor(g.x), Z0 = Math.floor(g.z);
    if (LIQUID[w.get(X0, Y, Z0)] && LIQUID[w.get(X0, Y + 1, Z0)]) g.y += 0.15; else if (FLOOR[w.get(X0, Y - 1, Z0)]) g.y += (Y - g.y) * 0.4; else g.y -= 0.2;
    if (r > 0.8 && g.chew <= 0) {
      const a = Math.atan2(dx, dz); let t = a - g.yaw; t = Math.atan2(Math.sin(t), Math.cos(t)); g.yaw += t * 0.12;
      const nx = g.x + Math.sin(g.yaw) * 0.07, nz = g.z + Math.cos(g.yaw) * 0.07, X = Math.floor(nx), Z = Math.floor(nz); let ok = false;
      for (const s of [0, 1, -1, 2]) { const c = w.get(X, Y + s, Z), b = w.get(X, Y + s - 1, Z); if (!FLOOR[c] && !HURTS[c] && (FLOOR[b] || LIQUID[b])) { ok = true; if (s > 0) g.y += 0.4; break; } }
      if (ok && X > 0 && Z > 0 && X < W - 1 && Z < D - 1) { g.x = nx; g.z = nz; g.moved = 0.07; g.gait += 0.3; } else g.t = 0;
    } else if (g.chew > 0) { g.chew--; const c = w.get(Math.floor(g.x + Math.sin(g.yaw)), Y, Math.floor(g.z + Math.cos(g.yaw))); if (g.chew === 1 && (c === M.TUFT || c === M.FLOWER)) w.set(Math.floor(g.x + Math.sin(g.yaw)), Y, Math.floor(g.z + Math.cos(g.yaw)), M.EMPTY); }
  }

  /* ---- weather and what falls out of the sky ---- */
  cloud(x: number, z: number, kind: Cloud["kind"], t = TPS * 14) { this.clouds.push({ x, z, y: 57, t, dx: rnd(-0.012, 0.012), dz: rnd(-0.012, 0.012), kind }); }
  private weather() {
    const w = this.w;
    for (let k = this.clouds.length - 1; k >= 0; k--) {
      const c = this.clouds[k]; if (!c.held) c.t--; else c.t = Math.max(c.t, 90); if (c.kind === "storm" && !c.held) { c.dx = c.dx * 0.985 + (this.land.village[0] - c.x) * 0.00002; c.dz = c.dz * 0.985 + (this.land.village[1] - c.z) * 0.00002; } c.x = clamp(c.x + c.dx, 4, W - 4); c.z = clamp(c.z + c.dz, 4, D - 4);
      /* Once a thrown cloud is well clear of the village, the wind takes it. */
      if (c.kind === "storm" && !c.held && !c.full && Math.hypot(c.x - this.land.village[0], c.z - this.land.village[1]) > 68 && this.tick - (c.pushed ?? -9999) < TPS * 6) { this.cue("whoosh", c.x, c.y, c.z); this.note("blown", c.x, c.y, c.z); this.clouds.splice(k, 1); continue; }
      if (c.t <= 0) { this.clouds.splice(k, 1); continue; }
      const cold = c.kind === "snow" || (w.warmth < -0.4), n = c.kind === "storm" && !c.wee ? 5 : 3, r = c.kind === "storm" ? (c.wee ? 11 : 22) : 9;
      for (let q = 0; q < n; q++) if (w.nb < 2600) { const a = Math.random() * TAU, d = Math.sqrt(Math.random()) * r; w.throwBit(clamp(c.x + Math.cos(a) * d, 0.5, W - 0.5), c.y - 2, clamp(c.z + Math.sin(a) * d * 0.75, 0.5, D - 0.5), 0, cold ? -0.12 : -0.7, 0, cold ? M.SNOW : (c.kind === "storm" && Math.random() < 0.6) ? M.EMPTY : M.WATER); }
      if (c.kind === "storm" && c.t < TPS * 34 && Math.random() < (c.wee ? 0.008 : 0.016)) { /* it likes a chimney, if there is one underneath */
        const s = Math.random() < 0.6 ? this.sites.filter(q => q.beds && q.once && Math.abs(q.x + q.w / 2 - c.x) < 24 && Math.abs(q.z + q.d / 2 - c.z) < 20) : [], q = s.length ? pick(s) : null; if (q) this.bolt(q.x + 1 + irnd(q.w - 2), q.z + 1 + irnd(q.d - 2), true); else this.bolt(clamp(c.x + rnd(-19, 19), 3, W - 4) | 0, clamp(c.z + rnd(-15, 15), 3, D - 4) | 0, true); }
    }
    /* a shower of its own now and then, and snow in winter */
    if (this.tick % (TPS * 30) === 0 && this.clouds.length === 0 && !this.freeze) { if (this.winter > 0.4) { if (Math.random() < 0.6) this.cloud(WEST + rnd(20, 120), NORTH + rnd(20, 120), "snow", TPS * 16); } else if (this.tick > TPS * 90 && Math.random() < 0.3) this.cloud(WEST + rnd(20, 120), NORTH + rnd(20, 120), "rain", TPS * 12); }
  }
  /* one good shake, and out comes a bathful */
  wring(c: Cloud) {
    if (!c.full) return; c.full--; const w = this.w, cold = w.warmth < -0.4; for (let q = 0; q < 46 && w.nb < 2900; q++) { const a = Math.random() * TAU, d = Math.sqrt(Math.random()) * 13; w.throwBit(clamp(c.x + Math.cos(a) * d, 0.5, W - 0.5), c.y - 2 - Math.random() * 5, clamp(c.z + Math.sin(a) * d * 0.75, 0.5, D - 0.5), 0, cold ? -0.2 : -0.8, 0, cold ? M.SNOW : q % 3 ? M.EMPTY : M.WATER); }
    this.cue("splash", c.x, c.y - 6, c.z, 1.4); this.shake = Math.max(this.shake, 0.35); if (!c.full) { c.wee = true; this.cue("boing", c.x, c.y, c.z, 1); this.tell("wrung out! there is hardly anything left of it. out it goes", "good"); }
  }
  /* the tallest thing anybody has put up, if it is tall enough to be interesting to lightning */
  rod(): { x: number; y: number; z: number } | null { const s = this.sites.find(q => (q.kind === "tower" || q.kind === "light") && q.once && q.done); if (s) return { x: s.x + s.w / 2, y: s.y + s.h, z: s.z + s.d / 2 }; const f = (this.follies ?? []).filter(q => q.h >= 14).sort((a, b) => b.h - a.h)[0]; return f ? { x: f.x + f.w / 2, y: f.y + f.h, z: f.z + f.d / 2 } : null; }
  bolt(x: number, z: number, storm = false) {
    const r = storm ? this.rod() : null; if (r && Math.random() < 0.8) { this.cue("bolt", r.x, r.y, r.z); this.shake = Math.max(this.shake, 0.6); if (this.tick - this.rodT > TPS * 25) { this.tell("the lightning went for the tall one, and not for the roofs", "good"); this.rodT = this.tick; } return; }
    const y = this.w.strike(x, z); this.cue("bolt", x + 0.5, y, z + 0.5); this.shake = Math.max(this.shake, 0.8); this.shoo(x, z, 24);
    for (const f of [...this.folk]) { const d = Math.hypot(f.x - x, f.z - z); if (d < 2.6) { this.drop(f); this.toss(f, rnd(-0.3, 0.3), 0.9, rnd(-0.3, 0.3)); this.say(f, "zap", true); this.hurt(f, 45, "zap"); this.deed(f, "sparky"); this.note("zapped", f.x, f.y, f.z, 1, f); } else if (d < 20) this.scare(f, x, z); }
  }
  /* down it comes. nobody ever writes to complain */
  parcel() {
    const b = this.balloon; if (!b || b.got) return null; b.got = 1; const n = this.folk.length, l: [string, "wood" | "food" | "stone" | "gold", number][] = [["firewood", "wood", 24], ["dinners", "food", 8 + n], ["cut stone", "stone", 10]]; if (this.seenOf.gold && this.stars > 14) l.push(["gold", "gold", 4]);
    const short = l.find(q => q[1] === "food" && this.stock.food < n * 0.6 || q[1] === "wood" && this.stock.wood < 10), [name, k, m] = short ?? pick(l); this.stock[k] += m; this.tell(`a parcel! ${m} ${name}, and a note that says "not for you"`, "good"); this.note("parcel", b.x, b.y - 6, b.z, m, undefined, k); this.cue("pop", b.x, b.y, b.z, 2); return { k, m };
  }
  private stepSky() {
    const B = this.balloon; if (B) { B.t++; B.x += B.vx; B.z += B.vz; if (B.got) { B.got++; B.y += 0.5; } if (B.x < -34 || B.z < -34 || B.x > W + 34 || B.z > D + 34 || B.got > 160) this.balloon = null; }
    else if (--this.post <= 0) { this.post = TPS * (130 + irnd(90)); if (!this.giant && !this.meteors.length && !this.vent && !this.gloom && this.folk.length > 3 && this.hour > 0.24 && this.hour < 0.74) { const a = Math.random() * TAU, [vx, vz] = this.land.village, s = 0.075; this.balloon = { x: vx + Math.sin(a) * 86, z: vz + Math.cos(a) * 86, y: 39 + rnd(0, 4), vx: -Math.sin(a) * s, vz: -Math.cos(a) * s, t: 0, hue: irnd(4), got: 0 }; this.tell("a balloon! with a parcel on it", "good"); } }
    const w = this.w;
    for (let k = this.meteors.length - 1; k >= 0; k--) {
      const m = this.meteors[k]; m.x += m.vx; m.y += m.vy; m.z += m.vz;
      if (m.hit) { m.vy -= 0.03; if (m.x < -30 || m.z < -30 || m.x > W + 30 || m.z > D + 30 || m.y < -10) { this.meteors.splice(k, 1); continue; } }
      /* (out past the edge there is nothing to run into, and a golden one that was caught is in somebody's hand) */
      const c = m.y >= H || !w.inside(m.x | 0, m.y | 0, m.z | 0) || (m.gold && m.hit) || (!m.hit && m.gx !== undefined && Math.hypot(m.x - m.gx, m.z - m.gz!) > 9) ? 0 : w.get(m.x | 0, m.y | 0, m.z | 0);
      if ((c && !SOFT[c] && c !== M.WATER) || m.y < 2) {
        const X = m.x | 0, Y = Math.max(3, Math.round(m.y - m.r * 0.3)), Z = m.z | 0, R = Math.ceil(m.r) + 2;
        w.explode(m.x, Y, m.z, m.r, m.r < 4 ? 0.3 : 0.5);
        /* what it touches melts, and sets into a black bowl that does not slide back in */
        for (let y = -R; y <= 2; y++) for (let z = -R; z <= R; z++) for (let x = -R; x <= R; x++) {
          const d = Math.hypot(x, y, z) + rnd(-0.4, 0.4); if (d < m.r - 1.2 || d > m.r + 1.7 || X + x < 1 || Z + z < 1 || X + x > W - 2 || Z + z > D - 2 || Y + y < 1) continue;
          const i = at(X + x, Y + y, Z + z), c = w.m[i]; if (KINDS[c] === KIND.POWDER || c === M.SOIL || c === M.TURF || c === M.DIRT) w.put(i, c === M.SAND && Math.random() < 0.12 ? M.GLASS : Math.random() < 0.45 ? M.COAL : M.STONE);
        } this.cue("bigboom", m.x, m.y, m.z, m.r);
        /* (a little one brings a little fire: one roof to see to, not the whole street) */
        const hot = m.r < 4 ? 3 : 14; for (let q = 14 - hot; q < 34; q++) w.throwBit(m.x, m.y + 1, m.z, rnd(-0.4, 0.4), rnd(0.2, 0.8), rnd(-0.4, 0.4), q < 14 ? M.LAVA : q < 24 ? M.GOLD : M.ORE);
        /* what a golden one is made of stays where it fell */
        if (m.gold) for (let q = 0, n = 0; q < 60 && n < 9; q++) { const x = clamp(X + irnd(5) - 2, 1, W - 2), z = clamp(Z + irnd(5) - 2, 1, D - 2), y = w.ground(x, z); if (y > 1 && y < H - 2 && w.get(x, y, z) !== M.GOLD) { w.put(at(x, y, z), M.GOLD); n++; } }
        this.note("meteor", m.x, m.y, m.z, m.hit ? 2 : 1); this.meteors.splice(k, 1);
      }
    }
    for (let k = this.rockets.length - 1; k >= 0; k--) {
      const r = this.rockets[k]; r.t--; r.x += r.vx; r.y += r.vy; r.z += r.vz;
      if (r.nuke) { r.vy -= 0.02; if (r.y < H && (FLOOR[w.get(r.x | 0, r.y | 0, r.z | 0)] || r.y < 2)) { this.cue("nuke", r.x, r.y, r.z); this.shake = 3; w.explode(r.x, r.y + 2, r.z, 19, 0.6); for (let q = 0; q < 14; q++) w.explode(r.x + rnd(-16, 16), r.y + rnd(0, 5), r.z + rnd(-16, 16), rnd(4, 7), 0.8); this.aftermath(r.x, r.y, r.z); this.note("nuke", r.x, r.y, r.z); this.rockets.splice(k, 1); } continue; }
      r.vy += 0.004; r.vx += rnd(-0.01, 0.01); r.vz += rnd(-0.01, 0.01);
      if (r.t <= 0) {
        /* (somebody leaving for good is a puff of smoke, and not a celebration) */ this.cue(r.dull ? "steam" : "firework", r.x, r.y, r.z, r.hue); this.rockets.splice(k, 1); if (!r.gift) this.note("firework", r.x, r.y, r.z); this.shoo(r.x, r.z, 30);
        for (const f of this.folk) if (f.mode === "ground" && Math.hypot(f.x - r.x, f.z - r.z) < 50) { if (Math.random() < 0.4) this.say(f, "ooh"); f.joy = Math.min(100, f.joy + 8); if (!f.safe && !f.burning && f.job !== "cheer" && Math.random() < 0.6 && f.anim !== "sleep") { this.drop(f); f.job = "cheer"; f.yaw = Math.atan2(r.x - f.x, r.z - f.z); } }
      }
    }
    if (this.vent) {
      const v = this.vent; v.t--;
      if (v.warn <= 0 && v.t > 0 && this.tick % 30 === 0) {
        /* a cork: enough that is solid piled on top of the hole, and it has nowhere to come out */
        let n = 0; for (let y = 1; y <= 4; y++) for (let z = -2; z <= 2; z++) for (let x = -2; x <= 2; x++) if (FLOOR[w.get((v.x | 0) + x, Math.round(v.y) + y, (v.z | 0) + z)]) n++;
        this.cork = n / 62; if (n >= 62) { this.vent = null; this.shake = 1; this.cue("thud", v.x, v.y + 4, v.z, 3); this.cue("steam", v.x, v.y + 5, v.z); this.note("corked", v.x, v.y, v.z); return; }
      }
      if (v.warn > 0) { v.warn--; this.cork = 0; if (v.warn % 12 === 0) { this.cue("rumble", v.x, v.y, v.z); this.shake = Math.max(this.shake, 0.35); } if (v.warn === 0) { w.explode(v.x, v.y, v.z, 4.5, 0.3); this.cue("bigboom", v.x, v.y, v.z, 6); } }
      else if (v.t > 0) { /* mostly it wells up and runs; now and then it spits */ for (let q = 0; q < (v.t % 2) + 1; q++) /* (half a cork is worth having) */ if (Math.random() > this.cork * 0.85) w.throwBit(v.x + rnd(-1, 1), v.y + 1.5, v.z + rnd(-1, 1), rnd(-0.03, 0.03), rnd(0.05, 0.25), rnd(-0.03, 0.03), M.LAVA); if (v.t % 40 < 5) w.throwBit(v.x, v.y + 2, v.z, rnd(-0.14, 0.14), rnd(0.6, 1), rnd(-0.14, 0.14), M.LAVA); }
      else { this.vent = null; this.note("ventover"); }
    }
  }
  /* how well stopped up the hole in the hill is, 0 .. 1 */
  cork = 0;
  /* ---- the very large duck ---- */
  hatch() {
    const [vx, vz] = this.land.village; let best = 0, X = 8, Z = 8;
    /* The giant still gets the same head start on its walk to the houses. */
    for (const [a, b] of [[8, CORE / 2], [CORE - 9, CORE / 2], [CORE / 2, CORE - 9], [9, CORE - 10], [CORE - 10, CORE - 10]]) {
      const x = WEST + a, z = NORTH + b, d = Math.hypot(x - vx, z - vz) + Math.random() * 30;
      if (d > best) { best = d; X = x; Z = z; }
    }
    const y = this.w.ground(X | 0, Z | 0) + 1; this.giant = { x: X, y: y + 50, z: Z, ox: X, oy: y + 50, oz: Z, yaw: Math.atan2(vx - X, vz - Z), gait: 0, moved: 0, fed: 0, need: 230, t: 0, tx: vx, tz: vz, seed: false, peck: 0, fly: 0, scared: 0, honk: 60 }; return this.giant;
  }
  private rodT = -1e9; private offT = -1e9;
  /* (a duck does not mind if they are wet) */
  private seedAt(x: number, z: number) { const w = this.w; let y = w.top(x, z); for (let k = 0; k < 7 && y > 0 && LIQUID[w.get(x, y, z)]; k++) y--; return y > 0 && w.get(x, y, z) === M.SEED ? y : -1; }
  private stepGiant(g: Giant) {
    const w = this.w; g.ox = g.x; g.oy = g.y; g.oz = g.z; g.moved = 0; if (g.peck > 0) g.peck--; if (--g.honk < 0) { g.honk = 140 + irnd(200); this.cue("honk", g.x, g.y + 14, g.z); }
    if (g.fly) { g.fly++; g.y += Math.min(0.9, g.fly * 0.02); g.x += Math.sin(g.yaw) * 0.5; g.z += Math.cos(g.yaw) * 0.5; if (g.y > 130) this.giant = null; return; }
    /* it stands on whatever is under its feet, and what is under its feet does not stand for long */
    let floor = 0; const cs = Math.sin(g.yaw), cc = Math.cos(g.yaw); for (const s of [-1, 1]) floor = Math.max(floor, w.ground(clamp(g.x + cc * 2 * s | 0, 0, W - 1), clamp(g.z - cs * 2 * s | 0, 0, D - 1), clamp(Math.round(g.y) + 2, 1, H - 1)) + 1, LAKE_Y - 1);
    g.y += clamp(floor - g.y, -0.8, 0.25); if (g.y > floor + 3) { if (g.y < floor + 4) { this.shake = 1.4; this.cue("thud", g.x, floor, g.z, 5); } return; }
    if (g.scared > 0) g.scared--;
    if (--g.t < 0) {
      g.t = 24; let best = 1e9; g.seed = false;
      if (g.dry && !g.scared) { for (let k = 0; k < 1600; k++) { const a = Math.random() * TAU, r = Math.sqrt(Math.random()) * 80, x = g.x + Math.cos(a) * r | 0, z = g.z + Math.sin(a) * r | 0; if (r > best || x < 1 || z < 1 || x > W - 2 || z > D - 2 || w.get(x, w.top(x, z), z) !== M.WATER) continue; best = r; g.tx = x; g.tz = z; g.seed = true; } if (!g.seed) g.dry = 0; }
      else
      if (!g.scared) for (let k = 0; k < 900; k++) { const a = Math.random() * TAU, r = Math.sqrt(Math.random()) * 52, x = g.x + Math.cos(a) * r | 0, z = g.z + Math.sin(a) * r | 0; if (x < 1 || z < 1 || x > W - 2 || z > D - 2 || r > best || g.no && this.tick < g.no[2] && Math.hypot(x - g.no[0], z - g.no[1]) < 15) continue; const y = this.seedAt(x, z); if (y > 0) { best = r; g.tx = x; g.tz = z; g.seed = true; } }
      if (!g.seed && !g.scared) { /* straw. nothing makes a nest like somebody's roof */ let s: Site | null = null, d = 1e9; for (const q of this.sites) if (q.beds && q.once) { const e = Math.hypot(q.x + q.w / 2 - g.x, q.z + q.d / 2 - g.z); if (e < d) { d = e; s = q; } } if (s) { g.tx = s.x + s.w / 2; g.tz = s.z + s.d / 2; } else { g.tx = this.land.village[0]; g.tz = this.land.village[1]; } }
    }
    const dx = g.tx - g.x, dz = g.tz - g.z, r = Math.hypot(dx, dz), a = Math.atan2(dx, dz); let t = a - g.yaw; t = Math.atan2(Math.sin(t), Math.cos(t)); g.yaw += clamp(t, -0.05, 0.05);
    if (r > (g.seed ? 5.5 : 8)) {
      const sp = (g.scared ? 0.26 : 0.1) * Math.max(0.2, Math.cos(t)); g.x = clamp(g.x + Math.sin(g.yaw) * sp, 4, W - 4); g.z = clamp(g.z + Math.cos(g.yaw) * sp, 4, D - 4); g.moved = sp; const was = Math.floor(g.gait / Math.PI); g.gait += sp * 1.1;
      if (Math.floor(g.gait / Math.PI) !== was) { this.shake = Math.max(this.shake, 0.4); this.cue("thud", g.x, g.y, g.z, 2); this.tread3(g.x + cc * (was & 1 ? 2 : -2), g.y, g.z - cs * (was & 1 ? 2 : -2), 2.2); for (const f of this.folk) if (Math.hypot(f.x - g.x, f.z - g.z) < 15) this.scare(f, g.x, g.z); }
    } else if (g.seed && g.dry) {
      if (g.t % 8 === 0) { g.peck = 8; let n = 0; for (let q = -5; q <= 5 && n < 3; q++) for (let p = -5; p <= 5 && n < 3; p++) { const x = clamp(g.tx + p, 1, W - 2), z = clamp(g.tz + q, 1, D - 2), y = w.top(x, z); if (w.get(x, y, z) === M.WATER) { w.clear(at(x, y, z)); n++; } } if (n) this.cue("splash", g.tx, g.y, g.tz, 0.5); else g.t = 0; g.dry = Math.max(0, g.dry - n); if (!g.dry) { g.t = 0; g.honk = 0; this.tell("aaah. now, where was it? SEEDS", "good"); this.note("drunk", g.x, g.y, g.z); } }
    } else if (g.seed) {
      if (g.t % 8 === 0) { g.peck = 8; let n = 0; for (let q = -6; q <= 6 && n < 5; q++) for (let p = -6; p <= 6 && n < 5; p++) { const x = clamp(g.tx + p, 1, W - 2), z = clamp(g.tz + q, 1, D - 2), y = this.seedAt(x, z); if (y > 0) { w.clear(at(x, y, z)); n++; } } g.fed += n; if (n) this.cue("peck", g.tx, g.y, g.tz); else g.t = 0; if (g.fed >= g.need) this.contented(g); else if (Math.floor((g.fed / g.need) * 4) > (g.course ?? 0)) { /* nobody eats a whole dinner standing in the same place */ g.course = Math.floor((g.fed / g.need) * 4); g.no = [g.x, g.z, this.tick + TPS * 14]; g.t = 0; g.honk = 0; if (g.course === 2) g.dry = 30; this.note("course", g.x, g.y, g.z, g.course); } }
    } else if (this.tick % 34 === 0) {
      g.peck = 14; this.cue("place", g.tx, g.y + 8, g.tz, M.THATCH); let n = 0;
      for (let k = 0; k < 500 && n < 9; k++) { const x = clamp(g.tx + rnd(-6, 6) | 0, 1, W - 2), z = clamp(g.tz + rnd(-6, 6) | 0, 1, D - 2), y = w.ground(x, z), c = w.get(x, y, z); if (y < g.y + 3 || (c !== M.THATCH && c !== M.PLANK && !plastered(c) && c !== M.WOOD && c !== M.WINDOW && !(tiled(c) && Math.random() < 0.4))) continue; w.clear(at(x, y, z)); n++; if (n % 4 === 0) w.throwBit(x + 0.5, y + 1, z + 0.5, rnd(-0.3, 0.3), rnd(0.3, 0.7), rnd(-0.3, 0.3), M.ASH); }
      for (const f of this.folk) if (Math.hypot(f.x - g.x, f.z - g.z) < 16) { this.scare(f, g.x, g.z); if (Math.random() < 0.3) this.say(f, "duck", true); }
    }
  }
  private tread3(x: number, y: number, z: number, r: number) { const w = this.w; for (let q = -3; q <= 3; q++) for (let p = -3; p <= 3; p++) for (let k = 0; k < 4; k++) { if (Math.hypot(p, q) > r) continue; const X = x + p | 0, Y = Math.round(y) + k, Z = z + q | 0; if (!w.inside(X, Y, Z)) continue; const c = w.get(X, Y, Z); if (c && !LIQUID[c] && TOUGH[c] < 0.2 && c !== M.DIRT && c !== M.TURF && c !== M.SAND && c !== M.SEED) w.clear(at(X, Y, Z)); } }
  private contented(g: Giant) {
    g.fly = 1; this.cue("honk", g.x, g.y + 14, g.z, 2); this.cue("feathers", g.x, g.y + 6, g.z); const w = this.w, y0 = Math.round(g.y);
    for (let y = 0; y < 5; y++) for (let z = -2; z <= 2; z++) for (let x = -2; x <= 2; x++) if (Math.hypot(x / 1.9, (y - 2) / 2.5, z / 1.9) < 1) { const X = g.x + x | 0, Z = g.z + z | 0; if (w.inside(X, y0 + y, Z)) w.set(X, y0 + y, Z, M.GOLD); }
    this.note("egg", g.x, g.y, g.z); this.tell("it has left something behind. it's an egg. it's GOLD", "good");
  }
  /* a bang, a rocket, a bolt: it does not care for any of them */
  shoo(x: number, z: number, r: number) { for (const d of this.geese) if (d.mode === "ground" && !d.goose!.scared && Math.hypot(d.x - x, d.z - z) < r * 0.45) { d.goose!.scared = TPS * 4; d.flap = 60; if (--d.goose!.nerve <= 0) this.offWith(d); }
    const g = this.giant; if (!g || g.fly || Math.hypot(g.x - x, g.z - z) > r) return; const a = Math.atan2(g.x - x, g.z - z), [vx, vz] = this.land.village, b = Math.hypot(g.x - vx, g.z - vz) > 14 ? Math.atan2(g.x - vx, g.z - vz) : a; g.scared = TPS * 9; g.t = TPS * 9; g.seed = false; g.tx = clamp(g.x + Math.sin(b) * 60, 6, W - 6); g.tz = clamp(g.z + Math.cos(b) * 60, 6, D - 6); g.honk = 0; this.note("shooed", g.x, g.y, g.z); }
  rocket(x: number, z: number, gift = false, dull = false) { const y = this.w.top(x | 0, z | 0) + 1; this.rockets.push({ x, y, z, vx: rnd(-0.04, 0.04), vy: 0.35, vz: rnd(-0.04, 0.04), t: 62 + irnd(16), hue: Math.random(), gift, dull }); this.cue("whistle", x, y, z); }
  /* one that comes in low over the far hills, and takes its time */
  star(x: number, z: number, r: number, hp = 1) {
    const y = this.w.top(x | 0, z | 0), n = TPS * 9, [X, Y, Z] = this.ahead ?? [x + 40, y + 50, z - 40];
    this.meteors.push({ x: X, y: Y, z: Z, vx: (x - X) / n, vy: (y - Y) / n, vz: (z - Z) / n, r, gx: x, gz: z, hp });
  }
  meteor(x: number, z: number, r = 6, slow = 1) { const y = this.w.top(x | 0, z | 0); this.meteors.push({ x: x + 62, y: y + 112, z: z - 38, vx: -0.62 * slow, vy: -1.12 * slow, vz: 0.38 * slow, r, gx: x, gz: z }); this.cue("whistle", x, y + 60, z, 3); }
  /* black ground, burning woods, nothing left standing, ash for a minute, and glowcaps where it hit */
  private aftermath(x: number, y: number, z: number) {
    const w = this.w, R = 46; this.fallout = TPS * 75;
    for (let q = -R; q <= R; q++) for (let p = -R; p <= R; p++) {
      const X = Math.round(x + p), Z = Math.round(z + q), d = Math.hypot(p, q) + rnd(-4, 4); if (d > R || X < 1 || Z < 1 || X > W - 2 || Z > D - 2) continue;
      const g = w.ground(X, Z), i = at(X, g, Z), c = w.m[i], u = w.m[i + YS];
      if (u && u !== M.WATER && !FLOOR[u] && !LIQUID[u]) w.clear(i + YS);
      if (c === M.TURF || c === M.SAND || c === M.PATH || c === M.DIRT || c === M.SOIL || c === M.SPRINGMOSS) w.put(i, d < 20 ? (Math.random() < 0.6 ? M.COAL : M.STONE) : Math.random() < 1.25 - d / R ? (Math.random() < 0.5 ? M.COAL : M.DIRT) : c);
      else if (BURN[c] > 0.05 && d < 40 && Math.random() < 0.25) w.ignite(i);
    }
    for (const f of [...this.folk]) { const d = Math.hypot(f.x - x, f.z - z); f.joy = 0; if (f.mode === "held") continue; if (d < 13) this.kill(f, "bang"); else if (d < 60) { const k = 1.1 - d / 90; this.drop(f); this.toss(f, ((f.x - x) / d) * k * 1.5, 0.7 + k * 0.6, ((f.z - z) / d) * k * 1.5); f.thrown = true; } }
    for (const s of [...this.sites]) if (s.kind !== "hearth" && Math.hypot(s.x + s.w / 2 - x, s.z + s.d / 2 - z) < 34) { for (let k = 0; k < s.cells.length; k++) { const c = w.m[s.cells[k]]; if (c && c !== M.DIRT && c !== M.BEDROCK && yOf(s.cells[k]) > s.y) { if (Math.random() < 0.12) w.throwBit(xOf(s.cells[k]), yOf(s.cells[k]), zOf(s.cells[k]), rnd(-0.7, 0.7), rnd(0.3, 1.1), rnd(-0.7, 0.7), c); w.clear(s.cells[k]); } } }
    this.tell("the valley will not forget this", "bad");
  }
  private ashfall() {
    if (!this.fallout) return; const w = this.w; this.fallout--;
    if (this.tick % 2 === 0) w.throwBit(rnd(3, W - 3), 88, rnd(3, D - 3), rnd(-0.1, 0.1), -0.3, rnd(-0.1, 0.1), M.ASH);
    if (this.fallout % 90 === 0) for (let k = 0; k < 40; k++) { const x = 3 + irnd(W - 6), z = 3 + irnd(D - 6), g = w.ground(x, z), i = at(x, g, z); if (w.m[i] === M.COAL && w.m[i + YS] === M.EMPTY) { w.put(i + YS, M.GLOWCAP); break; } }
  }
  /* had enough. there is only one quick way out of a valley like this */
  feast = -99999;
  /* what belongs to a house: the spade goes round it */
  private ownAt = -999; private own_ = new Map<number, number>(); /* (and what belongs to a stone house does not burn, beams and floorboards and all) */ private proof_ = new Set<number>();
  owned(i: number) { if (this.tick - this.ownAt > 20 || this.tick < this.ownAt) { this.ownAt = this.tick; this.own_.clear(); this.proof_.clear(); for (const s of this.sites) if (s.kind !== "farm" && s.kind !== "hearth") for (let k = 0; k < s.cells.length; k++) { const m = s.mats[k]; if (m !== M.EMPTY && m !== M.DIRT) { this.own_.set(s.cells[k], m); if (s.kind === "stonehouse") this.proof_.add(s.cells[k]); } } } return this.own_.get(i) === this.w.m[i]; }
  private cryFire(s: Site) { this.tell(`${s.name} ${are(s)} on FIRE!`, "bad"); this.cue("alarm", s.x + s.w / 2, s.y + 3, s.z + s.d / 2); }
  /* is this bit of it a bit of the house? */
  private belongs(s: Site, x: number, y: number, z: number) { return s.cells.includes(at(Math.floor(x), Math.floor(y), Math.floor(z))); }
  /* how much of it is standing, this minute (0..1) */
  sound(s: Site) { let n = 0; for (let k = 0; k < s.cells.length; k++) if (this.right(s, k)) n++; return n / Math.max(1, s.cells.length); }
  leave(f: Folk, why = "had enough") {
    this.drop(f); this.say(f, "leave", true); this.tell(`${f.name} has gone, by rocket: ${why}`, "bad"); this.note("left", f.x, f.y, f.z, 1, f); this.rocket(f.x, f.z, true, true); this.cue("whoosh", f.x, f.y, f.z); this.cue("steam", f.x, f.y, f.z);
    f.dead = true; this.folk = this.folk.filter(q => q !== f); if (f.home) f.home = null;
  }
  nuke(x: number, z: number) { this.rockets.push({ x, y: 110, z, vx: 0, vy: -0.6, vz: 0, t: 999, hue: 0, nuke: true }); this.cue("whistle", x, 60, z, 4); }

  /* ---- the village ---- */
  hearth() { return this.sites[0]; }
  private byHearth(b: Body) { const h = this.sites[0]; return Math.hypot(b.x - h.x - 3.5, b.z - h.z - 3.5) < 4.5 && b.mode === "ground"; }
  private bare = 0; private bailed = 0;
  /* walled in, all the way round? then somebody knocks a door in it: to get at the fire, and to let the rain out */
  private doorT = 0; private doorway() {
    const h = this.hearth(), w = this.w, Y = new Map<number, number>(), /* (the ground there, and not the roof over it; and room enough for a hat) */ up = (x: number, z: number, near = h.y + 1) => { const g = w.ground(x, z, Math.min(H - 5, near + 3)); return FLOOR[w.get(x, g + 2, z)] || FLOOR[w.get(x, g + 3, z)] ? -1 : g + 1; }, seen = new Set<number>(), q: number[] = []; const cx = h.x + 3, cz = h.z + 3;
    for (let b = 0; b < h.d; b++) for (let a = 0; a < h.w; a++) { const y = up(h.x + a, h.z + b); if (y < 1) continue; const k = (h.z + b) * W + h.x + a; seen.add(k); Y.set(k, y); q.push(k); }
    while (q.length) { const k = q.pop()!, x = k % W, z = (k / W) | 0, y = Y.get(k)!; if (Math.hypot(x - cx, z - cz) > 17) return; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const X = x + a, Z = z + b, j = Z * W + X; if (X < 2 || Z < 2 || X > W - 3 || Z > D - 3 || seen.has(j)) continue; const t = up(X, Z, y); if (t < 0 || t - y > 2 || y - t > 4) continue; seen.add(j); Y.set(j, t); q.push(j); } }
    let best: number[] | null = null, bn = 1e9; for (let k = 0; k < 24; k++) { const a = (k / 24) * TAU, l: number[] = []; let ok = true, out = false; for (let r = 3.5; r < 17 && ok; r += 0.5) for (const o of [-1, 0, 1]) { const x = Math.round(cx + Math.cos(a) * r - Math.sin(a) * o), z = Math.round(cz + Math.sin(a) * r + Math.cos(a) * o); if (this.siteAt(x, z, 0) && this.siteAt(x, z, 0) !== h) { ok = false; break; } const g = this.wasY[z * W + x]; if (Math.abs(g - h.y) > 3) { ok = false; break; } for (let y = g + 1; y < g + 8; y++) { const i = at(x, y, z), m = w.m[i]; if (m === M.BRICK || m === M.PLANK || m === M.STONE || m === M.WOOD || m === M.GLASS || m === M.ICE || m === M.RUBBLE || m === M.DIRT || m === M.SAND) { if (l[l.length - 1] !== i) l.push(i); out = true; } } } if (ok && out && l.length < bn) { bn = l.length; best = l; } }
    if (!best) return; for (const i of best) w.clear(i); this.doorT = this.tick; const [x, , z] = this.xyz(best[0]), f = this.folk.filter(q => q.mode === "ground" && !q.inside).sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z))[0]; this.cue("rubble", x, h.y + 2, z); this.tell(`${f ? f.name : "somebody"} knocked a doorway in your wall: to get at the fire, and to let the rain out`, "good"); if (f) this.say(f, "build", true);
  }
  private keepHearth() {
    if (this.tick % 240 === 120 && this.folk.length && (!this.doorT || this.tick - this.doorT > TPS * 90)) this.doorway();
    const h = this.sites[0]; if (!h || h.kind !== "hearth") return;
    const cx = h.x + 3, cz = h.z + 3, i = at(cx, h.y + 1, cz), w = this.w;
    /* nobody warms their hands at a pond: whatever has run in is bailed out again, bucket by bucket */
    if (this.tick % 6 === 0 && this.folk.length) { let n = 0; for (let k = 0; k < 90 && n < 3; k++) { const X = h.x - 6 + irnd(19), Z = h.z - 6 + irnd(19), Y = h.y + 1 + irnd(5); if (Math.hypot(X - cx, Z - cz) < 9 && w.get(X, Y, Z) === M.WATER) { w.clear(at(X, Y, Z)); n++; } } if (n) this.bailed++; else if (this.tick % 60 === 0) this.bailed = 0; if (this.bailed === 25) { const f = this.folk.filter(q => q.mode === "ground" && !q.inside).sort((a, b) => Math.hypot(a.x - cx, a.z - cz) - Math.hypot(b.x - cx, b.z - cz))[0]; if (f) { this.say(f, "bucket", true); this.tell("they are bailing out the fireplace"); this.cue("splash", cx, h.y + 2, cz, 0.6); } } }
    if (!h.lit) {
      if (this.tick % 5) return;
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) for (let dy = 0; dy < 3; dy++) { const c = w.m[i + dx + dz * SX + dy * YS]; if (c === M.EMBER || c === M.FIRE) { h.lit = this.tick; } }
      if (h.lit) { this.note("hearth", cx, h.y, cz); this.tell("the campfire is lit", "good"); this.cue("whoosh", cx, h.y + 1, cz); for (const f of this.folk) if (Math.random() < 0.5) this.say(f, "camp"); }
      else if (!this.gusty && this.ideas.has("lanterns") && this.tick % 600 === 0 && this.stock.wood > 0) { h.lit = this.tick; }
      return;
    }
    /* in winter it eats wood: that is what the pile is for */
    if (this.winter > 0.6 && this.tick % (TPS * 5) === 0) { if (this.stock.wood > 0) { this.stock.wood--; this.bare = 0; } else if (++this.bare === 4) this.tell("there is no firewood left: the fire will go out", "bad"); else if (this.bare > 9) { this.bare = 0; h.lit = 0; this.cue("steam", cx, h.y + 2, cz); this.tell("nothing left to burn: the campfire has gone out", "bad"); return; } }
    if (this.tick % 8) return;
    let wet = 0; for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) for (let dy = 1; dy < 3; dy++) if (w.m[i + dx + dz * SX + dy * YS] === M.WATER) wet++;
    /* a drizzle, or what drips off the snow, only makes it hiss. it takes a bucketful */
    if (wet && wet < 9) { for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) for (let dy = 1; dy < 3; dy++) { const j = i + dx + dz * SX + dy * YS; if (w.m[j] === M.WATER) w.clear(j); } this.cue("steam", cx, h.y + 2, cz); }
    else if (wet > 8) { h.lit = 0; this.cue("steam", cx, h.y + 2, cz); this.tell("the campfire has gone out", "bad"); return; }
    for (const d of [0, 1, -1, SX, -SX]) if (w.m[i + d] !== M.WOOD && w.m[i + d] !== M.VOID && !FLOOR[w.m[i + d]] || w.m[i + d] === M.EMBER) w.put(i + d, M.WOOD);
    for (const [d, y] of [[0, 1], [0, 2], [1, 1], [-SX, 1], [-1, 1], [SX, 1]] as const) { const j = i + d + y * YS, c = w.m[j]; if ((c === M.EMPTY || c === M.FIRE || c === M.SNOW) && Math.random() < 0.8) w.put(j, M.FIRE, 10 + irnd(8)); }
  }
  siteAt(x: number, z: number, m = 0) { for (const s of this.sites) if (x >= s.x - m && z >= s.z - m && x < s.x + s.w + m && z < s.z + s.d + m) return s; return null; }
  occupied(x: number, z: number, w: number, d: number, m: number) { for (const s of this.sites) if (x < s.x + s.w + m && z < s.z + s.d + m && x + w + m > s.x && z + d + m > s.z) return true; return false; }

  findPlot(w: number, d: number, from: number, gap = 3, near?: [number, number]): { x: number; y: number; z: number; rot: number } | null {
    const [vx, vz] = near ?? this.land.village; let best = 1e9, out: { x: number; y: number; z: number; rot: number } | null = null;
    for (let k = 0; k < 170; k++) {
      const a = Math.random() * TAU, r = from + Math.random() * 24, cx = vx + Math.cos(a) * r * 1.1, cz = vz + Math.sin(a) * r;
      const toX = vx - cx, toZ = vz - cz, rot = Math.abs(toX) > Math.abs(toZ) ? (toX > 0 ? 1 : 3) : toZ > 0 ? 0 : 2;
      const W2 = rot & 1 ? d : w, D2 = rot & 1 ? w : d, x = Math.round(cx - W2 / 2), z = Math.round(cz - D2 / 2);
      if (x < 4 || z < 4 || x + W2 > W - 4 || z + D2 > D - 4 || this.occupied(x, z, W2, D2, gap + 1) || this.follies.some(q => x < q.x + q.w + 2 && x + W2 > q.x - 2 && z < q.z + q.d + 2 && z + D2 > q.z - 2) || this.green(x, z, W2, D2, w < 5 ? 3 : 6)) continue;
      const [px, , pz, pr] = this.pond; if (pr && Math.hypot(x + W2 / 2 - px, z + D2 / 2 - pz) < pr + Math.max(W2, D2) / 2 + 2) continue;
      let lo = 99, hi = 0, bad = false;
      for (let q = -1; q <= D2 && !bad; q++) for (let p = -1; p <= W2; p++) {
        const g = this.w.ground(x + p, z + q), c = this.w.get(x + p, g, z + q), u = this.w.get(x + p, g + 1, z + q);
        if (g < LAKE_Y || LIQUID[u] || (c !== M.TURF && c !== M.DIRT && c !== M.SAND && c !== M.PATH && c !== M.STONE && c !== M.RUBBLE && c !== M.SPRINGMOSS && c !== M.SNOW)) { bad = true; break; }
        if (g < lo) lo = g; if (g > hi) hi = g;
        if (hi - lo > 3) { bad = true; break; }
      }
      if (bad || !this.reachable(x, z, W2, D2) || this.w.trees.some(t => t.x > x - 4 && t.x < x + W2 + 4 && t.z > z - 4 && t.z < z + D2 + 4)) continue;
      let score = r + (hi - lo) * 6;
      /* once bitten: not in the way the lava came */
      if (this.flow) { const [fx, fz] = this.flow, dx = vx - fx, dz = vz - fz, L = dx * dx + dz * dz || 1, t = clamp(((cx - fx) * dx + (cz - fz) * dz) / L, 0, 1); if (t < 0.8 && Math.hypot(cx - fx - dx * t, cz - fz - dz * t) < 12) score += 60; }
      if (score < best) { best = score; out = { x, z, rot, y: Math.round((lo + hi) / 2) }; }
    }
    return out;
  }
  /* where a pair of feet can get to from the campfire without a ladder. looked up afresh now and then */
  private reach = new Uint8Array(W * D); private reachT = -1e9;
  reachable(x: number, z: number, w: number, d: number) {
    if (this.tick - this.reachT > TPS * 5 || this.tick < this.reachT) {
      this.reachT = this.tick;
      const R = this.reach, Y = new Int8Array(W * D).fill(-2), h = this.hearth();
      const up = (x: number, z: number) => Y[z * W + x] === -2 ? (Y[z * W + x] = this.nav.surface(x, z)) : Y[z * W + x];
      // Mark each column when it enters the stack. Even a search of the
      // whole valley then fits in one slot per column.
      const q = new Int32Array(W * D), steps = [1, -1, W, -W];
      let count = 0;
      R.fill(0);
      for (let b = -2; b < h.d + 2; b++) for (let a = -2; a < h.w + 2; a++) if (up(h.x + a, h.z + b) > 0) {
        const i = (h.z + b) * W + h.x + a;
        R[i] = 1; q[count++] = i;
      }
      /* (and from wherever anybody happens to be: a wall round the campfire is not the end of the world) */
      for (const f of this.folk) if (f.mode === "ground" && !f.hole && !f.inside) {
        const X = f.x | 0, Z = f.z | 0, i = Z * W + X;
        if (X > 1 && Z > 1 && X < W - 2 && Z < D - 2 && !R[i] && Math.abs(up(X, Z) - f.y) < 3) {
          R[i] = 1; q[count++] = i;
        }
      }
      while (count) {
        const i = q[--count], y = Y[i];
        for (const step of steps) {
          const j = i + step;
          if (R[j]) continue;
          const X = j % W, Z = (j / W) | 0;
          if (X < 1 || Z < 1 || X >= W - 1 || Z >= D - 1) continue;
          const t = up(X, Z);
          if (t < 0 || t - y > 2 || y - t > 4) continue;
          R[j] = 1; q[count++] = j;
        }
      }
    }
    let n = 0, all = 0; for (let a = -2; a <= w + 1; a++) for (const b of [-2, d + 1]) { all++; if (this.reach[clamp(z + b, 0, D - 1) * W + clamp(x + a, 0, W - 1)]) n++; } for (let b = -2; b <= d + 1; b++) for (const a of [-2, w + 1]) { all++; if (this.reach[clamp(z + b, 0, D - 1) * W + clamp(x + a, 0, W - 1)]) n++; }
    return n > all * 0.35;
  }
  /* the grass round the campfire is everybody's: there has to be room to dance on it, and to put a roof or a wall there */
  green(x: number, z: number, w: number, d: number, m: number) { const s = this.sites[0]; return !!s && s.kind === "hearth" && x < s.x + s.w + m && z < s.z + s.d + m && x + w + m > s.x && z + d + m > s.z; }
  /* would it go here? the middle of it is under the hand, and the door looks at the campfire unless it is told otherwise */
  fit(kind: plans.SiteKind, cx: number, cz: number, turn = 0, look = 0): Fit {
    const plan = plans.of(kind, look), [vx, vz] = this.land.village, toX = vx - cx, toZ = vz - cz, rot = ((Math.abs(toX) > Math.abs(toZ) ? (toX > 0 ? 1 : 3) : toZ > 0 ? 0 : 2) + turn) & 3;
    const w = rot & 1 ? plan.d : plan.w, d = rot & 1 ? plan.w : plan.d, x = Math.round(cx - w / 2), z = Math.round(cz - d / 2), out = { ok: false, why: "", x, y: 0, z, w, d, rot, plan };
    if (x < 3 || z < 3 || x + w > W - 3 || z + d > D - 3) return { ...out, y: this.w.ground(clamp(cx | 0, 0, W - 1), clamp(cz | 0, 0, D - 1)), why: "too near the edge" };
    let lo = 99, hi = 0, wet = false, odd = false; const hs: number[] = [];
    for (let q = 0; q < d; q++) for (let p = 0; p < w; p++) { const g = this.w.ground(x + p, z + q), c = this.w.get(x + p, g, z + q); hs.push(g); if (g < lo) lo = g; if (g > hi) hi = g; if (LIQUID[this.w.get(x + p, g + 1, z + q)] || g < LAKE_Y) wet = true; if (c === M.PLANK || c === M.THATCH || tiled(c) || plastered(c) || c === M.BRICK || c === M.BEDROCK) odd = true; }
    hs.sort((a, b) => a - b); out.y = hs[hs.length >> 1];
    if (this.occupied(x, z, w, d, kind === "lamp" ? 0 : 2)) out.why = "something is there already"; else if (this.green(x, z, w, d, kind === "lamp" ? 1 : 6)) out.why = "leave some room round the campfire"; else if (wet) out.why = "too wet"; else if (this.folk.some(f => f.hole && this.tick - f.hole < TPS * 40 && f.x > x - 4 && f.z > z - 4 && f.x < x + w + 4 && f.z < z + d + 4)) out.why = "somebody is stuck in a hole there"; else if (hi - lo > (kind === "duck" ? 9 : 7)) out.why = "too steep"; else if (odd) out.why = "there is something in the way"; else if (!this.reachable(x, z, w, d)) out.why = "nobody can get there on foot";
    else out.ok = true;
    return out;
  }
  /* here, or as near to here as it will go */
  nearest(kind: plans.SiteKind, cx: number, cz: number, turn = 0, look = 0): Fit {
    const f = this.fit(kind, cx, cz, turn, look); if (f.ok || f.why === "too near the edge" && (cx < -4 || cz < -4 || cx > W + 4 || cz > D + 4)) return f;
    for (const r of [2, 4, 6, 9, 12, 16, 20, 25, 30, 36, 44]) { let best = 1e9, out: Fit | null = null; for (let k = 0; k < 8 + r; k++) { const a = (k / (8 + r)) * TAU, q = this.fit(kind, cx + Math.cos(a) * r, cz + Math.sin(a) * r, turn, look), d = Math.abs(q.y - f.y); if (q.ok && d < best) { best = d; out = q; } } if (out) return out; }
    return f;
  }
  /* what a building still wants, counted block by block, less what has been carried there already */
  left(s: Site) { const n = { wood: 0, stone: 0, gold: 0 }; for (let k = 0; k < s.cells.length; k++) { const m = s.mats[k]; if (m === M.EMPTY || m === M.DIRT || m === M.SOIL || m === M.PATH || this.right(s, k)) continue; n[m === M.GOLD ? "gold" : m === M.BRICK || tiled(m) ? "stone" : "wood"]++; } return { wood: Math.max(0, Math.ceil((n.wood - s.paid.wood) / PER)), stone: Math.max(0, Math.ceil((n.stone - s.paid.stone) / PER)), gold: Math.max(0, Math.ceil((n.gold - s.paid.gold) / plans.AU)) }; }
  /* the presents that can be seen */
  bestow(id: string) {
    const [vx, vz] = this.land.village, w = this.w, h = this.hearth(), clear = (x: number, z: number) => w.ground(x, z) > LAKE_Y && !this.siteAt(x, z, 1) && w.get(x, w.ground(x, z), z) === M.TURF && !LIQUID[w.get(x, w.ground(x, z) + 1, z)];
    if (id === "flock") for (let k = 0; k < 7; k++) { const d = this.addDuck(this.pond[0] - 4 + k * 1.4, this.pond[2] + rnd(-2, 3), this.w.ground(this.pond[0], this.pond[2]) + 14 + k * 2, k % 2 ? TPS * 150 : 0); d.flap = 60; }
    if (id === "garden") for (let z = -26; z <= 26; z++) for (let x = -26; x <= 26; x++) { const r = Math.hypot(x, z), X = vx + x, Z = vz + z; if (r > 26 || r < 6 || Math.sin(X * 0.45) + Math.cos(Z * 0.5) + Math.random() * 0.8 < 0.75 || !clear(X, Z)) continue; const g = w.ground(X, Z); if (!w.get(X, g + 1, Z) || w.get(X, g + 1, Z) === M.TUFT) w.set(X, g + 1, Z, M.FLOWER); }
    if (id === "orchard") { let n = 0; for (let k = 0; k < 300 && n < 9; k++) { const a = Math.random() * TAU, r = 18 + Math.random() * 18, x = Math.round(vx + Math.cos(a) * r), z = Math.round(vz + Math.sin(a) * r); if (x < 6 || z < 6 || x > W - 7 || z > D - 7 || !clear(x, z) || this.siteAt(x, z, 4) || w.trees.some(t => !t.dead && Math.abs(t.x - x) + Math.abs(t.z - z) < 8)) continue; w.plantTree(x, w.ground(x, z) + 1, z, 2); n++; } }
    if (id === "lights") { let n = 0; for (let k = 0; k < 400 && n < 10; k++) { const a = k * 2.4, r = 9 + (k % 40) * 0.7, x = Math.round(vx + Math.cos(a) * r), z = Math.round(vz + Math.sin(a) * r); if (this.sites.some(s => s.kind === "lamp" && Math.hypot(s.x - x, s.z - z) < 9)) continue; const f = this.fit("lamp", x, z); if (f.ok) { this.raise("lamp", f.x, f.z, 0, true, 0, f.y); n++; } } }
    if (id === "statue") { const p = this.findPlot(7, 7, 11, 1); if (p) { const g = p.y, B = (x: number, y: number, z: number, m: number) => w.set(p.x + x, g + y, p.z + z, m); for (let z = 0; z < 7; z++) for (let x = 0; x < 7; x++) { for (let y = w.ground(p.x + x, p.z + z) + 1; y < g + 1; y++) B(x, y - g, z, M.DIRT); for (let y = 1; y < 16; y++) B(x, y, z, M.EMPTY); B(x, 1, z, M.BRICK); if (x > 0 && x < 6 && z > 0 && z < 6) B(x, 2, z, M.BRICK); }
      /* a hand, palm out, a bit larger than life */
      const rot = p.rot & 1, P = (a: number, y: number, c: number, m: number) => (rot ? B(c, y, a, m) : B(a, y, c, m)); for (const c of [3, 4]) { for (let y = 3; y < 5; y++) for (let a = 2; a < 5; a++) P(a, y, c, M.GOLD); for (let y = 5; y < 10; y++) for (let a = 1; a < 6; a++) P(a, y, c, M.BRICK); for (const [a, t] of [[1, 13], [2, 15], [4, 14], [5, 12]]) for (let y = 10; y < t; y++) P(a, y, c, M.BRICK); for (let y = 10; y < 15; y++) P(3, y, c, M.BRICK); for (let y = 6; y < 10; y++) P(0, y, c, M.BRICK); }
      this.follies.push({ x: p.x, z: p.z, y: g + 1, w: 7, d: 7, h: 15, n: 150, name: "The Hand", kind: "thing", picnics: 0, t: this.tick }); for (const f of this.folk) f.joy = 100; this.cue("fanfare", p.x + 3, g + 14, p.z + 3, 2); } }
    this.cue("fanfare", h.x + 3, h.y + 8, h.z + 3, 1);
  }
  /* see to this one before anything else */
  mend(s: Site) { s.urgent = s.urgent ? undefined : this.tick; s.fails = 0; if (s.urgent) { this.tell(`${s.name} ${are(s) === "is" ? "comes" : "come"} first`, "good"); for (const f of this.folk) if (f.mode === "ground" && !f.inside && !["eat", "warm", "burning"].includes(f.job) && Math.random() < 0.6) this.drop(f); } return !!s.urgent; }
  /* down it comes, and half of what it was made of goes back on the pile */
  pull(s: Site, all = false) {
    const back = { wood: 0, stone: 0, gold: 0 }, w = this.w;
    for (let k = 0; k < s.cells.length; k++) { const i = s.cells[k], c = w.m[i], m = s.mats[k]; if (yOf(i) <= s.y) { if (c === M.PLANK || c === M.SOIL || c === M.BRICK || c === M.PATH || c === M.COAL) w.put(i, M.TURF); continue; } if (!c || LIQUID[c]) continue; if (c === m) { if (c === M.GOLD) back.gold += 1 / plans.AU; else if (c === M.BRICK || tiled(c)) back.stone += 1 / PER; else back.wood += 1 / PER; } w.clear(i); if (k % 9 === 0) this.cue("place", xOf(i) + 0.5, yOf(i) + 0.5, zOf(i) + 0.5, c); }
    for (let z = -1; z <= s.d; z++) for (let x = -1; x <= s.w; x++) for (let y = s.y + 1; y < s.y + 4; y++) { const c = w.get(s.x + x, y, s.z + z); if (c === M.RUBBLE || c === M.ASH || c === M.COAL || c === M.EMBER || c === M.CROP || c === M.WHEAT) w.set(s.x + x, y, s.z + z, M.EMPTY); }
    const k = all ? 1 : 0.5; this.stock.wood += Math.floor(back.wood * k + (all ? s.paid.wood / PER : 0)); this.stock.stone += Math.floor(back.stone * k + (all ? s.paid.stone / PER : 0)); this.stock.gold += Math.floor(back.gold);
    this.sites = this.sites.filter(q => q !== s); for (const f of this.folk) if (f.home === s) { f.home = null; f.joy = Math.max(0, f.joy - 15); } this.tell(all ? `nobody can get to ${s.name}. they have given up on it, and carried everything home` : `${s.name} ${are(s) === "is" ? "has" : "have"} been taken down`, all ? "bad" : "plain"); this.cue("thud", s.x + s.w / 2, s.y + 2, s.z + s.d / 2, 2); this.sited = this.tick;
  }
  order(kind: plans.SiteKind, f: Fit, look = 0) {
    /* whatever is growing there is so much firewood */
    for (const t of [...this.w.trees]) if (!t.dead && t.x > f.x - 3 && t.x < f.x + f.w + 2 && t.z > f.z - 3 && t.z < f.z + f.d + 2) { this.cue("timber", t.x + 0.5, t.y + 6, t.z + 0.5, t.kind); this.stock.wood += 6 + Math.min(8, this.w.fell(t)); }
    const s = this.raise(kind, f.x, f.z, f.rot, false, look, f.y); s.ordered = true; this.tell(`marking out ${s.name}`, "good"); this.cue("place", s.x + s.w / 2, s.y + 2, s.z + s.d / 2, M.PLANK); this.note("ordered", s.x + s.w / 2, s.y, s.z + s.d / 2, 1, undefined, kind); return s;
  }
  /* mark out a site; done at once if it was always there */
  raise(kind: plans.SiteKind, x: number, z: number, rot: number, now = false, look = irnd(24), y?: number, len = 9): Site {
    const p = plans.of(kind, look, len); if (!now) this.sited = this.tick;
    const w2 = rot & 1 ? p.d : p.w, d2 = rot & 1 ? p.w : p.d;
    if (y === undefined) { const hs: number[] = []; for (let q = 0; q < d2; q++) for (let k = 0; k < w2; k++) hs.push(this.w.ground(x + k, z + q)); hs.sort((a, b) => a - b); y = hs[(hs.length * 0.5) | 0]; }
    const cells: number[] = [], mats: number[] = [];
    if (kind !== "jetty") {
      /* level it first: what is in the way goes, what is hollow is filled */
      const g0 = y;
      for (let q = 0; q < d2; q++) for (let k = 0; k < w2; k++) {
        const g = this.w.ground(x + k, z + q);
        for (let Y = Math.max(1, g); Y < g0; Y++) { cells.push(at(x + k, Y, z + q)); mats.push(M.DIRT); }
        for (let Y = Math.min(H - 1, g0 + 12); Y > g0; Y--) if (this.w.get(x + k, Y, z + q) !== M.EMPTY) { cells.push(at(x + k, Y, z + q)); mats.push(M.EMPTY); }
        if (kind === "house" || kind === "stonehouse" || g < g0) { cells.push(at(x + k, g0, z + q)); mats.push(M.DIRT); }
      }
    }
    /* (each voxel has one entry: what the plan wants there, not what levelling the ground wanted) */
    const plan = new Map<number, number>();
    for (const c of p.cells) { const [a, b] = plans.turn(p, rot, c[0], c[2]), X = x + a, Y = y + c[1], Z = z + b; if (this.w.inside(X, Y, Z)) plan.set(at(X, Y, Z), c[3]); }
    const ground = new Map<number, number>();
    for (let k = 0; k < cells.length; k++) if (!plan.has(cells[k])) ground.set(cells[k], mats[k]);
    cells.length = mats.length = 0;
    /* (and one owner: where two roofs meet, whoever was here first keeps it, or they would be at it for ever, taking turns) */
    const theirs = new Set<number>(); for (const q of this.sites) if ((q.x !== x || q.z !== z) && q.x < x + w2 + 5 && q.x + q.w > x - 5 && q.z < z + d2 + 5 && q.z + q.d > z - 5) for (const i of q.cells) theirs.add(i);
    for (const [i, m] of [...ground, ...plan]) if (!theirs.has(i)) { cells.push(i); mats.push(m); }
    const [da, db] = plans.turn(p, rot, p.door[0], p.door[1]);
    const taken = new Set(this.sites.map(s => s.owner)), owner = kind.includes("house") ? this.folk.find(f => !f.home && !taken.has(f.name)) ?? this.folk.find(f => !taken.has(f.name)) : undefined;
    const names: Record<string, string> = { farm: "the wheat field", lamp: "a lantern", tower: "the watchtower", mill: "the windmill", jetty: "the jetty", duck: "THE GOLDEN DUCK", hall: "the town hall", market: "the market", baths: "the baths", light: "the lighthouse", rocket: "THE ROCKET", hearth: "the campfire" };
    const s: Site = {
      id: this.ids++, kind, name: names[kind] ?? this.christen(owner?.name ?? ""), x, y, z, rot, w: w2, d: d2, h: p.h,
      cells: Int32Array.from(cells), mats: Uint8Array.from(mats), next: 0, built: 0, done: false, once: false, door: [x + da, y + 1, z + db], workers: 0, wood: p.wood, stone: p.stone, gold: p.gold,
      paid: { wood: 0, stone: 0, gold: 0 }, beds: kind.includes("house") ? 2 : 0, alarm: 0, born: this.tick, lit: 0, look, fails: 0, repair: false, owner: owner?.name ?? "",
    };
    this.sites.push(s);
    if (now) { for (let k = 0; k < s.cells.length; k++) this.w.put(s.cells[k], s.mats[k]); s.next = s.built = s.cells.length; s.done = s.once = true; }
    return s;
  }
  /* a house is somebody's, once. the next one of theirs has a name of its own, or nobody would know which was on fire */
  called: string[] = [];
  christen(who: string) { const a = who ? who[0] + who.slice(1).toLowerCase() + "'s house" : ""; if (a && !this.called.includes(a)) { this.called.push(a); return a; } const l = COTTAGES.filter(c => !this.sites.some(s => s.name === c)); return l.length ? pick(l) : "the other house"; }
  /* is this voxel of the plan as it should be? */
  right(s: Site, k: number) {
    const c = this.w.m[s.cells[k]], m = s.mats[k];
    if (c === m) return true;
    if (m === M.SOIL || m === M.DIRT || m === M.PATH) return FLOOR[c] === 1 && c !== M.EMBER;
    if (m === M.EMPTY) return !FLOOR[c] || c === M.SNOW || s.once;
    return false;
  }
  private audit() {
    /* a look at one site, for what has burned, blown away or been buried */
    const s = this.sites[(this.tick / 15 | 0) % Math.max(1, this.sites.length)]; if (!s) return;
    if (s.kind === "hearth") return;
    let ok = 0, first = -1, fire = false;
    for (let k = 0; k < s.cells.length; k++) { if (this.right(s, k)) ok++; else if (first < 0) first = k; const c = this.w.m[s.cells[k]]; if (c === M.EMBER || c === M.FIRE) fire = s.kind !== "stonehouse"; }
    s.built = ok;
    if (fire) { /* (whoever sees it first shouts) */ if (!s.alarm) this.cryFire(s); s.alarm = this.tick; this.alarm = { x: s.x + s.w / 2, y: s.y + 3, z: s.z + s.d / 2, t: this.tick }; }
    else if (s.alarm && this.tick - s.alarm > 120) { s.alarm = 0; this.note("firesout", s.x, s.y, s.z); }
    if (s.done && first >= 0 && s.cells.length - ok > 2) { s.done = false; s.repair = true; s.next = first; }
    /* past mending: it has to be built again from the ground up, and paid for again, and nobody sleeps there until it is */
    if (s.once && s.beds && (ok < s.cells.length * 0.12 || !fire && ok < s.cells.length * 0.55)) { s.once = false; s.repair = false; s.done = false; s.born = this.tick; for (const f of this.folk) if (f.home === s) { f.home = null; f.joy = Math.max(0, f.joy - 50); this.say(f, "homeless", true); } this.fallen(s); this.tell(`${s.name} ${are(s)} in ruins`, "bad"); this.note("ruin", s.x + s.w / 2, s.y, s.z + s.d / 2); }
    if (!fire && !s.once && !s.ordered && !s.ruin && ok < s.cells.length * 0.12 && this.tick - s.born > TPS * 90 && s.beds) { this.sites = this.sites.filter(q => q !== s); return; }
    if (!s.done && first >= 0) s.next = Math.min(s.next, first);
    if (!s.done && first < 0) this.finish(s);
  }
  /* what is left of a house: black stumps inside a fence, not a cloud of loose straw. the neighbours chip in half, and once bitten they build it back in stone */
  private fallen(s: Site) {
    const w = this.w; s.ruin = true; s.fails = 0;
    for (let k = 0; k < s.cells.length; k++) { const i = s.cells[k], y = yOf(i) - s.y, c = w.m[i]; if (y <= 0 || !c || LIQUID[c]) continue; const x = xOf(i) - s.x, z = zOf(i) - s.z, corner = (x < 1 || x > s.w - 2) && (z < 1 || z > s.d - 2); if (corner && y < 4 && BURN[c]) w.put(i, M.COAL); else if (y > 2 || Math.random() < 0.6) { if (y > 3 && k % 11 === 0) w.throwBit(xOf(i) + 0.5, yOf(i) + 0.5, zOf(i) + 0.5, rnd(-0.1, 0.1), 0, rnd(-0.1, 0.1), M.ASH); w.clear(i); } }
    this.cue("thud", s.x + s.w / 2, s.y + 2, s.z + s.d / 2, 4);
    if (s.kind === "house" && this.ideas.has("masonry")) { const n = this.sites.length, q = this.raise("stonehouse", s.x, s.z, s.rot, false, s.look, s.y); this.sites.length = n; Object.assign(s, { kind: "stonehouse", cells: q.cells, mats: q.mats, h: q.h, wood: q.wood, stone: q.stone }); this.tell("this time they will build it in stone"); }
    s.next = 0; s.paid = { wood: Math.ceil(s.wood * PER * 0.5), stone: Math.ceil(s.stone * PER * 0.5), gold: 0 };
  }
  finish(s: Site) {
    s.done = true; s.fails = 0; s.ruin = false; s.urgent = undefined; if (s.once) { s.repair = false; this.tell(`${s.name} ${are(s)} as good as new`, "good"); this.note("repaired", s.x, s.y, s.z); return; }
    if (!s.once) this.raised++; s.once = true; this.tell(`${s.name} ${are(s)} finished!`, "good"); this.cue("fanfare", s.x + s.w / 2, s.y + s.h, s.z + s.d / 2, s.kind === "duck" || s.kind === "rocket" ? 3 : 1); this.note("built", s.x, s.y, s.z, 1, undefined, s.kind);
    for (const f of this.folk) if (Math.hypot(f.x - s.x, f.z - s.z) < 26) f.joy = Math.min(100, f.joy + 10);
  }
  count(k: string) { return this.sites.filter(s => s.kind === k || (k === "house" && s.kind === "stonehouse")).length; }
  get beds() { let n = 0; for (const s of this.sites) if (s.once) n += s.beds; return n; }

  private bustle = 1; private eggDay = 0; private moaned = -99999;
  private plan() {
    this.bustle = this.sites.some(s => s.kind === "market" && s.once) ? 1.4 : 1;
    /* who sleeps where */
    for (const f of this.folk) if (!f.home || !this.sites.includes(f.home)) f.home = this.sites.find(s => s.beds > 0 && s.once && this.folk.filter(q => q.home === s && !q.kid).length < s.beds) ?? null;
    /* it is the house of whoever lives in it */
    for (const s of this.sites) if (s.beds && s.once) { const l = this.folk.filter(f => f.home === s && !f.kid); if (l.length && !l.some(f => f.name === s.owner)) { s.owner = l[0].name; if (!COTTAGES.includes(s.name)) s.name = this.christen(s.owner); } }
    /* (and nobody has their name on two doors) */
    for (const s of this.sites) if (s.beds && s.owner && this.sites.some(q => q !== s && q.beds && q.owner === s.owner) && !this.folk.some(f => f.home === s && f.name === s.owner)) { s.owner = ""; if (!COTTAGES.includes(s.name)) s.name = this.christen(""); }
    /* and nobody goes on trying to build on top of a cliff for a year */
    for (const s of [...this.sites]) if (!s.once && s.fails >= 6 && this.tick - s.born > TPS * 60 && s.kind !== "jetty" && !this.reachable(s.x, s.z, s.w, s.d)) this.pull(s, true);
    /* what is said about them has to stay true */
    for (const f of this.folk) { const m = /^has a little one, (.+)$/.exec(f.mem), k = m && this.folk.find(q => q.name === m[1].toUpperCase()); if (m && !k?.kid) f.mem = k ? `brought up ${m[1]}` : `misses ${m[1]}`; }
    this.family(); const grown = this.folk.filter(f => !f.kid).length;
    /* a boat, if there is a light to steer by: it takes some of whatever there is most of, and leaves what there is least of */
    if ((this.seenOf.nights ?? 0) > this.boat) { this.boat = this.seenOf.nights; if (this.sites.some(s => s.kind === "light" && s.once && s.done)) { const n = this.folk.length, saving = !this.sites.some(s => s.kind === "duck" && s.once), l = ([["food", 1.2 * n], ["wood", 40], ["stone", 40], ["gold", 24]] as const).map(([k, m]) => [k, this.stock[k] / m] as const).sort((a, b) => a[1] - b[1]), m = l.filter(q => !saving || q[0] !== "gold"), /* (nobody sells what the duck is to be made of: as long as they are saving up for it, that is what the boat is for) */ lo = saving && m[0][1] > 0.6 ? l.find(q => q[0] === "gold")! : m[0], hi = m[m.length - 1]; if (hi[0] !== lo[0] && (lo[0] === "gold" ? hi[1] > 0.9 : hi[1] > lo[1] + 0.5)) { const give = Math.min(40, Math.floor(this.stock[hi[0]] * 0.4)), get = lo[0] === "gold" ? Math.min(14, Math.max(4, Math.round(give * 0.35))) : Math.max(4, Math.round(give * 0.8)); this.stock[hi[0]] -= give; this.stock[lo[0]] += get; this.tell(`the boat took ${give} ${hi[0]}, and left ${get} ${lo[0]}`, "good"); this.cue("bell", this.land.village[0], 30, this.land.village[1], 0); this.note("boat", 0, 0, 0, get); } } }
    /* breakfast */
    if (this.perks.has("eggs") && (this.seenOf.nights ?? 0) > this.eggDay) { this.eggDay = this.seenOf.nights; const n = this.ducks.filter(d => !d.dead && !d.kid).length; if (n) { this.stock.food += n; this.tell(`${n} duck eggs for breakfast`, "good"); } }
    if (!this.stock.food && this.folk.some(f => f.hunger > 80) && this.tick - this.moaned > TPS * 70 && this.folk.length > 2) { this.moaned = this.tick; this.tell("the pantry is empty, and they are going hungry", "bad"); this.note("hungry"); }
    /* somebody new, if there is a bed for them */
    this.arrive -= 75;
    if (this.arrive <= 0) {
      this.arrive = TPS * (16 + irnd(12)) * (this.perks.has("word") ? 0.5 : 1) * (this.follies.some(q => q.kind === "thing") ? 0.67 : 1);
      if (this.folk.length < 3 || (!this.sad && this.beds > grown && this.tick > this.shun && this.folk.length < this.most && (this.folk.length < 6 ? this.stock.food + this.folk.length > 4 : this.stock.food >= this.folk.length * 0.4))) {
        const [vx, vz] = this.land.village, f = this.addFolk(vx + rnd(-12, 12), vz + rnd(-10, 12), 92); f.chute = 1; f.vy = -0.2; this.say(f, "spawn", true); this.tell(`${f.name} drops in to stay`, "good"); this.note("arrive", f.x, f.y, f.z, 1, f);
      }
    }
    /* a village with more than it can eat does the sensible thing about it */
    if (this.stock.food > this.folk.length * (this.sad ? 2.2 : 2.8) + 6 && this.folk.length > 5 && this.hour > 0.79 && this.hour < 0.85 && this.hearth().lit && this.tick > this.feast + TPS * 60 && !(this.alarm && this.tick - this.alarm.t < TPS * 12) && !this.giant) { const n = Math.round(this.folk.length * 1.2); this.stock.food -= n; this.feast = this.tick + TPS * 34; this.thought += 60; for (const f of this.folk) { f.hunger = 0; f.joy = 100; if (f.mode === "ground" && !f.inside) this.drop(f); } this.tell(`a feast! ${n} dinners, and everybody is invited`, "good"); this.note("feast", this.hearth().x, this.hearth().y, this.hearth().z, n); this.cue("fanfare", this.hearth().x, this.hearth().y + 6, this.hearth().z, 1); }
    /* and there is only so much room on the shelves */
    const most = 20 + this.folk.length * 6; if (this.stock.food > most) this.stock.food = most;
    /* and what nobody gets round to eating goes off, from the back. (a market has shelves) */
    { const keeps = Math.round(10 + this.folk.length * 3.2) + (this.count("market") ? 24 : 0); if (this.stock.food > keeps && Math.random() < 0.25) { this.stock.food -= Math.ceil((this.stock.food - keeps) * 0.06); if (this.tick - this.offT > TPS * 400) { this.offT = this.tick; this.tell(`more food than anybody can keep: whatever is over ${keeps} goes off. ${this.count("market") ? "Time for a feast" : "A MARKET would have shelves"}`); } } }
    /* ideas */
    const cost = 90 + this.ideas.size * 55;
    if (this.thought >= cost) {
      const idea = IDEAS.find(q => !this.ideas.has(q.id) && q.ready(this)), awake = this.folk.filter(f => f.mode === "ground" && f.anim !== "sleep" && !f.burning);
      if (idea && awake.length) { this.thought = 0; this.learn(idea.id, pick(awake)); } else this.thought = cost;
    }
    if (this.tick % 600 === 0) for (const s of this.sites) if (s.fails > 0) s.fails--;
    /* enough is enough: nobody goes on quarrying for a year because they were told to once */
    if (this.wants.size && this.tick % 150 < 75) {
      const n = { wood: 0, stone: 0 }; for (const s of this.sites) if (!s.done) { const k = 1 - s.built / s.cells.length; n.wood += s.wood * k; n.stone += s.stone * k; }
      for (const k of [...this.wants]) if (k === "food" ? this.stock.food >= this.folk.length * 5 + 10 : k === "build" ? false : this.stock[k] >= n[k] + 90) { this.wants.delete(k); this.tell(`plenty of ${k} now: back to normal`, "good"); }
    }
    /* what next */
    const open = this.sites.filter(s => !s.done && s.fails < 6);
    this.asking = !this.sad && open.length < 1 && this.beds < grown + 1 && this.folk.length < this.most + 2 && this.stock.wood > 14;
    /* an empty pantry does not wait for its turn */
    if (!this.sad && this.ideas.has("farming") && this.stock.food < grown * 2.4 && this.w.warmth > 0 && this.count("farm") < Math.min(5, Math.ceil(grown / 6)) && !this.sites.some(s => s.kind === "farm" && !s.once) && this.tick - this.sited > TPS * 25 && grown > 3) { const p = this.findPlot(13, 11, 18, 3); if (p) { const s = this.raise("farm", p.x, p.z, p.rot, false, irnd(24), p.y); s.ordered = true; this.tell(`they are hungry, and are marking out ${s.name}`); return; } }
    if (open.length >= 2 || this.folk.length === 0 || this.sad) return;
    /* left to themselves they take their time over it: a village that is told what to build grows three times as fast */
    if (this.tick - this.sited < TPS * (grown < 7 ? 70 : 110)) return;
    const pop = grown, houses = this.count("house"), has = (k: IdeaId) => this.ideas.has(k);
    const put = (k: plans.SiteKind, w: number, d: number, r: number, gap = 3) => { const p = this.findPlot(w, d, r, gap); if (p) { const s = this.raise(k, p.x, p.z, p.rot, false, irnd(24), p.y); this.tell(`marking out ${s.name}`); return true; } return false; };
    if (this.beds < pop + 1 && houses * 2 < pop + 3 && houses < 12 && houses * 2 < Math.max(6, this.room) + 2) { const st = has("masonry") && this.stock.stone > 14; const look = irnd(24), wide = look % 3 === 1 ? 11 : 9; const p = this.findPlot(wide, 9, 16); if (p) { const s = this.raise(st ? "stonehouse" : "house", p.x, p.z, p.rot, false, look, p.y); this.tell(`marking out ${s.name}`); } return; }
    if (has("farming") && this.count("farm") < Math.min(4, Math.ceil(pop / 5)) && put("farm", 13, 11, 18)) return;
    if (has("lanterns") && this.count("lamp") < houses + 2 && put("lamp", 3, 3, 8, 1)) return;
    /* (anything grander than that they ask about first: see wishes.ts) */
    if (has("fishing") && !this.count("jetty") && this.jettySpot()) return;
  }
  private jettySpot() {
    const [lx, lz] = this.land.lake, len = 9; let best = 1e9, spot: [number, number, number] | null = null;
    for (const [x, , z] of this.shores) for (let rot = 0; rot < 4; rot++) {
      const dx = [0, 1, 0, -1][rot], dz = [1, 0, -1, 0][rot]; let ok = true;
      for (let k = 1; k < len && ok; k++) { const X = x + dx * k, Z = z + dz * k; if (this.w.get(X, LAKE_Y, Z) !== M.WATER || FLOOR[this.w.get(X, LAKE_Y + 1, Z)]) ok = k < 2; }
      if (!ok) continue;
      const q = Math.hypot(x - this.land.village[0], z - this.land.village[1]) + Math.hypot(x + dx * len - lx, z + dz * len - lz) * 0.2;
      if (q < best) { best = q; spot = [x, z, rot]; }
    }
    if (!spot) return false;
    const [x, z, rot] = spot, w = rot & 1 ? len : 3, d = rot & 1 ? 3 : len;
    const X = rot === 0 || rot === 2 ? x - 1 : rot === 1 ? x : x - w + 1, Z = rot === 1 || rot === 3 ? z - 1 : rot === 0 ? z : z - d + 1;
    if (X < 1 || Z < 1 || X + w >= W || Z + d >= D || this.occupied(X, Z, w, d, 0)) return false;
    this.raise("jetty", X, Z, rot, false, 0, LAKE_Y, len); this.tell("marking out the jetty"); return true;
  }
  learn(id: IdeaId, f?: Folk) {
    if (this.ideas.has(id)) return;
    this.ideas.add(id); const q = IDEAS.find(i => i.id === id)!;
    if (f) { this.drop(f); this.deed(f, "clever"); this.say(f, "idea", true); f.job = "cheer"; this.cue("idea", f.x, f.y + 7, f.z, 1); }
    this.tell(`${f ? f.name + " thought of" : "the village learned"} ${q.name.toUpperCase()}`, "idea"); this.note("idea", f?.x, f?.y, f?.z, 1, f, id);
  }
  /* a glass roof over a field: summer all the year round */
  glazed(s: Site) { let n = 0, of = 0; for (let z = s.z + 1; z < s.z + s.d - 1; z++) for (let x = s.x + 1; x < s.x + s.w - 1; x++) { of++; for (let y = s.y + 3; y < Math.min(H, s.y + 26); y++) { const c = this.w.m[at(x, y, z)]; if (c === M.GLASS || c === M.WINDOW) { n++; break; } } } return n / Math.max(1, of); }
  private glassT = new Map<number, [number, boolean]>();
  under(s: Site) { const q = this.glassT.get(s.id); if (q && Math.abs(this.tick - q[0]) < 90) return q[1]; const g = this.glazed(s) > 0.7; if (g && q && !q[1]) this.tell("it is summer under the glass: wheat, all winter long", "good"); this.glassT.set(s.id, [this.tick, g]); return g; }
  /* wheat: comes up, wants water, ripens */
  private fields() {
    for (const s of this.sites) {
      if (s.kind !== "farm" || !s.once) continue;
      const x = s.x + irnd(s.w), z = s.z + irnd(s.d), i = at(x, s.y + 1, z), c = this.w.m[i];
      if (c !== M.CROP) { if (c === M.BERRY) this.w.clear(i); continue; }
      const glass = this.under(s); if (this.w.warmth < -0.2 && !glass) { if (Math.random() < 0.06) this.w.clear(i); continue; }
      const wet = this.w.raining || this.w.wetBy(i) || this.w.wetBy(i - YS);
      if (this.w.wetBy(i) && Math.random() < 0.1) for (const d of [1, -1, SX, -SX]) if (this.w.m[i + d] === M.WATER) { this.w.clear(i + d); break; }
      this.w.a[i] += wet || glass ? 60 : 22;
      if (this.w.a[i] > 190) { this.w.put(i, M.WHEAT); if (this.w.m[i + YS] === M.EMPTY) this.w.put(i + YS, M.WHEAT); this.note("wheat", x, s.y, z); }
    }
    if (this.tick % 40 === 0 && this.w.warmth > 0 && this.bushes.length) {
      const b = pick(this.bushes); let leaf = 0, berry = 0, at0 = -1;
      for (let y = 0; y < 3; y++) for (let z = -2; z <= 2; z++) for (let x = -2; x <= 2; x++) { const c = this.w.get(b[0] + x, b[1] + y - 1, b[2] + z); if (c === M.LEAF) { leaf++; if (Math.random() < 0.15) at0 = at(b[0] + x, b[1] + y - 1, b[2] + z); } else if (c === M.BERRY) berry++; }
      if (leaf + berry === 0) this.bushes = this.bushes.filter(q => q !== b); else if (berry < 9 && at0 >= 0) this.w.put(at0, M.BERRY);
    }
  }
  newBush(x: number, y: number, z: number) { bush(this.w, x, y, z); this.bushes.push([x, y + 1, z]); }
  findShores(n: number) {
    for (let k = 0; k < n; k++) {
      const [x, z] = resourceColumn(k);
      const y = this.nav.surface(x, z);
      if (y < 0 || this.nav.stand(x, y, z) !== 1) continue;
      for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (this.w.get(x + a, y - 1, z + b) === M.WATER && this.w.get(x + a, y - 2, z + b) === M.WATER) { this.shores.push([x, y, z]); break; }
    }
    if (this.shores.length > 90) this.shores.splice(0, this.shores.length - 90);
  }
  nearestShore(x: number, z: number) {
    let best = 1e9, out: [number, number, number] | null = null;
    for (const s of this.shores) { const d = Math.hypot(s[0] - x, s[2] - z); if (d < best && this.nav.stand(s[0], s[1], s[2]) === 1 && this.w.near(s[0], s[1] - 1, s[2], 1, M.WATER)) { best = d; out = s; } }
    return out ? { at: out, d: best } : null;
  }

  /* ---- what the hand may do: all of it goes through here ---- */
  lastBurn(i: number) { return BURN[this.w.m[i]]; }
  matName(x: number, y: number, z: number) { return DEF[this.w.get(x, y, z)].name; }
  loose(m: number) { return KINDS[m] === KIND.POWDER || KINDS[m] === KIND.LIQUID; }
  tough(m: number) { return TOUGH[m]; }
  xyz(i: number): [number, number, number] { return [xOf(i), yOf(i), zOf(i)]; }
}
