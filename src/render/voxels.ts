/* the valley's mesh: one little instance for every face that shows. a chunk is meshed again when something in it moves. */
import * as THREE from "three";
import { World, C, CX, CZ, CY, NCH, SX, YS, at, xOf, zOf, W, D, H } from "../sim/world.ts";
import { CLEAR, DEF, KINDS, KIND, M, NMAT, OPAQUE, THIN, LIQUID } from "../sim/mats.ts";
import { COMMON, SKY } from "./glsl.ts";

/* a face: x|y<<4, z|face<<4, material, shade, corner shading (2 bits each), shape, sky, width/depth */
const STRIDE = 8;
/* 0 skips the cell, 1 draws a transparent face, 2 draws a solid.
   For water-only changes CLEAR already doubles as the first two cases. */
const SURFACES = Uint8Array.from(CLEAR, (clear, m) => m === M.EMPTY ? 0 : clear ? 1 : 2);
const FACE_D = [1, -1, YS, -YS, SX, -SX];
/* the two ways along each face: u, v (matching the vertex shader) */
const FU = [SX, SX, 1, 1, 1, 1], FV = [YS, YS, SX, SX, YS, YS];
const OPQ = OPAQUE, THINW = Uint8Array.from(DEF, d => Math.round((d.thin ?? 1) * 200));

const VERT = /* glsl */ `
${COMMON}
in vec4 a0; in vec4 a1;
uniform mat4 modelMatrix;
uniform mat4 uVP;
uniform sampler2D uPal;
uniform vec3 uEye;
flat out vec4 vLand;
out vec3 vP; out vec2 vUV; flat out vec3 vN; flat out vec4 vAO; flat out vec3 vCol; flat out float vMat; flat out float vSky; flat out float vX; flat out vec3 vCell; flat out vec3 vGlow;
void main(){
  float x = mod(a0.x,16.), y = floor(a0.x/16.), z = mod(a0.y,16.), f = floor(a0.y/16.);
  vec2 c = position.xy;
  vec3 cell = modelMatrix[3].xyz + vec3(x,y,z), n, p;
  float shape = a1.y;
  if (f<.5) { n=vec3(1,0,0); p=vec3(1,c.y,c.x); }
  else if (f<1.5) { n=vec3(-1,0,0); p=vec3(0,c.y,c.x); }
  else if (f<2.5) { n=vec3(0,1,0); p=vec3(c.x,1,c.y); }
  else if (f<3.5) { n=vec3(0,-1,0); p=vec3(c.x,0,c.y); }
  else if (f<4.5) { n=vec3(0,0,1); p=vec3(c.x,c.y,1); }
  else { n=vec3(0,0,-1); p=vec3(c.x,c.y,0); }
#ifndef DEPTH
  /* its back is turned: no need to work out the rest */
  if (shape<.5 && a0.z != ${M.GLASS}. && dot(n, uEye-cell-p)<0. && uEye.y < 9000.) { gl_Position=vec4(2.,2.,2.,1.); return; }
#endif
  float wd = a1.w/200.;
  /* under the snow there are no flowers, and hardly any grass */
  if (uSnow > .12 && (a0.z==${M.TUFT}. || a0.z==${M.FLOWER}.) && hash3(cell+11.) < uSnow*1.5) { gl_Position = vec4(2.,2.,2.,1.); return; }
  if (shape>.5 && shape<1.5) {          /* a stalk: narrow, and it sways */
    p.xz = (p.xz-.5)*wd + .5 + (vec2(hash3(cell+3.),hash3(cell+7.))-.5)*(1.-wd)*.6*step(wd,.7);
    float sw = sin(uTime*1.7+cell.x*.35+cell.z*.27)*.11 + sin(uTime*3.1+cell.x*.9)*.04;
    p.xz += vec2(sw, sw*.6)*p.y;
  } else if (shape>1.5) {               /* a flame */
    float h = hash3(cell), t = uTime*(5.+h*5.)+h*40.;
    float s = .72+.3*sin(t);
    p = (p-vec3(.5,0,.5))*vec3(s,.75+.6*abs(sin(t*.7)),s)+vec3(.5+.16*sin(t*1.3),0.,.5+.16*cos(t*1.1));
  }
  vP = cell+p; vUV=c; vN=n; vCell=cell;
#ifndef DEPTH
  vAO = vec4(mod(a1.x,4.), mod(floor(a1.x/4.),4.), mod(floor(a1.x/16.),4.), floor(a1.x/64.))/3.;
  vMat=a0.z; vSky=a1.z/255.; vX=a1.w;
  float sh = a0.w;
  /* flowers grow in drifts, all of a colour, and not as confetti */
  float pk = abs(a0.z-${M.FLOWER}.)<.5 ? floor(min(3.99, hash2(floor(cell.xz/11.+vnoise(cell.xz*.13)*1.4))*4.)) : mod(sh,4.);
  vec4 pal = texelFetch(uPal, ivec2(int(pk), int(a0.z)), 0);
  /* the ground is there to be stood on, not looked at: earth, grass and sand keep closer to one colour, so that whoever stands on them can be seen */
  float calm = a0.z==${M.SAND}. ? .72 : a0.z==${M.TURF}. ? .62 : a0.z==${M.DIRT}. ? .6 : a0.z==${M.SNOW}. ? .8 : a0.z==${M.RUBBLE}. ? .72 : a0.z==${M.ASH}. ? .8 : 0.;
  /* and from far away nobody sees a single stone: the further off, the more everything keeps to its own colour */
  if (a0.z!=${M.FLOWER}.) calm = max(calm, smoothstep(45.,140.,distance(cell,uEye))*.88);
  if (calm>0.) pal.rgb = mix(pal.rgb, texelFetch(uPal, ivec2(5, int(a0.z)), 0).rgb, calm);
  vCol = pal.rgb*(1.+(fract(sh*.137)-.5)*.14*(1.-calm));
  vGlow = texelFetch(uPal, ivec2(4, int(a0.z)), 0).rgb;
  /* the big slow patches in the colour of the ground, the bands in the rock, and how soon snow settles here */
  float m_ = a0.z; vLand = vec4(0.);
  if (abs(m_-${M.TURF}.)<.5||abs(m_-${M.TUFT}.)<.5) vLand.x = vnoise(cell.xz*.09)*.6+vnoise(cell.xz*.31)*.4;
  else if (abs(m_-${M.STONE}.)<.5||abs(m_-${M.BEDROCK}.)<.5||abs(m_-${M.DIRT}.)<.5) {
    float band = cell.y + (vnoise(cell.xz*.07)*7.) + vnoise(vec2(cell.x+cell.z,cell.y)*.2)*1.6;
    vLand.y = band*.19; vLand.z = band*.071;
  }
  if (uSnow>0. && vSky>.5) vLand.w = hash3(cell+.5)*.2+smoothstep(.15,.85,vnoise(cell.xz*.13))*.8;
#endif
  gl_Position = uVP*vec4(vP,1.);
}`;

