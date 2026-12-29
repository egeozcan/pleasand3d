/* what folk do with themselves. each job is a generator: it yields how many turns to wait, and may be dropped at any
   point (whatever it had claimed is given back in `finally`). */
import type { Valley, Folk, Site } from "./valley.ts";
import { at, xOf, yOf, zOf, YS, SX, W, D, WEST, NORTH, CORE, type Tree } from "../sim/world.ts";
import { AU, PER } from "./plans.ts";
import { FLOOR, LIQUID, M, HURTS, SOFT, tiled } from "../sim/mats.ts";
import { clamp, irnd, pick, rnd, TAU } from "../sim/util.ts";
const TPS = 30;
import type { Trade } from "./trades.ts";
import { picnicSpot, type Folly } from "./extras.ts";

export type Task = Generator<number, void, void>;
type Go = Generator<number, boolean, void>;

function face(f: Folk, x: number, z: number) { f.yaw = Math.atan2(x - f.x, z - f.z); }
function turnTo(f: Folk, a: number) { let t = a - f.yaw; t = Math.atan2(Math.sin(t), Math.cos(t)); f.yaw += t * 0.28; }

function* go(v: Valley, f: Folk, x: number, y: number, z: number, near = 0, o: { run?: boolean; dry?: boolean; max?: number; partial?: boolean } = {}): Go {
  for (let tries = 0; tries < 3; tries++) {
    while (v.pathBudget <= 0) { f.anim = "stand"; yield 1; }
    v.pathBudget--;
    const p = v.nav.path(f.x, f.y, f.z, x, y, z, { near, dry: o.dry, max: o.max, partial: o.partial });
    if (!p) { f.stuck++; return false; }
    if (p.length > 3) f.stuck = 0;
    let ok = true;
    for (let k = 1; k < p.length; k++) {
      const i = p[k], X = xOf(i) + 0.5, Y = yOf(i), Z = zOf(i) + 0.5, st = v.nav.stand(X | 0, Y, Z | 0);
      if (!st || HURTS[v.w.m[i + 1]] && HURTS[v.w.m[i - 1]]) { ok = false; break; }
      if (Y > f.y + 0.5) f.act = 1;
      for (let guard = 0; guard < 90; guard++) {
        const dx = X - f.x, dz = Z - f.z, d = Math.hypot(dx, dz);
        const b = v.w.m[i - YS], sp = (o.run ? 0.19 : 0.105) * (st === 3 ? 0.5 : st === 2 ? 0.75 : 1) * (b === M.PATH || b === M.PLANK ? 1.28 : 1) * (f.cold > 70 ? 0.65 : 1) * (f.hunger > 90 ? 0.7 : 1) * (v.sad && !o.run ? 0.72 : 1) * (v.perks.has("boots") ? 1.33 : 1) * (f.kid ? 1.12 : 1) * (f.honey ? 1.25 : 1) * (Y > f.y + 0.6 ? 0.55 : 1);
        f.anim = st === 3 ? "swim" : o.run ? "run" : f.carry ? "carry" : "walk";
        if (d > 0.05) turnTo(f, Math.atan2(dx, dz));
        const m = Math.min(d, sp); if (d > 0) { f.x += (dx / d) * m; f.z += (dz / d) * m; }
        f.moved = sp; f.gait += sp * 2.6;
        const wy = st === 3 ? Y + 0.15 + Math.sin(v.tick * 0.15 + f.id) * 0.08 : Y;
        f.y += clamp(wy - f.y, -0.34, 0.3);
        if (d - m < 0.06 && Math.abs(f.y - wy) < 0.7) break;
        yield 0;
      }
      /* feet make paths */
      if (st === 1) { const c = (Z | 0) * W + (X | 0); if (v.w.m[i - YS] === M.TURF && v.tread[c] < 250) { v.tread[c] += 9; if (v.tread[c] > 200 && Math.hypot(X - v.land.village[0], Z - v.land.village[1]) < 34) { v.w.put(i - YS, M.PATH); v.tread[c] = 0; if (v.w.m[i] === M.TUFT || v.w.m[i] === M.FLOWER) v.w.clear(i); } } }
    }
    if (ok) { f.anim = "stand"; return true; }
  }
  return false;
}

