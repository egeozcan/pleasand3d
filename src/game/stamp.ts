import { brushFor, shape, validCells, type Block, type Blueprint } from "./blueprints.ts";
import { MADE, surveyStarts } from "./extras.ts";
import type { Body } from "./body.ts";
import { M } from "../sim/mats.ts";
import { at, W } from "../sim/world.ts";
import type { Giant, Valley } from "./valley.ts";
import { ACTION_LIMIT, type ToolId, type Wishes } from "./wishes.ts";

export interface Aim { x: number; y: number; z: number; turns: number }
export interface Preview { blocks: Block[]; error: string }

// The walking column alone misses outstretched bills, the goat's back
// and people asleep on the grass. Mark the main body parts once per aim.
// Dimensions are in valley blocks, independent of the camera's zoom.
function actorCells(v: Valley) {
  const cells = new Set<number>();
  const box = (x: number, y: number, z: number, rx: number, ry: number, rz: number) => {
    for (let Y = Math.floor(y - ry); Y < y + ry; Y++)
      for (let Z = Math.floor(z - rz); Z < z + rz; Z++)
        for (let X = Math.floor(x - rx); X < x + rx; X++)
          if (v.w.inside(X, Y, Z)) cells.add(at(X, Y, Z));
  };
  const pose = (b: Body, pivot: number, roll = b.roll, lift = 0) => {
    box(b.x, b.y + b.tall / 2, b.z, 0.45, b.tall / 2, 0.45);
    const c = Math.cos(roll), s = Math.sin(roll), dx = Math.sin(b.yaw), dz = Math.cos(b.yaw);
    // Rotate each part's centre and half extents into the valley.
    return (up: number, ahead: number, rx: number, ry: number, rz: number) => {
      const forward = ahead * c + (up - pivot) * s, depth = rz * Math.abs(c) + ry * Math.abs(s);
      const y = b.y + lift + pivot + (up - pivot) * c - ahead * s;
      box(b.x + dx * forward, y, b.z + dz * forward, rx * Math.abs(dz) + depth * Math.abs(dx),
        ry * Math.abs(c) + rz * Math.abs(s), rx * Math.abs(dx) + depth * Math.abs(dz));
    };
  };
  for (const f of v.folk) {
    const lying = f.anim === "sleep" && f.mode === "ground", k = f.kid ? 0.62 : 1;
    const striding = f.moved || f.mode !== "ground" || f.anim === "swim";
    const hop = f.anim === "cheer" ? 0.4 : 0; // Half the height of the jump.
    const part = pose(f, (lying ? 0.6 : 2.4) * k, lying && Math.abs(f.roll) < 0.1 ? 1.45 : f.roll,
      (lying ? 0.35 : f.anim === "sit" ? -0.75 : f.anim === "swim" ? -0.5 : 0) +
      (f.moved ? Math.abs(Math.sin(f.gait)) * 0.22 : 0));
    // Feet can reach a whole block ahead of the walking column.
    if (f.anim === "sit") part(1.2 * k, 0.65 * k, 0.7 * k, 0.5 * k, 0.8 * k);
    else part(0.7 * k, 0, 0.7 * k, (striding ? 0.84 : 0.74) * k, (striding ? 1.45 : 0.55) * k);
    // Leave room for the sweep of the arms about the shoulders while
    // working or carrying something, including when a worker sits down.
    const reaching = f.carry || striding || (f.anim !== "stand" && !lying);
    part(2.65 * k + hop, 0, 1.35 * k, 1.55 * k + hop, (reaching ? 1.5 : 0.6) * k);
    part(3.7 * k + hop, 0, 0.85 * k, k + hop, 0.85 * k);
  }
  const goat = pose(v.goat, 1.5);
  goat(0.75, 0, 0.65, 0.8, v.goat.moved || v.goat.mode !== "ground" ? 2.1 : 1.15);
  goat(1.85, 0, 0.7, 0.63, 1.3);
  goat(2.33, -1.35, 0.18, 0.3, 0.25); // The tilted tail clears the back.
  // The horns tilt less than the muzzle, even while chewing.
  if (v.goat.chew) goat(2.5, 1.85, 0.9, 1.3, 1.1);
  else {
    goat(3, 1.75, 0.9, 1.2, 0.95);
    goat(3.75, 0.85, 0.4, 0.5, 0.45);
  }
  for (const d of v.ducks) {
    if (d.dead) continue;
    const k = d.goose ? 1.45 : d.kid ? 0.55 : 1, part = pose(d, 0.9 * k);
    const wings = d.flap || d.mode !== "ground" || d.goose?.gone;
    part(0.22 * k, 0, 0.4 * k, 0.3 * k, 0.55 * k);
    part(1.05 * k, -0.2 * k, 1.1 * k, 0.68 * k, (d.goose ? 1.45 : 1.2) * k);
    // Both wings pivot at foot height. The tips reach furthest sideways
    // on the downstroke, beyond their span when held horizontal.
    if (wings) {
      if (d.goose) part(1.15 * k, -0.1 * k, 3.2 * k, 1.5 * k, 0.95 * k);
      else part(0.75 * k, -0.05 * k, 2.21 * k, 1.05 * k, 0.75 * k);
    }
    if (d.goose) {
      const lunging = d.quack <= 130 && !d.goose.scared;
      if (lunging) part(2 * k, 1.8 * k, 0.4 * k, 1.2 * k, 1.21 * k);
      else part(2.26 * k, 1.35 * k, 0.4 * k, 1.2 * k, 0.85 * k);
    } else {
      part(1.95 * k, k, 0.5 * k, 0.8 * k, 0.85 * k);
      part(2.38 * k, 0.95 * k, 0.52 * k, 0.16 * k, 0.18 * k); // Eyes
    }
  }
  return cells;
}

