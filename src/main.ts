import * as THREE from "three";
import { Engine, type Quality } from "./render/engine.ts";
import { Actors } from "./render/actors.ts";
import { TPS, Valley } from "./game/valley.ts";
import { Wishes } from "./game/wishes.ts";
import { Hand } from "./ui/hand.ts";
import { UI, type Settings } from "./ui/ui.ts";
import { ambience, level, play, sleepAudio, vol, wake } from "./ui/audio.ts";
import { paint } from "./sim/looks.ts";
import { hasSave, load, save as writeSave } from "./save.ts";
import { clamp, smooth } from "./sim/util.ts";
import { M, tiled } from "./sim/mats.ts";
import { D, H, NCH, W, YS, at, yOf } from "./sim/world.ts";

const q = new URLSearchParams(location.search), canvas = document.querySelector<HTMLCanvasElement>("#view")!, hud = document.querySelector<HTMLElement>("#hud")!;
const settings: Settings = { sfx: 0.8, music: 0.6, quality: "auto", bubbles: true };
try { Object.assign(settings, JSON.parse(localStorage.getItem("pleasand3d") ?? "{}")); } catch { /* as it was */ }
if (q.get("q")) settings.quality = q.get("q")!;

let engine: Engine;
try { engine = new Engine(canvas); } catch (e) { hud.innerHTML = `<div class="sheet"><div class="card box" style="padding:20px;text-align:center"><h2>This needs WebGL 2</h2><p>Your browser would not give the valley anything to be drawn with. Try another browser, or turn hardware acceleration on.</p></div></div>`; throw e; }
/* drawn by the processor, or by something with better things to do? then start small */
const info = engine.gl.getContext().getExtension("WEBGL_debug_renderer_info"), gpu = info ? String(engine.gl.getContext().getParameter(info.UNMASKED_RENDERER_WEBGL)) : "", soft = /swiftshader|llvmpipe|software|basic render/i.test(gpu), small = matchMedia("(pointer: coarse)").matches;
/* (a raw frame may be this long and still count as time gone by) */
let auto: Quality = soft ? "low" : small ? "medium" : "high";

const actors = new Actors(), hand = new Hand(engine.cam, canvas, actors);
let v: Valley, wishes: Wishes, speed = 1, playing = false, acc = 0, last = 0, clock = 0, savedAt = 0, fps = 60, slowFor = 0, lead = 0, starsAt = 0, troubled = false;

let painted = 0, lidKey = "", lidAt = -1;
function use(nv: Valley, nw: Wishes) {
  hand.cancel(); v = nv; wishes = nw; hand.v = v; hand.wishes = wishes; host.v = v; host.wishes = wishes; actors.p.length = 0; hand.forget(); v.w.dirty.fill(1);
  if (v.look !== painted) { painted = v.look; paint(v.look); engine.vox.paint(); engine.outside(v.look); }
  lidKey = ""; lidAt = -1; engine.vox.cut = hand.bare = null; actors.lids.clear();
  /* Rebuild once before exposing the new world. A later map jump can land
     anywhere, even in the first frame after continuing. */
  engine.remesh(v.w, hand.f, Infinity);
  engine.light.cur.fill(0); engine.light.extra.fill(0);
  for (let k = 0; k < 24; k++) engine.light.spread();
}
/* If storage could not be read at the title, don't write over a slot even
   if it becomes available while this temporary valley is being played. */
