/* the sound department, moved up from the first valley: an oscillator, a noise buffer and a compressor. new here: where a
   noise comes from (left or right, near or far), a little weather, and a tune that makes itself up. */
let AC: AudioContext | null = null, SFX: GainNode, MUS: GainNode, NOISE: AudioBuffer, OUT: AudioNode;
export const vol = { sfx: 0.8, music: 0.6 };
let pan = 0, gain = 1, budget = 0, last = 0;
export function wake() {
  if (!AC) {
    try {
      AC = new AudioContext();
      const c = AC.createDynamicsCompressor(); c.threshold.value = -18; c.ratio.value = 6; c.connect(AC.destination);
      SFX = AC.createGain(); SFX.connect(c); MUS = AC.createGain(); MUS.connect(c);
      NOISE = AC.createBuffer(1, AC.sampleRate * 2, AC.sampleRate); const d = NOISE.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      level(); bed();
    } catch { AC = null; }
  }
  if (AC && AC.state === "suspended") AC.resume().catch(() => {});
  return !!AC;
}
export function level() {
  if (!AC) return;
  SFX.gain.value = vol.sfx * 0.6; MUS.gain.value = vol.music * 0.34;
}
export const sleepAudio = () => { AC?.suspend().catch(() => {}); };
const live = () => AC !== null && AC.state === "running";
/* everything the next noise plays goes through here */
function out(): AudioNode {
  const g = AC!.createGain(), p = AC!.createStereoPanner(); g.gain.value = gain; p.pan.value = pan; g.connect(p); p.connect(SFX); return g;
}
function tone(f: number, dur: number, type: OscillatorType = "square", v = 0.07, slide?: number | null, delay = 0) {
  const c = AC!, t = c.currentTime + delay, o = c.createOscillator(), g = c.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t); if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, slide), t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(OUT); o.start(t); o.stop(t + dur + 0.02);
}
function hiss(dur: number, v: number, cut = 2400, sweep?: number, delay = 0, type: BiquadFilterType = "lowpass") {
  const c = AC!, t = c.currentTime + delay, s = c.createBufferSource(); s.buffer = NOISE; s.playbackRate.value = 0.8 + Math.random() * 0.4;
  const f = c.createBiquadFilter(), g = c.createGain(); f.type = type; f.frequency.setValueAtTime(cut, t); if (sweep) f.frequency.exponentialRampToValueAtTime(Math.max(40, sweep), t + dur);
  g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); s.connect(f); f.connect(g); g.connect(OUT); s.start(t, Math.random() * 1.2); s.stop(t + dur + 0.02);
}
const R = (a: number, b: number) => a + Math.random() * (b - a);
function vox(kind: OscillatorType, path: [number, number][], v: number, cut: number, q: number, vib = 0, rate = 9) {
  const c = AC!, t = c.currentTime, o = c.createOscillator(), g = c.createGain(), f = c.createBiquadFilter(), end = t + path[path.length - 1][0];
  o.type = kind; f.type = "bandpass"; f.frequency.value = cut; f.Q.value = q; path.forEach(([d, h], k) => k ? o.frequency.linearRampToValueAtTime(h, t + d) : o.frequency.setValueAtTime(h, t));
  if (vib) { const l = c.createOscillator(), lg = c.createGain(); l.frequency.value = rate; lg.gain.value = vib; l.connect(lg); lg.connect(o.frequency); l.start(t); l.stop(end); }
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.02); g.gain.setValueAtTime(v, t + (end - t) * 0.7); g.gain.exponentialRampToValueAtTime(0.0001, end);
  o.connect(f); f.connect(g); g.connect(OUT); o.start(t); o.stop(end + 0.02);
}
export const fx: Record<string, (n: number) => void> = {
  boom: n => { tone(70, 0.35, "sine", 0.22, 30); hiss(0.45, 0.12 + Math.min(0.14, n * 0.012), 1800, 110); },
  bigboom: () => { tone(55, 1.4, "sine", 0.4, 18); tone(90, 0.6, "triangle", 0.2, 30); hiss(2.6, 0.42, 2200, 50); hiss(1.2, 0.25, 6000, 300, 0.05, "bandpass"); },
  nuke: () => { tone(48, 4, "sine", 0.6, 16); hiss(5.5, 0.6, 3000, 40); hiss(2, 0.3, 8000, 200, 0.1, "bandpass"); },
  whoosh: () => hiss(0.4, 0.08, 400, 2600), throw: () => hiss(0.25, 0.1, 600, 3200, 0, "bandpass"), sizzle: () => hiss(0.16, 0.035, 6000, 2500), steam: () => hiss(0.5, 0.045, 7000, 2500, 0, "highpass"),
  bloom: () => tone(1046 + ((Math.random() * 4) | 0) * 262, 0.1, "sine", 0.03), tree: () => [523, 659, 784, 1046, 1318].forEach((f, k) => tone(f, 0.22, "sine", 0.035, null, k * 0.07)),
  fanfare: () => [523, 659, 784, 1046].forEach((f, k) => { tone(f, k === 3 ? 0.4 : 0.1, "square", 0.035, null, k * 0.09); tone(f / 2, k === 3 ? 0.4 : 0.1, "triangle", 0.05, null, k * 0.09); }),
  win: () => [523, 523, 523, 659, 784, 659, 784, 1046].forEach((f, k) => { tone(f, k === 7 ? 1.4 : 0.16, "square", 0.045, null, k * 0.14); tone(f * 1.5, k === 7 ? 1.4 : 0.16, "triangle", 0.035, null, k * 0.14); }),
  star: () => [1318, 1568, 2093].forEach((f, k) => tone(f, 0.3, "sine", 0.05, null, k * 0.07)), tool: () => [784, 988, 1175, 1568].forEach((f, k) => tone(f, 0.35, "triangle", 0.06, null, 0.15 + k * 0.08)),
  click: () => tone(880, 0.05, "square", 0.022, 1200), hover: () => tone(660, 0.02, "square", 0.008), no: () => tone(160, 0.12, "square", 0.03, 110), wish: () => { tone(880, 0.1, "sine", 0.04); tone(1174, 0.2, "sine", 0.04, null, 0.09); },
  splash: n => { hiss(0.35, 0.06 + Math.min(0.12, n * 0.05), 1600, 300); tone(500, 0.12, "sine", 0.05, 160); }, drip: () => tone(R(700, 1500), 0.05, "sine", 0.012, R(1500, 2400)), pour: () => hiss(0.16, 0.022, 3200, 1500), pourwet: () => { hiss(0.2, 0.02, 1500, 700); if (Math.random() < 0.5) tone(R(300, 700), 0.07, "sine", 0.018, R(700, 1300)); },
  boing: () => { tone(180, 0.28, "triangle", 0.12, 620); tone(240, 0.2, "sine", 0.05, 900, 0.03); }, pop: () => tone(380, 0.09, "sine", 0.09, 900),
  thud: n => { tone(120, 0.12, "sine", 0.08 + Math.min(0.12, n * 0.08), 45); hiss(0.08, 0.06, 500); }, whistle: n => { tone(n > 1 ? 1500 : R(500, 700), n > 1 ? 1.5 : 0.7, "sine", 0.03 + n * 0.006, n > 1 ? 280 : 1800); if (n <= 1) hiss(0.6, 0.02, 4000, 7000, 0, "highpass"); },
  firework: () => { tone(110, 0.35, "sine", 0.14, 40); hiss(0.4, 0.13, 3000, 200); for (let k = 0; k < 10; k++) hiss(0.04, R(0.04, 0.09), 7000, 3000, R(0.25, 1.1), "highpass"); },
  bolt: () => { hiss(0.15, 0.32, 9000, 2000, 0, "highpass"); hiss(2.4, 0.38, 900, 60, 0.05); tone(45, 1.6, "sine", 0.22, 25, 0.05); }, rumble: () => { tone(R(34, 46), 0.9, "sine", 0.16, 28); hiss(0.8, 0.08, 180, 60); },
  ghost: () => vox("sine", [[0, 420], [0.6, 700], [1.1, 380]], 0.04, 600, 0.4, 18, 6), quack: n => { const p = R(330, 410) * (n ? 1 : 2.2), k = n > 1 ? 3 : 1; for (let q = 0; q < k; q++) { tone(p, 0.13, "square", 0.028, p * 0.7, q * 0.12); tone(p * 3, 0.1, "square", 0.01, p * 2.1, q * 0.12); } },
  peep: () => { tone(R(1900, 2200), 0.06, "sine", 0.03, 2400); tone(R(1900, 2200), 0.06, "sine", 0.03, 2500, 0.1); }, honk: n => { vox("sawtooth", [[0, 150], [0.12, 205], [0.5, 170], [0.7, 120]], 0.26, 520, 1.2, 10, 22); vox("square", [[0, 300], [0.12, 410], [0.5, 340]], 0.05, 900, 2, 14, 22); if (n > 1) vox("sawtooth", [[0, 180], [0.5, 260], [1.2, 150]], 0.2, 620, 1.2, 14, 18); }, bleat: () => vox("sawtooth", [[0, 390], [0.1, 430], [0.55, 360]], 0.09, 1100, 1.6, 34, 11),
  place: () => { tone(R(1100, 1600), 0.035, "square", 0.026, 700); hiss(0.03, 0.045, 4000); }, build: () => { tone(R(170, 230), 0.07, "triangle", 0.07, 110); hiss(0.04, 0.04, 2600); }, chop: () => { tone(R(190, 260), 0.07, "triangle", 0.09, 90); hiss(0.05, 0.08, 2400); }, timber: () => { hiss(0.7, 0.1, 1400, 300); tone(90, 0.3, "sine", 0.16, 40, 0.3); },
  pick: () => { tone(R(2200, 2800), 0.04, "square", 0.02, 1200); hiss(0.05, 0.05, 6000, 2000, 0, "highpass"); }, dig: () => { hiss(0.1, 0.09, 900, 300); tone(R(90, 130), 0.07, "triangle", 0.06, 60); }, ting: () => tone(R(2300, 2700), 0.35, "sine", 0.05, 2300),
  idea: () => { tone(1568, 0.09, "sine", 0.05); tone(2093, 0.3, "sine", 0.045, null, 0.08); tone(3136, 0.2, "triangle", 0.012, null, 0.1); }, bell: () => { for (let q = 0; q < 3; q++) for (const [f, v] of [[392, 0.09], [784, 0.04], [988, 0.025]]) tone(f, 1.6, "sine", v, null, q * 0.55); },
  alarm: () => { for (let q = 0; q < 4; q++) tone(q % 2 ? 660 : 880, 0.12, "square", 0.03, null, q * 0.13); }, ignite: () => hiss(0.4, 0.06, 500, 2400), chute: () => { hiss(0.2, 0.12, 700, 2600); tone(200, 0.1, "sine", 0.06, 90); },
  eat: () => { hiss(0.05, 0.05, 2600); hiss(0.05, 0.04, 2300, 1600, 0.13); }, store: () => tone(700, 0.08, "triangle", 0.04, 1050), reap: () => hiss(0.12, 0.05, 5000, 2200, 0, "bandpass"), feathers: () => { hiss(0.4, 0.08, 3000, 600); }, glass: () => { for (let q = 0; q < 3; q++) tone(R(2600, 4200), 0.12, "sine", 0.02, null, q * 0.03); },
  babble: n => { const p = n; for (let k = 0, m = 2 + ((Math.random() * 4) | 0); k < m; k++) { const f = p * R(0.8, 1.4); tone(f, 0.055, "square", 0.013, null, k * 0.065); tone(f * 3, 0.05, "triangle", 0.012, null, k * 0.065); } },
  scream: n => vox("sawtooth", [[0, n * 1.6], [0.2, n * 1.9], [0.8, n * 0.9]], 0.1, 900, 2, n * 0.08),
};
const once: Record<string, number> = {};
/* p: -1 (left) .. 1 (right); near: 1 (right here) .. 0 (can't hear it) */
export function play(k: string, n = 1, p = 0, near = 1) {
  if (!live() || !fx[k] || vol.sfx <= 0 || near < 0.03) return;
  const t = performance.now(); if (t - last > 90) { budget = 0; last = t; }
  if (budget > 7 || t - (once[k] ?? 0) < 45) return; budget++; once[k] = t;
  pan = Math.max(-0.8, Math.min(0.8, p)); gain = near; OUT = out(); fx[k](n);
}
/* ---- the weather, and the tune ---- */
let wind: GainNode, rain: GainNode, fire: GainNode, water: GainNode;
function bed() {
  const c = AC!, mk = (type: BiquadFilterType, f: number, q: number) => { const s = c.createBufferSource(); s.buffer = NOISE; s.loop = true; const b = c.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; const g = c.createGain(); g.gain.value = 0; s.connect(b); b.connect(g); g.connect(SFX); s.start(0, Math.random()); return g; };
  wind = mk("bandpass", 320, 0.7); rain = mk("highpass", 3800, 0.3); fire = mk("bandpass", 900, 0.6); water = mk("lowpass", 520, 0.4);
}
let beat = 0, when = 0, bar = 0, chord = 0;
const ROOTS = [[0, 4, 7, 11, 14], [-3, 0, 4, 7, 12], [5, 9, 12, 16, 19], [-5, -1, 2, 7, 11], [2, 5, 9, 12, 17], [-3, 4, 7, 12, 16], [5, 9, 12, 14, 21], [-5, 2, 5, 11, 14]];
const PENTA = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21];
let tune: number[] = [];
function note(m: number, t: number, d: number, v: number, kind: "bell" | "pad" | "pluck") {
  const c = AC!, o = c.createOscillator(), g = c.createGain(), f = c.createBiquadFilter(), hz = 261.6 * 2 ** (m / 12);
  o.type = kind === "pad" ? "sawtooth" : kind === "pluck" ? "triangle" : "sine"; o.frequency.value = hz * (kind === "pad" ? R(0.997, 1.003) : 1); f.type = "lowpass"; f.frequency.value = kind === "pad" ? 520 : 3200;
  g.gain.setValueAtTime(0.0001, t);
  if (kind === "pad") { g.gain.linearRampToValueAtTime(v, t + d * 0.35); g.gain.linearRampToValueAtTime(0.0001, t + d); } else { g.gain.exponentialRampToValueAtTime(v, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + d); }
  o.connect(f); f.connect(g); g.connect(MUS); o.start(t); o.stop(t + d + 0.05);
  if (kind === "bell") { const q = c.createOscillator(), h = c.createGain(); q.frequency.value = hz * 4; h.gain.setValueAtTime(v * 0.25, t); h.gain.exponentialRampToValueAtTime(0.0001, t + d * 0.3); q.connect(h); h.connect(MUS); q.start(t); q.stop(t + d); }
}
export function ambience(o: { night: number; winter: number; rain: number; fire: number; water: number; high: number; danger: boolean }) {
  if (!live()) return; const c = AC!, t = c.currentTime;
  wind.gain.setTargetAtTime(0.012 + o.high * 0.05 + o.winter * 0.03, t, 0.6); rain.gain.setTargetAtTime(o.rain * 0.05, t, 0.6); fire.gain.setTargetAtTime(Math.min(0.09, o.fire * 0.09), t, 0.4); water.gain.setTargetAtTime(o.water * 0.05, t, 0.6);
  if (vol.sfx > 0 && Math.random() < 0.02) {
    pan = R(-0.8, 0.8); gain = 1; OUT = out();
    if (o.night > 0.5 && o.winter < 0.5) { for (let k = 0; k < 4; k++) tone(4300, 0.03, "sine", 0.008, null, k * 0.06); } else if (o.night < 0.3 && o.winter < 0.4 && !o.rain) { const f = R(2200, 3600); for (let k = 0, m = 1 + ((Math.random() * 4) | 0); k < m; k++) tone(f * R(0.9, 1.15), 0.08, "sine", 0.012, f * R(0.8, 1.3), k * 0.11); }
  }
  if (vol.music <= 0) { when = 0; return; }
  if (when < t) { when = t + 0.1; }
  while (when < t + 0.4) {
    const len = o.night > 0.5 ? 0.42 : 0.33, k = beat % 16, ch = ROOTS[chord % ROOTS.length], tr = o.danger ? -3 : 0;
    if (k === 0) { if (bar % 2 === 0) chord = bar % 16 === 0 ? 0 : (chord + 1 + ((Math.random() * 2) | 0)) % ROOTS.length; bar++; if (bar % 4 === 1) tune = Array.from({ length: 16 }, () => Math.random() < (o.night > 0.5 ? 0.24 : 0.36) ? PENTA[(Math.random() * PENTA.length) | 0] : -99); for (const m of ch.slice(0, 3)) note(m - 12 + tr, when, len * 17, 0.03, "pad"); note(ch[0] - 24 + tr, when, len * 8, 0.12, "pluck"); }
    if (k === 8) note(ch[2] - 24 + tr, when, len * 6, 0.08, "pluck");
    /* it keeps quiet for a few bars in every sixteen */
    if (bar % 16 < 13) { if (k % 2 === 0 && Math.random() < 0.62) note(ch[(k / 2) % ch.length] + tr, when, 1.2, 0.045, "pluck"); if (tune[k] > -50) note(tune[k] + 12 + tr, when + R(0, 0.015), 1.8, 0.05, "bell"); }
    beat++; when += len;
  }
}