const FRAG = /* glsl */ `
${COMMON}
flat in vec4 vLand;
in vec3 vP; in vec2 vUV; flat in vec3 vN; flat in vec4 vAO; flat in vec3 vCol; flat in float vMat; flat in float vSky; flat in float vX; flat in vec3 vCell; flat in vec3 vGlow;
uniform vec3 uEye; uniform vec4 uPeek; uniform float uNear;
out vec4 o;
#define IS(m) (abs(vMat-m)<.5)
void main(){
  /* what hangs between the eye and what it is looking at gets out of the way, a whole block at a time, so that the edge of the hole is as neat as everything else */
  vec3 mid = vCell+.5-uEye;
  if (IS(${M.LEAF}.)||IS(${M.PINE}.)||IS(${M.BLOSSOM}.)) {
    vec3 a = uFocus-uEye; float L = length(a), t = dot(mid,a)/(L*L), r = length(mid-a*t);
    if (r < .285*max(1.,L*t*.75+3.)*smoothstep(.92,.8,t)*smoothstep(125.,105.,L)) discard;
  }
  /* a roof that hides what somebody is wishing about has a window in it */
  bool wall = (IS(${M.THATCH}.)||(IS(${M.TILE}.)||IS(${M.SLATE}.)||IS(${M.SHINGLE}.))||IS(${M.PLANK}.)||IS(${M.WOOD}.)||IS(${M.BRICK}.)||(IS(${M.PLASTER}.)||IS(${M.OCHRE}.)||IS(${M.BLUSH}.))||IS(${M.WINDOW}.)||IS(${M.LEAF}.)||IS(${M.PINE}.)||IS(${M.BLOSSOM}.));
  if (uPeek.w > .01 && wall) {
    vec3 a = uPeek.xyz-uEye; float L = length(a), t = dot(mid,a)/(L*L);
    if (t < 1.-5./L && length(mid-a*t) < (1.6+3.7*t)*uPeek.w) discard;
  }
  /* and so does a tower that has got in the way of everything */
  if (uNear > .01 && wall) {
    vec3 a = uFocus-uEye; float L = length(a), t = dot(mid,a)/(L*L);
    if (t < .6 && length(mid-a*t) < .55*max(1.,L*t+6.)*uNear) discard;
  }
  /* and whatever is right up against the eye is not worth looking at */
  if (dot(mid,mid) < (IS(${M.LEAF}.)||IS(${M.PINE}.)||IS(${M.BLOSSOM}.) ? 225. : wall ? 121. : IS(${M.SNOW}.) ? 49. : 9.)) discard;
  /* a face seen almost edge-on is a splinter and nothing else: it takes its light from the same place as the top does */
  float slim = vN.y>.5 ? 0. : 1.-smoothstep(.04,.16,abs(dot(vN,normalize(vP-uEye))));
  float ao = mix(mix(vAO.x,vAO.y,vUV.x), mix(vAO.z,vAO.w,vUV.x), vUV.y);
  ao = 1.-(1.-ao)*.74;
  vec3 c = vCol;
  bool top = vN.y>.5;
  /* a few pixels to a voxel, fading out before they shimmer */
  vec2 g = vUV*4.; float w = max(fwidth(g.x),fwidth(g.y));
  float px = (hash3(vec3(floor(g), dot(vCell,vec3(1.,57.,113.))+vN.x*3.+vN.y*5.))-.5)*smoothstep(1.1,.35,w);
  c *= 1.+px*(IS(${M.SAND}.)||IS(${M.TURF}.) ? .09 : .16);
  /* and closer still, finer ones */
  float w8 = w*2.5, fine = smoothstep(1.1,.3,w8); if (fine>.0) c *= 1.+(hash3(vec3(floor(vUV*10.), dot(vCell,vec3(13.,41.,7.))+vN.x*3.+vN.z*5.))-.5)*.10*fine;
  /* the big slow patches in the colour of the ground, and the bands in the rock */
  float land = vLand.x;
  if (IS(${M.TURF}.)||IS(${M.TUFT}.)) {
    c = mix(c, c*vec3(1.28,1.06,.62), smoothstep(.45,.8,land)*.7);
    c = mix(c, c*vec3(.72,.94,.92), smoothstep(.5,.2,land)*.6);
    if (IS(${M.TURF}.) && !top) { float d = 1.-vUV.y; if (d > .34+.3*hash2(vec2(floor(g.x),dot(vCell,vec3(7.,3.,5.))))) c = vec3(.255,.105,.048)*(1.+px*.2); }
    c = mix(c, vec3(.62,.36,.10)*(.75+.5*land), uAutumn*.55);
  } else if (IS(${M.LEAF}.)) {
    vec3 au = mix(vec3(.80,.20,.035), vec3(.86,.47,.05), hash2(floor(vCell.xz/13.)));
    c = mix(c, au*(.6+c.g*1.3), uAutumn);
    c = mix(c, vec3(.30,.27,.33)*(.7+c.g), max(0.,uSnow-.2)*1.05);
  } else if (IS(${M.BLOSSOM}.)) {
    c = mix(c, vec3(.50,.52,.66)*(.6+c.g*.6), min(1.,uSnow*1.1));
  } else if (IS(${M.STONE}.)||IS(${M.BEDROCK}.)||IS(${M.DIRT}.)) {
    float b = fract(vLand.y);
    c *= .86 + .3*smoothstep(.0,.12,b)*smoothstep(1.,.45,b);
    c = mix(c, c*vec3(1.16,.98,.9), step(.62,fract(vLand.z))*.7);
    if (top && !IS(${M.DIRT}.)) c *= 1.13;
    /* cracks */
    float ck = abs(vnoise((vP.xz+vP.yx*.7)*.9)-.5); c *= 1.-.30*smoothstep(.035,.0,ck)*smoothstep(.9,.3,w*.6);
  } else if (IS(${M.ORE}.)) { c = mix(vec3(.17,.13,.2), c*1.1, step(.42,hash3(vec3(floor(g),dot(vCell,vec3(3.,5.,7.)))))); }
  else if (IS(${M.GOLD}.)) { /* burnished: a bright edge along the top, a deep one underneath, and now and then a wink */ float gl = step(.988,hash3(vec3(floor(g),floor(uTime*2.+hash3(vCell)*20.)))); c *= top ? vec3(1.02,.94,.7) : vec3(.90,.74,.42)*(.72+.4*vUV.y); c += gl*.7; }
  else if (IS(${M.COAL}.)) { c += .05*step(.86,hash3(vec3(floor(g),dot(vCell,vec3(3.,5.,7.))))); }
  else if (IS(${M.PLANK}.)||IS(${M.WOOD}.)) { c *= .9+.16*step(.25,fract(vUV.y*2.+vCell.y*.5))*step(.1,fract(vUV.y*2.)); }
  else if (IS(${M.THATCH}.)) {
    /* straw: strands down the slope, and a dark lip under each layer */
    float st = hash2(vec2(floor((vUV.x+vCell.x+vCell.z)*7.), vCell.y)); c *= 1.+(st-.5)*.34*smoothstep(1.4,.5,w*1.7);
    c *= top ? .97+.09*step(.2,vUV.y) : .80+.24*smoothstep(.0,.35,vUV.y);
  }
  else if ((IS(${M.PLASTER}.)||IS(${M.OCHRE}.)||IS(${M.BLUSH}.))) { c *= .965+.05*vnoise((vP.xz+vP.yy)*1.7); }
  else if (IS(${M.BRICK}.)||(IS(${M.TILE}.)||IS(${M.SLATE}.)||IS(${M.SHINGLE}.))) {
    vec2 q = vec2(vUV.x+(vCell.x+vCell.z)*1. + mod(vCell.y,2.)*.5, vUV.y);
    c *= (fract(q.y)<.14||fract(q.x*1.)<.1) ? .78 : 1.04;
  } else if (IS(${M.SAND}.)) { 
    /* wind has been over it: long low ripples, and a warmer colour in the hollows */
    float rp = vnoise(vec2(vCell.x*.16+vCell.z*.05, vCell.z*.55+vCell.y*.8)); c = mix(c, c*vec3(1.03,.86,.68), smoothstep(.35,.75,rp)*(top?.55:.35)); c *= vec3(.99,.955,.92);
    c = mix(c, c*vec3(.78,.70,.68), step(vCell.y,${18}.5)*.6); }
  /* winter lies on whatever can see the sky */
  /* (a roof is snowed over whole, eaves and all: stripes are for deckchairs) */
  float eave = IS(${M.THATCH}.)||IS(${M.TILE}.)||IS(${M.SLATE}.)||IS(${M.SHINGLE}.) ? 1.-.9*uSnow : 1.-.45*uSnow;
  if (vSky>.5 && uSnow>.0 && (top||slim>0.||vUV.y>eave-.15)) {
    float n = vLand.w;
    float k = step(n, uSnow*1.25)*(top?1.:max(slim,step(eave+px*.3,vUV.y)));
    if (!IS(${M.LAVA}.)&&!IS(${M.EMBER}.)&&!IS(${M.FIRE}.)&&!IS(${M.LAMP}.)&&!IS(${M.WINDOW}.)) c = mix(c, mix(vec3(.42,.51,.72), vec3(.60,.68,.85), vnoise(floor(vCell.xz)*.21)*.6+vLand.w*.25+px*.15)*(top?1.:mix(.86,1.,slim))*(eave<.7 ? vec3(1.12,1.03,1.) : vec3(.95,.98,1.)), k*.96);
  }
  if (uWet>0. && vSky>.5 && top) c *= mix(vec3(1.), vec3(.74,.77,.84), uWet);
  vec3 l = lit(c, vP, slim>0. ? normalize(mix(vN,vec3(0.,1.,0.),slim)) : vN, mix(ao,1.,slim), IS(${M.LEAF}.)||IS(${M.PINE}.)||IS(${M.BLOSSOM}.) ? .35 : 0.);
  if (IS(${M.FIRE}.)) { float h = clamp((vP.y-vCell.y)*.8,0.,1.); l = mix(vec3(2.1,1.12,.26), vec3(1.75,.30,.04), h); }
  else if (IS(${M.LAVA}.)) {
    /* one skin over all of it, whatever steps it runs down: dark plates that drift, and the light in the cracks between them */
    vec2 q = floor((vP.xz+vec2(vP.y*.9,vP.y*.6))*4.)/4.; vec2 wv = vec2(vnoise(q*.21+uTime*.05), vnoise(q*.21-uTime*.04+9.))*1.2;
    float a = vnoise(q*.17+wv+vec2(uTime*.07,-uTime*.05)), b = vnoise(q*.41-wv*.5+uTime*.06), vein = abs(a*.68+b*.32-.5)*2.6;
    float hot = 1.-smoothstep(.0,.42,vein);
    l = mix(vec3(.78,.095,.014), vec3(1.75,.40,.035), hot); l += vec3(.6,.42,.08)*smoothstep(.70,1.,hot);
    l = mix(l, vec3(.27,.045,.03), smoothstep(.55,.95,vein)*.8);
    l *= top ? 1. : .78;
  }
  else if (IS(${M.EMBER}.)) { float p = .55+.45*sin(uTime*3.+hash3(vCell)*30.); l += c*1.5*p; }
  else if (IS(${M.MOLTEN}.)) l += c*1.3;
  else if (IS(${M.BURNTHERMITE}.)) l = vec3(4.4,4.2,3.6)*(.75+.5*hash1(floor(uTime*20.)+vCell.x));
  else if (IS(${M.WINDOW}.)) {
    float f = (abs(vUV.x-.5)>.42||abs(vUV.y-.5)>.42) ? .35 : 1.;
    l = l*.5*f + vec3(2.1,1.18,.42)*f*(.12+.88*uNight);
  }
  else if (IS(${M.LAMP}.)) l = l*.4 + c*vec3(2.5,1.9,1.1)*(.35+.65*uNight);
  else l += c*vGlow*1.7;
  o = vec4(haze(l,vP,uEye),1.);
}`;

