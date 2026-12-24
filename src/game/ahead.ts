/* what is on its way, and what there is to be done about it before it gets here. whoever has looked at the sky
   in time, and built a wall or found somebody with a broom, has an easier day of it, and a star for the trouble. */
import type { Valley } from "./valley.ts";
import type { ToolId } from "./wishes.ts";
import type { IdeaId } from "./ideas.ts";
import { FLOOR, LIQUID, M } from "../sim/mats.ts";
import { W, D } from "../sim/world.ts";
import { burns } from "./extras.ts";

export interface Help { icon: string; text: string; ok: boolean; /* what to press to see to it */ go?: "works" | "people" | ToolId; /* somebody has to think of it first */ idea?: IdeaId; }
export const COMING: { name: string; icon: string; say: string }[] = [
  { name: "Falling stars", icon: "meteor", say: "Somebody has been counting them, and there are fewer up there than there were." }, { name: "A very large duck", icon: "duck", say: "There are footprints by the lake. You could have a bath in one." },
  { name: "A thunderstorm", icon: "lightning", say: "Everybody's knees hurt. It is going to be a big one." }, { name: "Lava from the hill", icon: "lava", say: "The hill has been clearing its throat." }, { name: "Geese", icon: "feather", say: "There is honking on the wind, and it sounds hungry." },
  { name: "A grass fire", icon: "match", say: "Somebody up there has been careless with a pipe." }, { name: "Ghosts", icon: "star", say: "The lake has gone very quiet. They come after dark." },
  { name: "A hard frost", icon: "flake", say: "It will be a wind that blows campfires out." }, { name: "Heavy snow", icon: "snow", say: "The sky is the colour of a wet sheep." }, { name: "Snowballs", icon: "snow", say: "There is somebody up on the hill, and they are giggling." },
];
const made = (m: number) => m === M.PLANK || m === M.BRICK || m === M.GLASS || m === M.ICE || m === M.STONE || m === M.SAND || m === M.RUBBLE || m === M.DIRT;
const leafy = (m: number) => m === M.LEAF || m === M.PINE || m === M.BLOSSOM || m === M.WOOD || m === M.BERRY;
/* is there something here that was not here to begin with: a wall two up, or a ditch two down? */
export function altered(v: Valley, x: number, z: number) {
  if (x < 1 || z < 1 || x > W - 2 || z > D - 2 || v.siteAt(x, z, 1)) return false; let g = v.w.ground(x, z); /* (snow is not a wall. it only looks like one) */ while (g > 1 && v.w.get(x, g, z) === M.SNOW) g--; const i = z * W + x, was = v.wasY[i], m = v.w.get(x, g, z);
  if (leafy(v.wasM[i])) return m === M.BRICK || m === M.PLANK && !!FLOOR[v.w.get(x, g - 1, z)]; return g >= was + 2 && made(m) || g <= was - 2;
}
export interface Line { n: number; of: number; need: number; gaps: [number, number, number][]; }
/* a wall or a ditch across the way, looked at from where the trouble will come from. gaps: where it still gets through */
export function across(v: Valley, from: [number, number], wide: number, near: number, far: number, posts: number): Line {
  const [vx, vz] = v.land.village, L = Math.hypot(vx - from[0], vz - from[1]) || 1, dx = (vx - from[0]) / L, dz = (vz - from[1]) / L, gaps: Line["gaps"] = []; let n = 0; const of = wide * 2 + 1;
  for (let o = -wide; o <= wide; o++) { let ok = false; for (let t = near; t < Math.min(far, L - 11) && !ok; t++) ok = altered(v, Math.round(from[0] + dx * t - dz * o), Math.round(from[1] + dz * t + dx * o)); if (ok) n++; else if (o % 2 === 0) { const x = Math.round(from[0] + dx * posts - dz * o), z = Math.round(from[1] + dz * posts + dx * o); if (v.w.inside(x, 1, z)) gaps.push([x + 0.5, v.w.ground(x, z) + 1, z + 0.5]); } }
  return { n, of, need: Math.ceil(of * 0.66), gaps };
}
/* the same, but in a bow round the village, on one side of it. dry: only what a grass fire minds */
export function round(v: Valley, a: number, half: number, of: number, near: number, far: number, posts: number, dry: boolean): Line {
  const [vx, vz] = v.land.village, gaps: Line["gaps"] = []; let n = 0;
  for (let k = 0; k < of; k++) {
    const b = a + (k / (of - 1) - 0.5) * 2 * half, c = Math.cos(b), s = Math.sin(b); let ok = false, run = 0;
    for (let r = near; r < far && !ok; r++) { const x = Math.round(vx + c * r), z = Math.round(vz + s * r); if (x < 2 || z < 2 || x > W - 3 || z > D - 3) break; if (dry) { const g = v.w.ground(x, z); if (v.siteAt(x, z)) { run = 0; continue; } run = !burns(v, x, z, g) && !leafy(v.w.get(x, g, z)) || LIQUID[v.w.get(x, g + 1, z)] || !leafy(v.wasM[z * W + x]) && g <= v.wasY[z * W + x] - 3 ? run + 1 : 0; ok = run >= 2; } else ok = altered(v, x, z); }
    if (ok) n++; else { const x = Math.round(vx + c * posts), z = Math.round(vz + s * posts); if (v.w.inside(x, 1, z)) gaps.push([x + 0.5, v.w.ground(x, z) + 1, z + 0.5]); }
  }
  return { n, of, need: Math.ceil(of * 0.66), gaps };
}
/* lanterns near where people live, whoever put them there */
export function lamps(v: Valley) { const [vx, vz] = v.land.village, w = v.w; let n = v.count("lamp"); for (let z = Math.max(1, vz - 36); z < Math.min(D - 1, vz + 36); z++) for (let x = Math.max(1, vx - 36); x < Math.min(W - 1, vx + 36); x++) { const y = w.top(x, z); for (let k = 0; k < 3; k++) if (w.get(x, y - k, z) === M.LAMP && !v.siteAt(x, z)) { n++; break; } } return n; }
export const lampBy = (v: Valley, x: number, y: number, z: number, r = 7) => { for (let q = -r; q <= r; q++) for (let p = -r; p <= r; p++) for (let k = -1; k < 9; k++) if (v.w.inside(x + p, y + k, z + q) && v.w.get(x + p, y + k, z + q) === M.LAMP) return true; return false; };