/* somebody who does it for a living is quicker at it */
const pace = (f: Folk, t: Trade, n: number) => (f.trade === t ? Math.max(1, Math.round(n * 0.5)) : n);
/* ---- choosing ---- */
export function think(v: Valley, f: Folk): Task {
  const w = v.w, X = Math.floor(f.x), Y = Math.floor(f.y), Z = Math.floor(f.z);
  if (f.job === "cheer") return cheer(v, f);
  if (f.job === "flee") return flee(v, f);
  if (f.burning) return douse(v, f);
  if (v.nav.stand(X, Y, Z) === 3 || (LIQUID[w.get(X, Y, Z)] && !v.nav.stand(X, Y, Z))) return ashore(v, f);
  if (f.stuck > 0 && under(v, X, Y, Z)) return crawl(v, f);
  if (f.stuck > 0 && (f.stuck > 3 || pit(v, X, Y, Z))) return leap(v, f);
  /* a snowdrift in a treetop is no place to stand */
  for (let y = Y - 1; y > Y - 5; y--) { const c = w.get(X, y, Z); if (c === M.LEAF || c === M.PINE || c === M.BLOSSOM) { for (let k = y + 1; k < Y; k++) for (let p = -1; p <= 1; p++) for (let q = -1; q <= 1; q++) if (w.get(X + p, k, Z + q) === M.SNOW) w.set(X + p, k, Z + q, M.EMPTY); return leap(v, f); } if (c !== M.SNOW) break; }
  if (f.islander && !f.safe && Math.hypot(f.x - v.land.island[0], f.z - v.land.island[1]) < 8) return picnic(v, f);
  const alarm = v.alarm && v.tick - v.alarm.t < 160 ? v.alarm : null;
  if (alarm && (v.ideas.has("buckets") || f.trade === "guard") && Math.hypot(alarm.x - f.x, alarm.z - f.z) < 90) return bucket(v, f);
  if (alarm && Math.hypot(alarm.x - f.x, alarm.z - f.z) < 9) { f.job = "flee"; v.watch = { x: alarm.x, z: alarm.z, t: 0 }; return flee(v, f); }
  if (v.tick < v.feast && !alarm && v.hearth().lit) return owl(v, f);
  if (f.hunger > 62 && (v.stock.food > 0 || v.bushes.length)) return eat(v, f);
  if (f.cold > 45) return warm(v, f);
  const h = v.hour;
  if (f.home && v.shut.has(f.home.id)) return snowed(v, f);
  if (f.walker && f.home && !alarm) return sleepwalk(v, f);
  /* every night a third of them stay up round the fire: a different third every time */
  if ((h > 0.88 || h < 0.07) && !alarm && v.winter < 0.4 && v.hearth().lit && (f.id + Math.round(v.clock / 9000)) % 3 === 0) return owl(v, f);
  if ((h > 0.88 || h < 0.2) && !alarm) return sleep(v, f);
  if (h > 0.8 && h < 0.9 && v.hearth().lit && Math.random() < 0.55) return campfire(v, f);
  const r = Math.random(), trade = f.kid ? undefined : f.trade;
  if (trade === "guard" && v.geese.length && (v.puffed[f.id] ?? 0) < 3) return broom(v, f);
  if (trade === "thinker" && !v.sad && r < 0.85) return ponder(v, f);
  if (trade === "singer" && r < 0.85) return sing(v, f);
  if (f.kid) return r < 0.7 ? frolic(v, f) : r < 0.85 ? chat(v, f) : wander(v, f);
  if (r < (trade ? 0.06 : 0.14)) return trade === "guard" ? patrol(v, f) : wander(v, f);
  if (r < (trade ? 0.1 : 0.2)) return chat(v, f);
  /* work, most pressing first, but not all on the same thing */
  const pop = v.folk.length, busy = (k: string) => v.folk.filter(q => q.job === k).length;
  const sites = v.sites.filter(s => !s.done && s.fails < 6 && s.workers < (s.urgent ? 7 : s.ruin ? 4 : 3) && can(v, s));
  /* (and in autumn somebody remembers what winter was like) */
  const need = { wood: v.season === "autumn" || v.season === "winter" ? 26 : 6, stone: 0, gold: 0 };
  for (const s of v.sites) if (!s.done) { const k = 1 - s.built / s.cells.length; need.wood += Math.ceil(s.wood * k); need.stone += Math.ceil(s.stone * k); need.gold += Math.ceil(s.gold * k); }
  const ripe = v.sites.find(s => s.kind === "farm" && s.once && s.workers < 2 && !s.alarm && (w.warmth > -0.2 || v.under(s)) && farmWork(v, s) > 5);
  const jobs: [number, () => Task, Trade?][] = [], own = (t: Trade) => trade === t;
  /* what the hand in the sky wants done first goes to the front of the queue */
  const on = v.wants, up = (k: "food" | "wood" | "stone" | "build") => (on.has(k) ? (k !== "build" && v.stock[k] > (k === "food" ? v.folk.length * 2.5 : 60) ? 2.2 : 5) / Math.sqrt(on.size) : 1), share = 0.8 / Math.max(1, on.size), told = sites.filter(s => s.urgent).concat(sites.some(s => s.urgent) ? [] : sites.filter(s => s.ordered || s.ruin));
  /* nothing left to build with, and something waiting to be built: a few always see to that, whatever they were told */
  const dry = v.sites.some(s => !s.done && s.fails < 6 && !waits(v, s) && s.wood > 0), noWood = dry && v.stock.wood < 6 && !on.has("wood");
  if (sites.length) jobs.push([(told.length ? 8 : 5) * up("build"), () => build(v, f, pick(told.length ? told : sites)), "builder"]);
  if (ripe && busy("farm") < 3) jobs.push([(v.stock.food < pop * 1.6 ? 7 : 4) * up("food"), () => farm(v, f, ripe), "farmer"]);
  if ((v.stock.wood < need.wood + (own("woodcutter") ? 60 : 0) || on.has("wood")) && busy("chop") < Math.max(2, pop * (on.has("wood") ? share : 0.45)) && w.trees.length) jobs.push([noWood ? 24 : 5 * up("wood"), () => chop(v, f), "woodcutter"]);
  if ((v.ideas.has("masonry") || on.has("stone") || own("miner")) && v.stock.stone < need.stone + (on.has("stone") ? 120 : own("miner") ? 70 : 10) && busy("mine") < Math.max(1, pop * (on.has("stone") ? (noWood ? 0.5 : share) : 0.3))) jobs.push([(need.stone ? 4 : 1.5) * up("stone"), () => mine(v, f, false), "miner"]);
  if (v.ideas.has("goldwork") && v.stock.gold < need.gold + 2 && busy("mine") < pop * 0.5) jobs.push([v.sites.some(s => !s.done && s.kind === "duck") ? 9 : 5, () => mine(v, f, true), "miner"]);
  if (v.stock.food < pop * (on.has("food") || own("farmer") ? 5 : 1.6) && v.bushes.length && busy("pick") < (on.has("food") ? 5 : 2)) jobs.push([(v.stock.food < 4 ? 5 : 2) * up("food"), () => pickBerries(v, f), "farmer"]);
  if (v.ideas.has("fishing") && busy("fish") < 1 + (v.stock.food < pop || on.has("food") ? 1 : 0) && v.sites.some(s => s.kind === "jetty" && s.once)) jobs.push([2 * up("food"), () => fish(v, f), "farmer"]);
  /* (once the hills begin to look bald anybody can see it) */
  const trees = v.localTrees, bald = trees < 30; if ((v.ideas.has("forestry") || own("woodcutter") || trees < 24) && trees < (own("woodcutter") ? 60 : 44) && w.warmth > 0 && busy("plant") < (bald ? 1 + pop / 9 : 1)) jobs.push([bald ? 5 : 1.6, () => sapling(v, f), "woodcutter"]);
  /* the hand has said which one comes first, and that goes for anybody */
  { const u = sites.filter(s => s.urgent); if (u.length && trade !== "guard" && Math.random() < (trade && trade !== "builder" ? 0.35 : 0.8)) return build(v, f, pick(u)); }
  /* those with a trade stick to it, and only do somebody else's work when there is none of their own */
  if (trade) { const mine_ = jobs.filter(j => j[2] === trade); if (mine_.length && Math.random() < 0.9) jobs.splice(0, jobs.length, ...mine_); else if (trade === "guard") return patrol(v, f); }
  if (jobs.length) { let t = Math.random() * jobs.reduce((a, b) => a + b[0], 0); for (const [k, j] of jobs) if ((t -= k) <= 0) return j(); }
  return Math.random() < 0.4 ? chat(v, f) : wander(v, f);
}
/* the great duck goes up a quarter at a time: one for every feather */
export const waits = (v: Valley, s: Site) => s.kind === "duck" && !s.once && v.feathers < 4 && s.next >= (s.cells.length * v.feathers) / 4;
const can = (v: Valley, s: Site) => {
  if (waits(v, s)) return false;
  const m = nextMat(v, s); if (m < 0) return true;
  if (m === M.EMPTY || m === M.DIRT) return true;
  if (m === M.GOLD) return v.stock.gold > 0 || s.paid.gold > 0;
  return isStone(m) ? v.stock.stone > 0 || v.stock.wood > 6 || s.paid.stone > 0 : v.stock.wood > 0 || s.paid.wood > 0;
};
const isStone = (m: number) => m === M.BRICK || tiled(m);
function nextMat(v: Valley, s: Site) { while (s.next < s.cells.length && v.right(s, s.next)) s.next++; return s.next < s.cells.length ? s.mats[s.next] : -1; }

