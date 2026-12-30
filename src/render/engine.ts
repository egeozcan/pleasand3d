/* the picture: shadows, the valley, everything made of boxes, then what you can see through, then the glow and the grade. */
import { LOOKS } from "../sim/looks.ts";
import * as THREE from "three";
import { COMMON, SKY } from "./glsl.ts";
import { Voxels, type Uniforms } from "./voxels.ts";
import { Boxes, Scenery, rgb } from "./boxes.ts";
import { LightBox } from "./light.ts";
import { pixelRatio, type Quality } from "./budget.ts";
import { setHour, type Hour } from "./sky.ts";
import { W, D, H, NCH, World } from "../sim/world.ts";
import { clamp, mulberry } from "../sim/util.ts";

const FS = `in vec3 position; out vec2 uv; void main(){ uv=position.xy*.5+.5; gl_Position=vec4(position.xy,1.,1.); }`;
const SKY_FRAG = /* glsl */ `
${COMMON}
${SKY}
in vec2 uv; uniform mat4 uInvVP; uniform vec3 uEye; out vec4 o;
void main(){
  vec4 q = uInvVP*vec4(uv*2.-1.,1.,1.); vec3 d = normalize(q.xyz/q.w-uEye);
  vec3 c;
  if (d.y > -.05) c = skyAll(d); else c = uMist;
  if (d.y < 0.) {
    /* the rest of the world, a long way down: woods, fields, a river, all in square patches */
    float t0 = (-30.-uEye.y)/d.y; vec2 w = uEye.xz+d.xz*t0; float far = smoothstep(260.,900.,t0), fine = 1.-smoothstep(140.,420.,t0);
    vec2 g = floor(w/5.), G = floor(w/46.+vnoise(w*.011)*1.2); float h = mix(.5,hash2(g),fine), f = fbm(floor(w/5.)*5.*.0072+3.), wood = step(.47+.05*(h-.5),f), fh = hash2(G);
    vec3 field = mix(vec3(.17,.30,.07), mix(vec3(.46,.36,.11), vec3(.25,.36,.09), step(.45,fh)), step(.35,fh)); field *= .9+.2*mix(.5,step(.5,fract((fh>.6?w.x:w.y)/7.)),fine);
    vec3 tree = mix(vec3(.035,.115,.075), vec3(.075,.20,.095), h); tree = mix(tree, vec3(.36,.17,.05)*(.6+.8*h), uAutumn*.8); field = mix(field, vec3(.34,.25,.10), uAutumn*.5);
    vec3 land = mix(field, tree, wood); float rv = abs(fbm(floor(w/4.)*4.*.0046+11.)-.5); land = mix(land, vec3(.52,.47,.30), step(rv,.017)*.8);
    land = mix(land, vec3(.58,.66,.84)*(wood>.5?.62+.3*h:.92), uSnow*.85); land *= skyLight(vec3(0,1,0))*.95+uSunCol*max(0.,uSun.y)*.5;
    /* a lit window here and there, after dark */
    land += vec3(1.5,.8,.25)*step(.9935,hash2(g+7.))*(1.-wood)*uNight*fine*step(max(abs(fract(w.x/5.)-.5),abs(fract(w.y/5.)-.5)),.13);
    land = mix(land, mix(uSkyMid,uSkyLow,.35)*.72, step(rv,.0105));
    land = mix(land, mix(uMist,uSkyLow,.3), .12+far*.78);
    c = mix(c, land, smoothstep(0.,-.05,d.y));
    /* and the mist, in banks, thickest round the foot of the valley */
    float t = (-3.5-uEye.y)/d.y; vec2 p = uEye.xz+d.xz*t;
    float n = fbm(p*.012+uTime*.006), n2 = fbm(p*.035-uTime*.012);
    float k = n*.65+n2*.35;
    vec3 m = mix(mix(uMist, uSkyTop, .42)*.85, mix(mix(uMist, uSkyLow, .6)*1.12, vec3(1.02,1.04,1.08), .55*(1.-uNight)), smoothstep(.30,.68,floor(k*22.)/22.));
    float box = length(max(abs(p-vec2(${W / 2}.,${D / 2}.))-vec2(${W / 2}.,${D / 2}.),0.)), bank = smoothstep(.50,.66,floor(k*26.)/26.);
    c = mix(c, m, smoothstep(0.,-.09,d.y)*max(smoothstep(34.,2.,box)*.96, bank*.8));
  }
  o = vec4(c,1.);
}`;
const DOWN = /* glsl */ `precision highp float; in vec2 uv; uniform sampler2D t; uniform vec2 px; uniform float first; out vec4 o;
vec3 s(vec2 d){ vec3 c = min(texture(t,uv+d*px).rgb, vec3(9.)); if(first>.5){ float l=max(c.r,max(c.g,c.b)); c*=smoothstep(1.5,3.6,l); } return c; }
void main(){ o=vec4((s(vec2(-1,-1))+s(vec2(1,-1))+s(vec2(-1,1))+s(vec2(1,1)))*.1875 + s(vec2(0))*.25,1.); }`;
const UP = /* glsl */ `precision highp float; in vec2 uv; uniform sampler2D t, hi; uniform vec2 px; uniform float k; out vec4 o;
void main(){
  /* Half-texel offsets give the tent filter four bilinear samples. */
  vec2 d=px*.5;
  vec3 c=texture(t,uv+d).rgb+texture(t,uv-d).rgb+texture(t,uv+vec2(d.x,-d.y)).rgb+texture(t,uv+vec2(-d.x,d.y)).rgb;
  o=vec4(c*.25*k+texture(hi,uv).rgb,1.);
}`;
const COPY = /* glsl */ `precision highp float; in vec2 uv; uniform sampler2D t; out vec4 o; void main(){ o=texture(t,uv); }`;
const FINAL = /* glsl */ `precision highp float; in vec2 uv; uniform sampler2D t, b, tDepth; uniform float bloom, uTime, uFade, uTilt, uSmooth; uniform vec2 res; uniform vec3 uTint; out vec4 o;
vec3 aces(vec3 x){ return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.); }
/* Follow high-contrast edges without multisampling the whole scene. */
float lightness(vec2 p){ return dot(texture(t,p).rgb,vec3(.3,.6,.1)); }
vec3 smoothEdge(vec3 c){
  vec2 h=.5/res, d=vec2(h.x,-h.y);
  float a=lightness(uv-h), b=lightness(uv+d), e=lightness(uv-d), f=lightness(uv+h);
  vec2 along=vec2(a+b-e-f, b+f-a-e);
  float k=max(abs(along.x),abs(along.y));
  if(k<.04+.06*(a+b+e+f)) return c;
  vec2 stepUV=along*(.65/k)/res;
  return mix(c, .5*(texture(t,uv+stepUV).rgb+texture(t,uv-stepUV).rgb), .65);
}
void main(){
  vec3 c = texture(t,uv).rgb;
  /* the edges of the picture a little soft, like a model through a lens */
  float ed = smoothstep(.30,.52,abs(uv.y-.5))*uTilt;
  if (uSmooth>.5 && ed<=.01) c=smoothEdge(c);
  if (ed>.01) { vec3 s=c; float w=1.; for(int k=0;k<8;k++){ float a=float(k)*.785; vec2 d=vec2(cos(a),sin(a))*(k%2==0?1.:.55)*ed*3.2*res.y/800.; s+=min(texture(t,uv+d/res).rgb,vec3(6.)); w+=1.; } c=s/w; }
  c += texture(b,uv).rgb*bloom;
  c *= 1.02;
  c = aces(c*.86);
  c = pow(c,vec3(1./2.2));
  float l = dot(c,vec3(.3,.6,.1));
  c = mix(vec3(l),c,1.09);
  c = mix(c, c*c*(3.-2.*c), .20);
  c += (vec3(.05,.015,.075)*(1.-l)*(1.-l))*.55;
  vec2 q = uv-.5; c *= 1.-dot(q,q)*.62;
  c = mix(c, uTint, uFade);
  float n = fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453); c += (n-.5)/255.;
  o = vec4(c,1.);
}`;

