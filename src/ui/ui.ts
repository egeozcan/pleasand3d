/* everything flat: the bar of tools, what they wish for, what has happened, who is saying what, the book and the title. */
import * as THREE from "three";
import type { Valley, Folk } from "../game/valley.ts";
import { TPS } from "../game/valley.ts";
import { DISCOVERIES, UNLOCKS, type ToolId, type Wish, type Wishes } from "../game/wishes.ts";
import { IDEAS } from "../game/ideas.ts";
import { TOOL, TOOLS } from "./tools.ts";
import * as plans from "../game/plans.ts";
import type { SiteKind } from "../game/plans.ts";
import type { IdeaId } from "../game/ideas.ts";
import type { Want } from "../game/valley.ts";
import { img } from "./icons.ts";
import type { Hand } from "./hand.ts";
import { fx, level, play, vol } from "./audio.ts";
import { clamp } from "../sim/util.ts";
import logo from "../../art/pleasand.png";
import "./style.css";
void fx;
const IDEA_ICON: Record<string, string> = { farming: "wheat", buckets: "bucket", lanterns: "lamp", forestry: "tree", masonry: "brick", fishing: "fish", coats: "scarf", milling: "mill", watch: "bell", rockets: "firework", goldwork: "goldduck" };
const FOUND_ICON: Record<string, string> = { tree: "tree", steam: "water", fly: "peasant", chute: "peasant", space: "star", duckfly: "duck", duckling: "duck", boom: "gunpowder", bounce: "moss", honey: "honey", glass: "glass", obsidian: "stone", pop: "popseed", freeze: "ice", melt: "match", gold: "gold", firework: "firework", bath: "soap", acid: "acid", gas: "gas", thermite: "thermite", clone: "cloner", moss: "moss", meteor: "meteor" };
/* what can be ordered, and what somebody has to have thought of first */
const WORKS: { kind: SiteKind; name: string; icon: string; idea?: IdeaId; text: string }[] = [
  { kind: "house", name: "House", icon: "home", text: "Two beds. Burns nicely." }, { kind: "stonehouse", name: "Stone house", icon: "brick", idea: "masonry", text: "Two beds, and fire can't touch it." },
  { kind: "farm", name: "Wheat field", icon: "wheat", idea: "farming", text: "Food. Wants rain." }, { kind: "lamp", name: "Lantern", icon: "lamp", idea: "lanterns", text: "Light by night." },
  { kind: "mill", name: "Windmill", icon: "mill", idea: "milling", text: "Twice the bread." }, { kind: "tower", name: "Watchtower", icon: "bell", idea: "watch", text: "Longer warning of trouble." }, { kind: "duck", name: "The Golden Duck", icon: "goldduck", idea: "goldwork", text: "The point of it all." },
];
/* a finger has no right button, and no space bar */
const touchy = matchMedia("(pointer: coarse)").matches;
const phrase = (s: string) => !touchy ? s : s.replace("Drag with the right mouse button to turn it, and scroll to get closer.", "Drag with two fingers to turn it, and pinch to get closer.").replace("WASD and Q, E work as well.", "One finger on the ground slides the view.").replace("Hold the mouse button down on them, move the mouse up, and let go when you like.", "Hold a finger on them, then hold HOLD TO LIFT with another.").replace(/swing the mouse/g, "swing your finger").replace(/hold, lift with SPACE,/g, "hold, use HOLD TO LIFT,").replace(/ · SHIFT: straight/g, "").replace(/SPACE lifts/g, "flick to throw").replace(/T turns the house round\./g, "").replace(/Hold the button/g, "Hold").replace(/\bClick\b/g, "Tap").replace(/\bclick\b/g, "tap");
export interface Settings { sfx: number; music: number; quality: string; bubbles: boolean; }
export interface UIHost { v: Valley; wishes: Wishes; hand: Hand; settings: Settings; speed: number; setSpeed(n: number): void; start(kind: "new" | "continue" | "sandbox" | "freshbox"): void; hasSave: () => Promise<{ valley: boolean; sandbox: boolean }>; quit(): void; applySettings(): void; }
const el = (tag: string, cls = "", html = "", id = "") => { const e = document.createElement(tag); if (cls) e.className = cls; if (id) e.id = id; if (html) e.innerHTML = html; return e; };
const set = (e: Element, h: string) => { if ((e as unknown as { _h?: string })._h !== h) { (e as unknown as { _h?: string })._h = h; e.innerHTML = h; } };
const esc = (s: string) => s.replace(/[<&]/g, c => (c === "<" ? "&lt;" : "&amp;"));