function save(...args: Parameters<typeof writeSave>) {
  if (!host.temporary) return writeSave(...args);
}
const host = {
  temporary: false,
  v: null as unknown as Valley, wishes: null as unknown as Wishes, hand, settings, speed: 1, hasSave,
  setSpeed(n: number) { speed = host.speed = n; hand.frozen = !n; if (n) hand.word = ""; },
  applySettings() {
    vol.sfx = settings.sfx; vol.music = settings.music; level(); const w = settings.quality === "auto" ? auto : (settings.quality as Quality); if (engine.quality !== w || settings.quality !== "auto") engine.scale = 1; if (soft && settings.quality === "auto") engine.scale = 0.62; if (engine.quality !== w) engine.setQuality(w);
    try { localStorage.setItem("pleasand3d", JSON.stringify(settings)); } catch { /* private window */ }
  },
  async start(kind: "new" | "continue" | "sandbox" | "freshbox" | "retry", look = -1) {
    wake(); play("tool");
    if (playing && !wishes.lost && kind !== "retry") { playing = false; await save(v, wishes, view()); }
    if (kind === "continue" || kind === "sandbox" || kind === "retry") {
      let s;
      try {
        s = host.temporary ? null : await load(kind === "retry" ? "before" : kind === "sandbox" ? "sandbox" : look < 0 ? "last" : look);
        if (!s && kind === "continue") throw new Error("Missing valley");
      } catch (e) {
        console.warn("Could not load the valley", e);
        playing = hand.on = false; ui.show(false); ui.loadFailed(); return;
      }
      /* The single checkpoint can belong to a previous run of this landscape. */
      if (s && (kind !== "retry" || s.v.look === v.look && s.v.seed === v.seed && s.v.hearts > 0)) {
        use(s.v, s.w); hand.restoreView(s.view); begin();
        if (v.hearts <= 0 && !wishes.sandbox) { wishes.lost = true; ui.lost(); }
        return;
      }
      if (kind === "retry") {
        /* No checkpoint for this valley. Let them unpack again. */
        v.hearts = 1; wishes.lost = false; wishes.troubleT = 30 * 60; begin(); return;
      }
    }
    const nv = new Valley((Math.random() * 1e6) | 0, false, Math.max(0, look));
    use(nv, new Wishes(nv, kind === "sandbox" || kind === "freshbox"));
    if (!wishes.sandbox && versed()) wishes.granted.push("look");
    const [x, z] = v.land.village;
    hand.restoreView({ x: x + 3, z: z + 2, dist: 78, yaw: 0.5, pitch: 0.62 });
    if (wishes.sandbox) { v.learn("lanterns"); v.news.length = 0; }
    wishes.looked = 0; begin(); ui.welcome(v.land.name ?? "");
  },
  async quit() { if (!wishes.lost) await save(v, wishes, view()); playing = false; hand.on = false; hand.cancel(); ui.show(false); ui.title(); },
};
const versed = () => { try { return !!localStorage.getItem("pleasand3d.kept"); } catch { return false; } };
const view = () => ({ x: hand.tf.x, z: hand.tf.z, yaw: hand.tyaw, pitch: hand.tpitch, dist: hand.tdist });
function begin() { playing = true; host.setSpeed(1); hand.on = true; hand.placing = null; hand.tool = "camera"; hand.size = 2; hand.follow = 0; hand.inside = false; savedAt = -99; troubled = wishes.open.some(o => o.trouble && !o.done); lead = 0; ui.show(true); }

{ const nv = new Valley(+(q.get("seed") ?? (Math.random() * 1e6) | 0), false, +(q.get("look") ?? 0) % 4); const h = nv.hearth(); nv.w.set(h.x + 3, h.y + 2, h.z + 3, M.FIRE, 40); use(nv, new Wishes(nv, true)); hand.jump(nv.land.village[0], 26, nv.land.village[1], 120); hand.f.copy(hand.tf); hand.dist = hand.tdist = 118; hand.pitch = hand.tpitch = 0.36; hand.yaw = hand.tyaw = 0.7; }
actors.also = (b, t) => { if (playing) hand.glove(b, t); };
const ui = new UI(host, hud, engine.cam); ui.title(); host.applySettings();
for (const e of ["pointerdown", "keydown"]) addEventListener(e, () => wake(), { capture: true });
document.addEventListener("visibilitychange", () => { if (document.hidden) { if (playing && !wishes.lost) save(v, wishes, view()); sleepAudio(); } else wake(); });
addEventListener("pagehide", () => { if (playing && !wishes.lost) save(v, wishes, view()); }); addEventListener("blur", () => { if (playing && !wishes.lost) { savedAt = clock; save(v, wishes, view()); } });

