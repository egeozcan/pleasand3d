/* a valley keeps itself in the browser: everything in it is plain data, once the folk have put down what they were doing. */
import { Valley } from "./game/valley.ts";
import { Wishes } from "./game/wishes.ts";
const KEYS = ["valley", "sandbox"], VERSION = 1;
/* each sort of valley is kept by itself. (there used to be only the one, and that one still counts) */
const own = (look: number) => "valley" + look, LAST = "pleasand3d.last"; const last = () => { try { const n = localStorage.getItem(LAST); return n === null ? -1 : +n; } catch { return -1; } };
const get = async (k: string) => { const d = await run("readonly", s => s.get(k)) as ReturnType<typeof pack> | undefined; return d && d.version === VERSION ? d : null; };
function db(): Promise<IDBDatabase> { return new Promise((ok, no) => { const r = indexedDB.open("pleasand3d", 1); r.onupgradeneeded = () => r.result.createObjectStore("s"); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); }); }
async function run<T>(mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> { const d = await db(); try { return await new Promise<T>((ok, no) => { const t = d.transaction("s", mode), r = f(t.objectStore("s")); t.oncomplete = () => ok(r.result); t.onerror = t.onabort = () => no(t.error); }); } finally { d.close(); } }
const WORLD = ["m", "a", "s", "trees", "warmth", "raining", "tick"] as const;
const SKIP = new Set(["firm", "w", "nav", "cues", "notes", "hand", "claimed", "lately", "gusty", "ahead", "balloon", "reach", "reachT", "wasY", "wasM", "wasS", "own_", "ownAt", "proof_"]);
export function pack(v: Valley, w: Wishes, view: object) {
  const o: Record<string, unknown> = {}, W: Record<string, unknown> = {};
  for (const [k, x] of Object.entries(v)) if (!SKIP.has(k)) o[k] = x;
  o.folk = v.folk.map(f => ({ ...f, task: null, job: "", mode: f.mode === "held" ? "air" : f.mode, inside: false, anim: "stand" }));
  if (v.ship) o.ship = { ...v.ship, crew: v.ship.crew.map(f => ({ ...f, task: null })) };
  o.goat = { ...v.goat, mode: v.goat.mode === "held" ? "air" : v.goat.mode }; o.ducks = v.ducks.map(d => ({ ...d, mode: d.mode === "held" ? "air" : d.mode }));
  for (const k of WORLD) W[k] = v.w[k];
  return { version: VERSION, at: Date.now(), valley: o, world: W, wishes: w.keep(), view };
}
export function unpack(d: ReturnType<typeof pack>): { v: Valley; w: Wishes; view: Record<string, number> } {
  const v = new Valley(d.valley.seed as number, true, (d.valley.look as number) ?? 0); Object.assign(v, d.valley); Object.assign(v.w, d.world); for (const s of v.sites) s.workers = 0; for (const f of v.folk) { f.did ??= {}; f.title ??= ""; f.rank ??= 0; f.mem ??= ""; f.quirk ??= ""; f.kid ??= 0; f.of ??= ""; f.starve ??= 0; } v.larder ??= { eaten: 0, made: 0, was: v.stock.food }; if (v.ship) for (const f of v.ship.crew) f.task = null; v.w.wake.fill(1); v.w.dirty.fill(1);
  const w = new Wishes(v, d.wishes.sandbox); w.restore(d.wishes); return { v, w, view: d.view as Record<string, number> };
}
let busy = false, more: (() => void) | null = null;
export async function save(v: Valley, w: Wishes, view: object, as?: "before") { if (busy) { if (as) setTimeout(() => save(v, w, view, as), 250); else { const was = more; await new Promise<void>(ok => { more = () => { was?.(); void save(v, w, view).then(ok); }; }); } return; } busy = true; try { await run("readwrite", s => s.put(pack(v, w, view), as ?? (w.sandbox ? KEYS[1] : own(v.look)))); if (!w.sandbox) try { localStorage.setItem("pleasand3d.kept", "1"); if (!as) localStorage.setItem(LAST, String(v.look)); /* and how far they got, in each sort of valley */ const b = JSON.parse(localStorage.getItem("pleasand3d.been") ?? "{}"), [n, d] = b[v.look] ?? [0, 0]; b[v.look] = [Math.max(n, w.stars), d || (w.won ? 1 : 0)]; localStorage.setItem("pleasand3d.been", JSON.stringify(b)); } catch { /* never mind */ } } catch (e) { console.warn("could not save the valley", e); } finally { busy = false; const m = more; more = null; m?.(); } }
/* which: the one played last, the sandbox, how things stood before the last trouble, or one of the valleys by number */
export async function load(which: "last" | "sandbox" | "before" | number = "last") {
  try {
    if (which === "sandbox" || which === "before") { const d = await get(which); return d ? unpack(d) : null; }
    const old = await get(KEYS[0]), is = (d: typeof old, n: number) => (d && (((d.valley.look as number) ?? 0) === n) ? d : null); const n = which === "last" ? last() : which;
    const d = n >= 0 ? (await get(own(n)) ?? is(old, n)) : null; if (d) return unpack(d); if (which !== "last") return null; if (old) return unpack(old); for (let k = 0; k < 4; k++) { const q = await get(own(k)); if (q) return unpack(q); } return null;
  } catch (e) { console.warn("could not load the valley", e); return null; }
}
export async function hasSave() { try { const k = await run("readonly", s => s.getAllKeys()), looks = [0, 1, 2, 3].filter(n => k.includes(own(n))); if (k.includes(KEYS[0])) { const d = await get(KEYS[0]), n = (d?.valley.look as number) ?? 0; if (d && !looks.includes(n)) looks.push(n); } return { valley: looks.length > 0, sandbox: k.includes(KEYS[1]), looks }; } catch { return { valley: false, sandbox: false, looks: [] as number[] }; } }
