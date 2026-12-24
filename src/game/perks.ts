/* presents from a grateful village: one of three, and then the other two are gone for a good while. */
import type { Valley } from "./valley.ts";
export type PerkId = "boots" | "wheat" | "axes" | "nails" | "spade" | "nose" | "skin" | "word" | "arm" | "damp" | "bell" | "seconds" | "stars" | "eggs" | "heads" | "flock" | "garden" | "lights" | "orchard" | "statue";
export interface Perk { id: PerkId; name: string; icon: string; text: string; ready?: (v: Valley) => boolean; /* something to look at, there and then */ sight?: boolean; }
export const PERKS: Perk[] = [
  { id: "flock", name: "Seven more ducks", icon: "duck", text: "They land on the pond, all at once. Nobody has thought this through.", sight: true },
  { id: "garden", name: "A flower show", icon: "blossom", text: "The whole village in bloom, right now.", sight: true, ready: v => v.winter < 0.2 },
  { id: "orchard", name: "An orchard", icon: "tree", text: "Nine blossom trees around the village, and they grow while you watch.", sight: true, ready: v => v.winter < 0.2 },
  { id: "lights", name: "Street lighting", icon: "lamp", text: "Ten lanterns along the paths. Warm in winter, and nothing creeps up on you.", sight: true, ready: v => v.stars > 11 },
  { id: "statue", name: "A statue of you", icon: "hand", text: "They have put up a very large stone hand. Everybody is terribly proud of it.", sight: true, ready: v => v.stars > 7 },
  { id: "boots", name: "Sensible shoes", icon: "peasant", text: "Everybody walks a third faster, for good." },
  { id: "axes", name: "Sharper axes", icon: "wood", text: "Half as much wood again from every tree they cut." },
  { id: "nails", name: "Longer nails", icon: "home", text: "They build half as fast again, and mend faster, too." },
  { id: "spade", name: "A bigger spade", icon: "dig", text: "You dig through rock and gold twice as fast." },
  { id: "seconds", name: "Smaller spoons", icon: "food", text: "Everybody gets hungry half as fast." },
  { id: "word", name: "Word of mouth", icon: "people", text: "Room for four more people, and they come twice as quickly." },
  { id: "arm", name: "A stronger arm", icon: "hand", text: "You throw a third further. People, ducks, thunderstorms." },
  { id: "damp", name: "Damp thatch", icon: "bucket", text: "Houses catch fire half as easily." },
  { id: "bell", name: "An ear to the ground", icon: "bell", text: "Twenty more seconds of warning before any trouble." },
  { id: "stars", name: "A lucky star", icon: "star", text: "Every third wish is worth one star more." },
  { id: "eggs", name: "Duck eggs", icon: "duck", text: "Every duck lays breakfast each morning. Look after your ducks." },
  { id: "heads", name: "Thinking caps", icon: "bulb", text: "New ideas come half as fast again." },
  { id: "wheat", name: "Better wheat", icon: "wheat", text: "Every harvest is half as big again.", ready: v => v.ideas.has("farming") },
  { id: "skin", name: "Thick skins", icon: "flake", text: "The cold takes twice as long to get to anybody.", ready: v => v.year > 0 },
  { id: "nose", name: "A nose for gold", icon: "gold", text: "Every lump of gold counts double, whoever digs it up.", ready: v => (v.seenOf.gold ?? 0) > 0 },
];
/* what makes each of them who they are */
export const QUIRKS = ["loves ducks", "does not trust ducks", "talks to trees", "is afraid of the dark", "hums while working", "collects spoons", "was a pirate, once", "never forgets a turnip", "is saving up for a boat", "counts everything", "snores like a bear", "writes poems about sand", "has a cousin in the moon", "is allergic to Mondays",
  "always wins at cards", "has never lost a hat", "wants to be taller", "makes terrible soup", "believes in the big hand", "does not believe in the big hand", "sings to the goat", "is secretly a baroness", "can whistle in two keys", "owes everybody a chicken", "knows a man who knows a fish", "is on a diet, starting tomorrow", "sleeps with one eye open", "invented the sandwich", "keeps a pet stone", "has been struck by a good idea"];
/* a name that has to be earned, and is worn from then on. the higher, the grander */
export const TITLES: Record<string, [string, number, string]> = {
  singed: ["THE SINGED", 1, "was on fire, and got over it"], swimmer: ["THE FISH", 1, "swam in the big lake"], axe: ["THE AXE", 2, "felled ten trees"], builder: ["THE BUILDER", 2, "built two houses"], baker: ["THE BAKER", 2, "brought in three harvests"], digger: ["THE MOLE", 2, "dug out a cartload of stone"],
  angler: ["THE HOOK", 2, "caught ten fish"], berry: ["THE BASKET", 1, "picked seven baskets of breadberries"], voice: ["THE LARK", 2, "sang the same song six times over"], broom: ["THE BROOM", 3, "saw off three geese"], bucket: ["THE WET", 3, "threw three buckets at a fire, and hit it"], green: ["THE GREEN", 3, "planted five trees"], sieve: ["THE PATIENT", 3, "washed a hatful of gold out of the sand"],
  clever: ["THE CLEVER", 3, "had an idea"], islander: ["THE ISLANDER", 3, "had a picnic on the island"], sparky: ["THE SPARK", 3, "was struck by lightning"], rich: ["THE GOLDEN", 3, "found the first gold"], flyer: ["THE CANNONBALL", 4, "flew sixty paces"], climber: ["THE TALL", 4, "stood on top of the mountain"], bold: ["THE FAR-FLUNG", 5, "flew a hundred paces"], space: ["THE ASTRONAUT", 6, "has been to space"],
};