const CUE: Record<string, string> = { place: "place", chop: "chop", timber: "timber", pick: "pick", thud: "thud", splash: "splash", steam: "steam", snowball: "thud", exhaust: "rumble", boing: "boing", idea: "idea", feathers: "feathers", fanfare: "fanfare", bigboom: "bigboom", nuke: "nuke", firework: "firework", store: "store", reap: "reap", pluck: "eat", eat: "eat", yelp: "scream", peck: "eat", munch: "eat", quack: "quack", honk: "honk", peep: "peep", bleat: "bleat", ghost: "ghost", bell: "bell", alarm: "alarm", whoosh: "whoosh", whistle: "whistle", bolt: "bolt", rumble: "rumble", chute: "chute", hammer: "place" };
const EV: Record<string, string> = { boom: "boom", steam: "steam", obsidian: "sizzle", bloom: "bloom", moss: "bloom", tree: "tree", pop: "pop", splash: "drip", ignite: "sizzle", gasflash: "boom", thermite: "sizzle", glass: "glass", zap: "bolt" };
const flashAt = (x: number, y: number, z: number, n: number) => { const u = engine.u; u.uFlash.value = Math.max(u.uFlash.value as number, n); (u.uFlashPos.value as THREE.Vector3).set(x, y, z); };

function turn() {
  if (playing) hand.turnOf();
  v.step();
  for (const e of v.w.events) { actors.event(e, engine.light); const s = EV[e.t]; if (s && (e.t === "boom" || e.t === "tree" || e.t === "zap" || Math.random() < 0.2)) hand.sfx(s, e, e.n); if (e.t === "boom") flashAt(e.x, e.y + 3, e.z, Math.min(5, e.n * 0.45)); }
  v.w.events.length = 0;
  for (const c of v.cues) { actors.cue(c, engine.light); const s = CUE[c.t]; if (s && playing) hand.sfx(s, c, c.t === "yelp" ? 420 : c.n); if (c.t === "bolt") flashAt(c.x, c.y + 14, c.z, 5); if (c.t === "bigboom") flashAt(c.x, c.y + 4, c.z, 6); if (c.t === "nuke") { flashAt(c.x, c.y + 20, c.z, 26); lead = 1; } if (c.t === "firework") flashAt(c.x, c.y, c.z, 0.9); }
  v.cues.length = 0;
  if (playing) wishes.step(); else { v.notes.length = 0; }
}
const bolts: { x: number; y: number; z: number; t: number }[] = [];
const step0 = Actors.prototype.cue; actors.cue = function (c, l) { if (c.t === "bolt") bolts.push({ x: c.x, y: c.y, z: c.z, t: 0.32 }); step0.call(this, c, l); };

