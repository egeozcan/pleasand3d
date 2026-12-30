import { brushFor, shape, validCells, type Block, type Blueprint } from "./blueprints.ts";
import { M } from "../sim/mats.ts";
import { at } from "../sim/world.ts";
import type { Valley } from "./valley.ts";
import type { ToolId, Wishes } from "./wishes.ts";

export interface Aim { x: number; y: number; z: number; turns: number }
export interface Preview { blocks: Block[]; error: string }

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
  const groups = new Map<number, { first: Block; count: number }>();
  for (const b of blocks) {
    const i = at(b.x, b.y, b.z);
    undo.push(i, v.w.m[i], b.m);
    v.w.put(i, b.m);
    // Discoveries check for nearby brush use. Cover the whole footprint
    // without filling the action history with every block of a wall.
    const tool = brushFor.get(b.m)!;
    if (!wishes.near(b.x, b.z, 8, 0, tool)) wishes.act(tool, b.x, b.z);
    if (b.m !== M.PLANK && b.m !== M.BRICK && b.m !== M.ICE && b.m !== M.GLASS) continue;
    const group = groups.get(b.m);
    if (group) group.count++;
    else groups.set(b.m, { first: b, count: 1 });
  }
  for (const [m, { first, count }] of groups) {
    const { x, y, z } = first;
    v.note("painted", x, y, z, count, undefined, String(m));
  }
  return { error, undo };
}
