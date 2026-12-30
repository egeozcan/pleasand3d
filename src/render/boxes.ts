/* everything that is not a voxel is made of boxes: folk, ducks, sparks, smoke, the wood pile, the forest outside. */
import * as THREE from "three";
import { COMMON } from "./glsl.ts";
import type { Uniforms } from "./voxels.ts";

const VERT = /* glsl */ `
precision highp float;
in vec3 position; in vec3 normal;
in vec4 m0; in vec4 m1; in vec4 m2; in vec4 col;
uniform mat4 uVP;
out vec3 vP; out vec3 vN; flat out vec4 vCol; out vec3 vL;
void main(){
  vec4 p = vec4(position,1.);
  vP = vec3(dot(m0,p),dot(m1,p),dot(m2,p));
  vec3 s = vec3(length(vec3(m0.x,m1.x,m2.x)),length(vec3(m0.y,m1.y,m2.y)),length(vec3(m0.z,m1.z,m2.z)));
  vec3 n = normal/max(s,vec3(1e-4)); n = vec3(dot(m0.xyz,n/s*1.),dot(m1.xyz,n/s*1.),dot(m2.xyz,n/s*1.));
  vN = normalize(n + vec3(0.,1e-5,0.)); vCol = col; vL = position;
  gl_Position = uVP*vec4(vP,1.);
}`;
/* col.a: 0..1 how solid (dithered); above 1, how much of its own light it gives (a-1); below 0, a ghostly outline */
const FRAG = /* glsl */ `
${COMMON}
in vec3 vP; in vec3 vN; flat in vec4 vCol; in vec3 vL;
uniform vec3 uEye;
out vec4 o;
void main(){
  float a = vCol.a;
  if (a < 0.) {
    vec3 q = abs(vL)*2.; float e = step(.86, max(min(q.x,q.y),max(min(q.y,q.z),min(q.x,q.z))));
    float st = mod(floor(gl_FragCoord.x)+floor(gl_FragCoord.y),2.);
    if (e<.5 && st<.5) discard;
    o = vec4(vCol.rgb*(e>.5?1.4:.6)*(-a),1.); return;
  }
  if (a < 1.) { vec2 g = mod(floor(gl_FragCoord.xy),4.); float d = fract(dot(g,vec2(.5,.25))+dot(floor(g*.5),vec2(.125,.0625))+.03); if (d>a) discard; }
  /* (the neighbours step aside when the eye goes through them) */
  float next = length(max(abs(vP.xz-BOX.xz*.5)-BOX.xz*.5,0.)); if (next > 5.) { vec2 g = mod(floor(gl_FragCoord.xy),4.); float d = fract(dot(g,vec2(.5,.25))+dot(floor(g*.5),vec2(.125,.0625))+.03); if (d > smoothstep(34.,80.,distance(vP,uEye))) discard; }
  /* (it snows on the neighbours, too) */
  vec3 k_ = vCol.rgb; if (uSnow > 0. && vN.y > .5 && next > 5.) k_ = mix(k_, vec3(.56,.64,.82), uSnow*.85);
  vec3 c = lit(k_, vP, vN, .8+.2*smoothstep(-.5,.5,vL.y), .12) + vCol.rgb*max(0.,a-1.);
  o = vec4(haze(c,vP,uEye),1.);
}`;

