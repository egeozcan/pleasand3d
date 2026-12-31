/* everything flat: the bar of tools, what they wish for, what has happened, who is saying what, the book and the title. */
import { M } from "../sim/mats.ts";
import { W, D } from "../sim/world.ts";
import { can, reply } from "../game/asks.ts";
import * as THREE from "three";
import type { Valley, Duck, Folk, Site } from "../game/valley.ts";
import { DAY, TPS, YEAR } from "../game/valley.ts";
import { DISCOVERIES, LOOK_TEXT, UNLOCKS, type ToolId, type Wish, type Wishes } from "../game/wishes.ts";
import { IDEAS } from "../game/ideas.ts";
import { TOOL, TOOLS, type ActiveTool } from "./tools.ts";
import * as plans from "../game/plans.ts";
import type { SiteKind } from "../game/plans.ts";
import type { IdeaId } from "../game/ideas.ts";
import type { Want } from "../game/valley.ts";
import { img } from "./icons.ts";
import { fieldMap } from "./map.ts";
import { blueprintEditor } from "./blueprints.ts";
import { placeBlueprint } from "./stamp.ts";
import { PERKS } from "../game/perks.ts";
import { follyAt, GOOD, WHAT } from "../game/extras.ts";
import { waits } from "../game/tasks.ts";
import { TRADES } from "../game/trades.ts";
import { COMING, later } from "../game/ahead.ts";
import { spotOf } from "../game/moments.ts";
import { sunk, traffic, woes, type Cure } from "../game/woes.ts";
import type { Hand } from "./hand.ts";
import { fx, play, vol } from "./audio.ts";
import { clamp } from "../sim/util.ts";
import logo from "../../art/pleasand.png";
import meadow from "../../art/meadow.webp";
import dunes from "../../art/dunes.webp";
import skerries from "../../art/skerries.webp";
import moor from "../../art/moor.webp";
import { LOOKS } from "../sim/looks.ts";
import "./style.css";
import "./map.css";
void fx;
const IDEA_ICON: Record<string, string> = { farming: "wheat", buckets: "bucket", lanterns: "lamp", forestry: "tree", masonry: "brick", fishing: "fish", coats: "scarf", milling: "mill", watch: "bell", rockets: "firework", goldwork: "goldduck", baths: "baths", beacon: "light", moon: "rocket" };
const FOUND_ICON: Record<string, string> = { tree: "tree", steam: "water", fly: "peasant", chute: "peasant", space: "star", duckfly: "duck", duckling: "duck", boom: "gunpowder", bounce: "moss", honey: "honey", glass: "glass", obsidian: "stone", pop: "popseed", freeze: "ice", melt: "match", gold: "gold", firework: "firework", bath: "soap", acid: "acid", gas: "gas", thermite: "thermite", clone: "cloner", moss: "moss", meteor: "meteor" };
/* what can be ordered, and what somebody has to have thought of first */
const WORKS: { kind: SiteKind; name: string; icon: string; idea?: IdeaId; pop?: number; text: string }[] = [
  { kind: "house", name: "House", icon: "home", text: "Two beds. Burns nicely. No two are alike, so no two cost the same." }, { kind: "stonehouse", name: "Stone house", icon: "brick", idea: "masonry", text: "Two beds, and fire can't touch it." },
  { kind: "farm", name: "Wheat field", icon: "wheat", idea: "farming", text: "Food. Wants rain." }, { kind: "lamp", name: "Lantern", icon: "lamp", idea: "lanterns", text: "Light by night." },
  { kind: "mill", name: "Windmill", icon: "mill", idea: "milling", text: "Twice the bread." }, { kind: "market", name: "Market", icon: "market", pop: 11, text: "Happier people, quicker ideas." }, { kind: "hall", name: "Town hall", icon: "flag", idea: "masonry", pop: 16, text: "Word gets round: room for four more." }, { kind: "tower", name: "Watchtower", icon: "bell", idea: "watch", text: "Longer warning of trouble." }, { kind: "duck", name: "The Golden Duck", icon: "goldduck", idea: "goldwork", text: "The point of it all." },
  { kind: "baths", name: "Baths", icon: "baths", idea: "baths", text: "Hot water. Nobody comes out of it cross." }, { kind: "light", name: "Lighthouse", icon: "light", idea: "beacon", text: "A boat every morning, to swap what there is too much of. Room for four more. Ghosts hate it." }, { kind: "rocket", name: "The rocket", icon: "rocket", idea: "moon", text: "Up. All the way up." },
];
/* a finger has no right button, and no space bar */
const touchy = matchMedia("(pointer: coarse)").matches;
const phrase = (s: string) => !touchy ? s : s.replace(LOOK_TEXT, "With CAMERA, drag one finger to pan. Drag two to turn and tilt. Pinch to zoom.").replace(TOOL.camera.tip, "one finger to pan · two to turn and tilt · pinch to zoom").replace("WASD moves. N opens the map. Home takes you back.", "Use HAND to pick things up. Tap MAP to find home.").replace("Hold the mouse button down on them, and turn the WHEEL (or press SPACE) to go up.", "Hold a finger on them, and press HOLD TO LIFT with another.").replace(/swing the mouse/g, "swing your finger").replace(/hold, lift with SPACE,/g, "hold, use HOLD TO LIFT,").replace(/ · SPACE and C: [a-z ]+/g, " · ▲ ▼: higher or lower").replace(/WHEEL or SPACE lifts · P stops the clock/g, "flick to throw").replace(/T turns the house round\./g, "").replace(/Hold the button/g, "Hold").replace(/\bClick\b/g, "Tap").replace(/\bclick\b/g, "tap");
export interface Settings { sfx: number; music: number; quality: string; bubbles: boolean; fps: 30 | 60; }
export interface UIHost { temporary: boolean; v: Valley; wishes: Wishes; hand: Hand; settings: Settings; speed: number; setSpeed(n: number): void; start(kind: "new" | "continue" | "sandbox" | "freshbox" | "retry", look?: number): void; hasSave: () => Promise<{ valley: boolean; sandbox: boolean; looks: number[] }>; quit(): void; changed(): void; applySettings(): void; }
const el = (tag: string, cls = "", html = "", id = "") => { const e = document.createElement(tag); if (cls) e.className = cls; if (id) e.id = id; if (html) e.innerHTML = html; return e; };
const set = (e: Element, h: string) => { if ((e as unknown as { _h?: string })._h !== h) { (e as unknown as { _h?: string })._h = h; e.innerHTML = h; } };
const esc = (s: string) => s.replace(/[<&]/g, c => (c === "<" ? "&lt;" : "&amp;"));

