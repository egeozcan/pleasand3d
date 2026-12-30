import { test } from "node:test";
import assert from "node:assert/strict";
import { PerspectiveCamera } from "three";
import { Hand, type Hit } from "../src/ui/hand.ts";
import { blank, brushes, SIDE } from "../src/game/blueprints.ts";
import { stamp } from "../src/game/stamp.ts";
import { Valley } from "../src/game/valley.ts";
import { Wishes } from "../src/game/wishes.ts";
import { D, W } from "../src/sim/world.ts";
import { M } from "../src/sim/mats.ts";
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
  const mouse = (type: string, x = 400, y = 300, shiftKey = false, button = 0) => {
    const target = type === "down" ? canvas : page;
    target.dispatchEvent(Object.assign(new Event("pointer" + type), { pointerId: 1, pointerType: "mouse", button, shiftKey, clientX: x, clientY: y }));
    if (type === "up") captured.delete(1);
  };
  return { h, v, page, canvas, mouse, finger, frame, captured };
}

test("aiming a blueprint takes over the primary pointer without painting or losing camera gestures", () => {
  const { h, v, mouse, finger, captured, frame } = controls();
  const hits: (Hit | null)[] = [];
  h.blueprint = { aim(hit) { hits.push(hit); }, panel: h.el, rotate() {}, draw() {} };
  h.plane = 35;
  for (const tool of ["camera", "wood"] as const) {
    h.tool = tool;
    const { o, d } = h.ray(400, 300), expected = h.cast(o, d);
    assert.ok(expected);
    finger("down"); frame(); h.turnOf(); finger("up");
    assert.deepEqual(hits.at(-1), expected);
    const n = hits.length, yaw = h.tyaw;
    mouse("move", 440, 310);
    mouse("down", 400, 300, false, 2);
    mouse("move", 480, 300); frame(); mouse("up", 480, 300);
    assert.notEqual(h.tyaw, yaw);
    assert.equal(hits.length, n, "hovering and turning leave the anchor alone");
    const dist = h.tdist;
    finger("down", 1, 320, 300); finger("down", 2, 480, 300);
    finger("move", 2, 520, 300); frame(); h.turnOf();
    finger("up", 2, 520, 300); finger("move", 1, 360, 310); finger("up");
    assert.ok(h.tdist < dist);
    assert.equal(hits.at(-1), null, "a pinch leaves no stray aim under the first finger");
    for (const end of ["cancel", "lost"]) {
      finger("down"); assert.ok(hits.at(-1));
      finger(end); assert.equal(hits.at(-1), null);
    }
    assert.equal(h.occupied || h.navigating, false);
    assert.equal(captured.size, 0);
    assert.equal(h.tool, tool);
    assert.equal(h.plane, 35);
    assert.equal(h.undos, 0);
    assert.equal(h.wishes.acts.length, 0);
    assert.equal(v.notes.length, 0);
  }
});

test("a paused building order checks its plot again after stamping a blueprint", t => {
  t.mock.method(Math, "random", mulberry(8191));
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const { h, v, frame, finger } = controls();
  h.frozen = true; h.home(); frame();
  const house = { kind: "house", look: 0, turn: 0 } as const;
  h.placing = { ...house };
  finger("down"); t.mock.timers.tick(130); frame();
  const fit = h.spot!, hit = h.hit!;
  assert.ok(fit.ok);
  finger("cancel"); h.placing = null;
  // Open the editor and stamp in the middle of the previously valid plot.
  h.cancel();
  const p = blank("Post");
  p.cells[0] = M.PLANK;
  const x = fit.x + 3, z = fit.z + 3, y = v.w.ground(x, z) + 1;
  const result = stamp(v, h.wishes, p, { x, y, z, turns: 0 });
  assert.equal(result.error, "");
  const fresh = v.nearest("house", hit.px + 0.5, hit.pz + 0.5, 0, 0);
  assert.notDeepEqual([fresh.x, fresh.z], [fit.x, fit.z]);
  h.placing = { ...house };
  finger("down"); finger("up");
  const placed = v.sites.at(-1)!;
  assert.deepEqual([placed.kind, placed.x, placed.z], ["house", fresh.x, fresh.z]);
  assert.equal(v.tick, 0);
});