/* only what can be had. a list of things nobody has invented is not advice */
export const helps = (v: Valley, kind: number, line: Line | null, bad = 0): Help[] => all(v, kind, line, bad).filter(h => h.ok || !(h.idea && !v.ideas.has(h.idea)) && !(h.go === "firework" && v.stars < 12));
/* and what there might be next time */
export const later = (v: Valley, kind: number, line: Line | null): string[] => all(v, kind, line, 0).filter(h => !h.ok && h.idea && !v.ideas.has(h.idea)).map(h => ({ watch: "a watchtower", masonry: "stone houses", beacon: "a lighthouse", coats: "scarves" } as Record<string, string>)[h.idea!] ?? h.idea!);
function all(v: Valley, kind: number, line: Line | null, bad: number): Help[] {
  /* whatever is knocked down is put up again out of what is on the pile, and straight away if there is enough of it */
  const pile = 30 + bad * 15, wood: Help = { icon: "wood", text: `WOOD put by, to mend things with: ${Math.min(pile, v.stock.wood)} of ${pile}`, ok: v.stock.wood >= pile, go: "people" };
  const has = (k: "tower" | "light" | "mill") => v.sites.some(s => s.kind === k && s.once && s.done), guards = v.folk.filter(f => f.trade === "guard" && !f.dead).length, homes = v.sites.filter(s => s.beds && s.once), hard = homes.filter(s => s.kind === "stonehouse").length;
  const guard = (text: string): Help => ({ icon: "broom", text, ok: guards > 0, go: "people" }), tower = (text: string): Help => ({ icon: "bell", text, ok: has("tower"), go: "works", idea: "watch" }), stone: Help = { icon: "brick", text: `Stone houses don't burn: ${hard} of ${homes.length}`, ok: homes.length > 0 && hard >= homes.length * 0.5, go: "works", idea: "masonry" }, part = (l: Line) => `${Math.min(l.n, l.need)} of ${l.need}`;
  switch (kind) {
    case 0: return [tower("A WATCHTOWER: the lookout knocks every third one down"), guard("A GUARD: runs to every fire with a bucket"), stone, wood];
    case 1: return [guard("A GUARD: bangs a saucepan at it, once"), { icon: "seed", text: "A heap of SEEDS laid out, well away from the houses", ok: seeds(v) >= 24, go: "seed" }, { icon: "firework", text: "FIREWORKS in the bag: it hates them", ok: v.stars >= 12, go: "firework" }, wood];
    case 2: { const r = v.rod(); return [{ icon: "lightning", text: "Something 14 high: lightning goes for that, and not for the roofs", ok: !!r, go: "stone" }, guard("A GUARD: runs to every fire with a bucket"), stone, wood]; }
    case 3: return [{ icon: "stoneblock", text: `A wall or a ditch two high, at the striped posts: ${line ? part(line) : "0"} parts`, ok: !!line && line.n >= line.need, go: "stone" }, tower("A WATCHTOWER: nearly twice the warning"), stone, wood];
    case 4: return [guard("A GUARD: goes for them with a broom"), { icon: "duck", text: "The GOAT at home: they are afraid of it", ok: v.goat.home, go: "hand" }, tower("A WATCHTOWER: they won't take you by surprise")];
    case 5: return [{ icon: "dig", text: `A ditch three deep, or a strip of SAND or STONE, two wide, at the posts: ${line ? part(line) : "0"} parts`, ok: !!line && line.n >= line.need, go: "dig" }, guard("A GUARD: runs to every fire with a bucket"), stone, wood];
    case 6: { const n = lamps(v); return [{ icon: "lamp", text: `Four LANTERNS among the houses: ${Math.min(4, n)} of 4`, ok: n >= 4, go: v.stars >= 18 ? "lamp" : "works" }, { icon: "light", text: "A LIGHTHOUSE: they won't come near it", ok: has("light"), go: "works", idea: "beacon" }, guard("A GUARD: sits up with a torch, and sees one off")]; }
    case 7: return [{ icon: "stoneblock", text: `A windbreak three high round the fire: ${line ? part(line) : "0"} parts`, ok: !!line && line.n >= line.need, go: "stone" }, { icon: "wood", text: `Firewood for the winter: ${Math.min(40, v.stock.wood)} of 40`, ok: v.stock.wood >= 40, go: "people" }, { icon: "scarf", text: "Everybody with a scarf on", ok: v.ideas.has("coats"), idea: "coats" }];
    case 8: { const n = homes.filter(s => lampBy(v, s.door[0], s.y, s.door[2])).length; return [{ icon: "lamp", text: `A LANTERN by each door melts half of it: ${n} of ${homes.length}`, ok: homes.length > 0 && n >= homes.length * 0.5, go: v.stars >= 18 ? "lamp" : "works" }, guard(`GUARDS: each digs out a door by themselves${guards ? ` (${guards})` : ""}`), { icon: "scarf", text: "Everybody with a scarf on", ok: v.ideas.has("coats"), idea: "coats" }]; }
    default: return [{ icon: "stoneblock", text: `A wall or a ditch two high, at the striped posts: ${line ? part(line) : "0"} parts`, ok: !!line && line.n >= line.need, go: "stone" }, tower("A WATCHTOWER: the lookout stops every fourth one"), guard("A GUARD: gives one of them a good kick")];
  }
}
/* seeds lying about, a good way from anybody's roof */
export function seeds(v: Valley) { const [vx, vz] = v.land.village; let n = 0; for (let z = 2; z < D - 2; z += 1) for (let x = 2; x < W - 2; x += 1) { if (Math.hypot(x - vx, z - vz) < 24) continue; const y = v.w.top(x, z); if (v.w.get(x, y, z) === M.SEED) n++; } return n; }
