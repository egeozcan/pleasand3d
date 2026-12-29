/* the shared half of every shader: the time of day, the shadow of the sun, and the box of light. */
import { W, D, H } from "../sim/world.ts";

export const COMMON = /* glsl */ `
precision highp float;
precision highp sampler3D;
uniform float uTime, uNight, uSnow, uAutumn, uWet, uFlash, uFlashOn;
uniform vec3 uSun, uSunCol, uSkyTop, uSkyMid, uSkyLow, uMist, uFlashPos;
uniform sampler3D uLight;
uniform sampler2D uShadow;
uniform mat4 uShadowMat;
uniform float uShadowOn;
uniform vec3 uFocus;
const vec3 BOX = vec3(${W}.0, ${H}.0, ${D}.0);
float hash1(float n){ return fract(sin(n)*43758.5453); }
float hash3(vec3 p){ p = fract(p*vec3(.1031,.1030,.0973)); p += dot(p, p.yxz+33.33); return fract((p.x+p.y)*p.z); }
float hash2(vec2 p){ vec3 q = fract(vec3(p.xyx)*.1031); q += dot(q, q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float vnoise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(hash2(i),hash2(i+vec2(1,0)),f.x), mix(hash2(i+vec2(0,1)),hash2(i+vec2(1,1)),f.x), f.y); }
float fbm(vec2 p){ float a=0., g=.5; for(int i=0;i<4;i++){ a+=vnoise(p)*g; p=p*2.03+17.; g*=.5; } return a; }

float shadowAt(vec3 p, vec3 n){
  if (uShadowOn < .5) return 1.;
  vec4 s = uShadowMat * vec4(p + n*.22, 1.);
  vec3 c = s.xyz*.5+.5;
  if (c.x<0.||c.y<0.||c.x>1.||c.y>1.||c.z>1.) return 1.;
  vec2 px = 1./vec2(textureSize(uShadow,0));
  if (uShadowOn < .9) { vec2 q = c.xy/px-.5, f = fract(q), b = (floor(q)+.5)*px; float z = c.z-.0005;
    return mix(mix(step(z,texture(uShadow,b).r), step(z,texture(uShadow,b+vec2(px.x,0.)).r), f.x), mix(step(z,texture(uShadow,b+vec2(0.,px.y)).r), step(z,texture(uShadow,b+px).r), f.x), f.y); }
  float a = 0.;
  for (int y=-1;y<=1;y++) for(int x=-1;x<=1;x++) a += step(c.z-.0004, texture(uShadow, c.xy+vec2(x,y)*px*1.25).r);
  return a/9.;
}
/* rgb: what glows nearby. a: how much sky is overhead */
vec4 glowAt(vec3 p, vec3 n){
  vec3 q = (p + n*2.2)/BOX;
  return texture(uLight, vec3(q.x, q.z, q.y));
}
vec3 skyLight(vec3 n){
  float u = n.y*.5+.5;
  vec3 low = mix(uSkyLow, uMist, .5)*.55;
  vec3 c = mix(low, mix(uSkyMid,uSkyTop,.55), u);
  return mix(c, vec3(dot(c,vec3(.35,.45,.2))), .28);
}
vec3 lit(vec3 albedo, vec3 p, vec3 n, float ao, float wrap){
  vec4 g = glowAt(p, n);
  float edge = step(-.5,p.x)*step(p.x,BOX.x+.5)*step(-.5,p.z)*step(p.z,BOX.z+.5);
  float sky = mix(1., clamp(g.a*1.15+.08,0.,1.), edge);
  float d = clamp((dot(n,uSun)+wrap)/(1.+wrap),0.,1.);
  float sh = d>0. ? shadowAt(p,n) : 0.;
  vec3 l = uSunCol*d*sh*.62 + skyLight(n)*sky*mix(ao,1.,.08)*mix(vec3(1.),vec3(1.2,1.12,.92),uNight)*(.76+.86*uNight)*mix(1., .66+.56*max(n.y,0.)+.26*abs(n.x), uNight) + mix(vec3(.012,.011,.024),vec3(.05,.052,.07),uNight);
  /* a great deal of light is still only light: past a point it stops getting brighter, so that what it falls on can be seen */
  l += g.rgb/(1.+.42*max(g.r,max(g.g,g.b)))*(.35+.65*ao)*1.3*edge;
  l += vec3(1.,.96,.85)*uFlash*exp(-distance(p,uFlashPos)*.02)*uFlashOn*(.4+.6*ao);
  return albedo*l;
}
/* what the mist looks like from above */
vec3 mistLit(){ return mix(mix(uMist, uSkyLow, .6)*1.08, vec3(1.02,1.04,1.08), .42*(1.-uNight)); }
/* the far end of everything goes into the mist */
vec3 haze(vec3 c, vec3 p, vec3 eye){
  float out_ = step(5., length(max(abs(p.xz-BOX.xz*.5)-BOX.xz*.5,0.))), low = mix(smoothstep(9., -3., p.y), smoothstep(-2., -34., p.y)*.8, out_);
  float far = 1.-exp(-max(0.,distance(p,eye)-max(190.,distance(uFocus,eye)+68.))*.0035);
  return mix(mix(c, uMist, clamp(far*.8,0.,1.)), mistLit(), low*low*.95);
}
`;

