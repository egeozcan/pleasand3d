/* The field map is a snapshot of the real valley, including anything the
   player has built, flooded or dug since the last time it was opened. */
import { W, D, at, YS, type World } from "../sim/world.ts";
import { DEF, KIND, M } from "../sim/mats.ts";
import { LOOKS } from "../sim/looks.ts";
import { clamp } from "../sim/util.ts";
import { img } from "./icons.ts";
import type { Hand } from "./hand.ts";

export const LANDMARKS = [
  ["grove", "Blossom Bend"], ["arch", "Sun Arch"],
  ["isles", "Stepping Isles"], ["stones", "Nine Stones"],
] as const;

/* A small change in elevation gets a sunlit lip to the north-west and
   shade on the far side. Keep the edges of shallows bright even at night. */
export function terrain(w: World, look: number) {
  const count = W * D, out = new Uint8ClampedArray(count * 4);
  const height = new Uint8Array(count), mat = new Uint8Array(count), shade = new Uint8Array(count);
  const colors = DEF.map((m, id) => (LOOKS[look].paint?.[id] ?? m.cols).map(c => parseInt(c.slice(1), 16)));
  const ignore = DEF.map(m => m.thin || m.kind === KIND.GAS || m.kind === KIND.FIRE);
  for (let z = 0, k = 0; z < D; z++) for (let x = 0; x < W; x++, k++) {
    // The world already knows most column tops. Look past wisps of
    // smoke and vegetation, keeping empty columns at the valley floor.
    let y = Math.max(0, w.top(x, z)), i = at(x, y, z);
    while (y && (!w.m[i] || ignore[w.m[i]])) { i -= YS; y--; }
    height[k] = y; mat[k] = w.m[i]; shade[k] = w.s[i];
    if (mat[k] === M.WATER) {
      let depth = 1;
      while (depth < 10 && w.m[i - depth * YS] === M.WATER) depth++;
      shade[k] = depth;
    }
  }
  for (let z = 0, k = 0; z < D; z++) for (let x = 0; x < W; x++, k++) {
    const n = z ? k - W : k, s = z < D - 1 ? k + W : k, e = x < W - 1 ? k + 1 : k, a = x ? k - 1 : k;
    const m = mat[k], palette = colors[m];
    let color = palette[shade[k] % palette.length];
    const slope = height[e] - height[a] + height[s] - height[n];
    let value = 0.96 + clamp(slope * 0.078, -0.32, 0.21) + (height[k] - 22) * 0.003;
    if (m === M.WATER) {
      const shore = mat[n] !== m || mat[s] !== m || mat[e] !== m || mat[a] !== m;
      color = shore ? 0xb3f4ea : shade[k] < 3 ? 0x5bcfdb : shade[k] < 6 ? 0x41acd1 : shade[k] < 9 ? 0x3388bf : 0x316bab;
      value = ((x + Math.floor(z / 3)) % 23 < 3 && z % 11 === 1) ? 1.17 : 1;
    } else if (m === M.THATCH) color = 0xf6b448;
    else if (m === M.LEAF) color = 0x40934a;
    else if (m === M.PINE) color = 0x236754;
    else if (m === M.BLOSSOM) color = 0xff9fbe;
    else if (m === M.TURF) color = palette[(shade[k] >> 6) % palette.length];
    out[k * 4] = (color >> 16) * value;
    out[k * 4 + 1] = ((color >> 8) & 255) * value;
    out[k * 4 + 2] = (color & 255) * value;
    out[k * 4 + 3] = 255;
  }
  return out;
}

export function mapPoint(u: number, v: number) {
  return [clamp(Math.floor(u * W), 0, W - 1), clamp(Math.floor(v * D), 0, D - 1)] as const;
}