export class UI {
  h: UIHost; root: HTMLElement; cam: THREE.PerspectiveCamera; playing = false; sheet: HTMLElement | null = null; focus: string | null = null;
  private E: Record<string, HTMLElement> = {}; private says = new Map<number, HTMLElement>(); private marks = new Map<string, HTMLElement>(); private extra: HTMLElement[] = []; private cards = new Map<string, HTMLElement>(); private toastQ: (() => HTMLElement | null)[] = []; private toastN = 0; private toastAt = -9; private newsAt = 0; private t = 0; private stockWas = ""; private tagF: HTMLElement; private rest = [0, 0]; private restT = 0; private newInBook = 0; private hoverTool: ActiveTool | null = null; private p = new THREE.Vector3(); private newsN = 0; private lastNews: unknown = null; private tipT = 0;
  constructor(h: UIHost, root: HTMLElement, cam: THREE.PerspectiveCamera) {
    h.hand.blocked = () => !!this.sheet;
    this.h = h; this.root = root; this.cam = cam; const E = this.E;
    root.append((E.over = el("div", "", "", "over")), (E.game = el("div", "hide")));
    E.game.append(
      (E.flash = el("div", "", "", "flash")),
      (E.top = el("div", "", `<div class="box" id="town"></div><div class="box" id="when"></div><div id="right">
        <nav class="box" id="nav" aria-label="View controls">
          <button id="mapb" aria-haspopup="dialog" aria-keyshortcuts="N" title="Valley map (N)" aria-label="Valley map">${img("map")}<span>MAP</span><kbd>N</kbd></button>
          <button id="homeb" aria-label="Return to the village" aria-keyshortcuts="Home" title="Return to the village (Home)">${img("home")}</button>
          <button id="northb" aria-label="Face north" title="Face north">${img("needle")}</button>
        </nav>
        <div class="box" id="speed"></div><button class="box sq hide" id="worldb" aria-label="Sandbox world" title="The world: season, weather and troubles">${img("world")}</button><button class="box sq" id="roofb" title="Roofs off, to see who is at home (V)" aria-label="Roofs off">${img("roofs")}</button><button class="box sq" id="bookb" aria-label="The book" title="The book (B)">${img("book")}</button><button class="box sq" id="gearb" aria-label="Options" title="Settings (Esc)">${img("gear")}</button></div>`, "top")),
      (E.wishes = el("div", "", "", "wishes")), (E.side = el("div", "", "", "side")),
      (E.dock = el("div", "", `<div class="box" id="tip"></div><div class="box" id="bar"><div id="stars"></div><div id="tools"></div><button id="rest" class="hide" aria-label="More tools">›</button><div id="size"><button title="Bigger ( ] or shift + wheel )" aria-label="Bigger brush">+</button><div class="dot"><i></i></div><button title="Smaller ( [ )" aria-label="Smaller brush">−</button></div><button id="undo" class="off" title="Undo (Z)" aria-label="Undo">${img("undo")}<small>Z</small></button></div>`, "dock")),
      (E.lift = el("button", "box hide", "HOLD<br>TO LIFT", "liftup")), (E.lvl = el("div", "box hide", `<small>SHAPE</small>${[["wall", "wall"], ["floor", "floor"], ["walls", "4 walls"], ["roof", "roof"], ["free", "by hand"]].map(([s, n]) => `<button class="shape" data-s="${s}" title="What a drag makes (X)"><i class="${s}"></i>${n}</button>`).join("")}<small>HEIGHT</small><button data-dn aria-label="Lower" title="Work lower (C)">▼</button><span></span><button data-up aria-label="Higher" title="Work higher (SPACE)">▲</button>`, "lvl")), (E.carry = el("div", "box hide", "", "carry")), (E.banner = el("div", "", "", "banner")),
    );
    E.side.append((E.ahead = el("button", "box hide", `<span data-i></span><div><small>COMING</small><b></b></div><div class="when"><span data-t></span><span data-n></span></div>`, "ahead")), (E.gift = el("button", "box hide", `${img("gift")}<div><b>A present for you</b><span></span></div>`, "gift")), (E.askb = el("button", "box hide", `<i></i><div><small></small><b></b><span></span></div>`, "askb")), (E.toasts = el("div", "", "", "toasts")), (E.news = el("div", "", "", "news")));
    for (const id of ["town", "when", "speed", "tip", "stars", "tools", "rest", "size", "undo", "bookb", "gearb", "right", "roofb", "worldb", "nav", "mapb", "homeb", "northb"]) E[id] = root.querySelector("#" + id)!;
    this.tagF = el("div", "box tag hide"); E.over.append(this.tagF);
    E.mapb.onclick = () => this.map(E.mapb);
    E.homeb.onclick = () => { if (!h.hand.occupied) { h.hand.home(); play("click"); } };
    E.northb.onclick = () => { if (!h.hand.occupied) { h.hand.north(); play("click"); } };
    for (const [n, icon, label] of [[0, "pause", "Pause (P)"], [1, "play", "Normal speed"], [2, "fast", "Twice as fast"], [4, "faster", "Four times as fast"]] as const) {
      const b = el("button", "", img(icon));
      b.title = label; b.setAttribute("aria-label", label); b.dataset.n = String(n);
      b.onclick = () => {
        h.setSpeed(n === 2 && h.speed === 2 && this.root.clientWidth <= 460 ? 4 : n);
        play("click"); this.slowT = 0;
      };
      E.speed.append(b);
    }
    const [up, , dn] = [...E.size.children] as HTMLElement[];
    const adjust = (step: number) => {
      if (h.hand.cameraActive) h.hand.zoom(1.2 ** -step);
      else h.hand.setSize(h.hand.size + step);
      play("click");
    };
    up.onclick = () => adjust(1); dn.onclick = () => adjust(-1);
    E.ahead.onclick = () => this.look_();
    E.town.onclick = e => { if ((e.target as HTMLElement).closest("[data-c=people]")) { this.village(); return; } const b = (e.target as HTMLElement).closest<HTMLElement>("[data-w]"); if (b) this.first(b.dataset.w as Want); };
    h.hand.onPlaced = f => { if (!f) return; this.placed(); /* what has just been ordered is what is being talked about */ if (!h.hand.placing) { const s = h.v.sites.at(-1); if (s && !s.once) { this.site(s); this.passing = this.t + 8; } } };
    E.gift.onclick = () => this.gifts(); E.askb.onclick = () => this.asking();
    E.roofb.onclick = () => this.lid(); E.worldb.onclick = () => this.world();
    E.bookb.onclick = () => this.book(); E.gearb.onclick = () => this.options();
    root.querySelector("#bar")!.before(E.lvl); for (const b of E.lvl.querySelectorAll<HTMLElement>("[data-s]")) b.onclick = () => { if (h.hand.shape !== b.dataset.s) this.reshape(b.dataset.s as "free"); }; E.lvl.querySelector<HTMLElement>("[data-up]")!.onclick = () => h.hand.level(1); E.lvl.querySelector<HTMLElement>("[data-dn]")!.onclick = () => h.hand.level(-1);
    E.lift.onpointerdown = e => { e.preventDefault(); h.hand.keys.add("Space"); }; E.lift.onpointerup = E.lift.onpointercancel = E.lift.onpointerleave = () => h.hand.keys.delete("Space");
    addEventListener("keydown", e => {
      if (e.repeat || e.altKey || e.ctrlKey || e.metaKey || e.defaultPrevented) return;
      if (this.editor) {
        if (e.code === "Escape") this.closeEditor();
        else if (e.code === "KeyT") h.hand.blueprint?.rotate();
        return;
      }
      if (this.sheet) {
        if (e.code === "Escape" || this.sheet.id === "map" && e.code === "KeyN") this.shut();
        return;
      }
      if (!this.playing) return;
      if (e.code === "KeyJ") { this.blueprints(); return; }
      if (e.code === "KeyL") { this.pick("camera"); return; }
      if (e.code === "KeyN") { this.map(); return; }
      if (e.code === "Home") { e.preventDefault(); h.hand.home(); return; }
      if (e.code === "Escape") { if (h.hand.placing) this.stopPlacing(); else if (this.siteE) this.site(null); else if (this.workE) this.works(false); else if (this.bagE) this.bag(false); else if (h.hand.tool !== "hand") this.pick("hand"); else if (e.timeStamp - this.escAsk < 3500) { this.escAsk = -9999; this.options(); } else if (e.timeStamp - this.escAt > 900) { this.escAsk = e.timeStamp; this.said("<b>ESC</b> once more for the options.", 3.5); } this.escAt = e.timeStamp; return; }
      if (e.code === "KeyB") this.book(); else if (e.code === "KeyP") h.setSpeed(h.speed ? 0 : 1); else if (e.code === "BracketRight") h.hand.setSize(h.hand.size + 1); else if (e.code === "BracketLeft") h.hand.setSize(h.hand.size - 1);
      else if (e.code === "Tab") { e.preventDefault(); this.nextWish(); } else if (e.code === "KeyM") { const on = vol.sfx > 0 || vol.music > 0; h.settings.sfx = on ? 0 : 0.8; h.settings.music = on ? 0 : 0.6; h.applySettings(); }
      else if (/^Digit\d$/.test(e.code)) { const k = (+e.code[5] + 9) % 10, w = this.h.wishes, o = this.hoverTool; if (this.bagE && o && o !== "camera" && w.unlocked.has(w.bar[k])) { const was = w.bar[k], q = w.bar.indexOf(o); if (q >= 0) w.bar[q] = was; w.bar[k] = o; w.spare = w.spare.filter(t => t !== o); this.hoverTool = null; this.bag(true); play("tool"); } else if (w.unlocked.has(w.bar[k])) this.pick(w.bar[k]); }
      else if (e.code === "KeyZ") this.undo(); else if (e.code === "KeyG") this.bag(); else if (e.code === "KeyH") this.works(); else if (e.code === "KeyV") this.lid(); else if (e.code === "KeyX" && TOOL[h.hand.tool].how === "paint") this.reshape(); else if (e.code === "KeyT" && h.hand.placing) { h.hand.placing.turn++; play("click"); }
    });
    /* a button that has been clicked is done with: the next SPACE is for the valley */ addEventListener("click", e => { if (e.detail > 0 && e.target instanceof Element) { const b = e.target.closest("button"); if (b && !b.closest(".sheet")) b.blur(); } }, { capture: true });
    addEventListener("wheel", e => { const q = (e.target as HTMLElement).closest?.("#tools"); if (q) q.scrollLeft += e.deltaY; }, { passive: true });
    E.tools.onscroll = () => this.toolEdge();
    E.rest.onclick = () => {
      const t = E.tools, end = t.scrollWidth - t.clientWidth - t.scrollLeft <= 8;
      const view = t.getBoundingClientRect().right - this.lastPinnedTool().getBoundingClientRect().right;
      t.scrollTo({ left: end ? 0 : t.scrollLeft + Math.max(48, view - 48), behavior: h.hand.reduced ? "instant" : "smooth" });
    };
    h.hand.onTool = () => this.tools(); h.hand.onSite = q => this.site(q === this.siteS ? null : q); E.undo.onclick = () => this.undo();
  }
  private editor: ReturnType<typeof blueprintEditor> | null = null;
  private blueprintOpener: HTMLElement | null = null;
  mayChangeSave(event: Event) {
    // The drawing desk reports edits through host.changed(). Browsing layers
    // or turning the preview alone shouldn't copy the valley into storage.
    return !this.sheet || (event.type === "click" && this.sheet !== this.editor?.sheet);
  }
  private blueprints() {
    const h = this.h, hand = h.hand;
    if (this.sheet || !this.playing || hand.occupied || h.wishes.lost || this.E.game.classList.contains("hush")) return;
    // Only restore a focused control for keyboard navigation. Giving BUILD
    // focus after a click or J would steal the next Space from the brush.
    const opener = document.activeElement;
    this.blueprintOpener = opener instanceof HTMLElement && opener !== document.body ? opener : null;
    this.site(null); this.works(false); this.bag(false);
    if (hand.placing) this.stopPlacing();
    this.E.game.inert = this.E.over.inert = true;
    const edit = () => {
      this.endStamping();
      this.open(this.editor!.sheet); this.editor!.focus();
    };
    this.editor = blueprintEditor({
      plans: h.v.blueprints, unlocked: h.wishes.unlocked, temporary: h.temporary,
      changed: () => h.changed(), close: () => this.closeEditor(),
      place: plan => {
        hand.cancel();
        this.sheet!.remove(); this.sheet = null;
        hand.target = null; hand.el.classList.add("stamping");
        hand.blueprint = placeBlueprint(hand, plan, edit, () => this.closeEditor(), () => h.changed());
        this.root.append(hand.blueprint.panel);
        hand.blueprint.panel.querySelector("button")!.focus({ preventScroll: true });
        play("tool");
      },
    });
    edit();
  }
  private endStamping() {
    const hand = this.h.hand;
    hand.blueprint?.panel.remove(); hand.blueprint = null;
    hand.el.classList.remove("stamping");
  }
  private closeEditor() {
    this.endStamping();
    this.h.hand.cancel();
    this.editor?.dispose(); this.editor = null; this.sheet = null;
    this.E.game.inert = this.E.over.inert = false;
    this.tools();
    if (this.blueprintOpener) {
      const b = this.blueprintOpener.isConnected ? this.blueprintOpener : this.E.tools.querySelector<HTMLButtonElement>("[data-build]");
      b?.focus({ preventScroll: true }); this.blueprintOpener = null;
    }
    play("click");
  }
  private mapOpener: HTMLElement | null = null;
  private map(opener = document.activeElement) {
    if (this.sheet || !this.playing || this.h.hand.occupied) return;
    this.mapOpener = opener instanceof HTMLElement ? opener : null;
    const sheet = fieldMap(this.h.hand, () => this.shut());
    this.open(sheet);
    this.E.game.inert = this.E.over.inert = true;
    sheet.querySelector<HTMLButtonElement>(".chart")!.focus({ preventScroll: true });
    play("click");
  }
  private escAt = -9999; private escAsk = -9999; private passing = 0;
  /* everybody: this first */
  private first(k: Want) {
    const v = this.h.v, on = !v.wants.has(k); if (on) v.wants.add(k); else v.wants.delete(k); const l = [...v.wants]; play(on ? "tool" : "click"); for (const f of v.folk) if (on && f.mode === "ground" && !f.inside && !["eat", "warm", "burning"].includes(f.job) && Math.random() < 0.7) v.drop(f); this.slowT = 0; if (this.siteE?.classList.contains("village")) this.siteDraw();
    else this.said(l.length ? `<b>${l.length === 3 ? "Everything" : l.join(" and ").replace(/^./, c => c.toUpperCase())} first!</b> Most of them go for that now. ${k === "food" && on ? this.pantry() : ""} <span>${touchy ? "Tap" : "Click"} it again: as you were.</span>` : "<b>As you were.</b> <span>Everybody does what they think is needed.</span>", k === "food" && on ? 9 : 4);
  }
  /* the nearest bit of gold that shows, with an arrow over it. (none to be seen? then the nearest that does not, and an arrow over that) */
  private pin: { x: number; y: number; z: number; t: number } | null = null;
  private nugget() {
    const v = this.h.v, w = v.w, H = this.h.hand, [vx, vz] = v.land.village; let best = 1e9, p: [number, number, number] | null = null, shown = false;
    for (let z = 2; z < D - 2; z++) for (let x = 2; x < W - 2; x++) { const g = w.ground(x, z); for (let y = g; y > 2; y--) if (w.get(x, y, z) === M.GOLD) { if (v.siteAt(x, z, 1)) break; const open = y === g || [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => !w.get(x + a, y, z + b)), s = Math.hypot(x - vx, z - vz) + (open ? 0 : 400 + (g - y) * 12); if (s < best) { best = s; p = [x + 0.5, g + 1, z + 0.5]; shown = open; } break; } }
    this.site(null); if (!p) { this.said("There is no gold left in the ground. A METEOR brings some, and so does seeing off a trouble.", 6); return; }
    this.pin = { x: p[0], y: p[1] + 1, z: p[2], t: this.t + 40 }; H.show(p[0], p[1], p[2], 48, 0.8); H.sight = [p[0], p[1], p[2], 4]; this.pick("dig"); this.said(shown ? "<b>Gold</b>, under the arrow. DIG it out: it goes straight to the village." : "<b>Gold</b>, somewhere under the arrow. DIG straight down.", 6);
  }
  /* what is holding them up, and the button that does something about it */
  private cure(c: Cure) {
    const H = this.h.hand; if (c.t === "want") { if (!this.h.v.wants.has(c.k)) this.first(c.k); } else if (c.t === "go") { this.site(null); H.show(c.x, c.y + 2, c.z, 44, 0.85); this.pick("hand"); } else if (c.t === "gold") this.nugget(); else if (c.t === "people") this.village(true);
    else { this.site(null); H.placing = { kind: c.k, look: H.next, turn: 0 }; play("tool"); this.placeTip(); this.tools(); } this.slowT = 0;
  }
  private hire(f: Folk, id: Folk["trade"]) { const v = this.h.v, on = f.trade !== id; f.trade = on ? id : undefined; if (on) { v.say(f, "trade", true); v.note("traded", f.x, f.y, f.z, 1, f); this.h.wishes.act("trade", f.x, f.z); if (f.mode === "ground" && !f.stun && !f.burning) { v.drop(f); f.wait = 20; f.job = ""; } } play(on ? "tool" : "click"); }
  /* a box in the place where buildings are talked about */
  private panel(cls: string, html: string) { this.site(null); this.works(false); this.bag(false); const e = el("div", "box " + cls, html, "site"); this.siteE = e; this.root.querySelector("#dock")!.prepend(e); play("click"); this.E.tip.classList.add("hide"); e.querySelector<HTMLElement>("[data-x]")!.onclick = () => { this.site(null); play("click"); }; return e; }
  /* ---- everybody, what they are for, and what comes first ---- */
  village(open = !this.siteE?.classList.contains("village")) {
    if (!open) { this.site(null); return; } const v = this.h.v, X = `<button class="sq" data-x aria-label="Close">${img("close")}</button>`;
    const e = this.panel("village", `<header><div><b>Everybody</b><span data-s></span></div>${X}</header><div class="firsts"><i>Fetch this first:</i>${(["food", "wood", "stone"] as const).map(k => `<button data-w="${k}">${img(k)}<b>${k}</b><span data-n="${k}"></span></button>`).join("")}<span data-why></span></div><div class="woes"></div><div class="roll"></div><p data-p></p>`), roll = e.querySelector<HTMLElement>(".roll")!, about = e.querySelector<HTMLElement>("[data-p]")!;
    const idle = "Everybody does what is needed. With a trade they stick to it, and are quicker at it."; let key = ""; set(about, idle); for (const b of e.querySelectorAll<HTMLElement>("[data-w]")) b.onclick = () => this.first(b.dataset.w as Want);
    const draw = () => {
      if (this.siteE !== e) return; const l = v.folk.filter(f => !f.dead).sort((a, b) => (a.kid ? 1 : 0) - (b.kid ? 1 : 0) || a.id - b.id), k = l.map(f => f.id + (f.kid ? "k" : "")).join(), bed = l.filter(f => !f.home && !f.kid).length, none = l.filter(f => !f.trade && !f.kid).length;
      set(e.querySelector("[data-s]")!, `${l.length} people, ${v.beds} beds${bed ? ` · ${bed} sleep${bed === 1 ? "s" : ""} outside: BUILD a house` : " · nobody sleeps outside"} · ${none} without a trade`);
      for (const b of e.querySelectorAll<HTMLElement>("[data-w]")) b.classList.toggle("on", v.wants.has(b.dataset.w as Want)); for (const q of ["food", "wood", "stone"] as const) set(e.querySelector(`[data-n=${q}]`)!, String(v.stock[q]));
      { const need = { wood: 0, stone: 0 }; for (const s of v.sites) if (!s.done) { const n = v.left(s); need.wood += n.wood; need.stone += n.stone; } const w = Math.max(0, need.wood - v.stock.wood), t = Math.max(0, need.stone - v.stock.stone); set(e.querySelector("[data-why]")!, w || t ? `The building sites are ${[w ? w + " wood" : "", t ? t + " stone" : ""].filter(Boolean).join(" and ")} short.` : v.season === "autumn" ? "Winter eats wood: the fire burns about 36 of it." : ""); }
      { const W = woes(v), q = e.querySelector<HTMLElement>(".woes")!, h = W.slice(0, 3).map((o, n) => `<div class="help">${img(o.icon)}<span><b>${esc(o.say)}.</b> ${esc(o.more)}</span>${o.cure && !(o.cure.t === "people") ? `<button class="btn" data-cure="${n}">${o.btn}</button>` : ""}</div>`).join(""); set(q, h); for (const b of q.querySelectorAll<HTMLElement>("[data-cure]")) b.onclick = () => this.cure(W[+b.dataset.cure!].cure!); }
      if (k !== key) { key = k; roll.innerHTML = l.map(f => `<div class="one" data-f="${f.id}"><button class="go"><b>${esc(f.name + (f.title ? " " + f.title : ""))}</b><span></span></button>${f.kid ? `<i>too small for a job</i>` : `<div>${TRADES.map(t => `<button data-t="${t.id}" title="${t.name}: ${t.text}" aria-label="${f.name}: ${t.name}">${img(t.icon)}</button>`).join("")}</div>`}</div>`).join("");
        for (const r of roll.querySelectorAll<HTMLElement>("[data-f]")) { const f = l.find(q => q.id === +r.dataset.f!)!; r.querySelector<HTMLElement>(".go")!.onclick = () => { this.h.hand.show(f.x, f.y + 2, f.z, 42, 0.6); this.h.hand.follow = f.id; play("click"); }; for (const b of r.querySelectorAll<HTMLElement>("[data-t]")) { const t = TRADES.find(q => q.id === b.dataset.t)!, say = () => set(about, `<b>${t.name}</b>: ${t.text} <span>${v.folk.filter(q => q.trade === t.id).length || "None"} so far.</span>`); b.onclick = () => { this.hire(f, t.id); say(); draw(); }; b.onpointerenter = say; b.onpointerleave = () => { if (!touchy) set(about, idle); }; } } }
      for (const r of roll.querySelectorAll<HTMLElement>("[data-f]")) { const f = l.find(q => q.id === +r.dataset.f!); if (!f) continue; set(r.querySelector(".go span")!, esc(f.doing || "having a think")); for (const b of r.querySelectorAll<HTMLElement>("[data-t]")) { b.classList.toggle("on", b.dataset.t === f.trade); b.classList.toggle("wanted", b.dataset.t === "singer" && f.trade !== "singer" && this.h.wishes.open.some(o => o.folks && !o.done) && v.folk.filter(q => q.trade === "singer").length < 3); } }
    };
    draw(); this.siteDraw = draw;
  }
  /* ---- what is on its way, and what would help ---- */
  ahead = -1;
  private look_(open = !this.siteE?.classList.contains("ahead")) {
    if (!open) { this.site(null); play("click"); return; } const w = this.h.wishes, c0 = w.coming(); if (!c0) return; const C = COMING[c0.kind];
    const e = this.panel("ahead", `<header><span>${img(C.icon)}</span><div><b>${C.name}</b><span>${C.say}</span></div><button class="sq" data-x aria-label="Close">${img("close")}</button></header><div class="helps"></div><footer><span data-s></span><button class="btn hide" data-go>Let it come now <i>+1${img("star")}</i></button></footer>`); this.ahead = c0.kind; const list = e.querySelector<HTMLElement>(".helps")!;
    const draw = () => {
      if (this.siteE !== e) return; const c = w.coming(); if (!c || c.kind !== c0.kind) { this.site(null); return; } const l = w.helps(c.kind), n = l.filter(q => q.ok).length;
      set(list, l.map((q, k) => `<button class="help ${q.ok ? "ok" : ""}" data-h="${k}">${img(q.icon)}<span>${esc(q.text)}</span><em>${q.ok ? "✓" : q.go ? "see to it" : ""}</em></button>`).join("")); for (const b of list.querySelectorAll<HTMLElement>("[data-h]")) b.onclick = () => { const g = l[+b.dataset.h!].go; if (!g || l[+b.dataset.h!].ok) return; if (g === "hand") { const G = this.h.v.goat; this.site(null); this.pick("hand"); this.h.hand.show(G.x, G.y + 2, G.z, 60, 0.7); } else if (g === "works") this.works(true); else if (g === "people") this.village(true); else if (w.unlocked.has(g)) { /* and the eye goes where it is wanted */ const v = this.h.v, H = v.hearth(), L = w.line(c0.kind); this.pick(g); const G = L?.gaps ?? [], n = G.length || 1, X = G.reduce((a, q) => a + q[0], 0) / n, Z = G.reduce((a, q) => a + q[2], 0) / n; if (c0.kind === 7 || !G.length) this.h.hand.show(H.x + 3.5, H.y + 2, H.z + 3.5, c0.kind === 7 ? 50 : 84, 0.75); else this.h.hand.show(X, G[0][1] + 1, Z, 66, 0.75); } else { const u = UNLOCKS.find(q => q[0] === g); this.said(`<b>${TOOL[g].name}</b> comes with ${u ? u[1] : "more"} stars.`, 4); play("no"); } };
      set(e.querySelector("[data-s]")!, n > 1 ? "<b>Ready.</b> That is worth a star when it is over." : `Two of these in place are worth a star, and an easier time of it.${(q => q.length ? ` Another year there might be ${q.join(" or ")}: somebody has to think of it first.` : "")(later(this.h.v, c.kind, w.line(c.kind)))}`); e.querySelector("[data-go]")!.classList.toggle("hide", !c.can);
    };
    e.querySelector<HTMLElement>("[data-go]")!.onclick = () => { if (w.bring()) this.site(null); else play("no"); }; draw(); this.siteDraw = draw;
  }
  private undo() { if (this.h.hand.undo()) this.tools(); }
  /* ---- a building, and what can be done about it ---- */
  /* the world holds its breath while somebody is reading */
  get reading() { return !!(this.editor || this.bagE || this.workE || this.siteE && (this.siteE.classList.contains("village") || this.siteE.classList.contains("ahead"))); }
  private siteE: HTMLElement | null = null; private siteS: Site | null = null;
  /* how a building is getting on, and if it is not, why not */
  private counted = new Map<number, { t: number; n: ReturnType<Valley["left"]> }>();
  private state(s: Site) {
    const v = this.h.v, k = s.built / s.cells.length; let c = this.counted.get(s.id); if (!c || Math.abs(v.tick - c.t) > 15) { if (this.counted.size > 60) this.counted.clear(); c = { t: v.tick, n: v.left(s) }; this.counted.set(s.id, c); }
    const n = c.n, short = (["wood", "stone", "gold"] as const).filter(q => n[q] > v.stock[q]), out = (["wood", "stone", "gold"] as const).filter(q => n[q] > 0 && !v.stock[q]), pc = Math.min(99, Math.floor(k * 100)), whole = s.done && k > 0.97;
    const how = waits(v, s) ? `waiting for a golden feather: ${v.feathers} of 4` : whole ? "in good order" : s.ruin ? `a ruin, ${pc}% rebuilt` : s.once ? `damaged, ${pc}% standing` : pc < 1 ? "marked out" : `being built, ${pc}%`;
    const who = whole || waits(v, s) ? "" : s.workers ? `${s.workers} at work on it` : s.why && s.fails > 3 ? s.why.s : v.sad ? "they have not the heart for it" : this.h.wishes.open.some(o => o.trouble && !o.verdict) ? "they have other worries just now" : v.hour > 0.86 || v.hour < 0.2 ? "everybody is in bed" : out.length ? `out of ${out.join(" and ")}: somebody is off to fetch some` : "somebody will be along in a moment";
    return { what: who ? `${how} · ${who}` : how, short: whole ? [] : short, need: n, whole, stuck: !whole && !s.workers && s.fails > 3 ? s.why : undefined };
  }
  private site(s: Site | null) {
    this.siteE?.remove(); this.siteE = null; this.siteS = s; this.folkS = null; this.ahead = -1; this.passing = 0; if (!s) return; this.works(false); this.bag(false); const v = this.h.v, e = el("div", "box", "", "site"); this.siteE = e; this.root.querySelector("#dock")!.prepend(e); play("click");
    /* built once; after that only the words change, so that a button stays under the finger that is pressing it */
    e.innerHTML = `<span data-i></span><div><b></b><span data-s></span><span class="cost" data-c></span></div><div class="acts"><button class="btn hide" data-y>Show me where</button><button class="btn" data-m></button><button class="btn" data-p>Take it down</button><button class="sq" data-x aria-label="Close">${img("close")}</button></div>`;
    const Q = (k: string) => e.querySelector<HTMLElement>(k)!, m = Q("[data-m]"), p = Q("[data-p]"), y = Q("[data-y]"); let sure = 0; y.onclick = () => { if (s.why) this.h.hand.show(s.why.x, s.why.y + 2, s.why.z, 46, 0.75); play("click"); };
    const draw = () => {
      if (this.siteS !== s) return; if (!v.sites.includes(s)) { this.site(null); return; } const q = this.state(s), who = v.folk.filter(f => f.home === s).map(f => f.name[0] + f.name.slice(1).toLowerCase());
      set(Q("[data-i]"), img(WORKS.find(k => k.kind === s.kind)?.icon ?? "home")); set(Q("b"), esc(s.name)); set(Q("[data-s]"), `${q.what}${who.length ? ` · ${esc(who.join(" and "))} live${who.length > 1 ? "" : "s"} here` : s.beds && s.once ? " · empty beds" : ""}`);
      set(Q("[data-c]"), q.whole ? "" : `still wants ${(["wood", "stone", "gold"] as const).filter(k => q.need[k]).map(k => `<i class="${q.short.includes(k) ? "short" : ""}">${img(k)}${q.need[k]}</i>`).join("") || "a little work"}`);
      y.classList.toggle("hide", !q.stuck); m.classList.toggle("hide", q.whole); m.classList.toggle("gold", !!s.urgent); set(m, s.urgent ? "This comes first" : "Do this first"); if (sure && performance.now() - sure > 4000) { sure = 0; p.classList.remove("sure"); p.textContent = "Take it down"; }
    };
    m.onclick = () => { play(v.mend(s) ? "tool" : "click"); draw(); }; Q("[data-x]").onclick = () => { this.site(null); play("click"); };
    p.onclick = () => { if (!s.once && s.built < s.cells.length * 0.2 || sure) { v.pull(s); this.site(null); play("dig"); return; } sure = performance.now(); p.classList.add("sure"); p.textContent = "Half comes back. Sure?"; play("no"); };
    draw(); this.siteDraw = draw;
  }
  /* ---- a look inside ---- */
  roofs = false; private lid() { this.roofs = !this.roofs; this.E.roofb.classList.toggle("on", this.roofs); play(this.roofs ? "tool" : "click"); this.said(this.roofs ? "<b>Roofs and leaves off.</b> Now you can see who is at home. <span>V, or the same button, puts them back.</span>" : "<b>Roofs back on.</b>", 3.5); }
  /* the one house that is being talked about, or that whoever we are following has gone into */
  looking(): Site | null { if (this.siteS?.beds) return this.siteS; const h = this.h.hand, f = h.follow ? this.h.v.folk.find(q => q.id === h.follow) : null; return f && f.inside && f.home || null; }
  /* ---- the sandbox: what sort of day it is ---- */
  private world(open = !this.siteE?.classList.contains("world")) {
    this.site(null); if (!open) return; this.works(false); this.bag(false); const v = this.h.v, w = this.h.wishes, e = el("div", "box world", "", "site"); this.siteE = e; this.root.querySelector("#dock")!.prepend(e); play("click"); this.E.tip.classList.add("hide");
    const row = (n: string, l: [string, string, string][]) => `<div class="row"><b>${n}</b><div>${l.map(([k, i, t]) => `<button data-w="${k}">${img(i)}<span>${t}</span></button>`).join("")}</div></div>`;
    e.innerHTML = `<header><div><b>What sort of day is it?</b><span>it is your sandbox. have what you like</span></div><button class="sq" data-x aria-label="Close">${img("close")}</button></header>${row("Season", [["s0", "sun", "summer"], ["s1", "leaf", "autumn"], ["s2", "flake", "winter"], ["s3", "blossom", "spring"]])}${row("Time", [["t0.26", "sun", "morning"], ["t0.5", "sun", "noon"], ["t0.79", "sun", "sunset"], ["t0.92", "star", "night"]])}${row("Weather", [["w", "sun", "clear it up"], ["wrain", "rain", "rain"], ["wsnow", "snow", "snow"], ["wstorm", "lightning", "storm"]])}${row("People", [["p1", "people", "one more"], ["p5", "people", "five more"], ["pjoy", "heart", "cheer up"], ["pfood", "food", "a feast"]])}${row("Trouble", [["k0", "meteor", "falling stars"], ["k1", "duck", "a very large duck"], ["k2", "lightning", "storm"], ["k3", "lava", "volcano"], ["k4", "feather", "geese"], ["k5", "match", "grass fire"], ["k6", "star", "ghosts"], ["k7", "flake", "hard frost"], ["k8", "snow", "snowed in"], ["k9", "snow", "snowballs"]])}`;
    e.querySelector<HTMLElement>("[data-x]")!.onclick = () => { this.site(null); play("click"); };
    for (const b of e.querySelectorAll<HTMLElement>("[data-w]")) b.onclick = () => { const q = b.dataset.w!, k = q[0], a = q.slice(1), [vx, vz] = v.land.village, Y = Math.floor(v.year / YEAR) * YEAR; play("tool");
      if (k === "s") { v.year = Y + Math.round((YEAR * [1, 6.3, 9, 12][+a]) / 14); v.freeze = false; } else if (k === "t") v.clock = Math.floor(v.clock / DAY) * DAY + Math.round(DAY * +a); else if (k === "w") { v.clouds = []; if (a) { v.cloud(vx - 6, vz - 4, a as "rain", TPS * 45); if (a === "storm") v.clouds.at(-1)!.y = 47; } }
      else if (k === "p") { if (a === "joy") for (const f of v.folk) { f.joy = 100; f.hp = 100; } else if (a === "food") v.stock.food += 60; else for (let n = 0; n < +a; n++) { const f = v.addFolk(vx + (Math.random() - 0.5) * 24, vz + (Math.random() - 0.5) * 20, 80 + n * 3); f.chute = 1; f.vy = -0.2; v.say(f, "spawn", true); } }
      else if (w.summon(+a)) this.site(null); else { this.said("<b>Not now.</b> One trouble at a time, and some of them want houses to pick on.", 4); play("no"); } this.slowT = 0; };
  }
  /* where the food goes, and what would help */
  private pantry() {
    const v = this.h.v, l = v.larder, f = v.count("farm"), n = v.folk.length, ate = Math.round(l.eaten), got = Math.round(l.made), farms = Math.max(1, Math.ceil(n / 6)), up = v.sites.filter(s => s.kind === "farm" && s.once).length;
    const say = v.winter > 0.4 ? `Nothing grows in winter: they live on what is in the pantry${v.ideas.has("fishing") ? ", and on fish" : ""}. Parcels and presents help` : !v.ideas.has("farming") && !f ? "They live on berries. SEEDS, thrown about, make more bushes, and give somebody the idea of farming" : up < farms ? `${n} people want about ${farms} wheat fields. There ${up === 1 ? "is 1" : "are " + up}. BUILD more` : !v.ideas.has("milling") ? "Enough fields. Water them with RAIN, and give somebody the FARMER's hat" : !v.count("mill") ? "Enough fields. A WINDMILL makes twice the bread of the same wheat" : !v.folk.some(q => q.trade === "farmer") ? "Enough fields, but nobody whose job they are. Click somebody, and make them a FARMER" : "It is as good as it gets. RAIN on the fields makes wheat grow faster";
    return `<b>Food: ${v.stock.food}.</b> ${ate > 3 ? `In a day they eat about ${ate} and bring in ${got}. ` : ""}<span>${say}.</span>`;
  }
  private siteDraw: () => void = () => {};
  /* ---- a person, and what they might be ---- */
  private folkS: Folk | null = null;
  private person(f: Folk) {
    const v = this.h.v; if (f.dead || !v.folk.includes(f)) return; if (this.folkS === f && this.siteE) { this.site(null); return; } this.site(null); this.works(false); this.bag(false); this.folkS = f;
    const e = el("div", "box person", "", "site"); this.siteE = e; this.root.querySelector("#dock")!.prepend(e); play("click"); this.E.tip.classList.add("hide");
    e.innerHTML = `<header><div><b>${esc(f.name + (f.title ? " " + f.title : ""))}</b><span data-s></span></div><div class="acts"><button class="btn" data-all>Everybody</button><button class="btn" data-f>Follow</button><button class="sq" data-x aria-label="Close">${img("close")}</button></div></header>${f.kid ? `<p>Too small for a job. Their job is ducks.</p>` : `<div class="trades">${TRADES.map(t => `<button data-t="${t.id}">${img(t.icon)}<b>${t.name}</b></button>`).join("")}</div><p data-p></p>`}`;
    const Q = (k: string) => e.querySelector<HTMLElement>(k), about = (id?: string) => { const t = TRADES.find(q => q.id === id), n = t ? v.folk.filter(q => q.trade === t.id).length : 0, p = Q("[data-p]"); if (p) set(p, t ? `<b>${t.name}</b>: ${t.text} <span>${n ? `${n} of them so far.` : "Nobody does that yet."}${f.trade === t.id ? " " + this.feats(f) : ""}</span>` : `What should ${f.name} do all day? Without a trade they help wherever they are needed. <span>${this.feats(f)}</span>`); };
    const draw = () => { if (this.folkS !== f) return; if (f.dead || !v.folk.includes(f)) { this.site(null); return; } set(Q("[data-s]")!, `${esc(f.doing || "having a think")}${this.about(f) ? " · " + esc(this.about(f)) : ""}`); for (const b of e.querySelectorAll<HTMLElement>("[data-t]")) b.setAttribute("aria-pressed", String(b.classList.toggle("on", b.dataset.t === f.trade))); };
    for (const b of e.querySelectorAll<HTMLElement>("[data-t]")) { const id = b.dataset.t as Folk["trade"]; b.onclick = () => { this.hire(f, id); about(f.trade); draw(); }; b.onpointerenter = () => about(id); b.onpointerleave = () => about(f.trade); }
    Q("[data-all]")!.onclick = () => this.village(true); Q("[data-f]")!.onclick = () => { this.h.hand.show(f.x, f.y + 2, f.z, 42, 0.6); this.h.hand.follow = f.id; play("click"); }; Q("[data-x]")!.onclick = () => { this.site(null); play("click"); };
    about(f.trade); draw(); this.siteDraw = draw;
  }
  pick(id: ActiveTool) {
    const { hand, wishes: w } = this.h;
    if (hand.occupied) return;
    this.site(null);
    hand.placing = null; hand.tool = id; play("click");
    if (id !== "camera") {
      w.fresh.delete(id);
      if (id !== "hand" && !w.bar.includes(id) && !w.spare.includes(id)) { w.spare.push(id); if (w.spare.length > 3) w.spare.shift(); }
    }
    this.hoverTool = null; this.works(false); this.bag(false); this.tip();
  }
  reset() { for (const m of [this.says, this.marks, this.cards]) { for (const e of m.values()) e.remove(); m.clear(); } this.E.news.innerHTML = ""; this.E.toasts.innerHTML = ""; this.toastQ = []; this.toastN = 0; this.pin = null; this.newsAt = this.h.v.news.length; this.lastNews = this.h.v.news.at(-1); this.ails.clear(); this.freshT.clear(); this.focus = null; this.newInBook = 0; this.E.banner.innerHTML = ""; this.works(false); this.bag(false); this.site(null); this.tip(); }