/* the sky, as a colour for every direction: used behind everything, and again in the water */
export const SKY = /* glsl */ `
uniform vec3 uMoon;
float ridge(float a, float s, float f){
  float h=0., g=.5, q=a*f; for(int i=0;i<4;i++){ float n = vnoise(vec2(q, s)); h += g*(1.-abs(n*2.-1.)); q*=2.07; g*=.5; } return h;
}
vec3 skyBase(vec3 d){
  float y = d.y;
  vec3 c = mix(uSkyLow, uSkyMid, smoothstep(-.02,.17,y));
  c = mix(c, uSkyTop, smoothstep(.12,.62,y));
  float s = max(0.,dot(d, uSun));
  float day = 1.-uNight;
  c += uSunCol*(pow(s,6.)*.055 + pow(s,40.)*.12)*day;
  return c;
}
vec3 clouds(vec3 c, vec3 d){
  if (d.y < .015) return c;
  vec2 p = d.xz/(d.y+.16);
  /* long flat streaks of cloud, in steps, as the old valley had them */
  float n = fbm(vec2(p.x*.9+uTime*.004, p.y*2.6)*1.1);
  float k = smoothstep(.54,.60,n)*.55 + smoothstep(.62,.66,n)*.45;
  float under = smoothstep(.54,.74,n);
  vec3 cl = mix(mix(uSkyLow, vec3(1.), .25)*1.15, uSkyMid*.9, under);
  return mix(c, cl, k*smoothstep(.015,.09,d.y)*smoothstep(.75,.2,d.y)*.75);
}
vec3 skyAll(vec3 d){
  vec3 c = skyBase(d);
  /* stars */
  if (uNight > .02 && d.y > .02) {
    vec2 g = vec2(atan(d.z,d.x)*60., asin(d.y)*68.), i=floor(g), f=fract(g)-.5;
    float h = hash2(i);
    float tw = .6+.4*sin(uTime*2.+h*90.);
    float big = step(.9965,h), dotm = step(max(abs(f.x),abs(f.y)), big>.5?.24:.13);
    float cr = big*step(min(abs(f.x),abs(f.y)),.07)*step(max(abs(f.x),abs(f.y)),.46);
    c += vec3(1.,.95,.85)*max(dotm,cr)*step(.965,h)*tw*uNight*smoothstep(.02,.25,d.y)*1.3;
  }
  /* the sun, and the moon in big square pixels */
  float s = dot(d,uSun);
  c += uSunCol*smoothstep(.9988,.9992,s)*2.2*(1.-uNight);
  vec3 mr = normalize(cross(vec3(0,1,0),uMoon)), mu = cross(uMoon,mr);
  vec2 m = vec2(dot(d,mr),dot(d,mu))/.058; m = (floor(m*11.)+.5)/11.;
  if (dot(d,uMoon)>0.) {
    float r = length(m);
    float cr = step(length(m-vec2(-.3,.25)),.26)+step(length(m-vec2(.35,-.2)),.2)+step(length(m-vec2(-.1,-.5)),.16)+step(length(m-vec2(.3,.45)),.14);
    vec3 mc = mix(vec3(1.25,1.12,.78), vec3(.95,.76,.5), min(1.,cr)*.75);
    c = mix(c, mc*1.25, step(r,1.)*uNight);
    c += vec3(.9,.75,.45)*uNight*.22*exp(-max(0.,length(vec2(dot(d,mr),dot(d,mu))/.058)-1.)*1.3);
  }
  c = clouds(c,d);
  /* four ranges of mountains, each bluer and nearer than the last */
  float a = atan(d.z,d.x);
  float st = 420.;
  float aq = floor(a*st/3.14159)/st*3.14159;
  for (int k=0;k<4;k++){
    float fk = float(k);
    float h = ridge(aq+9.+fk*3.1, fk*7.3+2., 2.1+fk*.9);
    float top = (.175-fk*.038)*(h*1.25) - .012 - fk*.012;
    top = floor(top*300.)/300.;
    if (d.y < top) {
      vec3 near = mix(uSkyTop*.75, uMist*.55, .35);
      vec3 mc = mix(mix(uSkyLow,uSkyMid,.65), near, .3+fk*.2);
      /* light on the side of each peak that faces it, snow on the top of the far ones */
      float sl = ridge(aq+9.+fk*3.1+.012, fk*7.3+2., 2.1+fk*.9)-h;
      float face = step(0., sl*sign(uSun.x*-sin(a)+uSun.z*cos(a)));
      mc *= .86+.26*face;
      if (k<2) mc = mix(mc, mix(uSkyLow,vec3(1.),.45)*(.8+.35*face), step(top-.022-hash1(aq*91.)*.018, d.y)*step(.09-fk*.02,top)*.75);
      mc = mix(mc, uMist, smoothstep(top, -.05, d.y)*.75);
      c = mc;
    }
  }
  return c;
}
`;
