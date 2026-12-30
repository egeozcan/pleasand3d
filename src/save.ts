/* a valley keeps itself in the browser: everything in it is plain data, once the folk have put down what they were doing. */
import { Valley } from "./game/valley.ts";
import { readLibrary } from "./game/blueprints.ts";
import { exposedGold, Wishes } from "./game/wishes.ts";
import { W, D, H, CORE, WEST, NORTH, N, at, inCore, xOf, zOf } from "./sim/world.ts";
import { M } from "./sim/mats.ts";
import type { Land } from "./sim/gen.ts";
const KEYS = ["valley", "sandbox"], VERSION = 2;
/* each sort of valley is kept by itself. (there used to be only the one, and that one still counts) */
const own = (look: number) => "valley" + look, LAST = "pleasand3d.last"; const last = () => { try { const n = localStorage.getItem(LAST); return n === null ? -1 : +n; } catch { return -1; } };
const get = async (k: string) => { const d = await run("readonly", s => s.get(k)) as ReturnType<typeof pack> | undefined; return d; };
function db(): Promise<IDBDatabase> { return new Promise((ok, no) => { const r = indexedDB.open("pleasand3d", 1); r.onupgradeneeded = () => r.result.createObjectStore("s"); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); }); }
async function run<T>(mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> { const d = await db(); try { return await new Promise<T>((ok, no) => { const t = d.transaction("s", mode), r = f(t.objectStore("s")); t.oncomplete = () => ok(r.result); t.onerror = t.onabort = () => no(t.error); }); } finally { d.close(); } }
const SKIP = new Set(["firm", "w", "nav", "cues", "notes", "hand", "claimed", "lately", "gusty", "ahead", "balloon", "reach", "reachT", "own_", "ownAt", "proof_"]);
export function pack(v: Valley, w: Wishes, view: object) {
  const o: Record<string, unknown> = {};
  for (const [k, x] of Object.entries(v)) if (!SKIP.has(k)) o[k] = x;
  // Construction can happen while the clock is stopped. Wishes haven't
  // counted those blocks yet. Only the next turn consumes these notes.
  const painted = v.notes.filter(n => n.k === "painted");
  if (painted.length) o.notes = painted;
  o.folk = v.folk.map(f => ({ ...f, task: null, job: "", mode: f.mode === "held" ? "air" : f.mode, inside: false, anim: "stand" }));
  if (v.ship) o.ship = { ...v.ship, crew: v.ship.crew.map(f => ({ ...f, task: null })) };
  o.goat = { ...v.goat, mode: v.goat.mode === "held" ? "air" : v.goat.mode }; o.ducks = v.ducks.map(d => ({ ...d, mode: d.mode === "held" ? "air" : d.mode }));
  const { m, a, s, trees, warmth, raining, tick } = v.w;
  return { version: VERSION, dimensions: [W, H, D], at: Date.now(), valley: o, world: { m, a, s, trees, warmth, raining, tick }, wishes: w.keep(), view };
}

type Saved = ReturnType<typeof pack>;
type Slot = "valley" | "sandbox" | "before" | number;
const OLD_ROW = CORE + 2, OLD_LAYER = OLD_ROW * OLD_ROW;
/* These fields go all the way back to the first saved games. If one goes
   missing, assigning what remains onto a new Valley silently resets progress. */
function hasProgress({ valley: v, wishes: w, world }: Saved) {
  const stock = v.stock as Valley["stock"], goat = v.goat as Valley["goat"];
  return stock && goat && Number.isSafeInteger(v.ids) && (v.ids as number) > 0 &&
    [v.tick, v.clock, v.year, goat.id, goat.x, goat.y, goat.z, stock.wood, stock.stone, stock.gold, stock.food,
      world.tick, world.warmth, world.raining, w?.stars, w?.troubles, w?.troubleT].every(Number.isFinite) &&
    v.ideas instanceof Set && w.found instanceof Set && w.unlocked instanceof Set &&
    [v.folk, v.ducks, v.bushes, v.shores, v.clouds, v.meteors, v.rockets, v.graves, v.ghosts,
      world.trees, w.granted, w.open].every(Array.isArray);
}
function check(d: Saved, slot?: Slot) {
  const old = d.version === 1;
  if (!old && (d.version !== VERSION || d.dimensions?.join() !== [W, H, D].join())) throw new Error("Unrecognised valley size or version");
  const valid = (a: unknown, n: number) => a instanceof Uint8Array && a.length === n;
  const land = d.valley.land as Land;
  /* The single Meadow already had retry checkpoints. Landscape selection
     arrived with deferrable wishes. Never interpret a newer record that
     has lost its landscape fields as one of those early Meadows. */
  const original = old && d.valley.look === undefined && land?.look === undefined && d.wishes &&
    !["dropped", "once", "side", "live"].some(k => k in d.wishes);
  const look = original && typeof slot !== "number" ? 0 : d.valley.look;
  const point = (p: number[] | undefined, size = 2) => Array.isArray(p) && p.length === size && p.every(Number.isFinite);
  const cells = old ? OLD_LAYER * (H + 2) : N;
  const columns = old ? ["tread"] : ["tread", "wasY", "wasM", "wasS"];
  if (!original || d.valley.scar !== undefined) columns.push("scar");
  if (![d.world.m, d.world.a, d.world.s].every(a => valid(a, cells)) ||
      !columns.every(k => valid(d.valley[k], old ? CORE * CORE : W * D)) ||
      !Number.isFinite(d.valley.seed) || typeof look !== "number" || ![0, 1, 2, 3].includes(look) ||
      !land || land.seed !== d.valley.seed || land.look !== undefined && land.look !== look ||
      ![land.village, land.lake, land.peak, land.mesa, land.island, land.dunes].every(p => point(p)) ||
      !point(land.spring, 3) || !point(land.cave, 3) || !old && !point(land.landmark) ||
      !Array.isArray(d.valley.sites) || !d.valley.sites.some(s => s.kind === "hearth") ||
      !hasProgress(d) || (!original || slot === "before") && (!Array.isArray(d.wishes.bar) || !Number.isFinite(d.valley.hearts)) ||
      original && slot === "before" && !Number.isInteger(d.wishes.again) ||
      typeof d.wishes?.sandbox !== "boolean" || !d.view)
    throw new Error("Incomplete valley");
  /* The first autosave derives its destination from the loaded game. A
     mismatched record must never send that write into another player's slot. */
  if (slot !== undefined && (d.wishes.sandbox !== (slot === "sandbox") || typeof slot === "number" && look !== slot))
    throw new Error("Valley does not match the saved slot");
  return look;
}

/* Version one used a 144-square box, including one sentinel on every side of
   every layer. Only the playable rows are copied. The new land around them and
   the first day's ground for weathering come from the original seed. */
function expand(d: Saved, v: Valley) {
  const { valley, wishes, view, trees } = structuredClone({ valley: d.valley, wishes: d.wishes, view: d.view, trees: d.world.trees });
  const { landmark } = v.land;
  const { warmth, raining, tick } = d.world;
  Object.assign(v.w, { warmth, raining, tick });
  for (const k of ["m", "a", "s"] as const) {
    for (let y = 0; y < H; y++) for (let z = 0; z < CORE; z++) {
      const row = (y + 1) * OLD_LAYER + (z + 1) * OLD_ROW + 1;
      v.w[k].set(d.world[k].subarray(row, row + CORE), at(WEST, y, NORTH + z));
    }
  }
  for (const k of ["tread", "scar"]) {
    const old = valley[k] as Uint8Array | undefined, next = new Uint8Array(W * D);
    if (old) for (let z = 0; z < CORE; z++) next.set(old.subarray(z * CORE, (z + 1) * CORE), (z + NORTH) * W + WEST);
    valley[k] = next;
  }
  Object.assign(v, valley);

  /* Move absolute positions once. Keep references such as folk.home intact,
     and leave velocities, ids and ship-local cells alone. */
  type Position = { x?: number; z?: number; ox?: number; oz?: number; tx?: number; tz?: number; fromX?: number; fromZ?: number; gx?: number; gz?: number };
  const moved = new Set<object>();
  function move(p?: Position | null) {
    if (!p || moved.has(p)) return;
    moved.add(p);
    for (const k of ["x", "ox", "tx", "fromX", "gx"] as const) if (p[k] !== undefined) p[k] += WEST;
    for (const k of ["z", "oz", "tz", "fromZ", "gz"] as const) if (p[k] !== undefined) p[k] += NORTH;
  }
  function shift(p?: number[] | null, z = 1) {
    if (!p || moved.has(p)) return;
    moved.add(p); p[0] += WEST; p[z] += NORTH;
  }
  const cell = (i: number) => at(WEST + i % OLD_ROW - 1, Math.floor(i / OLD_LAYER) - 1, NORTH + Math.floor(i / OLD_ROW) % OLD_ROW - 1);
  const l = v.land;
  for (const p of [l.village, l.lake, l.peak, l.mesa, l.island, l.dunes, v.flow, v.giant?.no, wishes.glint]) shift(p);
  l.landmark = landmark;
  for (const p of [l.spring, l.cave, v.pond, ...v.bushes, ...v.shores]) shift(p, 2);
  for (const s of v.sites) { move(s); move(s.why); shift(s.door, 2); s.cells = s.cells.map(cell); }
  for (const t of trees) { move(t); t.cells = t.cells.map(cell); }
  /* A generated palm can lean past the saved boundary. Remove only leaves
     that belonged exclusively to trees replaced by this save. */
  const outside = v.w.trees.filter(t => !inCore(t.x, t.z));
  for (const t of v.w.trees) if (inCore(t.x, t.z)) for (const i of t.cells) {
    if (inCore(xOf(i), zOf(i))) continue;
    const m = v.w.m[i];
    if ((m === M.LEAF || m === M.PINE || m === M.BLOSSOM) && !outside.some(q => q.cells.includes(i))) v.w.clear(i);
  }
  v.w.trees = [...trees, ...outside];
  for (const p of [v.goat, v.giant, v.vent, v.alarm, v.watch, v.ship, view, ...v.folk, ...v.ducks, ...v.graves,
    ...v.ghosts, ...v.clouds, ...v.meteors, ...v.rockets, ...v.blaze, ...v.spooks, ...v.balls, ...v.follies, ...(v.ship?.crew ?? [])]) move(p);
  if (wishes.live) {
    for (const a of wishes.live.acts) move(a);
    const state = wishes.live.s as Position & { spot?: number[]; p0?: number[] };
    move(state); shift(state.spot); shift(state.p0);
  }
  return { wishes, view };
}

export function unpack(d: Saved, slot?: Slot): { v: Valley; w: Wishes; view: Record<string, number> } {
  const look = check(d, slot);
  const v = new Valley(d.valley.seed as number, true, look, d.version === 1 ? undefined : d.valley.land as Land);
  const { wishes, view } = d.version === 1 ? expand(d, v) : d;
  if (d.version === VERSION) { Object.assign(v, d.valley); Object.assign(v.w, d.world); }
  v.blueprints = readLibrary(d.valley.blueprints);
  v.w.resetTerrainCache();
  v.look = look;
  for (const c of v.clouds) c.held = false;
  for (const s of v.sites) s.workers = 0; for (const f of v.folk) { f.did ??= {}; f.title ??= ""; f.rank ??= 0; f.mem ??= ""; f.quirk ??= ""; f.kid ??= 0; f.of ??= ""; f.starve ??= 0; } v.larder ??= { eaten: 0, made: 0, was: v.stock.food }; if (v.ship) for (const f of v.ship.crew) f.task = null; v.w.wake.fill(1); v.w.dirty.fill(1);
  const w = new Wishes(v, wishes.sandbox);
  /* Only the extra land's gold is new. Keep any progress the player made
     towards uncovering gold in the original valley. */
  if (d.version === 1 && wishes.gold0) wishes.gold0 += w.goldOpen() - exposedGold(d.world.m, CORE, CORE);
  w.restore(wishes); return { v, w, view: view as Record<string, number> };
}
let busy = false, more: (() => void) | null = null;
export async function save(v: Valley, w: Wishes, view: object, as?: "before") { if (busy) { if (as) setTimeout(() => save(v, w, view, as), 250); else { const was = more; await new Promise<void>(ok => { more = () => { was?.(); void save(v, w, view).then(ok); }; }); } return; } busy = true; try { await run("readwrite", s => s.put(pack(v, w, view), as ?? (w.sandbox ? KEYS[1] : own(v.look)))); if (!w.sandbox) try { localStorage.setItem("pleasand3d.kept", "1"); if (!as) localStorage.setItem(LAST, String(v.look)); /* and how far they got, in each sort of valley */ const b = JSON.parse(localStorage.getItem("pleasand3d.been") ?? "{}"), [n, d] = b[v.look] ?? [0, 0]; b[v.look] = [Math.max(n, w.stars), d || (w.won ? 1 : 0)]; localStorage.setItem("pleasand3d.been", JSON.stringify(b)); } catch { /* never mind */ } } catch (e) { console.warn("could not save the valley", e); } finally { busy = false; const m = more; more = null; m?.(); } }
/* which: the one played last, the sandbox, how things stood before the last trouble, or one of the valleys by number */
export async function load(which: "last" | "sandbox" | "before" | number = "last") {
  /* A missing slot is distinct from a failed read. Never replace an unreadable
     save with a fresh valley on the next autosave. */
  if (which === "sandbox" || which === "before") { const d = await get(which); return d === undefined ? null : unpack(d, which); }
  const n = which === "last" ? last() : which;
  if (n >= 0) { const d = await get(own(n)); if (d !== undefined) return unpack(d, n); }
  const old = await get(KEYS[0]);
  if (old !== undefined && (which === "last" || (old.valley.look ?? 0) === n)) {
    /* A migrated copy may already exist even if localStorage lost LAST. */
    const look = (old.valley.look as number) ?? 0;
    if (which === "last") { const current = await get(own(look)); if (current !== undefined) return unpack(current, look); }
    return unpack(old, "valley");
  }
  if (which === "last") for (let k = 0; k < 4; k++) { const d = await get(own(k)); if (d !== undefined) return unpack(d, k); }
  return null;
}
export async function hasSave() {
  const keys = await run("readonly", s => s.getAllKeys());
  const looks = [0, 1, 2, 3].filter(n => keys.includes(own(n)));
  if (keys.includes(KEYS[0])) {
    const d = await get(KEYS[0]), n = (d?.valley.look as number) ?? 0;
    if (d && !looks.includes(n)) looks.push(n);
  }
  return { valley: looks.length > 0, sandbox: keys.includes(KEYS[1]), looks };
}
