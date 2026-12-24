/* what somebody can be asked to be. it is a request, not an order: they still eat, sleep and run away from things. */
export type Trade = "builder" | "farmer" | "woodcutter" | "miner" | "thinker" | "singer" | "guard";
export const TRADES: { id: Trade; name: string; icon: string; text: string }[] = [
  { id: "builder", name: "Builder", icon: "home", text: "Builds and mends, twice as fast." },
  { id: "farmer", name: "Farmer", icon: "wheat", text: "Fields, berries and fish, and twice as quick about it." },
  { id: "woodcutter", name: "Woodcutter", icon: "wood", text: "Fells trees in half the time, and plants new ones." },
  { id: "miner", name: "Miner", icon: "stone", text: "Quarries stone twice as fast, and gold once they know what it is for." },
  { id: "thinker", name: "Thinker", icon: "bulb", text: "Sits and thinks. Ideas come a good deal sooner." },
  { id: "singer", name: "Singer", icon: "note", text: "Cheers everybody up. The best cure there is for lost heart." },
  { id: "guard", name: "Guard", icon: "broom", text: "Goes for geese with a broom, and for fires with a bucket." },
];
