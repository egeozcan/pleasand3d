/* the materials: what each kind of voxel is, how it moves, burns, glows and looks. */

export const KIND = { AIR: 0, POWDER: 1, LIQUID: 2, SOLID: 3, GAS: 4, FIRE: 5 } as const;

export const M = {
  EMPTY: 0, VOID: 1, SAND: 2, WATER: 3, OIL: 4, HONEY: 5, LAVA: 6, ACID: 7, STONE: 8, BEDROCK: 9,
  DIRT: 10, TURF: 11, SNOW: 12, ICE: 13, WOOD: 14, LEAF: 15, PINE: 16, PLANK: 17, THATCH: 18, BRICK: 19,
  GLASS: 20, METAL: 21, LAMP: 22, FIRE: 23, EMBER: 24, ASH: 25, GUNPOWDER: 26, POPSEED: 27, SEED: 28, STEM: 29,
  FLOWER: 30, TUFT: 31, SPRINGMOSS: 32, COAL: 33, ORE: 34, GOLD: 35, SOIL: 36, CROP: 37, WHEAT: 38, FAUCET: 39,
  DRAIN: 40, CLONER: 41, GAS: 42, BERRY: 43, PLASTER: 44, CLOTH: 45, WINDOW: 46, TILE: 47, BLOSSOM: 48, THERMITE: 49,
  BURNTHERMITE: 50, GLOWCAP: 51, RUBBLE: 52, PATH: 53, PUFFBALL: 54, FOAM: 55, SOAP: 56, REED: 57, MOLTEN: 58,
  SLATE: 59, SHINGLE: 60, OCHRE: 61, BLUSH: 62,
} as const;
export type Mat = (typeof M)[keyof typeof M];

export interface MatDef {
  name: string; kind: number; density: number; cols: string[];
  /* how readily it lights (0 never .. 1 at a touch), how many ticks it burns, and what is left */
  burn?: number; life?: number; left?: number;
  glow?: [number, number, number];
  /* how hard a blast has to work to shift it (0 nothing .. 1 only the very middle; 2 never) */
  tough?: number;
  /* folk walk straight through it */
  soft?: boolean;
  /* drawn in the see-through pass */
  clear?: boolean;
  /* drawn as a little plant that sways (its width as a fraction of a cell) */
  thin?: number;
  /* how slippery (powder): chance a tick to slide sideways; or how runny (liquid): chance a tick to move at all */
  run?: number;
  /* acid cannot eat it */
  proof?: boolean;
}