/* ---- pastimes, and the trades that look like them ---- */
/* a nice hot bath */
function* soak(v: Valley, f: Folk, b: Site): Task {
  f.job = "soak"; f.doing = "off to the baths"; const x = b.x + 4 + irnd(Math.max(1, b.w - 8)), z = b.z + 4 + irnd(Math.max(1, b.d - 8)), y = v.nav.surface(x, z); if (y < 0 || !(yield* go(v, f, x, y, z, 1, { max: 6000 }))) { yield 20; return; }
  f.doing = "in the bath"; f.anim = "sit"; v.say(f, "bath"); for (let k = 0; k < 8; k++) { yield 30; v.cue("steam", f.x, f.y + 2, f.z); f.joy = Math.min(100, f.joy + 5); f.cold = Math.max(0, f.cold - 20); } if (v.sad && Math.random() < 0.5) v.sad = Math.max(0, v.sad - 0.4);
}
/* the big hand built it, nobody knows what for, and it is a lovely spot */
function* outing(v: Valley, f: Folk, F: Folly): Task {
  f.job = "outing"; f.doing = `off to ${F.name}`; const a = Math.random() * 6.28, r = Math.max(F.w, F.d) / 2 + 3, x = clamp(Math.round(F.x + F.w / 2 + Math.cos(a) * r), 3, W - 4), z = clamp(Math.round(F.z + F.d / 2 + Math.sin(a) * r), 3, D - 4), y = v.nav.surface(x, z);
  if (y < 0 || !(yield* go(v, f, x, y, z, 3, { max: 5000 }))) { yield 20; return; }
  face(f, F.x + F.w / 2, F.z + F.d / 2); f.doing = `having a sit by ${F.name}`; f.anim = "sit"; v.say(f, "folly"); yield 150 + irnd(150); f.joy = Math.min(100, f.joy + 14); v.thought += F.kind === "hall" ? 22 : 9; if (F.kind === "bridge") { v.stock.food += 2; v.say(f, "fish"); v.note("fish", f.x, f.y, f.z); } if (F.kind === "pool") { f.cold = 0; f.joy = 100; } F.picnics++; v.note("picnic", f.x, f.y, f.z, 1, f);
}
function* ponder(v: Valley, f: Folk): Task {
  f.job = "ponder"; f.doing = "thinking very hard"; const h = v.hearth(), a = f.id * 1.7;
  if (!(yield* go(v, f, clamp(Math.round(h.x + 3 + Math.cos(a) * 9), 3, W - 4), h.y + 1, clamp(Math.round(h.z + 3 + Math.sin(a) * 9), 3, D - 4), 3))) { yield 30; return; }
  f.anim = "sit"; v.say(f, "ponder"); for (let k = 0; k < 14; k++) { yield 40; v.thought += 3.2 * (v.perks.has("heads") ? 1.5 : 1); if (k % 5 === 2) v.cue("think", f.x, f.y + 5, f.z); if (f.hunger > 75 || v.alarm && v.tick - v.alarm.t < 60) return; }
}
function* sing(v: Valley, f: Folk): Task {
  f.job = "sing"; f.doing = v.sad ? "singing something cheerful" : "singing"; const h = v.hearth(), [x, z] = seat(v, f);
  if (!(yield* go(v, f, x, h.y + 1, z, 2))) { yield 30; return; }
  face(f, h.x + 3.5, h.z + 3.5); v.say(f, "song", true);
  for (let k = 0; k < 10; k++) { f.anim = k % 3 ? "cheer" : "stand"; yield 45; v.cue("tune", f.x, f.y + 5, f.z); for (const q of v.folk) if (Math.hypot(q.x - f.x, q.z - f.z) < 22) q.joy = Math.min(100, q.joy + 2.2); if (k % 5 === 4) { v.note("song", f.x, f.y, f.z, 1, f); if (k > 5) v.deed(f, "voice", 1, 6); } if (f.hunger > 75 || v.alarm && v.tick - v.alarm.t < 60) return; }
}
/* once round the houses, looking important */
function* patrol(v: Valley, f: Folk): Task {
  f.job = "patrol"; f.doing = "on patrol"; f.tool = 5; const [vx, vz] = v.land.village;
  try { for (let k = 0; k < 3; k++) { const a = (v.tick / 900 + k * 1.3 + f.id) % 6.28, x = clamp(Math.round(vx + Math.cos(a) * 17), 3, W - 4), z = clamp(Math.round(vz + Math.sin(a) * 17), 3, D - 4), y = v.nav.surface(x, z); if (y > 0) yield* go(v, f, x, y, z, 2, { max: 2600 }); v.say(f, "patrol"); yield 50; if (v.geese.length || v.alarm && v.tick - v.alarm.t < 160) return; } } finally { f.tool = 0; }
}
/* a goose, a broom, and a difference of opinion */
function* broom(v: Valley, f: Folk): Task {
  f.job = "broom"; f.doing = "after a goose"; f.tool = 5;
  try {
    const g = v.geese.filter(d => d.mode === "ground").sort((a, b) => Math.hypot(a.x - f.x, a.z - f.z) - Math.hypot(b.x - f.x, b.z - f.z))[0]; if (!g) { f.anim = "stand"; yield 20; return; }
    if (!(yield* go(v, f, Math.floor(g.x), Math.floor(g.y), Math.floor(g.z), 2, { run: true, partial: true, max: 2600 }))) { yield 20; return; }
    face(f, g.x, g.z); f.anim = "chop"; f.act = 1; yield 8;
    if (g.mode === "ground" && Math.hypot(g.x - f.x, g.z - f.z) < 5) { v.swat(g, f); v.deed(f, "broom", 1, 3); yield 90; } else yield 8;
  } finally { f.tool = 0; }
}