export function fieldMap(hand: Hand, close: () => void) {
  const { land, look, w } = hand.v, h = hand.v.hearth(), [icon, name] = LANDMARKS[look];
  const places = [
    { icon: "home", name: "Village", x: h.x + h.w / 2, z: h.z + h.d / 2 },
    { icon: "peak", name: "Peak", x: land.peak[0] + 0.5, z: land.peak[1] + 0.5 },
    { icon: "island", name: "Lake island", x: land.island[0] + 0.5, z: land.island[1] + 0.5 },
    { icon, name, x: land.landmark[0] + 0.5, z: land.landmark[1] + 0.5 },
  ];
  const position = (x: number, z: number) => `--x:${x / W * 100}%;--z:${z / D * 100}%`;
  const sheet = document.createElement("div");
  sheet.className = "sheet"; sheet.id = "map";
  sheet.innerHTML = `<section class="card box atlas" role="dialog" aria-modal="true" aria-labelledby="map-title">
    <header><h2 id="map-title">${img("map")}${LOOKS[look].name}</h2><span>${W} × ${D}</span>
      <button class="sq" data-close title="Close (Esc)" aria-label="Close map">${img("close")}</button></header>
    <div class="survey">
      <button class="chart" aria-label="Choose a spot on the map" aria-describedby="map-guide">
        <canvas width="${W}" height="${D}"></canvas>
        <span class="map-north" aria-hidden="true">N${img("needle")}</span>
        ${places.map(p => `<span aria-hidden="true" class="pin ${p.icon}" style="${position(p.x, p.z)}">${img(p.icon)}</span>`).join("")}
        <span class="bearing" style="${position(hand.f.x,hand.f.z)};--yaw:${-hand.yaw}rad"></span>
        <span class="cross" hidden></span>
      </button>
      <div class="legend">
        <p id="map-guide">Pick a spot to look there.<small>Arrow keys move the cursor. Enter takes you there.</small></p>
        <div class="where"><i class="bearing" style="--yaw:${-hand.yaw}rad"></i>Your view<output aria-live="polite"></output></div>
        <div class="places">${places.map((p, i) => `<button data-place="${i}">${img(p.icon)}<span>${p.name}</span>${i ? "" : "<kbd>Home</kbd>"}</button>`).join("")}</div>
        <div class="angles"><button data-north>${img("needle")}Face north</button><button data-tilt>${img("tilt")}${hand.tpitch > 1.1 ? "Lower view" : "High view"}</button></div>
      </div>
    </div></section>`;
  const get = <T extends HTMLElement = HTMLButtonElement>(selector: string) => sheet.querySelector<T>(selector)!;
  const canvas = get<HTMLCanvasElement>("canvas"), chart = get(".chart"), cross = get("span.cross"), status = get("output");
  const ctx = canvas.getContext("2d")!;
  ctx.putImageData(new ImageData(terrain(w, look), W, D), 0, 0);
  let [x, z] = mapPoint(hand.f.x / W, hand.f.z / D);
  const point = (e: MouseEvent) => {
    const r = canvas.getBoundingClientRect();
    [x, z] = mapPoint((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height);
  };
  const show = () => {
    cross.hidden = false; cross.style.cssText = position(x + 0.5, z + 0.5);
    status.textContent = `${x + 1}, ${z + 1}`;
  };
  const hide = () => { cross.hidden = true; status.textContent = ""; };
  chart.onpointermove = e => { if (e.pointerType === "mouse") { point(e); show(); } };
  chart.onpointerleave = hide;
  chart.onblur = hide;
  chart.onkeydown = e => {
    const steps: Record<string, [number, number]> = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    const delta = steps[e.key]; if (!delta) return;
    e.preventDefault();
    const step = e.shiftKey ? 16 : 1;
    x = clamp(x + delta[0] * step, 0, W - 1); z = clamp(z + delta[1] * step, 0, D - 1);
    show();
  };
  chart.onclick = e => { if (e.detail) point(e); close(); hand.travel(x + 0.5, z + 0.5); };
  sheet.querySelectorAll<HTMLButtonElement>("[data-place]").forEach((btn, i) => {
    const pin = get(`.pin.${places[i].icon}`);
    btn.onpointerenter = btn.onfocus = () => pin.classList.add("here");
    btn.onpointerleave = btn.onblur = () => pin.classList.remove("here");
    btn.onclick = () => { close(); if (i) hand.travel(places[i].x, places[i].z); else hand.home(); };
  });
  get("[data-close]").onclick = close;
  get("[data-north]").onclick = () => { close(); hand.north(); };
  get("[data-tilt]").onclick = () => { close(); hand.tilt(); };
  sheet.onkeydown = e => {
    if (e.code === "Home") { e.preventDefault(); close(); hand.home(); }
    if (e.key !== "Tab") return;
    const buttons = [...sheet.querySelectorAll("button")], first = buttons[0], last = buttons[buttons.length - 1];
    if (e.target === (e.shiftKey ? first : last)) { e.preventDefault(); (e.shiftKey ? last : first).focus(); }
  };
  return sheet;
}