  tools() {
    const w = this.h.wishes, g: string[] = [], on = this.h.hand.tool, want = new Set(w.open.filter(q => !q.done && q.tool && (q.trouble || q.id === this.focus || w.open.length < 2)).map(q => q.tool));
    const newest = [...w.fresh].at(-1);
    const cell = (id: ActiveTool, key: string) => {
      const selected = id === on && !this.workE && !this.h.hand.placing;
      const tool = TOOL[id], classes = [selected && "on", newest === id && "fresh", id !== "camera" && want.has(id) && id !== on && "want"].filter(Boolean);
      const label = id === "camera" || id === "hand" ? `<small>${tool.name.toUpperCase()}</small>` : "";
      return `<button class="tool ${classes.join(" ")}" data-t="${id}" aria-pressed="${selected}" aria-label="${tool.name}" title="${tool.name}"${key ? ` aria-keyshortcuts="${key}"` : ""}>${key ? `<span class="key">${key}</span>` : ""}${img(tool.icon)}${label}</button>`;
    };
    // Both stay within reach even if Hand's number was given to another tool.
    const handSlot = w.bar.indexOf("hand");
    g.push(cell("camera", "L"), cell("hand", handSlot < 0 ? "" : String((handSlot + 1) % 10)));
    if (!w.sandbox || w.stars >= 0) g.push(`<button class="tool build ${this.workE || this.h.hand.placing ? "on" : ""} ${this.newWork ? "fresh" : ""} ${(this.h.v.asking && w.granted.includes("plot") || w.open.some(q => /^(plot|market|hall|mill|tower1|duck1|baths1|light1|rocket1)$/.test(q.id) && !q.done && q.have < 1)) && !this.workE && !this.h.hand.placing ? "want" : ""}" data-build aria-pressed="${!!this.workE || !!this.h.hand.placing}" aria-label="Build" title="Tell them what to build (H)"><span class="key">H</span>${img("build")}<small>BUILD</small></button>`);
    w.bar.forEach((id, k) => {
      if (id === "hand") return;
      const key = String((k + 1) % 10);
      if (w.unlocked.has(id)) { g.push(cell(id, key)); return; }
      const stars = UNLOCKS.find(u => u[0] === id)![1];
      g.push(`<button class="tool lock" data-l="${id}" aria-label="${TOOL[id].name}, locked, ${stars} stars"><span class="key">${key}</span>${img("lock")}<small>★${stars}</small></button>`);
    });
    const more = TOOLS.filter(t => w.unlocked.has(t.id) && !w.bar.includes(t.id));
    w.spare = w.spare.filter(id => id !== "hand" && !w.bar.includes(id));
    if (more.length) { g.push(`<div class="sep"></div>`); for (const id of w.spare) g.push(cell(id, "")); const nw = more.filter(t => w.fresh.has(t.id)).length, wb = more.some(t => want.has(t.id) && !w.spare.includes(t.id)); g.push(`<button class="tool bag ${this.bagE ? "on" : ""} ${wb ? "want" : ""}" data-bag aria-expanded="${!!this.bagE}" aria-label="All the other tools" title="All the other tools (G)"><span class="key">G</span>${img("bag")}<small>${more.length}</small>${nw ? `<em>${nw > 1 ? "NEW" : 1}</em>` : ""}</button>`); }
    const T = this.E.tools, html = g.join("");
    if ((T as unknown as { _h?: string })._h !== html) {
      set(T, html); this.wire(T);
      const bag = T.querySelector<HTMLElement>("[data-bag]");
      if (bag) bag.onclick = () => { this.works(false); this.bag(); };
      T.querySelector<HTMLElement>("[data-build]")!.onclick = () => this.works();
    }
    const how = TOOL[on].how, camera = this.h.hand.cameraActive, size = this.E.size;
    this.h.hand.el.classList.toggle("camera", camera && !this.workE);
    if (camera !== size.classList.contains("zoom")) {
      size.classList.toggle("zoom", camera);
      const [up, , dn] = [...size.children] as HTMLElement[];
      up.setAttribute("aria-label", camera ? "Zoom in" : "Bigger brush");
      dn.setAttribute("aria-label", camera ? "Zoom out" : "Smaller brush");
      up.title = camera ? "Zoom in (+)" : "Bigger ( ] or shift + wheel )";
      dn.title = camera ? "Zoom out (−)" : "Smaller ( [ )";
    }
    size.classList.toggle("idle", !camera && !["paint", "dig", "skin", "pour"].includes(how));
    const canUndo = this.h.hand.undoStamp || (this.h.hand.undos > 0 && ["paint", "dig", "skin"].includes(how));
    (this.E.undo as HTMLButtonElement).disabled = this.E.undo.classList.toggle("off", !canUndo);
    this.E.rest.classList.toggle("hide", T.scrollWidth <= T.clientWidth + this.E.rest.offsetWidth + 1);
    // Re-check the selection when a brush or undo button takes up space,
    // but let someone scrolling the strip look past the selected tool.
    const shown = [on, T.clientWidth, w.bar, w.spare, !!this.bagE, !!this.workE, !!this.h.hand.placing].join(":");
    if (this.shownTool !== shown && T.clientWidth) {
      this.shownTool = shown;
      const selected = T.querySelector<HTMLElement>(".tool.on");
      if (T.scrollWidth > T.clientWidth && selected && getComputedStyle(selected).position !== "sticky") {
        const area = T.getBoundingClientRect(), item = selected.getBoundingClientRect(), left = this.lastPinnedTool().getBoundingClientRect().right + 5;
        if (item.left < left || item.right > area.right - 8) T.scrollLeft += item.left - left - Math.max(0, area.right - left - item.width - 6) / 2;
      }
    }
    this.toolEdge();
    const s = 4 + this.h.hand.size * 2.2; const d = this.E.size.querySelector("i")!; d.style.width = d.style.height = s + "px";
    /* the buttons stay where they are: whatever is added is added on the right */
    { const B = this.root.querySelector<HTMLElement>("#bar")!, wide = this.root.clientWidth > 900, add = w.spare.length * ((T.querySelector<HTMLElement>(".tool")?.offsetWidth ?? 54) + 4), m = wide ? Math.max(0, Math.min(add, this.root.clientWidth - 24 - B.offsetWidth)) : 0; B.style.marginLeft = m + "px"; }
  }
  private lastPinnedTool() {
    const tools = this.E.tools, build = tools.querySelector("[data-build]")!;
    return getComputedStyle(build).position === "sticky" ? build : tools.querySelector("[data-t=hand]")!;
  }
  private toolEdge() {
    const t = this.E.tools, more = t.scrollWidth - t.clientWidth - t.scrollLeft > 8;
    t.classList.toggle("more", more);
    set(this.E.rest, more ? "›" : "‹");
    this.E.rest.setAttribute("aria-label", more ? "More tools" : "First tools");
  }
  private wire(T: HTMLElement) {
    for (const b of T.querySelectorAll<HTMLElement>("[data-t]")) { const id = b.dataset.t as ActiveTool; b.onclick = () => this.pick(id); b.onpointerenter = e => { if (e.pointerType === "mouse") { this.hoverTool = id; this.tip(); } }; b.onfocus = () => { this.hoverTool = id; this.tip(); }; b.onblur = b.onpointerleave = () => { this.hoverTool = null; this.tipT = 0; }; }
    for (const b of T.querySelectorAll<HTMLElement>("[data-l]")) { const id = b.dataset.l as ToolId; const f = () => this.said(`<b>${TOOL[id].name}</b>: ${TOOL[id].text} <span>★ ${UNLOCKS.find(u => u[0] === id)![1]} stars. Wishes and discoveries earn them.</span>`, 5); b.onclick = () => { f(); play("no"); }; b.onpointerenter = f; b.onpointerleave = () => { this.tipT = 0; }; }
  }
  /* ---- orders ---- */
  private workE: HTMLElement | null = null; private newWork = false; private shownTool = "";
  private price(k: SiteKind) { const p = plans.of(k, this.h.hand.next), s = this.h.v.stock, c = (i: string, n: number, have: number) => n ? `<i class="${have < n ? "short" : ""}">${img(i)}${n}</i>` : ""; return c("wood", p.wood, s.wood) + c("stone", p.stone, s.stone) + c("gold", p.gold, s.gold); }
  /* in so many words */
  private lack(k: SiteKind) { const p = plans.of(k, this.h.hand.next), s = this.h.v.stock, l = (["wood", "stone", "gold"] as const).filter(q => p[q] > s[q]).map(q => `${p[q] - s[q]} ${q}`); return l.length ? `<small class="lack">${l.join(", ")} short</small>` : `<small class="has">✓ all there</small>`; }
  works(open = !this.workE) {
    if (open && !this.workE && plans.of("house", this.h.hand.next).stone > Math.max(6, this.h.v.stock.stone)) this.h.hand.another();
    this.workE?.remove(); this.workE = null; if (open) {
      this.bagE?.remove(); this.bagE = null; this.siteE?.remove(); this.siteE = this.siteS = null; this.E.tip.classList.add("hide"); this.newWork = false; this.h.hand.placing = null; const v = this.h.v, e = el("div", "box", "", "works"); this.workE = e;
      set(e, `<header><b>What shall they build?</b><span>they fetch what is missing by themselves · ${touchy ? "tap" : "click"} a building with the HAND to mend it first, or take it down</span></header><div class="list">${WORKS.map(q => { const ok = (!q.idea || v.ideas.has(q.idea)) && (!q.pop || v.folk.length >= q.pop || v.count(q.kind) > 0) || this.h.wishes.sandbox, one = (q.kind === "mill" || q.kind === "hall" || q.kind === "market" || q.kind === "tower" || q.kind === "duck" || q.kind === "baths" || q.kind === "light" || q.kind === "rocket") && v.count(q.kind) > 0, n = v.sites.filter(s => s.kind === q.kind && s.once).length; return ok && !one ? `<button class="work ${this.lack(q.kind).includes("lack") ? "poor" : ""}" data-k="${q.kind}">${img(q.icon)}<b>${q.name}${n ? ` <em>${n}</em>` : ""}</b><span>${q.text}</span><div class="cost">${this.price(q.kind)}</div>${this.lack(q.kind)}</button>` : `<div class="work no">${img(one ? q.icon : "lock")}<b>${one ? q.name : "?"}</b><span>${one ? `One is enough. <button class="btn" data-go="${q.kind}">Show me</button>` : q.pop && v.folk.length < q.pop ? `Not worth it for ${v.folk.length} people. Come back at ${q.pop}.` : "Nobody has had the idea: " + IDEAS.find(i => i.id === q.idea)!.hint + "."}</span></div>`; }).join("")}</div>`); { /* the next three things nobody has thought of. the rest can wait */ const no = [...e.querySelectorAll(".work.no")].filter(q => q.querySelector("b")!.textContent === "?"); no.slice(3).forEach(q => q.remove()); if (no.length > 3) e.querySelector(".list")!.insertAdjacentHTML("beforeend", `<div class="work no more"><b>and ${no.length - 3} more</b><span>one idea leads to another. The book (B) has all the hints.</span></div>`); }
      const plansButton = el("button", "open-plans", `${img("blueprint")}Blueprints${touchy ? "" : "<kbd>J</kbd>"}`);
      plansButton.setAttribute("aria-label", "Blueprints"); plansButton.setAttribute("aria-keyshortcuts", "J");
      plansButton.onclick = () => this.blueprints();
      e.querySelector("header")!.append(plansButton);
      this.E.dock.prepend(e); play("click");
      for (const b of e.querySelectorAll<HTMLElement>("[data-go]")) b.onclick = () => { const s = v.sites.find(q => q.kind === b.dataset.go); if (!s) return; this.works(false); this.h.hand.show(s.x + s.w / 2, s.y + 5, s.z + s.d / 2, 58, 0.65); this.site(s); };
      for (const b of e.querySelectorAll<HTMLElement>("[data-k]")) b.onclick = () => { this.h.hand.placing = { kind: b.dataset.k as SiteKind, look: this.h.hand.next, turn: 0 }; this.works(false); play("tool"); this.placeTip(); };
    }
    this.tools();
  }
  welcome(name: string) { const [a, b] = name.split(", "); if (a) this.banner(a, `${b ? "the valley " + b + " · " : ""}${this.h.wishes.sandbox ? "it is all yours" : "five people, one house, and a campfire nobody has lit"}`, "ok", 0, 5200); }
  private placeTip() { const q = WORKS.find(k => k.kind === this.h.hand.placing!.kind)!; set(this.E.tip, `<b>${q.name}</b> <span class="cost">${this.price(q.kind)}</span><br>${touchy ? "touch the ground, slide it about, and let go to build it there. It finds the nearest good spot by itself." : "click where it should go. It finds the nearest good spot by itself. <span>T turns it · SHIFT places several · ESC never mind</span>"}`); this.E.tip.classList.remove("hide"); this.tipT = 999; }
  private stopPlacing() { this.h.hand.placing = null; play("click"); this.tipT = 0; this.tools(); }
  private placed() { if (!this.h.hand.placing) this.tipT = 0; this.tools(); }
  /* once in a while something deserves to be said in large letters */
  private banner(big: string, small: string, cls = "", stars = 0, ms = 3600, more = "") {
    const B = this.E.banner; B.innerHTML = `<div class="${cls}"><b>${esc(big)}</b><span>${esc(small)}</span>${stars ? `<p>${Array(stars).fill(img("star")).join("")}</p>` : ""}${more ? `<em>${esc(more)}</em>` : ""}</div>`; const e = B.firstElementChild!;
    e.animate([{ transform: "scale(.4)", opacity: 0 }, { transform: "scale(1.08)", opacity: 1, offset: 0.07 }, { transform: "scale(1)", offset: 0.12 }, { transform: "scale(1)", opacity: 1, offset: 0.88 }, { transform: "translateY(-24px)", opacity: 0 }], { duration: ms }).onfinish = () => e.remove();
  }
  /* everything else there is, by kind, and what is still to come */
  private bagE: HTMLElement | null = null;
  bag(open = !this.bagE) {
    this.bagE?.remove(); this.bagE = null; this.hoverTool = null; if (this.tipT > 900 && !this.h.hand.placing) this.tipT = 0; if (open) {
      this.workE?.remove(); this.workE = null; this.siteE?.remove(); this.siteE = this.siteS = null;
      const w = this.h.wishes; setTimeout(() => w.fresh.clear(), 0); const e = el("div", "box", "", "bag"), groups = [...new Set(TOOLS.map(t => t.group))]; this.bagE = e;
      set(e, `<header><b>The bag</b><span>${touchy ? "Tap a tool to use it" : "Point at a tool and press 1 to 0 to give it that key"}</span></header><div class="groups">` + groups.map(q => { const l = TOOLS.filter(t => t.group === q && !w.bar.includes(t.id)); return l.length ? `<div class="gr"><i>${q}</i><div>${l.map(t => w.unlocked.has(t.id) ? `<button class="big ${w.fresh.has(t.id) ? "fresh" : ""} ${t.id === this.h.hand.tool ? "on" : ""}" data-t="${t.id}" aria-pressed="${t.id === this.h.hand.tool}">${img(t.icon)}<span>${t.name}</span></button>` : `<button class="big no" data-l="${t.id}">${img(t.icon)}<span>${t.name}</span><em>★${UNLOCKS.find(u => u[0] === t.id)![1]}</em></button>`).join("")}</div></div>` : ""; }).join("") + "</div><footer></footer>");
      this.E.tip.classList.add("hide"); this.E.dock.prepend(e); this.wire(e); this.tip(); play("click");
    }
    this.tools();
  }
  private met = new Map<string, number>();
  tip() { const t = TOOL[this.hoverTool ?? this.h.hand.tool], n = this.met.get(t.id) ?? 0; /* (whoever has had it in hand twice knows what it is) */ if (!this.hoverTool) { this.met.set(t.id, n + 1); if (n > 1) { this.said(phrase(`<b>${t.name}</b> <span>${t.tip}</span>`), 2.4); return; } } this.said(phrase(`<b>${t.name}</b>: ${t.text} <span>${t.tip}</span>`), this.hoverTool ? 999 : 4.5); }
  /* while the bag is open there is a place in it for this, and nothing moves to make room */
  private said(h: string, t: number) { const q = this.bagE?.querySelector("footer"); if (q) { set(q, h); this.E.tip.classList.add("hide"); return; } set(this.E.tip, h); this.E.tip.classList.remove("hide"); this.tipT = t; }