function* wander(v: Valley, f: Folk): Task {
  { const b = Math.random() < 0.22 && v.sites.find(s => s.kind === "baths" && s.once); if (b) { yield* soak(v, f, b); return; } }
  const F = Math.random() < 0.5 ? picnicSpot(v) : null; if (F) { yield* outing(v, f, F); return; }
  f.job = "wander"; f.doing = "out for a stroll";
  const [vx, vz] = v.land.village, far = Math.random() < 0.18 ? 44 : 20;
  for (let k = 0; k < 6; k++) {
    const x = clamp(Math.round(vx + rnd(-far, far)), 3, W - 4), z = clamp(Math.round(vz + rnd(-far, far)), 3, D - 4), y = v.nav.surface(x, z);
    if (y < 0 || v.nav.stand(x, y, z) !== 1) continue;
    if (yield* go(v, f, x, y, z, 1, { max: 2600 })) break;
  }
  if (v.w.near(Math.floor(f.x), Math.floor(f.y), Math.floor(f.z), 2, M.FLOWER)) { v.say(f, "flower"); f.joy = Math.min(100, f.joy + 3); }
  else v.say(f, v.sad ? "sad" : !v.goat.home && Math.random() < 0.25 ? "goatless" : "idle");
  yield 40 + irnd(80);
}
function* chat(v: Valley, f: Folk): Task {
  f.job = "chat"; f.doing = "looking for a chat";
  const q = v.folk.filter(o => o !== f && o.mode === "ground" && !o.stun && o.anim !== "sleep" && Math.hypot(o.x - f.x, o.z - f.z) < 34 && o.job !== "chat");
  if (!q.length) { yield* wander(v, f); return; }
  const o = pick(q);
  if (!(yield* go(v, f, o.x, o.y, o.z, 2, { max: 2600 }))) return;
  face(f, o.x, o.z); v.say(f, "greet", false, o.name); yield 50;
  if (Math.hypot(o.x - f.x, o.z - f.z) < 6 && !v.folk.every(p => p !== o)) { if (o.job === "wander" || !o.task) { face(o, f.x, f.z); } if (f.sayT <= 0) v.say(o, "idle"); f.joy += 3; o.joy += 3; v.note("chat", f.x, f.y, f.z); }
  yield 60 + irnd(60);
}
function* cheer(_v: Valley, f: Folk): Task { f.doing = "delighted"; f.anim = "cheer"; yield 80 + irnd(50); }
function* flee(v: Valley, f: Folk): Task {
  f.job = "fleeing"; f.doing = "running away"; const c = v.watch ?? { x: f.x + 1, z: f.z };
  const a = Math.atan2(f.x - c.x, f.z - c.z) + rnd(-0.6, 0.6), r = 16 + irnd(8), x = clamp(Math.round(f.x + Math.sin(a) * r), 3, W - 4), z = clamp(Math.round(f.z + Math.cos(a) * r), 3, D - 4), y = v.nav.surface(x, z);
  if (y > 0) yield* go(v, f, x, y, z, 3, { run: true, partial: true, max: 1800 });
  f.anim = "panic"; face(f, c.x, c.z); yield 40 + irnd(40);
}
function* ashore(v: Valley, f: Folk): Task {
  f.job = "swim"; f.doing = "swimming for the bank";
  const s = v.nearestShore(f.x, f.z);
  const x0 = f.x, z0 = f.z; if (s && (yield* go(v, f, s.at[0], s.at[1], s.at[2], 1, { partial: true, max: 9000 })) && Math.hypot(f.x - x0, f.z - z0) > 1) { yield 20; return; }
  /* under a bridge, or wedged against one: heads down, and straight on */
  f.anim = "swim"; if (s) for (let k = 0; k < 240; k++) { const dx = s.at[0] + 0.5 - f.x, dz = s.at[2] + 0.5 - f.z, d = Math.hypot(dx, dz), X = Math.floor(f.x + dx / d * 0.6), Z = Math.floor(f.z + dz / d * 0.6); if (d < 1 || !LIQUID[v.w.get(X, Math.floor(f.y), Z)]) break; turnTo(f, Math.atan2(dx, dz)); f.x += dx / d * 0.07; f.z += dz / d * 0.07; f.moved = 0.07; f.gait += 0.18; yield 0; if (k > 20 && v.nav.stand(Math.floor(f.x), Math.floor(f.y), Math.floor(f.z))) return; }
  yield 30;
}
/* the door is under a snowdrift. there is nothing to do but knock */
function* snowed(v: Valley, f: Folk): Task {
  f.job = "snowed"; f.doing = "snowed in!"; const s = f.home!; const y = v.nav.foot(s.x + (s.w >> 1), s.y + 1, s.z + (s.d >> 1), 2, 2); if (!f.inside) { if (y > 0 && Math.hypot(f.x - s.x - s.w / 2, f.z - s.z - s.d / 2) > 5) yield* go(v, f, s.x + (s.w >> 1) + (f.id % 2), y, s.z + (s.d >> 1), 1, { run: true }); }
  try { f.inside = true; while (v.shut.has(s.id)) { f.anim = "stand"; if (Math.random() < 0.25) v.say(f, "snowed", true); yield 60; } v.say(f, "dug", true); f.joy = Math.min(100, f.joy + 25); } finally { f.inside = false; }
}
/* what small ones do all day: run after a duck, run away from a duck, run */
function* frolic(v: Valley, f: Folk): Task {
  f.job = "play"; const near = <T extends { x: number; z: number }>(l: T[], r: number) => { const q = l.filter(p => Math.hypot(p.x - f.x, p.z - f.z) < r); return q.length ? pick(q) : null; };
  const d = near(v.ducks, 40), k = near(v.folk.filter(q => q !== f && q.kid > 0), 50); if (k && Math.random() < 0.5) { f.doing = `playing tag with ${k.name}`; for (let n = 0; n < 4; n++) { if (!(yield* go(v, f, k.x, k.y, k.z, 2, { run: true, max: 2600 }))) break; v.say(f, "play"); yield 14; } }
  else if (d) { f.doing = "running after a duck"; for (let n = 0; n < 4; n++) { if (!(yield* go(v, f, d.x, d.y, d.z, 2, { run: true, max: 2600 }))) break; d.quack = 0; v.say(f, "play"); yield 14; } }
  else { f.doing = "skipping"; const [vx, vz] = v.land.village; for (let n = 0; n < 3; n++) { const x = Math.round(vx + rnd(-16, 16)), z = Math.round(vz + rnd(-16, 16)), y = v.nav.surface(x, z); if (y > 0 && v.nav.stand(x, y, z) === 1) yield* go(v, f, x, y, z, 1, { run: true, max: 2600 }); yield 10; } }
  f.anim = "cheer"; f.joy = Math.min(100, f.joy + 4); yield 40;
}
/* at the bottom of a hole. nobody comes: so a spadeful of earth under the feet, and another, until there is a way out */
function* climb(v: Valley, f: Folk): Task {
  f.job = "climb"; f.doing = "piling up earth to climb out of a hole"; f.stuck = 0;
  try {
    for (let n = 0; n < 24; n++) {
      f.hole = v.tick; const X = Math.floor(f.x), Y = Math.round(f.y), Z = Math.floor(f.z); if (v.nav.roam(X, Y, Z, 130) >= 130) { if (n) { v.say(f, "phew", true); f.joy = Math.min(100, f.joy + 8); } f.hole = 0; return; }
      if (n && !pit(v, X, Y, Z)) break;
      if (n % 4 === 0) v.say(f, "hole", true); if (FLOOR[v.w.get(X, Y + 5, Z)]) { yield 60; return; }
      f.anim = "chop"; f.act = 1; yield 22; v.w.put(at(X, Y, Z), M.DIRT); f.x = X + 0.5; f.z = Z + 0.5; f.y = Y + 1; v.cue("thud", f.x, f.y, f.z, 0.3); yield 8;
    }
  } finally { f.anim = "stand"; }
}
/* somebody has gone and built on top of them. out between the floorboards, then */
const under = (v: Valley, X: number, Y: number, Z: number) => { const s = v.siteAt(X, Z, 3); return !!s && Y < s.y - 1 && v.nav.roam(X, Y, Z, 130) < 130; };
function* crawl(v: Valley, f: Folk): Task {
  f.job = "climb"; f.doing = "crawling out from under a building"; f.hole = v.tick; f.stuck = 0; f.anim = "chop"; f.act = 1; v.say(f, "hole", true); yield 90; const s = v.siteAt(Math.floor(f.x), Math.floor(f.z), 3); f.anim = "stand"; if (!s) return;
  for (let r = 1; r < 9; r++) for (let k = 0; k < 24; k++) { const a = (k / 24) * TAU, x = Math.round(s.x + s.w / 2 + Math.cos(a) * (s.w / 2 + r)), z = Math.round(s.z + s.d / 2 + Math.sin(a) * (s.d / 2 + r)), y = v.nav.surface(x, z); if (y < 0 || v.siteAt(x, z) || v.nav.stand(x, y, z) !== 1 || v.nav.roam(x, y, z, 130) < 130) continue; v.cue("thud", f.x, f.y, f.z, 0.5); f.x = f.ox = x + 0.5; f.z = f.oz = z + 0.5; f.y = f.oy = y; f.hole = 0; v.cue("thud", f.x, y, f.z, 0.5); v.say(f, "phew", true); yield 20; return; }
}
/* up on a roof, or on top of a rock, with no way down but the quick one */
function* leap(v: Valley, f: Folk): Task {
  { const X = Math.floor(f.x), Y = Math.round(f.y), Z = Math.floor(f.z); if (v.nav.stand(X, Y, Z) !== 3 && v.nav.roam(X, Y, Z, 130) < 130 && pit(v, X, Y, Z)) { yield* climb(v, f); if (pit(v, Math.floor(f.x), Math.round(f.y), Math.floor(f.z))) return; f.hole = 0; if (v.nav.roam(Math.floor(f.x), Math.round(f.y), Math.floor(f.z), 130) >= 130) return; } }
  f.stuck = 0; f.doing = "looking for a way down"; v.say(f, "stuck", true); yield 40;
  let best = f.y - 2, dir = -1;
  for (let k = 0; k < 16; k++) { const a = (k / 16) * 6.283; for (const r of [3, 6, 9]) { const g = v.w.ground(clamp(Math.floor(f.x + Math.sin(a) * r), 0, W - 1), clamp(Math.floor(f.z + Math.cos(a) * r), 0, D - 1)); if (g >= 0 && g + r * 0.2 < best) { best = g + r * 0.2; dir = a; } } }
  if (dir < 0) { yield 60; return; }
  v.toss(f, Math.sin(dir) * 0.24, 0.55, Math.cos(dir) * 0.24); f.spin = 0;
}
/* walls all round, as far as an arm can reach, and nothing overhead */
const pit = (v: Valley, X: number, Y: number, Z: number) => { let n = 0; for (let k = 0; k < 8; k++) { const a = k * 0.785; for (let r = 1; r < 9; r++) { const x = Math.floor(X + 0.5 + Math.cos(a) * r), z = Math.floor(Z + 0.5 + Math.sin(a) * r); if (v.w.inside(x, Y + 2, z) && FLOOR[v.w.get(x, Y + 2, z)]) { n++; break; } } } if (n < 6) return false; for (let y = Y + 5; y < Y + 14; y++) if (FLOOR[v.w.get(X, y, Z)]) return false; return true; };
function* picnic(v: Valley, f: Folk): Task { f.doing = "having a picnic on the island"; f.anim = "sit"; v.say(f, "island"); yield 300; if (Math.random() < 0.3) f.islander = false; }
function* douse(v: Valley, f: Folk): Task {
  f.job = "burning"; f.doing = "ON FIRE";
  const s = v.nearestShore(f.x, f.z);
  if (s && s.d < 40) { yield* go(v, f, s.at[0], s.at[1], s.at[2], 0, { run: true, partial: true, max: 3500 }); for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (v.w.get(s.at[0] + a, s.at[1] - 1, s.at[2] + b) === M.WATER) { if (Math.hypot(f.x - s.at[0], f.z - s.at[2]) < 3) v.toss(f, a * 0.16, 0.42, b * 0.16); return; } }
  /* stop, drop and roll */
  f.anim = "sleep"; for (let k = 0; k < 40 && f.burning; k++) { f.roll += 0.5; if (k > 20) f.burning = Math.max(0, f.burning - 12); yield 0; }
  if (!f.burning) v.say(f, "phew", true);
}

