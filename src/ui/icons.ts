/* Hand-drawn sprites on a sixteen-pixel grid. Each slash starts a new row.
   Leave the outside edge of ink to the renderer. The dark pixels inside a
   sprite separate fingers, planks, the rim of a jar, and so on. */
const ink: Record<string, string> = {
  k: "#21152e", K: "#392741", A: "#574665", a: "#9885ab",
  w: "#fffefd", W: "#e1ecff", g: "#a7bfd5", G: "#607498", V: "#354363",
  i: "#fff4b8", y: "#ffda50", Y: "#f4a12d", o: "#ff7c2d", O: "#bf4a2a",
  s: "#ffd29d", S: "#e39960", e: "#cc8241", b: "#99502f", B: "#663037",
  r: "#ff5647", R: "#ac2839", h: "#ff9ab9", H: "#da467f", u: "#ffe0e4",
  l: "#b3ed63", L: "#60bc4f", D: "#288956", d: "#165942", m: "#4de8aa",
  t: "#aaeeed", T: "#28bba8", c: "#63dfff", C: "#2b9ae4", n: "#3158ac",
  v: "#c5a6ff", p: "#a465eb", P: "#7043ac", q: "#ef72ff", f: "#f3bb75",
};

const art: Record<string, string> = {
  /* The hand and its tools */
  blueprint: "...gggggggggg/.wWccccccccccg/wgCCCCCCCCCCng/wgCctttttcttcg/wgCCwCCCwCCCng/wgCcwcttwttcng/wgCCwCCCCCwCng/wgCcwcttwcwcng/wgCCwCCCwCwCng/wgCctttttttcng/wgCCCCCCCCCCng/.wggggggggggg",
  camera: ".....WWWg/.rrr.WGGg/wwwwwwwwwwwwwg/wWWWWkkkkWWiig/wWWGkggggkWYYg/gGGkgkcckgkGGG/GVVkgcwCCgkVVG/GVVkgcCnnGkVVG/GVVkGknnkGkVVG/GVVVkGGGGkVVVG/ggggGkkkkGgggG/.GGGGGGGGGGGG",
  hand: "......ii/...iikiskis/...iskissksS/...iskissksS.S/...iskissksSkS/ii.isssssssskS/iskisssssssssS/.issssSSssssSS/.isssSssssssSS/..sssSsssssSS/..SsssssssSS/...SSSSSSSS/....iggggG/....WgggGG",
  dig: ".........YY/........YkkY/........YkkY/........fYY/.......fe/......fe/...g.fe/..wWGe/.wWWggG/wWWgggGG/wWgggGG/wgggGG/WggGG/ggG",
  sand: "......iw/.....iyy/.....iyYf..i/....iyyyYf/...iwyyYfYf/..iyyfiyYee/..ifiyyYYYef/.iyyfYyfYYeef/iyyYYYyYfeeee/fffefeeeeeebb",
  water: "......t/.....tc/.....tcc/....tcccC/...twcccC/...wcccCCC/..twccccCCn/.twWccccCCn/.twccccCCCn/.tcccccCCCn/.cCcccCCCnn/..CCCCCCnn/...Cnnnnn/....nnnn",
  honey: "...iiiiii/..fYYYYYYe/..bBBBBBBb/..iyiyyYYY/..iyyyOOOY/..YiYbbbbY/.iYyyBBBBYf/iYyyYYYYYYYe/iYYbbbbbbYYe/iyYBiiyYBYYe/iyYBiyyYBYYe/.YYbbbbbbYe/.fYYYYYYYe/..eeOOOOb",
  oil: "....wwwww/...gGKKKGg/...gG...Gg/.gggGGGGGgg/WWgVAAAAAVG../.WgVVVVVVVG..g/..ggVVVVVVGGgG/...gVVVyyVVGg/...gVViyyYVG/...GVVyyYYVG/...GVVoYYoVG/...GVVVVVVVG/...GGGGGGGGA",
  lava: "...r...o/..oy..iy../..oyY.yYo/...oioYYo.r/.r.oyooyYoO/.oyiYyoiioO/.oiiiYyiyoOR/oYYRYiiyYyOR/OoRBoyiRoYYR/OBGVRyOBAoOR/BAgABoRVGOR/BAABKORVVA/.BBKKBBKK",
  acid: ".........l/....www...i/....gGG...l/..l.W.g/....W.g/....Wlg/...WlllG/..WlllllG/.WlliwlllG/WllilllDllG/WlllllDllLG/WlDwllLLLDD/WLLLLDDDDD/.gGGGGGGGG",
  soap: ".........tw/........t..c/.....wc.t..c/.....tc..cc/..uuuuuuu/..uhhhhhuuu/.uhhhhhhhhuu/uhhhuuuuhhhh/uhhuu..uhhhH/uhhhhhhhhhHH/hhhhhhhhhHHH/.hhhhhhHHHH/..HHHHHHH",
  seed: ".........ll/........illL/.......lllL/..ll..lllD/.illLl.LD/..lllLLD/...DDDLL/......L/.....iLy/...iiYYYe/..iyYYYee/..iYYYeeb/...Yeebb/....bb",
  turf: "...l....ll/..lL..l.LL/...L..L.L.l/.llLlLLLLlL/illllilllllLL/lLlLLlLLLLLLD/LLDLlLLLDLDDD/DDLDDDDDDDDDD/eDDfeDbeDbbDB/eebeeebbbbBB/eebeebbbbBBB/.ebbbbbBB/...bBBB",
  moss: ".....l..l/....illllL/..illillLLL/.ilmlmmmlmLL/illLmmLLmmLLD/LLLDDDLDDDLDD/.DDDDDDDDDDD/....y..y/.....yy/....yy/.yy.....yyy/fYYYYYYYYYYYe/eeeeeebbbbbbb",
  bush: ".....lLL/..llilLLL...l/.illLlLurLLlL/.LurLLLrrLDLL/illrRLLLLLLDD/illLLLurLLurD/.LLDDLrrRDLrD/llurLLLLDLLD/LlrrRDLLLDDD/LLLDDLLDDDD/.DDDDDeDDd/....ebbb/....bbbB",
  glowcap: "...ttt/..twwwt/.twcccttC/twccccccC/ccCtcCCccC/CCCCCnnnnn/..nntgnn..tt/....tg...tccC/....tg..tccCCC/....tg..CCnnnn/.t..tg....tg/.ct.tg..c.tg/..cCgg.cCgG/...CnGGnng",
  woodblock: ".......ffe/.....ffyyfee/...ffyyfffeeb/.ffiyfffeeeeb/iyfffeeeebbbb/feeebbbBbbebe/feBBbbebeeebb/feebfeeeebbBb/fybebbbBBbeeb/fyeebbeeeebbb/feBBBbeebbb/ebbbeebbb/..bbbbb",
  stoneblock: ".....Wggg/...WWgggGGg/.WWgggGGgWWg/WgggGGgWWgggG/ggGGgWWgggGGV/GGWgggGGGGVVV/ggggGgVVVGGGV/gggGgVVGGGVVV/VVVVVGGGVVGGV/WggggGVVGGGVV/ggggGGGGGVV/..GGGVVVV/....VV",
  glass: ".....tttttttt/....twwwwwwtC/...tw...wt.tC/..tw...wt..tC/.tw...wt...tC/twwwwwwwwt.tC/t...w..w.t.tC/t..w..w..t.tC/t.w..w...t.tC/tw..w....ttC/t..w....ttC/t.w.....tC/twwwwwwtt/cccccccc",
  ice: "......w/.....wwt/....wwttc/...wwttccC/..twtctccC/.twtcctccCC/.tccccccCCn/.WccctcCCnn/.tCcccccCnn/ttcCccCCnnn/tccCcccCnn../.cCCnCCnn/...Cncnn/.....n",
  lamp: ".....gg/....g..G/....g..G/...fYYYYe/..YYeeeebb/.eeeeebbbbb/..biyiYYOb/..biwiyYOb/..biyiyYOb/..biyyyYOb/..bYYoooOb/.fYYYYYeeeb/.eeeebbbbbB/..BBBBBBB",
  match: ".....y/....yyo/....yYor/..o.yyyor/..yyiiiyr/.oyiiwiYo/.oyiiiyOo/.rOyRRor/..rRRrr/...ieb/...seb/...seb/...seb/...SeB",
  gunpowder: "........y/......y.iy/.....e..y/..gGGeGGg/.WWggggggG/.GeebbebbG/feebbeebebB/feeebeeebbB/ggGGGGGGGGV/eeebbeebbbB/eeebbeebbbB/.eebbeebbB/.ggGGGGGGV/..BBBBBBB",
  popseed: ".....y..r/....iy..y/.r...y....y/..yy....iy/.....hh/...hurrRR/.huhirrRrR/.hhrrRrrRR/..rRyrRrR/..rRYyRRR/..rryoRR/..RroRBB/...RRBB",
  gas: ".....m/....mm..ll/....T...llL/..mmm....L/..mmT.m..mm/...T.mlm.mT/..T.mlllmmT/.mTmllillmDT/mmlliiillmDD/mmlililllmDT/mmllllllmDD/.TmmmmmmDD/..DDDTTDD",
  thermite: ".....gGG....r/....gWWGG..iy/....gGGrGY.y/....rroorG/....rrrRR/...grrRRV/..giogGV/..gyyogr./..GoyrG/.y.rrG..y/..iyY.y/.iyY..iy/iyY....y/o",
  firework: "..........rrr/.......rrrhrR/......rrhhrrR/.....rwhhrRR/.....iwwrRR/...yriwwRR/...ryyirR/..rwwyyY/..rriwrR/..RrrrR/..R.RRR/.y..RR/iy..R/y",
  rain: ".....wwww/....wwWWWW/..wwWWWggWWg/.wWWWWWWWWgg/wWWWWWWWWgggg/WWWWWWWgggggg/gggggggggggGG/.GGGGGGGGGGG/..c...c...c/.tc..tc..tc/.cC..cC..cC/.C...C...C/n...n...n",
  snow: ".....wwww/....wwWWWW/..wwWWWWWWWW/.wWWWWWWWWgg/wWWWWWWWWgggg/WWWWWWggggggg/.ggggggggggG/...t...t...t/..twt..w..twt/...t..www..t/..t....w..t/.www...t.www/..t...www.t/.......t",
  lightning: "......iiiyy/.....iiiyy/.....iiyy/....iiyyY/...iiyyY/..iiyyyyyy/.iiyyyyyY/.yyyyyyY/....yyY/...yyY/..iyY/.yyY/.yY/y",
  meteor: "............y/.........yoyo/......oyyyYo/.....oyiiyo/...roiiiiyY/..roORriyo/.roAGGORo/roGgaaARO/oGgaVAAO/OAGGGGAB/BOGAVAB/.RRABB/..BB",
  nuke: ".........rrr/........Rrrrr/.......RrRRR/.yyy..gGVRR/..yygGGGGV/..gGgggGGGy/.WggkkyyGGyy/WggkyyyykGVy/WgkykkyyyVG/gGkyykkkyVV/GGyyyyykVV/.GVkkkyVV/..GGVVV",
  duck: ".......wwww/......wwwwww/......wwwwkw/......wwwwwwYo/......wWWWYYYo/w......WWggg/.wwwwwWWWWg/.wWWWWWWWgg/..WWWggWggg/..gWWWggggG/...gggggGG/....Y..YY/...YY..YYY",
  peasant: "....iyyyy/....iyyyY/...ffYYYYY/...rrrRRRR/.iyyyyyyyyyYe/YYeeeebebebbb/...bsisisSB/...bsksskSB/...BssssssB/....sSrrSS/..rrrWwwrrr/.rhrWrWWrrRr/.rRRWrrWrrRR/..BBbbbbBB",
  spring: ".......t/..tt..tw..t/.twct.twcttc/tc..c.twc..cC/...ctwtcc../....cwtcc/.WWgctccggg/WgggctccgggG/ggGGctccGGGV/GVVVctccVVVV/GV.VctccV.VV/..cctttccc/.tctwwwttccC/CCCCccccCCCnn",
  drain: "t.....c...t/.tc....c.ct/..cc..ccc/...ccccc/..WWcccWWg/.WggggggggG/WgVGVGVGVGgG/ggVGVGVGVGgG/ggVGVGVGVGgV/GgVGVGVGVGGV/.GVVVVVVVVV/..VVVVVVVV",
  cloner: "........v/.....vvvpppp/....vuvppppP/....vpvvppPP/....vpppqPPP/..vvvPpppPPP/.vuuvvPPPppP/vuvvpppP.PP/vpqpppPP/vpppppPP/vpppppPP/.pPPPpP/...PP",
  /* Resource and action icons */
  people: "..iiiy....ww/..yiyY...rrrR/.yyyyYY..rrrrR/yYeeYYYe.isse/..skssk..ssks/..sssss..sssS/..SsssS..SSS/.ccWWWCC.rhrRR/cCcWCCnCrrrrR/CCnWCCnCRrrRR/CnnCCCnnRRRRR",
  food: ".......e..ll/......be.llL/......bdLLD/..hrr.b.rrr/.urrrr.rrrRr/uwhrrrrrrrRR/whrrrrrrrRRR/hrrrrrrrrRRR/rrrrrrrrrRRR/rrrrrrrRRRRB/.rrrRRrRRRB/.rRRRRRRRBB/..RBB..BBB",
  wood: ".......ffbb/......fffeeeb/....ffeebbffe/...ffebbbyiYe/.ffeebbbyeeeB/.eyeebbbYYeBB/ffYebbbbebBb/iyYYebbbBB/ifeeYeBBBB/ieYYebBB/YeebbB/.bbbB",
  stone: "....WWWWW/...WWgggggg/..WWgggggGgG/.WgggWWgGGGGG/WgggWWggGGGGV/WgggggGGGGVVV/ggggggGGGVVVV/gGGGGGVVVVVA/.VVVAAVVVA",
  gold: ".....iyyyy/....iwwyyYY/...iyyyyYYYo/..iyyyYYYOOO/.iyyyyYOOOOO/iyyyyyYOOO/YYoooOYO/OOOOOO",
  star: "......i/......iy/.....iiyY/.....iyyY/....iiyyYY/iiiiyyyyyyYYYY/.iiyyyyyyyyYY/..iyyyyyyYYY/...iyyyyyYY/...yyyYYYYY/..iyyyYYoYY/..iyyYo..YYo/..yy......Yo/.y..........o",
  lock: "....WWWgg/...WgGGGgg/..Wg.....gG/..Wg.....gG/..gG.....GV/.WgggggggGGG/WggggggggGGGV/WggggkkggGGGV/ggggkkkkGGGGV/gggggkkGGGGGV/gGGGGkkGGGGVV/GGGGGGGGGGVVV/.VVVVVVVVVVV",
  bag: ".....ffff/....iY..eb/....Yb..bb/..ffyyyyYee/.fYeeeeeebbB/.fYeeeeebbBB/fYYYbbbeeebbB/feyyYYeeebebB/feBBiiyBBBebB/feeeYYeeebbbB/feebbbeeeBbbB/febbbeeebbBbB/.bbbbbbbbBbB/..BBBBBBBBB",
  home: "......y...eb/.....iyi..eb/....iyyYY.eb/...iyyyyYYY/..iyyyyyYYYY/.iyyyyYYyyyYe/iyyyYYyyyyYYYe/Yeeeebeeeeeebb/..wWiWWWWWWb/..wCCWbbbWWb/..wCCWebbWWb/..WWWWeybWWb/..bebbebbebb/..BBBBBBBBBB",
  build: ".WWgggg..ggg/WgggWWgGGGGGG/WgGGGGG..GGV/.G..GGG..VVV/....ffe....V/....fYe/....fYe/....Yee/....Yee/....Yeb/....Yeb/....ebb/....bbb",
  gear: ".....WWW/..W..WWW..g/.WWWgWWWgggg/..WWggggggG/..Wgg...ggG/WWgg.....ggGG/WWgg.....ggGG/Wggg.....gGGG/..ggg...ggG/..ggggggGGG/.ggGGgggGGGG/..G..gGG..G/.....GGG",
  book: "..YYYYYYYYYYY/.iwWWWWWWWWgY/iwwWWWWWWWgYe/YrrrYrrrrrRRb/YrhrYrrrrrrRb/YrhrYYYYYrRRb/YrhrYrrrrrRRb/YrhrYrrrrrRRb/YrhrYYYYYrRRb/YrhrYrrrrrRRb/YrrrYrrrrrRRb/yrrrYrrrrrRBb/.BBBBBBBBBBB",
  roofs: "......rr/...rrhrR/..rhrrRRRR/.rrrRrrrRRR/rrrRRrrrRrrR/rrRRRrrRrrRRR/RR...RR.RRRR/....ii/..ii..ii/.ie....ei/ii......ee/ie......ee/YYeeeeeeeY",
  world: ".....ttcc/...tttllccc/..twwlLLLccC/.tlltlLLccCCC/.tlLttcccCLLC/tccLLLcCCLLLCn/tccLLLccCLDCnn/tcccLLcCCCCCnn/cCCcLLLCcnCnln/.CCcLLDccCLDn/.nCcLDCCCnnnn/..nnCnCCnnnn/...nnnnnnnn/.....nnnn",
  play: "w/ww/www/wwww/wwwww/wwwwww/WWWWWW/WWWWW/WWWW/WWW/WW/W",
  pause: "www..www/www..www/www..www/www..www/www..www/www..www/www..www/WWW..WWW/WWW..WWW/WWW..WWW/WWW..WWW",
  fast: ".wwww/ww..ww..w...w/....ww...w.w/..www.....w/.ww......w.w/WWWWWW..w...w/WWWWWW",
  faster: "ww..ww/ww..ww..w...w/ww..ww...w.w/wwwwww....w/WWWWWW...w.w/....WW..w...w/....WW",
  undo: "....i/...ii/..iyy/.iyyyyyyyyy/iyyyyyyyyyyy/.yyyyYYYYyyyy/..yyY......yy/...yY......yY/....Y.....yyY/.........yyY/......yyyYY/......YYY",
  close: "ww.......ww/www.....www/.www...www/..www.www/...wwwww/....www/...WWWWW/..WWW.WWW/.WWW...WWW/WWW.....WWW/WW.......WW",
  /* Reading the valley */
  map: "...iii.....ii/.iiiiyy..iiiiy/iiilliyyiiiciy/iillLiyyiccciy/iyLLDiyyiclliy/icLLDiyccilliy/icccciyciririy/iiillyceiirriy/illliicyiririy/illLicyyiiiyiy/iyyyiyyYiiiyYy/iiiyyYYYyyyY/iyY...YYY",
  needle: "....i/....y/...iyY/...iyY/..iyyYo/..iyyYo/.iyiiYYo/..WWggG/..gggGG/...ggG/...gGG/....G/....G",
  tilt: "......iy/.....iyyy/....iyyyyY/......yY/...WW.yY.WW/..W...YY...W/.W..........W/W............W/.W..........g/..gg......gg/....gggggg",
  peak: "......ww/.....wwwW/.....wWWg/....wwWWgg/...wwwWgWg/...wwggWggg/..wwgWWggGg/..WggWWggGGg/.gWggggGGGGg/.gggGggGGVGGG/gggGggGGVVVGGG/GGGGGGGVVVVVVG",
  island: "......llL/...lllLLLD/..LLLDeDLLL/...L..e..LL/......e/...l..ee.lL/.llilllLLLDD/yylLLLDDDDDYf/.yyyyYYYYYYf/.ttttttttttt/cccttcccttcccc/.CCCCCnnCCCC",
  grove: ".....uuhh/..uuuhhhhH/.uuhhhhHhhh/.uhuuuhhhhhh/uuhhhhhHhhhHH/hhhHhuuhhHHHH/hHHhhhhhHHHRR/.HHHHHHHRRRR/...BeeBBeB/....bebeB/.....ebB/.....ebB/..llllbeLLL/.LLLDDDDDDD",
  arch: ".....fYYYYY/...fyyYeeeeeb/..fyeeeOOOOOb/.fYeOOOBOOOObb/.fOOOB....OOOb/.eOOB......OOb/feOOb......Yeb/eOOB.......eOb/eOOB.......eOb/OOOb......eeOb/BBb..tttt..BbB/..cccttccccc/..CCCCnnCCC",
  isles: "........l/...l...llL/..llL..lLD/..lLD.illLL/.illLL.lLDD/..lLDDLLLDDD/.LLLDL..bB/..bB...ffYee/.ffYYeeCCccCCn/ccCcccCCnnnCn/CCnnnn...l/.cc...llLllL/.....YYeeeee/....ccccCCCCn",
  stones: "..WgggggggGG/.ggGGGGGGGGV/..WgG...ggV/..WGG...ggV/..gGG...gGV/..gGV...gGV.Wg/..gGV...gGV.gG/WggGV...GGV.gG/gggGV...GGV.GV/gggGV...GGV.GV/GGVVVhhhVVVvVV/.vphhhvppppp/..PPppppP",
  /* Other marks from the book and progress cards */
  tree: "....llll..../..llllllll../.lllLlllLll./.llLlllllll./lllllLllLlll/.LlllllllLL./..LLllLLLL../....LbbL..../.....bb...../.....bb...../.....bb...../....bbbb....",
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
  goldduck: ".....yyy..../....yykyy.../....yyyyooo./.....yyy..../y....yyy..../yy..yyyyY.../yyyyyyyyyY../.yyyYYyyyY../.yyyyYYyyY../..YYYYYYY.../.wwwwwwwww../wwwwwwwwwww.",
  arrow: ".....yy...../.....yy...../.....yy...../.....yy...../.....yy...../.yyyyyyyyyy./..yyyyyyyy../...yyyyyy.../....yyyy..../.....yy...../............/............",
  heart: "............/..rr....rr../.rrrr..rrrr./.rwrrrrrrrr./.rwrrrrrrrr./.rrrrrrrrrr./..rrrrrrrr../...rrrrrr.../....rrrr..../.....rr...../............/............",
};

