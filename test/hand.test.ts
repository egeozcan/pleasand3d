import { test } from "node:test";
import assert from "node:assert/strict";
import { PerspectiveCamera } from "three";
import { Hand } from "../src/ui/hand.ts";
import { Valley } from "../src/game/valley.ts";
import { Wishes } from "../src/game/wishes.ts";
import { D, W } from "../src/sim/world.ts";
import { mulberry } from "../src/sim/util.ts";
import { FAR } from "../src/ui/view.ts";

/* Feed the real input listeners events without a browser or a WebGL context.
   The renderer and sound system stay asleep. */
function controls(reduced = true) {
  const page = new EventTarget(), captured = new Set<number>();
  Object.assign(globalThis, {
    addEventListener: page.addEventListener.bind(page), document: page,
    matchMedia: () => ({ matches: reduced }),
  });
  const canvas = Object.assign(new EventTarget(), {
    getBoundingClientRect: () => ({ left: 0, top: 0, right: 800, bottom: 600, width: 800, height: 600 }),
    clientHeight: 600,
    setPointerCapture: (id: number) => captured.add(id),
    hasPointerCapture: (id: number) => captured.has(id),
    releasePointerCapture: (id: number) => captured.delete(id),
  });
  const h = new Hand(new PerspectiveCamera(36, 4 / 3, 0.1, 1500), canvas as unknown as HTMLElement, { puff() {} } as never);
  const v = new Valley(7);
  h.v = v; h.wishes = new Wishes(v, true); h.on = true;
  const frame = () => { h.look(1 / 60); h.aim(); };
  h.travel(v.land.landmark[0] + 0.5, v.land.landmark[1] + 0.5); frame();
  const finger = (type: string, id = 1, x = 400, y = 300) => {
    const target = type === "down" || type === "lost" ? canvas : page;
    const event = type === "lost" ? "lostpointercapture" : "pointer" + type;
    target.dispatchEvent(Object.assign(new Event(event), { pointerId: id, pointerType: "touch", button: 0, clientX: x, clientY: y }));
    if (type === "up" || type === "lost") captured.delete(id);
  };
  return { h, v, page, canvas, finger, frame, captured };
}

test("a stationary drag and a small wheel input stay stable when a hill lifts the camera", () => {
  const { h, canvas, frame } = controls(false);
  for (const type of ["pointerdown", "wheel"]) {
    h.restoreView({ x: 202, z: 145, yaw: Math.PI, pitch: 0.09, dist: 25 });
    for (let i = 0; i < 100; i++) frame();
    assert.ok(h.cam.position.y > h.f.y + 20);
    const pointer = { pointerType: "mouse", pointerId: 1, clientX: 400, clientY: 300, button: 2, shiftKey: type === "pointerdown" };
    canvas.dispatchEvent(Object.assign(new Event(type), pointer, { deltaMode: 0, deltaY: -1 }));
    for (let i = 0; i < 60; i++) {
      frame();
      assert.ok(Math.hypot(h.f.x - 202, h.f.z - 145) < (type === "wheel" ? 0.1 : 0.001), type);
    }
    if (type === "wheel") assert.ok(h.dist < 25);
  }
});

test("dragging away from a hill holds the picked point until release", () => {
  const { h, canvas, page, frame } = controls(false);
  h.restoreView({ x: 200, z: 145, yaw: 4, pitch: 0.32, dist: 45 });
  for (let i = 0; i < 60; i++) frame();
  const { o, d } = h.ray(400, 300);
  const target = o.addScaledVector(d, h.cast(o, d)!.t);
  const pointer = { pointerType: "mouse", pointerId: 1, clientX: 400, clientY: 300, button: 2, shiftKey: true };
  canvas.dispatchEvent(Object.assign(new Event("pointerdown"), pointer));
  for (let i = 0; i < 15; i++) {
    pointer.clientX += 5; pointer.clientY += 5;
    page.dispatchEvent(Object.assign(new Event("pointermove"), pointer));
    frame();
  }
  for (let i = 0; i < 40; i++) {
    frame();
    const p = target.clone().project(h.cam);
    assert.ok(Math.hypot((p.x + 1) * 400 - pointer.clientX, (1 - p.y) * 300 - pointer.clientY) < 1);
  }
  const eye = h.cam.position.clone();
  page.dispatchEvent(Object.assign(new Event("pointerup"), pointer)); frame();
  assert.ok(eye.distanceTo(h.cam.position) < 1);
});

