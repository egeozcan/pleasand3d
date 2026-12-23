/* what a well-fed village thinks of, and what has to happen first to put it into somebody's head. */
import type { Valley } from "./valley.ts";
export type IdeaId = "farming" | "buckets" | "lanterns" | "masonry" | "forestry" | "fishing" | "coats" | "milling" | "watch" | "rockets" | "goldwork" | "baths" | "beacon" | "moon";
export interface Idea { id: IdeaId; name: string; icon: string; ready: (v: Valley) => boolean; hint: string; got: string; }
const n = (v: Valley, k: string) => v.seenOf[k] ?? 0;
export const IDEAS: Idea[] = [
  { id: "farming", name: "farming", icon: "🌾", ready: v => n(v, "ate") >= 3, hint: "somebody has to get hungry and eat a few berries first", got: "They till fields and grow wheat. Rain makes it grow faster." },
  { id: "buckets", name: "the bucket", icon: "🪣", ready: v => n(v, "housefire") > 0 || n(v, "onfire") > 0, hint: "nobody thinks of buckets until something has gone up in flames", got: "They run to water and put fires out by themselves." },
  { id: "lanterns", name: "lanterns", icon: "🏮", ready: v => v.seenOf.nights > 0, hint: "they will want one after their first dark night", got: "They light the paths, and relight the campfire." },
  { id: "forestry", name: "forestry", icon: "🌲", ready: v => n(v, "felled") >= 4, hint: "cut down enough trees and somebody will miss them", got: "They plant saplings where they felled trees." },
  { id: "masonry", name: "masonry", icon: "🧱", ready: v => n(v, "stone") >= 6 || n(v, "boom") >= 2, hint: "loose rubble gives people ideas. dig, or blow something up", got: "They quarry stone and build with it. Stone does not burn." },
  { id: "fishing", name: "fishing", icon: "🎣", ready: v => n(v, "swim") > 0, hint: "somebody has to end up in the lake", got: "They build a jetty and fish from it." },
  { id: "coats", name: "warm scarves", icon: "🧣", ready: v => v.winter > 0.5, hint: "wait for winter", got: "Everybody stays warm outside much longer." },
  { id: "milling", name: "the windmill", icon: "🌬️", ready: v => v.ideas.has("farming") && n(v, "reaped") >= 10, hint: "farming first, then a good harvest", got: "Every harvest feeds twice as many." },
  { id: "watch", name: "the watchtower", icon: "🔔", ready: v => v.ideas.has("masonry") && (n(v, "housefire") > 0 || n(v, "zap") > 0 || n(v, "boom") > 0 || n(v, "disaster") > 0), hint: "masonry, and something worth watching for", got: "A bell rings before trouble arrives, so you get more warning." },
  { id: "rockets", name: "fireworks", icon: "🎆", ready: v => (n(v, "firework") > 0 || n(v, "boom") > 0) && v.sites.filter(s => s.beds).length >= 3, hint: "show them a firework, or a good bang, and give them three houses", got: "They put on shows of their own at dusk." },
  { id: "goldwork", name: "goldwork", icon: "🦆", ready: v => n(v, "gold") > 0 && v.ideas.size >= 7 && v.stars >= 36 && v.folk.length >= 14, hint: "gold, seven other ideas, fourteen people and 36 stars", got: "They will build THE GOLDEN DUCK. Bring them gold." },
  { id: "baths", name: "the hot bath", icon: "🛁", ready: v => v.ideas.has("masonry") && n(v, "swim") > 1 && n(v, "nights") > 0 && v.stars >= 12, hint: "masonry, and somebody who has fallen in the lake twice and quite liked it", got: "They can build BATHS. Nobody stays cross in a hot bath." },
  { id: "beacon", name: "the lighthouse", icon: "🗼", ready: v => v.ideas.has("watch") && v.ideas.has("fishing") && v.folk.length >= 15 && v.stars >= 28, hint: "the watchtower, fishing, fifteen people and 28 stars", got: "They can build a LIGHTHOUSE. Then a boat calls every morning, and swaps what there is too much of." },
  { id: "moon", name: "the moon", icon: "🚀", ready: v => v.ideas.has("rockets") && v.sites.some(s => s.kind === "duck" && s.once), hint: "fireworks first, then the Golden Duck. And then somebody looks up", got: "They want to go there. They can build THE ROCKET." },
];