test("each blueprint is one valley undo and leaves later changes alone", () => {
  const { h, v } = controls(), p = blank("Bridge");
  p.cells[0] = p.cells[2] = M.PLANK;
  h.blueprint = { aim() {}, panel: h.el, rotate() {}, draw() {} };
  const y = 52, z = 20;
  v.w.set(19, y, z, M.FLOWER);
  for (const x of [20, 40]) {
    const result = stamp(v, h.wishes, p, { x, y, z, turns: 0 });
    assert.equal(result.error, "");
    h.remember(result.undo, result.cancel);
  }
  h.blueprint = null;
  assert.equal(h.undos, 2);
  assert.ok(h.undoStamp);
  assert.equal(v.seenOf.painted, 4);
  assert.ok(h.undo());
  assert.equal(v.seenOf.painted, 2);
  assert.deepEqual(v.notes.filter(n => n.k === "painted").map(n => n.x), [19]);
  assert.deepEqual(h.wishes.acts.map(a => a.x), [19]);
  for (const dx of [-1, 1]) {
    assert.equal(v.w.get(40 + dx, y, z), M.EMPTY);
    assert.equal(v.w.get(20 + dx, y, z), M.PLANK);
  }
  v.w.set(21, y, z, M.GLASS);
  assert.ok(h.undo());
  assert.equal(v.w.get(19, y, z), M.FLOWER);
  assert.equal(v.w.get(21, y, z), M.GLASS);
  assert.equal(v.seenOf.painted, 2, "a partial undo cannot retract the whole stamp");
  assert.equal(h.undoStamp, false);
  assert.equal(h.undos, 0);
});

test("undoing a stamp before the clock runs does not claim a nearby roof", () => {
  const { h, v } = controls(), p = blank("Post");
  p.cells[0] = M.PLANK;
  for (let x = 34; x <= 40; x++) for (let z = 32; z <= 38; z++) v.w.set(x, 52, z, M.BRICK);
  const result = stamp(v, h.wishes, p, { x: 32, y: 52, z: 32, turns: 0 });
  assert.equal(result.error, "");
  h.remember(result.undo, result.cancel);
  assert.ok(h.undo());
  for (v.tick = 60; v.tick <= 420; v.tick += 60) h.wishes.step();
  assert.equal(v.follies.length, 0);
});

test("lava undone before the clock runs cannot light the rocket", () => {
  const { h, v } = controls(), p = blank("Fuse");
  const w = h.wishes = new Wishes(v);
  v.raise("rocket", 46, 289, 0, true, 0, 35);
  const { makers } = w as unknown as { makers: { id: string; make(): Parameters<Wishes["add"]>[0] }[] };
  w.add(makers.find(m => m.id === "rocket")!.make(), "rocket");
  w.unlocked.add("lava");
  p.cells[0] = M.LAVA;
  const aim = { x: 45, y: 36, z: 295, turns: 0 };
  const result = stamp(v, w, p, aim);
  assert.equal(result.error, "");
  h.remember(result.undo, result.cancel);
  assert.ok(h.undo());
  assert.equal(v.w.get(45, 36, 295), M.EMPTY);
  v.step(); w.step();
  assert.equal(!!v.ship, false);
  assert.ok(v.sites.some(s => s.kind === "rocket"));
  assert.equal(stamp(v, w, p, aim).error, "");
  v.step(); w.step();
  assert.ok(v.ship);
});

test("undoing a batch with every material restores the earlier building inspection", () => {
  const { h, v } = controls(), w = h.wishes;
  const hall = blank("Hall"), row = blank("Sampler");
  for (let z = 0; z < 7; z++) hall.cells.fill(M.PLANK, z * SIDE, z * SIDE + 7);
  assert.equal(stamp(v, w, hall, { x: 30, y: 42, z: 299, turns: 0 }).error, "");
  const before = w.acts.slice();
  row.cells.set([...brushes.values()]);
  for (let i = 0; i < 8; i++) {
    const r = stamp(v, w, row, { x: 58 + i * 32, y: 50, z: 299, turns: 0 });
    assert.equal(r.error, "");
    h.remember(r.undo, r.cancel);
  }
  assert.equal(w.acts.length, 160);
  for (let i = 0; i < 8; i++) assert.ok(h.undo());
  assert.deepEqual(w.acts, before);
  assert.equal(v.seenOf.painted, 49);
  for (v.tick = 60; v.tick <= 300; v.tick += 60) w.step();
  assert.deepEqual(v.follies.map(f => f.n), [49]);
});