/* ---- keeping body and soul together ---- */
function* eat(v: Valley, f: Folk): Task {
  f.job = "eat"; f.doing = "off to find some lunch";
  const h = v.hearth();
  if (v.stock.food > 0) {
    if (!(yield* go(v, f, h.x + 3 + pick([-4, 4]), h.y + 1, h.z + 3 + pick([-4, 4]), 2))) { f.hunger -= 4; yield 60; }
    if (v.stock.food <= 0) return;
    v.stock.food--; f.anim = "sit"; v.say(f, "eat"); v.cue("munch", f.x, f.y + 3, f.z); yield 60; f.hunger = Math.max(0, f.hunger - 70); f.joy = Math.min(100, f.joy + 5); v.note("ate", f.x, f.y, f.z, 1, f); return;
  }
  const n = yield* berries(v, f, 1);
  if (n) { f.hunger = Math.max(0, f.hunger - 65); v.say(f, "berry"); v.note("ate", f.x, f.y, f.z, 1, f); yield 40; } else { v.say(f, "hungry"); f.hunger -= 3; yield 90; }
}
function* berries(v: Valley, f: Folk, want: number): Generator<number, number, void> {
  const near = v.bushes.map(b => [Math.hypot(b[0] - f.x, b[2] - f.z) + Math.random() * 12, b] as const).sort((a, b) => a[0] - b[0]);
  for (const [, b] of near.slice(0, 3)) {
    const cells: number[] = [];
    for (let y = -1; y < 4; y++) for (let z = -2; z <= 2; z++) for (let x = -2; x <= 2; x++) if (v.w.get(b[0] + x, b[1] + y, b[2] + z) === M.BERRY) cells.push(at(b[0] + x, b[1] + y, b[2] + z));
    if (!cells.length || v.claimed.has(b[0] * 1000 + b[2])) continue;
    const y = v.nav.foot(b[0] + 3, b[1], b[2], 4, 5);
    v.claimed.add(b[0] * 1000 + b[2]);
    try {
      if (!(yield* go(v, f, b[0], y > 0 ? y : b[1], b[2], 3))) continue;
      face(f, b[0], b[2]); f.anim = "sow"; let got = 0;
      while (cells.length && got < want) { yield 22; for (let q = 0; q < 3 && cells.length; q++) { const c = cells.pop()!; if (v.w.m[c] === M.BERRY) v.w.put(c, M.LEAF); } got++; v.cue("pluck", f.x, f.y + 2, f.z); }
      return got;
    } finally { v.claimed.delete(b[0] * 1000 + b[2]); }
  }
  return 0;
}
function* pickBerries(v: Valley, f: Folk): Task {
  f.job = "pick"; f.doing = "picking breadberries"; const n = yield* berries(v, f, 3); if (!n) { yield* wander(v, f); return; }
  f.carry = M.BERRY; const h = v.hearth(); if (yield* go(v, f, h.x + 3, h.y + 1, h.z + 3, 4)) { v.stock.food += n; v.cue("store", f.x, f.y, f.z); v.deed(f, "berry", 1, 7); } f.carry = 0; yield 20;
}
function* warm(v: Valley, f: Folk): Task {
  f.job = "warm"; f.doing = "getting warm"; const h = v.hearth();
  if (h.lit) { yield* campfire(v, f); return; }
  if (f.home) { yield* indoors(v, f, 260); return; }
  v.say(f, "cold"); yield 60;
}
/* everybody has a place of their own by the fire, in rows, like a theatre */
function seat(v: Valley, f: Folk): [number, number] { let k = Math.max(0, v.folk.indexOf(f)), r = 0; const cap = [7, 11, 16]; while (r < 2 && k >= cap[r]) k -= cap[r++]; const h = v.hearth(), a = ((k % cap[r]) / cap[r]) * TAU + r * 0.35 + 0.2, d = 6.4 + r * 4; return [clamp(Math.round(h.x + 3 + Math.cos(a) * d), 3, W - 4), clamp(Math.round(h.z + 3 + Math.sin(a) * d), 3, D - 4)]; }
function* campfire(v: Valley, f: Folk): Task {
  const h = v.hearth(), [x, z] = seat(v, f); f.doing = "by the campfire";
  if (!(yield* go(v, f, x, h.y + 1, z, 1))) { yield 30; return; }
  face(f, h.x + 3.5, h.z + 3.5); f.anim = "sit"; v.say(f, "camp"); yield 200 + irnd(200);
}
/* staying up: a bit of sitting, a bit of singing, a bit of dancing */
function* owl(v: Valley, f: Folk): Task {
  const h = v.hearth(), [x, z] = seat(v, f); f.job = "owl"; f.doing = v.tick < v.feast ? "at the feast" : "staying up late";
  if (!(yield* go(v, f, x, h.y + 1, z, 1))) { yield 30; return; }
  face(f, h.x + 3.5, h.z + 3.5); const dance = Math.random() < 0.5; f.anim = dance ? "cheer" : "sit"; if (dance) f.doing = "dancing round the fire"; v.say(f, dance ? "dance" : "owl");
  for (let k = 0; k < 24; k++) { if (dance) f.yaw += 0.7; f.cold = Math.max(0, f.cold - 2); f.joy = Math.min(100, f.joy + 0.2); yield 10; }
}
/* off for a walk, eyes shut */
function* sleepwalk(v: Valley, f: Folk): Task {
  f.job = "sleepwalk"; f.doing = "asleep, but walking"; const [lx, lz] = v.land.lake, a = Math.random() * 6.28, r = 8 + Math.random() * 16;
  const x = clamp(Math.round((f.x + lx) / 2 + Math.cos(a) * r), 4, W - 5), z = clamp(Math.round((f.z + lz) / 2 + Math.sin(a) * r), 4, D - 5), y = v.nav.surface(x, z);
  v.say(f, "walker", true); if (y >= 0 && v.nav.stand(x, y, z) === 1) yield* go(v, f, x, y, z, 1, { max: 3000 }); else yield 20;
  f.anim = "stand"; v.say(f, "walker", true); yield 60;
}
function* indoors(v: Valley, f: Folk, t: number): Go {
  const s = f.home; if (!s) return false;
  const y = v.nav.foot(s.x + (s.w >> 1), s.y + 1, s.z + (s.d >> 1), 2, 2);
  if (y < 0 || !(yield* go(v, f, s.x + (s.w >> 1) + (f.id % 3) - 1, y, s.z + (s.d >> 1) + (f.id % 2), 1))) return false;
  f.inside = true; s.lit = v.tick; f.anim = "sleep"; yield t; f.inside = false; return true;
}
function* sleep(v: Valley, f: Folk): Task {
  f.job = "sleep"; f.doing = "asleep";
  try {
    if (f.home) { if (yield* indoors(v, f, 200)) { while (v.hour > 0.86 || v.hour < 0.19) { f.anim = "sleep"; f.inside = true; if (Math.random() < 0.06) v.say(f, "sleep"); if (v.alarm && v.tick - v.alarm.t < 60 && Math.hypot(v.alarm.x - f.x, v.alarm.z - f.z) < 40) return; yield 60; } return; } }
    if (v.hearth().lit) { yield* campfire(v, f); f.anim = "sleep"; yield 300; return; }
    f.anim = "sleep"; v.say(f, "sleep"); yield 300;
  } finally { f.inside = false; }
}