  /* ---- announcements ---- */
  private toast(cls: string, ic: string, small: string, big: string, text: string, ms: number, click?: () => void) {
    /* news that has had to wait too long is no longer news. it is in the book */
    const at = this.t; this.toastQ.push(() => { if (this.t - at > (cls === "gift" ? 50 : cls === "bad" ? 40 : 18)) return null; if (ic === "feather" && this.h.wishes.won) return null; if (this.toastQ.length > 2) ms = Math.min(ms, 3200); const e = el(click ? "button" : "div", "box toast " + cls, `${img(ic)}<div><small>${phrase(small)}</small><b>${esc(big)}</b><span>${phrase(text)}</span></div>`); let gone = false; const bye = () => { if (gone) return; gone = true; e.classList.add("bye"); this.toastAt = this.t; setTimeout(() => { e.remove(); this.toastN--; }, 450); }; if (click) e.onclick = () => { click(); bye(); }; setTimeout(bye, ms); return e; });
  }
  private star(n: number, x?: number, y?: number, z?: number) {
    /* a star flies from where it was earned to the bar */
    const r = this.root.getBoundingClientRect(), to = (this.E.stars.offsetParent ? this.E.stars : this.E.tools).getBoundingClientRect(); let sx = r.width / 2, sy = r.height * 0.4; if (x !== undefined) { this.p.set(x, y!, z!).project(this.cam); if (this.p.z < 1) { sx = clamp((this.p.x * 0.5 + 0.5) * r.width, 30, r.width - 30); sy = clamp((-this.p.y * 0.5 + 0.5) * r.height, 30, r.height - 30); } }
    for (let k = 0; k < Math.min(n, 5); k++) { const e = el("div", "fly", img("star")); this.E.game.append(e); const ex = to.left - r.left + 10, ey = to.top - r.top, mx = (sx + ex) / 2 + (Math.random() - 0.5) * 260, my = Math.min(sy, ey) - 80; const a = e.animate([{ transform: `translate(${sx}px,${sy}px) scale(.2)` }, { transform: `translate(${sx}px,${sy - 60}px) scale(1.7) rotate(40deg)`, offset: 0.25 }, { transform: `translate(${mx}px,${my}px) scale(1.2) rotate(200deg)`, offset: 0.6 }, { transform: `translate(${ex}px,${ey}px) scale(.7) rotate(360deg)` }], { duration: 1250, delay: k * 150, easing: "ease-in-out", fill: "backwards" }); a.onfinish = () => { e.remove(); play("star"); }; }
  }
  private events() {
    const w = this.h.wishes;
    for (const b of w.bag) {
      if (b.k === "star") this.star(b.n ?? 1, b.x, b.y, b.z);
      else if (b.k === "wish") { play("fanfare"); this.tools(); const q = w.open.find(o => o.id === b.s); if (q && !q.trouble) this.banner(q.title, q.id === "look" ? "that's all there is to it" : q.verdict ?? `${q.who[0] + q.who.slice(1).toLowerCase()} got ${/^(THE|THREE|EVERY)/.test(q.who) ? "their" : "a"} wish`, "ok wee", q.stars, 2400); }
      else if (b.k === "verdict") { const n = b.n ?? 0; if (!n) this.h.v.folk.forEach(f => { f.sayT = 0; }); this.banner(n < 0 ? "PHEW" : n > 1 ? "THE VILLAGE IS SAFE" : n ? "THAT WAS CLOSE" : "A BAD DAY", b.s, n > 1 ? "ok" : n ? "" : "lost", Math.max(0, n), 5200, b.more); play(n > 0 ? "win" : n ? "wish" : "no"); if (!n) { this.E.flash.classList.add("on"); setTimeout(() => this.E.flash.classList.remove("on"), 1200); } }
      else if (b.k === "gain") { const e = el("div", "gain", `+${b.n} ${img(b.s)}`), W = this.root.clientWidth, H = this.root.clientHeight; this.E.over.append(e); if (this.place(e, b.x!, b.y!, b.z!, W, H)) { const at = e.style.transform; e.animate([{ transform: at, opacity: 1 }, { transform: at + " translateY(-46px)", opacity: 1, offset: 0.7 }, { transform: at + " translateY(-60px)", opacity: 0 }], { duration: 1300 }).onfinish = () => e.remove(); } else e.remove(); }
      else if (b.k === "tool") { const t = TOOL[b.s as ToolId]; if (t) this.toast("gift", t.icon, "NEW TOOL · click to try it", t.name, "", 6000, () => this.pick(t.id)); play("tool"); this.tools(); }
      else if (b.k === "folly") { this.toast("", "flag", b.n ? "THEY HAVE NAMED WHAT YOU BUILT · +1 star" : "THEY HAVE NAMED WHAT YOU BUILT", b.s, GOOD[this.h.v.follies.find(q => q.name === b.s)?.kind ?? "thing"], 7500); play("fanfare"); this.newInBook++; }
      else if (b.k === "paces") { for (const q of this.E.game.querySelectorAll(".paces")) q.remove(); const e = el("div", "paces", `${b.n} paces!${b.s ? "<small>the furthest yet</small>" : ""}`), W = this.root.clientWidth, H = this.root.clientHeight; this.E.game.append(e); this.place(e, b.x!, b.y! + 5, b.z!, W, H); e.style.display = ""; const at = e.style.transform || `translate(${W / 2}px,${H * 0.4}px) translate(-50%,-100%)`; e.animate([{ transform: at + " scale(.3)", opacity: 0 }, { transform: at + " scale(1.25)", opacity: 1, offset: 0.12 }, { transform: at + " scale(1)", opacity: 1, offset: 0.7 }, { transform: at + " translateY(-50px)", opacity: 0 }], { duration: 2400 }).onfinish = () => e.remove(); if (b.s && (b.n ?? 0) > 25) play("star"); }
      else if (b.k === "found") { const d = DISCOVERIES.find(q => q.id === b.s)!; this.toast("", FOUND_ICON[d.id] ?? "star", w.sandbox ? "DISCOVERY" : "DISCOVERY · +1 star", d.name, `${[...w.found].indexOf(b.s as never) + 1 || w.found.size} of ${DISCOVERIES.length} found. The rest are in the book.`, 4600); this.newInBook++; }
      else if (b.k === "level") { this.toast("", "home", "YOUR VALLEY IS NOW", b.s, `${this.h.v.folk.length} people call it home.${w.sandbox ? "" : " +1 star"}`, 5200); play("fanfare"); }
      else if (b.k === "trouble") { const q = w.open.find(o => o.id === b.s); if (q) { play("no"); this.site(null); this.banner(q.title, touchy ? "tap SHOW ME to see where" : "press TAB to see where", "lost", 0, 4200); this.focus = q.id; this.folded.delete(q.id); /* the first time, whoever has nothing in their hands is shown where to look */ const H = this.h.hand; if (!this.known_.has(q.title) && !H.held && !H.cloud && !H.down && !H.sky) this.go(q, true); } this.E.flash.classList.add("on"); setTimeout(() => this.E.flash.classList.remove("on"), 900); }
      else if (b.k === "newwish") { play("wish"); if (!this.focus || !w.open.some(o => o.id === this.focus && !o.done)) this.focus = w.open.slice().reverse().find(o => !o.done)?.id ?? null; this.tools(); }
      else if (b.k === "bet") this.toast("gift", "star", "THE BET PAID OFF", "4 stars more", "They always knew you could.", 5200);
      else if (b.k === "gift") { play("fanfare"); this.giftWhy = b.s; }
      else if (b.k === "win") this.win();
      else if (b.k === "lost") setTimeout(() => { if (this.h.wishes === w && this.playing) this.lost(); }, 4200);
      else if (b.k === "minus") { const e = el("div", "gain minus", `−${b.n} ${img("star")}`), r0 = this.root.getBoundingClientRect(), q = (this.E.stars.offsetParent ? this.E.stars : this.E.tools).getBoundingClientRect(); this.E.over.append(e); const at = `translate(${q.left - r0.left + 10}px,${q.top - r0.top - 44}px)`; e.animate([{ transform: at + " scale(1.6)", opacity: 1 }, { transform: at, opacity: 1, offset: 0.8 }, { transform: at + " translateY(30px)", opacity: 0 }], { duration: 3600 }).onfinish = () => e.remove(); }
      else if (b.k === "heart") { if (b.s === "+") this.toast("", "heart", "THEY TAKE HEART", `${b.n} of 3 hearts`, "Somebody has started singing again.", 4600); else if (b.n) this.toast("bad", "heart", "THAT COST THEM A HEART, AND YOU TWO STARS", `${b.n} ${b.n === 1 ? "heart" : "hearts"} left`, b.n === 1 ? "One more bad day, and they pack up and leave for good." : "When there are none left, they pack up and leave. Cheer them up to win it back.", 9000); }
      else if (b.k === "feather") this.toast("gift", "feather", "SOMETHING FLUTTERS DOWN", `A golden feather, ${b.n} of 4`, this.h.v.ideas.has("goldwork") ? ["", "That is a quarter of a very large duck.", "Half of a very large duck.", "Three quarters of a very large duck. One to go.", "That is all of them: enough for a whole duck."][b.n ?? 0] ?? "" : "Nobody knows what it is for. They have put it somewhere safe.", 6000);
      else if (b.k === "aloft") { this.banner(`TO ${b.s}`, `${b.n} of them, and a packed lunch. back in a minute or two`, "ok", 0, 6000); play("win"); const h = this.h.v.hearth(); setTimeout(() => { if (this.playing && this.h.hand.sky) this.h.hand.show(h.x + 3, h.y + 4, h.z + 3, 78, 0.6); }, 5000); }
      else if (b.k === "moon") { this.banner(`BACK FROM ${b.s}`, "they have brought cheese for everybody, and something gold", "ok", 5, 8000); play("win"); const v = this.h.v, [x, z] = v.land.village; this.h.hand.show(x, 30, z + 6, 84, 0.45); for (let k = 0; k < 18; k++) setTimeout(() => { if (this.h.v === v) v.rocket(clamp(x + (Math.random() - 0.5) * 60, 3, W - 4), clamp(z + (Math.random() - 0.5) * 60, 3, D - 4)); }, 300 + k * 330); }
      else if (b.k === "year") { const y = +b.s, v = this.h.v, l = w.story.filter(q => q.y === y), up = b.n ?? 0; this.banner(`Year ${y + 1}`, `last year: ${up} new roof${up === 1 ? "" : "s"}, ${l.filter(q => q.k === "idea").length} ideas. ${v.folk.length} people live here now`, "ok", 0, 5600); play("fanfare"); this.newInBook++; }
    }
    w.bag.length = 0;
    /* one thing at a time: good news can wait until the trouble is over */
    if (w.open.some(o => o.trouble && !o.verdict && !o.done)) return; if (this.t - this.toastAt < 6 && !this.toastN) return; /* and until the hand has put down what it is holding */ const H = this.h.hand; if (!this.toastN && (H.held || H.cloud || H.placing || H.down) && this.t - this.toastAt < 25) return; while (this.toastN < 1 && this.toastQ.length) { const e = this.toastQ.shift()!(); if (e) { this.E.toasts.append(e); this.toastN++; } }
  }
  private reshape(to?: "free") { const h = this.h.hand; do h.reshape(); while (to && h.shape !== to); this.said({ wall: `<b>A wall</b>: drag it out. It stands on the ground, up hill and down, and over water it is a bridge. <span>${touchy ? "" : "[ ] makes it lower or higher"}</span>`, roof: `<b>A roof on four posts</b>: drag from corner to corner. <span>${touchy ? "" : "[ ] makes it lower or higher"}</span>`, free: "<b>By hand</b>: it goes where you draw it, flat.", floor: `<b>A floor</b>: drag from corner to corner. <span>${touchy ? "" : "X changes it"}</span>`, walls: `<b>Four walls</b>: drag from corner to corner. <span>${touchy ? "" : "[ ] makes them lower or higher · X changes it"}</span>` }[h.shape], 5); }
  private lvlT = 0; private lvlWas = ""; private ails = new Map<string, number>(); private freshT = new Map<string, number>();
  private went = ""; private wentT = 0;
  go(w: Wish, quiet = false) {
    this.focus = w.id; if (!quiet) { this.went = w.id; this.wentT = this.t; } const f = w.frame?.(), p = w.where?.(), H = this.h.hand; if (f) H.show(f[0], f[1], f[2], f[3], f[4], f[1] > 40); else if (p) H.show(p[0], p[1] - 4, p[2], 62, 0.62); if (p) H.sight = [p[0], p[1], p[2], 4]; /* the card has a side of the picture to itself: what it is about belongs in the middle of the rest */ if (this.root.clientWidth > 900 && !H.sky) { const k = H.tdist * 0.075; H.tf.x -= Math.cos(H.tyaw) * k; H.tf.z += Math.sin(H.tyaw) * k; } if (!quiet) play("click"); this.tools();
  }
  private nextWish() { const o = this.h.wishes.open.filter(w => !w.done); if (!o.length) return; /* trouble comes first, unless we have only just come from looking at it */
    const bad = o.find(w => w.trouble); if (bad && !(this.went === bad.id && this.t - this.wentT < 5)) { this.go(bad); return; } const k = o.findIndex(w => w.id === this.focus); this.go(o[(k + 1) % o.length]); }