test("a pour between stamping and undo keeps the newest 160 actions in order", () => {
  const { h, v, mouse, frame } = controls(), w = h.wishes;
  const hall = blank("Hall"), drop = blank("Drop");
  w.act("seed", 3, 5);
  for (let z = 0; z < 7; z++) hall.cells.fill(M.PLANK, z * SIDE, z * SIDE + 7);
  assert.equal(stamp(v, w, hall, { x: 30, y: 42, z: 299, turns: 0 }).error, "");
  for (let i = 0; i < 158; i++) w.act("water", i * 10 % 300, 30);
  assert.equal(w.acts.length, 160);
  const keep = w.acts.slice(1);
  drop.cells[0] = M.WATER;
  const r = stamp(v, w, drop, { x: 80, y: 42, z: 299, turns: 0 });
  assert.equal(r.error, "");
  h.remember(r.undo, r.cancel);
  h.tool = "sand"; h.frozen = true;
  mouse("down"); frame(); h.turnOf(); mouse("up");
  const pour = w.acts.at(-1)!;
  assert.equal(pour.k, "sand");
  assert.ok(h.undo());
  assert.deepEqual(w.acts, [...keep, pour]);
  for (v.tick = 60; v.tick <= 420; v.tick += 60) w.step();
  assert.deepEqual(v.follies.map(f => f.n), [49]);
});

test("undoing blocks after a turn keeps the action the village already saw", () => {
  const { h, v } = controls(), p = blank("Plank");
  p.cells[0] = M.PLANK;
  const result = stamp(v, h.wishes, p, { x: 32, y: 52, z: 32, turns: 0 });
  assert.equal(result.error, "");
  h.remember(result.undo, result.cancel);
  v.step(); h.wishes.step();
  assert.ok(h.undo());
  assert.equal(v.w.get(32, 52, 32), M.EMPTY);
  assert.equal(v.seenOf.painted, 1);
  assert.equal(h.wishes.acts.length, 1);
});

test("the paused camera finishes a glide and goes idle until the next interaction", () => {
  const { h, frame, mouse } = controls(false);
  h.tool = "camera";
  h.frozen = true;
  const settle = () => { for (let k = 0; k < 360 && h.moving; k++) frame(); };
  settle();
  assert.equal(h.moving, false);
  h.keys.add("ShiftLeft");
  assert.equal(h.moving, false);
  h.keys.add("KeyD");
  assert.ok(h.moving);
  frame();
  h.keys.clear();
  assert.ok(h.moving);
  settle();
  assert.equal(h.moving, false);
  mouse("down");
  assert.ok(h.moving);
  mouse("move", 445, 330); frame(); mouse("up", 445, 330);
  settle();
  assert.equal(h.moving, false);
});

test("Camera pans over sand and water that Hand picks up at the same spot", () => {
  const { h, v, mouse, frame } = controls();
  for (const mat of [M.SAND, M.WATER]) {
    h.tool = "camera";
    const { o, d } = h.ray(400, 300), hit = h.cast(o, d)!;
    v.w.set(hit.x, hit.y, hit.z, mat);
    const { x, z } = h.f, { yaw, pitch, dist } = h;
    mouse("down"); mouse("move", 490, 340); frame(); h.turnOf();
    assert.ok(h.navigating);
    assert.equal(h.scoop.length, 0);
    mouse("up", 490, 340); frame();
    assert.ok(Math.hypot(h.f.x - x, h.f.z - z) > 2);
    assert.deepEqual([h.yaw, h.pitch, h.dist], [yaw, pitch, dist]);
    assert.equal(v.w.get(hit.x, hit.y, hit.z), mat);
    assert.equal(h.occupied || h.navigating, false);
    assert.equal(h.wishes.acts.length, 0);
    h.tool = "hand";
    mouse("down", 490, 340);
    assert.ok(h.scoop.includes(mat));
    h.cancel();
  }
});

test("Camera can turn, tilt and zoom over a villager without grabbing them", t => {
  t.mock.method(Math, "random", mulberry(8191));
  const { h, v, mouse, frame, canvas } = controls(), f = v.folk[0];
  h.tool = "camera";
  h.restoreView({ x: f.x, z: f.z, pitch: 1.35, dist: 42 }); frame();
  const { x, z, mode, eyed } = f, { yaw, pitch, dist } = h;
  mouse("down", 400, 300, true); mouse("move", 560, 210); frame(); h.turnOf();
  mouse("up", 560, 210); frame();
  assert.notEqual(h.yaw, yaw); assert.notEqual(h.pitch, pitch);
  assert.deepEqual([h.f.x, h.f.z, h.dist], [x, z, dist]);
  canvas.dispatchEvent(Object.assign(new Event("wheel"), { clientX: 400, clientY: 300, deltaMode: 0, deltaY: -120 }));
  frame();
  assert.ok(h.dist < dist && h.wishes.turned > 0 && h.wishes.zoomed > 0);
  const { size } = h;
  canvas.dispatchEvent(Object.assign(new Event("wheel"), { clientX: 400, clientY: 300, deltaMode: 0, deltaY: 40, shiftKey: true }));
  assert.equal(h.size, size, "Camera must not change the brush when Shift is still down");
  assert.deepEqual([f.mode, f.eyed, f.x, f.z], [mode, eyed, x, z]);
  assert.equal(h.held, null); assert.equal(h.tapped, null);
  assert.equal(h.wishes.acts.length, 0);

  h.tool = "hand";
  mouse("down");
  assert.equal(h.held?.b, f);
  h.cancel();
});

