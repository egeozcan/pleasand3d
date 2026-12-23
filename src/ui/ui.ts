/* everything flat: the bar of tools, what they wish for, what has happened, who is saying what, the book and the title. */
import * as THREE from "three";
import type { Valley, Folk } from "../game/valley.ts";
import { TPS } from "../game/valley.ts";
import { DISCOVERIES, UNLOCKS, type ToolId, type Wish, type Wishes } from "../game/wishes.ts";
import { IDEAS } from "../game/ideas.ts";
import { TOOL, TOOLS } from "./tools.ts";
import { img } from "./icons.ts";
import type { Hand } from "./hand.ts";
import { fx, level, play, vol } from "./audio.ts";
import { clamp } from "../sim/util.ts";
import logo from "../../art/pleasand.png";
import "./style.css";
void fx;
const IDEA_ICON: Record<string, string> = { farming: "wheat", buckets: "bucket", lanterns: "lamp", forestry: "tree", masonry: "brick", fishing: "fish", coats: "scarf", milling: "mill", watch: "bell", rockets: "firework", goldwork: "goldduck" };
const FOUND_ICON: Record<string, string> = { tree: "tree", steam: "water", fly: "peasant", chute: "peasant", space: "star", duckfly: "duck", duckling: "duck", boom: "gunpowder", bounce: "moss", honey: "honey", glass: "glass", obsidian: "stone", pop: "popseed", freeze: "ice", melt: "match", gold: "gold", firework: "firework", bath: "soap", acid: "acid", gas: "gas", thermite: "thermite", clone: "cloner", moss: "moss", meteor: "meteor" };
export interface Settings { sfx: number; music: number; quality: string; bubbles: boolean; }
export interface UIHost { v: Valley; wishes: Wishes; hand: Hand; settings: Settings; speed: number; setSpeed(n: number): void; start(kind: "new" | "continue" | "sandbox"): void; hasSave: () => Promise<boolean>; quit(): void; applySettings(): void; }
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
      (E.lift = el("button", "box hide", "HOLD<br>TO LIFT", "liftup")), (E.carry = el("div", "box hide", "", "carry")),
    );
    E.side.append((E.toasts = el("div", "", "", "toasts")), (E.news = el("div", "", "", "news")));
    for (const id of ["town", "when", "speed", "tip", "stars", "tools", "size", "bookb", "gearb"]) E[id] = root.querySelector("#" + id)!;
    this.tagF = el("div", "box tag hide"); E.over.append(this.tagF);
    [[0, "pause", "Pause (P)"], [1, "play", "Normal speed"], [2, "fast", "Twice as fast"], [4, "fast", "Four times as fast"]].forEach(([n, i, t]) => { const b = el("button", "", n === 4 ? `<span style="display:flex">${img(i as string)}</span>` : img(i as string)); b.title = t as string; b.setAttribute("aria-label", t as string); b.dataset.n = String(n); if (n === 4) (b.querySelector(".px") as HTMLElement).style.cssText = "width:28px;height:22px"; b.onclick = () => { h.setSpeed(n as number); play("click"); }; E.speed.append(b); });
    const [up, , dn] = [...E.size.children] as HTMLElement[]; up.onclick = () => { h.hand.setSize(h.hand.size + 1); play("click"); }; dn.onclick = () => { h.hand.setSize(h.hand.size - 1); play("click"); };
    E.bookb.onclick = () => this.book(); E.gearb.onclick = () => this.options();
    E.lift.onpointerdown = e => { e.preventDefault(); h.hand.keys.add("Space"); }; E.lift.onpointerup = E.lift.onpointercancel = E.lift.onpointerleave = () => h.hand.keys.delete("Space");
    addEventListener("keydown", e => {
      if (e.repeat || !this.playing && !this.sheet) return;
      if (e.code === "Escape") { if (this.bagE) this.bag(false); else if (this.sheet) this.shut(); else this.options(); return; }
      if (this.sheet) return;
      if (e.code === "KeyB") this.book(); else if (e.code === "KeyP") h.setSpeed(h.speed ? 0 : 1); else if (e.code === "BracketRight") h.hand.setSize(h.hand.size + 1); else if (e.code === "BracketLeft") h.hand.setSize(h.hand.size - 1);
      else if (e.code === "Tab") { e.preventDefault(); this.nextWish(); } else if (e.code === "KeyM") { const on = vol.sfx > 0 || vol.music > 0; h.settings.sfx = on ? 0 : 0.8; h.settings.music = on ? 0 : 0.6; h.applySettings(); }
      else if (/^Digit\d$/.test(e.code)) { const k = (+e.code[5] + 9) % 10, w = this.h.wishes, o = this.hoverTool; if (this.bagE && o && w.unlocked.has(w.bar[k])) { const was = w.bar[k], q = w.bar.indexOf(o); if (q >= 0) w.bar[q] = was; w.bar[k] = o; w.spare = w.spare.filter(t => t !== o); this.hoverTool = null; this.bag(true); play("tool"); } else if (w.unlocked.has(w.bar[k])) this.pick(w.bar[k]); }
      else if (e.code === "KeyG") this.bag();
    });
    addEventListener("wheel", e => { const q = (e.target as HTMLElement).closest?.("#tools"); if (q) q.scrollLeft += e.deltaY; }, { passive: true });
    h.hand.onTool = () => this.tools();
  }
  pick(id: ToolId) {
    const w = this.h.wishes; this.h.hand.tool = id; w.fresh.delete(id); play("click"); if (!w.bar.includes(id) && !w.spare.includes(id)) { w.spare.push(id); if (w.spare.length > 3) w.spare.shift(); }
    this.hoverTool = null; this.bag(false); this.tip();
  }
  reset() { for (const m of [this.says, this.marks, this.cards]) { for (const e of m.values()) e.remove(); m.clear(); } this.E.news.innerHTML = ""; this.E.toasts.innerHTML = ""; this.toastQ = []; this.toastN = 0; this.newsAt = this.h.v.news.length; this.lastNews = this.h.v.news.at(-1); this.focus = null; this.newInBook = 0; this.bag(false); this.tip(); }

  tools() {
    const w = this.h.wishes, g: string[] = [], on = this.h.hand.tool, want = new Set(w.open.filter(q => !q.done && q.tool && (q.trouble || q.id === this.focus || w.open.length < 2)).map(q => q.tool));
    const cell = (id: ToolId, key: string) => `<button class="tool ${id === on ? "on" : ""} ${w.fresh.has(id) ? "fresh" : ""} ${want.has(id) && id !== on ? "want" : ""}" data-t="${id}" aria-label="${TOOL[id].name}">${key ? `<span class="key">${key}</span>` : ""}${img(TOOL[id].icon)}</button>`;
    w.bar.forEach((id, k) => g.push(w.unlocked.has(id) ? cell(id, String((k + 1) % 10)) : `<button class="tool lock" data-l="${id}" aria-label="locked"><span class="key">${(k + 1) % 10}</span>${img("lock")}<small>★${UNLOCKS.find(u => u[0] === id)![1]}</small></button>`));
    const more = TOOLS.filter(t => w.unlocked.has(t.id) && !w.bar.includes(t.id)); w.spare = w.spare.filter(id => !w.bar.includes(id));
    if (more.length) { g.push(`<div class="sep"></div>`); for (const id of w.spare) g.push(cell(id, "")); const nw = more.filter(t => w.fresh.has(t.id)).length, wb = more.some(t => want.has(t.id) && !w.spare.includes(t.id)); g.push(`<button class="tool bag ${this.bagE ? "on" : ""} ${wb ? "want" : ""}" data-bag aria-label="All the other tools" title="All the other tools (G)"><span class="key">G</span>${img("bag")}<small>${more.length}</small>${nw ? `<em>${nw}</em>` : ""}</button>`); }
    const T = this.E.tools; if ((T as unknown as { _h?: string })._h !== g.join("")) { set(T, g.join("")); this.wire(T); const b = T.querySelector<HTMLElement>("[data-bag]"); if (b) b.onclick = () => this.bag(); }
    const s = 4 + this.h.hand.size * 2.2; const d = this.E.size.querySelector("i")!; d.style.width = d.style.height = s + "px";
  }
  private wire(T: HTMLElement) {
    for (const b of T.querySelectorAll<HTMLElement>("[data-t]")) { const id = b.dataset.t as ToolId; b.onclick = () => this.pick(id); b.onpointerenter = e => { if (e.pointerType === "mouse") { this.hoverTool = id; this.tip(); } }; b.onpointerleave = () => { this.hoverTool = null; this.tipT = 0; }; }
    for (const b of T.querySelectorAll<HTMLElement>("[data-l]")) { const id = b.dataset.l as ToolId; const f = () => { set(this.E.tip, `<b>${TOOL[id].name}</b>: ${TOOL[id].text} <span>★ ${UNLOCKS.find(u => u[0] === id)![1]} stars. Wishes and discoveries earn them.</span>`); this.E.tip.classList.remove("hide"); this.tipT = 5; }; b.onclick = () => { f(); play("no"); }; b.onpointerenter = f; b.onpointerleave = () => { this.tipT = 0; }; }
  }
  /* everything else there is, by kind, and what is still to come */
  private bagE: HTMLElement | null = null;
  bag(open = !this.bagE) {
    this.bagE?.remove(); this.bagE = null; if (open) {
      const w = this.h.wishes, e = el("div", "box", "", "bag"), groups = [...new Set(TOOLS.map(t => t.group))]; this.bagE = e;
      set(e, `<header><b>The bag</b><span>point at a tool and press 1 to 0 to give it that key</span></header><div class="groups">` + groups.map(q => { const l = TOOLS.filter(t => t.group === q && !w.bar.includes(t.id)); return l.length ? `<div class="gr"><i>${q}</i><div>${l.map(t => w.unlocked.has(t.id) ? `<button class="big ${w.fresh.has(t.id) ? "fresh" : ""} ${t.id === this.h.hand.tool ? "on" : ""}" data-t="${t.id}">${img(t.icon)}<span>${t.name}</span></button>` : `<button class="big no" data-l="${t.id}">${img("lock")}<span>★ ${UNLOCKS.find(u => u[0] === t.id)![1]}</span></button>`).join("")}</div></div>` : ""; }).join("") + "</div>");
      this.E.dock.prepend(e); this.wire(e); play("click");
    }
    this.tools();
  }
  tip() { const t = TOOL[this.hoverTool ?? this.h.hand.tool]; set(this.E.tip, `<b>${t.name}</b>: ${t.text} <span>${t.tip}</span>`); this.E.tip.classList.remove("hide"); this.tipT = this.hoverTool ? 999 : 4.5; }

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
      else if (b.k === "wish") { play("fanfare"); this.tools(); }
      else if (b.k === "tool") { const t = TOOL[b.s as ToolId]; if (t) this.toast("gift", t.icon, "NEW TOOL · click to try it", t.name, t.text, 7500, () => this.pick(t.id)); play("tool"); this.tools(); }
      else if (b.k === "paces") { const e = el("div", "paces", `${b.n} paces!${b.s ? "<small>the furthest yet</small>" : ""}`), W = this.root.clientWidth, H = this.root.clientHeight; this.E.over.append(e); this.place(e, b.x!, b.y! + 5, b.z!, W, H); e.style.display = ""; const at = e.style.transform || `translate(${W / 2}px,${H * 0.4}px) translate(-50%,-100%)`; e.animate([{ transform: at + " scale(.3)", opacity: 0 }, { transform: at + " scale(1.25)", opacity: 1, offset: 0.12 }, { transform: at + " scale(1)", opacity: 1, offset: 0.7 }, { transform: at + " translateY(-50px)", opacity: 0 }], { duration: 2400 }).onfinish = () => e.remove(); if (b.s && (b.n ?? 0) > 25) play("star"); }
      else if (b.k === "found") { const d = DISCOVERIES.find(q => q.id === b.s)!; this.toast("", FOUND_ICON[d.id] ?? "star", w.sandbox ? "DISCOVERY" : "DISCOVERY · +1 star", d.name, `${[...w.found].indexOf(b.s as never) + 1 || w.found.size} of ${DISCOVERIES.length} found. The rest are in the book.`, 4600); this.newInBook++; }
      else if (b.k === "level") { this.toast("", "home", "YOUR VALLEY IS NOW", b.s, `${this.h.v.folk.length} people call it home.${w.sandbox ? "" : " +1 star"}`, 5200); play("fanfare"); }
      else if (b.k === "trouble") { const q = w.open.find(o => o.id === b.s); if (q) { this.toast("trouble", "bang", "TROUBLE", q.title, q.text, 7500, () => this.go(q)); this.focus = q.id; } this.E.flash.classList.add("on"); setTimeout(() => this.E.flash.classList.remove("on"), 900); }
      else if (b.k === "newwish") { play("wish"); if (!this.focus || !w.open.some(o => o.id === this.focus && !o.done)) this.focus = w.open.slice().reverse().find(o => !o.done)?.id ?? null; this.tools(); }
      else if (b.k === "win") this.win();
    }
    w.bag.length = 0;
    if (this.toastN < 1 && this.toastQ.length) { this.E.toasts.append(this.toastQ.shift()!()); this.toastN++; }
  }
  go(w: Wish) { this.focus = w.id; const p = w.where?.(); if (p) this.h.hand.jump(p[0], p[1] - 4, p[2], 62); play("click"); this.tools(); }
  private nextWish() { const o = this.h.wishes.open.filter(w => !w.done); if (!o.length) return; const k = o.findIndex(w => w.id === this.focus); this.go(o[(k + 1) % o.length]); }

  private cardsUp() {
    const open = this.h.wishes.open; if (this.focus && !open.some(o => o.id === this.focus && !o.done)) this.focus = open.find(o => o.trouble && !o.done)?.id ?? open.find(o => !o.done)?.id ?? null; if (!this.focus) this.focus = open.find(o => !o.done)?.id ?? null;
    for (const [id, e] of this.cards) if (!open.some(o => o.id === id)) { e.animate([{}, { transform: "translateX(-110%)", opacity: 0 }], { duration: 300 }).onfinish = () => e.remove(); this.cards.delete(id); }
    for (const w of open) {
      let c = this.cards.get(w.id);
      if (!c) { c = el("div", "box wish"); c.tabIndex = 0; const goer = () => this.go(w); c.onclick = goer; c.onkeydown = e => { if (e.key === "Enter") goer(); }; this.cards.set(w.id, c); if (w.trouble) this.E.wishes.prepend(c); else this.E.wishes.append(c); }
      const f = this.focus === w.id && !w.done; c.className = `box wish ${f ? "" : "small"} ${w.trouble ? "trouble" : ""} ${w.done ? "done" : ""}`; const T = w.tool && TOOL[w.tool], can = T && this.h.wishes.unlocked.has(T.id), late = this.h.v.tick - w.born > TPS * 22;
      set(c, `<div class="who"><span>${esc(w.trouble ? "TROUBLE" : w.who + (/^(THE|FIRST|EVERY|THREE)/.test(w.who) ? "" : " WISHES"))}</span><span>${w.done ? "" : Array(w.stars).fill(img("star")).join("")}</span></div><h3>${w.done ? "✓ " : ""}${esc(w.title)}</h3><p>${esc(w.text)}</p>${late || w.trouble ? `<p class="hint">${esc(w.hint)}</p>` : ""}${can ? `<button class="do" data-tool="${T.id}">${img(T.icon)} take the ${T.name.toLowerCase()}</button>` : ""}<div class="prog"><div class="bar"><i></i></div>${w.need > 1 ? `<div class="n">${w.trouble || w.need === 100 ? Math.floor((w.have / w.need) * 100) + "%" : Math.floor(Math.min(w.have, w.need)) + " / " + w.need}</div>` : ""}</div>`);
      (c.querySelector(".bar i") as HTMLElement).style.transform = `scaleX(${clamp(w.have / w.need, 0, 1)})`; const b = c.querySelector<HTMLElement>(".do"); if (b) b.onclick = e => { e.stopPropagation(); this.pick(T!.id); };
    }
  }
  /* a few times a second */
  private slow() {
    const v = this.h.v, w = this.h.wishes, E = this.E, s = v.stock, low = s.food < v.folk.length * 0.4 && v.tick > TPS * 60;
    set(E.town, `<div class="name"><b>${w.sandbox ? "sandbox" : w.rank}</b></div><div class="chips"><div class="chip" title="People. There are ${v.beds} beds. The more stars you have, the more people hear of the valley">${img("people")}<span>${v.folk.length}</span></div><div class="chip ${low ? "low" : ""}" title="Food">${img("food")}<span>${s.food}</span></div><div class="chip" title="Wood">${img("wood")}<span>${s.wood}</span></div><div class="chip" title="Stone">${img("stone")}<span>${s.stone}</span></div>${s.gold || v.seenOf.gold ? `<div class="chip" title="Gold">${img("gold")}<span>${s.gold}</span></div>` : ""}</div>`);
    const se = v.season, ic = { summer: "sun", autumn: "leaf", winter: "flake", spring: "blossom" }[se], L = { summer: 300, autumn: 180, winter: 180, spring: 180 }[se], left = v.seasonLeft, nx = { summer: "autumn", autumn: "winter", winter: "spring", spring: "summer" }[se], h = v.hour;
    set(E.when, `${img(ic)}<div class="dial"><div>${se} <span style="color:var(--dim)">· ${h < 0.2 || h > 0.86 ? "night" : h < 0.32 ? "morning" : h < 0.68 ? "day" : "evening"}</span></div><div class="bar"><i style="background:${left < 40 && se === "autumn" ? "#6fd3ff" : "var(--gold)"};transition:none;transform:scaleX(${(1 - left / L).toFixed(2)})"></i></div></div>`); E.when.title = `${Math.ceil(left / 60)} minute${left > 60 ? "s" : ""} until ${nx}`;
    for (const b of E.speed.children) b.classList.toggle("on", +(b as HTMLElement).dataset.n! === this.h.speed);
    const n = w.next, prev = UNLOCKS.filter(u => w.unlocked.has(u[0])).reduce((a, u) => Math.max(a, u[1]), 0); set(E.stars, w.sandbox ? "" : `${img("star")}<b>${w.stars}</b>${n ? `<div class="bar"><i style="transform:scaleX(${clamp((w.stars - prev) / Math.max(1, n[1] - prev), 0, 1)})"></i></div>` : ""}`); E.stars.title = n ? `${w.stars} stars. Next: ${TOOL[n[0]].name} at ${n[1]}. More stars bring more people, too.` : "Every tool is yours"; E.stars.classList.toggle("hide", w.sandbox);
    set(E.bookb, img("book") + (this.newInBook ? `<em>${this.newInBook}</em>` : ""));
    /* (the list of news is cut short as it grows, so look for where we left off) */
    let k = this.lastNews ? v.news.indexOf(this.lastNews as never) + 1 : 0; void this.newsAt; for (; k < v.news.length; k++) { const q = v.news[k]; this.lastNews = q; const e = el("div", q.k, esc(q.s)); E.news.append(e); this.newsN++; if (q.k === "idea") { play("idea"); const id = IDEAS.find(i => q.s.endsWith(i.name.toUpperCase())); if (id) { this.toast("", IDEA_ICON[id.id], "THEY HAVE HAD AN IDEA", id.name, id.got, 5600); this.newInBook++; } } setTimeout(() => { e.style.opacity = "0"; setTimeout(() => e.remove(), 1200); }, 9000); while (E.news.children.length > 3) E.news.firstChild!.remove(); }
    this.stockWas = ""; void this.stockWas; this.tools();
  }

  /* ---- things that hang in the air ---- */
  private place(e: HTMLElement, x: number, y: number, z: number, W: number, H: number, ax = 0.5, ay = 1) { const p = this.p.set(x, y, z).project(this.cam), on = p.z < 1 && Math.abs(p.x) < 1.05 && Math.abs(p.y) < 1.08; if (on) e.style.transform = `translate(${((p.x * 0.5 + 0.5) * W).toFixed(1)}px,${((-p.y * 0.5 + 0.5) * H).toFixed(1)}px) translate(${-ax * 100}%,${-ay * 100}%)`; e.style.display = on ? "" : "none"; return on; }
  frame(dt: number, al: number) {
    const v = this.h.v, O = this.E.over, W = this.root.clientWidth, H = this.root.clientHeight, hand = this.h.hand; this.t += dt;
    /* who is talking: the nearest few */
    const talk = this.h.settings.bubbles && this.playing ? v.folk.filter(f => f.sayT > 0).slice(-7) : [], ids = new Set(talk.map(f => f.id)); for (const [id, e] of this.says) if (!ids.has(id)) { e.remove(); this.says.delete(id); }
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
      const c = this.E.carry, held = !!hand.held || hand.scoop.length > 0; c.classList.toggle("hide", !held); this.E.lift.classList.toggle("hide", !(held && hand.touch)); if (held) { const r = this.root.getBoundingClientRect(); set(c, hand.touch ? "flick to throw" : `<b style="color:var(--gold);font-weight:400">SPACE</b> or wheel: higher · let go mid-swing to throw`); c.style.transform = `translate(${hand.mx - r.left + 34}px,${hand.my - r.top + 26}px)`; }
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
    this.h.hasSave().then(y => { if (y) { e.querySelector("[data-k=continue]")!.classList.remove("hide"); e.querySelector("[data-k=new]")!.classList.remove("gold"); } });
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
  private keysHtml() { return `<p class="lead">Grant wishes and discover things to earn stars. Stars unlock tools and bring people. A growing village has bigger ideas, and the last of them is made of gold.</p><div class="keys"><kbd>left button</kbd><span>use the tool. With the hand: grab, throw, shove clouds, swat falling stars, or drag the ground to move</span><kbd>right button</kbd><span>turn the view (with shift: slide it)</span><kbd>wheel</kbd><span>closer or further. While carrying: higher or lower</span><kbd>WASD, Q E, R F</kbd><span>move, turn, tilt</span><kbd>SPACE</kbd><span>while carrying: lift higher</span><kbd>1 to 0, G</kbd><span>the tools on the bar, and the bag with all the others</span><kbd>[ ] or shift + wheel</kbd><span>smaller or bigger brush</span><kbd>TAB</kbd><span>go to the next wish</span><kbd>P, B, M</kbd><span>pause, the book, sound on and off</span><kbd>double-click somebody</kbd><span>follow them about</span><kbd>touch</kbd><span>one finger uses the tool, two fingers turn and pinch</span></div>`; }
  options() {
    const e = el("div", "sheet"), c = el("div", "card box"), s = this.h.settings; c.style.width = "min(620px, 100% - 24px)"; e.append(c);
    c.innerHTML = `<header><h2>${img("gear")}Options</h2><button class="sq" data-x aria-label="Close">${img("close")}</button></header><div class="body"><label class="row">Noises <input type="range" min="0" max="1" step=".05" value="${s.sfx}" data-s="sfx"></label><label class="row">Music <input type="range" min="0" max="1" step=".05" value="${s.music}" data-s="music"></label><div class="row">Speech bubbles <div class="tabs"><button data-b="1" class="${s.bubbles ? "on" : ""}">on</button><button data-b="0" class="${s.bubbles ? "" : "on"}">off</button></div></div><div class="row">Picture <div class="tabs">${["auto", "low", "medium", "high"].map(q => `<button data-q="${q}" class="${s.quality === q ? "on" : ""}">${q}</button>`).join("")}</div></div>${this.playing ? `<div class="row" style="border:0">Your valley saves itself as you go. <button class="btn" data-quit>Back to the title</button></div>` : ""}${this.keysHtml()}</div>`;
    this.open(e); (c.querySelector("[data-x]") as HTMLElement).onclick = () => this.shut(); for (const i of c.querySelectorAll<HTMLInputElement>("[data-s]")) i.oninput = () => { s[i.dataset.s as "sfx"] = +i.value; this.h.applySettings(); level(); }; for (const b of c.querySelectorAll<HTMLElement>("[data-q]")) b.onclick = () => { s.quality = b.dataset.q!; this.h.applySettings(); this.options(); }; for (const b of c.querySelectorAll<HTMLElement>("[data-b]")) b.onclick = () => { s.bubbles = b.dataset.b === "1"; this.h.applySettings(); this.options(); };
    const q = c.querySelector<HTMLElement>("[data-quit]"); if (q) q.onclick = () => { this.sheet?.remove(); this.sheet = null; this.h.quit(); };
  }
  win() {
    play("win"); const v = this.h.v, w = this.h.wishes, e = el("div", "sheet"), c = el("div", "card box"); c.style.width = "min(560px, 100% - 24px)"; e.append(c); const d = v.ducks.find(q => !q.dead); if (d) { const s = v.sites.find(q => q.kind === "duck"); if (s) this.h.hand.jump(s.x + s.w / 2, s.y + 9, s.z + s.d / 2, 70); }
    c.innerHTML = `<header><h2>${img("goldduck")}THE GOLDEN DUCK</h2></header><div class="body" style="text-align:center"><p style="font-size:1.2em">They did it. It is enormous, it is gold, and it is a duck.</p><p class="lead">${v.folk.length} people, ${v.count("house")} houses, ${v.ideas.size} ideas, ${w.found.size} discoveries and ${w.stars} stars. The longest throw was ${Math.round(v.best)} paces. ${v.deaths ? `${v.deaths} of them are watching from slightly higher up.` : "And nobody died!"}</p><button class="btn gold">Carry on</button></div>`; this.open(e); (c.querySelector(".btn") as HTMLElement).onclick = () => this.shut();
    for (let k = 0; k < 14; k++) setTimeout(() => { if (this.h.v === v) { const s = v.sites.find(q => q.kind === "duck"); if (s) v.rocket(clamp(s.x + 6 + (Math.random() - 0.5) * 50, 3, 140), clamp(s.z + 6 + (Math.random() - 0.5) * 50, 3, 140)); } }, 400 + k * 420);
  }
}