export class UI {
  h: UIHost; root: HTMLElement; cam: THREE.PerspectiveCamera; playing = false; sheet: HTMLElement | null = null; focus: string | null = null;
  private E: Record<string, HTMLElement> = {}; private says = new Map<number, HTMLElement>(); private marks = new Map<string, HTMLElement>(); private cards = new Map<string, HTMLElement>(); private toastQ: (() => HTMLElement)[] = []; private toastN = 0; private newsAt = 0; private t = 0; private stockWas = ""; private tagF: HTMLElement; private newInBook = 0; private hoverTool: ToolId | null = null; private p = new THREE.Vector3(); private newsN = 0; private lastNews: unknown = null; private tipT = 0;
  constructor(h: UIHost, root: HTMLElement, cam: THREE.PerspectiveCamera) {
    this.h = h; this.root = root; this.cam = cam; const E = this.E;
    root.append((E.over = el("div", "", "", "over")), (E.game = el("div", "hide")));
    E.game.append(
      (E.flash = el("div", "", "", "flash")),
      (E.top = el("div", "", `<div class="box" id="town"></div><div class="box" id="when"></div><div id="right"><div class="box" id="speed"></div><button class="box sq" id="bookb" title="The book (B)">${img("book")}</button><button class="box sq" id="gearb" title="Settings (Esc)">${img("gear")}</button></div>`, "top")),
      (E.wishes = el("div", "", "", "wishes")), (E.side = el("div", "", "", "side")),
      (E.dock = el("div", "", `<div class="box" id="tip"></div><div class="box" id="bar"><div id="stars"></div><div id="tools"></div><div id="size"><button title="Bigger ( ] or shift + wheel )" aria-label="Bigger brush">+</button><div class="dot"><i></i></div><button title="Smaller ( [ )" aria-label="Smaller brush">−</button></div></div>`, "dock")),
      (E.lift = el("button", "box hide", "HOLD<br>TO LIFT", "liftup")), (E.carry = el("div", "box hide", "", "carry")), (E.banner = el("div", "", "", "banner")),
    );
    E.side.append((E.toasts = el("div", "", "", "toasts")), (E.news = el("div", "", "", "news")));
    for (const id of ["town", "when", "speed", "tip", "stars", "tools", "size", "bookb", "gearb"]) E[id] = root.querySelector("#" + id)!;
    this.tagF = el("div", "box tag hide"); E.over.append(this.tagF);
    [[0, "pause", "Pause (P)"], [1, "play", "Normal speed"], [2, "fast", "Twice as fast"], [4, "fast", "Four times as fast"]].forEach(([n, i, t]) => { const b = el("button", "", n === 4 ? `<span style="display:flex">${img(i as string)}</span>` : img(i as string)); b.title = t as string; b.setAttribute("aria-label", t as string); b.dataset.n = String(n); if (n === 4) (b.querySelector(".px") as HTMLElement).style.cssText = "width:28px;height:22px"; b.onclick = () => { h.setSpeed(n as number); play("click"); }; E.speed.append(b); });
    const [up, , dn] = [...E.size.children] as HTMLElement[]; up.onclick = () => { h.hand.setSize(h.hand.size + 1); play("click"); }; dn.onclick = () => { h.hand.setSize(h.hand.size - 1); play("click"); };
    E.town.onclick = e => { const b = (e.target as HTMLElement).closest<HTMLElement>("[data-w]"); if (!b) return; const k = b.dataset.w as Want, v = h.v; v.first = v.first === k ? null : k; play(v.first ? "tool" : "click"); v.tell(v.first ? `everybody: ${k} first!` : "everybody: as you were", "good"); for (const f of v.folk) if (v.first && f.mode === "ground" && !f.inside && !["eat", "warm", "burning"].includes(f.job) && Math.random() < 0.7) v.drop(f); this.slowT = 0; };
    h.hand.onPlaced = f => { if (f) this.placed(); };
    E.bookb.onclick = () => this.book(); E.gearb.onclick = () => this.options();
    E.lift.onpointerdown = e => { e.preventDefault(); h.hand.keys.add("Space"); }; E.lift.onpointerup = E.lift.onpointercancel = E.lift.onpointerleave = () => h.hand.keys.delete("Space");
    addEventListener("keydown", e => {
      if (e.repeat || !this.playing && !this.sheet) return;
      if (e.code === "Escape") { if (h.hand.placing) this.stopPlacing(); else if (this.workE) this.works(false); else if (this.bagE) this.bag(false); else if (this.sheet) this.shut(); else this.options(); return; }
      if (this.sheet) return;
      if (e.code === "KeyB") this.book(); else if (e.code === "KeyP") h.setSpeed(h.speed ? 0 : 1); else if (e.code === "BracketRight") h.hand.setSize(h.hand.size + 1); else if (e.code === "BracketLeft") h.hand.setSize(h.hand.size - 1);
      else if (e.code === "Tab") { e.preventDefault(); this.nextWish(); } else if (e.code === "KeyM") { const on = vol.sfx > 0 || vol.music > 0; h.settings.sfx = on ? 0 : 0.8; h.settings.music = on ? 0 : 0.6; h.applySettings(); }
      else if (/^Digit\d$/.test(e.code)) { const k = (+e.code[5] + 9) % 10, w = this.h.wishes, o = this.hoverTool; if (this.bagE && o && w.unlocked.has(w.bar[k])) { const was = w.bar[k], q = w.bar.indexOf(o); if (q >= 0) w.bar[q] = was; w.bar[k] = o; w.spare = w.spare.filter(t => t !== o); this.hoverTool = null; this.bag(true); play("tool"); } else if (w.unlocked.has(w.bar[k])) this.pick(w.bar[k]); }
      else if (e.code === "KeyG") this.bag(); else if (e.code === "KeyH") this.works(); else if (e.code === "KeyT" && h.hand.placing) { h.hand.placing.turn++; play("click"); }
    });
    addEventListener("wheel", e => { const q = (e.target as HTMLElement).closest?.("#tools"); if (q) q.scrollLeft += e.deltaY; }, { passive: true });
    h.hand.onTool = () => this.tools();
  }
  pick(id: ToolId) {
    const w = this.h.wishes; this.h.hand.placing = null; this.h.hand.tool = id; w.fresh.delete(id); play("click"); if (!w.bar.includes(id) && !w.spare.includes(id)) { w.spare.push(id); if (w.spare.length > 3) w.spare.shift(); }
    this.hoverTool = null; this.works(false); this.bag(false); this.tip();
  }
  reset() { for (const m of [this.says, this.marks, this.cards]) { for (const e of m.values()) e.remove(); m.clear(); } this.E.news.innerHTML = ""; this.E.toasts.innerHTML = ""; this.toastQ = []; this.toastN = 0; this.newsAt = this.h.v.news.length; this.lastNews = this.h.v.news.at(-1); this.focus = null; this.newInBook = 0; this.E.banner.innerHTML = ""; this.works(false); this.bag(false); this.tip(); }

