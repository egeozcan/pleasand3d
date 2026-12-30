/* what the hand can do, and how it is said. */
import { M } from "../sim/mats.ts";
import type { ToolId } from "../game/wishes.ts";
export interface Tool { id: ToolId; name: string; icon: string; group: "HAND" | "POUR" | "GROW" | "BUILD" | "FIRE & BANG" | "SKY" | "LIFE" | "ODD"; how: "hand" | "dig" | "pour" | "paint" | "skin" | "match" | "click"; mat?: number; rate?: number; text: string; tip: string; every?: number; }
const T = (id: ToolId, name: string, icon: string, group: Tool["group"], how: Tool["how"], text: string, tip: string, o: Partial<Tool> = {}): Tool => ({ id, name, icon, group, how, text, tip, ...o });
export const TOOLS: Tool[] = [
  T("hand", "Hand", "hand", "HAND", "hand", "Picks up nearly anything, and throws it. Click a building to see to it.", "drag somebody · WHEEL or SPACE lifts · P stops the clock"),
  T("dig", "Dig", "dig", "HAND", "dig", "Scoops out earth and rock, and mops up spills. Stone, wood and gold go straight on the village pile.", "hold and drag · Z puts it back"),
  T("sand", "Sand", "sand", "POUR", "pour", "Pours, piles up and slides. Heap enough of it and you have an island.", "hold to pour", { mat: M.SAND, rate: 1.9 }),
  T("water", "Water", "water", "POUR", "pour", "Runs downhill, fills hollows, puts out fires, waters seeds, and freezes in winter.", "hold to pour", { mat: M.WATER, rate: 1.05 }),
  T("honey", "Honey", "honey", "POUR", "pour", "Slow, sticky and delicious. Whoever walks through it has had breakfast.", "hold to pour", { mat: M.HONEY, rate: 0.28 }),
  T("oil", "Oil", "oil", "POUR", "pour", "Floats on water and burns like anything.", "hold to pour", { mat: M.OIL, rate: 1.1 }),
  T("lava", "Lava", "lava", "POUR", "pour", "Burns, melts sand to glass, and turns to stone in water.", "hold to pour. mind the peasants", { mat: M.LAVA, rate: 0.9 }),
  T("acid", "Acid", "acid", "POUR", "pour", "Eats nearly everything except glass and gold.", "hold to pour", { mat: M.ACID, rate: 0.7 }),
  T("soap", "Soap", "soap", "POUR", "pour", "Add water for foam. Foam is bath night, and a soft landing.", "sprinkle on water", { mat: M.SOAP, rate: 0.35 }),
  T("seed", "Seeds", "seed", "GROW", "pour", "Wet seeds come up as flowers and trees. Ducks eat the dry ones.", "scatter, then water", { mat: M.SEED, rate: 0.16 }),
  T("turf", "Turf", "turf", "GROW", "skin", "Lays grass over bare earth and rock.", "paint the ground", { mat: M.TURF }),
  T("moss", "Springmoss", "moss", "GROW", "skin", "Everybody bounces on it. It creeps along wet banks.", "paint the ground, then drop somebody on it", { mat: M.SPRINGMOSS }),
  T("berry", "Berry bush", "bush", "GROW", "click", "Breadberries: a whole lunch on a bush. They grow back.", "click the ground", { every: 24 }),
  T("glowcap", "Glowcaps", "glowcap", "GROW", "pour", "Small blue mushrooms that light up the dark.", "sprinkle in a cave", { mat: M.GLOWCAP, rate: 0.06 }),
  T("wood", "Wood", "woodblock", "BUILD", "paint", "Walls, bridges, silly towers. A drag stands up on dry land, and lies down over water.", "drag: a wall, or a bridge over water · press and hold: a tower", { mat: M.PLANK }),
  T("stone", "Stone", "stoneblock", "BUILD", "paint", "Like wood, but it neither burns nor blows away. Lava walls are made of this.", "drag: a wall, or a bridge over water · again on top: higher · press and hold: a tower", { mat: M.BRICK }),
  T("glass", "Glass", "glass", "BUILD", "paint", "You can see through it, and acid can't get through it.", "drag: a wall · press and hold to stack", { mat: M.GLASS }),
  T("ice", "Ice", "ice", "BUILD", "paint", "A cold, slippery sort of glass. Melts.", "drag · press and hold to stack", { mat: M.ICE }),
  T("lamp", "Lantern", "lamp", "BUILD", "click", "Light for the evening, and a little warmth in winter.", "click the ground", { every: 24 }),
  T("match", "Match", "match", "FIRE & BANG", "match", "Lights the campfire. Lights everything else too.", "touch something that burns"),
  T("gunpowder", "Gunpowder", "gunpowder", "FIRE & BANG", "pour", "Goes bang. A bigger heap is a bigger bang. Good for digging and for travel.", "pour a heap, then use a match", { mat: M.GUNPOWDER, rate: 0.9 }),
  T("popseed", "Popseed", "popseed", "FIRE & BANG", "pour", "Does not like water. At all. Whatever is on top goes up.", "pour it into a pond", { mat: M.POPSEED, rate: 0.4 }),
  T("gas", "Gas", "gas", "FIRE & BANG", "pour", "Drifts about, waiting for a spark.", "hold, then use a match", { mat: M.GAS, rate: 0.7 }),
  T("thermite", "Thermite", "thermite", "FIRE & BANG", "pour", "Burns straight down through rock.", "pour a little, light it, stand back", { mat: M.THERMITE, rate: 0.6 }),
  T("firework", "Firework", "firework", "SKY", "click", "One click, one rocket. Best after dark.", "click anywhere", { every: 7 }),
  T("rain", "Rain", "rain", "SKY", "click", "A small cloud with rain in it. Waters fields, fills ponds, puts out roofs.", "click where it should rain", { every: 60 }),
  T("snow", "Snow", "snow", "SKY", "click", "A small cloud with snow in it. Soft to land on.", "click where it should snow", { every: 60 }),
  T("lightning", "Lightning", "lightning", "SKY", "click", "Hits the top of whatever is there. Turns sand to glass.", "click to strike", { every: 9 }),
  T("meteor", "Meteor", "meteor", "SKY", "click", "A large hot rock with gold in it.", "click a target", { every: 26 }),
  T("nuke", "The big one", "nuke", "SKY", "click", "You waited for this. The village may not thank you.", "click. once is enough", { every: 90 }),
  T("duck", "Duck", "duck", "LIFE", "click", "One duck.", "click for a duck", { every: 12 }),
  T("peasant", "Peasant", "peasant", "LIFE", "click", "One more villager, by parachute.", "click for a peasant", { every: 15 }),
  T("spring", "Spring", "spring", "ODD", "click", "A stone that never stops pouring water.", "click to place", { every: 12 }),
  T("drain", "Drain", "drain", "ODD", "click", "Swallows any liquid that touches it.", "click to place", { every: 12 }),
  T("cloner", "Cloner", "cloner", "ODD", "click", "Makes more of the first thing that touches it. Of anything.", "click to place, then pour something on it", { every: 12 }),
];
/* Camera is always on the bar. It has no slot in the bag or the saved unlocks. */
export const TOOL = {
  ...Object.fromEntries(TOOLS.map(t => [t.id, t])) as Record<ToolId, Tool>,
  camera: {
    id: "camera", name: "Camera", icon: "camera", how: "camera",
    text: "Move the view without picking anything up.",
    tip: "drag to pan · Shift + drag to turn and tilt · scroll to zoom",
  } as const,
};
export type ActiveTool = keyof typeof TOOL;