/* which roofs are off: all of them, or only the one being looked into */
function lids(t: number) {
  if (Math.abs(t - lidAt) < 0.2 && lidAt >= 0) return; lidAt = t; const one = playing && !ui.roofs ? ui.looking() : null, l = !playing ? [] : v.sites.filter(s => (s.beds || s.kind === "hall") && s.once && (ui.roofs || s === one)), key = l.map(s => s.id + ":" + s.cells.length).join() + v.seed + (playing && ui.roofs);
  if (key === lidKey) return; lidKey = key; actors.lids = new Set(l.map(s => s.id)); const cut = new Set<number>(), old = engine.vox.cut;
  for (const s of l) { let y0 = 99; for (let k = 0; k < s.cells.length; k++) if ((s.mats[k] === M.THATCH || tiled(s.mats[k])) && !(s.mats[k] === M.TILE && s.look % 6 === 4 && yOf(s.cells[k]) < s.y + 6)) y0 = Math.min(y0, yOf(s.cells[k])); if (s.look % 6 === 3 && s.beds) y0 = Math.min(y0, s.y + 12); for (const i of s.cells) if (yOf(i) >= y0 - 1) { cut.add(i); if (yOf(i) < H - 1) cut.add(i + YS); } }
  /* (and the leaves, while we are at it: half of what goes on goes on under a tree) */ if (playing && ui.roofs) { const [vx, vz] = v.land.village, m = v.w.m; for (let z = Math.max(0, vz - 46); z < Math.min(D, vz + 46); z++) for (let x = Math.max(0, vx - 46); x < Math.min(W, vx + 46); x++) if (Math.hypot(x - vx, z - vz) < 46) for (let y = 8; y < H; y++) { const i = at(x, y, z), c = m[i]; if (c === M.LEAF || c === M.PINE || c === M.BLOSSOM) cut.add(i); } }
  engine.vox.cut = hand.bare = cut.size ? cut : null; for (const q of [cut, old]) if (q) for (const i of q) v.w.touch(i);
}
function frame(now: number) {
  requestAnimationFrame(frame);
  const raw = Math.min(0.4, (now - last) / 1000); last = now; if (raw <= 0) return; const dt = Math.min(0.1, raw); clock += dt; hand.frameMs += (raw * 1000 - hand.frameMs) * 0.2;
  /* is the picture keeping up? if not, less of it */
  fps += (1 / raw - fps) * 0.05; if (settings.quality === "auto" && clock > 4 && !document.hidden) { slowFor = fps < 34 ? slowFor + raw : Math.max(0, slowFor - raw * 2); if (slowFor > 2.5) { slowFor = 0; if (engine.scale > 0.8 && engine.quality !== "high") engine.scale = 0.75; else if (engine.quality !== "low") { auto = engine.quality === "high" ? "medium" : "low"; engine.setQuality(auto); engine.scale = 1; } else engine.scale = Math.max(0.45, engine.scale * 0.8); fps = 60; } }
  if (!playing && !hand.reduced) hand.tyaw += dt * 0.035;
  if (!playing || !ui.sheet) { hand.look(dt); if (playing) hand.aim(); }
  const busy = playing && (ui.sheet || ui.reading) ? 0 : playing ? speed : 1; acc += raw * TPS * busy; const t0 = performance.now(); let n = 0; while (busy && acc >= 1) { turn(); acc--; n++; if (performance.now() - t0 > (soft ? 60 : 22) || n > 12) { acc = Math.min(acc, 1); break; } }
  /* the hand keeps working when the world is stopped */
  if (busy === 0 && playing && !ui.sheet) { lead += raw * TPS; while (lead >= 1) { hand.turnOf(); lead--; } } else if (busy) lead = 0;
  const al = busy ? clamp(acc, 0, 1) : 1, e = engine, w = v.w;
  e.boxes.begin(); e.bits.begin(); e.veil.begin(); actors.veil = e.veil; actors.look = hand.f;
  { const p = playing ? wishes.open.find(o => o.trouble && !o.done && !o.verdict && o.posts) ?? wishes.open.find(o => o.id === "island" && !o.done && o.posts) : null; actors.posts = p ? p.posts!() : playing && ui.ahead >= 0 ? wishes.line(ui.ahead)?.gaps ?? [] : []; }
  actors.glint = playing && wishes.open.some(o => o.id === "gold" && !o.done) ? wishes.glint : null;
  const L = e.light; L.windows = v.night ? 1 : 0.15; L.scan(w, e.frame % NCH);
  actors.draw(e.boxes, e.bits, v, al, clock, busy ? dt * Math.min(2, busy) : 0, L, e.cam.position); if (playing) hand.draw(e.boxes, e.bits, clock, al);
  for (let k = bolts.length - 1; k >= 0; k--) { const b = bolts[k]; b.t -= dt; if (b.t < 0) { bolts.splice(k, 1); continue; } let x = b.x, z = b.z, s = Math.floor(b.x * 7 + b.z * 13 + Math.floor(b.t * 20) * 91); for (let y = b.y; y < 76; y += 2) { s = (s * 16807 + 11) % 2147483647; x += ((s % 100) / 100 - 0.5) * 2.4; z += (((s >> 8) % 100) / 100 - 0.5) * 2.4; e.bits.box(x, y + 1, z, 0.55, 2.3, 0.55, 0.8, 0.88, 1, 7); if (s % 9 === 0) for (let q = 1; q < 6; q++) e.bits.box(x + q * 1.2, y - q * 1.1, z + (s % 2 ? q : -q) * 0.7, 0.3, 1.5, 0.3, 0.7, 0.8, 1, 4); } }
  const u = e.u; u.uSnow.value = v.winter; (u.uFocus.value as THREE.Vector3).copy(hand.f); { /* whoever is wanted shows through the roof */ const f = v.folk.find(q => q.id === hand.wanted); (u.uWant.value as THREE.Vector3).set(f ? f.x : -99, f ? f.y + 2.4 : -99, f ? f.z : -99); }
  { const R = u.uRay.value as THREE.Vector3, q = hand.inside || hand.down ? hand.hit : null; if (q) R.set(q.x + 0.5, q.y + 0.5, q.z + 0.5).sub(e.cam.position).normalize(); else R.set(0, 0, 0); } (u.uPeek.value as THREE.Vector4).copy(hand.peek); u.uNear.value = playing ? hand.near : 0; u.uAutumn.value = v.autumn; (u.uWet.value as number) += ((w.raining ? 1 : 0) - (u.uWet.value as number)) * dt * 0.4; (u.uFlash.value as number) *= Math.exp(-dt * 7);
  e.fade = clamp((u.uFlash.value as number) - 9, 0, 9) / 14; e.resize(innerWidth, innerHeight, devicePixelRatio);
  lids(clock); e.remesh(w, hand.f, soft ? 14 : 5); e.render(clock, v.hour, v.gloom, v.winter);
  if (!playing || !ui.sheet) { ui.frame(dt, al); ui.tick(dt); }
  /* how things stood when the last trouble came: worth keeping, in case it is the last one */
  { const bad = playing && !wishes.sandbox && wishes.open.some(o => o.trouble && !o.done); if (bad && !troubled) save(v, wishes, view(), "before"); /* and how it ended, before anything else can happen to it */ if (!bad && troubled && playing) savedAt = -99; troubled = bad; }
  if (playing && !wishes.lost && (clock - savedAt > 6 || savedAt < 0 || wishes.stars !== starsAt && clock - savedAt > 1.5) && !hand.down) { savedAt = clock; starsAt = wishes.stars; save(v, wishes, view()); }
}
requestAnimationFrame(t => { last = t; frame(t + 1); });
setInterval(() => {
  if (!v) return; const f = hand.f, near = (x: number, z: number, r: number) => clamp(1 - Math.hypot(x - f.x, z - f.z) / r, 0, 1) * clamp(1.4 - hand.dist / 130, 0.1, 1), h = v.hearth();
  ambience({ night: 1 - smooth(0.2, 0.3, v.hour) + smooth(0.78, 0.86, v.hour), winter: v.winter, rain: v.clouds.some(c => c.kind !== "snow") && v.winter < 0.5 ? 1 : 0, fire: h?.lit ? near(h.x, h.z, 40) : 0, water: near(v.land.lake[0], v.land.lake[1], 50), high: smooth(60, 200, hand.dist), danger: playing && wishes.open.some(o => o.trouble && !o.done) });
}, 120);
/* for looking under the lid */
Object.assign(window, { PLEASAND: { get v() { return v; }, get wishes() { return wishes; }, hand, engine, ui, host, settings, actors, step: (k: number) => { for (let i = 0; i < k; i++) turn(); }, get fps() { return fps; } } });