  /* on a small screen the card says its piece, and then gets out of the way */
  private folded = new Set<string>(); private since = new Map<string, number>();
  /* (nobody has to be told twice what geese are) */ private known_ = new Set<string>();
  private cardsUp() {
    if (this.root.clientWidth < 760 || this.root.clientHeight < 520) for (const w of this.h.wishes.open) { if (this.focus !== w.id || w.done) { this.since.delete(w.id); continue; } const t0 = this.since.get(w.id) ?? this.t; this.since.set(w.id, t0); if (this.t - t0 > (w.trouble ? 14 : 10) || this.t - t0 > 1.5 && this.h.hand.down && this.h.hand.touch) this.folded.add(w.id); } else this.folded.clear();
    const open = this.h.wishes.open; if (this.focus && !open.some(o => o.id === this.focus && !o.done)) this.focus = open.find(o => o.trouble && !o.done)?.id ?? open.find(o => !o.done)?.id ?? null; if (!this.focus) this.focus = open.find(o => !o.done)?.id ?? null;
    const busy = !!(this.workE || this.bagE || this.siteE || this.h.hand.placing);
    for (const w of open) if (w.trouble && w.verdict) this.known_.add(w.title);
    for (const [id, e] of this.cards) if (!open.some(o => o.id === id)) { e.animate([{}, { transform: "translateX(-110%)", opacity: 0 }], { duration: 300 }).onfinish = () => e.remove(); this.cards.delete(id); }
    const bad = open.some(o => o.trouble && !o.done); this.E.wishes.classList.toggle("bad", bad);
    for (const w of open) {
      let c = this.cards.get(w.id);
      const over = !!c?.matches(":hover"), was = !!c?.classList.contains("known");
      if (!c) { c = el("div", "box wish"); c.tabIndex = 0; const goer = () => { if (this.folded.delete(w.id)) { this.since.set(w.id, this.t); this.cardsUp(); play("click"); return; } this.folded.delete(w.id); this.since.delete(w.id); this.go(w); }; c.onclick = goer; c.onkeydown = e => { if (e.key === "Enter") goer(); }; this.cards.set(w.id, c); if (w.trouble) this.E.wishes.prepend(c); else this.E.wishes.append(c); }
      const f = this.focus === w.id && !w.done && !busy; c.className = `box wish ${f && !this.folded.has(w.id) ? "" : "small"} ${(over ? was : this.h.v.tick - w.born > TPS * (w.trouble ? (this.known_.has(w.title) ? 6 : 13) : 18)) && w.id !== "look" && w.id !== "heart" ? "known" : ""} ${w.trouble ? "trouble" : ""} ${w.trouble && !over && this.h.v.tick - w.born > TPS * (this.known_.has(w.title) ? 6 : 24) ? "old" : ""} ${w.failed ? "failed" : w.luck ? "luck" : w.done ? "done" : ""}`; const T = w.tool && TOOL[w.tool], can = T && this.h.wishes.unlocked.has(T.id), late = this.h.v.tick - w.born > TPS * 22;
      set(c, `<div class="who"><span>${esc(w.trouble ? "TROUBLE" : w.who + (/^(THE|FIRST|EVERY|THREE)/.test(w.who) ? "" : " WISHES"))}</span><span>${w.done ? "" : Array(w.stars).fill(img("star")).join("")}${this.h.wishes.canDrop(w) ? `<button class="nah" data-nah aria-label="Not now" title="Not now. They will ask again, or think of something else">${img("close")}</button>` : ""}</span></div><h3>${w.failed ? "✗ " : w.luck ? "" : w.done ? "✓ " : ""}${esc(w.title)}</h3>${w.verdict ? `<p class="verdict">${esc(w.verdict)}</p>` : `<p>${esc(phrase(w.text))}</p>${late || w.trouble ? `<p class="hint">${esc(phrase(w.hint))}</p>` : ""}<p class="status"></p>`}${w.trouble && !w.done ? `<button class="do" data-show>${img("arrow")} show me</button> ` : ""}${can ? `<button class="do" data-tool="${T.id}">${img(T.icon)} <span></span></button>` : /^(plot|houses|market|hall|mill|tower1|duck1|baths1|light1|rocket1)$/.test(w.id) ? `<button class="do" data-works>${img("home")} build</button>` : w.folks ? `<button class="do" data-folks>${img("hand")} choose people</button>` : ""}<div class="prog"><div class="bar"><i></i></div>${w.need > 1 ? `<div class="n"></div>` : ""}</div>`);
      /* what changes is written in afterwards, so that the buttons stay put while they are being pressed */
      const say = (k: string, t: string) => { const q = c.querySelector<HTMLElement>(k); if (q && q.textContent !== t) q.textContent = t; }; say(".n", w.trouble || w.need === 100 ? Math.floor((w.have / w.need) * 100) + "%" : Math.floor(Math.min(w.have, w.need)) + " / " + w.need); say(".status", w.status ?? "");
      const tb = c.querySelector<HTMLElement>("[data-tool]"); if (tb && T) { const held = this.h.hand.tool === T.id && !this.h.hand.placing, name = T.id === "dig" ? "spade" : T.name.toLowerCase(); tb.classList.toggle("held", held); say("[data-tool] span", held ? (T.id === "hand" ? "hand at the ready" : `${name} in hand`) : `take the ${name}`); }
      (c.querySelector(".bar i") as HTMLElement).style.transform = `scaleX(${clamp(w.have / w.need, 0, 1)})`; const sh = c.querySelector<HTMLElement>("[data-show]"); if (sh) sh.onclick = e => { e.stopPropagation(); this.go(w); }; const nah = c.querySelector<HTMLElement>("[data-nah]"); if (nah) nah.onclick = e => { e.stopPropagation(); this.h.wishes.drop(w); play("click"); this.said(`Not now, then. ${esc(w.who)} will ask again, or think of something else.`, 4); this.cardsUp(); }; const b = c.querySelector<HTMLElement>(".do:not([data-show])"); if (b) b.onclick = e => { e.stopPropagation(); if (T) { this.pick(T.id); if (T.how === "paint" && this.h.hand.shape !== (w.shape ?? "wall")) this.reshape((w.shape ?? "wall") as "free"); } else if (w.folks) this.village(true); else this.works(true); };
    }
  }
  /* a few times a second */
  private slow() {
    const v = this.h.v, w = this.h.wishes, E = this.E, s = v.stock, low = s.food < v.folk.length * 0.4 && v.tick > TPS * 60;
    /* built once, and only the numbers change after that: a button that is swapped for a new one under a finger is a button that does not work */
    set(E.town, `<div class="name"><b></b></div><div class="chips"><button class="chip" data-c="people">${img("people")}<span></span><small>▾</small></button>${(["food", "wood", "stone"] as const).map(k => `<button class="chip" data-c="${k}" data-w="${k}">${img(k)}<span></span></button>`).join("")}<div class="chip" data-c="gold" title="Gold">${img("gold")}<span></span></div><div class="chip" data-c="feather" title="Golden feathers: one for every trouble seen off with two stars or more. The Golden Duck needs four">${img("feather")}<span></span></div><div class="chip hearts" data-c="hearts" title="How much heart they have left. One goes with every trouble that ends badly. When there are none, they pack up"><i>${img("heart")}</i><i>${img("heart")}</i><i>${img("heart")}</i><span></span></div></div><button class="woe hide"></button>`);
    const put = (e: HTMLElement, t: string) => { if (e.textContent !== t) e.textContent = t; }; put(E.town.querySelector("b")!, w.sandbox ? "sandbox" : v.sad ? "lost heart" : w.rank); E.town.classList.toggle("sad", !!v.sad); E.worldb.classList.toggle("hide", !w.sandbox); { const q = w.said, soon = w.coming(), on = !!q && !!w.ask && !w.gifts && !(soon && soon.secs < 45) && !w.open.some(o => o.trouble && !o.done); if (on && E.askb.classList.contains("hide")) play("idea"); E.askb.classList.toggle("hide", !on); if (on) { set(E.askb.querySelector("i")!, img(q!.icon)); set(E.askb.querySelector("small")!, `${esc(q!.who)} ASKS`); set(E.askb.querySelector("b")!, esc(q!.title)); set(E.askb.querySelector("span")!, `${touchy ? "Tap" : "Click"} to answer`); } } E.gift.classList.toggle("hide", !w.gifts || w.open.some(o => o.trouble && !o.verdict && !o.done)); if (w.gifts) set(E.gift.querySelector("span")!, w.gifts > 1 ? `and ${w.gifts - 1} more. Pick one of three.` : "Pick one of three.");
    /* if something is holding them up, it says so up here. (one thing, and not every little hiccup) */
    { const q = E.town.querySelector<HTMLElement>(".woe")!, W = w.sandbox || w.open.some(o => o.trouble && !o.done) || w.stars < 2 ? [] : woes(v), now = new Set(W.map(o => o.id)); for (const k of this.ails.keys()) if (!now.has(k)) this.ails.delete(k); for (const k of now) if (!this.ails.has(k)) this.ails.set(k, v.tick); const o = W.find(o => o.btn !== "who does what" && v.tick - this.ails.get(o.id)! > TPS * (o.id === "hole" ? 2 : 14)); q.classList.toggle("hide", !o); if (o) { set(q, `${img(o.icon)}<span>${esc(o.say)}</span><em>${o.btn ?? "why?"}</em>`); q.title = o.more; q.onclick = () => { if (o.cure) { this.cure(o.cure); if (o.cure.t !== "people") this.said(`<b>${esc(o.say)}.</b> ${esc(o.more)}`, 8); } }; } }
    for (const k of ["wood", "stone"] as const) { const q = E.town.querySelector<HTMLElement>(`[data-c=${k}]`)!; if (!q.onpointerenter) { q.onpointerenter = e => { if (e.pointerType === "mouse" && this.playing) this.said(traffic(this.h.v, k), 999); }; q.onpointerleave = () => { this.tipT = 0; }; } }
    /* a tool is only new for so long */
    for (const id of w.fresh) { const t0 = this.freshT.get(id); if (t0 === undefined) this.freshT.set(id, this.t); else if (this.t - t0 > 100) { w.fresh.delete(id); this.freshT.delete(id); } }
    { const q = E.town.querySelector<HTMLElement>("[data-c=food]")!; if (!q.onpointerenter) { q.onpointerenter = e => { if (e.pointerType === "mouse" && this.playing) this.said(this.pantry(), 999); }; q.onpointerleave = () => { this.tipT = 0; }; } }
    for (const c of E.town.querySelectorAll<HTMLElement>("[data-c]")) { if (c.dataset.c === "hearts") { c.classList.toggle("hide", w.sandbox || !w.troubles && v.hearts > 2); c.classList.toggle("low", v.hearts < 2); [...c.querySelectorAll("i")].forEach((q, n) => q.classList.toggle("out", n >= v.hearts)); put(c.querySelector("span")!, String(v.hearts)); continue; } if (c.dataset.c === "feather") { c.classList.toggle("hide", w.sandbox || !v.feathers || w.won); put(c.querySelector("span")!, v.feathers + "/4"); continue; } const k = c.dataset.c as "people" | "food" | "wood" | "stone" | "gold"; put(c.querySelector("span")!, String(k === "people" ? v.folk.length : s[k])); c.classList.toggle("low", k === "food" && !!low); c.classList.toggle("first", v.wants.has(k as Want)); if (k === "gold") c.classList.toggle("hide", !s.gold && !v.seenOf.gold); if (k === "people") c.title = `People. There are ${v.beds} beds. Click for the list: who does what, and what comes first`; }
    const se = v.season, ic = { summer: "sun", autumn: "leaf", winter: "flake", spring: "blossom" }[se], L = { summer: 300, autumn: 180, winter: 180, spring: 180 }[se], left = v.seasonLeft, nx = { summer: "autumn", autumn: "winter", winter: "spring", spring: "summer" }[se], h = v.hour;
    set(E.when, `${img(ic)}<div class="dial"><div><em>${se} · </em><span>${h < 0.2 || h > 0.86 ? "night" : h < 0.32 ? "morning" : h < 0.68 ? "day" : "evening"}</span></div><div class="bar"><i style="background:${left < 40 && se === "autumn" ? "#6fd3ff" : "var(--gold)"};transition:none;transform:scaleX(${(1 - left / L).toFixed(2)})"></i></div></div>`); E.when.title = `${Math.ceil(left / 60)} minute${left > 60 ? "s" : ""} until ${nx}`;
    { const thin = this.root.clientWidth <= 460, sp = this.h.speed; for (const b of E.speed.children) { const n = +(b as HTMLElement).dataset.n!; const pressed = n === sp || thin && n === 2 && sp === 4;
      b.classList.toggle("on", pressed); b.setAttribute("aria-pressed", String(pressed));
      if (n === 2) {
        set(b, img(thin && sp === 4 ? "faster" : "fast"));
        const title = thin ? "Fast speed (tap again to switch 2× and 4×)" : "Twice as fast";
        b.setAttribute("aria-label", title); (b as HTMLElement).title = title;
      } } }
    { const c = w.coming(), A = E.ahead; A.classList.toggle("hide", !c); if (c) { const l = w.helps(c.kind), n = l.filter(q => q.ok).length, t = Math.max(0, Math.round(c.secs / 5) * 5); set(A.querySelector("[data-i]")!, img(COMING[c.kind].icon)); set(A.querySelector("b")!, COMING[c.kind].name); set(A.querySelector("[data-t]")!, t < 6 ? "any moment" : `${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`); set(A.querySelector("[data-n]")!, `${n} of ${l.length} ready`); A.classList.toggle("ready", n > 1); A.classList.toggle("soon", c.secs < 40); A.classList.toggle("far", c.secs > 100 && !A.matches(":hover")); A.title = "What is on its way, and what would help"; } }
    if (this.passing && this.t > this.passing) { if (!this.siteE?.matches(":hover")) this.site(null); else this.passing = this.t + 3; }
    /* one thing at a time over there: what has just happened, then who is asking, then what can wait. and what has waited a while stops waving */
    { const toast = this.toastN > 0, ask = !E.askb.classList.contains("hide"), gift = !E.gift.classList.contains("hide"); /* (what waits to be opened stays where it is, or it is gone from under the pointer) */ E.gift.classList.toggle("later", ask); E.news.classList.toggle("later", toast); for (const [e, on] of [[E.askb, ask], [E.gift, gift && !ask]] as const) { const t = on ? +(e.dataset.up ?? 0) + 1 : ask && e === E.askb || gift && e === E.gift ? +(e.dataset.up ?? 0) : 0; e.dataset.up = String(t); e.classList.toggle("shy", t > 70); } }
    const n = w.next, G = (Math.floor(w.stars / 8) + 1) * 8, prev = UNLOCKS.filter(u => w.unlocked.has(u[0])).reduce((a, u) => Math.max(a, u[1]), 0); set(E.stars, w.sandbox ? "" : `${img("star")}<b>${w.stars}</b>${n ? `<div class="bar"><i style="transform:scaleX(${clamp((w.stars - prev) / Math.max(1, n[1] - prev), 0, 1)})"></i></div>` : `<div class="bar"><i style="transform:scaleX(${(w.stars - G + 8) / 8})"></i></div>`}`); E.stars.title = n ? `${w.stars} stars. Next: ${TOOL[n[0]].name} at ${n[1]}. More stars bring more people, too.` : `Every tool is yours. Next: a PRESENT at ${G} stars.`; E.stars.classList.toggle("hide", w.sandbox);
    set(E.bookb, img("book") + (this.newInBook ? `<em>${this.newInBook}</em>` : ""));
    /* (the list of news is cut short as it grows, so look for where we left off) */
    let k = this.lastNews ? v.news.indexOf(this.lastNews as never) + 1 : 0; void this.newsAt; for (; k < v.news.length; k++) { const q = v.news[k]; this.lastNews = q; const e = el("div", q.k, esc(q.s)); E.news.append(e); this.newsN++; if (q.k === "idea") { play("idea"); const id = IDEAS.find(i => q.s.endsWith(i.name.toUpperCase())); if (id) { const can = WORKS.find(k => k.idea === id.id); if (can) this.newWork = true; if (can) this.toast(can ? "gift" : "", IDEA_ICON[id.id], can ? "NEW TO BUILD · click for the list" : "THEY HAVE HAD AN IDEA", id.name, id.got, 5600, can ? () => this.works(true) : undefined); this.newInBook++; } } setTimeout(() => { e.style.opacity = "0"; setTimeout(() => e.remove(), 1200); }, 9000); while (E.news.children.length > (this.toastN || this.toastQ.length ? 1 : 2)) E.news.firstChild!.remove(); }
    const fw = w.open.find(q => q.id === this.focus); this.h.hand.wanted = fw?.folk ?? -1; if (this.siteE) this.siteDraw();
    /* where there is something written already */
    /* however many rows it took up there, the cards start underneath */ this.root.style.setProperty("--under", E.top.offsetTop + E.top.offsetHeight + 9 + "px");
    { const r0 = this.root.getBoundingClientRect(); this.solid = [E.town, E.when, E.right, E.nav, E.gift, E.askb, E.ahead, ...E.banner.children, ...this.cards.values(), ...E.toasts.children, ...E.dock.children].filter(e => (e as HTMLElement).offsetWidth).map(e => { const r = e.getBoundingClientRect(); return [r.left - r0.left, r.top - r0.top, r.right - r0.left, r.bottom - r0.top]; }); }
    this.stockWas = ""; void this.stockWas; this.tools();
  }

