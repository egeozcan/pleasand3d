import type { Blueprint } from "../game/blueprints.ts";
import { preview, stamp, type Aim, type Preview } from "../game/stamp.ts";
import { rgb, type Boxes } from "../render/boxes.ts";
import { DEF } from "../sim/mats.ts";
import { H } from "../sim/world.ts";
import type { Hand, Hit } from "./hand.ts";
import { img } from "./icons.ts";
import { play } from "./audio.ts";

export function placeBlueprint(hand: Hand, plan: Blueprint, edit: () => void, done: () => void, changed: () => void) {
  const panel = document.createElement("section");
  panel.id = "bp-stamp"; panel.className = "box";
  panel.setAttribute("role", "dialog"); panel.setAttribute("aria-label", "Place blueprint");
  panel.innerHTML = `<header>${img("blueprint")}<b></b><span></span></header>
    <output aria-live="polite"></output>
    <div><button data-edit>Edit</button><button data-turn aria-keyshortcuts="T">Turn ↻</button>
    <button data-lower aria-label="Lower">▼</button><button data-raise aria-label="Raise">▲</button>
    <button class="gold" data-stamp>Stamp</button><button data-done>Done</button></div>`;
  const button = (id: string) => panel.querySelector<HTMLButtonElement>(`[data-${id}]`)!;
  const output = panel.querySelector("output")!, level = panel.querySelector("span")!;
  panel.querySelector("b")!.textContent = plan.name;
  let target: Aim | null = null, turn = 0, lift = 0, count = 0;
  let ghost: Preview | null = null;
  const message = (s: string, bad = false) => {
    output.textContent = s; output.classList.toggle("bad", bad);
  };
  const update = () => {
    ghost = target ? preview(hand.v, hand.wishes, plan, target) : null;
    button("stamp").disabled = !ghost || !!ghost.error;
    button("lower").disabled = !target || target.y <= 0;
    button("raise").disabled = !target || target.y >= H - 1;
    level.textContent = `${turn * 90}°` + (target ? ` · Height ${target.y}` : "") + (count ? ` · Placed ${count}` : "");
    if (ghost?.error) message(ghost.error, true);
    else if (target) message("Ready to stamp. Drag on the valley to aim again.");
    else message(count ? "Placed! Pick another spot, or press Done." : "Tap or drag on the valley to aim. The clock is waiting.");
  };
  const rotate = () => { turn = (turn + 1) % 4; if (target) target.turns = turn; update(); };
  const move = (dy: number) => {
    if (!target) return;
    target.y += dy; lift += dy; update();
  };
  button("edit").onclick = edit; button("done").onclick = done;
  button("turn").onclick = rotate;
  button("raise").onclick = () => move(1);
  button("lower").onclick = () => move(-1);
  button("stamp").onclick = () => {
    if (!target || hand.occupied) return;
    const result = stamp(hand.v, hand.wishes, plan, target);
    if (result.error) { update(); play("no"); return; }
    hand.remember(result.undo, result.cancel); changed();
    hand.sfx("build", target); count++; target = null; update();
  };
  update();
  return {
    panel, rotate,
    aim(hit: Hit | null) {
      const y = hit ? hit.y + 1 + lift : 0;
      if (target && hit && target.x === hit.x && target.z === hit.z && target.y === y) return;
      target = hit ? { x: hit.x, y, z: hit.z, turns: turn } : null;
      update();
    },
    draw(bits: Boxes) {
      if (!ghost || !target) return;
      const bad = !!ghost.error;
      let minX = Infinity, minZ = Infinity, maxX = -Infinity, maxZ = -Infinity;
      for (const { x, y, z, m } of ghost.blocks) {
        const c = rgb(bad ? "#ff4435" : DEF[m].cols[0]);
        bits.box(x + 0.5, y + 0.5, z + 0.5, 0.96, 0.96, 0.96, c[0] + 0.12, c[1] + 0.12, c[2] + 0.12, -1.45);
        minX = Math.min(x, minX); minZ = Math.min(z, minZ);
        maxX = Math.max(x + 1, maxX); maxZ = Math.max(z + 1, maxZ);
      }
      if (!ghost.blocks.length) return;
      const g = bad ? 0.08 : 0.72;
      for (const x of [minX, maxX]) for (const z of [minZ, maxZ]) {
        const y = target.y + 0.16, dx = x === minX ? 1 : -1, dz = z === minZ ? 1 : -1;
        bits.box(x + dx * 0.55, y, z, 1.6, 0.28, 0.3, 1, g, 0.06, 1.8);
        bits.box(x, y, z + dz * 0.55, 0.3, 0.28, 1.6, 1, g, 0.06, 1.8);
      }
    },
  };
}