/* a dark line round everybody who is alive, so that they can be told from the flowers: the same boxes again, a little bigger, and only their far sides */
const EDGE_V = /* glsl */ `
precision highp float;
in vec3 position; in vec4 m0; in vec4 m1; in vec4 m2; in vec4 col; uniform mat4 uVP; uniform vec3 uEye;
void main(){
  vec3 X = vec3(m0.x,m1.x,m2.x), Y = vec3(m0.y,m1.y,m2.y), Z = vec3(m0.z,m1.z,m2.z), s = vec3(length(X),length(Y),length(Z));
  vec3 q = position*2.; vec4 p = vec4(position,1.); vec3 P = vec3(dot(m0,p),dot(m1,p),dot(m2,p));
  if (min(s.x,min(s.y,s.z)) < .2 || col.a > 1.6) { gl_Position = vec4(2.,2.,2.,1.); return; }
  float d = distance(P,uEye), th = clamp(d*.0016, .05, .2);
  P += (X/s.x*q.x+Y/s.y*q.y+Z/s.z*q.z)*th;
  gl_Position = uVP*vec4(P,1.);
}`;
export class Boxes {
  /* somebody behind a house is still somebody, if that is where you are pointing: drawn before the boxes themselves, and only where something is in front of them */
  shade: THREE.Mesh | null = null;
  shaded(shared: Uniforms) {
    this.shade = new THREE.Mesh(this.edge!.geometry, new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: EDGE_V.replace("uniform vec3 uEye;", "uniform vec3 uEye, uRay, uWant;").replace("P += (X", "vec3 C = vec3(m0.w,m1.w,m2.w)-uEye; if (dot(C,C) < 900. || (length(cross(C,uRay)) > 8. || dot(uRay,uRay) < .5) && distance(C+uEye,uWant) > 4.) { gl_Position = vec4(2.,2.,2.,1.); return; } P += (X"), depthFunc: THREE.GreaterDepth, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.MinEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, fragmentShader: `precision highp float; uniform float uNight; out vec4 o; void main(){ /* (the darker of the two by day, the lighter of the two by night: a shadow that never adds up, however many arms are in the way) */ o = vec4(mix(vec3(.24,.17,.26),vec3(.16,.19,.34),step(.5,uNight)),1.); }`, uniforms: { ...shared } })); this.shade.frustumCulled = false; return this.shade;
  }
  shadeAt(night: number) { (this.shade!.material as THREE.RawShaderMaterial).blendEquation = night >= 0.5 ? THREE.MaxEquation : THREE.MinEquation; }
  /* how many of them, from the first, are somebody */
  alive = 0; edge: THREE.Mesh | null = null;
  outlined(shared: Uniforms) {
    const g = new THREE.InstancedBufferGeometry(); g.index = this.geo.index; for (const k of ["position", "m0", "m1", "m2", "col"]) g.setAttribute(k, this.geo.getAttribute(k));
    this.edge = new THREE.Mesh(g, new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: EDGE_V, side: THREE.BackSide, fragmentShader: `precision highp float; uniform float uNight; out vec4 o; void main(){ o = vec4(vec3(.055,.028,.075)*(1.-.5*uNight),1.); }`, uniforms: { ...shared } })); this.edge.frustumCulled = false; return this.edge;
  }
  n = 0; mesh: THREE.Mesh; geo = new THREE.InstancedBufferGeometry();
  protected buf: Float32Array; private ib: THREE.InstancedInterleavedBuffer;
  cap: number;
  static material(shared: Uniforms) {
    return new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VERT, fragmentShader: FRAG, uniforms: { ...shared } });
  }
  /* boxes you can see through: only the nearest side of the whole lot, laid over the picture once. col.a is how much of it there is; from 2 up it shines as well */
  static veil(shared: Uniforms, first: boolean) {
    const head = FRAG.replace("uniform vec3 uEye;", "uniform vec3 uEye; uniform highp sampler2D tDepth;").replace("float a = vCol.a;", "if (gl_FragCoord.z > texelFetch(tDepth,ivec2(gl_FragCoord.xy),0).r) discard; float a = vCol.a, own = 0.; if (a >= 2.) { a -= 2.; own = .55; }"), cut = head.indexOf("  if (a < 0.)");
    return new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VERT, uniforms: { ...shared }, fragmentShader: head.slice(0, cut) + (first ? "  o = vec4(0.);\n}" : "  o = vec4(haze(lit(vCol.rgb,vP,vN,.9,.2)+vCol.rgb*own*(.55+.9*max(vN.y,0.)+.35*vN.x+.2*vN.z+.35*vL.y),vP,uEye),a);\n}"), colorWrite: !first, depthWrite: first, transparent: !first, depthFunc: THREE.LessEqualDepth });
  }
  static depth(shared: Uniforms) {
    return new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VERT, side: THREE.DoubleSide, colorWrite: false,
      fragmentShader: `precision highp float; flat in vec4 vCol; out vec4 o; void main(){ if (vCol.a<.55) discard; o=vec4(1.); }`, uniforms: { ...shared } });
  }
  constructor(mat: THREE.Material, cap: number) {
    this.cap = cap;
    const b = new THREE.BoxGeometry(1, 1, 1);
    this.geo.index = b.index; this.geo.setAttribute("position", b.getAttribute("position")); this.geo.setAttribute("normal", b.getAttribute("normal"));
    this.buf = new Float32Array(cap * 16);
    this.ib = new THREE.InstancedInterleavedBuffer(this.buf, 16, 1); this.ib.setUsage(THREE.DynamicDrawUsage);
    ["m0", "m1", "m2", "col"].forEach((k, i) => this.geo.setAttribute(k, new THREE.InterleavedBufferAttribute(this.ib, 4, i * 4)));
    this.mesh = new THREE.Mesh(this.geo, mat); this.mesh.frustumCulled = false;
  }
  begin() { this.n = 0; }
  end() {
    if (this.edge) { (this.edge.geometry as THREE.InstancedBufferGeometry).instanceCount = this.alive; this.edge.visible = this.alive > 0; } this.geo.instanceCount = this.n; this.mesh.visible = this.n > 0;
    this.ib.clearUpdateRanges(); this.ib.addUpdateRange(0, this.n * 16); this.ib.needsUpdate = true;
  }
  /* centre, size, colour */
  box(x: number, y: number, z: number, sx: number, sy: number, sz: number, r: number, g: number, b: number, a = 1) {
    if (this.n >= this.cap) return;
    const o = this.n++ * 16, u = this.buf;
    u[o] = sx; u[o + 1] = 0; u[o + 2] = 0; u[o + 3] = x; u[o + 4] = 0; u[o + 5] = sy; u[o + 6] = 0; u[o + 7] = y;
    u[o + 8] = 0; u[o + 9] = 0; u[o + 10] = sz; u[o + 11] = z; u[o + 12] = r; u[o + 13] = g; u[o + 14] = b; u[o + 15] = a;
  }
  /* a box in somebody's own frame: e is a 4x4 (column major), then a centre, a size, a turn about x at a pivot */
  part(e: ArrayLike<number>, x: number, y: number, z: number, sx: number, sy: number, sz: number, c: ArrayLike<number>, a = 1, rx = 0, py = 0, pz = 0, rz = 0, px = 0) {
    if (this.n >= this.cap) return;
    const o = this.n++ * 16, u = this.buf;
    /* local = T(pivot) Rz Rx T(-pivot) T(centre) S */
    const cx = Math.cos(rx), snx = Math.sin(rx), cz = Math.cos(rz), snz = Math.sin(rz);
    const r00 = cz, r01 = -snz * cx, r02 = snz * snx, r10 = snz, r11 = cz * cx, r12 = -cz * snx, r20 = 0, r21 = snx, r22 = cx;
    const lx = x - px, ly = y - py, lz = z - pz;
    const tx = r00 * lx + r01 * ly + r02 * lz + px, ty = r10 * lx + r11 * ly + r12 * lz + py, tz = r20 * lx + r21 * ly + r22 * lz + pz;
    for (let k = 0; k < 3; k++) {
      const a0 = e[k], a1 = e[4 + k], a2 = e[8 + k], q = o + k * 4;
      u[q] = (a0 * r00 + a1 * r10 + a2 * r20) * sx; u[q + 1] = (a0 * r01 + a1 * r11 + a2 * r21) * sy; u[q + 2] = (a0 * r02 + a1 * r12 + a2 * r22) * sz;
      u[q + 3] = a0 * tx + a1 * ty + a2 * tz + e[12 + k];
    }
    u[o + 12] = c[0]; u[o + 13] = c[1]; u[o + 14] = c[2]; u[o + 15] = a;
  }
}

