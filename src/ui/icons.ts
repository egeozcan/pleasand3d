/* every little picture in the interface, drawn a pixel at a time. a letter is a colour; a space is nothing. */
import { DEF, M } from "../sim/mats.ts";
const PAL: Record<string, string> = {
  k: "#1a1420", w: "#ffffff", W: "#dfe7f5", g: "#8f98ac", G: "#5b6379", s: "#f1c7a0", S: "#c68650", b: "#8a5a36", B: "#5c3820", y: "#ffd23f", Y: "#f0a020", o: "#ff8a1f", r: "#e0453a", R: "#9c2632",
  l: "#8ccc55", L: "#4d9a3f", D: "#2c6a3a", c: "#6fd3ff", C: "#2f8fd8", n: "#1f5fa8", p: "#c14fe0", P: "#7a2f9e", t: "#e2bd5e", T: "#b08430", h: "#ff9ab8", a: "#a59db2", A: "#6d6682", m: "#45e07a", e: "#c9a06a",
};
const ART: Record<string, string> = {
  bag: "....yyyy..../...y....y.../...YyyyyY.../..kbbbbbbk../.kbeebbbbbk./kbeebbbbbbBk/kbebbyybbbBk/kbbbbyybbbBk/kbbbbbbbbBBk/kbbbbbbbbBBk/.kBBBBBBBBk./..kkkkkkkk..",
  hand: "....kk....../...kssk.kk../.kkssk.kssk./kssksskssk../kssssssssk../.kssssssssk./..ksssssssk./.kssssssssk./kssssssssk../ksssssssk.../.ksssssk..../..kkkkk.....",
  dig: ".........kk./........kbbk/.......kbbk./......kbbk../.....kbbk.../.kk.kbbk..../kggkbbk...../kgggbk....../kgWgggk...../kgWWggk...../.kgggk....../..kkk.......",
  match: "....y......./...yoy....../...yoy....../..yoroy...../..yoroy...../...yry....../...kek....../...kek....../...kek....../...kek....../...kek....../....k.......",
  rain: "....WWWW..../...WWWWWW.../.WWWWWWWWWW./WWWWWWWWWWWW/gWWWWWWWWWWg/.gggggggggg./............/..C..C..C.../..C..C..C.../.C..C..C..../.C..C..C..../............",
  snow: "...WWW....../.WWWWWWW..../WWWWWWWWWW../gWWWWWWWWWg./.ggggggggg../............/..w...w...w./.www.www..../..w...w...w./....w...w.../...www.www../....w...w...",
  lightning: "......yyyy../.....yyyy.../....yyyy..../...yyyy...../..yyyyyyyy../.....yyyy.../....yyyy..../...yyy....../..yyy......./..yy......../.yy........./.y..........",
  firework: "...y....r.../.y.y.y.r.r../..yyy...r..c/.yywyy....c./..yyy.....c./.y.y.y....../...y......../....k......./....krr...../.....rrr..../......rrw.../........w...",
  meteor: "..........o./.......oo.oo/.....oooo.o./....oyoooo../..kkkyyoo.../.kGgGkyyoo../kGgGGGkyo.../kGGGkGkoo.../kGGGGGk...../kGkGGk....../.kkkk......./............",
  nuke: "...kkkkk..../..kGGGGGk.../..kGgGGGk.../..kGgGGGk.../..kyyyyyk.../..kykykyk.../..kyyyyyk.../..kGgGGGk.../...kGGGk..../..rkGGGkr.../..rrkkkrr.../..r.....r...",
  duck: ".....www..../....wwkww.../....wwwwooo./.....www..../w....www..../ww..wwwww.../wwwwwwwwww../.wwwWWwwww../.wwwwWWwww../..wwwwwww.../....o.o...../....o.o.....",
  peasant: "....rrrr..../...rrrrrr.../..rrrrrrrr../...ssssss.../...sksks..../...ssssss.../....ssss..../..CCCCCCCC../..CCCCCCCC../..s.CCCC.s../....BBBB..../....B..B....",
  lamp: "............/....kkkk..../...kyyyyk.../...kywwyk.../...kywwyk.../...kyyyyk.../....kkkk..../.....bb...../.....bb...../.....bb...../.....bb...../....bbbb....",
  tree: "....llll..../..llllllll../.lllLlllLll./.llLlllllll./lllllLllLlll/.LlllllllLL./..LLllLLLL../....LbbL..../.....bb...../.....bb...../.....bb...../....bbbb....",
  bush: "............/............/....llll..../..llrlllll../.lllllllrll./.lrllrlllll./lllllllllrll/llrlllrlllll/LlllllllllLL/.LLLLLLLLLL./....BB....../............",
  spring: "............/..kkkkkk..../.kggggggk.../.kgkkkkggk../.kgk..kggk../.kkk..kggk../.CC...kggk../.CC...kggk../......kkkk../.CC........./.cC........./..C.........",
  drain: "............/............/.CC......C../..CC....CC../...CC..CC.../....CCCC..../.kkkkkkkkkk./.kgkgkgkgkk./.kgkgkgkgkk./.kgkgkgkgkk./.kkkkkkkkkk./............",
  cloner: "............/..pppp....../..pPPpgggg../..pPPpg..g../..pppp...g../....g..www../..wwwwwwwww./.ww.pppp.ww./....pPPp..../....pPPp..../....pppp..../............",
  star: ".....yy...../.....yy...../....yyyy..../....ywyy..../yyyyywyyyyyy/.yyywyyyyyY./..yyyyyyyY../...yyyyyY.../..yyyyyyyY../..yyyYYyyY../.yyY....yyY./.Y........Y.",
  lock: "....gggg..../...g....g.../...g....g.../...g....g.../..kkkkkkkk../..kGGGGGGk../..kGGkkGGk../..kGGkkGGk../..kGGGkGGk../..kGGGGGGk../..kkkkkkkk../............",
  people: "...rr....tt./..rrrr..tttt/...ss....ss./...ss....ss./..CCCC..llll/..CCCC..llll/..CCCC..llll/...BB....BB./...BB....BB./...BB....BB./............/............",
  wood: "............/............/..bbbbbbbb../.bbbbbbbbee./.BBBBBBBeBBe/.BBBBBBBeBBe/..BBBBBBBee./.bbbbbbbbee./.BBBBBBBeBBe/.BBBBBBBeBBe/..BBBBBBBee./............",
  stone: "............/............/....aaaa..../...awwaaa.../..awaaaaAa../..aaaaaaAAa./.aaaaaaAAAA./.aaaaaAAAAA./.AAAAAAAAAA./..AAAAAAAA../............/............",
  food: "............/......LL..../.....L....../...rr.rrr.../..rrrrrrrr../..rwrrrrrR../..rwrrrrrR../..rrrrrrrR../..rrrrrrRR../...rrrrRR.../....RRRR..../............",
  gold: "............/............/............/....yyyyy.../...ywwyyYY../..yyyyyyYYY./..YYYYYYYYY./.yyyyyyyyyY./.ywwyyyyyYY./.yyyyyyyyYY./.YYYYYYYYYY./............",
  book: "............/..rrrrrrrrr./.rRRRRRRRRr./.rRyyyyyyRr./.rRyRRRRyRr./.rRyyyyyyRr./.rRRRRRRRRr./.rRRRRRRRRr./.rrrrrrrrrr./.rwwwwwwwww./..rrrrrrrrr./............",
  gear: "....gggg..../.gg.gggg.gg./.gggggggggg./..ggg..ggg../gggg....gggg/ggg......ggg/ggg......ggg/gggg....gggg/..ggg..ggg../.gggggggggg./.gg.gggg.gg./....gggg....",
  market: "............/.rrwwrrwwrr./rrrwwrrwwrrr/rrrwwrrwwrrr/.r.ww.rr.ww./.b........b./.b.ll.rr..b./.beeeeeeeeb./.bbbbbbbbbb./.bBBBBBBBBb./.b........b./............",
  flag: "..k........./..krrrrr..../..krrrrrrrr./..krrwwrrrr./..krrwwrrrr./..krrrrrrrr./..k...rrrrr./..k........./..k........./..k........./.kkk......../............",
  note: ".....kkkkkk./.....kyyyyk./.....kyyyyk./.....kykkyk./.....kykkyk./.....kyk.kyk/.....kyk.kyk/..kkkyk.kyk./.kyyyyk.kyyk/.kyyyyk.kyyk/..kyyk...kk./...kk.......",
  broom: "..........kk/.........kbk/........kbk./.......kbk../......kbk.../.....kbk..../..kkkbk...../.kttttk...../kttyttk...../ktyttyk...../kyttytk...../.kkkkk......",
  feather: ".........yy./.......yyyy./......yyYyy./.....yyYyyy./....yyYyyy../...yyYyyy.../..yyYyyy..../..yYyyy...../..Yyy......./.Y........../Y.........../............",
  gift: "...yy..yy.../..y..yy..y../...yyyyyy.../rrrrryyrrrrr/rrrrryyrrrrr/RRRRRYYRRRRR/.rrrryyrrrr./.rrrryyrrrr./.rrrryyrrrr./.rrrryyrrrr./.RRRRYYRRRR./............",
  sound: "......k...../.....ww..c../....www...c./.wwwwww.c.c./.wwwwww..c.c/.wwwwww..c.c/.wwwwww..c.c/.wwwwww.c.c./....www...c./.....ww..c../......w...../............",
  mute: "............/.....ww...../....www...../.wwwwww.r.r./.wwwwww.r.r./.wwwwww..r../.wwwwww.r.r./.wwwwww.r.r./....www...../.....ww...../............/............",
  sun: ".....yy...../.y...yy...y./..y......y../....yyyy..../...yywwyy.../yy.ywwyyy.yy/yy.yyyyyy.yy/...yyyyyy.../....yyyy..../..y......y../.y...yy...y./.....yy.....",
  leaf: "............/.......ooo../.....ooooo../....ooYooo../...ooYoooo../..ooYooooo../..oYooooo.../..Yoooo...../.B.ooo....../.B........../B.........../............",
  flake: ".....cc...../..c..cc..c../...c.cc.c.../....cccc..../.c..cccc..c./cccccwwccccc/cccccwwccccc/.c..cccc..c./....cccc..../...c.cc.c.../..c..cc..c../.....cc.....",
  blossom: "............/....hhh...../...hhhhh..../.hh.hhh.hh../hhhhhyhhhhh./hhhhyyyhhhh./hhhhhyhhhhh./.hh.hhh.hh../...hhhhh..../....hhh...../............/............",
  skull: "............/..wwwwwwww../.wwwwwwwwww./.wwwwwwwwww./.wkkwwwwkkw./.wkkwwwwkkw./.wwwwkkwwww./..wwwwwwww../...wkwwkw.../...wwwwww.../............/............",
  bang: "....yyyy..../....yyyy..../....yyyy..../....yyyy..../....yyyy..../.....yy...../.....yy...../............/............/....yyyy..../....yyyy..../............",
  bulb: "....yyyy..../...yyyyyy.../..yywyyyyy../..ywyyyyyy../..yyyyyyyy../..yyyyyyyy../...yyyyyy.../....yYYy..../....gggg..../....GGGG..../....gggg..../.....GG.....",
  home: ".....tt...../....tttt..../...tttttt.../..tttttttt../.tttttttttt./TTTTTTTTTTTT/.wwwwwwwwww./.wwCCwwbbww./.wwCCwwbbww./.wwwwwwbbww./.wwwwwwbbww./............",
  wheat: ".....y....../....yYy...../...y.y.y..../...YyYyY..../...y.y.y..../...YyYyY..../....YyY...../.....l....../.....l..l.../...l.l.l..../....ll....../.....l......",
  bucket: "...gggggg.../..g......g../.g........g./.bbbbbbbbbb./.bcccccccCb./.bbbbbbbbbb./..gggggggg../..bbbbbbbb../..bbbbbbbb../..gggggggg../...bbbbbb.../............",
  brick: "............/.rrrrkrrrrr./.rrrrkrrrrr./.kkkkkkkkkk./.rrkrrrrkrr./.rrkrrrrkrr./.kkkkkkkkkk./.rrrrkrrrrr./.rrrrkrrrrr./.kkkkkkkkkk./.rrkrrrrkrr./............",
  fish: "............/............/..........C./....CCCC.CC./..CCCCCCCCC./.CkCCcCCCC../.CCCcCCCCC../..CCCCCCCCC./....CCCC.CC./..........C./............/............",
  scarf: "............/...rrrrrr.../..rrrrrrrr../..rRRRRRRr../...rrrrrr.../......wrr.../......rrr.../......wrr.../......rrr.../......wrr.../......r.r.../............",
  mill: "..w......w../..ww....ww../...ww..ww.../....wwww..../.....kk...../....wwww..../...wwttww.../..wwttttww../..wttttttw../...tttttt.../..ttttbbtt../..ttttbbtt..",
  bell: ".....yy...../....yyyy..../...yywyyy.../...ywyyyy.../...ywyyyY.../...yyyyyY.../..yyyyyyYY../..yyyyyyYY../.yyyyyyyyYY./.YYYYYYYYYY./.....BB...../............",
  baths: "...c...c..../....c...c.../...c...c..../............/WWWWWWWWWWWW/.wCCcCCcCCw./.wcCCcCCcCw./.wCCCCCCCCw./.wnCCnCCnCw./.wwwwwwwwww./..w......w../............",
  light: ".....rr...../....rrrr..../yy..kyyk..yy/.yy.kyyk.yy./....wwww..../....rrrr..../....rrrr..../....wwww..../...wwwwww.../...rrrrrr.../...rrrrrr.../..gggggggg..",
  rocket: ".....rr...../....rrrr..../....wwww..../...wwwwww.../...wcCCcw.../...wcCCcw.../...wwwwww.../..rwwwwwwr../.rrwwwwwwrr./.rr.yyyy.rr./....oyyo..../.....oo.....",
  roofs: ".....rr...../...rrrrrr.../.rrrrrrrrrr./............/..y..yy..y../............/.WWWWWWWWWW./.W........W./.W.bbb....W./.W.bbb..e.W./.W......e.W./.WWWWWWWWWW.",
  world: "....CCCC..../..CClLCCCC../.CClLLLCCCC./.CLLLLCClLC./CCCLLCClLLLC/CCCCLCCLLLLC/CCCCCCCLLLCC/CCClCCCCLLCC/.ClLLCCCLCC./.CLLLLCCCCC./..CLLCCCCC../....CCCC....",
  goldduck: ".....yyy..../....yykyy.../....yyyyooo./.....yyy..../y....yyy..../yy..yyyyY.../yyyyyyyyyY../.yyyYYyyyY../.yyyyYYyyY../..YYYYYYY.../.wwwwwwwww../wwwwwwwwwww.",
  play: "...ww......./...wwww...../...wwwwww.../...wwwwwww../...wwwwwwww./...wwwwwwww./...wwwwwww../...wwwwww.../...wwww...../...ww......./............/............",
  pause: "............/..www..www../..www..www../..www..www../..www..www../..www..www../..www..www../..www..www../..www..www../..www..www../............/............",
  fast: "............/ww....ww..../wwww..wwww../wwwww.wwwww./wwwwwwwwwwww/wwwwwwwwwwww/wwwww.wwwww./wwww..wwww../ww....ww..../............/............/............",
  arrow: ".....yy...../.....yy...../.....yy...../.....yy...../.....yy...../.yyyyyyyyyy./..yyyyyyyy../...yyyyyy.../....yyyy..../.....yy...../............/............",
  close: "............/.ww......ww./.www....www./..www..www../...wwwwww.../....wwww..../....wwww..../...wwwwww.../..www..www../.www....www./.ww......ww./............",
  heart: "............/..rr....rr../.rrrr..rrrr./.rwrrrrrrrr./.rwrrrrrrrr./.rrrrrrrrrr./..rrrrrrrr../...rrrrrr.../....rrrr..../.....rr...../............/............",
};
/* a heap, a drop or a block, for the plain materials */
function stuff(g: CanvasRenderingContext2D, m: number, shape: "heap" | "drop" | "cube" | "tuft") {
  const c = DEF[m].cols, px = (x: number, y: number, k: string) => { g.fillStyle = k; g.fillRect(x, y, 1, 1); };
  const n = c.length, at = (x: number, y: number) => c[(x * 7 + y * 13 + x * y) % n];
  if (shape === "heap") { const w = [2, 4, 6, 6, 8, 10, 10, 12]; for (let r = 0; r < 8; r++) for (let k = 0; k < w[r]; k++) px(6 - w[r] / 2 + k, 3 + r, k === 0 || k === w[r] - 1 ? shade(at(k, r), 0.72) : r < 2 || k < w[r] * 0.3 ? shade(at(k, r), 1.12) : at(k, r)); }
  else if (shape === "drop") { const w = [2, 2, 4, 4, 6, 8, 8, 8, 8, 6, 4]; for (let r = 0; r < 11; r++) for (let k = 0; k < w[r]; k++) { const x = 6 - w[r] / 2 + k; px(x, r, k === 0 || k === w[r] - 1 ? shade(c[0], 0.7) : at(x, r)); } px(4, 6, "#ffffff"); px(4, 7, shade(c[0], 1.5)); }
  else if (shape === "cube") { for (let y = 0; y < 12; y++) for (let x = 0; x < 12; x++) { const d = Math.abs(x - 5.5); if (y >= d * 0.55 && y <= 6.4 - d * 0.55) px(x, y, shade(at(x, y), 1.22)); else if (y > 6.4 - d * 0.55 && y <= 11.6 - d * 0.55) px(x, y, shade(at(x, y), x < 6 ? 0.92 : 0.62)); } }
  else { for (const [x, h] of [[1, 5], [3, 8], [5, 10], [7, 7], [9, 9], [10, 4]]) for (let y = 0; y < h; y++) px(x, 11 - y, y > h - 3 ? shade(c[0], 1.3) : at(x, y)); }
}
export function shade(h: string, k: number) { const v = parseInt(h.slice(1), 16), f = (s: number) => Math.min(255, Math.round(((v >> s) & 255) * k)); return `rgb(${f(16)},${f(8)},${f(0)})`; }
const MATS: Record<string, [number, "heap" | "drop" | "cube" | "tuft"]> = {
  sand: [M.SAND, "heap"], water: [M.WATER, "drop"], seed: [M.SEED, "heap"], woodblock: [M.PLANK, "cube"], stoneblock: [M.BRICK, "cube"], honey: [M.HONEY, "drop"], gunpowder: [M.GUNPOWDER, "heap"], moss: [M.SPRINGMOSS, "cube"], oil: [M.OIL, "drop"],
  lava: [M.LAVA, "drop"], popseed: [M.POPSEED, "heap"], ice: [M.ICE, "cube"], acid: [M.ACID, "drop"], glass: [M.GLASS, "cube"], soap: [M.SOAP, "heap"], gas: [M.GAS, "drop"], thermite: [M.THERMITE, "heap"], glowcap: [M.GLOWCAP, "tuft"], turf: [M.TURF, "cube"],
};
const made: Record<string, string> = {};
export function icon(id: string): string {
  if (made[id]) return made[id];
  const cv = document.createElement("canvas"); cv.width = cv.height = 12; const g = cv.getContext("2d")!;
  if (ART[id]) ART[id].split("/").forEach((r, y) => { for (let x = 0; x < 12; x++) { const c = PAL[r[x]]; if (c) { g.fillStyle = c; g.fillRect(x, y, 1, 1); } } });
  else if (MATS[id]) stuff(g, ...MATS[id]);
  return (made[id] = cv.toDataURL());
}
export const img = (id: string, cls = "") => `<img class="px ${cls}" src="${icon(id)}" alt="" draggable="false">`;
export const iconNames = () => [...Object.keys(ART), ...Object.keys(MATS)];
