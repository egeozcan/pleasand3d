import { Valley } from "../src/game/valley.ts";
import { Wishes } from "../src/game/wishes.ts";

// Keep the benchmark and regression tests on the same blocked island.
// The route, digging and discovery checks are all due on turn 360.
export function valleyWithWishes(...ids: string[]) {
  const v = new Valley(11), w = new Wishes(v), f = v.folk[0];
  const open = ids.map(id => ({ id, who: f.name, folk: f.id, text: id, born: 0, have: 0 }));
  w.restore({ ...w.keep(), open, gold0: 1 });
  v.tick = 360;
  return { v, w };
}