const FRAG_DEPTH = /* glsl */ `precision highp float; out vec4 o; void main(){ o=vec4(1.); }`;

/* water, and the rest of what you can see through */
const FRAG_CLEAR = /* glsl */ `
${COMMON}
${SKY}
in vec3 vP; in vec2 vUV; flat in vec3 vN; flat in vec4 vAO; flat in vec3 vCol; flat in float vMat; flat in float vSky; flat in float vX; flat in vec3 vCell; flat in vec3 vGlow;
uniform vec3 uEye; uniform mat4 uVP, uInvVP; uniform sampler2D tScene, tDepth; uniform vec2 uRes; uniform float uMirror;
out vec4 o;
#define IS(m) (abs(vMat-m)<.5)
vec3 worldAt(vec2 uv, float z){ vec4 q = uInvVP*vec4(vec3(uv,z)*2.-1.,1.); return q.xyz/q.w; }
vec4 mirror(vec3 p, vec3 d){
  /* walk the reflected ray over the picture already drawn */
  float t = .8, st = 1.3;
  for (int k=0;k<26;k++){
    vec3 q = p+d*t; vec4 s = uVP*vec4(q,1.); if (s.w<=0.) break;
    vec3 c = s.xyz/s.w*.5+.5;
    if (c.x<0.||c.x>1.||c.y<0.||c.y>1.) break;
    float z = texture(tDepth,c.xy).r;
    if (z < c.z) {
      vec3 hit = worldAt(c.xy,z);
      if (distance(hit,q) < 1.6+st*1.5) { vec2 e = min(c.xy,1.-c.xy); return vec4(texture(tScene,c.xy).rgb, smoothstep(0.,.08,min(e.x,e.y))*smoothstep(75.,30.,t)); }
    }
    t += st; st *= 1.11;
  }
  return vec4(0.);
}
void main(){
  vec2 uv = gl_FragCoord.xy/uRes;
  float z = texture(tDepth,uv).r;
  if (z < gl_FragCoord.z) discard;
  vec3 V = normalize(vP-uEye);
  vec3 n = vN;
  bool top = vN.y>.5;
  bool liquid = IS(${M.WATER}.)||IS(${M.OIL}.)||IS(${M.ACID}.)||IS(${M.HONEY}.);
  if (IS(${M.WATER}.)||IS(${M.ACID}.)||IS(${M.OIL}.)) {
    if (top) {
      vec2 p = (floor(vP.xz*4.)+.5)/4.;
      float a = vnoise(p*.55+vec2(uTime*.55,uTime*.32)), b = vnoise(p*1.3-vec2(uTime*.4,-uTime*.62));
      float a2 = vnoise(p*.55+vec2(uTime*.55,uTime*.32)+vec2(.35,0.)), b2 = vnoise(p*1.3-vec2(uTime*.4,-uTime*.62)+vec2(0.,.35));
      n = normalize(vec3((a2-a)*.15+(b-.5)*.025, 1., (b2-b)*.10+(a-.5)*.025));
    }
  }
  float fres = pow(1.-max(0.,dot(-V,n)),4.);
  vec2 off = n.xz*.018*(top?1.:0.);
  float z2 = texture(tDepth,uv+off).r; if (z2 < gl_FragCoord.z) { off=vec2(0.); z2=z; }
  vec3 behind = texture(tScene,uv+off).rgb;
  float thick = distance(worldAt(uv+off,z2), vP);
  vec4 gl = glowAt(vP, vN);
  float sh = shadowAt(vP, vN);
  vec3 amb = skyLight(vec3(0,1,0))*clamp(gl.a*1.15+.08,0.,1.)*1.35 + uSunCol*max(0.,uSun.y)*sh*.7 + gl.rgb;
  vec3 c;
  float al = 1.;
  if (IS(${M.WATER}.)) {
    vec3 deep = vec3(.018,.10,.24)*amb*1.4, shallow = vec3(.10,.44,.56)*amb;
    /* how deep it is, taken smoothly, so that the steps of the lake bed do not show through as stripes */
    float dp = max(0., vP.y-worldAt(uv+off,z2).y), k = 1.-exp(-(dp*.42+thick*.10));
    vec3 body = mix(shallow, deep, smoothstep(0.,7.,dp*.8+thick*.2));
    c = mix(behind*mix(vec3(1.),vec3(.55,.86,.93),min(1.,thick*.3)), body, k*.97);
    vec3 r = reflect(V,n); r.y = abs(r.y);
    vec3 sk = skyBase(r); sk = mix(sk, clouds(sk, r), .22); if (!top) sk *= .7;
    if (uNight>.1){ float mo=max(0.,dot(r,uMoon)); sk += vec3(1.,.85,.5)*uNight*(pow(mo,90.)*1.6); }
    if (top && uMirror>.5) { vec4 m = mirror(vP+vec3(0,.05,0), r); sk = mix(sk, m.rgb, m.a); }
    /* (the sky in it is never brighter than the sky: a lake is a colour, not a lamp) */
    float sl = max(sk.r,max(sk.g,sk.b)); sk *= min(1., (.92-.25*uNight)/max(sl,.01)); sk = mix(sk, sk*vec3(.66,.88,1.02), .8);
    c = mix(c, sk, top ? .08+.56*fres : .05+.25*fres);
    if (top) {
      float sp = pow(max(0.,dot(r,uSun)),420.)*sh; c += min(uSunCol,vec3(1.6))*sp*.9;
      /* lazy rings of light on the surface, in voxel pixels */
      vec2 wq = (floor(vP.xz*3.)+.5)/3.; float w1 = vnoise(wq*.42+vec2(uTime*.16,-uTime*.11)), w2 = vnoise(wq*.42+vec2(-uTime*.13,uTime*.15)+31.), ln = 1.-abs(w1-w2)*9.; c += (skyBase(vec3(0,1,0))*.35+uSunCol*sh*.10)*smoothstep(.45,1.,ln)*(.30-.2*uNight)*(1.-uSnow*.5);
      float gp = step(.985,hash3(vec3(floor(vP.xz*4.),floor(uTime*3.)))); c += (uSkyLow*.4+.1)*gp*fres*.9;
      /* foam where it meets the shore: which sides are dry is in vAO's bits */
      float e = 0., q = .10+.12*vnoise(vP.xz*1.7+uTime*.6);
      vec4 dry = vAO;
      e = max(e, step(1.-q,vP.x-vCell.x)*dry.x); e = max(e, step(vP.x-vCell.x,q)*dry.y);
      e = max(e, step(1.-q,vP.z-vCell.z)*dry.z); e = max(e, step(vP.z-vCell.z,q)*dry.w);
      c = mix(c, vec3(.9,.97,1.)*min(amb*.7,vec3(.95)), e*.5);
    }
  } else if (IS(${M.OIL}.)) {
    c = vec3(.035,.02,.045)*amb + clouds(skyBase(reflect(V,n)),reflect(V,n))*(.08+.7*fres);
    float ir = fract(vnoise(vP.xz*.5+uTime*.05)*4.); c += (.5+.5*cos(6.28*(ir+vec3(0.,.33,.67))))*.035*amb; al=.95;
  } else if (IS(${M.HONEY}.)) {
    float k = 1.-exp(-thick*.45); vec2 hp = (floor(vP.xz*4.)+.5)/4.; float sw = vnoise(hp*.7+vec2(uTime*.05,vnoise(hp*.5)*2.)), bb = step(.955,hash3(vec3(floor(vP.xz*3.),floor(vP.y*3.))));
    vec3 hc = mix(vec3(.50,.15,.01), vec3(.92,.42,.04), smoothstep(.25,.75,sw))*min(amb,vec3(1.1));
    c = mix(behind*vec3(1.,.62,.14), hc, .45+.5*k) + bb*vec3(.35,.20,.05)*amb*.6 + uSunCol*pow(max(0.,dot(reflect(V,n),uSun)),30.)*.4 + skyBase(vec3(0,1,0))*fres*.3;
  } else if (IS(${M.ACID}.)) {
    float bub = step(.93,hash3(vec3(floor(vP.xz*4.+vP.y*3.),floor(uTime*4.+hash3(vCell)*9.))));
    c = mix(behind*vec3(.6,1.,.25), vec3(.26,.80,.04)*(amb*.7+.35), .5+.5*(1.-exp(-thick*.4))) + bub*vec3(.35,.5,.08) + fres*skyBase(vec3(0,1,0))*.3;
  } else if (IS(${M.ICE}.)) {
    vec3 a = vCol*vec3(.86,.96,1.);
    float cr = step(.965,vnoise(vP.xz*1.9+vP.y)*.5+vnoise(vP.zx*4.1)*.5+.28);
    c = mix(behind*vec3(.7,.9,1.), lit(a,vP,vN,1.,0.), .66) + cr*.12*amb + clouds(skyBase(reflect(V,vN)),reflect(V,vN))*fres*.65 + uSunCol*pow(max(0.,dot(reflect(V,vN),uSun)),60.)*sh*.5;
  } else if (IS(${M.GAS}.)) {
    float k = .28+.12*sin(uTime*2.+hash3(vCell)*20.); c = mix(behind, vec3(.5,.72,.2)*amb*1.1, k);
  } else {
    /* glass: the edge of the pane, and the sky in it */
    float e = max(step(.92,max(abs(vUV.x-.5),abs(vUV.y-.5))*2.), 0.);
    c = behind*vec3(.82,.96,.96)*.93 + amb*vec3(.05,.08,.08) + clouds(skyBase(reflect(V,vN)),reflect(V,vN))*(.07+.75*fres) + e*amb*.10 + uSunCol*pow(max(0.,dot(reflect(V,vN),uSun)),90.)*sh*1.2;
  }
  c += vGlow*(IS(${M.ACID}.)?.6:0.);
  o = vec4(haze(c,vP,uEye),al);
}`;