// The giant has no ordinary Body. Allow room for the torso and the head
// in the direction it faces, including the bill when it bends to eat.
function inGiant(g: Giant, x: number, y: number, z: number) {
  const dy = y - g.y;
  if (dy <= -1.25 || dy >= 19) return false;
  const dx = x + 0.5 - g.x, dz = z + 0.5 - g.z, s = Math.sin(g.yaw), c = Math.cos(g.yaw);
  const side = Math.abs(dx * c - dz * s), forward = dx * s + dz * c;
  // Half a voxel projected onto either of the duck's horizontal axes.
  const pad = (Math.abs(s) + Math.abs(c)) / 2;
  if (dy < 11 && side < 4.8 + pad && forward > -8.2 - pad && forward < 6.2 + pad) return true;
  const wingsOut = g.fly > 0 || g.scared > 0 || g.oy - g.y > 0.3;
  // The downstroke reaches almost 13 blocks from the centre at full scale.
  if (wingsOut && dy < 11.25 && side < 13 + pad && forward > -5.25 - pad && forward < 3.6 + pad) return true;
  if (side >= 3 + pad || forward <= (g.scared ? -1 : 0) - pad) return false;
  return g.peck > 0 ? dy > 1 && forward < 13.25 + pad : dy > 5.5 && forward < 10.6 + pad;
}

function obstruction(v: Valley, unlocked: ReadonlySet<ToolId>, blocks: Block[]) {
  // A builder may have to dig or fill outside the nominal box too.
  const reserved = new Set<number>();
  for (const site of v.sites) for (const i of site.cells) reserved.add(i);
  const bodies = actorCells(v);
  for (const { x, y, z, m } of blocks) {
    if (!unlocked.has(brushFor.get(m)!)) return "That plan uses a locked material.";
    if (!v.w.inside(x, y, z)) return "Move the whole plan inside the valley.";
    if (reserved.has(at(x, y, z)) || v.sites.some(s =>
      x >= s.x && x < s.x + s.w && z >= s.z && z < s.z + s.d && y >= s.y && y <= s.y + s.h))
      return "That spot belongs to a building.";
    const old = v.w.get(x, y, z);
    if (old !== M.EMPTY && old !== M.TUFT && old !== M.FLOWER) return "Something’s in the way. Try going up.";
    if (bodies.has(at(x, y, z))) return "Somebody’s in the way.";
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
  const groups = new Map<number, { first: Block; columns: Set<number>; count: number; starts: Uint32Array[] }>();
  for (const b of blocks) {
    const i = at(b.x, b.y, b.z);
    undo.push(i, v.w.m[i], b.m);
    v.w.put(i, b.m);
    let group = groups.get(b.m);
    if (!group) {
      group = { first: b, columns: new Set(), count: 0, starts: [] };
      groups.set(b.m, group);
    }
    group.count++;
    if (MADE.has(b.m)) building.add(i);
    // Keep every occupied column. Even adjacent blocks can be on opposite
    // sides of a wish's range, and rotation must not change who gets credit.
    group.columns.add(b.x + W * b.z);
  }
  // Nearby buildings can be separate, and one building can use several
  // materials. Group by connected pieces for the village's inspection.
  for (const part of surveyStarts(building)) groups.get(v.w.m[part[0]])!.starts.push(part);
  const tick = v.tick, firstNote = v.notes.length;
  const before = new Set(wishes.acts);
  for (const [m, { first, columns, count, starts }] of groups) {
    const { x, y, z } = first;
    wishes.act(brushFor.get(m)!, x, z, { columns: Uint32Array.from(columns), starts });
    if (MADE.has(m)) v.note("painted", x, y, z, count, undefined, String(m));
  }
  // Each material appends a distinct action. Keep the actual references
  // so undoing one copy cannot cancel a different copy on the same turn.
  const actions = wishes.acts.slice(-groups.size), notes = v.notes.slice(firstNote);
  function cancel() {
    if (v.tick !== tick) return; // The simulation already saw the stamp.
    // A pour after stamping is not itself undoable. Replay the surviving
    // actions in order before applying the village's history limit.
    const later = wishes.acts.filter(a => !before.has(a) && !actions.includes(a));
    wishes.acts = [...before, ...later].slice(-ACTION_LIMIT);
    for (const note of notes) {
      const i = v.notes.indexOf(note);
      if (i < 0) continue;
      v.notes.splice(i, 1);
      v.seenOf.painted -= note.n;
    }
  }
  return { error, undo, cancel };
}