const D: Record<number, MatDef> = {
  [M.EMPTY]: { name: "air", kind: KIND.AIR, density: 0, cols: ["#000000"], soft: true },
  [M.VOID]: { name: "the edge of the world", kind: KIND.SOLID, density: 99, cols: ["#000000"], tough: 2, proof: true },
  [M.SAND]: { name: "sand", kind: KIND.POWDER, density: 5, cols: ["#e3bd78", "#dab16b", "#eac788", "#cfa45f"], run: 0.85, tough: 0 },
  [M.WATER]: { name: "water", kind: KIND.LIQUID, density: 3, cols: ["#2f8fd8"], run: 1, clear: true, proof: true },
  [M.OIL]: { name: "oil", kind: KIND.LIQUID, density: 2, cols: ["#3a2a3c"], run: 0.8, burn: 0.5, life: 50, clear: true },
  [M.HONEY]: { name: "honey", kind: KIND.LIQUID, density: 4, cols: ["#f5a623"], run: 0.16, clear: true },
  [M.LAVA]: { name: "lava", kind: KIND.LIQUID, density: 6, cols: ["#ff5a14", "#ff7a1e", "#ff4410", "#ffa02c"], run: 0.22, glow: [1.0, 0.34, 0.07], proof: true },
  [M.ACID]: { name: "acid", kind: KIND.LIQUID, density: 3.1, cols: ["#9bf03c"], run: 0.9, clear: true, glow: [0.1, 0.24, 0.02], proof: true },
  [M.STONE]: { name: "stone", kind: KIND.SOLID, density: 9, cols: ["#77708c", "#6d6682", "#817a96", "#655e79"], tough: 0.45 },
  [M.BEDROCK]: { name: "bedrock", kind: KIND.SOLID, density: 9, cols: ["#3b3350", "#342d48", "#423a58", "#2d2740"], tough: 2, proof: true },
  [M.DIRT]: { name: "earth", kind: KIND.SOLID, density: 9, cols: ["#8a5a3c", "#7f5136", "#946344", "#744930"], tough: 0.1 },
  [M.TURF]: { name: "turf", kind: KIND.SOLID, density: 9, cols: ["#79b84a", "#6cab43", "#88c552", "#639f3e"], burn: 0.05, life: 30, left: M.DIRT, tough: 0.1 },
  [M.SNOW]: { name: "snow", kind: KIND.POWDER, density: 1.6, cols: ["#d9e2f3", "#cfdaee", "#e4ebf8", "#c5d2ea"], run: 0.3, tough: 0 },
  [M.ICE]: { name: "ice", kind: KIND.SOLID, density: 2.5, cols: ["#a9dcf5", "#b8e4f8", "#9bd2f0", "#c6ecfb"], tough: 0.1, clear: true },
  [M.WOOD]: { name: "log", kind: KIND.SOLID, density: 9, cols: ["#7a4c30", "#6e432a", "#855537", "#643b25"], burn: 0.16, life: 210, left: M.ASH, tough: 0.12 },
  [M.LEAF]: { name: "leaves", kind: KIND.SOLID, density: 9, cols: ["#5aa845", "#4d9a3f", "#6cb84e", "#438c3a"], burn: 0.45, life: 34, soft: true, tough: 0 },
  [M.PINE]: { name: "pine needles", kind: KIND.SOLID, density: 9, cols: ["#2f7a56", "#286c4e", "#388961", "#225f46"], burn: 0.5, life: 34, soft: true, tough: 0 },
  [M.PLANK]: { name: "boards", kind: KIND.SOLID, density: 9, cols: ["#b57a45", "#a86f3d", "#c0854e", "#9c6536"], burn: 0.2, life: 170, left: M.ASH, tough: 0.12 },
  [M.THATCH]: { name: "thatch", kind: KIND.SOLID, density: 9, cols: ["#cf9c4c", "#c28f42", "#dbab5c", "#b38138"], burn: 0.42, life: 80, left: M.ASH, tough: 0 },
  [M.BRICK]: { name: "stonework", kind: KIND.SOLID, density: 9, cols: ["#a59db2", "#988fa6", "#b1a9bd", "#8b8299"], tough: 0.6 },
  [M.GLASS]: { name: "glass", kind: KIND.SOLID, density: 9, cols: ["#c8f0f0", "#b8e8ec"], tough: 0, clear: true, proof: true },
  [M.METAL]: { name: "iron", kind: KIND.SOLID, density: 9, cols: ["#8fa0b4", "#8495aa", "#9aabbe", "#788a9f"], tough: 0.8 },
  [M.LAMP]: { name: "lantern", kind: KIND.SOLID, density: 9, cols: ["#ffd98a", "#ffcf70"], glow: [1.0, 0.62, 0.24], tough: 0 },
  [M.FIRE]: { name: "fire", kind: KIND.FIRE, density: 0, cols: ["#ffb52e", "#ff8a1f", "#ffd95a", "#ff6414"], glow: [1.0, 0.46, 0.12], soft: true },
  [M.EMBER]: { name: "embers", kind: KIND.SOLID, density: 9, cols: ["#ff7a24", "#d94a16", "#ff9a3a", "#b5380f"], glow: [0.55, 0.2, 0.05], tough: 0.05 },
  [M.ASH]: { name: "ash", kind: KIND.POWDER, density: 1.5, cols: ["#8f8a96", "#837e8b", "#9b96a2", "#77727f"], run: 0.8, tough: 0 },
  [M.GUNPOWDER]: { name: "gunpowder", kind: KIND.POWDER, density: 4.5, cols: ["#4b4a57", "#3e3d49", "#585766", "#33323d"], run: 0.7, burn: 1, tough: 0 },
  [M.POPSEED]: { name: "popseed", kind: KIND.POWDER, density: 5, cols: ["#4fe0a0", "#3ccf92", "#74f0b8", "#2fb880"], run: 0.8, tough: 0 },
  [M.SEED]: { name: "seed", kind: KIND.POWDER, density: 3.5, cols: ["#d9b77c", "#b88e52", "#c8a267", "#a47c44"], run: 0.35, burn: 0.3, life: 12, tough: 0, thin: 0.6 },
  [M.STEM]: { name: "stem", kind: KIND.SOLID, density: 9, cols: ["#4f9c3c", "#58a843"], burn: 0.5, life: 14, soft: true, thin: 0.24, tough: 0 },
  [M.FLOWER]: { name: "flower", kind: KIND.SOLID, density: 9, cols: ["#ff6f91", "#ffd23f", "#c77dff", "#ffffff"], burn: 0.5, life: 14, soft: true, thin: 0.56, tough: 0 },
  [M.TUFT]: { name: "grass", kind: KIND.SOLID, density: 9, cols: ["#8ccc55", "#7abd4b", "#9ad862", "#6fae43"], burn: 0.6, life: 10, soft: true, thin: 0.36, tough: 0 },
  [M.SPRINGMOSS]: { name: "springmoss", kind: KIND.SOLID, density: 9, cols: ["#45e07a", "#36cf6c", "#62f092", "#2bb85e"], burn: 0.2, life: 40, left: M.ASH, tough: 0, glow: [0.02, 0.1, 0.04] },
  [M.COAL]: { name: "coal", kind: KIND.SOLID, density: 9, cols: ["#2a2632", "#1f1c27", "#35303e", "#17141d"], burn: 0.04, life: 900, left: M.ASH, tough: 0.4 },
  [M.ORE]: { name: "iron ore", kind: KIND.SOLID, density: 9, cols: ["#c8693c", "#9a5a4c", "#d97c48", "#86506a"], tough: 0.5 },
  [M.GOLD]: { name: "gold", kind: KIND.SOLID, density: 9, cols: ["#ffd23a", "#ffc21f", "#ffe26a", "#f2ae12"], tough: 0.9, glow: [0.07, 0.05, 0.01], proof: true },
  [M.SOIL]: { name: "tilled earth", kind: KIND.SOLID, density: 9, cols: ["#6b4229", "#5f3a24", "#754a2f", "#54321f"], tough: 0.1 },
  [M.CROP]: { name: "young wheat", kind: KIND.SOLID, density: 9, cols: ["#8fcf4a", "#7fc142"], burn: 0.4, life: 14, soft: true, thin: 0.42, tough: 0 },
  [M.WHEAT]: { name: "ripe wheat", kind: KIND.SOLID, density: 9, cols: ["#f6cf52", "#eabf3e", "#ffdc6a", "#dfae30"], burn: 0.6, life: 14, soft: true, thin: 0.5, tough: 0 },
  [M.FAUCET]: { name: "spring", kind: KIND.SOLID, density: 9, cols: ["#6fd3ff", "#4fb8ea"], tough: 0.7, glow: [0.02, 0.08, 0.14], proof: true },
  [M.DRAIN]: { name: "drain", kind: KIND.SOLID, density: 9, cols: ["#332b45", "#443a5a"], tough: 0.7, proof: true },
  [M.CLONER]: { name: "cloner", kind: KIND.SOLID, density: 9, cols: ["#c14fe0", "#a63cc6", "#da72f2", "#8f2eae"], tough: 0.7, glow: [0.2, 0.05, 0.25], proof: true },
  [M.GAS]: { name: "gas", kind: KIND.GAS, density: 0.1, cols: ["#c6e86a"], burn: 1, life: 8, soft: true, clear: true },
  [M.BERRY]: { name: "breadberries", kind: KIND.SOLID, density: 9, cols: ["#f0435a", "#e02f4a", "#ff6478"], burn: 0.4, life: 20, soft: true, tough: 0 },
  [M.PLASTER]: { name: "plaster", kind: KIND.SOLID, density: 9, cols: ["#f3e4cb", "#ead9bd", "#faeedb", "#e1ceb0"], burn: 0.05, life: 90, left: M.ASH, tough: 0.15 },
  [M.CLOTH]: { name: "cloth", kind: KIND.SOLID, density: 9, cols: ["#e0574f", "#4f86d9", "#f0c04a", "#5cb56a"], burn: 0.45, life: 30, tough: 0 },
  [M.WINDOW]: { name: "window", kind: KIND.SOLID, density: 9, cols: ["#ffd884", "#ffcf6c"], glow: [0.8, 0.5, 0.2], tough: 0 },
  [M.TILE]: { name: "roof tile", kind: KIND.SOLID, density: 9, cols: ["#d3603f", "#c25336", "#df7050", "#ae4630"], tough: 0.3 },
  [M.SLATE]: { name: "slate", kind: KIND.SOLID, density: 9, cols: ["#5577a8", "#4b6a98", "#6487b9", "#425e88"], tough: 0.3 },
  [M.SHINGLE]: { name: "shingle", kind: KIND.SOLID, density: 9, cols: ["#5e9a78", "#528a6a", "#6cab88", "#487b5e"], tough: 0.3 },
  [M.OCHRE]: { name: "ochre plaster", kind: KIND.SOLID, density: 9, cols: ["#f0cf8e", "#e6c27e", "#f7da9f", "#dbb46f"], burn: 0.05, life: 90, left: M.ASH, tough: 0.15 },
  [M.BLUSH]: { name: "pink plaster", kind: KIND.SOLID, density: 9, cols: ["#efc0ae", "#e6b3a0", "#f6cfbf", "#daa591"], burn: 0.05, life: 90, left: M.ASH, tough: 0.15 },
  [M.BLOSSOM]: { name: "blossom", kind: KIND.SOLID, density: 9, cols: ["#ffa8c8", "#ff94ba", "#ffc0d8", "#ff7fae"], burn: 0.45, life: 24, soft: true, tough: 0 },
  [M.THERMITE]: { name: "thermite", kind: KIND.POWDER, density: 7, cols: ["#a8574a", "#8c8c98", "#bb6a55", "#6f6f7c"], run: 0.7, tough: 0.3 },
  [M.BURNTHERMITE]: { name: "burning thermite", kind: KIND.POWDER, density: 7, cols: ["#ffffff", "#fff2c8"], glow: [2.4, 2.1, 1.6], run: 0.6, tough: 0.3, proof: true },
  [M.GLOWCAP]: { name: "glowcap", kind: KIND.SOLID, density: 9, cols: ["#6ff0ff", "#56d8f5", "#9af7ff"], glow: [0.12, 0.6, 0.72], soft: true, tough: 0, thin: 0.86 },
  [M.RUBBLE]: { name: "rubble", kind: KIND.POWDER, density: 7, cols: ["#837b96", "#756d89", "#9088a2", "#696079"], run: 0.45, tough: 0.1 },
  [M.PATH]: { name: "footpath", kind: KIND.SOLID, density: 9, cols: ["#c9a06a", "#bd945f", "#d3ab76", "#b18954"], tough: 0.1 },
  [M.PUFFBALL]: { name: "puffball", kind: KIND.SOLID, density: 9, cols: ["#ffd9ec", "#ffc6e2"], soft: true, tough: 0, thin: 0.9, burn: 0.3, life: 10 },
  [M.FOAM]: { name: "foam", kind: KIND.POWDER, density: 0.8, cols: ["#ffffff", "#f2f8ff", "#e6f1ff"], run: 0.5, tough: 0, soft: true },
  [M.SOAP]: { name: "soap", kind: KIND.POWDER, density: 5, cols: ["#fff6fb", "#ffe6f3"], run: 0.8, tough: 0 },
  [M.REED]: { name: "reeds", kind: KIND.SOLID, density: 9, cols: ["#7aa851", "#8ab85c"], burn: 0.6, life: 12, soft: true, thin: 0.22, tough: 0 },
  [M.MOLTEN]: { name: "molten glass", kind: KIND.LIQUID, density: 6, cols: ["#ffb05a", "#ff9440"], run: 0.1, glow: [0.8, 0.4, 0.1], proof: true },
};

