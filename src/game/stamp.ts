import { brushFor, shape, validCells, type Block, type Blueprint } from "./blueprints.ts";
import { MADE, surveyStarts } from "./extras.ts";
import type { Body } from "./body.ts";
import { M } from "../sim/mats.ts";
import { at } from "../sim/world.ts";
import type { Giant, Valley } from "./valley.ts";
import type { ToolId, Wishes } from "./wishes.ts";

export interface Aim { x: number; y: number; z: number; turns: number }
export interface Preview { blocks: Block[]; error: string }

// Ducks and the goat carry their heads out in front of their walking
// column. Rotate these extra volumes once per aim, including in flight.
function actorVolumes(v: Valley) {
  const bodies: Pick<Body, "x" | "y" | "z" | "tall">[] = [...v.folk, v.goat];
  const head = (b: Body, ahead: number, height: number, half: number, pivot: number) => {
    const c = Math.cos(b.roll), s = Math.sin(b.roll);
    const forward = ahead * c + (height - pivot) * s;
    bodies.push({
      x: b.x + Math.sin(b.yaw) * forward, z: b.z + Math.cos(b.yaw) * forward,
      y: b.y + pivot + (height - pivot) * c - ahead * s - half, tall: half * 2,
    });
  };
  head(v.goat, v.goat.chew ? 2.2 : 1.8, v.goat.chew ? 2.3 : 3, 1.25, 1.5);
  for (const d of v.ducks) {
    if (d.dead) continue;
    bodies.push(d);
    if (d.goose) {
      const lunging = d.quack <= 130 && !d.goose.scared;
      head(d, lunging ? 3.3 : 1.8, lunging ? 3.4 : 4.2, 1.1, 1.3);
    } else {
      const k = d.kid ? 0.55 : 1;
      head(d, 1.05 * k, 2 * k, 0.68 * k, 0.9 * k);
    }
  }
  return bodies;
}

// The giant has no ordinary Body. Allow room for the torso and the head
// in the direction it faces, including the bill when it bends to eat.
function inGiant(g: Giant, x: number, y: number, z: number) {
  const dy = y - g.y;
  if (dy <= -1 || dy >= 18.5) return false;
  const dx = x + 0.5 - g.x, dz = z + 0.5 - g.z, s = Math.sin(g.yaw), c = Math.cos(g.yaw);
  const side = Math.abs(dx * c - dz * s), forward = dx * s + dz * c;
  if (dy < 10.5 && side < 5.5 && forward > -8.5 && forward < 6.5) return true;
  const wingsOut = g.fly > 0 || g.scared > 0 || g.oy - g.y > 0.3;
  if (wingsOut && dy < 14.5 && side < 11.5 && Math.abs(forward) < 5.5) return true;
  if (side >= 3.5 || forward <= (g.scared ? -2.5 : -0.5)) return false;
  return g.peck > 0 ? dy > 1 && forward < 14 : dy > 5.5 && forward < 10.5;
}

function obstruction(v: Valley, unlocked: ReadonlySet<ToolId>, blocks: Block[]) {
  // A builder may have to dig or fill outside the nominal box too.
  const reserved = new Set<number>();
  for (const site of v.sites) for (const i of site.cells) reserved.add(i);
  const bodies = actorVolumes(v);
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
  const building = new Set<number>();
  const groups = new Map<number, { spots: Block[]; count: number; starts: number[][] }>();
  for (const b of blocks) {
    const i = at(b.x, b.y, b.z);
    undo.push(i, v.w.m[i], b.m);
    v.w.put(i, b.m);
    let group = groups.get(b.m);
    if (!group) {
      group = { spots: [], count: 0, starts: [] };
      groups.set(b.m, group);
    }
    group.count++;
    if (MADE.has(b.m)) building.add(i);
    // Sample actual ink more closely than the smallest discovery radius.
    if (!group.spots.some(p => Math.hypot(p.x - b.x, p.z - b.z) <= 8)) group.spots.push(b);
  }
  // Nearby buildings can be separate, and one building can use several
  // materials. Schedule one inspection per connected piece.
  for (const part of surveyStarts(building)) groups.get(v.w.m[part[0]])!.starts.push(part);
  for (const [m, { spots, count, starts }] of groups) {
    const [{ x, y, z }, ...rest] = spots;
    wishes.act(brushFor.get(m)!, x, z, { alsoAt: rest.map(({ x, z }) => ({ x, z })), starts });
    if (MADE.has(m)) v.note("painted", x, y, z, count, undefined, String(m));
  }
  return { error, undo };
}
