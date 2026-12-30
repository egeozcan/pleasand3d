/* the hand, and the eye above it: turning and moving the view, finding what is under the pointer, and using the tools. */
import * as THREE from "three";
import { at, D, H, W, YS, SX } from "../sim/world.ts";
import { BURN, DEF, FLOOR, KIND, KINDS, LIQUID, M, SOFT, TOUGH, tiled, plastered } from "../sim/mats.ts";
import { of as planOf, turn as turnPlan, type SiteKind } from "../game/plans.ts";
import type { Fit } from "../game/valley.ts";
import type { Cloud, Duck, Folk, Goat, Meteor, Site, Valley } from "../game/valley.ts";
import type { Body } from "../game/body.ts";
import { burst, type Ball } from "../game/extras.ts";
import type { Wishes } from "../game/wishes.ts";
import type { Boxes } from "../render/boxes.ts";
import { rgb } from "../render/boxes.ts";
import type { Actors } from "../render/actors.ts";
import { clamp, irnd, lerp, rnd, TAU } from "../sim/util.ts";
import { boundX, boundZ, CLOSE, deltaAngle, FAR, groundOffset, HIGH, lowPitch, viewOf } from "./view.ts";
import { TOOL, type ActiveTool } from "./tools.ts";
import { play } from "./audio.ts";
import type { placeBlueprint } from "./stamp.ts";

export interface Hit { x: number; y: number; z: number; px: number; py: number; pz: number; nx: number; ny: number; nz: number; t: number; m: number; }
type Prey = { b: Body; kind: "folk" | "duck" | "goat" };
type Pin = { x: number; y: number; height: number; lift: number; back: number; focusY: number; startDist: number };
type Span = { d: number; a: number; x: number; y: number; dx: number; dy: number };
type Pinch = { startSpan: number; panFrom: Span; last: Span; yaw: number; dist: number; pitch: number };
const aimRise = (lift: number, back: number) => lift * 0.4 + back * 0.35;
const TURN_PER_PIXEL = 0.0052;
const V = () => new THREE.Vector3();

export class Hand {
  v!: Valley; wishes!: Wishes; cam: THREE.PerspectiveCamera; el: HTMLElement; actors: Actors;
  tool: ActiveTool = "hand"; size = 2;
  /* the eye: where it looks, from where, and where both are going */
  f = new THREE.Vector3(W / 2, 24, D / 2); yaw = 0.5; pitch = 0.62; dist = 96; tf = new THREE.Vector3(W / 2, 24, D / 2); tyaw = 0.5; tpitch = 0.62; tdist = 96; follow = 0;
  mx = -1; my = -1; inside = false; hit: Hit | null = null; prey: Prey | null = null; held: Prey | null = null; scoop: number[] = []; scoopAt = V();
  down = false; private turning = false; private panning = false; private ptr = new Map<number, { x: number; y: number }>(); private pinch: Pinch | null = null; private touchWait: ReturnType<typeof setTimeout> | 0 = 0;
  keys = new Set<string>(); private grabP = V(); private vel = V(); private lift = 5; private lastP = V(); private still = 0; private strokeY = 0; private strokeFrom: [number, number, number] | null = null; private last: [number, number, number] | null = null; private cool = 0; private pressT = 0;
  used = new Set<string>(); on = false; reach = 0; private ox = 0; private oy = 0; touch = false; downAt = 0; tapped: Folk | null = null; private lastTap = 0; private poked = 0; private back = 0; private fling: { x: number; y: number; t: number }[] = [];
  /* a cloud in the fist; and where the eye was before it went to see how far somebody flew */
  cloud: Cloud | null = null; overCloud: Cloud | null = null; private flight: { id: number; back: THREE.Vector3; t: number } | null = null;
  /* shaking a wet cloud: which way it went last, and from where. and with the clock stopped there is time for one good swat, and no more */
  private wag = { d: 0, x: 0 }; frozen = false; private spent = false; word = "";
  private late() { if (!this.frozen) { this.spent = false; return false; } if (this.spent) { this.word = "One at a time while the clock is stopped. <span>P lets it go on.</span>"; play("no"); return true; } this.spent = true; return false; }
  private shake(x: number) { const c = this.cloud, g = this.wag; if (!c) { g.d = 0; g.x = x; return; } const d = x - g.x; if (Math.abs(d) < 24) return; const s = Math.sign(d); g.x = x; if (g.d && s !== g.d && c.full) { this.v.wring(c); this.wishes.act("cloud", c.x, c.z); } g.d = s; }
  /* a house on the end of a finger, looking for somewhere to stand */
  placing: { kind: SiteKind; look: number; turn: number } | null = null; spot: Fit | null = null; onPlaced: (s: Fit | null) => void = () => {};
  blueprint: ReturnType<typeof placeBlueprint> | null = null;
  /* what has been dug up and not yet counted */
  private dust = { stone: 0, wood: 0, gold: 0, t: 0, s0: 0, g0: 0, x: 0, y: 0, z: 0 };
  private over0: [number, number, number] = [-99, -99, 20];
  /* an eye kept at a certain height, and not on the ground */
  sky = 0; bare: Set<number> | null = null;
  onTool: () => void = () => {};
  /* A pointer belongs to the canvas from its down through its up. In
     particular, a finger on the lift button cannot release a passenger. */
  blocked = () => false;
  private get enabled() { return this.on && !this.blocked() && !this.orbit; }
  private get carrying() { return !!(this.held || this.cloud || this.scoop.length); }
  get cameraActive() { return this.tool === "camera" && !this.placing && !this.blueprint; }
  get navigating() { return this.panning || this.turning || !!this.pinch; }
  get occupied() { return this.down || this.carrying || this.ptr.size > 0 || !!this.orbit; }
  /* Even with the village paused, finish a glide, zoom or cutaway before
     leaving the last picture on the screen. */
  get moving() {
    for (const key of this.keys) if (/^(Key[WASDQERF]|Arrow\w+|Equal|Minus|NumpadAdd|NumpadSubtract)$/.test(key)) return true;
    return this.occupied || !!this.pivot || !!this.flight && this.flight.t > 0 ||
      !!this.sight && this.sight[3] > 3.35 ||
      this.f.distanceToSquared(this.tf) > 0.0001 || Math.abs(this.dist - this.tdist) > 0.01 ||
      Math.abs(this.yaw - this.tyaw) > 0.0001 || Math.abs(this.pitch - this.tpitch) > 0.0001 ||
      this.back > 0.01 || this.near > 0 && this.near < 1 || this.peek.w > 0 && this.peek.w < 1;
  }
  get reduced() { return matchMedia("(prefers-reduced-motion: reduce)").matches; }
  private pivot: (Pin & { groundX: number; groundZ: number; time: number }) | null = null;
  private clearance = 0; private zoomLift: number | null = null;
  constructor(cam: THREE.PerspectiveCamera, el: HTMLElement, actors: Actors) {
    this.cam = cam; this.el = el; this.actors = actors;
    el.addEventListener("pointerdown", e => this.pd(e));
    addEventListener("pointermove", e => this.pm(e));
    addEventListener("pointerup", e => this.pu(e));
    const cancel = (e: PointerEvent) => { if (this.ptr.has(e.pointerId)) this.cancel(); };
    el.addEventListener("lostpointercapture", cancel); addEventListener("pointercancel", cancel);
    el.addEventListener("wheel", e => {
      if (!this.enabled) return;
      e.preventDefault();
      const k = e.deltaMode === 1 ? 18 : e.deltaMode === 2 ? innerHeight : 1, d = clamp(e.deltaY * k, -160, 160);
      if (this.held || this.scoop.length) this.lift = clamp(this.lift - d * 0.05, 3, 70);
      else if (this.down && this.tool === "hand") return;
      else if (!this.cameraActive && !this.blueprint && (e.shiftKey || e.altKey)) this.setSize(this.size - Math.sign(d || e.deltaX));
      else if (d) {
        this.mx = e.clientX; this.my = e.clientY; this.inside = true;
        this.manual(false);
        if (!this.follow && (!this.pivot || Math.hypot(this.pivot.x - this.mx, this.pivot.y - this.my) > 3)) this.pin(this.mx, this.my);
        this.zoom(Math.exp(d * 0.0016), true);
      }
    }, { passive: false });
    el.addEventListener("contextmenu", e => e.preventDefault());
    el.addEventListener("pointerleave", e => { if (e.pointerType === "mouse" && !this.occupied) this.inside = false; });
    addEventListener("keydown", e => {
      if (!this.enabled || e.metaKey || e.ctrlKey && e.code !== "ControlLeft" || (e.target as HTMLElement).matches?.("input,textarea,select,[contenteditable=true]")) return;
      if (this.blueprint && !/^(Key[WASDQERF]|Arrow\w+|Equal|Minus|NumpadAdd|NumpadSubtract|ShiftLeft|ShiftRight)$/.test(e.code)) return;
      if (e.code === "Space" && e.target instanceof HTMLButtonElement) return;
      if (e.code.startsWith("Arrow") || e.code === "Space") e.preventDefault();
      this.keys.add(e.code);
      if (!e.repeat && !this.carrying && (e.code === "Space" || e.code === "KeyC")) {
        this.level(e.code === "Space" ? 1 : -1); this.heldFor = 1;
      }
    });
    addEventListener("keyup", e => this.keys.delete(e.code));
    addEventListener("blur", () => this.cancel());
    document.addEventListener("visibilitychange", () => { if (document.hidden) this.cancel(); });
  }

  private manual(detach: boolean) {
    this.zoomLift = null;
    if (detach || this.flight) this.follow = 0;
    this.sight = null; this.flight = null; this.sky = 0;
  }
  /* Use the actual intersection, not the centre of its voxel or the last
     tool hit (digging, for instance, deliberately looks through water). */
  private pin(x: number, y: number) {
    const { o, d } = this.ray(x, y), h = this.cast(o, d);
    const t = h?.t ?? (d.y < -0.035 ? (this.f.y - o.y) / d.y : -1);
    const a = { x, y, height: this.f.y - (o.y + d.y * t), lift: this.clearance, back: this.back, focusY: this.f.y, startDist: this.dist };
    const q = t > 0 && t < this.dist * 4 ? this.offset(a) : null;
    this.pivot = q ? { ...a, groundX: this.f.x + q.x, groundZ: this.f.z + q.z, time: 0.65 } : null;
  }
  /* Use the actual inclination above a hillside. Keep the same reference
     plane for the gesture so that crossing a terrain step cannot feed a
     change of altitude back into a second, unintended horizontal move. */
  private offset(a: Pin, dy = 0) {
    const r = this.el.getBoundingClientRect(), k = Math.tan(this.cam.fov * Math.PI / 360);
    const u = ((a.x - r.left) * 2 / r.width - 1) * k * this.cam.aspect, v = (1 - (a.y - r.top) * 2 / r.height) * k;
    const dist = this.dist + a.back, rise = aimRise(a.lift, a.back);
    const up = Math.sin(this.pitch) * dist + a.lift - rise, flat = Math.cos(this.pitch) * dist;
    return groundOffset(u, v, a.height + dy + rise, this.yaw, Math.atan2(up, flat), Math.hypot(up, flat));
  }
  private keepPoint(dt: number) {
    const a = this.pivot;
    if (!a || this.follow) return;
    if (!this.panning && !this.pinch && (a.time -= dt) <= 0) { this.pivot = null; return; }
    /* Zoom towards the picked point in all three dimensions. Sampling the
       ground anew under the screen centre would move the pointer off a slope. */
    const y = clamp(a.focusY + a.height * Math.min(0, this.dist / a.startDist - 1), 6, H - 2);
    const q = this.offset(a, y - a.focusY);
    if (!q) { this.pivot = null; return; }
    this.f.x = this.tf.x = boundX(a.groundX - q.x);
    this.f.z = this.tf.z = boundZ(a.groundZ - q.z);
    const zooming = Math.abs(this.dist - a.startDist) > 0.0001;
    if (zooming || this.panning || this.pinch) this.f.y = this.tf.y = y;
    if (zooming) {
      this.over0 = [this.tf.x, this.tf.z, y];
      this.zoomLift = a.lift;
    }
  }
  private dragPoint(x: number, y: number, dx: number, dy: number) {
    if (!dx && !dy) return;
    this.manual(true);
    if (this.pivot) {
      this.pivot.x = x; this.pivot.y = y; this.pivot.time = 0.65;
      this.wishes.looked += Math.hypot(dx, dy) * 0.0007;
    } else {
      const k = 2 * this.dist * Math.tan(this.cam.fov * Math.PI / 360) / this.el.clientHeight;
      this.pan(dx * k, dy * k / Math.max(0.35, Math.sin(this.pitch)));
    }
  }
  setSize(n: number) { this.size = clamp(Math.round(n), 0, 6); this.onTool(); }
  private looked(turned: number, zoomed: number) {
    this.wishes.looked += turned * 0.7 + zoomed * 0.9;
    this.wishes.turned += turned; this.wishes.zoomed += zoomed;
  }
  zoom(k: number, pinned = false) {
    this.manual(false);
    if (!pinned) this.pivot = null;
    else if (this.pivot) this.pivot.time = 0.65;
    const d = this.tdist;
    this.tdist = clamp(d * k, CLOSE, FAR);
    this.tpitch = Math.max(this.tpitch, lowPitch(this.tdist));
    if (!this.pinch) this.looked(0, Math.abs(Math.log(this.tdist / d)));
  }
  turn(dx: number, dy: number, pinned = false) {
    this.manual(false);
    if (!pinned) this.pivot = null;
    this.tyaw -= dx; this.tpitch = clamp(this.tpitch + dy, lowPitch(this.tdist), HIGH);
    if (!this.pinch) this.looked(Math.abs(dx) + Math.abs(dy), 0);
  }
  pan(dx: number, dy: number) {
    this.manual(true); this.pivot = null;
    const c = Math.cos(this.yaw), s = Math.sin(this.yaw);
    this.tf.x = boundX(this.tf.x - dx * c - dy * s); this.tf.z = boundZ(this.tf.z + dx * s - dy * c);
    this.wishes.looked += Math.hypot(dx, dy) * 0.006;
  }
  private ground(x: number, z: number) {
    const w = this.v.w;
    for (let y = H - 1; y > 0; y--) {
      const m = w.get(x | 0, y, z | 0);
      if (m === M.LEAF || m === M.BLOSSOM || m === M.PINE || m === M.WOOD) continue;
      if (FLOOR[m] || LIQUID[m]) return clamp(y + 2, 6, H - 2);
    }
    return 6;
  }
  private snap() {
    this.f.copy(this.tf); this.dist = this.tdist; this.pitch = this.tpitch; this.yaw = this.tyaw;
    this.clearance = this.hoist = this.back = 0;
  }
  restoreView(view: Record<string, number>) {
    const q = viewOf(view, this.v.land.village);
    this.cancel(); this.manual(true); this.orbit = 0;
    this.tf.set(q.x, this.ground(q.x, q.z), q.z);
    this.over0 = [q.x, q.z, this.tf.y];
    this.tdist = q.dist; this.tpitch = q.pitch; this.tyaw = q.yaw;
    this.plane = null; this.peek.w = this.near = 0;
    this.snap();
  }
  travel(x: number, z: number, home = false) {
    if (this.occupied) return;
    const far = Math.hypot(this.f.x - x, this.f.z - z) > 60;
    this.jump(x, this.ground(boundX(x), boundZ(z)), z, home ? 78 : 92);
    this.tpitch = home ? 0.62 : 0.84;
    this.tyaw = home ? this.yaw - deltaAngle(this.yaw) : this.yaw;
    if (far || this.reduced) this.snap();
  }
  home() { const h = this.v.hearth(); this.travel(h.x + h.w / 2, h.z + h.d / 2, true); }
  north() {
    if (this.occupied) return;
    this.manual(false); this.pivot = null;
    this.tyaw = this.yaw - deltaAngle(this.yaw);
    if (this.reduced) this.yaw = this.tyaw;
  }
  tilt() {
    if (this.occupied) return;
    this.manual(false); this.pivot = null;
    this.tpitch = this.tpitch > 1.1 ? Math.max(lowPitch(this.tdist), 0.62) : 1.34;
    if (this.reduced) this.pitch = this.tpitch;
  }
  /* a way of looking at a spot with no roof, tree or hill in between: as near as may be to how it is looked at now */
  private clearest(x: number, y: number, z: number, dist: number, pitch: number) {
    const w = this.v.w; let best = 1e9, out: [number, number] = [this.tyaw, pitch];
    for (const p of [pitch, pitch + 0.22, pitch + 0.42]) for (let k = 0; k < 12; k++) {
      const da = (k & 1 ? -1 : 1) * Math.ceil(k / 2) * 0.52, a = this.tyaw + da, dx = Math.sin(a) * Math.cos(p), dy = Math.sin(p), dz = Math.cos(a) * Math.cos(p); let bad = Math.abs(da) * 0.5 + (p - pitch) * 2.4;
      for (let t = 4; t < dist; t += 0.8) { const X = x + dx * t, Y = y + dy * t, Z = z + dz * t; if (X < 0 || Z < 0 || X >= W || Z >= D || Y >= H) break; const c = w.get(X | 0, Y | 0, Z | 0); if (FLOOR[c]) bad += c === M.LEAF || c === M.PINE || c === M.BLOSSOM ? 0.5 : t > dist * 0.5 ? 2.4 : 1.4; }
      if (bad < best) { best = bad; out = [a, p]; }
    }
    return out;
  }
  /* go and look at something, properly */
  show(x: number, y: number, z: number, dist: number, pitch: number, up = false) { this.jump(x, y, z, dist); const [a, p] = this.clearest(this.tf.x, this.tf.y, this.tf.z, dist, pitch); this.tyaw = this.yaw + deltaAngle(a - this.yaw); this.tpitch = clamp(p, lowPitch(this.tdist), 1.3); this.sky = up ? y : 0;
    if (this.reduced || this.f.distanceTo(this.tf) > 110) this.snap(); }
  /* what it is all about has to end up in the clear, and not under a card or the edge of the sky */
  sight: [number, number, number, number] | null = null; private seen_ = V();
  private centre(dt: number) {
    const s = this.sight; if (!s) return; if ((s[3] -= dt) < 0 || this.follow || this.panning) { this.sight = null; return; } if (s[3] > 3.4) return;
    const p = this.seen_.set(s[0], s[1], s[2]).project(this.cam), off = p.z > 1 || p.x < -0.42 || p.x > 0.5 || p.y > 0.42 || p.y < -0.5; if (!off) return;
    this.tf.x += (s[0] - this.tf.x) * Math.min(1, dt * 1.6); this.tf.z += (s[2] - this.tf.z) * Math.min(1, dt * 1.6); if (p.y > 0.42 && Math.hypot(s[0] - this.tf.x, s[2] - this.tf.z) < 12) { this.sky = clamp((this.sky || this.tf.y) + (s[1] - this.tf.y) * Math.min(1, dt * 1.2), 6, 60); this.tf.y = this.sky; }
  }
  jump(x: number, y: number, z: number, dist?: number) {
    this.manual(true); this.pivot = null; this.near_.t = -1e9;
    this.tf.set(boundX(x), clamp(y, 6, H - 2), boundZ(z));
    this.tdist = clamp(dist ?? Math.min(this.tdist, 74), CLOSE, FAR);
    this.tpitch = clamp(this.tpitch, lowPitch(this.tdist), HIGH);
    this.over0 = [-99, -99, this.tf.y];
  }