export const NMAT = 63;
/* the same stuff in other colours, so that a street is not all one house */
export const tiled = (m: number) => m === M.TILE || m === M.SLATE || m === M.SHINGLE;
export const plastered = (m: number) => m === M.PLASTER || m === M.OCHRE || m === M.BLUSH;
export const DEF: MatDef[] = [];
for (let i = 0; i < NMAT; i++) DEF.push(D[i]);

const u8 = (f: (d: MatDef) => number) => Uint8Array.from(DEF, f);
export const KINDS = u8(d => d.kind);
export const DENS = Float32Array.from(DEF, d => d.density);
export const RUN = Float32Array.from(DEF, d => d.run ?? 1);
export const BURN = Float32Array.from(DEF, d => d.burn ?? 0);
export const LIFE = Uint16Array.from(DEF, d => d.life ?? 0);
export const LEFT = u8(d => d.left ?? 0);
export const SOFT = u8(d => (d.soft ? 1 : 0));
export const CLEAR = u8(d => (d.clear ? 1 : 0));
export const THIN = u8(d => (d.thin ? 1 : 0));
export const PROOF = u8(d => (d.proof ? 1 : 0));
export const TOUGH = Float32Array.from(DEF, d => d.tough ?? 0);
export const LIQUID = u8(d => (d.kind === KIND.LIQUID ? 1 : 0));
export const GLOWS = u8(d => (d.glow ? 1 : 0));
/* folk stand on it */
export const FLOOR = u8(d => ((d.kind === KIND.SOLID || d.kind === KIND.POWDER) && !d.soft ? 1 : 0));
/* hides the faces behind it */
export const OPAQUE = u8(d => (d.kind !== KIND.AIR && d.kind !== KIND.FIRE && d.kind !== KIND.GAS && !d.clear && !d.thin ? 1 : 0));
OPAQUE[M.VOID] = 0;
/* kills what stands in it */
export const HURTS = u8(() => 0);
HURTS[M.FIRE] = HURTS[M.LAVA] = HURTS[M.ACID] = HURTS[M.EMBER] = HURTS[M.BURNTHERMITE] = HURTS[M.MOLTEN] = 1;