/* The islands outside the valley never move. Keep all visible islands in
   one draw call, repacking only as one enters or leaves the view. */
export class Scenery extends Boxes {
  private groups: { bounds: THREE.Box3; data: Float32Array; visible: boolean }[] = [];
  private start = 0;
  begin() { super.begin(); this.groups.length = this.start = 0; }
  group() {
    if (this.start === this.n) return;
    const data = this.buf.slice(this.start * 16, this.n * 16);
    this.start = this.n;
    const bounds = new THREE.Box3(), p = new THREE.Vector3();
    /* Scenery consists entirely of axis-aligned box() calls. */
    for (let i = 0; i < data.length; i += 16) {
      const x = data[i + 3], y = data[i + 7], z = data[i + 11];
      const dx = data[i] / 2, dy = data[i + 5] / 2, dz = data[i + 10] / 2;
      bounds.expandByPoint(p.set(x - dx, y - dy, z - dz));
      bounds.expandByPoint(p.set(x + dx, y + dy, z + dz));
    }
    this.groups.push({ bounds, data, visible: true });
  }
  cull(view: THREE.Frustum) {
    let changed = false;
    for (const g of this.groups) {
      const visible = view.intersectsBox(g.bounds);
      if (g.visible !== visible) { changed = true; g.visible = visible; }
    }
    if (!changed) return;
    this.n = 0;
    for (const g of this.groups) if (g.visible) {
      this.buf.set(g.data, this.n * 16);
      this.n += g.data.length / 16;
    }
    this.end();
  }
}

const cache = new Map<string, Float32Array>(), tmp = new THREE.Color();
/* "#rrggbb" as linear light, remembered */
export function rgb(h: string): Float32Array {
  let c = cache.get(h);
  if (!c) { tmp.set(h); c = new Float32Array([tmp.r, tmp.g, tmp.b]); cache.set(h, c); }
  return c;
}
