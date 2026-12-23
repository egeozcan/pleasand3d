/* a valley keeps itself in the browser: everything in it is plain data, once the folk have put down what they were doing. */
import { Valley } from "./game/valley.ts";
import { Wishes } from "./game/wishes.ts";
const KEYS = ["valley", "sandbox"], VERSION = 1;
function db(): Promise<IDBDatabase> { return new Promise((ok, no) => { const r = indexedDB.open("pleasand3d", 1); r.onupgradeneeded = () => r.result.createObjectStore("s"); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); }); }
async function run<T>(mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> { const d = await db(); try { return await new Promise<T>((ok, no) => { const t = d.transaction("s", mode), r = f(t.objectStore("s")); t.oncomplete = () => ok(r.result); t.onerror = t.onabort = () => no(t.error); }); } finally { d.close(); } }
const WORLD = ["m", "a", "s", "trees", "warmth", "raining", "tick"] as const;
const SKIP = new Set(["w", "nav", "cues", "notes", "hand", "claimed", "lately", "gusty", "ahead"]);
export function pack(v: Valley, w: Wishes, view: object) {
  const o: Record<string, unknown> = {}, W: Record<string, unknown> = {};
  for (const [k, x] of Object.entries(v)) if (!SKIP.has(k)) o[k] = x;
  o.folk = v.folk.map(f => ({ ...f, task: null, job: "", mode: f.mode === "held" ? "air" : f.mode, inside: false, anim: "stand" }));
  o.goat = { ...v.goat, mode: v.goat.mode === "held" ? "air" : v.goat.mode }; o.ducks = v.ducks.map(d => ({ ...d, mode: d.mode === "held" ? "air" : d.mode }));
  for (const k of WORLD) W[k] = v.w[k];
  return { version: VERSION, at: Date.now(), valley: o, world: W, wishes: w.keep(), view };
}
export function unpack(d: ReturnType<typeof pack>): { v: Valley; w: Wishes; view: Record<string, number> } {
  const v = new Valley(d.valley.seed as number, true); Object.assign(v, d.valley); Object.assign(v.w, d.world); for (const s of v.sites) s.workers = 0; v.w.wake.fill(1); v.w.dirty.fill(1);
  const w = new Wishes(v, d.wishes.sandbox); w.restore(d.wishes); return { v, w, view: d.view as Record<string, number> };
}
let busy = false;
export async function save(v: Valley, w: Wishes, view: object) { if (busy) return; busy = true; try { await run("readwrite", s => s.put(pack(v, w, view), KEYS[w.sandbox ? 1 : 0])); } catch (e) { console.warn("could not save the valley", e); } finally { busy = false; } }
export async function load() { try { const all = [await run("readonly", s => s.get(KEYS[0])), await run("readonly", s => s.get(KEYS[1]))].filter(d => d && d.version === VERSION).sort((a, b) => b.at - a.at); return all.length ? unpack(all[0]) : null; } catch (e) { console.warn("could not load the valley", e); return null; } }
export async function hasSave() { try { return (await run("readonly", s => s.count())) > 0; } catch { return false; } }