  /* ---- things that hang in the air ---- */
  private shipT: unknown = null;
  private said_: number[][] = []; private solid: number[][] = []; private tagBox: number[] | null = null;
  private place(e: HTMLElement, x: number, y: number, z: number, W: number, H: number, ax = 0.5, ay = 1) { const p = this.p.set(x, y, z).project(this.cam), on = p.z < 1 && Math.abs(p.x) < 1.05 && Math.abs(p.y) < 1.08; if (on) e.style.transform = `translate(${((p.x * 0.5 + 0.5) * W).toFixed(1)}px,${((-p.y * 0.5 + 0.5) * H).toFixed(1)}px) translate(${-ax * 100}%,${-ay * 100}%)`; e.style.display = on ? "" : "none"; return on; }
  frame(dt: number, al: number) {
    if (this.editor) return;
    const v = this.h.v, O = this.E.over, W = this.root.clientWidth, H = this.root.clientHeight, hand = this.h.hand; this.t += dt;
    if (this.playing && this.E.northb.offsetWidth) this.E.northb.style.setProperty("--yaw", hand.yaw.toFixed(3) + "rad");
    if (this.playing && hand.placing && hand.spot) { const s = hand.spot; hand.target = [s.x + s.w / 2, s.y + 3, s.z + s.d / 2]; } else { const w = this.h.wishes.open.find(q => q.id === this.focus && !q.done), p = this.playing && w && !hand.held && w.id !== "giant" ? w.where?.() : null; hand.target = p ? [p[0], p[1] - (w!.folk !== undefined && w!.folk >= 0 && !["island", "goat"].includes(w!.id) ? 3.5 : 4), p[2]] : null; }
    /* up she goes, and everybody looks */
    { const s = v.ship; if (s && this.playing && s.y < 320) { if (this.shipT !== s) { this.shipT = s; hand.placing = null; hand.show(s.x, s.y + 13, s.z, 74, 0.2, true); } else if (hand.sky && s.t > 150) { hand.sky = Math.min(170, Math.max(hand.sky, s.y + 10)); hand.tdist = Math.min(110, hand.tdist + dt * 12); }; } else if (!s) this.shipT = null; }
    /* who is talking: the nearest few */
    const talk = this.h.settings.bubbles && this.playing ? v.folk.filter(f => f.sayT > 0 && this.h.wishes.moment?.f !== f).sort((a, b) => a.id === hand.wanted ? 1 : b.id === hand.wanted ? -1 : a.sayT - b.sayT).slice(hand.dist > 120 || this.h.wishes.open.some(w => w.trouble && !w.done) ? -1 : v.folk.length > 14 ? -2 : -3) : [], ids = new Set(talk.map(f => f.id)); for (const [id, e] of this.says) if (!ids.has(id)) { e.remove(); this.says.delete(id); }
    for (const f of talk) { let e = this.says.get(f.id); if (!e) { e = el("div", "say"); O.append(e); this.says.set(f.id, e); hand.sfx("babble", f, 190 + (f.id * 53) % 210); } const t = esc(f.say); if (e.textContent !== f.say) { set(e, t); e.classList.toggle("shout", f.say === f.say.toUpperCase() && /[A-Z]/.test(f.say)); } this.place(e, f.ox + (f.x - f.ox) * al, f.oy + (f.y - f.oy) * al + (f.anim === "sleep" ? 3 : 6) + (hand.held?.b === f || hand.prey?.b === f && !hand.touch ? 8.6 * hand.gl.s : 0), f.oz + (f.z - f.oz) * al, W, H); }
    /* nobody talks over anybody else, or from behind a sign */
    { const put: number[][] = (this.said_ = []); for (const f of talk) { const e = this.says.get(f.id)!; if (e.style.display === "none") continue; const m = /translate\(([-\d.]+)px, ?([-\d.]+)px\)/.exec(e.style.transform); if (!m) continue; const w = e.offsetWidth, h = e.offsetHeight + 5, x = +m[1] - w / 2; let y = +m[2] - h; const y0 = y; for (let k = 0; k < 6; k++) { const q = put.find(p => x < p[2] + 4 && x + w > p[0] - 4 && y < p[3] + 2 && y + h > p[1] - 2); if (!q) break; y = q[1] - h - 2; } put.push([x, y, x + w, y + h]); if (y !== y0) e.style.transform = `translate(${x}px,${y}px)`; e.classList.toggle("up", y !== y0); e.style.visibility = x < 2 || x + w > W - 2 || this.solid.some(p => x < p[2] && x + w > p[0] && y < p[3] && y + h > p[1]) ? "hidden" : ""; } }
    /* where the wishes are */
    if (this.playing) {
      const show = this.h.wishes.open.filter(w => !w.done && (w.id === this.focus || w.trouble) && w.where?.()); for (const [id, e] of this.marks) if (id !== "moment" && id !== "pin" && !show.some(w => w.id === id)) { e.remove(); this.marks.delete(id); }
      for (const w of show) { let e = this.marks.get(w.id); if (!e) { e = el("button", "mark", img("arrow")); e.setAttribute("aria-label", "go to: " + w.title); e.onclick = () => this.go(w); O.append(e); this.marks.set(w.id, e); } e.classList.toggle("trouble", !!w.trouble); const q = w.where!()!, p = this.p.set(q[0], q[1], q[2]).project(this.cam), off = p.z > 1 || Math.abs(p.x) > 0.95 || Math.abs(p.y) > 0.9; e.classList.toggle("edge", off); e.style.display = "";
        if (off) { let x = p.x, y = -p.y; if (p.z > 1) { x = -x; y = 1; } const m = Math.max(Math.abs(x) / 0.94, Math.abs(y) / 0.72, 0.001); x /= m; y /= m; e.style.transform = `translate(${(x * 0.5 + 0.5) * W}px,${(y * 0.5 + 0.5) * H}px) translate(-50%,-50%) rotate(${Math.atan2(y * H, x * W) - Math.PI / 2}rad)`; } else e.style.transform = `translate(${(p.x * 0.5 + 0.5) * W}px,${(-p.y * 0.5 + 0.5) * H}px) translate(-50%,-100%)`;
        const at = /translate\(([-\d.]+)px, ?([-\d.]+)px\)(.*)/.exec(e.style.transform); if (at) { let X = +at[1], Y = +at[2]; for (const r of this.solid) if (X > r[0] - 20 && X < r[2] + 20 && Y > r[1] - 6 && Y < r[3] + 26) { if (r[0] < 20 && r[2] < W * 0.7) X = r[2] + 24; else if (r[2] > W - 20 && r[0] > W * 0.3) X = r[0] - 24; else Y = r[1] < H / 2 ? r[3] + 30 : r[1] - 12; } if (X !== +at[1] || Y !== +at[2]) e.style.transform = `translate(${X}px,${Y}px)${at[3]}`; } }
      /* and everywhere else it is wanted, a smaller one */
      { const l = show.flatMap(w => w.more?.() ?? []); while (this.extra.length > l.length) this.extra.pop()!.remove(); while (this.extra.length < l.length) { const e = el("div", "mark trouble more", img("arrow")); O.append(e); this.extra.push(e); } l.forEach((q, k) => { const e = this.extra[k], p = this.p.set(q[0], q[1], q[2]).project(this.cam), X = (p.x * 0.5 + 0.5) * W, Y = (-p.y * 0.5 + 0.5) * H, off = p.z > 1 || Math.abs(p.x) > 0.96 || Math.abs(p.y) > 0.92 || this.solid.some(r => X > r[0] - 14 && X < r[2] + 14 && Y > r[1] - 4 && Y < r[3] + 20); e.style.display = off ? "none" : ""; if (!off) e.style.transform = `translate(${X}px,${Y}px) translate(-50%,-100%)`; }); }
      { let e = this.marks.get("pin"); if (this.pin && (this.t > this.pin.t || this.h.hand.tool !== "dig")) this.pin = null; const q = this.pin; if (!q) { if (e) { e.remove(); this.marks.delete("pin"); } } else { if (!e) { e = el("button", "mark", img("gold") + img("arrow")); e.setAttribute("aria-label", "gold"); O.append(e); this.marks.set("pin", e); } this.place(e, q.x, q.y, q.z, W, H); } }
      { const m = this.h.wishes.moment, at = m && spotOf(this.h.wishes); let e = this.marks.get("moment"); if (!m || !at) { if (e) { e.remove(); this.marks.delete("moment"); } } else {
        const near = () => { const q = spotOf(this.h.wishes); const s = this.h.v.meteors.find(o => o.gold); if (q) { if (s) this.h.hand.show(s.gx!, 34, s.gz!, 150, 0.3); else this.h.hand.show(q[0], Math.min(46, q[1] - 5 + (this.root.clientWidth < 760 ? 9 : 0)), q[2], 62, 0.6); this.pick("hand"); } };
        if (!e) { e = el("button", "mark moment", "<b>!</b><span></span>"); e.onclick = near; O.append(e); this.marks.set("moment", e); } set(e.children[1], esc(m.name)); const p = this.p.set(at[0], at[1], at[2]).project(this.cam), off = p.z > 1 || Math.abs(p.x) > 0.93 || Math.abs(p.y) > 0.86; e.classList.toggle("edge", off); e.style.display = ""; let x = p.x, y = -p.y; if (off) { if (p.z > 1) { x = -x; y = 1; } const k = Math.max(Math.abs(x) / 0.86, Math.abs(y) / 0.66, 0.001); x /= k; y /= k; } let X = (x * 0.5 + 0.5) * W, Y = (y * 0.5 + 0.5) * H; const hw = e.offsetWidth / 2 + 6; for (const r of this.solid) if (X > r[0] - hw && X < r[2] + hw && Y > r[1] - 6 && Y < r[3] + 58) { if (r[0] < 20 && r[2] < W * 0.7) X = r[2] + hw; else if (r[2] > W - 20 && r[0] > W * 0.3) X = r[0] - hw; else Y = r[1] < H / 2 ? r[3] + 46 : r[1] - 12; } X = clamp(X, hw, W - hw); e.style.transform = `translate(${X}px,${Y}px) translate(-50%,-100%)`; } }
      /* an arrow over somebody who is talking goes over what they are saying, too */
      for (const m of this.marks.values()) { if (m.classList.contains("edge") || m.classList.contains("moment")) continue; const a = /translate\(([-\d.]+)px, ?([-\d.]+)px\)(.*)/.exec(m.style.transform); if (!a) continue; let Y = +a[2]; const X = +a[1]; for (const q of this.said_) if (X > q[0] - 18 && X < q[2] + 18 && Y > q[1] && Y - 40 < q[3]) Y = q[1] - 2; if (Y !== +a[2]) m.style.transform = `translate(${X}px,${Y}px)${a[3]}`; }
      /* (a pointer that has been put down somewhere is not asking anything) */ if (Math.abs(hand.mx - this.rest[0]) + Math.abs(hand.my - this.rest[1]) > 3) { this.rest = [hand.mx, hand.my]; this.restT = 0; } else this.restT += dt; if (hand.word) { this.said(hand.word, 3); hand.word = ""; }
      /* whoever is under the hand */
      const P = !hand.held && !hand.down && hand.inside ? hand.prey : null, CL = hand.cloud ?? (hand.overCloud && v.clouds.includes(hand.overCloud) ? hand.overCloud : null), fol = hand.follow ? v.folk.find(f => f.id === hand.follow) : null, F = P?.kind === "folk" ? (P.b as Folk) : !P ? fol : null;
      if (F && F.mode === "air" && F.thrown && fol === F) { set(this.tagF, `<b style="font-size:1.5em">${Math.round(Math.hypot(F.x - F.fromX, F.z - F.fromZ))}</b> paces`); this.tagF.classList.remove("hide"); this.place(this.tagF, F.x, F.y + (F.sayT > 0 ? 12 : 7), F.z, W, H); }
      else if (CL && !P) { set(this.tagF, `<b>${CL.kind === "storm" ? (CL.wee ? "A LITTLE STORM" : "THE STORM") : "A CLOUD"}</b> <span style="color:var(--dim)">${CL.full ? `soaked, and far too heavy · ${hand.cloud ? "SHAKE it!" : "grab it and shake it"} ${CL.full} more` : CL.kind === "storm" ? (hand.cloud ? "to the edge with it!" : "drag it off the edge of the valley") : hand.cloud ? "let go to leave it here" : "drag to shove it about"}</span>`); this.tagF.classList.remove("hide"); this.place(this.tagF, CL.x, CL.y + (CL.kind === "storm" ? 15 : -3), CL.z, W, H); }
      else if (F && F.sayT <= 0) { const bar = (ic: string, k: number, c: string) => `${img(ic)}<div class="bar"><i style="transition:none;background:${c};transform:scaleX(${clamp(k / 100, 0, 1).toFixed(2)})"></i></div>`; set(this.tagF, `<b>${F.name}${F.title ? " " + F.title : ""}</b> <span style="color:var(--dim)">${esc(F.doing || "having a think")}</span><div class="who">${F.trade ? `<b style="font-size:1em">${TRADES.find(q => q.id === F.trade)!.name.toLowerCase()}</b> · ` : ""}${esc(this.about(F))}</div>${!F.kid && !F.trade && !hand.touch && !fol && this.h.wishes.stars >= 4 ? `<div class="who" style="color:var(--dim)">click: give them a trade</div>` : ""}<div class="m">${bar("food", 100 - F.hunger, "#f0435a")}${bar("match", 100 - F.cold, "#ffb040")}${bar("heart", F.joy, "#8fe07a")}</div>`); this.tagF.classList.remove("hide"); this.place(this.tagF, F.x, F.y + 6.4 + (P && !hand.touch ? 8.4 * hand.gl.s : 0), F.z, W, H); }
      else if (!hand.held && hand.tool === "hand" && !hand.placing && v.balls.length && hand.ballUnder()) { const q = hand.ballUnder()!; set(this.tagF, `<b>A SNOWBALL</b> <span style="color:var(--dim)">${touchy ? "tap" : "click"} it! ${q.hp > 1 ? "twice will do it" : "once more"}</span>`); this.tagF.classList.remove("hide"); this.place(this.tagF, q.x, q.y + q.r + 3, q.z, W, H); }
      else if (!P && !hand.held && !hand.down && hand.tool === "hand" && !hand.placing && hand.balloonUnder()) { const q = v.balloon!; set(this.tagF, `<b>A PARCEL</b> <span style="color:var(--dim)">${touchy ? "tap" : "click"} to cut it down</span>`); this.tagF.classList.remove("hide"); this.place(this.tagF, q.x, q.y + 16, q.z, W, H); }
      else if (P && P.kind !== "folk") { set(this.tagF, P.kind === "duck" ? (P.b as Duck).goose ? `<b>A GOOSE</b> <span style="color:var(--dim)">${(P.b as Duck).goose!.got ? "full of your dinner" : "up to no good"} · throw it out</span>` : "<b>A DUCK</b>" : "<b>THE GOAT</b>"); this.tagF.classList.remove("hide"); this.place(this.tagF, P.b.x, P.b.y + 4.5 + (hand.touch ? 0 : 8.4 * hand.gl.s), P.b.z, W, H); }
      else if (hand.over_ && !hand.down && !this.siteE && !hand.touch && this.restT < 4 && !this.h.wishes.open.some(o => o.trouble && !o.done)) { const s = hand.over_, q = this.state(s); set(this.tagF, `<b>${esc(s.name)}</b> <span style="color:var(--dim)">${q.what}${q.short.length ? `, short of ${q.short.join(" and ")}` : ""} · ${touchy ? "tap" : "click"} it for more</span>`); this.tagF.classList.remove("hide"); this.place(this.tagF, s.x + s.w / 2, s.y + (s.once ? s.h + 1 : 7), s.z + s.d / 2, W, H); } else { const h = hand.hit, q = h && hand.inside && !hand.down && !hand.held && !this.siteE && !hand.placing ? follyAt(v, h) : null; if (q) { set(this.tagF, `<b>${esc(q.name)}</b> <span style="color:var(--dim)">${WHAT[q.kind]}, by you${q.picnics ? ` · ${q.picnics} picnic${q.picnics === 1 ? "" : "s"} so far` : ""}<br>${esc(GOOD[q.kind])}</span>`); this.tagF.classList.remove("hide"); this.place(this.tagF, q.x + q.w / 2, q.y + q.h + 2, q.z + q.d / 2, W, H); } else this.tagF.classList.add("hide"); }
      const tagOn = !this.tagF.classList.contains("hide"); if (tagOn && this.tagBox) for (const e of this.says.values()) { const m = /translate\(([-\d.]+)px, ?([-\d.]+)px\)(.*)/.exec(e.style.transform), B = this.tagBox; if (!m) continue; const w = e.offsetWidth, h = e.offsetHeight, up = m[3].includes("%"), x = +m[1] - (up ? w / 2 : 0), y = +m[2] - (up ? h : 0); if (x < B[2] && x + w > B[0] && y < B[3] && y + h > B[1]) e.style.visibility = "hidden"; }
      /* a label is no use half off the edge, or under a sign */
      if (!this.tagF.classList.contains("hide")) { const m = /translate\(([-\d.]+)px, ?([-\d.]+)px\)/.exec(this.tagF.style.transform); if (m) { const w = this.tagF.offsetWidth, h = this.tagF.offsetHeight; let x = clamp(+m[1] - w / 2, 6, W - w - 6), y = clamp(+m[2] - h, 6, H - h - 6); for (let n = 0; n < 3; n++) for (const q of this.solid) if (x < q[2] && x + w > q[0] && y < q[3] && y + h > q[1]) { if (q[0] < 20 && q[2] < W * 0.5) x = q[2] + 8; else if (q[2] > W - 20 && q[0] > W * 0.5) x = q[0] - w - 8; else if (q[1] < H * 0.3) y = q[3] + 6; else y = q[1] - h - 6; } this.tagF.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`; this.tagBox = [x, y, x + w, y + h]; /* (a name says more than an arrow) */ for (const e of this.marks.values()) { const a = /translate\(([-\d.]+)px, ?([-\d.]+)px\)/.exec(e.style.transform); if (a && +a[1] > x - 20 && +a[1] < x + w + 20 && +a[2] > y - 4 && +a[2] < y + h + 38) e.style.display = "none"; } } }
      const c = this.E.carry, held = !!hand.held || hand.scoop.length > 0, r0 = this.root.getBoundingClientRect(), T = TOOL[hand.tool], plan = hand.placing && hand.spot && (!hand.touch || hand.down) ? hand.spot : null, high = !held && !hand.placing && T.how === "paint" && hand.hit && (hand.down || !hand.touch && hand.inside); c.classList.toggle("hide", !held && !plan && !high);
      if (plan || high) { set(c, plan ? (plan.ok ? (Math.hypot(plan.x + plan.w / 2 - (hand.hit?.px ?? 0), plan.z + plan.d / 2 - (hand.hit?.pz ?? 0)) > 5 ? `<b class="g">nearest good spot</b>` : `<b class="g">here</b>`) : `<b class="r">${plan.why}</b>`) : `${hand.rect ? `<b class="g">${hand.rect[2] - hand.rect[0] + 1} × ${hand.rect[3] - hand.rect[1] + 1}</b>${hand.shape === "walls" || hand.shape === "roof" ? `, ${hand.tall} high` : ""}` : hand.seg ? `<b class="g">${hand.seg.bridge ? "a bridge" : "a wall"}</b>, ${hand.seg.n} long${hand.seg.bridge ? "" : `, ${hand.tall} high`}` : hand.shape !== "free" ? `<b class="g">${hand.shape === "walls" ? "four walls" : hand.shape === "roof" ? `a roof, ${hand.tall} up` : hand.shape === "wall" ? hand.hit && hand.wet(hand.hit) ? "a bridge" : `a wall, ${hand.tall} high` : "a floor"}</b>: drag it out` : `<b class="g">${hand.wide} × ${hand.wide}</b>`} · ${hand.plane !== null ? `<b class="g">${hand.up} up</b>, and it stays there` : hand.height > 0 ? `<b class="g">${hand.height}</b> above the ${hand.over}` : hand.over === "water" ? "on the water" : "on the ground"}${hand.touch || hand.down || this.t - this.lvlT > 14 && hand.plane === null ? "" : ` · <span style="color:var(--dim)">SPACE higher${hand.plane === null ? "" : ", C lower"}</span>`}`); if (hand.tool !== this.lvlWas) { this.lvlWas = hand.tool; this.lvlT = this.t; }; this.beside(c, hand.mx - r0.left, hand.my - r0.top, hand.touch, W); }
      { const on = !held && !hand.placing && !this.bagE && !this.workE && T.how === "paint" && this.playing; this.E.lvl.classList.toggle("hide", !on); if (on) { set(this.E.lvl.querySelector("span")!, hand.plane !== null ? `<b>${hand.up}</b> up` : hand.height > 0 ? `<b>${hand.height}</b> above` : hand.over === "water" ? "on the water" : "on the ground"); for (const b of this.E.lvl.querySelectorAll<HTMLElement>("[data-s]")) b.classList.toggle("on", b.dataset.s === hand.shape); } }
      this.E.lift.classList.toggle("hide", !(held && hand.touch)); if (held) { const r = this.root.getBoundingClientRect(); set(c, hand.touch ? "flick to throw" : hand.high > 11 ? `<b class="g">${Math.round(hand.high)}</b> up · comes down on the ring` : `<b style="color:var(--gold);font-weight:400">SPACE</b> or wheel: higher · let go mid-swing to throw`); if (hand.arc && hand.arc.n > 6) set(c, `let go now: <b class="g">${hand.arc.n}</b> paces`); this.beside(c, hand.mx - r.left, hand.my - r.top, hand.touch, W); }
      if (this.tipT < 900 && (this.tipT -= dt) < 0) this.E.tip.classList.add("hide");
    }
    if (this.playing) this.events();
  }
  /* a label next to the pointer, or on the other side of it if there is something written there already */
  private beside(c: HTMLElement, x: number, y: number, touch: boolean, W: number) { const w = c.offsetWidth, h = c.offsetHeight, X = Math.max(6, Math.min(x + 34, W - w - 6)); let Y = y + (touch ? -110 : 26); for (const q of this.solid) if (X < q[2] && X + w > q[0] && Y < q[3] && Y + h > q[1]) Y = Math.min(q[1], y) - h - 10; c.style.transform = `translate(${X}px,${Y < (this.solid[2]?.[3] ?? 0) + 4 ? y + 64 : Y}px)`; }
  /* who is this? */
  private about(f: Folk) { return f.kid ? `the little one of ${f.of.toLowerCase().replace(/(^|and )([a-z])/g, (_, a, b) => a + b.toUpperCase())}` : f.mem ? `${f.mem} · ${f.quirk}` : f.quirk; }
  /* what somebody has got done so far, in as many words as fit */
  private feats(f: Folk) { const L: [string, string, string][] = [["builder", "house", "houses"], ["axe", "tree felled", "trees felled"], ["digger", "stone", "stone"], ["sieve", "gold washed", "gold washed"], ["baker", "harvest", "harvests"], ["berry", "basket of berries", "baskets of berries"], ["angler", "fish", "fish"], ["green", "tree planted", "trees planted"], ["voice", "song", "songs"], ["broom", "goose seen off", "geese seen off"], ["bucket", "bucket thrown", "buckets thrown"], ["clever", "idea", "ideas"]], l = L.filter(q => f.did?.[q[0]]).map(q => { const n = f.did![q[0]]; return `${n} ${n === 1 ? q[1] : q[2]}`; }); return l.length ? `So far: ${l.slice(0, 4).join(", ")}.` : ""; }
  private giftWhy = "";
  /* somebody has a question */
  asking() {
    const w = this.h.wishes, q = w.said; if (!q) return; const e = el("div", "sheet"), c = el("div", "card box gifts asks"); e.append(c); const G = ["food", "wood", "stone", "gold"] as const;
    c.innerHTML = `<header><h2>${img(q.icon)}${esc(q.title)}</h2><button class="sq" data-x aria-label="Later">${img("close")}</button></header><div class="body"><p class="lead"><b>${esc(q.who)}</b> would like to know what the big hand thinks. ${esc(q.text)}</p><div class="three">${q.opts.map((a, k) => { const ok = can(w, a), l = G.filter(g => a.cost?.[g]); return `<button class="perk ${ok ? "" : "poor"}" data-a="${k}" ${ok ? "" : "disabled"}>${img(a.icon)}<b>${esc(a.name)}</b><span>${esc(a.text)}</span><div class="cost">${l.length ? l.map(g => `<i class="${this.h.v.stock[g] < a.cost![g]! ? "short" : ""}">${img(g)}${a.cost![g]}</i>`).join("") : "<i>free</i>"}</div></button>`; }).join("")}</div></div>`;
    this.open(e); e.dataset.keep = "1"; c.querySelector<HTMLElement>("[data-x]")!.onclick = () => this.shut(); for (const b of c.querySelectorAll<HTMLElement>("[data-a]")) b.onclick = () => { const s = reply(w, +b.dataset.a!); if (!s) { play("no"); return; } this.shut(); play("fanfare"); this.banner(q.opts[+b.dataset.a!].name, s, "ok", 0, 4200); this.slowT = 0; };
  }
  /* one of three */
  gifts() {
    const w = this.h.wishes, l = w.choices(); if (!w.gifts || !l.length) return; const e = el("div", "sheet"), c = el("div", "card box gifts"); e.append(c);
    c.innerHTML = `<header><h2>${img("gift")}A present, ${esc(this.giftWhy || "from everybody")}</h2><button class="sq" data-x aria-label="Later">${img("close")}</button></header><div class="body"><p class="lead">Choose one. It is for good.</p><div class="three">${l.map(p => `<button class="perk" data-p="${p.id}">${img(p.icon)}<b>${p.name}</b><span>${p.text}</span></button>`).join("")}</div></div>`;
    this.open(e); e.dataset.keep = "1"; (c.querySelector("[data-x]") as HTMLElement).onclick = () => this.shut(); for (const b of c.querySelectorAll<HTMLElement>("[data-p]")) b.onclick = () => { const p = PERKS.find(q => q.id === b.dataset.p)!; if (w.take(p.id)) { this.shut(); play("win"); this.banner(p.name, p.text, "ok", 0, 3600); this.slowT = 0; } };
  }
  private slowT = 0;
  tick(dt: number) { if (this.editor) return; const H = this.h.hand; if (H.tapped) { const f = H.tapped; H.tapped = null; if (this.playing && !this.sheet) this.person(f); } if (H.telling) { this.said(H.telling, 5); H.telling = ""; } this.slowT -= dt; if (this.slowT < 0 && this.playing) { this.slowT = 0.2; this.slow(); this.cardsUp(); } }
  show(on: boolean) { this.playing = on; this.E.game.classList.toggle("hide", !on); this.E.over.classList.toggle("hide", false); if (on) { this.reset(); this.slowT = 0; } else { this.tagF.classList.add("hide"); for (const e of this.marks.values()) e.remove(); this.marks.clear(); for (const e of this.extra.splice(0)) e.remove(); } }

  /* ---- sheets ---- */
  private open(e: HTMLElement) { this.h.hand.cancel(); if (this.sheet?.id === "map") this.shut(); /* (one sheet at a time, and that goes for the title too: it is put back when this one closes) */ this.sheet?.remove(); this.sheet = e; this.root.append(e); e.onclick = ev => { if (ev.target === e && e.id !== "title" && !e.dataset.keep) this.shut(); }; }
  shut() {
    if (!this.sheet || this.sheet.id === "title") return;
    const map = this.sheet.id === "map";
    this.sheet.remove(); this.sheet = null; play("click");
    if (map) {
      this.E.game.inert = this.E.over.inert = false;
      this.mapOpener?.focus({ preventScroll: true }); this.mapOpener = null;
    }
    if (!this.playing) this.title();
  }
  loadFailed() {
    const e = el("div", "sheet", `<div class="card box"><div class="body">
      <h2>This valley wouldn’t open</h2><p>Your save has been left alone. Check that the browser can read saved games and try again.</p>
      <button class="btn gold" data-back>${this.playing ? "Back to the valley" : "Back to the title"}</button></div></div>`);
    this.open(e);
    const back = e.querySelector<HTMLButtonElement>("[data-back]")!;
    back.onclick = () => this.shut(); back.focus();
  }
  title() {
    this.root.querySelector("#title.bye")?.remove();
    const e = el("div", "sheet", `<div class="in"><img class="logo" src="${logo}" alt="PLEASAND"><div class="three">3D</div><p>A falling sand game with peasants in it. Now with a behind.</p><button class="btn gold hide" data-k="continue">${img("play")}Continue</button><button class="btn gold" data-k="new">${img("home")}New valley</button><button class="btn" data-k="sandbox">${img("sand")}Sandbox</button><button class="btn" data-k="options">${img("gear")}Options</button><small>You are the hand in the sky. They have names, wishes and very little sense. Sandbox gives you every tool at once, and nobody asks you for anything.</small></div>`, "title"); this.sheet?.remove(); this.sheet = e; this.root.append(e);
    /* (it takes the browser a moment to look in its own pockets. it left itself a note) */
    try { if (localStorage.getItem("pleasand3d.kept")) { e.querySelector("[data-k=continue]")!.classList.remove("hide"); e.querySelector("[data-k=new]")!.classList.remove("gold"); e.querySelector("[data-k=new]")!.innerHTML = `${img("home")}All the valleys`; } } catch { /* never mind */ }
    this.h.temporary = false;
    const resume = e.querySelector<HTMLElement>("[data-k=continue]")!;
    const start = e.querySelector<HTMLElement>("[data-k=new]")!;
    const box = e.querySelector<HTMLElement>("[data-k=sandbox]")!;
    this.h.hasSave().then(({ valley, sandbox }) => {
      if (sandbox) box.innerHTML = `${img("sand")}Back to the sandbox`;
      resume.classList.toggle("hide", !valley);
      start.classList.toggle("gold", !valley);
      if (valley) start.innerHTML = `${img("home")}All the valleys`;
    }).catch(() => {
      if (this.sheet !== e) return;
      this.h.temporary = true;
      resume.classList.add("hide"); start.classList.add("gold");
      start.innerHTML = `${img("home")}Temporary valley`;
      box.innerHTML = `${img("sand")}Temporary sandbox`;
      e.querySelector("small")!.textContent = "The browser cannot read your saves. Play without saving, or check site storage and reload to try again.";
    });
    for (const b of e.querySelectorAll<HTMLElement>("[data-k]")) b.onclick = () => { const k = b.dataset.k!; if (k === "options") { e.remove(); this.sheet = null; this.options(); return; } if (k === "new") { this.valleys("new"); return; } e.inert = true; this.h.start(k as "new"); e.classList.add("bye"); this.sheet = null; setTimeout(() => e.remove(), 700); };
  }
  book(tab = "wishes") {
    this.newInBook = 0; const v = this.h.v, w = this.h.wishes, e = el("div", "sheet"), c = el("div", "card box"); e.append(c); const T: [string, string][] = [["ideas", `Ideas ${v.ideas.size}/${IDEAS.length}`], ["found", `Discoveries ${w.found.size}/${DISCOVERIES.length}`], ["people", `Everybody ${v.folk.length}`], ["story", "The story"], ["how", "How to"]]; if (tab === "wishes") tab = "ideas";
    c.innerHTML = `<header><h2>${img("book")}The book</h2><div class="tabs">${T.map(([k, n]) => `<button data-k="${k}" class="${k === tab ? "on" : ""}">${n}</button>`).join("")}</div><button class="sq" data-x aria-label="Close">${img("close")}</button></header><div class="body"></div>`; const B = c.querySelector(".body")!;
    if (tab === "people") { const rows = v.folk.slice().sort((a, b) => b.rank - a.rank || a.id - b.id); B.innerHTML = `<p class="lead">Do something remarkable, and you get a name for it. ${touchy ? "Tap" : "Click"} somebody to go and see them.</p><div class="grid">${rows.map(f => `<button class="entry" data-f="${f.id}">${img(f.kid ? "heart" : "peasant")}<div><b>${f.name}${f.title ? " " + f.title : ""}</b><span>${esc(this.about(f))}</span><span class="dimmer">${esc(f.doing || "having a think")}${f.home ? "" : " · nowhere to sleep"}</span></div></button>`).join("")}</div>${v.graves.length ? `<p class="lead" style="margin-top:12px">Not forgotten: ${v.graves.length}.</p>` : ""}`; }
    else if (tab === "ideas") B.innerHTML = `${v.perks.size ? `<p class="lead">Presents you have chosen: ${[...v.perks].map(p => PERKS.find(q => q.id === p)!.name.toLowerCase()).join(", ")}.</p>` : ""}<p class="lead">Happy, well-fed people have ideas, but something has to put them in their heads. That's your job.</p><div class="grid">${IDEAS.map(i => { const y = v.ideas.has(i.id); return `<div class="entry ${y ? "" : "no"}">${img(IDEA_ICON[i.id])}<div><b>${y ? i.name : "?"}</b><span>${y ? i.got : i.hint}</span></div></div>`; }).join("")}</div>`;
    else if (tab === "found") B.innerHTML = `<p class="lead">Each of these is worth a star, once. Try things.</p><div class="grid">${DISCOVERIES.map(d => { const y = w.found.has(d.id); return `<div class="entry ${y ? "" : "no"}">${img(FOUND_ICON[d.id] ?? "star")}<div><b>${y ? d.name : "?"}</b><span>${d.hint}</span></div></div>`; }).join("")}</div>`;
    else if (tab === "story") { let y = 0, se = ""; B.innerHTML = `<p class="lead">${v.folk.length} people. ${w.seenOff} trouble${w.seenOff === 1 ? "" : "s"} seen off. ${v.best ? `The furthest anybody was thrown: ${Math.round(v.best)} paces.` : "Nobody has been thrown any distance. Yet."}</p><div class="story">${w.story.length ? w.story.slice().reverse().map(q => { const h = q.y !== y || q.se !== se ? `<h4>Year ${q.y}, ${q.se}</h4>` : ""; y = q.y; se = q.se; return `${h}<p class="${q.k}">${esc(q.s)}</p>`; }).join("") : "<p>Nothing has happened yet. That won't last.</p>"}</div>`; }
    else B.innerHTML = this.keysHtml();
    this.open(e); (c.querySelector("[data-x]") as HTMLElement).onclick = () => this.shut(); for (const b of c.querySelectorAll<HTMLElement>("[data-k]")) b.onclick = () => { this.book(b.dataset.k); }; for (const b of c.querySelectorAll<HTMLElement>("[data-f]")) b.onclick = () => { this.shut(); const f = v.folk.find(q => q.id === +b.dataset.f!); if (f) { this.h.hand.show(f.x, f.y + 2, f.z, 42, 0.6); this.h.hand.follow = f.id; } };
  }
  /* the few things nobody can do without, and the rest folded away */
  private keysHtml() {
    const row = (l: [string, string][]) => `<div class="keys">${l.map(([k, t]) => `<kbd>${k}</kbd><span>${t}</span>`).join("")}</div>`, lead = `<p class="lead">Grant wishes and see off troubles. Stars unlock tools and bring people. Every trouble seen off well brings a golden feather, and four of those make a very large duck. Leave three troubles to run their course, and everybody packs up.</p>`;
    if (touchy) return lead + row([["Camera", "drag one finger to pan, two to turn and tilt. Pinch to zoom"], ["Hand", "pick up and throw, or tap a person or building"], ["other tools", "use one finger. Slide two to pan, twist to turn and pinch to zoom"], ["MAP", "tap any spot to visit it, return to the village or tilt the view"], ["build", "tell them what to build, or open Blueprints to draw your own plans"]]) + `<details><summary>The rest</summary>${row([["hold to lift", "the button by your thumb, while you carry somebody"], ["▲ ▼", "with wood or stone: work higher up, or lower down. Under them: by hand, a floor, or four walls"], ["the bag", "all the other tools"], ["food, wood, stone", "tap one at the top, and most people go for that"], ["people", "tap the number at the top: who does what"], ["coming", "what is on its way, and what would help"], ["a building", "tap it with the hand: mend it first, or take it down"], ["a person", "tap them with the hand to give them a trade"], ["balloons", "tap one to cut the parcel down"], ["undo", "puts back what you just dug or built"]])}</details>`;
    return lead + row([["Camera (L)", "drag anywhere to pan. Shift + drag to turn and tilt. Scroll with two fingers to zoom"], ["Hand (Esc)", "pick up and throw, or click a person or building"], ["left button", "use the selected tool"], ["right drag", "turn and tilt with any tool. Hold Shift to pan"], ["wheel, + and −", "zoom in or out. The wheel aims at the pointer"], ["N, Home", "open the map, or return to the village. The compass faces north"], ["SPACE, C", "higher, lower: what you carry, or the level you build at"], ["H", "tell them what to build, and where"], ["J", "Blueprints: draw, save and stamp a design"], ["TAB", "go to the next wish or trouble"], ["V", "take the roofs off, and see who is at home"]]) + `<details><summary>The rest</summary>${row([["1 to 0, G", "the tools on the bar, and the bag with all the others"], ["food, wood, stone", "click one at the top left, and most people go for that"], ["people", "click the number at the top left: who does what"], ["coming", "at the right: what is on its way, and what would help"], ["click a building", "with the hand: mend it first, take it down"], ["click a person", "with the hand: give them a trade"], ["hard to catch?", "keep the hand over them: they stop and look up. Or pause with P, and pick them up in peace"], ["X", "with wood or stone: by hand, a floor, or four walls"], ["Z", "undo what you just dug or built"], ["WASD or arrows", "move. Hold Shift for faster travel"], ["Q E, R F", "turn, tilt"], ["[ ] or shift + wheel", "smaller or bigger brush"], ["double-click somebody", "follow them about"], ["balloons", "cut the parcel down with the HAND, before it drifts away"], ["P, B, M", "pause, the book, sound on and off"]])}</details>`;
  }
  options() {
    const e = el("div", "sheet"), c = el("div", "card box"), s = this.h.settings; c.style.width = "min(620px, 100% - 24px)"; e.append(c);
    const sl = (k: "sfx" | "music", ic: string, name: string, say: string) => `<label class="opt">${img(s[k] ? ic : "mute")}<div><b>${name}</b><span>${say}</span></div><input type="range" min="0" max="1" step=".05" value="${s[k]}" data-s="${k}"></label>`, Q: Record<string, string> = { auto: "saves power and adjusts as you play", low: "uses the least power", medium: "sun and shadow", high: "extra detail, uses more power" };
    c.innerHTML = `<header><h2>${img("gear")}Options</h2><button class="sq" data-x aria-label="Close">${img("close")}</button></header><div class="body options">
      <button class="opt how" data-how>${img("book")}<div><b>How to play</b><span>every button, and what it is for</span></div>${img("play")}</button>
      ${sl("sfx", "sound", "Noises", "thuds, quacks and shouting")}${sl("music", "note", "Music", "a small tune, now and then")}
      <div class="opt">${img("people")}<div><b>Speech bubbles</b><span>they talk all day long</span></div><div class="tabs"><button data-b="1" class="${s.bubbles ? "on" : ""}">on</button><button data-b="0" class="${s.bubbles ? "" : "on"}">off</button></div></div>
      <div class="opt">${img("sun")}<div><b>Picture</b><span>${Q[s.quality] ?? ""}</span></div><div class="tabs">${["auto", "low", "medium", "high"].map(q => `<button data-q="${q}" class="${s.quality === q ? "on" : ""}">${q}</button>`).join("")}</div></div>
      <div class="opt">${img("camera")}<div><b>Frame rate</b><span>30 saves power, 60 moves more smoothly</span></div><div class="tabs">${[30, 60].map(n => `<button data-fps="${n}" aria-pressed="${s.fps === n}" class="${s.fps === n ? "on" : ""}">${n} fps</button>`).join("")}</div></div>
      ${this.playing ? `<div class="ends"><span>${this.h.temporary ? "Temporary game. It won’t be saved." : "It saves itself as you go."}</span><button class="btn" data-again>${this.h.wishes.sandbox ? "Start the sandbox over" : "Another valley"}</button><button class="btn gold" data-quit>Back to the title</button></div>` : ""}</div>`;
    this.open(e); (c.querySelector("[data-x]") as HTMLElement).onclick = () => this.shut(); for (const i of c.querySelectorAll<HTMLInputElement>("[data-s]")) i.oninput = () => { s[i.dataset.s as "sfx"] = +i.value; this.h.applySettings(); }; for (const b of c.querySelectorAll<HTMLElement>("[data-q]")) b.onclick = () => { s.quality = b.dataset.q!; this.h.applySettings(); this.options(); }; for (const b of c.querySelectorAll<HTMLElement>("[data-b]")) b.onclick = () => { s.bubbles = b.dataset.b === "1"; this.h.applySettings(); this.options(); };
    for (const b of c.querySelectorAll<HTMLElement>("[data-fps]")) b.onclick = () => { s.fps = b.dataset.fps === "60" ? 60 : 30; this.h.applySettings(); this.options(); };
    const ag = c.querySelector<HTMLElement>("[data-again]"); if (ag) ag.onclick = () => { if (this.h.wishes.sandbox && !ag.dataset.sure) { ag.dataset.sure = "1"; ag.classList.add("sure"); ag.textContent = "This one goes. Sure?"; play("no"); return; } this.valleys(this.h.wishes.sandbox ? "freshbox" : "new"); };
    c.querySelector<HTMLElement>("[data-how]")!.onclick = () => this.book("how");
    const q = c.querySelector<HTMLElement>("[data-quit]"); if (q) q.onclick = () => { this.sheet?.remove(); this.sheet = null; this.h.quit(); };
  }
  /* which sort of valley. the first one is the one to begin with, and says so */
  valleys(kind: "new" | "freshbox", back?: () => void) {
    const e = el("div", "sheet"), c = el("div", "card box pickv"); e.append(c); let been: Record<string, [number, number]> = {}; try { been = JSON.parse(localStorage.getItem("pleasand3d.been") ?? "{}"); } catch { /* never mind */ } c.innerHTML = `<header><h2>${img("home")}Where shall it be?</h2><button class="sq" data-x aria-label="Back">${img("close")}</button></header><div class="body"><div class="vals">${LOOKS.map((l, k) => `<button data-l="${k}" class="${k ? "" : "first"}"><img src="${[meadow, dunes, skerries, moor][k]}" alt=""><b>${l.name}</b><span>${l.say}</span><em>${l.good}</em>${been[k] ? `<i class="been">${img("star")}${been[k][0]}${been[k][1] ? ` ${img("goldduck")}` : ""}</i>` : ""}</button>`).join("")}</div></div>`;
    this.open(e); e.dataset.keep = "1"; const away = () => { e.remove(); if (this.sheet === e) this.sheet = null; }; c.querySelector<HTMLElement>("[data-x]")!.onclick = () => { away(); play("click"); if (back) back(); else if (!this.playing) this.title(); };
    /* every valley is kept by itself. one that has somebody in it asks first */
    let kept: number[] = [];
    if (kind === "new" && !this.h.temporary) {
      const buttons = c.querySelectorAll<HTMLButtonElement>("[data-l]");
      for (const b of buttons) b.disabled = true;
      this.h.hasSave().then(q => {
        kept = q.looks;
        for (const b of buttons) { b.disabled = false; b.classList.toggle("kept", kept.includes(+b.dataset.l!)); }
        if (this.sheet === e && document.activeElement === document.body) buttons[0].focus();
      }).catch(() => { if (this.sheet === e) this.loadFailed(); });
    }
    for (const b of c.querySelectorAll<HTMLElement>("[data-l]")) b.onclick = () => { const n = +b.dataset.l!; if (!kept.includes(n)) { away(); this.h.start(kind, n); return; }
      c.querySelector(".ask")?.remove(); const q = el("div", "ask", `<span><b>${esc(LOOKS[n].name)}</b> is still there, just as you left it.</span><button class="btn gold" data-on>${img("play")}Go on</button><button class="btn" data-over>Start it over</button>`); c.querySelector(".body")!.prepend(q); play("click"); q.scrollIntoView({ block: "nearest" }); q.querySelector<HTMLElement>("[data-on]")!.onclick = () => { away(); this.h.start("continue", n); }; const o = q.querySelector<HTMLElement>("[data-over]")!; o.onclick = () => { if (!o.dataset.sure) { o.dataset.sure = "1"; o.classList.add("sure"); o.textContent = "That one goes. Sure?"; play("no"); return; } away(); this.h.start("new", n); }; q.querySelector<HTMLElement>("[data-on]")!.focus(); }; c.querySelector<HTMLElement>("[data-l]")!.focus();
  }
  /* nobody left to wish for anything */
  lost() {
    const v = this.h.v, w = this.h.wishes, e = el("div", "sheet low"), c = el("div", "card box"); if (this.sheet) this.shut(); this.h.hand.cancel(); c.style.width = "min(560px, 100% - 24px)"; e.append(c); play("no");
    c.innerHTML = `<header><h2>${img("heart")}THEY HAVE PACKED UP</h2></header><div class="body" style="text-align:center"><p style="font-size:1.15em">Three bad days, and nobody in the sky who cared. They took the kettle, and the duck.</p><p class="lead">It lasted ${Math.floor(v.year / (TPS * 60 * 14)) + 1 === 1 ? "not quite a year" : `into year ${Math.floor(v.year / (TPS * 60 * 14)) + 1}`}: ${w.kindly} wish${w.kindly === 1 ? "" : "es"} granted, ${w.seenOff} trouble${w.seenOff === 1 ? "" : "s"} seen off, ${w.stars} star${w.stars === 1 ? "" : "s"}.</p><p><button class="btn gold" data-r>One more chance: that last trouble again</button></p><p><button class="btn" data-n>A new valley</button> <button class="btn" data-q>Back to the title</button></p></div>`; this.open(e); e.dataset.keep = "1";
    const go = (k: string, f: () => void) => { c.querySelector<HTMLElement>(k)!.onclick = () => { this.sheet?.remove(); this.sheet = null; f(); }; }; go("[data-r]", () => this.h.start("retry")); c.querySelector<HTMLElement>("[data-n]")!.onclick = () => this.valleys("new", () => { this.root.append(e); this.sheet = e; }); go("[data-q]", () => this.h.quit());
  }
  /* first the duck, all round it, with everybody there and nothing in the way. then the words */
  win() {
    const v = this.h.v, s = v.sites.find(q => q.kind === "duck"); play("win"); this.E.game.classList.add("hush"); this.works(false); this.bag(false); this.site(null); if (this.sheet) this.shut(); this.h.hand.cancel(); this.h.hand.placing = null; this.h.hand.tool = "hand"; this.tools();
    if (s) { const [vx, vz] = v.land.village; this.h.hand.show(s.x + s.w / 2, s.y + 11, s.z + s.d / 2, 58, 0.4, true); this.h.hand.orbit = 0.42; let k = 0; for (const f of v.folk) if (f.mode === "ground" && !f.burning) { v.drop(f); f.inside = false; const a = Math.atan2(vx - s.x - 6, vz - s.z - 6) + (k++ - v.folk.length / 2) * 0.16, R = 13 + (k % 3) * 2.4, X = s.x + 6.5 + Math.sin(a) * R, Z = s.z + 6.5 + Math.cos(a) * R, y = v.nav.surface(Math.round(X), Math.round(Z)); if (y > 0) { f.x = f.ox = X; f.z = f.oz = Z; f.y = f.oy = y; } f.job = "cheer"; f.joy = 100; f.yaw = Math.atan2(s.x + 6.5 - f.x, s.z + 6.5 - f.z); v.say(f, k % 4 ? "saved" : "ooh", true); } }
    for (let k = 0; k < 34; k++) setTimeout(() => { if (this.h.v === v && s) v.rocket(clamp(s.x + 6 + (Math.random() - 0.5) * 56, 3, W - 4), clamp(s.z + 6 + (Math.random() - 0.5) * 56, 3, D - 4)); }, 300 + k * 330);
    this.banner("THE GOLDEN DUCK", "it is enormous, it is gold, and it is a duck", "ok", 5, 7600);
    setTimeout(() => { this.h.hand.orbit = 0; if (s && this.h.v === v) { this.h.hand.show(s.x + s.w / 2, s.y + 2, s.z + s.d / 2, 78, 0.35, true); } this.E.game.classList.remove("hush"); if (this.h.v === v && this.playing) this.won(); }, 12500);
  }
  private won() {
    const v = this.h.v, w = this.h.wishes, e = el("div", "sheet low"), c = el("div", "card box"); c.style.width = "min(620px, 100% - 24px)"; e.append(c);
    c.innerHTML = `<div class="body" style="text-align:center"><p style="font-size:1.2em;color:var(--gold)">They did it. It is enormous, it is gold, and it is a duck.</p><p class="lead">${v.folk.length} people, ${v.count("house")} houses, ${v.ideas.size} ideas, ${w.found.size} discoveries and ${w.stars} stars. ${v.best ? `The furthest anybody was thrown was ${Math.round(v.best)} paces.` : "Nobody was thrown anywhere, which is remarkable."} ${v.deaths ? `${v.deaths} of them ${v.deaths === 1 ? "is" : "are"} watching from slightly higher up.` : "And nobody died!"}</p><p>And now that they can see so far, somebody has looked up. <b>The troubles get bigger from here</b>, and so do the wishes.</p><button class="btn gold">Carry on</button></div>`; this.open(e); e.dataset.keep = "1"; (c.querySelector(".btn") as HTMLElement).onclick = () => this.shut();
  }
}