  tools() {
    const w = this.h.wishes, g: string[] = [], on = this.h.hand.tool, want = new Set(w.open.filter(q => !q.done && q.tool && (q.trouble || q.id === this.focus || w.open.length < 2)).map(q => q.tool));
    const cell = (id: ToolId, key: string) => `<button class="tool ${id === on && !this.workE && !this.h.hand.placing ? "on" : ""} ${w.fresh.has(id) ? "fresh" : ""} ${want.has(id) && id !== on ? "want" : ""}" data-t="${id}" aria-label="${TOOL[id].name}">${key ? `<span class="key">${key}</span>` : ""}${img(TOOL[id].icon)}</button>`;
    w.bar.forEach((id, k) => g.push(w.unlocked.has(id) ? cell(id, String((k + 1) % 10)) : `<button class="tool lock" data-l="${id}" aria-label="locked"><span class="key">${(k + 1) % 10}</span>${img("lock")}<small>★${UNLOCKS.find(u => u[0] === id)![1]}</small></button>`));
    const more = TOOLS.filter(t => w.unlocked.has(t.id) && !w.bar.includes(t.id)); w.spare = w.spare.filter(id => !w.bar.includes(id));
    if (more.length) { g.push(`<div class="sep"></div>`); for (const id of w.spare) g.push(cell(id, "")); const nw = more.filter(t => w.fresh.has(t.id)).length, wb = more.some(t => want.has(t.id) && !w.spare.includes(t.id)); g.push(`<button class="tool bag ${this.bagE ? "on" : ""} ${wb ? "want" : ""}" data-bag aria-label="All the other tools" title="All the other tools (G)"><span class="key">G</span>${img("bag")}<small>${more.length}</small>${nw ? `<em>${nw}</em>` : ""}</button>`); }
    if (!w.sandbox || w.stars >= 0) g.splice(1, 0, `<button class="tool build ${this.workE || this.h.hand.placing ? "on" : ""} ${this.newWork ? "fresh" : ""} ${w.open.some(q => q.id === "plot" && !q.done) && !this.workE && !this.h.hand.placing ? "want" : ""}" data-build aria-label="Build" title="Tell them what to build (H)"><span class="key">H</span>${img("home")}<small>BUILD</small></button>`);
    const T = this.E.tools; if ((T as unknown as { _h?: string })._h !== g.join("")) { set(T, g.join("")); this.wire(T); const b = T.querySelector<HTMLElement>("[data-bag]"); if (b) b.onclick = () => { this.works(false); this.bag(); }; T.querySelector<HTMLElement>("[data-build]")!.onclick = () => this.works(); if (T.scrollWidth > T.clientWidth + 4 && this.shownTool !== on) { this.shownTool = on; T.querySelector<HTMLElement>(".tool.on")?.scrollIntoView({ inline: "center", block: "nearest" }); } }
    const s = 4 + this.h.hand.size * 2.2; const d = this.E.size.querySelector("i")!; d.style.width = d.style.height = s + "px";
  }
  private wire(T: HTMLElement) {
    for (const b of T.querySelectorAll<HTMLElement>("[data-t]")) { const id = b.dataset.t as ToolId; b.onclick = () => this.pick(id); b.onpointerenter = e => { if (e.pointerType === "mouse") { this.hoverTool = id; this.tip(); } }; b.onpointerleave = () => { this.hoverTool = null; this.tipT = 0; }; }
    for (const b of T.querySelectorAll<HTMLElement>("[data-l]")) { const id = b.dataset.l as ToolId; const f = () => { set(this.E.tip, `<b>${TOOL[id].name}</b>: ${TOOL[id].text} <span>★ ${UNLOCKS.find(u => u[0] === id)![1]} stars. Wishes and discoveries earn them.</span>`); this.E.tip.classList.remove("hide"); this.tipT = 5; }; b.onclick = () => { f(); play("no"); }; b.onpointerenter = f; b.onpointerleave = () => { this.tipT = 0; }; }
  }
  /* ---- orders ---- */
  private workE: HTMLElement | null = null; private newWork = false; private shownTool = "";
  private price(k: SiteKind) { const p = plans.of(k, 0), s = this.h.v.stock, c = (i: string, n: number, have: number) => n ? `<i class="${have < n ? "short" : ""}">${img(i)}${n}</i>` : ""; return c("wood", p.wood, s.wood) + c("stone", p.stone, s.stone) + c("gold", p.gold, s.gold); }
  works(open = !this.workE) {
    this.workE?.remove(); this.workE = null; if (open) {
      this.bagE?.remove(); this.bagE = null; this.newWork = false; this.h.hand.placing = null; const v = this.h.v, e = el("div", "box", "", "works"); this.workE = e;
      set(e, `<header><b>What shall they build?</b><span>they fetch what is missing by themselves</span></header><div class="list">${WORKS.map(q => { const ok = !q.idea || v.ideas.has(q.idea) || this.h.wishes.sandbox, one = (q.kind === "mill" || q.kind === "tower" || q.kind === "duck") && v.count(q.kind) > 0, n = v.sites.filter(s => s.kind === q.kind && s.once).length; return ok && !one ? `<button class="work" data-k="${q.kind}">${img(q.icon)}<b>${q.name}${n ? ` <em>${n}</em>` : ""}</b><span>${q.text}</span><div class="cost">${this.price(q.kind)}</div></button>` : `<div class="work no">${img(one ? q.icon : "lock")}<b>${one ? q.name : "?"}</b><span>${one ? "One is enough." : "Nobody has had the idea: " + IDEAS.find(i => i.id === q.idea)!.hint + "."}</span></div>`; }).join("")}</div>`);
      this.E.dock.prepend(e); play("click");
      for (const b of e.querySelectorAll<HTMLElement>("[data-k]")) b.onclick = () => { this.h.hand.placing = { kind: b.dataset.k as SiteKind, look: Math.floor(Math.random() * 6), turn: 0 }; this.works(false); play("tool"); this.placeTip(); };
    }
    this.tools();
  }
  private placeTip() { const q = WORKS.find(k => k.kind === this.h.hand.placing!.kind)!; set(this.E.tip, `<b>${q.name}</b>: ${touchy ? "touch the ground, slide it about, and let go to build it there." : "click where it should go. <span>T turns it · SHIFT places several · ESC never mind</span>"}`); this.E.tip.classList.remove("hide"); this.tipT = 999; }
  private stopPlacing() { this.h.hand.placing = null; play("click"); this.tipT = 0; this.tools(); }
  private placed() { if (!this.h.hand.placing) this.tipT = 0; this.tools(); }
  /* once in a while something deserves to be said in large letters */
  private banner(big: string, small: string, cls = "", stars = 0, ms = 3600) {
    const B = this.E.banner; B.innerHTML = `<div class="${cls}"><b>${esc(big)}</b><span>${esc(small)}</span>${stars ? `<p>${Array(stars).fill(img("star")).join("")}</p>` : ""}</div>`; const e = B.firstElementChild!;
    e.animate([{ transform: "scale(.4)", opacity: 0 }, { transform: "scale(1.08)", opacity: 1, offset: 0.07 }, { transform: "scale(1)", offset: 0.12 }, { transform: "scale(1)", opacity: 1, offset: 0.88 }, { transform: "translateY(-24px)", opacity: 0 }], { duration: ms }).onfinish = () => e.remove();
  }
  /* everything else there is, by kind, and what is still to come */
  private bagE: HTMLElement | null = null;
  bag(open = !this.bagE) {
    this.bagE?.remove(); this.bagE = null; this.hoverTool = null; if (this.tipT > 900 && !this.h.hand.placing) this.tipT = 0; if (open) {
      this.workE?.remove(); this.workE = null;
      const w = this.h.wishes, e = el("div", "box", "", "bag"), groups = [...new Set(TOOLS.map(t => t.group))]; this.bagE = e;
      set(e, `<header><b>The bag</b><span>point at a tool and press 1 to 0 to give it that key</span></header><div class="groups">` + groups.map(q => { const l = TOOLS.filter(t => t.group === q && !w.bar.includes(t.id)); return l.length ? `<div class="gr"><i>${q}</i><div>${l.map(t => w.unlocked.has(t.id) ? `<button class="big ${w.fresh.has(t.id) ? "fresh" : ""} ${t.id === this.h.hand.tool ? "on" : ""}" data-t="${t.id}">${img(t.icon)}<span>${t.name}</span></button>` : `<button class="big no" data-l="${t.id}">${img("lock")}<span>★ ${UNLOCKS.find(u => u[0] === t.id)![1]}</span></button>`).join("")}</div></div>` : ""; }).join("") + "</div>");
      this.E.dock.prepend(e); this.wire(e); play("click");
    }
    this.tools();
  }
  tip() { const t = TOOL[this.hoverTool ?? this.h.hand.tool]; set(this.E.tip, phrase(`<b>${t.name}</b>: ${t.text} <span>${t.tip}</span>`)); this.E.tip.classList.remove("hide"); this.tipT = this.hoverTool ? 999 : 4.5; }