test("wheel zoom keeps the original hillside point under the cursor in both directions", () => {
  const { h, canvas, frame } = controls(false);
  for (const deltaY of [-120, 120]) {
    h.restoreView({ x: 168, z: 117, yaw: 1, pitch: 0.62, dist: 78 });
    for (let i = 0; i < 50; i++) frame();
    const { o, d } = h.ray(700, 250);
    const hit = h.cast(o, d)!;
    const target = o.addScaledVector(d, hit.t);
    canvas.dispatchEvent(Object.assign(new Event("wheel"), { clientX: 700, clientY: 250, deltaMode: 0, deltaY }));
    for (let i = 0; i < 120; i++) {
      frame();
      const p = target.clone().project(h.cam);
      assert.ok(Math.hypot((p.x + 1) * 400 - 700, (1 - p.y) * 300 - 250) < 1, "cursor drift");
    }
  }
});

test("the hand cannot pick the side of a trunk behind the near plane", () => {
  const { h, v, frame, canvas } = controls(false);
  h.restoreView({ x: 229, z: 102, pitch: 0.21, yaw: Math.PI, dist: 32 });
  for (let i = 0; i < 70; i++) frame();
  const { o, d } = h.ray(700, 250);
  const hit = h.cast(o, d)!;
  assert.ok(hit.t > 2);
  const target = o.addScaledVector(d, hit.t);
  canvas.dispatchEvent(Object.assign(new Event("wheel"), { clientX: 700, clientY: 250, deltaMode: 0, deltaY: -120 }));
  for (let i = 0; i < 80; i++) {
    frame();
    const p = target.clone().project(h.cam), eye = h.cam.position;
    assert.ok(eye.y >= v.w.ground(Math.floor(eye.x), Math.floor(eye.z)) + 2.49);
    assert.ok(Math.hypot((p.x + 1) * 400 - 700, (1 - p.y) * 300 - 250) < 1);
  }
});

test("parallel two-finger panning cannot earn the turn or zoom tutorial", () => {
  const { h, finger, frame } = controls();
  const { x, z } = h.f;
  finger("down", 1, 350); finger("down", 2, 450);
  for (let i = 2; i <= 80; i += 2) {
    finger("move", 1, 350 + i, 300 + i);
    if (i > 40) frame(); // the two contacts can report on opposite sides of a draw
    finger("move", 2, 450 + i, 300 + i);
    frame();
  }
  assert.ok(Math.hypot(h.f.x - x, h.f.z - z) > 2);
  finger("up", 2); finger("up");
  assert.equal(h.wishes.turned, 0); assert.equal(h.wishes.zoomed, 0);
  const { dist, yaw, pitch } = h;
  finger("down", 1, 350); finger("down", 2, 450);
  finger("move", 1, 400, 350); frame();
  finger("move", 2, 500, 350); frame();
  finger("up", 1); finger("up", 2);
  assert.ok(Math.abs(h.yaw - yaw) + Math.abs(h.dist - dist) + Math.abs(h.pitch - pitch) < 1e-6);
  assert.equal(h.wishes.turned, 0); assert.equal(h.wishes.zoomed, 0);
  /* A short pinch that ends between frames must still count once. */
  finger("down", 1, 350); finger("down", 2, 450);
  finger("move", 2, 610, 425); finger("up", 2); finger("up");
  assert.ok(h.wishes.turned > 0 && h.wishes.zoomed > 0);
});

test("a centred pinch or twist keeps a villager in view, a two-finger pan lets go", () => {
  const { h, v, finger, frame } = controls();
  const folk = v.folk[0];
  h.follow = folk.id; frame();
  const { dist, yaw } = h;
  finger("down", 1, 350); finger("down", 2, 450);
  finger("move", 1, 310); frame();
  finger("move", 2, 490); frame();
  assert.equal(h.follow, folk.id); assert.ok(h.dist < dist);
  finger("move", 2, 470, 340); frame();
  finger("move", 1, 330, 260); frame();
  assert.equal(h.follow, folk.id); assert.notEqual(h.yaw, yaw);
  assert.deepEqual([h.f.x, h.f.z], [folk.x, folk.z]);
  /* Change to a slow pan without releasing either contact. */
  for (let k = 1; k <= 6; k++) {
    finger("move", 1, 330, 260 + 5 * k); frame();
    finger("move", 2, 470, 340 + 5 * k); frame();
    assert.equal(h.follow, 0);
  }
  finger("up", 1); finger("up", 2);
  assert.ok(Math.hypot(h.f.x - folk.x, h.f.z - folk.z) > 1);
  h.follow = folk.id; frame();
  finger("down", 1, 350); finger("down", 2, 450);
  finger("move", 1, 390, 320); frame();
  finger("move", 2, 490, 320); frame();
  finger("up", 1); finger("up", 2);
  assert.equal(h.follow, 0);
  assert.ok(Math.hypot(h.f.x - folk.x, h.f.z - folk.z) > 1);
});