/* ---- work ---- */
function* build(v: Valley, f: Folk, s: Site): Task {
  f.job = "build"; f.doing = (s.repair ? "mending " : s.ruin ? "rebuilding " : "building ") + s.name; s.workers++; f.tool = 1;
  try {
    for (let spell = 0; spell < 5 && !s.done; spell++) {
      /* a few places to stand, all the way round, and the most sensible of them: level with it, and not on the neighbours' roof */
      let x = s.x - 2, z = s.z - 2, best = 1e9;
      for (let k = 0; k < 8; k++) { const side = (spell + k) & 3, t = Math.random(), X = clamp(side < 2 ? Math.round(s.x + t * (s.w - 1)) : side === 2 ? s.x - 2 : s.x + s.w + 1, 2, W - 3), Z = clamp(side >= 2 ? Math.round(s.z + t * (s.d - 1)) : side === 0 ? s.z - 2 : s.z + s.d + 1, 2, D - 3), Y = v.nav.surface(X, Z); if (Y < 0) continue; const o = v.siteAt(X, Z), q = Math.abs(Y - s.y - 1) * 1.5 + (o && o !== s ? 9 : 0) + (v.nav.stand(X, Y, Z) > 1 ? 4 : 0) + Math.hypot(X - f.x, Z - f.z) * 0.12 + Math.random() * 3; if (q < best) { best = q; x = X; z = Z; } }
      if (s.kind === "jetty") { const q = v.nav.surface(s.door[0], s.door[2]); x = s.door[0]; z = s.door[2]; if (q < 0) { s.fails++; return; } }
      x = clamp(x, 2, W - 3); z = clamp(z, 2, D - 3);
      const y = v.nav.surface(x, z);
      /* near enough will do: a board can be thrown up from below */
      if (y < 0) { yield 6; continue; }
      if (!(yield* go(v, f, x, y, z, s.kind === "jetty" ? 4 : 2)) && !(yield* go(v, f, x, y, z, 3, { partial: true, max: 9000 }))) { s.fails++; s.why ??= { s: "there is no way out from where they are", x: f.x, y: f.y, z: f.z }; yield 12; continue; }
      if (Math.hypot(f.x - s.x - s.w / 2, f.z - s.z - s.d / 2) > 18 + Math.max(s.w, s.d) / 2 + s.fails * 5) { s.fails++; s.why = { s: v.w.near(Math.floor(f.x), Math.floor(f.y), Math.floor(f.z), 5, M.LAVA) ? "there is lava in the way" : v.w.near(Math.floor(f.x), Math.floor(f.y), Math.floor(f.z), 4, M.FIRE) ? "there is a fire in the way" : Math.abs(f.y - s.y) > 3 ? "it is too steep to climb. Dig them some steps" : "something is in the way, here", x: f.x, y: f.y, z: f.z }; yield 12; continue; }
      if (nextMat(v, s) < 0) return;
      face(f, s.x + s.w / 2, s.z + s.d / 2);
      for (let blow = 0; blow < 7; blow++) {
        f.anim = "hammer"; f.act = 1; yield pace(f, "builder", 13);
        let laid = 0;
        for (let q = 0; q < (v.perks.has("nails") ? 14 : 9); q++) {
          const m = nextMat(v, s); if (m < 0 || waits(v, s)) break;
          const i = s.cells[s.next];
          if (m !== M.EMPTY && m !== M.DIRT && m !== M.SOIL && m !== M.PATH) {
            const kind = m === M.GOLD ? "gold" : isStone(m) && (v.stock.stone > 0 || s.paid.stone > 0) ? "stone" : "wood";
            if (s.paid[kind] <= 0) { if (v.stock[kind] <= 0) { if (blow === 0) { yield 20; } return; } v.stock[kind]--; s.paid[kind] += kind === "gold" ? AU : PER; }
            s.paid[kind]--;
          }
          const c = v.w.m[i];
          if (c === M.EMBER || c === M.FIRE) return;
          v.w.put(i, m); s.next++; laid++; s.fails = 0; s.why = undefined;
          if (q === 0) v.cue("place", xOf(i) + 0.5, yOf(i) + 0.5, zOf(i) + 0.5, m);
        }
        if (!laid) return;
        if (nextMat(v, s) < 0) { if (s.cells.every((_, k) => v.right(s, k))) { if (s.beds && !s.once) v.deed(f, "builder", 1, 2); v.finish(s); } return; }
        if (Math.random() < 0.05) v.say(f, "build");
      }
    }
  } finally { s.workers--; f.tool = 0; }
}
function* chop(v: Valley, f: Folk): Task {
  f.job = "chop"; f.doing = "cutting wood"; const [vx, vz] = v.land.village;
  let best = 1e9, t: Tree | null = null;
  for (const q of v.w.trees) { if (q.dead || v.claimed.has(q.x * 1000 + q.z) || v.tick - q.born < 900 && q.born > 0) continue; const d = Math.hypot(q.x - f.x, q.z - f.z) * 0.5 + Math.hypot(q.x - vx, q.z - vz) + Math.random() * 14; if (d < best) { best = d; t = q; } }
  if (!t) { yield* wander(v, f); return; }
  const id = t.x * 1000 + t.z; v.claimed.add(id); f.tool = 2;
  try {
    const y = v.nav.foot(t.x + 1, t.y, t.z, 3, 4);
    if (!(yield* go(v, f, t.x, y > 0 ? y : t.y, t.z, 2, { dry: true }))) { yield 60; return; }
    face(f, t.x + 0.5, t.z + 0.5);
    for (let k = 0; k < 9; k++) { if (t.dead) return; f.anim = "chop"; f.act = 1; yield pace(f, "woodcutter", 17); v.cue("chop", t.x + 0.5, t.y + 1.5, t.z + 0.5); t.chop = k / 9; if (k === 4) v.say(f, "chop"); }
    v.cue("timber", t.x + 0.5, t.y + 6, t.z + 0.5, t.kind); v.say(f, "timber"); const got = v.w.fell(t); v.note("felled", t.x, t.y, t.z);
    yield 24; f.carry = M.WOOD; f.tool = 0;
    const h = v.hearth(); yield* go(v, f, h.x + 7, h.y + 1, h.z + 3, 3); v.stock.wood += Math.round((13 + Math.min(12, got)) * (v.perks.has("axes") ? 1.5 : 1)); v.deed(f, "axe", 1, 10); v.cue("store", f.x, f.y, f.z);
  } finally { v.claimed.delete(id); f.carry = 0; f.tool = 0; }
}
/* what the hills won't show, the lake gives up, a pinch at a time */
function* sieve(v: Valley, f: Folk): Task {
  const s = v.nearestShore(f.x + rnd(-30, 30), f.z + rnd(-30, 30)); if (!s) { yield* wander(v, f); return; }
  f.job = "mine"; f.doing = "washing sand for gold"; if (!(yield* go(v, f, s.at[0], s.at[1], s.at[2], 1, { max: 14000 }))) { yield 40; return; }
  for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (v.w.get(s.at[0] + a, s.at[1] - 1, s.at[2] + b) === M.WATER) { face(f, s.at[0] + a + 0.5, s.at[2] + b + 0.5); break; }
  for (let k = 0; k < 6; k++) { f.anim = "sow"; yield pace(f, "miner", 46); v.cue("splash", f.x, f.y, f.z, 0.3); if (f.hunger > 80) return; }
  f.carry = M.GOLD; v.say(f, "gold", true); const h = v.hearth(); yield* go(v, f, h.x + 3, h.y + 1, h.z - 2, 3, { max: 14000 }); f.carry = 0; const n = v.perks.has("nose") ? 4 : 2; v.stock.gold += n; v.seenOf.gold ??= 1; v.deed(f, "sieve", n, 12); v.cue("store", f.x, f.y, f.z);
}
function* mine(v: Valley, f: Folk, gold: boolean): Task {
  f.job = "mine"; f.doing = gold ? "looking for gold" : "quarrying stone"; f.tool = 3;
  const w = v.w, [vx, vz] = v.land.village; let best = 1e9, spot: [number, number, number, number] | null = null;
  for (let k = 0; k < (gold ? 9000 : 500); k++) {
    const local = k % 5 !== 0, x = local ? WEST + irnd(CORE) : 2 + irnd(W - 4), z = local ? NORTH + irnd(CORE) : 2 + irnd(D - 4);
    const y = gold ? 2 + irnd(50) : w.ground(x, z) - irnd(3), c = w.get(x, y, z);
    if (gold ? c !== M.GOLD : c !== M.STONE && c !== M.RUBBLE) continue;
    if (v.siteAt(x, z, 1) || v.graves.some(g => g.x === x && g.z === z)) continue;
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) for (const dy of [0, 1, -1, -2, -3]) if (v.nav.stand(x + a, y + dy, z + b) === 1) { const d = Math.hypot(x - vx, z - vz) + Math.hypot(x - f.x, z - f.z) * 0.4 + (c === M.RUBBLE ? -20 : 0) + Math.random() * 8 + Math.max(0, y - 40) * 2; if (d < best && !v.claimed.has(at(x, y, z))) { best = d; spot = [x + a, y + dy, z + b, at(x, y, z)]; } }
  }
  if (!spot) { if (gold) yield* sieve(v, f); else yield* wander(v, f); return; }
  const id = spot[3]; v.claimed.add(id);
  try {
    if (!(yield* go(v, f, spot[0], spot[1], spot[2], 0, { max: 14000 }))) { yield 40; return; }
    let got = 0, au = 0, coal = 0; const c0 = v.xyz(id);
    for (let k = 0; k < 12; k++) {
      let i = -1, q = 99;
      for (let dy = -1; dy <= 4; dy++) for (let dz = -2; dz <= 2; dz++) for (let dx = -2; dx <= 2; dx++) { const X = c0[0] + dx, Y = c0[1] + dy, Z = c0[2] + dz, c = w.get(X, Y, Z); if (c !== M.STONE && c !== M.RUBBLE && c !== M.GOLD && c !== M.ORE && c !== M.COAL) continue; const d = Math.hypot(X + 0.5 - f.x, (Y - f.y - 1) * 0.8, Z + 0.5 - f.z) - (c === M.GOLD ? 3 : 0); if (d < q && d < 4) { q = d; i = at(X, Y, Z); } }
      if (i < 0) break;
      const [X, Y, Z] = v.xyz(i); face(f, X + 0.5, Z + 0.5); f.anim = "pick"; f.act = 1; yield pace(f, "miner", 20);
      const c = w.m[i]; w.clear(i); v.cue("pick", X + 0.5, Y + 0.5, Z + 0.5, c); if (c === M.GOLD) { au++; v.note("gold", X, Y, Z, 1, f); if (au === 1) v.say(f, "gold", true); } else if (c === M.COAL) coal++; else got++;
      if (Math.random() < 0.1) v.say(f, "mine");
    }
    f.carry = au ? M.GOLD : M.STONE; f.tool = 0; const h = v.hearth();
    yield* go(v, f, h.x + 3, h.y + 1, h.z - 2, 3, { max: 14000 }); v.stock.stone += Math.ceil(got * 0.8); v.stock.gold += au * (v.perks.has("nose") ? 2 : 1); if (au) v.deed(f, "rich"); v.deed(f, "digger", got, 40); v.stock.wood += coal; if (got) v.note("stone", f.x, f.y, f.z, got); v.cue("store", f.x, f.y, f.z);
  } finally { v.claimed.delete(id); f.carry = 0; f.tool = 0; }
}
function farmWork(v: Valley, s: Site) {
  let n = 0; for (let k = 0; k < s.cells.length; k++) if (s.mats[k] === M.SOIL) { const c = v.w.m[s.cells[k] + YS]; if (c === M.WHEAT || c === M.EMPTY || c === M.TUFT) n++; } return n;
}
function* farm(v: Valley, f: Folk, s: Site): Task {
  f.job = "farm"; f.doing = "working in the wheat"; s.workers++;
  try {
    const cells: number[] = []; for (let k = 0; k < s.cells.length; k++) if (s.mats[k] === M.SOIL) { const i = s.cells[k], c = v.w.m[i + YS]; if (c === M.WHEAT || c === M.EMPTY || c === M.TUFT) cells.push(i); }
    cells.sort((a, b) => zOf(a) - zOf(b) || (zOf(a) & 1 ? -1 : 1) * (xOf(a) - xOf(b)));
    if (s.workers > 1) cells.reverse();
    let reaped = 0;
    for (let k = 0; k < Math.min(cells.length, 60); k += 6) {
      const i = cells[k], x = xOf(i), z = zOf(i);
      if (!(yield* go(v, f, x, s.y + 1, z, 1))) { yield 30; return; }
      f.anim = "sow"; f.act = 1; yield pace(f, "farmer", 20);
      for (const j of cells.slice(k, k + 6)) {
        const c = v.w.m[j + YS];
        if (c === M.WHEAT) { v.w.clear(j + YS); if (v.w.m[j + 2 * YS] === M.WHEAT) v.w.clear(j + 2 * YS); reaped++; v.cue("reap", xOf(j) + 0.5, s.y + 1.5, zOf(j) + 0.5); }
        if (FLOOR[v.w.m[j]] && (v.w.m[j + YS] === M.EMPTY || v.w.m[j + YS] === M.TUFT)) { if (v.w.m[j] !== M.SOIL) v.w.put(j, M.SOIL); v.w.put(j + YS, M.CROP, irnd(20)); }
      }
      if (Math.random() < 0.1) v.say(f, "farm");
    }
    if (reaped) {
      const n = Math.max(1, Math.round((reaped / 7) * (v.sites.some(q => q.kind === "mill" && q.once) ? 2 : 1) * (v.perks.has("wheat") ? 1.5 : 1))); v.deed(f, "baker", 1, 3);
      f.carry = M.WHEAT; const h = v.hearth(); yield* go(v, f, h.x + 3, h.y + 1, h.z + 3, 4); v.stock.food += n; v.note("reaped", f.x, f.y, f.z, reaped); v.cue("store", f.x, f.y, f.z);
    }
  } finally { s.workers--; f.carry = 0; }
}
function* bucket(v: Valley, f: Folk): Task {
  f.job = "bucket"; f.doing = "fighting the fire"; v.say(f, "bucket");
  const s = v.nearestShore(f.x, f.z); if (!s || !v.alarm) { yield 30; return; }
  if (!(yield* go(v, f, s.at[0], s.at[1], s.at[2], 1, { run: true }))) { yield 30; return; }
  f.anim = "sow"; yield 12; for (const d of [1, -1, SX, -SX]) { const i = at(s.at[0], s.at[1] - 1, s.at[2]) + d; if (v.w.m[i] === M.WATER) { v.w.clear(i); break; } } v.cue("splash", f.x, f.y, f.z, 0.6);
  f.carry = M.WATER;
  try {
    const a = v.alarm; if (!a) return;
    yield* go(v, f, Math.floor(a.x), Math.floor(a.y), Math.floor(a.z), 7, { run: true, partial: true });
    /* tip it over the nearest flame */
    let best = 99, tx = 0, ty = 0, tz = 0; const X = Math.floor(f.x), Y = Math.floor(f.y), Z = Math.floor(f.z);
    for (let k = 0; k < 2500; k++) { const x = X + irnd(27) - 13, y = Y + irnd(18) - 2, z = Z + irnd(27) - 13, c = v.w.get(x, y, z); if (c !== M.EMBER && c !== M.FIRE) continue; const d = Math.hypot(x - f.x, y - f.y, z - f.z); if (d < best) { best = d; tx = x; ty = y; tz = z; } }
    if (best > 90) { v.alarm = null; return; }
    face(f, tx, tz); f.anim = "throw"; f.act = 1; yield 6; v.cue("splash", f.x, f.y + 3, f.z, 0.8);
    const dx = tx + 0.5 - f.x, dz = tz + 0.5 - f.z, dy = ty + 2 - (f.y + 4), T = Math.max(8, Math.hypot(dx, dz) / 0.55);
    for (let k = 0; k < 16; k++) v.w.throwBit(f.x + dx * 0.05, f.y + 4, f.z + dz * 0.05, dx / T + rnd(-0.06, 0.06), dy / T + 0.0225 * T + rnd(-0.04, 0.04), dz / T + rnd(-0.06, 0.06), M.WATER);
    /* and it soaks what it hits */
    yield 14; for (let q = 0; q < 26; q++) { const i = at(clamp(tx + irnd(5) - 2, 0, W - 1), Math.max(0, ty + irnd(5) - 2), clamp(tz + irnd(5) - 2, 0, D - 1)); if (v.w.m[i] === M.FIRE) v.w.clear(i); else if (v.w.m[i] === M.EMBER) v.w.put(i, M.ASH); }
    v.note("bucket", f.x, f.y, f.z); v.deed(f, "bucket", 1, 3);
  } finally { f.carry = 0; }
}
function* fish(v: Valley, f: Folk): Task {
  const s = v.sites.find(q => q.kind === "jetty" && q.once); if (!s) return;
  f.job = "fish"; f.doing = "fishing"; const ex = 2 * (s.x + (s.w - 1) / 2) - s.door[0], ez = 2 * (s.z + (s.d - 1) / 2) - s.door[2];
  const dx = Math.sign(ex - s.door[0]) * (s.w > s.d ? 1 : 0), dz = Math.sign(ez - s.door[2]) * (s.d > s.w ? 1 : 0);
  if (!(yield* go(v, f, Math.round(ex - dx * 2), s.y + 2, Math.round(ez - dz * 2), 1))) { yield 60; return; }
  f.yaw = Math.atan2(dx, dz); f.tool = 4;
  try { for (let k = 0; k < 3; k++) { f.anim = "fish"; yield 160 + irnd(200); f.act = 1; v.cue("splash", f.x + dx * 6, s.y, f.z + dz * 6, 0.5); if (Math.random() < 0.75) { v.stock.food += 2; v.note("fish", f.x, f.y, f.z); v.deed(f, "angler", 1, 10); } v.say(f, "fish"); yield 24; } } finally { f.tool = 0; }
}
function* sapling(v: Valley, f: Folk): Task {
  f.job = "plant"; f.doing = "planting a tree"; const [vx, vz] = v.land.village;
  for (let k = 0; k < 30; k++) {
    const a = Math.random() * 6.28, r = 28 + Math.random() * 26, x = Math.round(vx + Math.cos(a) * r), z = Math.round(vz + Math.sin(a) * r);
    if (x < 6 || z < 6 || x > W - 7 || z > D - 7) continue; const y = v.nav.surface(x, z);
    if (y < 0 || v.w.get(x, y - 1, z) !== M.TURF || v.occupied(x - 1, z - 1, 3, 3, 6) || v.w.trees.some(t => Math.hypot(t.x - x, t.z - z) < 8) || !v.w.sky(x, y + 1, z)) continue;
    if (!(yield* go(v, f, x, y, z, 1))) return;
    f.anim = "sow"; yield 50; if (SOFT[v.w.get(x, y, z)]) { v.w.plantTree(x, y, z, irnd(3)); v.deed(f, "green", 1, 5); } yield 20; return;
  }
}