  /* ---- announcements ---- */
  private toast(cls: string, ic: string, small: string, big: string, text: string, ms: number, click?: () => void) {
    this.toastQ.push(() => { const e = el(click ? "button" : "div", "box toast " + cls, `${img(ic)}<div><small>${small}</small><b>${esc(big)}</b><span>${text}</span></div>`); let gone = false; const bye = () => { if (gone) return; gone = true; e.classList.add("bye"); setTimeout(() => { e.remove(); this.toastN--; }, 450); }; if (click) e.onclick = () => { click(); bye(); }; setTimeout(bye, ms); return e; });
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
      else if (b.k === "wish") { play("fanfare"); this.tools(); const q = w.open.find(o => o.id === b.s); if (q && !q.trouble) this.banner(q.title, q.id === "look" ? "that's all there is to it" : q.verdict ?? `${q.who[0] + q.who.slice(1).toLowerCase()} got ${/^(THE|THREE|EVERY)/.test(q.who) ? "their" : "a"} wish`, "ok", q.stars, 2800); }
      else if (b.k === "verdict") { const n = b.n ?? 0; this.banner(n > 1 ? "THE VILLAGE IS SAFE" : n ? "THAT WAS CLOSE" : "TOO LATE", b.s, n > 1 ? "ok" : n ? "" : "lost", n, 5200); play(n ? "win" : "no"); if (!n) { this.E.flash.classList.add("on"); setTimeout(() => this.E.flash.classList.remove("on"), 1200); } }
      else if (b.k === "gain") { const e = el("div", "gain", `+${b.n} ${img(b.s)}`), W = this.root.clientWidth, H = this.root.clientHeight; this.E.over.append(e); if (this.place(e, b.x!, b.y!, b.z!, W, H)) { const at = e.style.transform; e.animate([{ transform: at, opacity: 1 }, { transform: at + " translateY(-46px)", opacity: 1, offset: 0.7 }, { transform: at + " translateY(-60px)", opacity: 0 }], { duration: 1300 }).onfinish = () => e.remove(); } else e.remove(); }
      else if (b.k === "tool") { const t = TOOL[b.s as ToolId]; if (t) this.toast("gift", t.icon, "NEW TOOL · click to try it", t.name, t.text, 7500, () => this.pick(t.id)); play("tool"); this.tools(); }
      else if (b.k === "paces") { const e = el("div", "paces", `${b.n} paces!${b.s ? "<small>the furthest yet</small>" : ""}`), W = this.root.clientWidth, H = this.root.clientHeight; this.E.game.append(e); this.place(e, b.x!, b.y! + 5, b.z!, W, H); e.style.display = ""; const at = e.style.transform || `translate(${W / 2}px,${H * 0.4}px) translate(-50%,-100%)`; e.animate([{ transform: at + " scale(.3)", opacity: 0 }, { transform: at + " scale(1.25)", opacity: 1, offset: 0.12 }, { transform: at + " scale(1)", opacity: 1, offset: 0.7 }, { transform: at + " translateY(-50px)", opacity: 0 }], { duration: 2400 }).onfinish = () => e.remove(); if (b.s && (b.n ?? 0) > 25) play("star"); }
      else if (b.k === "found") { const d = DISCOVERIES.find(q => q.id === b.s)!; this.toast("", FOUND_ICON[d.id] ?? "star", w.sandbox ? "DISCOVERY" : "DISCOVERY · +1 star", d.name, `${[...w.found].indexOf(b.s as never) + 1 || w.found.size} of ${DISCOVERIES.length} found. The rest are in the book.`, 4600); this.newInBook++; }
      else if (b.k === "level") { this.toast("", "home", "YOUR VALLEY IS NOW", b.s, `${this.h.v.folk.length} people call it home.${w.sandbox ? "" : " +1 star"}`, 5200); play("fanfare"); }
      else if (b.k === "trouble") { const q = w.open.find(o => o.id === b.s); if (q) { play("no"); this.banner(q.title, "trouble is on its way", "lost", 0, 3600); this.focus = q.id; if (!this.h.hand.down && !this.h.hand.held && !this.sheet) this.go(q, true); } this.E.flash.classList.add("on"); setTimeout(() => this.E.flash.classList.remove("on"), 900); }
      else if (b.k === "newwish") { play("wish"); if (!this.focus || !w.open.some(o => o.id === this.focus && !o.done)) this.focus = w.open.slice().reverse().find(o => !o.done)?.id ?? null; this.tools(); }
      else if (b.k === "win") this.win();
    }
    w.bag.length = 0;
    if (this.toastN < 1 && this.toastQ.length) { this.E.toasts.append(this.toastQ.shift()!()); this.toastN++; }
  }
  go(w: Wish, quiet = false) {
    this.focus = w.id; const f = w.frame?.(), p = w.where?.(), H = this.h.hand; if (f) H.show(f[0], f[1], f[2], f[3], f[4], f[1] > 40); else if (p) H.show(p[0], p[1] - 4, p[2], 62, 0.62); if (!quiet) play("click"); this.tools();
  }
  private nextWish() { const o = this.h.wishes.open.filter(w => !w.done); if (!o.length) return; const bad = o.find(w => w.trouble); if (bad && this.focus !== bad.id) { this.go(bad); return; } const k = o.findIndex(w => w.id === this.focus); this.go(o[(k + 1) % o.length]); }

  private cardsUp() {
    const open = this.h.wishes.open; if (this.focus && !open.some(o => o.id === this.focus && !o.done)) this.focus = open.find(o => o.trouble && !o.done)?.id ?? open.find(o => !o.done)?.id ?? null; if (!this.focus) this.focus = open.find(o => !o.done)?.id ?? null;
    for (const [id, e] of this.cards) if (!open.some(o => o.id === id)) { e.animate([{}, { transform: "translateX(-110%)", opacity: 0 }], { duration: 300 }).onfinish = () => e.remove(); this.cards.delete(id); }
    for (const w of open) {
      let c = this.cards.get(w.id);
      if (!c) { c = el("div", "box wish"); c.tabIndex = 0; const goer = () => this.go(w); c.onclick = goer; c.onkeydown = e => { if (e.key === "Enter") goer(); }; this.cards.set(w.id, c); if (w.trouble) this.E.wishes.prepend(c); else this.E.wishes.append(c); }
      const f = this.focus === w.id && !w.done; c.className = `box wish ${f ? "" : "small"} ${w.trouble ? "trouble" : ""} ${w.failed ? "failed" : w.done ? "done" : ""}`; const T = w.tool && TOOL[w.tool], can = T && this.h.wishes.unlocked.has(T.id), late = this.h.v.tick - w.born > TPS * 22;
      set(c, `<div class="who"><span>${esc(w.trouble ? "TROUBLE" : w.who + (/^(THE|FIRST|EVERY|THREE)/.test(w.who) ? "" : " WISHES"))}</span><span>${w.done ? "" : Array(w.stars).fill(img("star")).join("")}</span></div><h3>${w.failed ? "✗ " : w.done ? "✓ " : ""}${esc(w.title)}</h3>${w.verdict ? `<p class="verdict">${esc(w.verdict)}</p>` : `<p>${esc(phrase(w.text))}</p>${late || w.trouble ? `<p class="hint">${esc(phrase(w.hint))}</p>` : ""}`}${can ? `<button class="do" data-tool="${T.id}">${img(T.icon)} take the ${T.name.toLowerCase()}</button>` : w.id === "plot" || w.id === "houses" ? `<button class="do" data-works>${img("home")} build</button>` : ""}<div class="prog"><div class="bar"><i></i></div>${w.need > 1 ? `<div class="n">${w.trouble || w.need === 100 ? Math.floor((w.have / w.need) * 100) + "%" : Math.floor(Math.min(w.have, w.need)) + " / " + w.need}</div>` : ""}</div>`);
      (c.querySelector(".bar i") as HTMLElement).style.transform = `scaleX(${clamp(w.have / w.need, 0, 1)})`; const b = c.querySelector<HTMLElement>(".do"); if (b) b.onclick = e => { e.stopPropagation(); if (T) this.pick(T.id); else this.works(true); };
    }
  }
  /* a few times a second */
  private slow() {
    const v = this.h.v, w = this.h.wishes, E = this.E, s = v.stock, low = s.food < v.folk.length * 0.4 && v.tick > TPS * 60;
    /* built once, and only the numbers change after that: a button that is swapped for a new one under a finger is a button that does not work */
    set(E.town, `<div class="name"><b></b></div><div class="chips"><div class="chip" data-c="people">${img("people")}<span></span></div>${(["food", "wood", "stone"] as const).map(k => `<button class="chip" data-c="${k}" data-w="${k}" title="${k[0].toUpperCase() + k.slice(1)}. Click: everybody goes for ${k} first">${img(k)}<span></span></button>`).join("")}<div class="chip" data-c="gold" title="Gold">${img("gold")}<span></span></div></div>`);
    const put = (e: HTMLElement, t: string) => { if (e.textContent !== t) e.textContent = t; }; put(E.town.querySelector("b")!, w.sandbox ? "sandbox" : w.rank);
    for (const c of E.town.querySelectorAll<HTMLElement>("[data-c]")) { const k = c.dataset.c as "people" | "food" | "wood" | "stone" | "gold"; put(c.querySelector("span")!, String(k === "people" ? v.folk.length : s[k])); c.classList.toggle("low", k === "food" && !!low); c.classList.toggle("first", v.first === k); if (k === "gold") c.classList.toggle("hide", !s.gold && !v.seenOf.gold); if (k === "people") c.title = `People. There are ${v.beds} beds. The more stars you have, the more people hear of the valley`; }
    const se = v.season, ic = { summer: "sun", autumn: "leaf", winter: "flake", spring: "blossom" }[se], L = { summer: 300, autumn: 180, winter: 180, spring: 180 }[se], left = v.seasonLeft, nx = { summer: "autumn", autumn: "winter", winter: "spring", spring: "summer" }[se], h = v.hour;
    set(E.when, `${img(ic)}<div class="dial"><div>${se} <span style="color:var(--dim)">· ${h < 0.2 || h > 0.86 ? "night" : h < 0.32 ? "morning" : h < 0.68 ? "day" : "evening"}</span></div><div class="bar"><i style="background:${left < 40 && se === "autumn" ? "#6fd3ff" : "var(--gold)"};transition:none;transform:scaleX(${(1 - left / L).toFixed(2)})"></i></div></div>`); E.when.title = `${Math.ceil(left / 60)} minute${left > 60 ? "s" : ""} until ${nx}`;
    for (const b of E.speed.children) b.classList.toggle("on", +(b as HTMLElement).dataset.n! === this.h.speed);
    const n = w.next, prev = UNLOCKS.filter(u => w.unlocked.has(u[0])).reduce((a, u) => Math.max(a, u[1]), 0); set(E.stars, w.sandbox ? "" : `${img("star")}<b>${w.stars}</b>${n ? `<div class="bar"><i style="transform:scaleX(${clamp((w.stars - prev) / Math.max(1, n[1] - prev), 0, 1)})"></i></div>` : ""}`); E.stars.title = n ? `${w.stars} stars. Next: ${TOOL[n[0]].name} at ${n[1]}. More stars bring more people, too.` : "Every tool is yours"; E.stars.classList.toggle("hide", w.sandbox);
    set(E.bookb, img("book") + (this.newInBook ? `<em>${this.newInBook}</em>` : ""));
    /* (the list of news is cut short as it grows, so look for where we left off) */
    let k = this.lastNews ? v.news.indexOf(this.lastNews as never) + 1 : 0; void this.newsAt; for (; k < v.news.length; k++) { const q = v.news[k]; this.lastNews = q; const e = el("div", q.k, esc(q.s)); E.news.append(e); this.newsN++; if (q.k === "idea") { play("idea"); const id = IDEAS.find(i => q.s.endsWith(i.name.toUpperCase())); if (id) { const can = WORKS.find(k => k.idea === id.id); if (can) this.newWork = true; this.toast(can ? "gift" : "", IDEA_ICON[id.id], can ? "NEW TO BUILD · click for the list" : "THEY HAVE HAD AN IDEA", id.name, id.got, 5600, can ? () => this.works(true) : undefined); this.newInBook++; } } setTimeout(() => { e.style.opacity = "0"; setTimeout(() => e.remove(), 1200); }, 9000); while (E.news.children.length > 3) E.news.firstChild!.remove(); }
    this.stockWas = ""; void this.stockWas; this.tools();
  }

  /* ---- things that hang in the air ---- */
  private place(e: HTMLElement, x: number, y: number, z: number, W: number, H: number, ax = 0.5, ay = 1) { const p = this.p.set(x, y, z).project(this.cam), on = p.z < 1 && Math.abs(p.x) < 1.05 && Math.abs(p.y) < 1.08; if (on) e.style.transform = `translate(${((p.x * 0.5 + 0.5) * W).toFixed(1)}px,${((-p.y * 0.5 + 0.5) * H).toFixed(1)}px) translate(${-ax * 100}%,${-ay * 100}%)`; e.style.display = on ? "" : "none"; return on; }
  frame(dt: number, al: number) {
    const v = this.h.v, O = this.E.over, W = this.root.clientWidth, H = this.root.clientHeight, hand = this.h.hand; this.t += dt;
    /* who is talking: the nearest few */
    const talk = this.h.settings.bubbles && this.playing ? v.folk.filter(f => f.sayT > 0).slice(-4) : [], ids = new Set(talk.map(f => f.id)); for (const [id, e] of this.says) if (!ids.has(id)) { e.remove(); this.says.delete(id); }
    for (const f of talk) { let e = this.says.get(f.id); if (!e) { e = el("div", "say"); O.append(e); this.says.set(f.id, e); hand.sfx("babble", f, 190 + (f.id * 53) % 210); } const t = esc(f.say); if (e.textContent !== f.say) { set(e, t); e.classList.toggle("shout", f.say === f.say.toUpperCase() && /[A-Z]/.test(f.say)); } this.place(e, f.ox + (f.x - f.ox) * al, f.oy + (f.y - f.oy) * al + (f.anim === "sleep" ? 3 : 6), f.oz + (f.z - f.oz) * al, W, H); }
    /* where the wishes are */
    if (this.playing) {
      const show = this.h.wishes.open.filter(w => !w.done && (w.id === this.focus || w.trouble) && w.where?.()); for (const [id, e] of this.marks) if (!show.some(w => w.id === id)) { e.remove(); this.marks.delete(id); }
      for (const w of show) { let e = this.marks.get(w.id); if (!e) { e = el("button", "mark", img("arrow")); e.setAttribute("aria-label", "go to: " + w.title); e.onclick = () => this.go(w); O.append(e); this.marks.set(w.id, e); } e.classList.toggle("trouble", !!w.trouble); const q = w.where!()!, p = this.p.set(q[0], q[1], q[2]).project(this.cam), off = p.z > 1 || Math.abs(p.x) > 0.95 || Math.abs(p.y) > 0.9; e.classList.toggle("edge", off); e.style.display = "";
        if (off) { let x = p.x, y = -p.y; if (p.z > 1) { x = -x; y = 1; } const m = Math.max(Math.abs(x) / 0.94, Math.abs(y) / 0.72, 0.001); x /= m; y /= m; e.style.transform = `translate(${(x * 0.5 + 0.5) * W}px,${(y * 0.5 + 0.5) * H}px) translate(-50%,-50%) rotate(${Math.atan2(y * H, x * W) - Math.PI / 2}rad)`; } else e.style.transform = `translate(${(p.x * 0.5 + 0.5) * W}px,${(-p.y * 0.5 + 0.5) * H}px) translate(-50%,-100%)`; }
      /* whoever is under the hand */
      const P = !hand.held && !hand.down && hand.inside ? hand.prey : null, CL = hand.cloud ?? hand.overCloud, fol = hand.follow ? v.folk.find(f => f.id === hand.follow) : null, F = P?.kind === "folk" ? (P.b as Folk) : !P ? fol : null;
      if (F && F.mode === "air" && F.thrown && fol === F) { set(this.tagF, `<b style="font-size:1.5em">${Math.round(Math.hypot(F.x - F.fromX, F.z - F.fromZ))}</b> paces`); this.tagF.classList.remove("hide"); this.place(this.tagF, F.x, F.y + (F.sayT > 0 ? 12 : 7), F.z, W, H); }
      else if (CL && !P) { set(this.tagF, `<b>${CL.kind === "storm" ? "THE STORM" : "A CLOUD"}</b> <span style="color:var(--dim)">${hand.cloud ? "let go to leave it here" : "drag to shove it about"}</span>`); this.tagF.classList.remove("hide"); this.place(this.tagF, CL.x, CL.y - 3, CL.z, W, H); }
      else if (F && F.sayT <= 0) { const bar = (ic: string, k: number, c: string) => `${img(ic)}<div class="bar"><i style="transition:none;background:${c};transform:scaleX(${clamp(k / 100, 0, 1).toFixed(2)})"></i></div>`; set(this.tagF, `<b>${F.name}</b> <span style="color:var(--dim)">${esc(F.doing || "having a think")}</span><div class="m">${bar("food", 100 - F.hunger, "#f0435a")}${bar("match", 100 - F.cold, "#ffb040")}${bar("heart", F.joy, "#8fe07a")}</div>`); this.tagF.classList.remove("hide"); this.place(this.tagF, F.x, F.y + 6.4, F.z, W, H); }
      else if (P && P.kind !== "folk") { set(this.tagF, P.kind === "duck" ? "<b>A DUCK</b>" : "<b>THE GOAT</b>"); this.tagF.classList.remove("hide"); this.place(this.tagF, P.b.x, P.b.y + 4.5, P.b.z, W, H); } else this.tagF.classList.add("hide");
      const c = this.E.carry, held = !!hand.held || hand.scoop.length > 0, r0 = this.root.getBoundingClientRect(), T = TOOL[hand.tool], plan = hand.placing && hand.spot && (!hand.touch || hand.down) ? hand.spot : null, high = !held && !hand.placing && T.how === "paint" && hand.hit && hand.down; c.classList.toggle("hide", !held && !plan && !high);
      if (plan || high) { set(c, plan ? (plan.ok ? `<b class="g">here</b> <span class="cost">${this.price(hand.placing!.kind)}</span>` : `<b class="r">${plan.why}</b>`) : hand.height > 0 ? `<b class="g">${hand.height}</b> above the ${hand.over}` : "level with the ground"); c.style.transform = `translate(${Math.min(hand.mx - r0.left + 34, r0.width - c.offsetWidth - 6)}px,${hand.my - r0.top + (hand.touch ? -110 : 26)}px)`; }
      this.E.lift.classList.toggle("hide", !(held && hand.touch)); if (held) { const r = this.root.getBoundingClientRect(); set(c, hand.touch ? "flick to throw" : `<b style="color:var(--gold);font-weight:400">SPACE</b> or wheel: higher · let go mid-swing to throw`); c.style.transform = `translate(${hand.mx - r.left + 34}px,${hand.my - r.top + 26}px)`; }
      if (this.tipT < 900 && (this.tipT -= dt) < 0) this.E.tip.classList.add("hide");
    }
    if (this.playing) this.events();
  }
  private slowT = 0;
  tick(dt: number) { this.slowT -= dt; if (this.slowT < 0 && this.playing) { this.slowT = 0.2; this.slow(); this.cardsUp(); } }
  show(on: boolean) { this.playing = on; this.E.game.classList.toggle("hide", !on); this.E.over.classList.toggle("hide", false); if (on) { this.reset(); this.slowT = 0; } else { this.tagF.classList.add("hide"); for (const e of this.marks.values()) e.remove(); this.marks.clear(); } }

  /* ---- sheets ---- */
  private open(e: HTMLElement) { this.shut(); this.sheet = e; this.root.append(e); e.onclick = ev => { if (ev.target === e && e.id !== "title") this.shut(); }; }
  shut() { if (this.sheet && this.sheet.id !== "title") { this.sheet.remove(); this.sheet = null; play("click"); if (!this.playing) this.title(); } }
  title() {
    const e = el("div", "sheet", `<div class="in"><img class="logo" src="${logo}" alt="PLEASAND"><div class="three">3D</div><p>A falling sand game with peasants in it. Now with a behind.</p><button class="btn gold hide" data-k="continue">${img("play")}Continue</button><button class="btn gold" data-k="new">${img("home")}New valley</button><button class="btn" data-k="sandbox">${img("sand")}Sandbox</button><button class="btn" data-k="options">${img("gear")}Options</button><small>You are the hand in the sky. They have names, wishes and very little sense. Sandbox gives you every tool at once, and nobody asks you for anything.</small></div>`, "title"); this.sheet?.remove(); this.sheet = e; this.root.append(e);
    this.h.hasSave().then(({ valley: y, sandbox: z }) => { if (z) e.querySelector("[data-k=sandbox]")!.innerHTML = `${img("sand")}Back to the sandbox`; if (y) { e.querySelector("[data-k=continue]")!.classList.remove("hide"); e.querySelector("[data-k=new]")!.classList.remove("gold"); } });
    for (const b of e.querySelectorAll<HTMLElement>("[data-k]")) b.onclick = () => { const k = b.dataset.k!; if (k === "options") { e.remove(); this.sheet = null; this.options(); return; } if (k === "new" && !b.dataset.sure && !e.querySelector("[data-k=continue]")!.classList.contains("hide")) { b.dataset.sure = "1"; b.classList.add("sure"); b.innerHTML = "The old one goes. Sure?"; play("no"); setTimeout(() => { delete b.dataset.sure; b.classList.remove("sure"); b.innerHTML = `${img("home")}New valley`; }, 5000); return; } this.h.start(k as "new"); e.classList.add("bye"); this.sheet = null; setTimeout(() => e.remove(), 700); };
  }
  book(tab = "wishes") {
    this.newInBook = 0; const v = this.h.v, w = this.h.wishes, e = el("div", "sheet"), c = el("div", "card box"); e.append(c); const T: [string, string][] = [["ideas", `Ideas ${v.ideas.size}/${IDEAS.length}`], ["found", `Discoveries ${w.found.size}/${DISCOVERIES.length}`], ["how", "How to"]]; if (tab === "wishes") tab = "ideas";
    c.innerHTML = `<header><h2>${img("book")}The book</h2><div class="tabs">${T.map(([k, n]) => `<button data-k="${k}" class="${k === tab ? "on" : ""}">${n}</button>`).join("")}</div><button class="sq" data-x aria-label="Close">${img("close")}</button></header><div class="body"></div>`; const B = c.querySelector(".body")!;
    if (tab === "ideas") B.innerHTML = `<p class="lead">Happy, well-fed people have ideas, but something has to put them in their heads. That's your job.</p><div class="grid">${IDEAS.map(i => { const y = v.ideas.has(i.id); return `<div class="entry ${y ? "" : "no"}">${img(IDEA_ICON[i.id])}<div><b>${y ? i.name : "?"}</b><span>${y ? i.got : i.hint}</span></div></div>`; }).join("")}</div>`;
    else if (tab === "found") B.innerHTML = `<p class="lead">Each of these is worth a star, once. Try things.</p><div class="grid">${DISCOVERIES.map(d => { const y = w.found.has(d.id); return `<div class="entry ${y ? "" : "no"}">${img(FOUND_ICON[d.id] ?? "star")}<div><b>${y ? d.name : "?"}</b><span>${d.hint}</span></div></div>`; }).join("")}</div>`;
    else B.innerHTML = this.keysHtml();
    this.open(e); (c.querySelector("[data-x]") as HTMLElement).onclick = () => this.shut(); for (const b of c.querySelectorAll<HTMLElement>("[data-k]")) b.onclick = () => { this.book(b.dataset.k); };
  }
  private keysHtml() { return `<p class="lead">Grant wishes and discover things to earn stars. Stars unlock tools and bring people. A growing village has bigger ideas, and the last of them is made of gold.</p><div class="keys"><kbd>left button</kbd><span>use the tool. With the hand: grab, throw, shove clouds, swat falling stars, or drag the ground to move</span><kbd>right button</kbd><span>turn the view (with shift: slide it)</span><kbd>wheel</kbd><span>closer or further. While carrying: higher or lower</span><kbd>WASD, Q E, R F</kbd><span>move, turn, tilt</span><kbd>SPACE</kbd><span>while carrying: lift higher</span><kbd>1 to 0, G</kbd><span>the tools on the bar, and the bag with all the others</span><kbd>H</kbd><span>tell them what to build, and where</span><kbd>food, wood, stone</kbd><span>click one at the top left, and everybody goes for that first. What you DIG goes on the pile, too</span><kbd>[ ] or shift + wheel</kbd><span>smaller or bigger brush</span><kbd>TAB</kbd><span>go to the next wish</span><kbd>P, B, M</kbd><span>pause, the book, sound on and off</span><kbd>double-click somebody</kbd><span>follow them about</span><kbd>touch</kbd><span>one finger uses the tool, two fingers turn and pinch</span></div>`; }
  options() {
    const e = el("div", "sheet"), c = el("div", "card box"), s = this.h.settings; c.style.width = "min(620px, 100% - 24px)"; e.append(c);
    c.innerHTML = `<header><h2>${img("gear")}Options</h2><button class="sq" data-x aria-label="Close">${img("close")}</button></header><div class="body"><label class="row">Noises <input type="range" min="0" max="1" step=".05" value="${s.sfx}" data-s="sfx"></label><label class="row">Music <input type="range" min="0" max="1" step=".05" value="${s.music}" data-s="music"></label><div class="row">Speech bubbles <div class="tabs"><button data-b="1" class="${s.bubbles ? "on" : ""}">on</button><button data-b="0" class="${s.bubbles ? "" : "on"}">off</button></div></div><div class="row">Picture <div class="tabs">${["auto", "low", "medium", "high"].map(q => `<button data-q="${q}" class="${s.quality === q ? "on" : ""}">${q}</button>`).join("")}</div></div>${this.playing ? `<div class="row" style="border:0">It saves itself as you go. <span><button class="btn" data-again>Start afresh</button> <button class="btn" data-quit>Back to the title</button></span></div>` : ""}${this.keysHtml()}</div>`;
    this.open(e); (c.querySelector("[data-x]") as HTMLElement).onclick = () => this.shut(); for (const i of c.querySelectorAll<HTMLInputElement>("[data-s]")) i.oninput = () => { s[i.dataset.s as "sfx"] = +i.value; this.h.applySettings(); level(); }; for (const b of c.querySelectorAll<HTMLElement>("[data-q]")) b.onclick = () => { s.quality = b.dataset.q!; this.h.applySettings(); this.options(); }; for (const b of c.querySelectorAll<HTMLElement>("[data-b]")) b.onclick = () => { s.bubbles = b.dataset.b === "1"; this.h.applySettings(); this.options(); };
    const ag = c.querySelector<HTMLElement>("[data-again]"); if (ag) ag.onclick = () => { if (!ag.dataset.sure) { ag.dataset.sure = "1"; ag.classList.add("sure"); ag.textContent = "This one goes. Sure?"; play("no"); return; } this.sheet?.remove(); this.sheet = null; this.h.start(this.h.wishes.sandbox ? "freshbox" : "new"); };
    const q = c.querySelector<HTMLElement>("[data-quit]"); if (q) q.onclick = () => { this.sheet?.remove(); this.sheet = null; this.h.quit(); };
  }
  win() {
    play("win"); const v = this.h.v, w = this.h.wishes, e = el("div", "sheet"), c = el("div", "card box"); c.style.width = "min(560px, 100% - 24px)"; e.append(c); const d = v.ducks.find(q => !q.dead); if (d) { const s = v.sites.find(q => q.kind === "duck"); if (s) this.h.hand.jump(s.x + s.w / 2, s.y + 9, s.z + s.d / 2, 70); }
    c.innerHTML = `<header><h2>${img("goldduck")}THE GOLDEN DUCK</h2></header><div class="body" style="text-align:center"><p style="font-size:1.2em">They did it. It is enormous, it is gold, and it is a duck.</p><p class="lead">${v.folk.length} people, ${v.count("house")} houses, ${v.ideas.size} ideas, ${w.found.size} discoveries and ${w.stars} stars. The longest throw was ${Math.round(v.best)} paces. ${v.deaths ? `${v.deaths} of them are watching from slightly higher up.` : "And nobody died!"}</p><button class="btn gold">Carry on</button></div>`; this.open(e); (c.querySelector(".btn") as HTMLElement).onclick = () => this.shut();
    for (let k = 0; k < 14; k++) setTimeout(() => { if (this.h.v === v) { const s = v.sites.find(q => q.kind === "duck"); if (s) v.rocket(clamp(s.x + 6 + (Math.random() - 0.5) * 50, 3, 140), clamp(s.z + 6 + (Math.random() - 0.5) * 50, 3, 140)); } }, 400 + k * 420);
  }
}