test("a pinch, twist or cancellation does not tap the selected tool", t => {
  t.mock.method(Math, "random", mulberry(8191));
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const { h, v, page, finger, frame, captured } = controls();
  const start = v.ducks.length, dist = h.dist;
  h.tool = "duck";
  for (const reason of ["cancel", "lost", "blur"]) {
    finger("down");
    if (reason === "blur") page.dispatchEvent(new Event("blur")); else finger(reason);
    t.mock.timers.tick(250); finger("up");
    assert.equal(h.occupied, false); assert.equal(captured.size, 0);
  }
  finger("down", 1, 350); finger("down", 2, 450);
  t.mock.timers.tick(300);
  finger("move", 2, 540, 350); frame();
  assert.ok(h.dist < dist);
  assert.ok(h.navigating);
  finger("up", 2); finger("move", 1); finger("up", 1); frame(); h.turnOf();
  assert.ok(h.wishes.turned > 0 && h.wishes.zoomed > 0);
  assert.equal(h.occupied, false); assert.equal(v.ducks.length, start);
  assert.equal(h.wishes.acts.length, 0);

  finger("down"); finger("up"); t.mock.timers.tick(200);
  assert.equal(v.ducks.length, start + 1);
  finger("down"); t.mock.timers.tick(200);
  assert.equal(v.ducks.length, start + 2);
  finger("down", 2, 550); finger("up", 1); finger("up", 2);
  assert.equal(v.ducks.length, start + 2);
});

test("a second finger discards the wall or building preview, and cannot drop a passenger", t => {
  t.mock.method(Math, "random", mulberry(8191));
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const { h, v, finger, frame, page } = controls();
  h.tool = "wood";
  finger("down"); t.mock.timers.tick(135); finger("move", 1, 530); frame(); h.turnOf();
  assert.ok(h.seg);
  finger("down", 2, 340); finger("up", 2); finger("up");
  assert.equal(h.seg, null); assert.equal(h.undos, 0);
  assert.equal(h.wishes.acts.length, 0);
  finger("down"); finger("up");
  assert.ok(h.wishes.acts.some(a => a.k === "wood"));
  const sites = v.sites.length;
  h.placing = { kind: "house", look: 0, turn: 0 };
  finger("down"); t.mock.timers.tick(135); frame();
  assert.ok(h.spot?.ok);
  finger("down", 2, 560); finger("up"); finger("up", 2);
  assert.equal(v.sites.length, sites); assert.equal(h.placing.kind, "house");
  h.placing = null; h.tool = "hand";
  const f = v.folk[0];
  h.restoreView({ x: f.x, z: f.z, pitch: 1.35, dist: 42 }); frame();
  const before = h.wishes.acts.length;
  finger("down"); t.mock.timers.tick(135);
  assert.equal(h.held?.b, f);
  finger("down", 2, 550); finger("up", 2, 550);
  assert.equal(h.held?.b, f);
  finger("move", 1, 610); frame(); h.turnOf();
  page.dispatchEvent(new Event("blur")); finger("up");
  assert.equal(h.occupied, false); assert.equal(f.thrown, false);
  assert.equal(f.vx, 0); assert.equal(f.vz, 0);
  assert.equal(h.wishes.acts.length, before);
});

test("travel is bounded, preserves tool choices and overrides old camera targets", () => {
  const { h, v, finger, frame } = controls();
  h.tool = "stone"; h.setSize(5); h.shape = "walls";
  h.follow = v.folk[0].id; h.sight = [7, 45, 70, 4]; h.sky = 50;
  h.travel(W + 8, D + 9); frame();
  assert.deepEqual([h.f.x, h.f.z], [W - 0.5, D - 0.5]);
  assert.deepEqual([h.follow, h.sight, h.sky], [0, null, 0]);
  assert.deepEqual([h.tool, h.shape, h.size], ["stone", "walls", 5]);
  h.home(); h.zoom(25); frame();
  assert.equal(h.dist, FAR);
  const root = v.hearth();
  assert.deepEqual([h.f.x, h.f.z], [root.x + root.w / 2, root.z + root.d / 2]);
  h.inside = true; h.mx = 400; h.my = 300; h.aim();
  assert.ok(h.hit && h.hit.t > 350);
  h.blocked = () => true;
  finger("down"); finger("up");
  assert.equal(h.undos, 0);
});
