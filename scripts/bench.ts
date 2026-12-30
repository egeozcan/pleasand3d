/* Keep wall-clock measurements out of the test suite. Each sample starts
   with the same terrain and random stream, including the first unsettled turns. */
import { Valley } from "../src/game/valley.ts";
import { Wishes } from "../src/game/wishes.ts";
import { Voxels } from "../src/render/voxels.ts";
import { generate } from "../src/sim/gen.ts";
import { LOOKS } from "../src/sim/looks.ts";
import { mulberry } from "../src/sim/util.ts";
import { NCH, World } from "../src/sim/world.ts";
import { terrain } from "../src/ui/map.ts";

function median(times: number[]) {
  times.sort((a, b) => a - b);
  return +times[Math.floor(times.length / 2)].toFixed(2);
}

const voxels = new Voxels({});
function landscape(look: number) {
  const seed = 121545;
  Math.random = mulberry(seed ^ 0x7ef);
  const w = new World();
  const start = performance.now();
  generate(w, seed, look);
  const generated = performance.now();
  for (let c = 0; c < NCH; c++) voxels.mesh(w, c);
  const meshed = performance.now();
  terrain(w, look);
  const mapped = performance.now();
  for (let i = 0; i < 600; i++) {
    w.step();
    w.events.length = w.hot.length = 0;
  }
  return { generate: generated - start, mesh: meshed - generated, map: mapped - meshed, turns: performance.now() - mapped };
}

// Several events can arrive together on the turn that checks a bridge.
function blockedIsland() {
  Math.random = mulberry(11);
  const v = new Valley(11), wishes = new Wishes(v), f = v.folk[0];
  const open = [{ id: "island", who: f.name, folk: f.id, text: "Island", born: 0, have: 0 }];
  wishes.restore({ ...wishes.keep(), open, gold0: 1 });
  v.tick = 360;
  wishes.act("wood", ...v.land.lake);
  for (let i = 0; i < 8; i++) v.note("painted");
  const start = performance.now();
  wishes.step();
  const elapsed = performance.now() - start;
  if (!wishes.halt) throw Error("The island route should be blocked.");
  return elapsed;
}

console.log("Median milliseconds across five runs after warm-up");
console.table(LOOKS.map(({ id, name }) => {
  landscape(id);
  const samples = Array.from({ length: 5 }, () => landscape(id));
  return {
    landscape: name, generate: median(samples.map(s => s.generate)), mesh: median(samples.map(s => s.mesh)),
    map: median(samples.map(s => s.map)), "600 turns": median(samples.map(s => s.turns)),
  };
}));
blockedIsland();
console.log("Blocked island turn (8 events) in ms", median(Array.from({ length: 5 }, blockedIsland)));
