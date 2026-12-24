/* a valley keeps itself in the browser: everything in it is plain data, once the folk have put down what they were doing. */
import { Valley } from "./game/valley.ts";
import { Wishes } from "./game/wishes.ts";
const KEYS = ["valley", "sandbox"], VERSION = 1;
function db(): Promise<IDBDatabase> { return new Promise((ok, no) => { const r = indexedDB.open("pleasand3d", 1); r.onupgradeneeded = () => r.result.createObjectStore("s"); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); }); }
async function run<T>(mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> { const d = await db(); try { return await new Promise<T>((ok, no) => { const t = d.transaction("s", mode), r = f(t.objectStore("s")); t.oncomplete = () => ok(r.result); t.onerror = t.onabort = () => no(t.error); }); } finally { d.close(); } }
const WORLD = ["m", "a", "s", "trees", "warmth", "raining", "tick"] as const;
const SKIP = new Set(["w", "nav", "cues", "notes", "hand", "claimed", "lately", "gusty", "ahead", "balloon", "reach", "reachT", "wasY", "wasM", "own_", "ownAt"]);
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
export async function save(v: Valley, w: Wishes, view: object, as?: "before") { if (busy) { if (as) setTimeout(() => save(v, w, view, as), 250); else more = () => save(v, w, view); return; } busy = true; try { await run("readwrite", s => s.put(pack(v, w, view), as ?? KEYS[w.sandbox ? 1 : 0])); if (!w.sandbox) try { localStorage.setItem("pleasand3d.kept", "1"); /* and how far they got, in each sort of valley */ const b = JSON.parse(localStorage.getItem("pleasand3d.been") ?? "{}"), [n, d] = b[v.look] ?? [0, 0]; b[v.look] = [Math.max(n, w.stars), d || (w.won ? 1 : 0)]; localStorage.setItem("pleasand3d.been", JSON.stringify(b)); } catch { /* never mind */ } } catch (e) { console.warn("could not save the valley", e); } finally { busy = false; const m = more; more = null; m?.(); } }
export async function load(sandbox: boolean | "before" = false) { try { const d = await run("readonly", s => s.get(sandbox === "before" ? sandbox : KEYS[sandbox ? 1 : 0])); return d && d.version === VERSION ? unpack(d) : null; } catch (e) { console.warn("could not load the valley", e); return null; } }
export async function hasSave() { try { const k = await run("readonly", s => s.getAllKeys()); return { valley: k.includes(KEYS[0]), sandbox: k.includes(KEYS[1]) }; } catch { return { valley: false, sandbox: false }; } }