/* water lies a little below the top of its cell */
const VERT_CLEAR = VERT.replace("vP = cell+p;", `
  if ((abs(a0.z-${M.WATER}.)<.5||abs(a0.z-${M.OIL}.)<.5||abs(a0.z-${M.ACID}.)<.5||abs(a0.z-${M.HONEY}.)<.5) && p.y>.5 && shape<.5) {
    p.y = .86; vec2 q = cell.xz+p.xz;
    p.y += sin(uTime*1.5+q.x*.55+q.y*.3)*.035+sin(uTime*2.2-q.y*.7+q.x*.2)*.03;
  }
  /* (and so whatever stands a step higher has to reach down to it, or there is a crack to look through) */
  else if ((abs(a0.z-${M.WATER}.)<.5||abs(a0.z-${M.OIL}.)<.5||abs(a0.z-${M.ACID}.)<.5||abs(a0.z-${M.HONEY}.)<.5) && p.y<.5 && abs(n.y)<.5 && shape<.5) p.y = -.22;
  vP = cell+p;`).replace("vAO = vec4(mod(a1.x,4.), mod(floor(a1.x/4.),4.), mod(floor(a1.x/16.),4.), floor(a1.x/64.))/3.;",
  "vAO = vec4(mod(a1.x,2.), mod(floor(a1.x/2.),2.), mod(floor(a1.x/4.),2.), mod(floor(a1.x/8.),2.));");

