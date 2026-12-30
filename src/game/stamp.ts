import { brushFor, shape, validCells, type Block, type Blueprint } from "./blueprints.ts";
import { M } from "../sim/mats.ts";
import { at } from "../sim/world.ts";
import type { Giant, Valley } from "./valley.ts";
import type { ToolId, Wishes } from "./wishes.ts";

export interface Aim { x: number; y: number; z: number; turns: number }
export interface Preview { blocks: Block[]; error: string }

// The giant has no ordinary Body. Allow room for the torso and the head
// in the direction it faces, including the bill when it bends to eat.
function inGiant(g: Giant, x: number, y: number, z: number) {
  const dy = y - g.y;
  if (dy <= -1 || dy >= 18.5) return false;
  const dx = x + 0.5 - g.x, dz = z + 0.5 - g.z, s = Math.sin(g.yaw), c = Math.cos(g.yaw);
  const side = Math.abs(dx * c - dz * s), forward = dx * s + dz * c;
  return (dy < 10.5 && side < 5.5 && forward > -8.5 && forward < 6.5) ||
    (dy > 5.5 && side < 3.5 && forward > -0.5 && forward < (g.peck ? 14 : 10.5));
}

function obstruction(v: Valley, unlocked: ReadonlySet<ToolId>, blocks: Block[]) {
  // A builder may have to dig or fill outside the nominal box too.
  const reserved = new Set<number>();
  for (const site of v.sites) for (const i of site.cells) reserved.add(i);
  const bodies = [...v.folk, ...v.ducks, v.goat];
  for (const { x, y, z, m } of blocks) {
    if (!unlocked.has(brushFor.get(m)!)) return "That plan uses a locked material.";
    if (!v.w.inside(x, y, z)) return "Move the whole plan inside the valley.";
    if (reserved.has(at(x, y, z)) || v.sites.some(s =>
      x >= s.x && x < s.x + s.w && z >= s.z && z < s.z + s.d && y >= s.y && y <= s.y + s.h))
      return "That spot belongs to a building.";
    const old = v.w.get(x, y, z);
    if (old !== M.EMPTY && old !== M.TUFT && old !== M.FLOWER) return "Something’s in the way. Try going up.";
    if (bodies.some(f => Math.abs(f.x - x - 0.5) < 0.95 && Math.abs(f.z - z - 0.5) < 0.95 &&
      y + 1 > f.y && y < f.y + f.tall)) return "Somebody’s in the way.";
    if (v.giant && inGiant(v.giant, x, y, z)) return "The giant duck is in the way.";
  }
  return "";
}

export function preview(v: Valley, wishes: Wishes, plan: Blueprint, aim: Aim | null): Preview {
  if (!aim || ![aim.x, aim.y, aim.z, aim.turns].every(Number.isSafeInteger))
    return { blocks: [], error: "Pick a spot in the valley." };
  if (!validCells(plan.cells)) return { blocks: [], error: "Invalid blueprint." };
  const { blocks } = shape(plan, aim.turns);
  if (!blocks.length) return { blocks, error: "Draw something first." };
  for (const b of blocks) { b.x += aim.x; b.y += aim.y; b.z += aim.z; }
  return { blocks, error: obstruction(v, wishes.unlocked, blocks) };
}

/* Recompute the complete preview on confirmation. No writing, charging or
   notifying the village until every painted block has passed the same test. */
export function stamp(v: Valley, wishes: Wishes, plan: Blueprint, aim: Aim | null) {
  const { blocks, error } = preview(v, wishes, plan, aim);
  const undo: number[] = [];
  if (error) return { error, undo };
  const groups = new Map<number, { spots: Block[]; count: number }>();
  for (const b of blocks) {
    const i = at(b.x, b.y, b.z);
    undo.push(i, v.w.m[i], b.m);
    v.w.put(i, b.m);
    let group = groups.get(b.m);
    if (!group) {
      group = { spots: [], count: 0 };
      groups.set(b.m, group);
    }
    group.count++;
    // Sample actual ink more closely than the smallest discovery radius.
    if (!group.spots.some(p => Math.hypot(p.x - b.x, p.z - b.z) <= 8)) group.spots.push(b);
  }
  for (const [m, { spots, count }] of groups) {
    const [{ x, y, z }, ...rest] = spots;
    wishes.act(brushFor.get(m)!, x, z, rest.length ? rest.map(({ x, z }) => ({ x, z })) : undefined);
    if (m === M.PLANK || m === M.BRICK || m === M.ICE || m === M.GLASS)
      v.note("painted", x, y, z, count, undefined, String(m));
  }
  return { error, undo };
}
