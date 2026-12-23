import * as THREE from "three";
import { World } from "./sim/world.ts"; import { generate } from "./sim/gen.ts"; import { Engine } from "./render/engine.ts";
const q = new URLSearchParams(location.search);
const c = document.createElement("canvas"); document.body.append(c); c.style.cssText = "position:fixed;inset:0;width:100%;height:100%"; document.body.style.margin = "0";
const e = new Engine(c), w = new World(); generate(w, +(q.get("seed") ?? 7));
(window as any).G = { e, w, hour: +(q.get("h") ?? 0.72), yaw: +(q.get("yaw") ?? 0.45), pitch: +(q.get("pitch") ?? 0.34), dist: +(q.get("dist") ?? 190), n: 0 , tx: +(q.get("tx") ?? 72), tz: +(q.get("tz") ?? 74), ty: +(q.get("ty") ?? 22), snow:+(q.get("snow")??0), aut:+(q.get("aut")??0)};
const G = (window as any).G; e.setQuality((q.get("q") as any) ?? "high");
e.light.scanAll(w);
function frame(t: number) {
  requestAnimationFrame(frame); G.n++;
  w.step(); w.events.length = 0;
  e.boxes.begin(); e.bits.begin();
  for (let k = 0; k < w.nb; k++) e.bits.box(w.bx[k], w.by[k], w.bz[k], .8, .8, .8, .8, .6, .3);
  const f = new THREE.Vector3(G.tx, G.ty, G.tz);
  e.cam.position.set(f.x + Math.sin(G.yaw) * Math.cos(G.pitch) * G.dist, f.y + Math.sin(G.pitch) * G.dist, f.z + Math.cos(G.yaw) * Math.cos(G.pitch) * G.dist); e.cam.lookAt(f);
  e.resize(innerWidth, innerHeight, devicePixelRatio); e.u.uSnow.value = G.snow; e.u.uAutumn.value = G.aut;
  e.remesh(w, f, 100); e.render(t / 1000, G.hour, 0, 0);
}
requestAnimationFrame(frame);