export interface Uniforms { [k: string]: THREE.IUniform; }

class ChunkMesh {
  geo: THREE.InstancedBufferGeometry; cap = 0; n = 0; mesh: THREE.Mesh; shadow: THREE.Mesh | null = null;
  attr: THREE.InstancedInterleavedBuffer | null = null;
  bounds = new THREE.Box3();
  private origin: THREE.Vector3;
  constructor(mat: THREE.RawShaderMaterial, origin: THREE.Vector3) {
    this.origin = origin;
    this.geo = new THREE.InstancedBufferGeometry();
    this.mesh = new THREE.Mesh(this.geo, mat);
    this.mesh.frustumCulled = false; this.mesh.matrixAutoUpdate = false; this.mesh.visible = false;
    this.mesh.matrix.setPosition(origin); this.mesh.matrixWorld.copy(this.mesh.matrix); this.mesh.matrixWorldAutoUpdate = false;
  }
  fill(src: Uint8Array, bytes: number, quad: THREE.BufferGeometry) {
    const n = bytes / STRIDE;
    this.n = n; this.mesh.visible = n > 0;
    if (!n) return;
    /* A chunk can contain just one corner of a pond or the tip of a tree.
       Faces arrive bottom to top. Allow for waves, swaying stems and flames
       that the vertex shader moves beyond the edges of their cells. */
    let minX = C, minZ = C, maxX = 0, maxZ = 0;
    for (let i = 0; i < bytes; i += STRIDE) {
      const x = src[i] & 15, z = src[i + 1] & 15;
      minX = Math.min(minX, x); minZ = Math.min(minZ, z);
      maxX = Math.max(maxX, x); maxZ = Math.max(maxZ, z);
    }
    this.bounds.min.set(minX, src[0] >> 4, minZ);
    this.bounds.max.set(maxX + 1, (src[bytes - STRIDE] >> 4) + 1, maxZ + 1);
    this.bounds.translate(this.origin).expandByScalar(0.5);
    if (n > this.cap) {
      this.cap = Math.ceil(n * 1.35) + 64;
      this.geo.dispose();
      this.geo.index = quad.index; this.geo.setAttribute("position", quad.getAttribute("position"));
      this.attr = new THREE.InstancedInterleavedBuffer(new Uint8Array(this.cap * STRIDE), STRIDE, 1);
      this.attr.setUsage(THREE.DynamicDrawUsage);
      this.geo.setAttribute("a0", new THREE.InterleavedBufferAttribute(this.attr, 4, 0));
      this.geo.setAttribute("a1", new THREE.InterleavedBufferAttribute(this.attr, 4, 4));
    }
    (this.attr!.array as Uint8Array).set(src.subarray(0, bytes));
    this.attr!.clearUpdateRanges(); this.attr!.addUpdateRange(0, bytes);
    this.attr!.needsUpdate = true;
    this.geo.instanceCount = n;
  }
}