const made = new Map<string, string>();
export const iconNames = () => Object.keys(art);
export function pixels(id: string) {
  const rows = art[id].split("/"), width = Math.max(...rows.map(row => row.length));
  const size = 16, left = (size - width) >> 1, top = (size - rows.length) >> 1;
  const colors = new Array<string>(size * size).fill("");
  for (const [y, row] of rows.entries()) for (let x = 0; x < row.length; x++) {
    if (row[x] === ".") continue;
    const i = (top + y) * size + left + x;
    colors[i] = ink[row[x]];
    for (const d of [-1, 1, -size, size]) if (!colors[i + d]) colors[i + d] = ink.k;
  }
  return colors;
}

// Every sprite is read straight back as a PNG. Share one CPU canvas so
// opening a toolbar doesn't allocate and flush a GPU surface per button.
let brush: CanvasRenderingContext2D | undefined;
export function icon(id: string): string {
  const known = made.get(id);
  if (known) return known;
  if (!brush) {
    const cv = document.createElement("canvas"); cv.width = cv.height = 16;
    brush = cv.getContext("2d", { willReadFrequently: true })!;
  }
  const g = brush;
  g.clearRect(0, 0, 16, 16);
  pixels(id).forEach((color, i) => { if (color) { g.fillStyle = color; g.fillRect(i % 16, i >> 4, 1, 1); } });
  const image = g.canvas.toDataURL(); made.set(id, image); return image;
}
export const img = (id: string, cls = "") => `<img class="px ${cls}" src="${icon(id)}" alt="" draggable="false">`;
