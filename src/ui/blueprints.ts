import {
  History, MAX_FILE, MAX_INK, MAX_PLANS, SIDE, blank, brushFor, brushes, duckBath,
  exportPlan, importPlan, layer, shape, stroke, validName, type Blueprint, type Point,
} from "../game/blueprints.ts";
import { UNLOCKS, type ToolId } from "../game/wishes.ts";
import { M } from "../sim/mats.ts";
import { clamp } from "../sim/util.ts";
import { img } from "./icons.ts";
import { TOOL } from "./tools.ts";
import { drawModel, Paper } from "./drawing.ts";
import "./blueprints.css";

interface Desk {
  plans: Blueprint[];
  unlocked: ReadonlySet<ToolId>;
  temporary: boolean;
  changed(): void;
  place(plan: Blueprint): void;
  close(): void;
}

export function blueprintEditor(desk: Desk) {
  const { plans, unlocked } = desk;
  const sheet = document.createElement("div");
  sheet.id = "blueprints"; sheet.className = "sheet"; sheet.dataset.keep = "1";
  sheet.innerHTML = `<section class="card box workshop" role="dialog" aria-modal="true" aria-labelledby="bp-title">
    <header>
      <h2 id="bp-title" aria-label="Blueprints">${img("blueprint")}<span>Blueprints</span></h2>
      <select aria-label="Your blueprints" data-library></select>
      <button data-new>+ New</button>
      <button data-example>Try a duck bath</button>
      <button data-done>Done ${img("close")}</button>
    </header>
    <nav aria-label="Blueprint editor">
      <button data-page="draw">Draw</button>
      <button data-page="paint"><i></i> Materials</button>
      <button data-page="model">3D &amp; files</button>
    </nav>
    <div class="bp-pages">
      <div class="bp-paint">
        <h3>Materials <span data-brush></span></h3>
        <div class="bp-swatches">${[...brushes].map(([id, m]) => {
          const lock = !unlocked.has(id), { icon, name } = TOOL[id];
          const stars = UNLOCKS.find(([k]) => k === id)![1];
          return `<button data-m="${m}" title="${name}${lock ? " · " + stars + " stars" : ""}" ${lock ? 'aria-disabled="true"' : ""}>
            ${img(icon)}<span class="${name.length > 8 ? "long" : ""}">${name}</span>${lock ? img("lock", "padlock") : ""}</button>`;
        }).join("")}
          <button data-m="0" class="erase">${img("dig")}<span>Erase</span></button>
        </div>
      </div>
      <div class="bp-draw">
        <div class="bp-level">
          <button data-down aria-label="Layer below">▼</button>
          <select aria-label="Layer" data-layer></select>
          <button data-up aria-label="Layer above">▲</button>
          <button data-copy aria-label="Copy below" title="Replace this layer with the one below">Copy<span>below</span></button>
          <button data-clear title="Erase this layer">Clear</button>
        </div>
        <canvas tabindex="0" width="1024" height="1024" aria-label="Drawing grid" aria-describedby="bp-guide"></canvas>
        <div class="bp-actions">
          <button data-undo title="Undo stroke (Ctrl or Cmd + Z)">Undo</button>
          <button data-redo title="Redo stroke (Ctrl or Cmd + Shift + Z)">Redo</button>
          <button data-pan>Pan</button>
          <button data-out aria-label="Zoom out">−</button>
          <button data-fit>Fit</button>
          <button data-in aria-label="Zoom in">+</button>
        </div>
      </div>
      <div class="bp-model">
        <h3>3D preview <button data-turn aria-label="Turn preview">Turn ↻</button></h3>
        <div class="bp-view">
          <canvas width="600" height="450" aria-label="Isometric view of the blueprint"></canvas>
          <div data-empty>${img("blueprint")}<span>Draw your first layer</span></div>
        </div>
        <div class="bp-dims"><span data-dim></span><span data-count></span></div>
        <label>Name <input data-name type="text" maxlength="40" autocomplete="off" spellcheck="false"></label>
        <div class="bp-files">
          <button data-import>Import</button>
          <input type="file" accept=".json,application/json" hidden>
          <button data-export>Export</button>
          <button data-delete>Delete</button>
        </div>
        <p data-storage></p>
        <button data-sample>Try a duck bath</button>
      </div>
    </div>
    <footer>
      <output id="bp-guide" aria-live="polite"></output>
      <button data-place class="gold">Place in valley</button>
    </footer>
  </section>`;
  const get = <T extends HTMLElement = HTMLButtonElement>(selector: string) => sheet.querySelector<T>(selector)!;
  const library = get<HTMLSelectElement>("[data-library]"), name = get<HTMLInputElement>("[data-name]");
  const floors = get<HTMLSelectElement>("[data-layer]"), grid = get<HTMLCanvasElement>(".bp-draw canvas");
  const model = get<HTMLCanvasElement>(".bp-view canvas"), guide = get("output");
  const swatches = sheet.querySelectorAll<HTMLButtonElement>("[data-m]");
  for (let k = 0; k < SIDE; k++) floors.add(new Option("", String(k)));
  const paper = new Paper();
  let plan: Blueprint, history: History, y = 0, turns = 0, mat: number = M.PLANK, pan = false;
  let cursor: Point | null = null, hint = "", modelHint = "", error = false;
  const message = (s = hint, bad = error) => {
    guide.textContent = s;
    guide.classList.toggle("bad", bad);
  };
  const page = (id: string) => {
    sheet.dataset.tab = id;
    for (const b of sheet.querySelectorAll<HTMLElement>("[data-page]")) b.setAttribute("aria-pressed", String(b.dataset.page === id));
  };
  const refreshLibrary = () => {
    const list = plans.length ? plans : [plan];
    library.replaceChildren(...list.map((p, i) => new Option(`${i + 1}. ${p.name}`, String(i))));
    library.selectedIndex = list.indexOf(plan);
    const full = plans.length >= MAX_PLANS;
    for (const key of ["new", "import", "example", "sample"]) get(`[data-${key}]`).disabled = full;
    get("[data-delete]").disabled = !plans.length;
    get("[data-storage]").textContent = desk.temporary ? "Temporary valley. Export a file to keep your work."
      : `${plans.length} of ${MAX_PLANS} plans · Saves with this valley`;
  };
  const changed = () => {
    if (!plans.includes(plan)) { plans.push(plan); refreshLibrary(); }
    desk.changed();
  };

  let drag: { id: number; ink: number; pixels?: Uint8Array; last: Point | null; u: number; v: number; x: number; z: number } | null = null;
  const drawGrid = () => paper.draw(grid, plan.cells, y, cursor, drag?.pixels);
  const syncZoom = () => {
    get("[data-out]").disabled = get("[data-fit]").disabled = get("[data-pan]").disabled = paper.span === SIDE;
    get("[data-in]").disabled = paper.span === 4;
    if (paper.span === SIDE) pan = false;
    get("[data-pan]").setAttribute("aria-pressed", String(pan));
    grid.classList.toggle("panning", pan);
  };
  const selectBrush = (m: number) => {
    mat = m; pan = false;
    const tool = m ? TOOL[brushFor.get(m)!] : null;
    get("[data-brush]").textContent = tool?.name ?? "Erase";
    get("nav i").innerHTML = img(tool?.icon ?? "dig");
    for (const b of swatches) b.setAttribute("aria-pressed", String(+b.dataset.m! === m));
    page("draw"); syncZoom(); message();
  };
  // Changing the active layer only moves the paper. The isometric view,
  // block count and the other layers' labels still describe the same plan.
  const showLayer = () => {
    floors.value = String(y);
    get("[data-copy]").disabled = get("[data-down]").disabled = y === 0;
    get("[data-up]").disabled = y === SIDE - 1;
    get("[data-clear]").disabled = !layer(plan, y).some(Boolean);
    hint = modelHint || (y ? "Faint blocks show the layer below. Blank squares leave the valley alone."
      : "Go up a layer to build higher. Blank squares leave the valley alone.");
    drawGrid(); message();
  };
  const preview = (design = shape(plan, turns)) => {
    drawModel(model, design);
    get("[data-dim]").textContent = design.blocks.length ? `${design.w} × ${design.d} × ${design.h} high` : "Empty";
  };
  const update = (design = shape(plan, turns)) => {
    for (let k = 0; k < SIDE; k++) {
      const label = "Layer " + (k + 1) + (layer(plan, k).some(Boolean) ? " •" : "");
      if (floors.options[k].text !== label) floors.options[k].text = label;
    }
    get("[data-undo]").disabled = !history.past.length;
    get("[data-redo]").disabled = !history.future.length;
    const n = design.blocks.length;
    preview(design);
    get("[data-empty]").hidden = n > 0;
    get("[data-count]").textContent = `${n} / ${MAX_INK} blocks`;
    const locked = design.blocks.find(b => !unlocked.has(brushFor.get(b.m)!));
    get("[data-place]").disabled = !n || !!locked;
    get("[data-export]").disabled = !n;
    modelHint = locked ? `Unlock ${TOOL[brushFor.get(locked.m)!].name} or erase it before placing.`
      : !n ? "Draw on the grid. Each square is one block." : "";
    error = !!locked;
    showLayer();
  };

  const cancel = () => {
    if (!drag) return;
    const { id } = drag; drag = null;
    if (grid.hasPointerCapture(id)) grid.releasePointerCapture(id);
    drawGrid();
  };
  const choose = (p: Blueprint) => {
    cancel(); plan = p; history = new History(p);
    const design = shape(p);
    y = design.bottom;
    turns = 0; cursor = null;
    paper.zoom(Math.max(design.w, design.d) > 16 ? SIDE : 16);
    paper.pan(design.cx - 7, design.cz - 7);
    name.value = p.name; refreshLibrary(); page("draw"); syncZoom(); update(design);
  };
  const add = (p: Blueprint) => {
    if (plans.length >= MAX_PLANS) { message("The library is full. Delete a plan to make room.", true); return; }
    plans.push(p); choose(p); desk.changed();
  };
  const commit = (pixels: Uint8Array) => {
    try {
      if (history.commit(y, pixels, unlocked)) { changed(); update(); }
      else showLayer();
    } catch (e) { drawGrid(); message((e as Error).message, true); }
  };
  const undo = (redo: boolean) => {
    cancel();
    const target = history.apply(redo);
    if (target === undefined) return;
    y = target; changed(); update();
  };
  const go = (level: number) => { cancel(); y = clamp(level, 0, SIDE - 1); showLayer(); };
  const zoom = (span: number, u?: number, v?: number) => {
    if (drag) return;
    paper.zoom(span, u, v); cursor = null; syncZoom(); drawGrid();
  };

  library.onchange = () => { if (plans.length) choose(plans[library.selectedIndex]); };
  name.oninput = () => {
    const value = name.value.trim();
    if (!validName(value)) { message("Give your plan a name of 1–40 characters.", true); return; }
    plan.name = value; changed(); refreshLibrary(); message();
  };
  name.onblur = () => { name.value = plan.name; message(); };
  get("[data-new]").onclick = () => add(blank("Plan " + (plans.length + 1)));
  get("[data-example]").onclick = get("[data-sample]").onclick = () => { add(duckBath()); go(2); };
  get("[data-delete]").onclick = () => {
    if (!confirm(`Delete “${plan.name}” from this valley?`)) return;
    const i = plans.indexOf(plan);
    plans.splice(i, 1); choose(plans[i] ?? plans.at(-1) ?? blank("Plan 1")); desk.changed();
  };
  const file = get<HTMLInputElement>('[type="file"]');
  get("[data-import]").onclick = () => file.click();
  file.onchange = async () => {
    const f = file.files?.[0]; file.value = "";
    if (!f) return;
    if (f.size > MAX_FILE) { message("Choose a blueprint under 256 KiB.", true); return; }
    try {
      const text = await f.text();
      if (sheet.isConnected) add(importPlan(text));
    } catch (e) { message((e as Error).message, true); }
  };
  get("[data-export]").onclick = () => {
    const link = document.createElement("a");
    link.download = plan.name.replace(/[^\p{L}\p{N} _-]/gu, "_") + ".blueprint.json";
    link.href = URL.createObjectURL(new Blob([exportPlan(plan)], { type: "application/json" }));
    link.click(); setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  };
  for (const b of sheet.querySelectorAll<HTMLButtonElement>("[data-page]")) b.onclick = () => page(b.dataset.page!);
  for (const b of swatches) b.onclick = () => {
    const m = +b.dataset.m!, id = brushFor.get(m);
    if (id && !unlocked.has(id)) {
      const stars = UNLOCKS.find(([k]) => k === id)![1];
      message(`${TOOL[id].name} is locked. It comes with ${stars} stars.`, true);
    } else selectBrush(m);
  };
  get("[data-turn]").onclick = () => { turns = (turns + 1) % 4; preview(); message(); };
  get("[data-up]").onclick = () => go(y + 1);
  get("[data-down]").onclick = () => go(y - 1);
  floors.onchange = () => go(+floors.value);
  get("[data-copy]").onclick = () => commit(layer(plan, y - 1));
  get("[data-clear]").onclick = () => commit(new Uint8Array(SIDE * SIDE));
  get("[data-undo]").onclick = () => undo(false);
  get("[data-redo]").onclick = () => undo(true);
  get("[data-pan]").onclick = () => { pan = !pan; syncZoom(); message(pan ? "Drag the grid to move it. Tap Pan again to draw." : hint); };
  get("[data-out]").onclick = () => zoom(paper.span * 2);
  get("[data-in]").onclick = () => zoom(paper.span / 2);
  get("[data-fit]").onclick = () => zoom(SIDE);
  get("[data-place]").onclick = () => { cancel(); desk.place(plan); };
  get("[data-done]").onclick = desk.close;

  const relative = (e: MouseEvent) => {
    const rect = grid.getBoundingClientRect();
    return [(e.clientX - rect.left) / rect.width, (e.clientY - rect.top) / rect.height] as const;
  };
  const dragTo = (e: PointerEvent) => {
    if (drag && drag.id !== e.pointerId) return;
    const [u, v] = relative(e);
    const next = paper.at(u, v);
    if (!drag && cursor?.x === next?.x && cursor?.z === next?.z) return;
    cursor = next;
    if (drag) {
      if (drag.pixels) {
        if (cursor && cursor.x === drag.last?.x && cursor.z === drag.last.z) return;
        if (cursor) stroke(drag.pixels, drag.last ?? cursor, cursor, drag.ink);
        drag.last = cursor;
      } else {
        cursor = null;
        paper.pan(drag.x + (drag.u - u) * paper.span, drag.z + (drag.v - v) * paper.span);
      }
    }
    drawGrid();
  };
  grid.onpointerdown = e => {
    if (drag || !e.isPrimary || (e.button !== 0 && e.button !== 2)) return;
    e.preventDefault(); grid.focus({ preventScroll: true });
    const [u, v] = relative(e);
    grid.setPointerCapture(e.pointerId);
    drag = {
      id: e.pointerId, ink: e.button === 2 ? M.EMPTY : mat, last: null,
      u, v, x: paper.x, z: paper.z, pixels: pan ? undefined : layer(plan, y).slice(),
    };
    dragTo(e);
  };
  grid.onpointermove = dragTo;
  grid.onpointerleave = () => { if (!drag) { cursor = null; drawGrid(); } };
  grid.onpointerup = e => {
    if (drag?.id !== e.pointerId) return;
    dragTo(e);
    const pixels = drag.pixels; drag = null;
    if (e.pointerType === "touch") cursor = null;
    if (pixels) commit(pixels); else drawGrid();
  };
  grid.onpointercancel = grid.onlostpointercapture = e => { if (drag?.id === e.pointerId) cancel(); };
  grid.oncontextmenu = e => e.preventDefault();
  grid.onwheel = e => {
    e.preventDefault();
    zoom(paper.span * (e.deltaY > 0 ? 2 : 0.5), ...relative(e));
  };
  grid.onkeydown = e => {
    if (drag || e.ctrlKey || e.metaKey || e.altKey) return;
    const key = e.key;
    if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Enter", " ", "Delete", "Backspace"].includes(key)) return;
    e.preventDefault();
    cursor ??= paper.at(0.5, 0.5)!;
    const step = e.shiftKey ? 4 : 1;
    cursor.x = clamp(cursor.x + (key === "ArrowRight" ? step : key === "ArrowLeft" ? -step : 0), 0, SIDE - 1);
    cursor.z = clamp(cursor.z + (key === "ArrowDown" ? step : key === "ArrowUp" ? -step : 0), 0, SIDE - 1);
    const follow = (x: number, start: number) => clamp(start, x - paper.span + 1, x);
    paper.pan(follow(cursor.x, paper.x), follow(cursor.z, paper.z));
    if (key.startsWith("Arrow")) {
      drawGrid(); message(`Column ${cursor.x + 1}, row ${cursor.z + 1}. Space paints. Delete erases.`);
    } else {
      const pixels = layer(plan, y).slice();
      stroke(pixels, cursor, cursor, key === "Enter" || key === " " ? mat : M.EMPTY);
      commit(pixels);
    }
  };
  sheet.onkeydown = e => {
    if (e.key === "Tab") {
      const all = [...sheet.querySelectorAll<HTMLElement>("button:enabled, input, select, canvas[tabindex]")]
        .filter(el => el.offsetWidth);
      if (e.target === (e.shiftKey ? all[0] : all.at(-1))) {
        e.preventDefault(); (e.shiftKey ? all.at(-1) : all[0])?.focus();
      }
    }
  };
  const close = new AbortController();
  // Controls can lose focus when an action disables or hides them.
  window.addEventListener("keydown", e => {
    if (!sheet.isConnected || e.target === name || !(e.ctrlKey || e.metaKey)) return;
    const key = e.key.toLowerCase();
    if (key === "z" || key === "y") {
      e.preventDefault(); undo(e.shiftKey || key === "y");
    }
  }, { signal: close.signal });
  // A second finger on a control must never commit a different layer mid-stroke.
  sheet.addEventListener("click", e => { if (drag) { e.preventDefault(); e.stopPropagation(); } }, true);
  for (const event of ["blur", "resize"]) window.addEventListener(event, cancel, { signal: close.signal });
  choose(plans[0] ?? blank("Plan 1")); selectBrush(mat);
  return {
    sheet,
    focus() { page("draw"); grid.focus({ preventScroll: true }); },
    dispose() { cancel(); close.abort(); sheet.remove(); },
  };
}