export class Voxels {
  solid: ChunkMesh[] = []; clear: ChunkMesh[] = [];
  solidScene = new THREE.Scene(); clearScene = new THREE.Scene();
  matSolid: THREE.RawShaderMaterial; matDepth: THREE.RawShaderMaterial; matClear: THREE.RawShaderMaterial;
  private quad = new THREE.BufferGeometry();
  private bufS = new Uint8Array(4096 * 6 * STRIDE); private bufC = new Uint8Array(4096 * 6 * STRIDE);
  private tops = new Int16Array(C * C);
  private rowHeights = new Uint8Array(C);
  private frustum = new THREE.Frustum();
  origins: THREE.Vector3[] = [];

  paint: () => void;
  constructor(shared: Uniforms) {
    this.quad.setAttribute("position", new THREE.BufferAttribute(new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0, 1, 1, 0]), 3));
    this.quad.setIndex([0, 1, 2, 2, 1, 3]);
    /* The palette: four shades, the glow, then the average shade used at a distance. */
    const pal = new Float32Array(8 * NMAT * 4), c = new THREE.Color(); this.paint = () => {
    for (let m = 0; m < NMAT; m++) {
      const avg = (m * 8 + 5) * 4;
      pal.fill(0, avg, avg + 3);
      for (let k = 0; k < 4; k++) {
        c.set(DEF[m].cols[k % DEF[m].cols.length]); pal.set([c.r, c.g, c.b, 1], (m * 8 + k) * 4);
        pal[avg] += c.r / 4; pal[avg + 1] += c.g / 4; pal[avg + 2] += c.b / 4;
      }
      const g = DEF[m].glow; if (g) pal.set([g[0], g[1], g[2], 1], (m * 8 + 4) * 4);
    } }; this.paint();
    const tex = new THREE.DataTexture(pal, 8, NMAT, THREE.RGBAFormat, THREE.FloatType); tex.needsUpdate = true; { const p = this.paint; this.paint = () => { p(); tex.needsUpdate = true; }; }
    const mk = (vs: string, fs: string, extra: Uniforms = {}) => new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3, vertexShader: "precision highp float;\nin vec3 position;\n" + vs, fragmentShader: fs,
      uniforms: { ...shared, uPal: { value: tex }, ...extra }, side: THREE.DoubleSide,
    });
    this.matSolid = mk(VERT, FRAG);
    this.matDepth = mk("#define DEPTH\n" + VERT, FRAG_DEPTH);
    this.matDepth.colorWrite = false;
    this.matClear = mk(VERT_CLEAR, FRAG_CLEAR);
    for (let k = 0; k < NCH; k++) {
      const o = new THREE.Vector3((k % CX) * C, ((k / (CX * CZ)) | 0) * C, (((k / CX) | 0) % CZ) * C);
      this.origins.push(o);
      this.solid.push(new ChunkMesh(this.matSolid, o)); this.clear.push(new ChunkMesh(this.matClear, o));
      this.solidScene.add(this.solid[k].mesh); this.clearScene.add(this.clear[k].mesh);
    }
  }
  /* only what the camera or the sun can see */
  cull(vp: THREE.Matrix4) {
    this.frustum.setFromProjectionMatrix(vp);
    for (let k = 0; k < NCH; k++) {
      const a = this.solid[k], b = this.clear[k];
      if (a.n) a.mesh.visible = this.frustum.intersectsBox(a.bounds);
      if (b.n) b.mesh.visible = this.frustum.intersectsBox(b.bounds);
    }
    return this.frustum;
  }
  /* near chunks last, so water nearer the eye is drawn over water further off */
  order(eye: THREE.Vector3) {
    let any = false;
    for (let k = 0; k < NCH; k++) if (this.clear[k].mesh.visible) {
      const o = this.origins[k];
      this.clear[k].mesh.renderOrder = -((o.x + 8 - eye.x) ** 2 + (o.y + 8 - eye.y) ** 2 + (o.z + 8 - eye.z) ** 2);
      any = true;
    }
    return any;
  }

  /* with the lid off: what is not to be drawn just now, though it is all still there */
  cut: Set<number> | null = null;
  private hidden = new Uint8Array(0);
  /* Mask only the cut cells for this synchronous meshing pass. Restore them
     before scanning lights or returning control to the simulation. */
  withoutLids(w: World, draw: () => void) {
    const cut = this.cut;
    if (!cut) return draw();
    if (this.hidden.length < cut.size) this.hidden = new Uint8Array(cut.size);
    let n = 0;
    /* Cache each column's true top before hiding its first cell. It stays
       a safe upper bound even when several cells in that column are cut. */
    for (const i of cut) {
      w.top(xOf(i), zOf(i));
      this.hidden[n++] = w.m[i]; w.m[i] = M.EMPTY;
    }
    try { draw(); } finally {
      n = 0;
      for (const i of cut) w.m[i] = this.hidden[n++];
    }
  }
  mesh(w: World, c: number) {
    const m = w.m, s = w.s, bs = this.bufS, bc = this.bufC;
    const cx = c % CX, cz = ((c / CX) | 0) % CZ, cy = (c / (CX * CZ)) | 0, y0 = cy * C, tops = this.tops;
    /* Water and air are both open to the light and to adjacent solid
       faces. Only the transparent surface changes as the water moves. */
    const clearOnly = !w.solidDirty[c], heights = this.rowHeights;
    const surfaces = clearOnly ? CLEAR : SURFACES;
    heights.fill(clearOnly ? C : 0);
    let ns = 0, nc = 0;
    if (!clearOnly) for (let lz = 0; lz < C; lz++) for (let lx = 0; lx < C; lx++) {
      const x = cx * C + lx, z = cz * C + lz;
      let y = w.top(x, z);
      /* Skip rows of air above everything, including transparent surfaces. */
      heights[lz] = Math.max(heights[lz], y - y0 + 1);
      let i = at(x, y, z);
      while (y >= y0 && !OPQ[m[i]] && m[i] !== M.ICE) { y--; i -= YS; }
      tops[lz * C + lx] = y;
    }
    for (let ly = 0; ly < C; ly++) for (let lz = 0; lz < C; lz++) {
      const row = c * C + ly, bit = 1 << lz;
      if (ly >= heights[lz]) { w.clearRows[row] &= ~bit; continue; }
      if (clearOnly && !(w.clearRows[row] & bit)) continue;
      let anyClear = false;
      let i = at(cx * C, y0 + ly, cz * C + lz);
      for (let lx = 0; lx < C; lx++, i++) {
        const k = m[i], kind = surfaces[k];
        if (!kind) continue;
        if (kind === 1) {
          // A buried block can gain a face when its neighbour moves.
          anyClear = true;
          if (m[i + YS] === k && m[i - YS] === k && m[i + 1] === k && m[i - 1] === k && m[i + SX] === k && m[i - SX] === k) continue;
          const liq = LIQUID[k];
          for (let f = 0; f < 6; f++) {
            const j = i + FACE_D[f], q = m[j];
            if (q === k || OPQ[q] || (f === 3 && q === M.VOID)) continue;
            if (liq && f !== 2 && (LIQUID[q] && CLEAR[q])) continue;
            let ao = 0;
            if (liq && f === 2) for (let e = 0; e < 4; e++) { const n = m[i + [1, -1, SX, -SX][e]]; if (OPQ[n] || n === M.ICE) ao |= 1 << e; }
            bc[nc] = lx | (ly << 4); bc[nc + 1] = lz | (f << 4); bc[nc + 2] = k; bc[nc + 3] = s[i]; bc[nc + 4] = ao; bc[nc + 5] = 0; bc[nc + 6] = 0; bc[nc + 7] = 0; nc += 8;
          }
          continue;
        }
        /* Most of the ground is completely buried. Thin stalks and flames
           still have their own shapes even when surrounded by solids. */
        if (OPQ[k] && OPQ[m[i + 1]] && OPQ[m[i - 1]] && OPQ[m[i + SX]] && OPQ[m[i - SX]] && OPQ[m[i + YS]] && OPQ[m[i - YS]]) continue;
        const pos = lx | (ly << 4), sky = y0 + ly >= tops[lz * C + lx] ? 255 : 0;
        if (KINDS[k] === KIND.FIRE || THIN[k]) {
          const shape = KINDS[k] === KIND.FIRE ? 2 : 1;
          for (let f = 0; f < 6; f++) {
            if (f === 3 || (f !== 2 && OPQ[m[i + FACE_D[f]]] && shape === 2)) continue;
            bs[ns] = pos; bs[ns + 1] = lz | (f << 4); bs[ns + 2] = k; bs[ns + 3] = s[i]; bs[ns + 4] = 255; bs[ns + 5] = shape; bs[ns + 6] = sky; bs[ns + 7] = THINW[k]; ns += 8;
          }
          continue;
        }
        for (let f = 0; f < 6; f++) {
          const j = i + FACE_D[f], q = m[j];
          if (OPQ[q] || (f === 3 && q === M.VOID)) continue;
          let ao = 255;
          if (q !== M.VOID) {
            const u = FU[f], v = FV[f];
            const a = OPQ[m[j - u]], b = OPQ[m[j + u]], d = OPQ[m[j - v]], e = OPQ[m[j + v]];
            const c0 = a && d ? 0 : 3 - a - d - OPQ[m[j - u - v]], c1 = b && d ? 0 : 3 - b - d - OPQ[m[j + u - v]];
            const c2 = a && e ? 0 : 3 - a - e - OPQ[m[j - u + v]], c3 = b && e ? 0 : 3 - b - e - OPQ[m[j + u + v]];
            ao = c0 | (c1 << 2) | (c2 << 4) | (c3 << 6);
          }
          bs[ns] = pos; bs[ns + 1] = lz | (f << 4); bs[ns + 2] = k; bs[ns + 3] = s[i]; bs[ns + 4] = ao; bs[ns + 5] = 0; bs[ns + 6] = sky; bs[ns + 7] = 200; ns += 8;
        }
      }
      // A cutaway can temporarily hide glass or water along with the roof.
      if (!anyClear && !this.cut) w.clearRows[row] &= ~bit;
    }
    if (!clearOnly) this.solid[c].fill(bs, ns, this.quad);
    this.clear[c].fill(bc, nc, this.quad);
  }
  faces() { let n = 0; for (const c of this.solid) n += c.n; for (const c of this.clear) n += c.n; return n; }
}
export const DIMS = { W, D, H, CY };