  private clearWait() {
    if (this.touchWait) clearTimeout(this.touchWait);
    this.touchWait = 0;
  }
  cancel() {
    this.clearWait();
    if (this.ptr.size) this.blueprint?.aim(null);
    const ids = [...this.ptr.keys()]; this.ptr.clear();
    for (const id of ids) if (this.el.hasPointerCapture(id)) this.el.releasePointerCapture(id);
    this.heldFor = this.edge = 0; this.keys.clear();
    this.pinch = this.pivot = null;
    this.release(true);
    this.turning = this.inside = false;
    this.hit = this.prey = this.overCloud = this.tapped = null;
    // A blueprint can change the terrain before the next simulation tick.
    // Never carry a cached building plot across cancelled interactions.
    this.spot = null; this.asked = "";
    this.near_.t = -1e9; this.fling = [];
  }
  private pd(e: PointerEvent) {
    if (!this.enabled || e.button < 0 || e.button > 2) return;
    const touch = e.pointerType === "touch";
    if (this.ptr.size && (!touch || !this.touch || this.ptr.size > 1 || this.carrying)) return;
    this.ptr.set(e.pointerId, { x: e.clientX, y: e.clientY });
    try { this.el.setPointerCapture(e.pointerId); } catch { /* the pointer has already gone */ }
    if (this.ptr.size === 2) {
      this.clearWait();
      this.blueprint?.aim(null);
      if (this.down) this.release(true);
      this.turning = this.panning = this.inside = false;
      const span = this.span();
      this.pinch = { startSpan: span.d, panFrom: span, last: span, yaw: this.tyaw, dist: this.tdist, pitch: this.tpitch };
      this.pin(span.x, span.y);
      return;
    }
    this.touch = touch; this.downT = this.upT = e.timeStamp;
    this.mx = this.ox = e.clientX; this.my = this.oy = e.clientY; this.inside = true;
    /* Choose once at pointer-down. Primary drag in Camera pans by default,
       while the right and middle buttons turn with any tool. */
    const primary = e.button === 0;
    if (this.cameraActive || !primary) {
      const turn = primary ? e.shiftKey : !e.shiftKey;
      if (turn) this.turning = true;
      else { this.panning = true; this.pin(this.mx, this.my); }
    } else if (this.blueprint) this.aimBlueprint();
    else if (touch) {
      /* A quick tap commits once on up. A hold starts here only if the
         second finger didn't turn this into navigation. */
      this.touchWait = setTimeout(() => {
        this.touchWait = 0;
        if (this.enabled && this.ptr.has(e.pointerId) && !this.pinch) this.press();
      }, 110);
    } else this.press();
  }
  private span(): Span {
    const [a, b] = [...this.ptr.values()];
    const dx = b.x - a.x, dy = b.y - a.y;
    return { dx, dy, d: Math.max(16, Math.hypot(dx, dy)), a: Math.atan2(dy, dx), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  }
  /* Use the starting span so a finger briefly hitting a zoom limit cannot
     change the final distance or tilt of a parallel pan. */
  private gesture() {
    const p = this.pinch;
    if (!p || this.ptr.size !== 2) return;
    const { panFrom, last: a } = p, b = this.span();
    if (this.cameraActive) {
      /* One finger already pans. Two fingers take the place of Shift-drag. */
      if (b.x !== a.x || b.y !== a.y) this.turn((b.x - a.x) * TURN_PER_PIXEL, 0, true);
    } else if (this.follow && !this.flight) {
      /* With just one finger updated, the centre moves exactly half as far
         as the span vector changes. Opposing moves complete a pinch or
         twist, so the next slide can begin right there without lifting. */
      const dx = b.x - panFrom.x, dy = b.y - panFrom.y, pan = Math.hypot(dx, dy);
      const stretch = Math.hypot(b.dx - panFrom.dx, b.dy - panFrom.dy) / 2;
      if (stretch > pan + 0.1) p.panFrom = b;
      else if (pan > stretch + 3) {
        this.pin(panFrom.x, panFrom.y);
        this.dragPoint(b.x, b.y, dx, dy);
      }
    } else this.dragPoint(b.x, b.y, b.x - a.x, b.y - a.y);
    if (b.d !== a.d) this.zoom((p.dist * p.startSpan / b.d) / this.tdist, true);
    if (b.d !== a.d || (this.cameraActive && b.y !== a.y)) {
      const tilt = this.cameraActive ? (b.y - panFrom.y) * TURN_PER_PIXEL : 0;
      this.tpitch = clamp(p.pitch + tilt, lowPitch(this.tdist), HIGH);
    }
    if (b.a !== a.a) this.turn(-deltaAngle(b.a - a.a), 0, true);
    p.last = b;
  }
  private pm(e: PointerEvent) {
    if (!this.enabled) return;
    const p = this.ptr.get(e.pointerId);
    if (!p && (e.pointerType === "touch" || this.ptr.size)) return;
    if (p) { p.x = e.clientX; p.y = e.clientY; }
    /* The last finger of a pinch owns no tool, even after the other lifts. */
    if (this.pinch) return;
    if (!p) { this.touch = false; this.inside = e.target === this.el; }
    const dx = e.clientX - this.ox, dy = e.clientY - this.oy;
    this.shake(e.clientX);
    this.mx = this.ox = e.clientX; this.my = this.oy = e.clientY;
    if (this.turning) this.turn(dx * TURN_PER_PIXEL, dy * TURN_PER_PIXEL);
    else if (this.panning) this.dragPoint(this.mx, this.my, dx, dy);
    else if (p && this.blueprint) this.aimBlueprint();
    if (this.held || this.scoop.length) { this.fling.push({ x: e.clientX, y: e.clientY, t: e.timeStamp }); if (this.fling.length > 40) this.fling.shift(); }
  }
  private pu(e: PointerEvent) {
    if (!this.ptr.has(e.pointerId)) return;
    if (!this.enabled) { this.cancel(); return; }
    this.gesture(); this.ptr.delete(e.pointerId);
    if (this.pinch) {
      /* Fingers can report on opposite sides of a frame. Only the net
         rotation and zoom as the gesture ends count for Look Around. */
      if (this.ptr.size === 1) {
        const turn = Math.abs(this.tyaw - this.pinch.yaw), zoom = Math.abs(Math.log(this.tdist / this.pinch.dist));
        this.looked(turn > 0.04 ? turn : 0, zoom > 0.04 ? zoom : 0);
      }
      if (!this.ptr.size) { this.pinch = null; this.inside = false; }
      return;
    }
    this.upT = e.timeStamp;
    this.mx = e.clientX; this.my = e.clientY;
    if (this.blueprint && !this.navigating) this.aimBlueprint();
    if (this.touchWait) { this.clearWait(); this.press(); }
    else if (this.touch && this.placing) this.aim();
    if (!this.down) {
      this.turning = this.panning = false;
      if (this.touch) this.inside = false;
      return;
    }
    this.release();
  }

  /* ---- finding things ---- */
  ray(mx = this.mx, my = this.my) {
    const r = this.el.getBoundingClientRect(), n = new THREE.Vector3(((mx - r.left) / r.width) * 2 - 1, -((my - r.top) / r.height) * 2 + 1, 0.5).unproject(this.cam), o = this.cam.getWorldPosition(V());
    return { o, d: n.sub(o).normalize() };
  }
  /* what the wish at the top of the list is about, if it is small enough to be hidden behind a house. w: how far the window is open */
  peek = new THREE.Vector4(); target: [number, number, number] | null = null; private peekT = 0;
  private wall(m: number) { return m === M.THATCH || tiled(m) || m === M.PLANK || m === M.WOOD || m === M.BRICK || plastered(m) || m === M.WINDOW || m === M.LEAF || m === M.PINE || m === M.BLOSSOM; }
  private through(x: number, y: number, z: number) {
    const e = this.cam.position, p = this.peek, ax = p.x - e.x, ay = p.y - e.y, az = p.z - e.z, L = Math.hypot(ax, ay, az), px = x + 0.5 - e.x, py = y + 0.5 - e.y, pz = z + 0.5 - e.z, t = (px * ax + py * ay + pz * az) / (L * L);
    return t < 1 - 5 / L && Math.hypot(px - ax * t, py - ay * t, pz - az * t) < 1.6 + 3.7 * t;
  }
  private peeking(dt: number) {
    const T = this.target, p = this.peek; if (T && this.on) { const j = Math.hypot(p.x - T[0], p.y - T[1], p.z - T[2]) > 12 ? 1 : Math.min(1, dt * 12); p.x += (T[0] - p.x) * j; p.y += (T[1] - p.y) * j; p.z += (T[2] - p.z) * j; }
    if ((this.peekT -= dt) < 0) { this.peekT = 0.15; let hid = false; if (T && this.on) { const e = this.cam.position, L = Math.hypot(T[0] - e.x, T[1] - e.y, T[2] - e.z); if (L > 14 && L < 190) for (let t = 4; t < L - 5 && !hid; t += 0.7) { const k = t / L, X = Math.floor(e.x + (T[0] - e.x) * k), Y = Math.floor(e.y + (T[1] - e.y) * k), Z = Math.floor(e.z + (T[2] - e.z) * k); if (this.v.w.inside(X, Y, Z) && this.wall(this.v.w.get(X, Y, Z))) hid = true; } } this.hidden = hid; }
    p.w = clamp(p.w + (this.hidden ? dt * 4 : -dt * 3), 0, 1);
  }
  private hidden = false;
  /* something large, right in front of the eye: how far it has got out of the way */
  near = 0; private inWay = false;
  private looming(dt: number) {
    if (this.peekT > 0.14) { const e = this.cam.position, f = this.f, L = Math.hypot(f.x - e.x, f.y + 3 - e.y, f.z - e.z); let n = 0; for (let t = 6; t < L * 0.56; t += 0.9) { const k = t / L, X = Math.floor(e.x + (f.x - e.x) * k), Y = Math.floor(e.y + (f.y + 3 - e.y) * k), Z = Math.floor(e.z + (f.z - e.z) * k); if (!this.v.w.inside(X, Y, Z)) continue; const m = this.v.w.get(X, Y, Z); if (this.wall(m) && m !== M.LEAF && m !== M.PINE && m !== M.BLOSSOM) n++; } this.inWay = n > 0; }
    this.near = clamp(this.near + (this.inWay && this.on ? dt * 3 : -dt * 1.5), 0, 1);
  }
  private loomed(x: number, y: number, z: number) { const e = this.cam.position, f = this.f, ax = f.x - e.x, ay = f.y - e.y, az = f.z - e.z, L = Math.hypot(ax, ay, az), px = x + 0.5 - e.x, py = y + 0.5 - e.y, pz = z + 0.5 - e.z, t = (px * ax + py * ay + pz * az) / (L * L); return t < 0.6 && Math.hypot(px - ax * t, py - ay * t, pz - az * t) < 0.55 * Math.max(1, L * t + 6) * this.near; }
  /* the campfire is what the match is for, when somebody has asked: near enough will do, and nobody's roof goes up by mistake */
  private logs(o: THREE.Vector3, d: THREE.Vector3): Hit | null {
    const h = this.v.hearth(), w = this.v.w; if (h.lit || !this.wishes.open.some(q => !q.done && (q.id === "fire" || q.id.startsWith("winter")))) return null;
    const c = V().set(h.x + 3.5, h.y + 2, h.z + 3.5), t = c.clone().sub(o).dot(d); if (t < 0 || o.clone().addScaledVector(d, t).distanceTo(c) > 5.5) return null;
    for (let y = h.y + 5; y >= h.y; y--) for (const [x, z] of [[3, 3], [2, 3], [4, 3], [3, 2], [3, 4], [2, 2], [4, 4], [2, 4], [4, 2]]) { const m = w.get(h.x + x, y, h.z + z); if (BURN[m] > 0.08) return { x: h.x + x, y, z: h.z + z, px: h.x + x, py: y + 1, pz: h.z + z, nx: 0, ny: 1, nz: 0, t, m }; }
    return null;
  }
  /* leaves drawn as see-through (voxels.ts) are not in the way of the hand either */
  private parted(x: number, y: number, z: number) {
    const e = this.cam.position, ax = this.f.x - e.x, ay = this.f.y - e.y, az = this.f.z - e.z, L = Math.hypot(ax, ay, az), px = x + 0.5 - e.x, py = y + 0.5 - e.y, pz = z + 0.5 - e.z, t = (px * ax + py * ay + pz * az) / (L * L);
    return L < 110 && t < 0.86 && Math.hypot(px - ax * t, py - ay * t, pz - az * t) / Math.max(1, L * t * 0.75 + 3) < 0.27;
  }
  cast(o: THREE.Vector3, d: THREE.Vector3, wet = true, max = this.cam.far): Hit | null {
    /* A trunk behind the near plane isn't visible or pickable. Off centre,
       the ray travels a little farther before it reaches that plane. */
    const m = this.cam.matrixWorld.elements, depth = -(d.x * m[8] + d.y * m[9] + d.z * m[10]);
    let t = this.cam.near / depth;
    const lo = [0, 0, 0], hi = [W, H, D], O = [o.x, o.y, o.z], q = [d.x, d.y, d.z]; let end = max, side = -1;
    for (let k = 0; k < 3; k++) { if (Math.abs(q[k]) < 1e-7) { if (O[k] < lo[k] || O[k] > hi[k]) return null; continue; } let a = (lo[k] - O[k]) / q[k], b = (hi[k] - O[k]) / q[k]; if (a > b) [a, b] = [b, a]; if (a > t) { t = a; side = k; } if (b < end) end = b; }
    if (t > end) return null; t += 1e-4;
    let x = clamp(Math.floor(o.x + d.x * t), 0, W - 1), y = clamp(Math.floor(o.y + d.y * t), 0, H - 1), z = clamp(Math.floor(o.z + d.z * t), 0, D - 1);
    const sx = Math.sign(d.x), sy = Math.sign(d.y), sz = Math.sign(d.z), inv = [1 / Math.abs(d.x || 1e-9), 1 / Math.abs(d.y || 1e-9), 1 / Math.abs(d.z || 1e-9)];
    const f = (p: number, c: number, s: number, i: number) => (s > 0 ? c + 1 - p : p - c) * i; let tx = t + f(o.x + d.x * t, x, sx, inv[0]), ty = t + f(o.y + d.y * t, y, sy, inv[1]), tz = t + f(o.z + d.z * t, z, sz, inv[2]);
    let px = x, py = y, pz = z, nx = 0, ny = side === 1 || side < 0 ? 1 : 0, nz = 0; if (side === 0) nx = -sx; if (side === 2) nz = -sz;
    /* If the near plane cuts into a solid, its front face has already
       been clipped. Look for the next visible surface. */
    let clipped = side < 0;
    for (let k = 0; k < W + H + D; k++) {
      const m = this.v.w.get(x, y, z);
      if (!FLOOR[m]) clipped = false;
      if (!clipped && m && m !== M.FIRE && m !== M.GAS && !(this.bare && this.bare.has(at(x, y, z))) && !DEF[m].thin && (wet || !LIQUID[m]) && !((m === M.LEAF || m === M.PINE || m === M.BLOSSOM) && this.parted(x, y, z)) && !(this.peek.w > 0.5 && this.wall(m) && this.through(x, y, z)) && !(this.near > 0.5 && this.wall(m) && this.loomed(x, y, z))) return { x, y, z, px, py, pz, nx, ny, nz, t, m };
      px = x; py = y; pz = z; nx = ny = nz = 0;
      if (tx < ty && tx < tz) { x += sx; t = tx; tx += inv[0]; nx = -sx; } else if (ty < tz) { y += sy; t = ty; ty += inv[1]; ny = -sy; } else { z += sz; t = tz; tz += inv[2]; nz = -sz; }
      if (t > end || x < 0 || y < 0 || z < 0 || x >= W || y >= H || z >= D) return null;
    }
    return null;
  }
  wanted = -1;
  private near_: { p: Prey | null; c: Cloud | null; t: number; x: number; y: number } = { p: null, c: null, t: -1e9, x: 0, y: 0 };
  private pick(o: THREE.Vector3, d: THREE.Vector3, far: number): Prey | null {
    let best = 1, out: Prey | null = null; const p = V();
    const test = (b: Body, kind: Prey["kind"], h: number, w: number) => {
      p.set(b.x, b.y + h, b.z).sub(o); const t = p.dot(d); if (t < 2 || t > far + 9) return;
      /* (somebody a wish is about is easier to get hold of than the rest of the crowd) */ const lim = Math.max(w, Math.min(5.5, t * 0.046)) * ("name" in b && (b as Folk).id === this.wanted ? 1.5 : "goose" in b && b.goose ? 1.8 : 1), q = p.addScaledVector(d, -t), e = Math.hypot(q.x, q.z, Math.max(0, Math.abs(q.y) - h * 0.8)) / lim; if (e < best) { best = e; out = { b, kind }; }
    };
    for (const f of this.v.folk) if (!f.dead && !(f.inside && f.anim === "sleep")) test(f, "folk", 2.5, 1.5);
    for (const k of this.v.ducks) if (!k.dead) test(k, "duck", 1.2, 1.4); test(this.v.goat, "goat", 2.2, 3.2);
    return out;
  }

  /* a near miss: somebody was only just not under the pointer. then the ground stays where it is, and the hand goes on feeling for them until the button is let go */
  private fishing = false; private hoist = 0;
  private close() {
    if (this.touch) return false; const r = this.el.getBoundingClientRect(), p = V(), test = (b: Body, h: number, lim: number) => { p.set(b.x, b.y + h, b.z).project(this.cam); return p.z < 1 && Math.hypot(r.left + (p.x * 0.5 + 0.5) * r.width - this.mx, r.top + (-p.y * 0.5 + 0.5) * r.height - this.my) < lim; };
    return test(this.v.goat, 2, 60) || this.v.ducks.some(d => !d.dead && test(d, 1.2, d.goose ? 120 : 34)) || this.v.folk.some(f => !f.dead && !f.inside && test(f, 2.5, f.id === this.wanted ? 70 : 38));
  }

  /* ---- pressing, holding, letting go ---- */
  private press() {
    if (!this.enabled) return; this.aim();
    this.down = true; this.downAt = performance.now(); this.last = null; this.strokeFrom = null; this.rest = null; this.strayed = false; this.cool = 0; this.pressT = 0; this.fling = []; this.px = this.mx; this.py = this.my; this.pressSite = null; this.stroke_ = [];
    if (this.placing) { this.strokeFrom = null; if (!this.touch) this.put(); return; }
    const T = TOOL[this.tool]; if (this.touch) this.reach = 1;
    if (this.tool === "hand") {
      this.flight = null; const star = this.starUnder(); if (star) { if (!this.late()) this.swat(star); return; } if (this.post()) return; const ball = this.ballUnder(); if (ball) { if (!this.late()) this.smash(ball); return; }
      /* a moment too late still counts: whoever was under the hand just now is the one that was meant */
      if (!this.prey && !this.overCloud && performance.now() - this.near_.t < 420 && Math.hypot(this.mx - this.near_.x, this.my - this.near_.y) < 40) { const n = this.near_; if (n.p && !(n.p.b as Folk).dead && n.p.b.mode === "ground" && !(n.p.b as Folk).inside) this.prey = n.p; else if (n.c && this.v.clouds.includes(n.c)) this.overCloud = n.c; }
      if (this.prey) { this.grab(this.prey); return; }
      if (!this.overCloud && this.hit && this.loose(this.hit.m)) { this.scoopUp(); if (this.scoop.length) return; }
      if (this.overCloud) { this.cloud = this.overCloud; this.cloud.held = true; this.vel.set(0, 0, 0); this.used.add("cloud"); play("whoosh"); return; }
      this.pressSite = this.over_;
      this.fishing = this.close();
      return;
    }
    if (T.how === "paint" && this.hit) { const h = this.hit; this.strokeY = LIQUID[h.m] ? h.y : h.ny < 0 ? h.py - this.thick() + 1 : h.py; this.strokeFrom = [h.px, this.strokeY, h.pz]; this.bent = false; }
    this.snowy = this.tool === "dig" && this.hit?.m === M.SNOW;
    /* however short the click, it counts */
    if (this.hit) this.work();
  }
  /* (the next house: chosen before anybody asks what it costs) */ next = irnd(24);
  /* (and not one made of what they haven't got) */ another() { const s = this.v.stock; for (let k = 0; k < 40; k++) { this.next = irnd(24); if (planOf("house", this.next).stone <= Math.max(6, s.stone)) return; } }
  private put() {
    const p = this.placing, f = this.spot; if (!p || !f) return; if (!f.ok) { play("no"); this.onPlaced(null); return; }
    this.v.order(p.kind, f, p.look); this.wishes.act("build", f.x + f.w / 2, f.z + f.d / 2); play("fanfare"); this.v.shake = Math.max(this.v.shake, 0.25); for (let k = 0; k < 40; k++) this.actors.puff(f.x + rnd(0, f.w), f.y + 1, f.z + rnd(0, f.d), rnd(-2, 2), rnd(2, 6), rnd(-2, 2), rnd(0.5, 1), 0.4, rgb("#e2bd5e"), 0.2, 8);
    this.another(); p.look = this.next; if (!this.keys.has("ShiftLeft") && !this.keys.has("ShiftRight")) this.placing = null; this.spot = null; this.onPlaced(f);
  }
  /* a falling star near enough to the pointer to be hit */
  private starUnder(): Meteor | null {
    const r = this.el.getBoundingClientRect(); let best = 118, out: Meteor | null = null;
    for (const m of this.v.meteors) { if (m.hit) continue; const p = V().set(m.x, m.y, m.z).project(this.cam); if (p.z > 1) continue; const d = Math.hypot(r.left + (p.x * 0.5 + 0.5) * r.width - this.mx, r.top + (-p.y * 0.5 + 0.5) * r.height - this.my); if (d < best) { best = d; out = m; } }
    return out;
  }
  /* a snowball, on its way down */
  ballUnder(): Ball | null {
    if (!this.v.balls.length) return null; const r = this.el.getBoundingClientRect(); let best = 1e9, out: Ball | null = null; for (const b of this.v.balls) { const p = V().set(b.x, b.y, b.z).project(this.cam); if (p.z > 1) continue; const px = (r.height / (2 * Math.tan((this.cam.fov * Math.PI) / 360) * Math.hypot(b.x - this.cam.position.x, b.y - this.cam.position.y, b.z - this.cam.position.z))) * b.r, d = Math.hypot(r.left + (p.x * 0.5 + 0.5) * r.width - this.mx, r.top + (-p.y * 0.5 + 0.5) * r.height - this.my); if (d < px + (this.touch ? 34 : 18) && d < best) { best = d; out = b; } } return out;
  }
  private smash(b: Ball) {
    if (b.back > 24) return; this.wishes.act("hand", b.x, b.z); this.sfx("thud", b, 4); if (--b.hp <= 0) { burst(this.v, b, "hand"); this.sfx("boom", b, 2); } else { b.back = 44; this.actors.cue({ t: "snowball", x: b.x, y: b.y + 1, z: b.z }, null as never); this.sfx("boing", b, 1); }
  }
  /* a parcel on a string, for anybody who looks up */
  balloonUnder() { const q = this.v.balloon; if (!q || q.got) return false; const r = this.el.getBoundingClientRect(), D0 = Math.hypot(q.x - this.cam.position.x, q.y - this.cam.position.y, q.z - this.cam.position.z), px = r.height / (2 * Math.tan((this.cam.fov * Math.PI) / 360) * D0); for (const [h, w] of [[0, 3.5], [8, 6]]) { const p = V().set(q.x, q.y + h, q.z).project(this.cam); if (p.z < 1 && Math.hypot(r.left + (p.x * 0.5 + 0.5) * r.width - this.mx, r.top + (-p.y * 0.5 + 0.5) * r.height - this.my) < Math.max(this.touch ? 40 : 26, w * px)) return true; } return false; }
  private post() { const q = this.v.balloon; if (!q || !this.balloonUnder()) return false; const g = this.v.parcel(); if (!g) return false; this.wishes.bag.push({ k: "gain", s: g.k, n: g.m, x: q.x, y: q.y, z: q.z }); this.actors.burst(q.x, q.y, q.z, 70, 12, 0.7, 1, [rgb("#ffd23f"), rgb("#ffffff"), rgb("#ff7aa8"), rgb("#7ad8ff")], 1.6, 12); play("fanfare"); this.used.add("post"); return true; }
  private swatT = -1e9;
  private swat(m: Meteor) {
    this.swatT = performance.now();
    const [vx, vz] = this.v.land.village, a = Math.atan2(m.x - vx, m.z - vz) + rnd(-0.5, 0.5); if ((m.hp ?? 1) > 1 && !m.gold) { /* a big one goes back up, has a think, and comes down again */ m.hp!--; const g = this.v.w.top(m.gx! | 0, m.gz! | 0), up = 26, n = 150; m.y += up; m.vx = (m.gx! - m.x) / n; m.vz = (m.gz! - m.z) / n; m.vy = (g - m.y) / n; this.sfx("boom", m, 3); this.sfx("boing", m, 1); this.v.shake = Math.max(this.v.shake, 0.6); this.v.tell("that was a big one. once more!", "plain"); this.actors.burst(m.x, m.y - up, m.z, 60, 16, 0.8, 0.7, [rgb("#ffd23f"), rgb("#ffffff"), rgb("#ff8a30")], 2.6, 10); return; }
    m.hit = true; m.vx = Math.sin(a) * 2.1; m.vz = Math.cos(a) * 2.1; m.vy = 1.0;
    this.wishes.act("hand", m.x, m.z); this.v.note("swat", m.x, m.y, m.z); this.sfx("boom", m, 3); this.sfx("boing", m, 1); this.v.shake = Math.max(this.v.shake, 0.6); this.actors.burst(m.x, m.y, m.z, 60, 16, 0.8, 0.7, [rgb("#ffd23f"), rgb("#ffffff"), rgb("#ff8a30")], 2.6, 10);
  }
  private cloudUnder(o: THREE.Vector3, d: THREE.Vector3): Cloud | null {
    if (Math.abs(d.y) < 0.02) return null;
    for (const c of this.v.clouds) { const t = ((c.kind === "storm" ? c.y + 5 : c.y) - o.y) / d.y, R = c.kind === "storm" ? (c.wee ? 12.5 : 19) : 11; if (t > 0 && t < (this.hit?.t ?? this.cam.far) && Math.hypot(o.x + d.x * t - c.x, (o.z + d.z * t - c.z) / 0.8) < R) return c; }
    return null;
  }
  private loose(m: number) { return (KINDS[m] === KIND.POWDER || (LIQUID[m] && m !== M.LAVA && m !== M.ACID)) && m !== M.THERMITE; }
  private thick() { return this.size < 3 ? 1 : 2; }
  private grab(p: Prey) {
    const b = p.b; this.held = p; b.mode = "held"; b.vx = b.vy = b.vz = 0; b.spin = 0; b.roll = 0; b.chute = 0; this.follow = 0; this.lift = 5.5; this.vel.set(0, 0, 0); this.grabP.set(b.x, b.y, b.z); this.lastP.copy(this.grabP);
    if (p.kind === "folk") { const f = b as Folk; this.v.drop(f); f.stun = 0; f.mode = "held"; this.v.say(f, "grab", true); this.sfx("scream", b, 330 + (f.id * 37) % 160); } else this.sfx(p.kind === "goat" ? "bleat" : "quack", b, 2);
    this.used.add("grab"); play("whoosh");
  }
  private scoopUp() {
    const h = this.hit!, w = this.v.w, r = 1.6 + this.size * 0.45, m0 = h.m; this.scoop = [];
    for (let y = -3; y <= 3; y++) for (let z = -4; z <= 4; z++) for (let x = -4; x <= 4; x++) if (Math.hypot(x, y, z) <= r && this.scoop.length < 160) { const X = h.x + x, Y = h.y + y, Z = h.z + z; if (!w.inside(X, Y, Z)) continue; const m = w.get(X, Y, Z); if (this.loose(m) && (LIQUID[m] === LIQUID[m0])) { this.scoop.push(m); w.clear(at(X, Y, Z)); } }
    this.scoopAt.set(h.x, h.y + 4, h.z); this.lift = 6; play(LIQUID[m0] ? "splash" : "dig", 0.5); this.vel.set(0, 0, 0); this.grabP.copy(this.scoopAt); this.lastP.copy(this.scoopAt);
  }
  /* how fast it was going when it was let go: read off the pointer itself, so that a slow picture throws as far as a quick one */
  private flick(now = this.upT) {
    const l = this.fling, z = l[l.length - 1]; this.vel.set(0, 0, 0); const F = Math.max(1, this.frameMs / 25); if (!z || now - z.t > 170 * F) return;
    /* (below forty pictures a second the pointer only seems slow) */
    const a = l.find(q => z.t - q.t < 130 * F)!, ms = Math.max(28, (z.t - a.t) / F); if (a === z) return;
    /* and nobody lets go at the very top of the swing: the best moment of the last third of a second is the one they meant */
    let best = Math.hypot(z.x - a.x, z.y - a.y) / ms, A = a, Z = z, MS = ms; for (const q of l) { if (z.t - q.t > 330 * F || q === z) continue; const p = l.find(o => q.t - o.t < 130 * F)!; if (p === q || q.t - p.t < 24 * F) continue; const u = Math.max(28, (q.t - p.t) / F), g = Math.hypot(q.x - p.x, q.y - p.y) / u; if (g > best) { best = g; A = p; Z = q; MS = u; } }
    const D = this.grabP.distanceTo(this.cam.position), k = (2 * Math.tan((this.cam.fov * Math.PI) / 360) * D) / this.el.clientHeight, vx = ((Z.x - A.x) / MS) * 33 * k * 0.62, vy = ((A.y - Z.y) / MS) * 33 * k * 0.62;
    /* across the picture is across the valley; up the picture is away, and up */
    const c = Math.cos(this.yaw), s = Math.sin(this.yaw), away = vy * (0.35 + 0.75 * Math.sin(this.pitch)); this.vel.set(vx * c - away * s, vy * 0.55 * Math.cos(this.pitch), -vx * s - away * c);
  }
  private away(kind: Prey["kind"] | undefined): [number, number, number, number] { const v = this.vel, sp = Math.hypot(v.x, v.y, v.z), S = this.v.perks.has("arm") && kind !== undefined ? 1.16 : 1, k = sp < 0.12 ? 0 : S * Math.min(1, 2 / sp), vx = v.x * k, vz = v.z * k, h = Math.hypot(vx, vz); return [vx, clamp(v.y * k * 0.7 + h * 0.62, -0.5, 1.7 * S), vz, h]; }
  /* if it were let go of now, where would it come down? worked out all the while it is swung, and left hanging in the air until it has landed */
  arc: { p: number[][]; x: number; y: number; z: number; n: number; t: number; id: number } | null = null;
  private guess() {
    const now = performance.now(), A = this.arc, F = Math.max(1, this.frameMs / 25); if (!this.held) { if (A && (A.id < 0 || now - A.t > 9000 || ![...this.v.folk, ...this.v.ducks, this.v.goat].some(b => b.id === A.id && b.mode === "air" && b.thrown && !b.bounces))) this.arc = null; return; }
    const b = this.held.b; this.flick(now); const [vx, vy0, vz, h] = this.away(this.held.kind); this.vel.set(0, 0, 0); if (h < 0.3) { if (A && now - A.t > 320 * F) this.arc = null; return; }
    let x = b.x, y = b.y, z = b.z, X = vx, Y = vy0, Z = vz; const p: number[][] = [], w = this.v.w; for (let k = 0; k < 400; k++) { Y -= 0.042; X *= 0.996; Z *= 0.996; x += X; y += Y; z += Z; if (x < 1 || x > W - 1) { X *= -0.45; x = clamp(x, 1, W - 1); } if (z < 1 || z > D - 1) { Z *= -0.45; z = clamp(z, 1, D - 1); } if (Y < 0 && y <= w.ground(x | 0, z | 0, clamp(y + 2 | 0, 1, H - 1)) + 1) break; if (k % 3 === 0) p.push([x, y + 1.5, z]); }
    if (Math.hypot(x - b.x, z - b.z) > 14) this.swung = now; this.arc = { p, x, y, z, n: Math.round(Math.hypot(x - b.x, z - b.z)), t: now, id: -1 };
  }
  private swung = -1e9; private upT = 0; private downT = 0; frameMs = 16; private px = 0; private py = 0; private pressSite: Site | null = null;
  release(quiet = false) {
    if (quiet) {
      this.vel.set(0, 0, 0);
      if (this.held) {
        const { b } = this.held;
        this.v.toss(b, 0, 0, 0); b.thrown = false; b.roll = 0;
        this.held = null; this.arc = null;
      }
      if (this.cloud) { this.cloud.held = false; this.cloud.pushed = undefined; this.cloud = null; }
    }
    if (this.placing && this.touch && this.down && !quiet) this.put();
    if (this.cloud) { const c = this.cloud, l = this.vel.length(), k = Math.min(1, 0.95 / Math.max(0.01, l)); c.held = false; c.dx = this.vel.x * k; c.dz = this.vel.z * k; c.pushed = this.v.tick; if (c.full) c.dx = c.dz = 0; this.cloud = null; if (l > 0.3) play("whoosh");
      /* A flick outwards from just beyond the houses catches the wind. */
      const x = c.x - this.v.land.village[0], z = c.z - this.v.land.village[1], r = Math.hypot(x, z);
      if (c.kind === "storm" && !c.full && r > 50 && c.dx * x + c.dz * z > 0) { c.dx = x * 0.95 / r; c.dz = z * 0.95 / r; }
      if (c.wee) for (const q of this.v.clouds) if (q !== c && q.wee && q.kind === "storm" && Math.hypot(q.x - c.x, q.z - c.z) < 17) { q.dx = c.dx; q.dz = c.dz; q.pushed = this.v.tick; } }
    if (this.held) {
      const { b, kind } = this.held; this.held = null; this.guess0(b); this.flick(); const [vx, vy, vz, h] = this.away(kind);
      if (h < 0.3 && this.swung > performance.now() - 1600 && kind === "folk") this.telling = "Too late: let go WHILE the hand is still moving, and they fly.";
      if (kind === "folk") this.wishes.howTo = () => this.how;
      if (kind === "folk") this.how = h < 1.2 ? "Swing FASTER, and let go in the middle of the swing" : vy < 0.75 ? "That one went flat. SPACE lifts them first, and from higher up they go further" : "That was all your arm has got. SPACE lifts them higher first, or throw from up a hill";
      this.v.toss(b, vx, vy, vz); b.thrown = true; b.handT = this.v.tick; this.wishes.act("hand", b.x, b.z);
      if (h > 0.62 && kind === "folk") { this.flight = { id: b.id, back: this.tf.clone(), t: 0 }; this.follow = b.id; }
      if (h > 0.5) { play("throw"); if (kind === "folk") { this.v.say(b as Folk, "thrown", true); this.sfx("scream", b, 300 + ((b.id * 37) % 160)); } if (kind === "duck") this.sfx("quack", b, 2); this.used.add("throw"); } else b.spin = 0;
      if (kind === "duck") (b as Duck).flap = 60;
    }
    if (this.scoop.length) {
      if (!quiet) this.flick(); const v = this.vel, s = Math.min(1, 1.6 / Math.max(0.01, v.length())), h = Math.hypot(v.x, v.z) * s, n = this.scoop.length, r = Math.cbrt(n) * 0.6;
      for (const m of this.scoop) this.v.w.throwBit(this.scoopAt.x + rnd(-r, r), clamp(this.scoopAt.y + rnd(-r, r), 1, 100), this.scoopAt.z + rnd(-r, r), v.x * s + rnd(-0.05, 0.05), h * 0.5 + rnd(-0.05, 0.1), v.z * s + rnd(-0.05, 0.05), m);
      this.scoop = []; if (!quiet) play("whoosh");
    }
    /* pressed and let go again without going anywhere, however slowly: that is a click */
    if (this.pressSite && this.down && !quiet && Math.hypot(this.mx - this.px, this.my - this.py) < 7 && this.upT - this.downT < 1200) this.onSite(this.pressSite);
    if (this.down && !quiet && this.tool === "hand" && this.upT - this.downT < 300 && performance.now() - this.swatT > 900) {
      const t = performance.now(); if (this.prey?.kind === "folk") { if (t - this.lastTap < 450) this.follow = this.prey.b.id; else this.tapped = this.prey.b as Folk; } this.lastTap = t;
    }
    const tool = TOOL[this.tool];
    if (this.down && !quiet && tool.how === "paint") { if (this.rect || this.seg) this.raiseUp(tool.mat!); else if (this.shape === "wall" && !this.stroke_.length && this.strokeFrom && this.hit) { const [x, y, z] = this.strokeFrom, s = this.size; this.size = 0; this.lay(x, y, z, this.hit, tool.mat!); this.size = s; } } this.rect = this.seg = null;
    if (this.stroke_.length) { this.remember(this.stroke_); this.stroke_ = []; }
    this.down = false; this.panning = this.fishing = false; this.last = null; this.strokeFrom = null; if (this.touch) { this.inside = false; this.reach = 0; }
  }
  sfx(k: string, b: { x: number; y: number; z: number }, n = 1) { const p = V().set(b.x, b.y, b.z).project(this.cam), d = Math.hypot(b.x - this.cam.position.x, b.y - this.cam.position.y, b.z - this.cam.position.z); play(k, n, p.z < 1 ? p.x * 0.7 : 0, clamp(1.35 - d / 190, 0.12, 1)); }

  private asked = "";
  /* the building under the pointer, if it is one that can be talked about */
  over_: Site | null = null; onSite: (s: Site) => void = () => {};
  private siteAt(h: Hit | null, o?: THREE.Vector3, d?: THREE.Vector3) {
    /* one that is still only stakes and string: anywhere inside the string will do */
    if (o && d && Math.abs(d.y) > 0.02) for (const s of this.v.sites) { if (s.once || s.kind === "hearth") continue; for (const Y of [s.y + 1, s.y + 4]) { const t = (Y - o.y) / d.y, x = o.x + d.x * t, z = o.z + d.z * t; if (t > 0 && t < (h?.t ?? 400) + 12 && x > s.x - 1.5 && x < s.x + s.w + 1.5 && z > s.z - 1.5 && z < s.z + s.d + 1.5) return s; } }
    if (!h) return null; for (const s of this.v.sites) if (s.kind !== "hearth" && h.x >= s.x - 1 && h.x <= s.x + s.w && h.z >= s.z - 1 && h.z <= s.z + s.d && h.y >= s.y && h.y <= s.y + s.h + 3 && (h.y > s.y || !s.once || s.kind === "farm" || s.kind === "jetty")) return s; return null; }
  private aimBlueprint() {
    const { o, d } = this.ray();
    this.blueprint?.aim(this.cast(o, d));
  }
  aim() {
    this.newPic = true;
    this.over_ = null;
    if (!this.inside || this.cameraActive || this.blueprint) { this.hit = this.prey = this.overCloud = null; return; }
    const { o, d } = this.ray(); this.hit = this.cast(o, d, true); if (this.tool === "match" && !this.placing) this.hit = this.logs(o, d) ?? this.hit;
    /* the spoon goes through deep water, but mops up a puddle */
    if (this.tool === "dig" && this.hit && this.hit.m === M.WATER && this.v.w.get(this.hit.x, this.hit.y - 2, this.hit.z) === M.WATER) this.hit = this.cast(o, d, false);
    if (this.placing) { this.prey = null; this.overCloud = null; const h = this.cast(o, d, true); this.hit = h; const P = this.placing, key = h ? `${P.kind},${h.px},${h.pz},${P.turn},${P.look},${(this.v.tick / 20) | 0}` : ""; if (key !== this.asked) { this.asked = key; this.spot = h ? this.v.nearest(P.kind, h.px + 0.5, h.pz + 0.5, P.turn, P.look) : null; } return; }
    if (this.plane !== null) { const how = TOOL[this.tool].how; if (how !== "paint") this.plane = null; else { const Y = this.plane, t = (Y + 0.5 - o.y) / d.y; if (Math.abs(d.y) > 0.02 && t > 0 && t < this.cam.far) { const x = Math.floor(o.x + d.x * t), z = Math.floor(o.z + d.z * t); this.hit = x < 0 || z < 0 || x >= W || z >= D ? null : { x, y: Y, z, px: x, py: Y, pz: z, nx: 0, ny: 1, nz: 0, t, m: M.BRICK }; } } }
    this.prey = this.held ?? (this.scoop.length ? null : this.pick(o, d, this.hit ? this.hit.t : this.cam.far)); if (this.prey && !this.held && this.tool === "hand" && !this.touch) (this.prey.b as Folk).eyed = this.v.tick;
    /* (a storm hangs over everybody's heads: take hold of that first) */
    if (this.tool === "hand" && this.prey && !this.held) { const s = this.cloudUnder(o, d); if (s && (s.kind === "storm" || this.wanted < 0 || (this.prey.b as Folk).id !== this.wanted)) this.prey = null; }
    this.overCloud = this.tool === "hand" && !this.prey && !this.down ? this.cloudUnder(o, d) : this.cloud;
    if (this.tool === "hand" && !this.held && !this.cloud && (this.prey || this.overCloud)) this.near_ = { p: this.prey, c: this.overCloud, t: performance.now(), x: this.mx, y: this.my };
    if (this.tool === "hand" && !this.prey && !this.overCloud && !this.scoop.length) this.over_ = this.siteAt(this.hit, o, d);
  }
  /* what there is to be learnt from the last throw */ how = "";
  private guess0(b: Body) { this.held = { b, kind: "goat" }; const was = performance.now(); if (this.upT > was - 400) this.guess(); if (this.arc) this.arc.id = b.id; this.held = null; }
  /* once a turn of the world */
  turnOf() {
    if (this.blueprint) return;
    const w = this.v.w;
    if (this.keys.has("Space") && (this.held || this.scoop.length)) this.lift = Math.min(70, this.lift + 0.75);
    if ((this.keys.has("KeyC") || this.keys.has("ControlLeft")) && this.held) this.lift = Math.max(2, this.lift - 0.75);
    if (this.cool > 0) this.cool--;
    if (this.wishes.spent) { this.wishes.spent = false; this.forget(); }
    /* a swipe across the sky will do as well as a click */
    if (this.fishing && this.down && !this.held && this.prey) { this.fishing = false; this.pressSite = null; this.grab(this.prey); }
    if (this.down && this.tool === "hand" && !this.held && !this.scoop.length && !this.cloud) { const s = this.starUnder(); if (s && !(this.frozen && this.spent)) { this.pressSite = null; if (!this.late()) this.swat(s); } }
    if (this.cloud) {
      const { o, d } = this.ray(), c = this.cloud, t = (c.y - o.y) / d.y; if (!this.v.clouds.includes(c)) { this.cloud = null; return; }
      if (t > 0 && t < this.cam.far) { const X = clamp(o.x + d.x * t, 4, W - 4), Z = clamp(o.z + d.z * t, 4, D - 4), sp = c.full ? 0.32 : c.kind === "storm" ? 2 : 2.6, l = Math.hypot(X - c.x, Z - c.z) || 1, k = Math.min(1, sp / l) * 0.8, mx = (X - c.x) * k, mz = (Z - c.z) * k; c.x += mx; c.z += mz; c.dx = c.dz = 0; /* the little ones hold hands */ if (c.wee) for (const q of this.v.clouds) if (q !== c && q.wee && q.kind === "storm" && Math.hypot(q.x - c.x, q.z - c.z) < 17) { q.x += mx; q.z += mz; q.dx = q.dz = 0; q.pushed = this.v.tick; } this.vel.lerp(V().set(mx, 0, mz), 0.3); }
      this.wishes.act("cloud", c.x, c.z); return;
    }
    /* bodies: carried over the ground under the pointer */
    if (this.held || this.scoop.length) {
      const { o, d } = this.ray(), h = this.cast(o, d, true); let g: number, t: THREE.Vector3;
      if (h) { t = V().set(h.px + 0.5, 0, h.pz + 0.5); g = Math.max(h.py, 0); /* where the ray passes the height it is carried at: so that it hangs under the pointer, not beyond it */ const Y = g + this.lift, q = (Y - o.y) / d.y; if (d.y < -0.05 && q > 0) { /* but the higher it goes, the more it is the place it will fall on that stays under the pointer */ const u = clamp((this.lift - 6) / 9, 0, 1); t = o.clone().addScaledVector(d, q).lerp(V().set(h.px + 0.5, Y, h.pz + 0.5), u * u * (3 - 2 * u)); } else t = o.clone().addScaledVector(d, this.dist); t.y = Y; }
      else { t = o.clone().addScaledVector(d, Math.min(this.dist, 150)); g = 0; }
      t.x = clamp(t.x, 1.6, W - 1.6); t.z = clamp(t.z, 1.6, D - 1.6); t.y = clamp(t.y, 2, 88);
      for (let k = 0; k < 24 && t.y < H - 2 && FLOOR[w.get(t.x | 0, t.y | 0, t.z | 0)]; k++) t.y++;
      const p = this.grabP; this.lastP.copy(p); p.lerp(t, 0.34);
      const step = p.clone().sub(this.lastP); this.vel.lerp(step, 0.42);
      if (this.held) {
        const b = this.held.b; b.ox = b.x; b.oy = b.y; b.oz = b.z; b.x = p.x; b.y = p.y - b.tall * 0.55; b.z = p.z; b.roll += (clamp(this.vel.x * 0.9 + this.vel.z * 0.4, -0.9, 0.9) - b.roll) * 0.2; b.yaw = this.yaw + 0.3 * Math.sin(this.v.tick * 0.06);
        if (this.held.kind === "folk") { const f = b as Folk; if (f.dead) { this.held = null; return; } const G = w.ground(clamp(b.x | 0, 0, W - 1), clamp(b.z | 0, 0, D - 1), clamp(b.y | 0, 0, H - 1)); this.v.note("lifted", b.x, b.y, b.z, b.y - G, f); if (this.v.tick % 90 === 0) this.v.say(f, "grab", true); }
      } else this.scoopAt.copy(p);
      return;
    }
    if (this.overCloud && !this.v.clouds.includes(this.overCloud)) this.overCloud = null;
    this.count(); this.lifting();
    if (!this.down || !this.hit || this.placing || this.tool === "hand") return; this.work();
  }
  private work() {
    if (!this.hit) return; const T = TOOL[this.tool], h = this.hit; this.pressT++; this.used.add(this.tool);
    if (T.how !== "paint") this.wishes.act(this.tool, h.x, h.z);
    if (T.how === "pour") this.pour(h, T.mat!, T.rate ?? 1);
    else if (T.how === "dig") this.dig(h);
    else if (T.how === "paint") this.paint(h, T.mat!);
    else if (T.how === "skin") this.skin(h, T.mat!);
    else if (T.how === "match") this.light(h);
    else if (T.how === "click" && this.cool <= 0) { this.click(h); this.cool = T.every ?? 12; if (this.tool !== "firework" && this.tool !== "lightning" && this.tool !== "duck") this.cool = Math.max(this.cool, 20); }
  }
  /* the height boards and stones are laid at: nobody's business but the pointer's, until SPACE or C says otherwise. after that it stays where it was put */
  plane: number | null = null; private heldFor = 0; private floor0 = 0; private bent = false;
  /* how high that is, from where it was first set. (what is underneath has its ups and downs. this has not) */
  get up() { return this.plane === null ? this.height : this.plane - this.floor0; }
  level(n: number) { if (TOOL[this.tool].how !== "paint" || this.down) return; const h = this.hit; if (this.plane === null) { if (n < 0) return; const x = clamp(this.f.x | 0, 0, W - 1), z = clamp(this.f.z | 0, 0, D - 1); this.plane = h ? (LIQUID[h.m] ? h.y : h.py) : this.v.w.ground(x, z) + 1; this.floor0 = this.plane; } this.plane = clamp(this.plane + n, 1, H - 3); /* (all the way down is on the ground again, wherever that is) */ if (this.plane <= this.floor0) this.plane = null; play("click"); this.aim(); }
  private newPic = true; private lifting() { /* (once for every picture: a slow one is not a long press) */ if (!this.newPic) return; this.newPic = false; const k = this.keys, d = k.has("Space") ? 1 : k.has("KeyC") ? -1 : 0; if (!d) { this.heldFor = 0; return; } const n = this.heldFor++; if (n === 0 || n > 9 && n % 3 === 0) this.level(d); }
  /* second thoughts: what the last few strokes changed, and what was there before */
  private stroke_: number[] = [];
  private undone: { stroke: number[]; cancelStamp?: () => void }[] = [];
  private was(i: number, now: number) { if (this.stroke_.length < 90000) this.stroke_.push(i, this.v.w.m[i], now); }
  get undos() { return this.undone.length; }
  get undoStamp() { return !!this.undone.at(-1)?.cancelStamp; }
  remember(stroke: number[], cancelStamp?: () => void) {
    this.undone.push({ stroke, cancelStamp });
    if (this.undone.length > 24) this.undone.shift();
  }
  forget() { this.undone.length = 0; this.stroke_ = []; }
  undo() {
    const last = this.undone.pop();
    if (!last) { play("no"); return false; }
    const l = last.stroke, w = this.v.w;
    let X = 0, Y = 0, Z = 0, n = 0, au = 0;
    for (let k = l.length - 3; k >= 0; k -= 3) { const i = l[k], a = l[k + 1], b = l[k + 2]; if (w.m[i] !== b) continue; const p = this.v.xyz(i); if (FLOOR[a] && this.v.folk.some(f => Math.abs(f.x - p[0] - 0.5) < 0.9 && Math.abs(f.z - p[2] - 0.5) < 0.9 && p[1] >= f.y - 0.5 && p[1] < f.y + 5)) continue; w.put(i, a); X += p[0]; Y += p[1]; Z += p[2]; n++; if (b === 0) { if (a === M.STONE || a === M.ORE || a === M.RUBBLE) this.dust.stone--; else if (a === M.WOOD) this.dust.wood--; else if (a === M.GOLD) { this.dust.gold--; au++; } } }
    if (n * 3 === l.length) last.cancelStamp?.();
    if (au) this.v.note("golddug", X / n, Y / n, Z / n, -au);
    if (n) this.sfx("dig", { x: X / n, y: Y / n, z: Z / n }); play("whoosh"); return true;
  }
  get radius() { return 0.8 + this.size * 0.95; }
  private stroke(h: Hit, f: (x: number, y: number, z: number) => void) {
    const a = this.last ?? [h.x, h.y, h.z], n = Math.min(40, Math.max(1, Math.ceil(Math.hypot(h.x - a[0], h.y - a[1], h.z - a[2]) / Math.max(1, this.radius * 0.6))));
    for (let k = 1; k <= n; k++) f(Math.round(lerp(a[0], h.x, k / n)), Math.round(lerp(a[1], h.y, k / n)), Math.round(lerp(a[2], h.z, k / n)));
    this.last = [h.x, h.y, h.z];
  }
  private anchor: { mx: number; my: number; x: number; y: number; z: number; yaw: number } | null = null;
  private pour(h: Hit, m: number, rate: number) {
    /* a hand held still pours on one spot, and does not follow the front of its own heap */
    const A = this.anchor;
    if (this.pressT > 1 && A && Math.hypot(this.mx - A.mx, this.my - A.my) < 5 && Math.abs(this.yaw - A.yaw) < 0.02) h = { ...h, px: A.x, pz: A.z, py: Math.max(A.y, this.v.w.ground(A.x, A.z, H - 1) + 1), x: A.x, z: A.z };
    else this.anchor = { mx: this.mx, my: this.my, x: h.px, y: h.py, z: h.pz, yaw: this.yaw };
    const w = this.v.w, r = this.radius, n0 = rate * (0.9 + r * r * 0.75) * 0.8, n = Math.floor(n0) + (Math.random() < n0 % 1 ? 1 : 0), gas = m === M.GAS;
    for (let k = 0; k < n; k++) {
      const a = Math.random() * TAU, q = Math.sqrt(Math.random()) * r, x = clamp(h.px + 0.5 + Math.cos(a) * q, 0.5, W - 0.5), z = clamp(h.pz + 0.5 + Math.sin(a) * q, 0.5, D - 0.5);
      if (gas) { w.set(x | 0, clamp(h.py + 1 + irnd(3), 0, H - 2), z | 0, m, 0); continue; }
      let y = h.py + 13 + rnd(0, 2.4); for (let c = h.py + 1; c < y && c < H; c++) if (FLOOR[w.get(x | 0, c, z | 0)] && c > h.py + 3) { y = c - 0.5; break; }
      w.throwBit(x, y, z, rnd(-0.02, 0.02), -0.55, rnd(-0.02, 0.02), m);
    }
    if (this.pressT % 4 === 0) this.sfx(LIQUID[m] ? "pourwet" : "pour", { x: h.x, y: h.y, z: h.z });
    if (m === M.WATER) this.v.hand = { x: h.x, y: h.y, z: h.z, on: true };
  }
  private dig(h: Hit) {
    if (this.pressT % 2 === 0 && this.last && Math.hypot(h.x - this.last[0], h.z - this.last[2]) < 1 && this.pressT % 6) return;
    const w = this.v.w, r = this.radius + 0.35, free = this.wishes.sandbox; let n = 0, theirs = 0, ting = false, rock = 0, wet = 0, gold = 0, hard = 0, under = 0; const soft = this.snowy || this.v.shut.size > 0;
    this.stroke(h, (cx, cy, cz) => {
      const R = Math.ceil(r); for (let y = R; y >= -R; y--) for (let z = -R; z <= R; z++) for (let x = -R; x <= R; x++) {
        if (x * x + y * y + z * z > r * r) continue; const X = cx + x, Y = cy + y, Z = cz + z; if (!w.inside(X, Y, Z) || Y < 1) continue;
        const m = w.get(X, Y, Z); if (!m || m === M.BEDROCK || KINDS[m] === KIND.GAS) continue; /* clearing snow is clearing snow: what is under it stays where it is, until the button goes down again */ if (soft && m !== M.SNOW) { under++; continue; } if (LIQUID[m]) { w.clear(at(X, Y, Z)); wet++; continue; }
        if (!free && this.v.owned(at(X, Y, Z))) { theirs++; continue; }
        /* earth comes away as fast as you like. rock has to be worked at, and gold more than that */
        if (!free && (m === M.STONE || m === M.ORE)) { if (this.arm < 1) { hard++; continue; } this.arm--; } else if (!free && m === M.GOLD) { if (this.nick < 1) { hard++; continue; } this.nick--; }
        if (m === M.GOLD) { ting = true; this.dust.gold += 0.6; gold++; this.actors.puff(X + 0.5, Y + 0.6, Z + 0.5, rnd(-2, 2), rnd(4, 9), rnd(-2, 2), 0.7, 0.4, rgb("#ffd23f"), 1.6, 18); }
        this.was(at(X, Y, Z), 0); w.clear(at(X, Y, Z)); n++; if (m === M.STONE || m === M.ORE || m === M.BRICK) rock++;
        if (m === M.STONE || m === M.ORE || m === M.RUBBLE) this.dust.stone++; else if (m === M.WOOD) this.dust.wood++;
        const c = Math.random(); if ((m === M.STONE || m === M.ORE) && c < 0.07) w.throwBit(X + 0.5, Y + 0.5, Z + 0.5, rnd(-0.14, 0.14), rnd(0.2, 0.42), rnd(-0.14, 0.14), M.RUBBLE); else if (c < 0.12) this.actors.puff(X + 0.5, Y + 0.6, Z + 0.5, rnd(-3, 3), rnd(3, 8), rnd(-3, 3), rnd(0.4, 0.8), 0.55, rgb(DEF[m].cols[irnd(3) % DEF[m].cols.length]), 0, 22);
      }
    });
    if (hard && this.pressT % 5 === 0) { this.sfx("pick", { x: h.x, y: h.y, z: h.z }); for (let k = 0; k < 3; k++) this.actors.puff(h.x + 0.5, h.y + 1.2, h.z + 0.5, rnd(-5, 5), rnd(3, 8), rnd(-5, 5), 0.35, 0.22, rgb("#ffe6a0"), 2.4, 16); }
    if (soft && under > 9 && !n && this.pressT > 30 && this.pressT % 40 === 0) this.telling = this.v.shut.size ? "The spade takes only the SNOW, for as long as people are snowed in." : "That was all the snow. Let go, and press again to dig the ground."; if (theirs > 2 && !n) this.telling = "The spade goes round what they have built. To take it down, click it with the HAND."; if (n) { this.dust.x = h.x; this.dust.y = h.y + 3; this.dust.z = h.z; }
    if (gold) { this.v.note("golddug", h.x, h.y, h.z, gold); this.v.seenOf.gold ??= 1; }
    if (n) this.v.note("dug", h.x, h.y, h.z, n); else if (wet && this.pressT % 4 === 1) this.sfx("pourwet", { x: h.x, y: h.y, z: h.z });
    if (n) this.sfx(rock > n / 2 ? "pick" : "dig", { x: h.x, y: h.y, z: h.z }); if (ting && this.pressT % 3 === 1) this.sfx("ting", { x: h.x, y: h.y, z: h.z });
  }
  /* what comes out of the ground goes on the village pile */
  telling = ""; private snowy = false; private arm = 150; private nick = 16;
  private count() {
    const q = this.v.perks.has("spade") ? 2 : 1; this.arm = Math.min(150 * q, this.arm + 9 * q); this.nick = Math.min(16 * q, this.nick + 0.5 * q); const d = this.dust; if (++d.t < 18) return; d.t = 0; /* the more there is on the pile, the less of it anybody bothers to carry home */
    const S0 = this.v.stock, few = (k: "stone" | "gold", n: number) => (this.wishes.sandbox || d[k] < (k === "stone" ? d.s0 : d.g0) ? 1 : 1 / Math.max(1, S0[k] / n)); if (d.stone !== d.s0) { d.stone = d.s0 + (d.stone - d.s0) * few("stone", 40); d.s0 = d.stone; } if (d.gold !== d.g0) { d.gold = d.g0 + (d.gold - d.g0) * few("gold", 30); d.g0 = d.gold; }
    const st = Math.trunc(d.stone / 150), wd = Math.trunc(d.wood / 8); let au = Math.trunc(d.gold / 3), s = this.v.stock; d.stone -= st * 150; d.wood -= wd * 8; d.gold -= au * 3; d.s0 = d.stone; d.g0 = d.gold; if (au > 0 && this.v.perks.has("nose")) au *= 2;
    /* (something put back in the ground comes off the pile again) */
    if (st < 0) s.stone = Math.max(0, s.stone + st); if (wd < 0) s.wood = Math.max(0, s.wood + wd); if (au < 0) s.gold = Math.max(0, s.gold + au); if (au > 0) { s.gold += au; this.wishes.bag.push({ k: "gain", s: "gold", n: au, x: d.x, y: d.y + 4, z: d.z }); }
    if (st > 0) { s.stone += st; this.wishes.bag.push({ k: "gain", s: "stone", n: st, x: d.x, y: d.y, z: d.z }); this.v.note("stone", d.x, d.y, d.z, st); } if (wd > 0) { s.wood += wd; this.wishes.bag.push({ k: "gain", s: "wood", n: wd, x: d.x, y: d.y + 2, z: d.z }); }
  }
  /* boards and stones go down level with where the stroke began, so a drag across the water is a bridge */
  private strayed = false;
  private paint(h: Hit, m: number) {
    const w = this.v.w, { o, d } = this.ray(); if (!this.strokeFrom) return; const [fx, base, fz] = this.strokeFrom, now = performance.now(), L = this.last, A = this.rest;
    /* a stroke is a wall, standing on whatever ground there is, and a bridge where there is none. (a hand that stays where it is stacks) */
    const t = (base + 0.5 - o.y) / d.y, onPlane = Math.abs(d.y) > 0.03 && t > 0;
    let x = onPlane ? Math.floor(o.x + d.x * t) : h.px, z = onPlane ? Math.floor(o.z + d.z * t) : h.pz;
    if (this.shape !== "free") {
      const limit = this.shape === "wall" ? 60 : 31;
      let X = clamp(t < this.cam.far ? x : h.px, Math.max(0, fx - limit), Math.min(W - 1, fx + limit));
      let Z = clamp(t < this.cam.far ? z : h.pz, Math.max(0, fz - limit), Math.min(D - 1, fz + limit));
      if (this.shape !== "wall") {
        this.rect = [Math.min(X, fx), Math.min(Z, fz), Math.max(X, fx), Math.max(Z, fz), base];
        return;
      }
      const p = Math.abs(X - fx), q = Math.abs(Z - fz), a = Math.min(p, q), b = Math.max(p, q);
      if (b > 1 && Math.hypot(this.mx - this.px, this.my - this.py) > 7) { if (this.keys.has("ShiftLeft") || this.keys.has("ShiftRight") || a <= 1 + b * 0.08) { if (p < q) X = fx; else Z = fz; } /* (what was stacked while it was still thinking is taken back) */ if (this.stroke_.length) { const l = this.stroke_; for (let k = l.length - 3; k >= 0; k -= 3) if (w.m[l[k]] === l[k + 2]) w.put(l[k], l[k + 1]); this.stroke_ = []; } this.seg = this.course(fx, fz, X, Z, base); return; }
      if (this.seg || now - this.downAt < 480) return;
    }
    /* a pointer that has not stirred stays over the same spot, however high the stack under it has grown */
    if (L && A && Math.hypot(this.mx - A.mx, this.my - A.my) < 7 && Math.abs(this.yaw - A.yaw) < 0.02) { x = L[0]; z = L[2]; /* (a height that was asked for is kept) */ for (let q = 0; q < 2 && this.plane === null && !this.strayed && now - A.t > 700 && this.strokeY < H - 2; q++) { this.lay(x, this.strokeY, z, h, m); this.strokeY++; A.t += 250; } }
    else {
      /* on the move again: back down to the level the stroke began on, so that a bridge is a bridge */
      this.strokeY = base; this.rest = { mx: this.mx, my: this.my, t: now, yaw: this.yaw };
      if (Math.hypot(x - fx, z - fz) > 80) return;
      if (this.keys.has("ShiftLeft") || this.keys.has("ShiftRight")) { if (Math.abs(x - fx) > Math.abs(z - fz)) z = fz; else x = fx; }
      /* nobody draws a straight line with a mouse. what is nearly one is one, until it clearly isn't */
      else if (!this.bent) { const p = Math.abs(x - fx), q = Math.abs(z - fz), a = Math.min(p, q), b = Math.max(p, q); if (a > 2.5 + b * 0.09) this.bent = true; else if (b > 3) { if (p < q) x = fx; else z = fz; } }
      x = clamp(x, 0, W - 1); z = clamp(z, 0, D - 1); /* (a drag is a drag, however slow: only a hand that never went anywhere builds upwards) */ if (Math.hypot(x - fx, z - fz) >= 2) this.strayed = true;
    }
    this.lay(x, this.strokeY, z, h, m);
  }
  /* a floor, or four walls, from corner to corner: shown while it is dragged out, and built when the button comes up */
  shape: "wall" | "free" | "floor" | "walls" | "roof" = "wall"; seg: { l: [number, number, number, number][]; bridge: boolean; n: number } | null = null;
  /* over water, or on boards that are over water: that will be a bridge */
  wet(h: Hit) { const w = this.v.w, u = w.get(h.px, h.py - 2, h.pz); return this.plane === null && (LIQUID[h.m] > 0 || (h.m === M.PLANK || h.m === M.BRICK) && (!u || LIQUID[u] > 0)); }
  /* which blocks a stroke from here to there is made of: x, z, the bottom one and the top one */
  private course(x0: number, z0: number, x1: number, z1: number, base: number) {
    const w = this.v.w, F = this.v.hearth(), l: [number, number, number, number][] = [], steps: [number, number, number][] = [], line: [number, number][] = [[x0, z0]]; let x = x0, z = z0, gap = 0; const sx = Math.sign(x1 - x0), sz = Math.sign(z1 - z0), dx = Math.abs(x1 - x0), dz = Math.abs(z1 - z0); let e = dx - dz;
    while (x !== x1 || z !== z1) { if (e > 0 || e === 0 && dx) { x += sx; e -= 2 * dz; } else { z += sz; e += 2 * dx; } line.push([x, z]); if (line.length > 200) break; }
    const wet = (X: number, Z: number, g: number) => { const c = w.get(X, g + 1, Z); return c === M.WATER || c === M.ACID || c === M.HONEY || c === M.OIL; }; for (const [X, Z] of line) { const g = w.ground(X, Z); if (wet(X, Z, g) || g < base - 8) gap++; }
    /* (boards over water are a bridge already, and what is drawn on from there is more of it, level with it) */
    const on = (X: number, Z: number, y: number) => { const c = w.get(X, y, Z), u = w.get(X, y - 1, Z); return (c === M.PLANK || c === M.BRICK) && (!u || LIQUID[u] > 0 || u === M.ICE); }, more = this.plane === null && on(x0, z0, base - 1); if (more) base--;
    const bridge = gap > 2 || more || gap > 0 && line.length < 9;
    /* nobody means to stop one plank short: it goes on until it touches land, if that is a step or four away */
    if (bridge && line.length > 1) { const [ax, az] = line[Math.max(0, line.length - 6)], [bx, bz] = line[line.length - 1], L = Math.hypot(bx - ax, bz - az) || 1, dry = (X: number, Z: number) => { const g = w.ground(X, Z); return g >= base - 1 && !wet(X, Z, g); }, add: [number, number][] = []; if (!dry(bx, bz)) for (let k = 1; k < 7; k++) { const X = Math.round(bx + (bx - ax) / L * k), Z = Math.round(bz + (bz - az) / L * k); if (X < 1 || Z < 1 || X > W - 2 || Z > D - 2) break; add.push([X, Z]); if (dry(X, Z)) { line.push(...add); break; } } }
    const seen = new Set<number>(), r = bridge ? Math.max(1, Math.floor(this.size * 0.7 + 0.2)) : this.size > 4 ? 1 : 0;
    for (const [X0, Z0] of line) for (let q = -r; q <= r; q++) for (let p = -r; p <= r; p++) { if (!bridge && (p < 0 || q < 0)) continue; const X = X0 + p, Z = Z0 + q, k = Z * W + X; if (X < 0 || Z < 0 || X >= W || Z >= D || seen.has(k)) continue; seen.add(k); const s = this.v.siteAt(X, Z); if (s && s !== F) continue;
      if (bridge) { if (w.ground(X, Z) < base) l.push([X, Z, base, base]); /* (and where the bank is steeper than a step, there are steps) */ else if (q === 0 || p === 0) { const g = w.ground(X, Z); if (g === base + 2 || g === base + 3) steps.push([X, Z, g]); } continue; } const g = this.plane !== null ? base - 1 : w.ground(X, Z); if (Math.abs(g - base) > 16) continue; /* (round the campfire they are all the same height: it is the wind that has to be kept out) */ const near = Math.hypot(X - F.x - 3, Z - F.z - 3) < 14; l.push([X, Z, g + 1, Math.min(H - 2, Math.max(g + this.tall, near && g > F.y - 7 ? F.y + 4 : 0))]); }
    for (const [X, Z, g] of steps) for (const [p, q] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const c = l.find(o => o[0] === X + p && o[1] === Z + q && o[2] === base); if (c) c[3] = Math.max(c[3], g - 1); }
    return { l, bridge, n: line.length };
  }
  rect: [number, number, number, number, number] | null = null;
  get tall() { return this.shape === "roof" ? 5 + this.size * 2 : this.shape === "walls" || this.shape === "wall" ? 2 + this.size : 1; }
  reshape() { const L = ["wall", "floor", "walls", "roof", "free"] as const; this.shape = L[(L.indexOf(this.shape) + 1) % 5]; this.rect = null; this.seg = null; play("click"); }
  private raiseUp(m: number) {
    const R = this.rect, S = this.seg, w = this.v.w; this.rect = this.seg = null; if (!R && !S) return; let n = 0;
    const one = (X: number, Y: number, Z: number) => { if (!w.inside(X, Y, Z)) return; const c = w.get(X, Y, Z); if (c === m || (FLOOR[c] && c !== M.SNOW) || this.v.folk.some(f => f.mode === "ground" && Math.abs(f.x - X - 0.5) < 0.9 && Math.abs(f.z - Z - 0.5) < 0.9 && Y >= f.y - 0.5 && Y < f.y + 5)) return; this.was(at(X, Y, Z), m); w.put(at(X, Y, Z), m); n++; if (Math.random() < 0.08) this.actors.puff(X + 0.5, Y + 1, Z + 0.5, rnd(-1.5, 1.5), rnd(1, 3), rnd(-1.5, 1.5), 0.4, 0.3, rgb(DEF[m].cols[2] ?? DEF[m].cols[0]), 0, 9); };
    if (S) { for (const [X, Z, a, b] of S.l) for (let Y = a; Y <= b; Y++) one(X, Y, Z); if (n) { const [X, Z, Y] = S.l[S.l.length >> 1]; this.sfx("build", { x: X, y: Y, z: Z }); this.sfx("thud", { x: X, y: Y, z: Z }, 1); this.v.note("painted", X, Y, Z, n, undefined, String(m)); for (const [p, q] of [S.l[0], S.l[S.l.length - 1]]) this.wishes.act(this.tool, p, q); } return; }
    const [x0, z0, x1, z1, y0] = R!; if (this.shape === "roof") { for (let Z = z0; Z <= z1; Z++) for (let X = x0; X <= x1; X++) { one(X, y0 + this.tall, Z); if ((X === x0 || X === x1) && (Z === z0 || Z === z1)) for (let Y = y0 + this.tall - 1; Y > 1 && !(FLOOR[w.get(X, Y, Z)] && Y < y0); Y--) one(X, Y, Z); } } else for (let Z = z0; Z <= z1; Z++) for (let X = x0; X <= x1; X++) { if (this.shape === "walls" && X > x0 && X < x1 && Z > z0 && Z < z1) continue; for (let k = 0; k < this.tall; k++) one(X, y0 + k, Z); /* (on a slope it goes down to the ground, and no daylight under it) */ if (this.plane === null) for (let k = 1; k < 7 && !FLOOR[w.get(X, y0 - k, Z)]; k++) one(X, y0 - k, Z); }
    if (n) { const X = (x0 + x1) >> 1, Z = (z0 + z1) >> 1; this.sfx("build", { x: X, y: y0, z: Z }); this.sfx("thud", { x: X, y: y0, z: Z }, 1); this.v.note("painted", X, y0, Z, n, undefined, String(m)); this.wishes.act(this.tool, X, Z); }
  }
  private lay(x: number, Y0: number, z: number, h: Hit, m: number) {
    const w = this.v.w, sz = this.shape === "wall" ? Math.min(2, this.size) : this.size, r = sz * 0.7 + 0.2, R = Math.ceil(r), th = this.thick(); let n = 0;
    this.stroke({ ...h, x, y: Y0, z }, (cx, cy, cz) => {
      for (let q = -R; q <= R; q++) for (let p = -R; p <= R; p++) for (let y = 0; y < th; y++) {
        if (Math.max(Math.abs(p), Math.abs(q)) > r) continue; const X = cx + p, Y = cy - y, Z = cz + q; if (!w.inside(X, Y, Z)) continue; const c = w.get(X, Y, Z);
        if (c === m || (FLOOR[c] && c !== M.SNOW)) continue; if (this.v.folk.some(f => f.mode === "ground" && Math.abs(f.x - X - 0.5) < 0.9 && Math.abs(f.z - Z - 0.5) < 0.9 && Y >= f.y - 0.5 && Y < f.y + 5)) continue;
        this.was(at(X, Y, Z), m); w.put(at(X, Y, Z), m); n++; if (Math.random() < 0.1) this.actors.puff(X + 0.5, Y + 1, Z + 0.5, rnd(-1.5, 1.5), rnd(1, 3), rnd(-1.5, 1.5), 0.4, 0.3, rgb(DEF[m].cols[2] ?? DEF[m].cols[0]), 0, 9);
      }
    });
    if (n) { this.sfx("build", { x, y: Y0, z }); this.v.note("painted", x, Y0, z, n, undefined, String(m)); this.wishes.act(this.tool, x, z); }
  }
  private rest: { mx: number; my: number; t: number; yaw: number } | null = null;
  private skin(h: Hit, m: number) {
    const w = this.v.w, r = this.radius + 0.4; let n = 0;
    this.stroke(h, (cx, cy, cz) => { const R = Math.ceil(r); for (let q = -R; q <= R; q++) for (let p = -R; p <= R; p++) { if (p * p + q * q > r * r || !w.inside(cx + p, 0, cz + q)) continue; for (let y = Math.min(H - 2, cy + 3); y > cy - 4 && y > 0; y--) { const c = w.get(cx + p, y, cz + q); if (!FLOOR[c]) continue; if (!FLOOR[w.get(cx + p, y + 1, cz + q)] && c !== m && c !== M.GOLD && c !== M.LAMP && KINDS[c] === KIND.SOLID || c === M.SAND || c === M.RUBBLE || c === M.SNOW) { this.was(at(cx + p, y, cz + q), m); w.set(cx + p, y, cz + q, m); n++; } break; } } });
    if (n) this.sfx("place", { x: h.x, y: h.y, z: h.z });
  }
  private light(h: Hit) {
    if (this.pressT % 3 !== 1) return; const w = this.v.w, F = this.v.hearth();
    /* the first match anybody strikes lights what it was meant to light, and not the woodpile beside it */
    if (this.wishes.open.some(q => q.id === "fire" && !q.done) && Math.hypot(h.x - F.x - 3, h.z - F.z - 3) < 13) h = { ...h, x: F.x + 3, y: F.y + 1, z: F.z + 3, px: F.x + 3, py: F.y + 2, pz: F.z + 3 };
    const r = Math.min(3, 1 + this.size * 0.4); let hot = false;
    for (let y = -2; y <= 2; y++) for (let z = -3; z <= 3; z++) for (let x = -3; x <= 3; x++) { if (Math.hypot(x, y, z) > r || !w.inside(h.x + x, h.y + y, h.z + z)) continue; const i = at(h.x + x, h.y + y, h.z + z), m = w.m[i]; if (BURN[m] > 0.08 && (BURN[m] > 0.4 || Math.random() < 0.5)) { w.ignite(i); hot = true; } else if (m === M.THERMITE) { w.put(i, M.BURNTHERMITE); hot = true; } else if (m === M.SNOW || m === M.ICE) w.put(i, M.WATER); }
    if (!w.get(h.px, h.py, h.pz)) w.set(h.px, h.py, h.pz, M.FIRE, 12); for (const f of this.v.folk) if (f.mode === "ground" && !f.burning && Math.hypot(f.x - h.px - 0.5, f.y + 2 - h.py, f.z - h.pz - 0.5) < 1.6) f.burning = 90;
    if (this.pressT < 4 || hot && this.pressT % 12 === 1) this.sfx("ignite", { x: h.x, y: h.y, z: h.z }); for (let k = 0; k < 3; k++) this.actors.puff(h.px + rnd(0, 1), h.py + 0.4, h.pz + rnd(0, 1), rnd(-1, 1), rnd(2, 5), rnd(-1, 1), 0.5, 0.3, rgb("#ffb040"), 2.6, 0);
  }
  private click(h: Hit) {
    const v = this.v, w = v.w, x = h.px, z = h.pz, y = h.py, P = { x, y, z };
    switch (this.tool) {
      case "firework": v.rocket(h.x + 0.5, h.z + 0.5); break; case "rain": v.cloud(h.x, h.z, "rain"); this.sfx("whoosh", P); break; case "snow": v.cloud(h.x, h.z, "snow"); this.sfx("whoosh", P); break; case "lightning": v.bolt(h.x, h.z); break;
      case "meteor": v.meteor(h.x, h.z, 9); break; case "nuke": v.nuke(h.x, h.z); break; case "duck": { const d = v.addDuck(x + 0.5, z + 0.5, Math.min(90, y + 9)); d.flap = 60; this.sfx("quack", P); break; }
      case "peasant": { if (v.folk.length > 38) { play("no"); break; } const f = v.addFolk(x, z, Math.min(94, y + 34)); f.chute = 1; v.say(f, "spawn", true); this.sfx("chute", P); break; }
      case "berry": { const g = w.ground(x, z, Math.min(H - 1, y + 1)); if (g < 1 || LIQUID[w.get(x, g + 1, z)]) { play("no"); break; } v.newBush(x, g + 1, z); this.sfx("bloom", P); break; }
      case "lamp": { if (LIQUID[h.m] || FLOOR[w.get(x, y + 3, z)]) { play("no"); break; } for (let k = 0; k < 4; k++) w.set(x, y + k, z, M.WOOD); w.set(x, y + 4, z, M.LAMP); w.set(x, y + 5, z, M.TILE); this.v.note("lamp", x, y, z); this.sfx("place", P); break; }
      case "spring": case "drain": case "cloner": { const m = this.tool === "spring" ? M.FAUCET : this.tool === "drain" ? M.DRAIN : M.CLONER; for (let q = 0; q < 2; q++) for (let p = 0; p < 2; p++) for (let k = 0; k < 2; k++) if (w.inside(x + p, y + k, z + q) && !FLOOR[w.get(x + p, y + k, z + q)]) w.set(x + p, y + k, z + q, m); this.sfx("place", P); break; }
    }
  }

  /* ---- every frame ---- */
  /* At grass level the intended eye position can land on a tree trunk or a
     cliff. Give up a little zoom along the same sight line before resorting
     to lifting the eye straight up and losing the point under the cursor. */
  private easeBack(c: THREE.Vector3, lift: number) {
    const a = this.pivot;
    if (!a || this.dist === a.startDist) return false;
    const line = V().set(c.x - a.groundX, c.y + lift - (a.focusY - a.height), c.z - a.groundZ);
    const limit = Math.min(7, line.length() - 2, Math.abs(this.dist - a.startDist) * 2);
    if (limit <= 0) return false;
    line.normalize().multiplyScalar(Math.sign(a.startDist - this.dist));
    for (let k = 1; k <= 24; k++) {
      const t = k * limit / 24, x = c.x + t * line.x, z = c.z + t * line.z;
      if (c.y + lift + t * line.y < Math.max(3, this.v.w.ground(Math.floor(x), Math.floor(z)) + 2.5)) continue;
      const f = this.f.clone().addScaledVector(line, t);
      if (f.x !== boundX(f.x) || f.z !== boundZ(f.z) || f.y < 6 || f.y > H - 2) return false;
      c.addScaledVector(line, t); this.f.copy(f); this.tf.copy(f); this.over0 = [f.x, f.z, f.y];
      return true;
    }
    return false;
  }
  private hillLift(c: THREE.Vector3, dt: number) {
    const w = this.v.w, ground = w.ground(Math.floor(c.x), Math.floor(c.z));
    /* During a drag or zoom, maintain the elevation we picked from.
       Only the camera's own safety clearance can override that plane. */
    const lift = (this.panning || this.pinch) && this.pivot ? this.pivot.lift : this.zoomLift;
    if (lift !== null && !this.follow && !this.carrying) {
      const needed = Math.max(ground + 2.5, 3) - c.y;
      return this.hoist = needed <= lift || this.easeBack(c, lift) ? lift : needed;
    }
    const floor = Math.max(0, ground + 3.5 - c.y, 3 - c.y);
    let want = floor;
    for (let k = 0; k < 8; k++) {
      const a = k * Math.PI / 4, x = Math.round(c.x + Math.cos(a) * 4), z = Math.round(c.z + Math.sin(a) * 4);
      want = Math.max(want, w.ground(x, z) + 2.5 - c.y);
    }
    this.hoist += (want - this.hoist) * Math.min(1, dt * 9);
    return Math.max(floor, this.hoist);
  }
  private edge = 0;
  look(dt: number) {
    if (this.enabled) {
      this.gesture();
      const k = this.keys, sp = this.dist * dt * 0.75 * (k.has("ShiftLeft") || k.has("ShiftRight") ? 2.2 : 1); let mx = 0, my = 0;
      if (k.has("KeyW") || k.has("ArrowUp")) my += 1; if (k.has("KeyS") || k.has("ArrowDown")) my -= 1; if (k.has("KeyA") || k.has("ArrowLeft")) mx += 1; if (k.has("KeyD") || k.has("ArrowRight")) mx -= 1;
      if (mx || my) { const step = sp / Math.hypot(mx, my); this.pan(mx * step, my * step); }
      if (k.has("KeyQ")) this.turn(dt * 1.7, 0); if (k.has("KeyE")) this.turn(-dt * 1.7, 0); if (k.has("KeyR")) this.turn(0, dt); if (k.has("KeyF")) this.turn(0, -dt);
      /* with something in the hand, the edge of the picture is a way of going further */
      const full = this.held || this.scoop.length || this.placing && (!this.touch || this.down), R = this.el.getBoundingClientRect(), E = this.touch ? 46 : 38, ex = this.mx - R.left < E ? 1 : R.right - this.mx < E ? -1 : 0, ey = this.my - R.top < E ? 1 : R.bottom - this.my < E ? -1 : 0;
      this.edge = full && !this.navigating && this.inside && (ex || ey) ? this.edge + dt : 0; if (this.edge > 0.22) { const q = Math.min(1, (this.edge - 0.22) * 2.5) * sp; this.pan(ex * q, ey * q); if (this.held) this.follow = 0; }
      if (k.has("Equal") || k.has("NumpadAdd")) this.zoom(1 - dt * 1.2); if (k.has("Minus") || k.has("NumpadSubtract")) this.zoom(1 + dt * 1.2);
    }
    if (this.follow) { const f = this.v.folk.find(q => q.id === this.follow); if (f) this.tf.set(f.x, f.y + 3, f.z); else this.follow = 0;
      const F = this.flight; if (F && this.follow && f && f.mode === "ground") { F.t += dt; if (F.t > 1.5) { this.follow = 0; this.tf.copy(F.back); this.flight = null; } } else if (!this.follow) this.flight = null; }
    else if (this.sky) this.tf.y = this.sky;
    else if (this.on && !this.poked) { /* (it goes by the ground as it was when the eye last moved, or it would sink into every hole it digs) */
      const x = clamp(this.tf.x | 0, 0, W - 1), z = clamp(this.tf.z | 0, 0, D - 1); if (Math.hypot(this.tf.x - this.over0[0], this.tf.z - this.over0[1]) > 0.6) this.over0 = [this.tf.x, this.tf.z, this.ground(x, z)]; this.tf.y += (this.over0[2] - this.tf.y) * Math.min(1, dt * 2.4); }
    this.centre(dt); const e = this.reduced ? 1 : 1 - Math.exp(-dt * 13); this.f.lerp(this.tf, e); this.yaw += (this.tyaw - this.yaw) * e; this.pitch += (this.tpitch - this.pitch) * e; this.dist += (this.tdist - this.dist) * e;
    this.keepPoint(dt);
    this.back += ((this.held || this.scoop.length ? Math.max(0, this.lift - 6) * 1.25 : 0) - this.back) * Math.min(1, dt * 3);
    const s = this.v.shake, t = this.v.tick * 0.9, cp = Math.cos(this.pitch), c = this.cam.position, dist = this.dist + this.back;
    c.set(this.f.x + Math.sin(this.yaw) * cp * dist, this.f.y + Math.sin(this.pitch) * dist, this.f.z + Math.cos(this.yaw) * cp * dist);
    const lift = this.clearance = this.hillLift(c, dt);
    c.y += lift;
    if (!this.reduced && s > 0.02) { c.x += Math.sin(t * 7.1) * s * 0.4; c.y += Math.sin(t * 9.3) * s * 0.4; c.z += Math.cos(t * 8.2) * s * 0.3; }
    this.cam.lookAt(this.f.x, this.f.y + aimRise(lift, this.back), this.f.z); if (this.orbit && !this.reduced) this.tyaw += this.orbit * dt; this.cam.updateMatrixWorld(); this.peeking(dt); this.looming(dt);
  }
  /* the ring on the ground, the plumb line, what is in the hand */
  /* the hand. it has been in charge all along, and it is time somebody saw it */
  gl = { p: new THREE.Vector3(), g: 0, s: 1, on: 0, t: 0, lean: 0, nod: 0 };
  glove(b: Boxes, t: number) {
    if (this.blueprint) return;
    const G = this.gl, dt = clamp(t - G.t, 0, 0.1), P = V(), h = this.hit, pr = this.prey, S = clamp(this.dist / 66, 0.66, this.held || this.cloud || this.overCloud ? 1.6 : 1.05); G.t = t; let want = 0, grip = 0, s = S, x = false;
    if (this.held) { const q = this.held.b; P.set(q.x, q.y + q.tall * 0.86 + 0.4, q.z); want = grip = 1; s = S * 1.15; }
    else if (this.cloud) { const c = this.cloud; P.set(c.x, c.y + (c.kind === "storm" ? 7 : 3), c.z); want = grip = 1; s = S * 2.2; }
    else if (this.scoop.length) { P.copy(this.scoopAt); P.y += Math.cbrt(this.scoop.length) * 0.62; want = 1; grip = 0.8; }
    else if (this.on && this.tool === "hand" && !this.touch && !this.placing && this.inside && !this.panning && !this.turning) { const k = this.overCloud; if (k) { P.set(k.x, k.y + 9, k.z); want = 1; s = S * 2; } else if (pr) { const q = pr.b; P.set(q.x, q.y + q.tall + 1.5 + Math.sin(t * 5) * 0.3, q.z); want = 1; grip = 0.25; s = S * 0.85; } else if (h) { P.set(h.px + 0.5, h.py + 1.4 + Math.sin(t * 2.2) * 0.2, h.pz + 0.5); want = 1; grip = this.over_ ? 0.05 : 0.2; s = S * 0.78; } }
    G.on += clamp(want - G.on, -dt * 7, dt * 7); if (G.on <= 0.02) return; if (!want) P.copy(G.p); if (G.on < 0.2 && want) G.p.copy(P); const f = Math.min(1, dt * (this.held || this.cloud ? 30 : 20)), ox = G.p.x, oy = G.p.y, oz = G.p.z; G.p.lerp(P, f); G.g += (grip - G.g) * Math.min(1, dt * 14); G.s += (s - G.s) * Math.min(1, dt * 10);
    /* it hangs down out of the sky as it is seen from here, and trails a bit when it is in a hurry */
    const e = this.cam.matrixWorld.elements, R = V().set(e[0], e[1], e[2]), U = V().set(e[4], e[5], e[6]), B = V().set(e[8], e[9], e[10]), D0 = V().set(G.p.x - ox, G.p.y - oy, G.p.z - oz).multiplyScalar(dt > 0 ? 0.012 / dt : 0); G.lean += (clamp(-D0.dot(R), -0.6, 0.6) - G.lean) * Math.min(1, dt * 9); void x;
    U.lerp(V().set(0, 1, 0), 0.35).normalize(); B.addScaledVector(U, -B.dot(U)).normalize(); R.crossVectors(U, B); const c = Math.cos(G.lean + 0.16), n = Math.sin(G.lean + 0.16), r2 = R.clone().multiplyScalar(c).addScaledVector(U, -n), u2 = U.clone().multiplyScalar(c).addScaledVector(R, n), k = G.s * G.on, M4 = [r2.x * k, r2.y * k, r2.z * k, 0, u2.x * k, u2.y * k, u2.z * k, 0, B.x * k, B.y * k, B.z * k, 0, G.p.x, G.p.y, G.p.z, 1], g = G.g;
    const skin = rgb("#ea9a62"), dark = rgb("#cf7a48"), cuff = rgb("#fff6e6"), gold = rgb("#ffcf3a"), blue = rgb("#5a49c8"), q = (X: number, Y: number, Z: number, a: number, d: number, z: number, C: ArrayLike<number>, rx = 0, py = 0, pz = 0, rz = 0, px = 0) => b.part(M4, X, Y, Z, a, d, z, C, 1, rx, py, pz, rz, px);
    q(0, 2.55, 0, 3, 2.3, 1.2, skin); q(0, 2.7, 0.62, 2.2, 1.3, 0.16, dark); q(0, 3.95, 0, 2.2, 0.6, 1.05, skin); q(0, 4.6, 0, 3.1, 0.95, 1.8, cuff); q(0, 5.9, 0, 2.7, 1.8, 1.5, blue); q(0, 5.2, 0, 2.8, 0.3, 1.6, gold); q(0.85, 4.6, 0.95, 0.5, 0.5, 0.2, gold);
    /* four fingers, two joints each, and a thumb that has its own ideas */
    for (let i = 0; i < 4; i++) { const X = -1.14 + i * 0.76, L = [0.8, 1.0, 0.92, 0.7][i], a = 0.12 + g * 0.75 + Math.sin(t * 2.4 + i) * 0.05 * (1 - g), sp = (i - 1.5) * 0.09 * (1 - g); q(X, 1.65 - L / 2, 0, 0.68, L, 0.8, skin, -a, 1.65, 0, sp, X); const y1 = 1.65 - Math.cos(a) * L, z1 = Math.sin(a) * L; q(X + Math.sin(sp) * L, y1 - 0.3, z1 * -1, 0.64, 0.66, 0.74, dark, a * 0.9, y1, -z1, sp, X); }
    q(1.8 - g * 0.2, 2.25, 0.35, 0.8, 1.5, 0.85, skin, 0.35 * g, 2.9, 0.2, 0.55 - g * 0.6, 1.4); q(2.05 - g * 0.75, 1.25, 0.55 + g * 0.2, 0.72, 0.75, 0.75, dark, 0.2, 1.6, 0.4, 0.35 - g * 0.5, 1.9);
  }
  private nextAhead = 0;
  draw(b: Boxes, bits: Boxes, t: number, al: number) {
    if (this.blueprint) return;
    for (let k = 0; k < this.scoop.length; k++) { const c = rgb(DEF[this.scoop[k]].cols[k % DEF[this.scoop[k]].cols.length]), r = Math.cbrt(this.scoop.length) * 0.62, a = k * 2.4, y = 1 - (2 * (k + 0.5)) / this.scoop.length, q = Math.sqrt(1 - y * y) * r * Math.cbrt((k % 7 + 1) / 7); bits.box(this.scoopAt.x + Math.cos(a) * q, this.scoopAt.y + y * r, this.scoopAt.z + Math.sin(a) * q, 0.9, 0.9, 0.9, c[0], c[1], c[2]); }
    if (!this.on) return;
    if (this.held && "goose" in this.held.b && (this.held.b as Duck).goose?.gone) this.held = null;
    this.guess(); if (this.arc) { const A = this.arc; A.p.forEach((q, k) => { const s = 0.62 - k / (A.p.length + 1) * 0.25; bits.box(q[0], q[1], q[2], s, s, s, 1, 0.92, 0.5, 2 + 0.5 * Math.sin(t * 14 - k)); }); this.ring(b, A.x, A.y + 0.1, A.z, 2.6, t * 3, [1.7, 1.2, 0.2]); this.ring(b, A.x, A.y + 0.1, A.z, 1.3, -t * 3, [1.7, 0.4, 0.15]); }
    /* A render can span several ticks at fast-forward speed. */
    if (!this.v.ahead || this.v.tick >= this.nextAhead) { this.nextAhead = this.v.tick + 20; const c = this.cam, e = c.position, d = V().set(rnd(-0.3, 0.5), 0.66, 0.5).unproject(c).sub(e).normalize().multiplyScalar(Math.max(46, this.dist * 0.72)).add(e); this.v.ahead = [d.x, Math.max(d.y, 30), d.z]; }
    /* a target, painted on the grass */
    for (const q of this.wishes.open) if (q.ring && !q.done) { const [x, z, r] = q.ring(), R = Math.ceil(r), up = 1 + Math.sin(t * 3) * 0.12; for (let c = -R; c <= R; c++) for (let a = -R; a <= R; a++) { const d = Math.hypot(a, c); if (d > r + 0.3 || x + a < 0 || z + c < 0 || x + a >= W || z + c >= D) continue; const g = this.v.w.ground(x + a, z + c), red = ((d / r) * 3 | 0) % 2 === 0; b.box(x + a + 0.5, g + 1.08, z + c + 0.5, 0.94, 0.16, 0.94, ...(red ? [0.95, 0.2, 0.16] : [1, 0.96, 0.9]) as [number, number, number], 1.25 * up); } }
    for (const m of this.v.meteors) if (!m.hit && m.gx !== undefined) { const g = this.v.w.ground(clamp(m.gx | 0, 0, W - 1), clamp(m.gz! | 0, 0, D - 1)); this.ring(b, m.gx, g + 1.1, m.gz!, 3 + Math.max(0, (m.y - g) * 0.09), t * 2, [1.6, 0.16, 0.08]); }
    { const c = this.cloud ?? this.overCloud; if (c) this.ring(b, c.x, this.v.w.ground(clamp(c.x | 0, 0, W - 1), clamp(c.z | 0, 0, D - 1)) + 1.1, c.z, c.kind === "storm" ? (c.wee ? 10 : 16) : 8, t, [0.8, 0.95, 1.2]); if (this.cloud) return; }
    const w = this.v.w, line = (x: number, y0: number, z: number, y1: number, g = 0.9) => { for (let y = Math.ceil(y1); y < y0; y += 1.4) b.box(x, y, z, 0.16, 0.7, 0.16, 1, 0.9, 0.55, 1 + g); };
    const shadow = (B: { x: number; y: number; z: number }, r: number) => { const g = w.ground(clamp(B.x | 0, 0, W - 1), clamp(B.z | 0, 0, D - 1), clamp(B.y | 0, 0, H - 1)); const y = Math.max(g + 1, 0), k = 1 + 0.12 * Math.sin(t * 6), wet = LIQUID[w.get(clamp(B.x | 0, 0, W - 1), g + 1, clamp(B.z | 0, 0, D - 1))]; this.ring(b, B.x, y, B.z, r * k, t, wet ? [0.5, 0.9, 1.3] : [1.3, 0.95, 0.25]); this.ring(b, B.x, y, B.z, r * k + 0.35, t, [0.12, 0.05, 0.2]); this.ring(b, B.x, y, B.z, 0.5, -t * 2, [1.6, 1.4, 0.7]);
      /* where it will come down, plain to see on sand and on snow as well */
      for (let q = Math.ceil(g + 1.2); q < B.y - 0.3; q += 1.4) { b.box(B.x, q, B.z, 0.5, 0.7, 0.5, 0.14, 0.06, 0.22, 0.75); b.box(B.x, q, B.z, 0.3, 0.9, 0.3, 1.3, 0.95, 0.3, 1.9); } };
    if (this.placing) { if (!this.touch || this.down) this.ghost(b, t); return; }
    if (this.held) { shadow(this.held.b, 2.1); return; } if (this.scoop.length) { shadow(this.scoopAt, 1.8); return; }
    void al;
    if (this.prey && this.tool === "hand") { const p = this.prey.b, h = this.prey.kind === "folk" ? 0 : 0; this.ring(b, p.x, p.y + 0.25 + h, p.z, this.prey.kind === "goat" ? 2.3 : 1.6, t, [1, 0.95, 0.6]); return; }
    if (this.over_ && !this.down) { const s = this.over_; for (const [a, c] of [[s.x - 0.6, s.z - 0.6], [s.x + s.w + 0.6, s.z - 0.6], [s.x - 0.6, s.z + s.d + 0.6], [s.x + s.w + 0.6, s.z + s.d + 0.6]]) { const g = Math.max(s.y, w.ground(clamp(a | 0, 0, W - 1), clamp(c | 0, 0, D - 1), clamp(s.y + 4, 1, H - 1))) + 1; b.box(a, g + 0.7, c, 0.36, 1.5, 0.36, 1, 0.86, 0.3, 1.8); } }
    const h = this.hit; if (!h || this.tool === "camera" || (this.touch && !this.down)) return;
    const T = TOOL[this.tool];
    if (T.how === "hand") { if (this.loose(h.m)) this.ring(b, h.px + 0.5, h.py + 0.1, h.pz + 0.5, 1.4 + this.size * 0.3, t, [1, 1, 1], h); return; }
    if (T.how === "paint") {
      const r = this.shape === "free" ? Math.floor(this.size * 0.7 + 0.2) : this.shape === "wall" && this.down ? Math.floor(Math.min(2, this.size) * 0.7 + 0.2) : 0, Y = this.down && this.strokeFrom ? this.strokeY + (this.rest && !this.strayed && performance.now() - this.rest.t > 120 ? 1 : 0) : LIQUID[h.m] ? h.y : h.py, c = rgb(DEF[T.mat!].cols[0]); let X = h.px, Z = h.pz; if (this.down && this.last) { X = this.last[0]; Z = this.last[2]; }
      if (this.seg && this.down) { for (const [X, Z, y0, y1] of this.seg.l) for (let y = y0; y <= y1; y++) if (y === y1 || y === y0 || (X + Z + y) % 2) b.box(X + 0.5, y + 0.5, Z + 0.5, 0.88, 0.88, 0.88, c[0] * 1.5 + 0.1, c[1] * 1.5 + 0.16, c[2] * 1.5 + 0.1, 0.86); return; }
      if (this.rect && this.down && this.shape === "roof") { const [x0, z0, x1, z1, y0] = this.rect, T1 = this.tall; for (let q = z0; q <= z1; q++) for (let p = x0; p <= x1; p++) { const e = (p === x0 || p === x1) && (q === z0 || q === z1); b.box(p + 0.5, y0 + T1 + 0.5, q + 0.5, 0.88, 0.88, 0.88, c[0] * 1.5 + 0.1, c[1] * 1.5 + 0.16, c[2] * 1.5 + 0.1, (p + q) % 2 || p === x0 || p === x1 || q === z0 || q === z1 ? 0.8 : 0.4); if (e) for (let y = y0 + T1 - 1; y > w.ground(p, q, Math.min(H - 1, y0 + T1 - 1)); y--) b.box(p + 0.5, y + 0.5, q + 0.5, 0.88, 0.88, 0.88, c[0] * 1.5 + 0.1, c[1] * 1.5 + 0.16, c[2] * 1.5 + 0.1, 0.8); } this.height = 0; return; }
      if (this.rect && this.down) { const [x0, z0, x1, z1, y0] = this.rect, k1 = this.tall - 1; for (let q = z0; q <= z1; q++) for (let p = x0; p <= x1; p++) { const e = p === x0 || p === x1 || q === z0 || q === z1; if (!e && (this.shape === "walls" || (p + q) % 3)) continue; for (const k of k1 && e ? [0, k1] : [0]) b.box(p + 0.5, y0 + k + 0.5, q + 0.5, 0.86, 0.86, 0.86, c[0] * 1.4, c[1] * 1.4, c[2] * 1.4, 0.62); } for (const [p, q] of [[x0, z0], [x1, z0], [x0, z1], [x1, z1]]) { const g = w.ground(p, q); if (y0 - g > 2) line(p + 0.5, y0 - 0.6, q + 0.5, g + 1.2, 0.8); } this.height = Math.max(0, y0 - w.ground(x0, z0) - 1); return; }
      for (let q = -r; q <= r; q++) for (let p = -r; p <= r; p++) if (Math.abs(p) === r || Math.abs(q) === r) b.box(X + p + 0.5, Y + 0.5, Z + q + 0.5, 0.86, 0.86, 0.86, c[0] * 1.4, c[1] * 1.4, c[2] * 1.4, 0.62);
      /* how high is it? a plumb line at each corner, and a ring where they touch */
      let g = Math.min(H - 1, Y - 1); while (g > 0 && ((!FLOOR[w.get(X, g, Z)] && !LIQUID[w.get(X, g, Z)]) || w.get(X, g, Z) === T.mat)) g--; this.height = Math.max(0, Y - g - 1); this.over = LIQUID[w.get(X, g, Z)] ? "water" : "ground";
      if (this.height > 1) { for (const [p, q] of [[-r, -r], [r, -r], [-r, r], [r, r]]) line(X + p + 0.5, Y - 0.6, Z + q + 0.5, g + 1.2, 0.8); this.ring(b, X + 0.5, g + 1, Z + 0.5, r + 1.4, t, [1, 0.85, 0.35]); }
      /* and a bit of squared paper round it, to see what lines up with what */
      this.wide = r * 2 + 1; const G = r + 5; for (let q = -G; q <= G; q++) for (let p = -G; p <= G; p++) { if (Math.max(Math.abs(p), Math.abs(q)) <= r || Math.hypot(p, q) > G || (X + p) % 2 || (Z + q) % 2) continue; const x0 = X + p, z0 = Z + q; if (x0 < 0 || z0 < 0 || x0 >= W || z0 >= D) continue; const same = this.height === 0 && w.ground(x0, z0) + 1 === Y; b.box(x0 + 0.5, Y + 0.06, z0 + 0.5, 0.2, 0.08, 0.2, same ? 0.5 : 1, 1, same ? 0.6 : 1, 1.3 * (1 - Math.hypot(p, q) / (G + 3))); }
      return;
    }
    const col: [number, number, number] = T.how === "dig" ? [1, 0.55, 0.3] : T.how === "match" ? [1, 0.6, 0.15] : T.mat ? ([...rgb(DEF[T.mat].cols[0])].map(q => q * 1.2 + 0.12) as [number, number, number]) : [1, 0.95, 0.7], r = T.how === "click" ? (T.id === "rain" || T.id === "snow" ? 9 : T.id === "meteor" ? 6 : T.id === "nuke" ? 20 : 1.5) : T.how === "match" ? 1.2 : this.radius + 0.4;
    this.ring(b, h.px + 0.5, h.py + 0.1, h.pz + 0.5, r, t, col, T.how === "click" && r > 5 ? undefined : h);
    if (T.how === "pour" && !this.down) line(h.px + 0.5, Math.min(H + 6, h.py + 12), h.pz + 0.5, h.py + 1.4, 0.4);
  }
  /* how far the thing in hand is off the ground: for the label beside the pointer */
  height = 0; over = "ground"; wide = 1;
  /* going round something by itself, so many radians a second; and how high the lift is */
  orbit = 0; get high() { return this.lift; }
  private ghost(b: Boxes, t: number) {
    const f = this.spot; if (!f) return; const w = this.v.w, H0 = this.hit;
    /* a trail of crumbs, when it is not where the pointer is */
    if (H0 && f.ok) { const X = f.x + f.w / 2, Z = f.z + f.d / 2, L = Math.hypot(X - H0.px, Z - H0.pz); if (L > 5) for (let q = 1; q < L - 2; q += 1.6) { const x = H0.px + ((X - H0.px) * q) / L, z = H0.pz + ((Z - H0.pz) * q) / L; b.box(x, w.ground(clamp(x | 0, 0, W - 1), clamp(z | 0, 0, D - 1)) + 1.6 + Math.sin(t * 6 - q * 0.8) * 0.3, z, 0.55, 0.3, 0.55, 0.5, 1.4, 0.6, 1.8); } }
    const p = f.plan, ok = f.ok, k = 0.86 + Math.sin(t * 5) * 0.08;
    for (const c of p.cells) {
      const [a, q] = turnPlan(p, f.rot, c[0], c[2]), X = f.x + a + 0.5, Z = f.z + q + 0.5; if (c[3] === M.EMPTY) continue; if (((c[0] + c[1] + c[2]) & 1) && c[1] > 0) continue; const col = rgb(DEF[c[3]].cols[0]);
      if (ok) b.box(X, f.y + c[1] + 0.5, Z, 0.9, 0.9, 0.9, col[0] * 0.6 + 0.12, col[1] * 0.6 + 0.42, col[2] * 0.6 + 0.3, k); else b.box(X, f.y + c[1] + 0.5, Z, 0.9, 0.9, 0.9, col[0] * 0.3 + 0.75, col[1] * 0.3 + 0.06, col[2] * 0.3 + 0.05, k);
    }
    const c: [number, number, number] = ok ? [0.4, 1.5, 0.6] : [1.6, 0.2, 0.1];
    for (let a = -1; a <= f.w; a++) for (const q of [-1, f.d]) { const X = f.x + a, Z = f.z + q; b.box(X + 0.5, w.ground(clamp(X, 0, W - 1), clamp(Z, 0, D - 1)) + 1.15, Z + 0.5, 0.6, 0.3, 0.6, ...c, 1.8); }
    for (let q = 0; q < f.d; q++) for (const a of [-1, f.w]) { const X = f.x + a, Z = f.z + q; b.box(X + 0.5, w.ground(clamp(X, 0, W - 1), clamp(Z, 0, D - 1)) + 1.15, Z + 0.5, 0.6, 0.3, 0.6, ...c, 1.8); }
    /* the way out of the front door */
    const [da, db] = turnPlan(p, f.rot, p.door[0], p.door[1]), [ea, eb] = turnPlan(p, f.rot, p.door[0], p.door[1] + 3); for (let q = 0; q <= 3; q++) { const X = f.x + da + (ea - da) * (q / 3), Z = f.z + db + (eb - db) * (q / 3); b.box(X + 0.5, w.ground(clamp(X | 0, 0, W - 1), clamp(Z | 0, 0, D - 1)) + 1.5 + Math.sin(t * 6 - q) * 0.2, Z + 0.5, 0.9 - q * 0.16, 0.5, 0.9 - q * 0.16, 1, 0.85, 0.3, 2); }
  }
  private ring(b: Boxes, x: number, y: number, z: number, r: number, t: number, c: [number, number, number], h?: Hit) {
    const n = Math.max(10, Math.round(r * 7)), w = this.v.w, up = !h || h.ny !== 0;
    for (let k = 0; k < n; k++) {
      const a = (k / n) * TAU + t * 0.5, ca = Math.cos(a) * r, sa = Math.sin(a) * r; if (k % 3 === 2) continue; let X = x, Y = y, Z = z;
      if (up) { X += ca; Z += sa; const cx = Math.floor(X), cz = Math.floor(Z); if (cx >= 0 && cz >= 0 && cx < W && cz < D) { let g = clamp(Math.floor(y) + 6, 0, H - 1); while (g > 0 && (SOFT[w.m[at(cx, g, cz)]] || (!FLOOR[w.m[at(cx, g, cz)]] && !LIQUID[w.m[at(cx, g, cz)]]))) g--; Y = Math.abs(g + 1 - y) < 9 ? g + 1.12 : y; } }
      else if (h!.nx) { Z += ca; Y += sa; } else { X += ca; Y += sa; }
      b.box(X, Y, Z, 0.34, 0.24, 0.34, c[0], c[1], c[2], 1.9);
    }
  }
}
void TOUGH; void SX; void YS; export type { Goat };