export class Engine {
  gl: THREE.WebGLRenderer; cam = new THREE.PerspectiveCamera(36, 1, 1, 1600);
  u: Uniforms; vox: Voxels; light = new LightBox();
  boxes: Boxes; bits: Boxes; far: Scenery; veil: Boxes; private veilM: THREE.Material[]; private veilScene = new THREE.Scene();
  private boxScene = new THREE.Scene(); private farScene = new THREE.Scene(); private boxDepth: THREE.RawShaderMaterial;
  private edge!: THREE.Mesh; private shade!: THREE.Mesh;
  private sun = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 600);
  private shadowAt = -Infinity;
  private shadowFocus = new THREE.Vector3(); private shadowDir = new THREE.Vector3();
  private shadowRT!: THREE.WebGLRenderTarget; private rt0!: THREE.WebGLRenderTarget; private rt1!: THREE.WebGLRenderTarget;
  private mips: THREE.WebGLRenderTarget[] = []; private ups: THREE.WebGLRenderTarget[] = [];
  private fsq: THREE.Mesh; private fsScene = new THREE.Scene(); private fsCam = new THREE.Camera();
  private m: Record<string, THREE.RawShaderMaterial> = {};
  hour: Hour = { night: 0, sunUp: 1 };
  quality: Quality = "medium"; scale = 1; frame = 0; w = 0; h = 0;
  fade = 0; tint = new THREE.Vector3(1, 1, 1);
  constructor(canvas: HTMLCanvasElement) {
    this.gl = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: "low-power", stencil: false, depth: false });
    this.gl.autoClear = false; this.gl.outputColorSpace = THREE.LinearSRGBColorSpace; this.gl.info.autoReset = false;
    const v3 = () => ({ value: new THREE.Vector3() }), f = (v = 0) => ({ value: v });
    this.u = {
      uTime: f(), uNight: f(), uSnow: f(), uAutumn: f(), uWet: f(), uFlash: f(), uFlashOn: f(1), uFlashPos: v3(), uSun: v3(), uFocus: v3(), uPeek: { value: new THREE.Vector4() }, uNear: f(), uRay: v3(), uWant: v3(), uMoon: v3(), uSunCol: v3(), uSkyTop: v3(), uSkyMid: v3(), uSkyLow: v3(), uMist: v3(),
      uLight: { value: this.light.tex }, uShadow: { value: null }, uShadowMat: { value: new THREE.Matrix4() }, uShadowOn: f(1),
      uVP: { value: new THREE.Matrix4() }, uInvVP: { value: new THREE.Matrix4() }, uEye: v3(), tScene: { value: null }, tDepth: { value: null }, uRes: { value: new THREE.Vector2() }, uMirror: f(1),
    };
    this.vox = new Voxels(this.u);
    const bm = Boxes.material(this.u); this.boxDepth = Boxes.depth(this.u);
    this.boxes = new Boxes(bm, 9000); this.bits = new Boxes(bm, 9000); this.far = new Scenery(bm, 9000);
    this.veil = new Boxes(Boxes.veil(this.u, true), 2600); this.veilM = [this.veil.mesh.material as THREE.Material, Boxes.veil(this.u, false)]; this.veilScene.add(this.veil.mesh); this.veilScene.matrixWorldAutoUpdate = false;
    this.boxScene.add(this.boxes.mesh, this.bits.mesh); this.edge = this.boxes.outlined(this.u); this.shade = this.boxes.shaded(this.u); this.farScene.add(this.far.mesh);
    for (const s of [this.vox.solidScene, this.vox.clearScene, this.boxScene, this.farScene, this.fsScene]) s.matrixWorldAutoUpdate = false;
    const tri = new THREE.BufferGeometry(); tri.setAttribute("position", new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    this.fsq = new THREE.Mesh(tri); this.fsq.frustumCulled = false; this.fsScene.add(this.fsq);
    const mk = (fs: string, u: Uniforms, o: THREE.ShaderMaterialParameters = {}) => new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: "precision highp float;\n" + FS, fragmentShader: fs, uniforms: u, depthTest: false, depthWrite: false, ...o });
    this.m.sky = mk(SKY_FRAG, this.u, { depthTest: true });
    this.m.down = mk(DOWN, { t: { value: null }, px: { value: new THREE.Vector2() }, first: f() });
    this.m.up = mk(UP, { t: { value: null }, hi: { value: null }, px: { value: new THREE.Vector2() }, k: f(1) });
    this.m.copy = mk(COPY, { t: { value: null } });
    this.m.final = mk(FINAL, { t: { value: null }, b: { value: null }, tDepth: { value: null }, bloom: f(0.55), uTime: this.u.uTime, uFade: f(), uTilt: f(1), uSmooth: f(), res: { value: new THREE.Vector2() }, uTint: { value: this.tint } });
    this.setQuality(this.quality);
    this.outside();
  }
  setQuality(q: Quality) {
    this.quality = q;
    const s = q === "high" ? 3072 : q === "medium" ? 2048 : 1024;
    this.invalidateShadows();
    this.shadowRT?.dispose();
    const depthTexture = new THREE.DepthTexture(s, s, THREE.UnsignedIntType);
    depthTexture.compareFunction = THREE.LessEqualCompare;
    depthTexture.minFilter = depthTexture.magFilter = THREE.LinearFilter;
    this.shadowRT = new THREE.WebGLRenderTarget(s, s, { depthTexture });
    this.u.uShadow.value = this.shadowRT.depthTexture;
    this.u.uShadowOn.value = q === "low" ? 0.75 : 1;
    this.u.uMirror.value = q === "low" ? 0 : 1;
    this.m.final.uniforms.uTilt.value = q === "low" ? 0 : 1;
    this.m.final.uniforms.uSmooth.value = q === "medium" ? 1 : 0;
    this.w = 0;
  }
  invalidateShadows() { this.shadowAt = -Infinity; }
  resize(w: number, h: number, dpr: number) {
    const k = pixelRatio(this.quality, w, h, dpr);
    const aspect = w / h, fov = w < h ? 50 : 36;
    if (this.cam.aspect !== aspect || this.cam.fov !== fov) {
      this.cam.aspect = aspect; this.cam.fov = fov; this.cam.updateProjectionMatrix();
    }
    const pw = Math.max(2, Math.round(w * k * this.scale)), ph = Math.max(2, Math.round(h * k * this.scale));
    if (pw === this.w && ph === this.h) return;
    this.w = pw; this.h = ph;
    this.gl.setPixelRatio(1); this.gl.setSize(pw, ph, false);
    for (const t of [this.rt0, this.rt1, ...this.mips, ...this.ups]) t?.dispose();
    const o = { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter } as const;
    this.rt0 = new THREE.WebGLRenderTarget(pw, ph, { ...o, samples: this.quality === "high" ? 4 : 0, depthTexture: new THREE.DepthTexture(pw, ph, THREE.UnsignedIntType) });
    this.rt1 = new THREE.WebGLRenderTarget(pw, ph, { ...o });
    this.mips = []; this.ups = [];
    for (let i = 0, a = pw, b = ph; i < 6; i++) { a = Math.max(2, a >> 1); b = Math.max(2, b >> 1); this.mips.push(new THREE.WebGLRenderTarget(a, b, { ...o, depthBuffer: false })); if (i < 5) this.ups.push(new THREE.WebGLRenderTarget(a, b, { ...o, depthBuffer: false })); }
    (this.u.uRes.value as THREE.Vector2).set(pw, ph);
  }
  /* the forest outside the valley, standing in the mist */
  outside(look = 0) {
    const r = mulberry(99 + look), b = this.far, [G, E, K, P] = LOOKS[look].far; b.begin();
    const pine = (x: number, y: number, z: number, s: number) => {
      const t = 0.75 + r() * 0.4, c = [P[0] * t, P[1] * t, P[2] * t];
      b.box(x, y + s * 0.15, z, s * 0.14, s * 0.4, s * 0.14, 0.09, 0.05, 0.05);
      for (let k = 0; k < 5; k++) { const w = s * (0.52 - k * 0.098); b.box(x, y + s * (0.3 + k * 0.17), z, w, s * 0.17, w, c[0] * (1 + k * 0.16), c[1] * (1 + k * 0.16), c[2] * (1 + k * 0.1)); }
    };
    for (let k = 0; k < 64; k++) {
      const a = (k / 64) * 6.283 * 3 + r() * 0.3, edge = Math.min(W / Math.abs(Math.cos(a)), D / Math.abs(Math.sin(a))) / 2;
      const d = edge + 41 + (k / 64) * 330 + r() * 26, x = W / 2 + Math.cos(a) * d, z = D / 2 + Math.sin(a) * d, R = 15 + r() * 22, top = 1 + r() * 8;
      /* steps and ledges, like the valley's own: a heap of columns, highest somewhere near the middle, with bands in the rock */
      const n0 = d - edge < 190 ? 5 : 3, cw = (R * 1.25) / n0, ox = (r() - 0.5) * 1.2, oz = (r() - 0.5) * 1.2, hs: number[][] = [];
      for (let q = 0; q < n0; q++) for (let p = 0; p < n0; p++) {
        const u = p - (n0 - 1) / 2, w = q - (n0 - 1) / 2, e = Math.hypot(u, w); if (e > n0 * 0.56) continue; const y = Math.round(top + 2.5 - Math.pow(Math.hypot(u - ox, w - oz), 1.7) * (n0 > 3 ? 1.5 : 3) + r() * 2.4), X = x + u * cw, Z = z + w * cw, t = 0.88 + r() * 0.24, deep = 13 + r() * 9; hs.push([X, y, Z]);
        b.box(X, y - 0.7, Z, cw, 1.4, cw, G[0] * t, G[1] * t, G[2] * t); b.box(X, y - 2.4, Z, cw * 0.98, 2.2, cw * 0.98, E[0] * t, E[1] * t, E[2] * t); b.box(X, y - 3.4 - deep / 2, Z, cw * 0.96, deep, cw * 0.96, K[0] * t, K[1] * t, K[2] * t); b.box(X, y - 21 - deep / 2, Z, cw * 0.84, 36 - deep, cw * 0.84, K[0] * 0.75 * t, K[1] * 0.75 * t, K[2] * 0.8 * t);
      }
      const n = look === 1 ? r() * 3 : 7 + r() * 9; for (let q = 0; q < n; q++) { const c = hs[Math.floor(r() * hs.length)]; pine(c[0] + (r() - 0.5) * cw * 0.7, c[1], c[2] + (r() - 0.5) * cw * 0.7, 9 + r() * 10); }
      b.group();
    }
    /* neighbours: a few of the nearer hills have a house or two on them, with the light on. somebody else has a hand in the sky */
    const nb: [number, number, number][] = [[-62, D * 0.3, 0], [W + 61, D * 0.8, 1], [W * 0.65, -70, 2], [W * 0.3, D + 80, 3], [W + 88, -20, 4], [-88, D + 16, 5]];
    for (const [x, z, k] of nb) {
      const top = 4 + (k % 3) * 2; for (let q = 0; q < 7; q++) b.box(x + (r() - 0.5) * 5, top - 3 - q * 5, z + (r() - 0.5) * 5, 34 - q * 3, 6, 30 - q * 2.6, 0.2 - q * 0.02, 0.16 - q * 0.015, 0.2);
      b.box(x, top + 0.4, z, 34, 1.4, 30, G[0] * 1.2, G[1] * 1.2, G[2] * 1.1); b.box(x + 3, top + 1, z - 2, 24, 1, 20, G[0] * 1.45, G[1] * 1.4, G[2] * 1.2);
      for (let q = 0; q < 2 + (k % 2); q++) { const X = x - 8 + q * 9, Z = z + (r() - 0.5) * 12, Y = top + 1; b.box(X, Y + 3, Z, 6.4, 6, 6, 0.74, 0.66, 0.54); for (let j = 0; j < 4; j++) b.box(X, Y + 6.6 + j * 1.05, Z, 7.6, 1.1, 7.6 - j * 2.1, 0.62, 0.42 - (k % 3) * 0.12, 0.13); b.box(X - 0.4, Y + 3.2, Z + 3.05, 1.6, 1.6, 0.1, 1, 0.72, 0.3, 1.9); b.box(X + 3.25, Y + 3.2, Z, 0.1, 1.6, 1.6, 1, 0.72, 0.3, 1.9); b.box(X - 3.25, Y + 3.2, Z, 0.1, 1.6, 1.6, 1, 0.72, 0.3, 1.9); b.box(X, Y + 3.2, Z - 3.05, 1.6, 1.6, 0.1, 1, 0.72, 0.3, 1.9); b.box(X + 2, Y + 10, Z, 1.2, 4, 1.2, 0.4, 0.34, 0.42); }
      if (k === 2) { /* and one of them has a castle, of course */ for (const [a, c] of [[-9, -9], [9, -9], [-9, 9], [9, 9]]) { b.box(x + a, top + 9, z + c, 5, 18, 5, 0.42, 0.38, 0.48); b.box(x + a, top + 18.6, z + c, 6, 1.6, 6, 0.36, 0.32, 0.42); for (let j = 0; j < 5; j++) b.box(x + a, top + 20 + j * 1.6, z + c, 5.4 - j * 1.1, 1.7, 5.4 - j * 1.1, 0.5, 0.12, 0.14); } b.box(x, top + 5, z, 17, 10, 17, 0.38, 0.34, 0.44); b.box(x, top + 10, z, 8, 22, 8, 0.44, 0.4, 0.5); for (let j = 0; j < 6; j++) b.box(x, top + 22 + j * 1.8, z, 9 - j * 1.5, 1.9, 9 - j * 1.5, 0.5, 0.12, 0.14); }
      for (let q = 0; q < 7; q++) { const a = r() * 6.28; pine(x + Math.cos(a) * 14, top + 0.6, z + Math.sin(a) * 12, 9 + r() * 8); }
      b.group();
    }
    b.end();
  }
  private pass(mat: THREE.RawShaderMaterial, to: THREE.WebGLRenderTarget | null) {
    this.fsq.material = mat; this.gl.setRenderTarget(to); this.gl.render(this.fsScene, this.fsCam);
  }
  /* mesh what has changed, a few milliseconds' worth, nearest the middle of the view first */
  remesh(w: World, focus: THREE.Vector3, ms: number) {
    const t0 = performance.now(), list: number[] = [];
    for (let c = 0; c < NCH; c++) if (w.dirty[c]) list.push(c);
    if (!list.length) return;
    if (list.length > 6) { const o = this.vox.origins, d = (c: number) => (o[c].x + 8 - focus.x) ** 2 + (o[c].z + 8 - focus.z) ** 2 - w.dirty[c] * 900; list.sort((a, b) => d(a) - d(b)); }
    let done = 0;
    this.vox.withoutLids(w, () => {
      for (const c of list) {
        this.vox.mesh(w, c); w.dirty[c] = 0; done++;
        if (performance.now() - t0 > ms) break;
      }
    });
    for (let k = 0; k < done; k++) {
      const c = list[k];
      if (w.solidDirty[c]) { this.light.scan(w, c); w.solidDirty[c] = 0; }
    }
    /* (whoever had to wait goes nearer the front next time) */
    for (const c of list) if (w.dirty[c] && w.dirty[c] < 200) w.dirty[c]++;
  }
  render(time: number, hour: number, gloom: number, winter: number) {
    const { gl, u, cam } = this; this.frame++;
    gl.info.reset();
    u.uTime.value = time % 3600;
    this.hour = setHour(hour, u, gloom, winter);
    for (let k = 0; k < (this.quality === "low" ? 1 : 2); k++) this.light.spread();
    this.light.upload();
    this.boxes.end(); this.veil.end(); this.bits.end();
    /* Reuse the sun's picture and its matching projection between updates.
       A map jump, a large zoom or a change of sun must take effect at once. */
    const s = this.sun, dir = u.uSun.value as THREE.Vector3, focus = u.uFocus.value as THREE.Vector3;
    const depth = Math.hypot(W, D, H), R = Math.min(depth / 2 + 8, 57 + cam.position.distanceTo(focus) * Math.max(0.52, cam.aspect * 0.34));
    const shadowRate = this.quality === "high" ? 30 : this.quality === "medium" ? 12 : 8;
    if (time - this.shadowAt + 0.001 >= 1 / shadowRate || focus.distanceToSquared(this.shadowFocus) > 16 ** 2 ||
        Math.abs(R - s.right) > R * 0.1 || dir.dot(this.shadowDir) < 0.999) {
      this.shadowAt = time; this.shadowFocus.copy(focus); this.shadowDir.copy(dir);
      const x = clamp(focus.x, Math.min(W / 2, R * 0.65), Math.max(W / 2, W - R * 0.65));
      const z = clamp(focus.z, Math.min(D / 2, R * 0.65), Math.max(D / 2, D - R * 0.65));
      s.left = s.bottom = -R; s.right = s.top = R; s.near = 1; s.far = depth * 2;
      s.position.set(x, 24, z).addScaledVector(dir, depth); s.up.set(0, 1, 0); s.lookAt(x, 24, z); s.updateProjectionMatrix(); s.updateMatrixWorld();
      const m = (u.uShadowMat.value as THREE.Matrix4).multiplyMatrices(s.projectionMatrix, s.matrixWorldInverse);
      (u.uVP.value as THREE.Matrix4).copy(m);
      const keep = u.uShadow.value; u.uShadow.value = null;
      this.vox.cull(m);
      gl.setRenderTarget(this.shadowRT); gl.clear(false, true, false);
      this.vox.solidScene.overrideMaterial = this.vox.matDepth; gl.render(this.vox.solidScene, s); this.vox.solidScene.overrideMaterial = null;
      this.boxScene.overrideMaterial = this.boxDepth; gl.render(this.boxScene, s); this.boxScene.overrideMaterial = null;
      u.uShadow.value = keep;
    }
    cam.updateMatrixWorld();
    const vp = (u.uVP.value as THREE.Matrix4).multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    (u.uInvVP.value as THREE.Matrix4).copy(vp).invert();
    (u.uEye.value as THREE.Vector3).setFromMatrixPosition(cam.matrixWorld);
    this.far.cull(this.vox.cull(vp));
    const transparent = this.vox.order(u.uEye.value as THREE.Vector3);
    gl.setRenderTarget(this.rt0); gl.clear();
    gl.render(this.vox.solidScene, cam);
    if (this.far.n) gl.render(this.farScene, cam);
    /* The sky triangle is at the far plane. Let the depth test reject
       pixels already covered by land before running the cloud shader. */
    this.pass(this.m.sky, this.rt0);
    if (this.edge.visible && ((u.uRay.value as THREE.Vector3).lengthSq() || (u.uWant.value as THREE.Vector3).x !== -99)) {
      this.boxes.shadeAt(u.uNight.value as number); gl.render(this.shade, cam);
    }
    gl.render(this.boxScene, cam); if (this.edge.visible) gl.render(this.edge, cam);
    /* what you can see through, over a copy */
    const scene = transparent || this.veil.n ? this.rt1 : this.rt0;
    if (scene === this.rt1) {
      this.m.copy.uniforms.t.value = this.rt0.texture;
      gl.setRenderTarget(this.rt1); gl.clear(false, true, false);
      this.pass(this.m.copy, this.rt1);
      u.tScene.value = this.rt0.texture; u.tDepth.value = this.rt0.depthTexture;
      if (transparent) gl.render(this.vox.clearScene, cam);
      if (this.veil.n) for (const m of this.veilM) { this.veil.mesh.material = m; gl.render(this.veilScene, cam); }
      u.tScene.value = null; u.tDepth.value = null;
    }
    /* the glow */
    const { down, up, final } = this.m; let src = scene;
    this.mips.forEach((t, i) => { down.uniforms.t.value = src.texture; (down.uniforms.px.value as THREE.Vector2).set(1 / src.width, 1 / src.height); down.uniforms.first.value = i === 0 ? 1 : 0; this.pass(down, t); src = t; });
    for (let i = this.ups.length - 1; i >= 0; i--) { up.uniforms.t.value = src.texture; up.uniforms.hi.value = this.mips[i].texture; (up.uniforms.px.value as THREE.Vector2).set(1 / src.width, 1 / src.height); up.uniforms.k.value = 0.86; this.pass(up, this.ups[i]); src = this.ups[i]; }
    final.uniforms.t.value = scene.texture; final.uniforms.b.value = src.texture; (final.uniforms.res.value as THREE.Vector2).set(this.w, this.h);
    final.uniforms.bloom.value = 0.22; final.uniforms.uFade.value = clamp(this.fade, 0, 1);
    this.pass(final, null);
  }
}
export { rgb, H };