test("Hand leaves the view still on bare ground and still opens buildings on click", t => {
  t.mock.method(Math, "random", mulberry(8191));
  const { h, v, mouse, frame } = controls(), house = v.sites.find(s => s.kind === "house")!;
  const opened: number[] = [];
  h.onSite = site => opened.push(site.id);
  h.tool = "hand";
  const { x, z } = h.f;
  mouse("down"); mouse("move", 500, 300); frame(); mouse("up", 500, 300);
  assert.deepEqual([h.f.x, h.f.z], [x, z]);
  h.restoreView({ x: house.x + house.w / 2, z: house.z + house.d / 2, pitch: 1.45, dist: 45 }); frame();
  mouse("down"); mouse("move", 435, 310); frame(); mouse("up", 435, 310);
  assert.deepEqual(opened, []);
  mouse("down"); mouse("up");
  assert.deepEqual(opened, [house.id]);
  h.tool = "camera";
  mouse("down"); mouse("up");
  assert.deepEqual(opened, [house.id]);
});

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
  const { h, mouse, frame } = controls(false);
  h.restoreView({ x: 200, z: 145, yaw: 4, pitch: 0.32, dist: 45 });
  for (let i = 0; i < 60; i++) frame();
  const { o, d } = h.ray(400, 300);
  const target = o.addScaledVector(d, h.cast(o, d)!.t);
  let x = 400, y = 300;
  mouse("down", x, y, true, 2);
  for (let i = 0; i < 15; i++) {
    x += 5; y += 5;
    mouse("move", x, y, true, 2);
    frame();
  }
  for (let i = 0; i < 40; i++) {
    frame();
    const p = target.clone().project(h.cam);
    assert.ok(Math.hypot((p.x + 1) * 400 - x, (1 - p.y) * 300 - y) < 1);
  }
  const eye = h.cam.position.clone();
  mouse("up", x, y, true, 2); frame();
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

test("Camera pans immediately with one finger and ends cleanly after a pinch or cancellation", () => {
  const { h, v, finger, frame, captured } = controls(), f = v.folk[0];
  h.tool = "camera";
  h.restoreView({ x: f.x, z: f.z, pitch: 1.35, dist: 42 }); frame();
  finger("down"); finger("move", 1, 330, 300); frame();
  assert.ok(Math.hypot(h.f.x - f.x, h.f.z - f.z) > 1);
  const { dist } = h;
  finger("down", 2, 470);
  finger("move", 1, 280); finger("move", 2, 520); frame();
  assert.ok(h.dist < dist);
  finger("up", 1); finger("move", 2, 580); finger("up", 2); frame();
  assert.equal(h.navigating || h.occupied || h.inside, false);
  finger("down"); finger("up");
  assert.equal(h.inside, false);
  finger("down"); finger("lost");
  assert.equal(h.navigating || h.occupied, false);
  assert.equal(captured.size, 0);
  assert.equal(h.held, null); assert.equal(h.tapped, null);
  assert.equal(h.wishes.acts.length, 0);
});

test("Camera uses a two-finger drag for turning and tilting on a touchscreen", () => {
  const { h, finger, frame } = controls();
  h.tool = "camera";
  const { yaw, pitch, dist } = h;
  finger("down", 1, 350); finger("down", 2, 450);
  finger("move", 1, 420, 220); frame();
  finger("move", 2, 520, 220); frame();
  finger("up", 2); finger("up");
  assert.ok(Math.abs(h.yaw - yaw) > 0.2 && pitch - h.pitch > 0.2);
  assert.equal(h.dist, dist);
  assert.ok(h.wishes.turned > 0);
  assert.equal(h.wishes.zoomed, 0);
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
