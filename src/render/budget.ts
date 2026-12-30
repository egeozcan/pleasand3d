export type Quality = "low" | "medium" | "high";

/* Bound the total number of pixels in each full-screen pass, even with a
   large window or a Retina display. The HUD stays at native resolution. */
export function pixelRatio(quality: Quality, width: number, height: number, dpr: number) {
  if (quality === "high") return Math.min(2, dpr);
  const low = quality === "low", pixels = low ? 750_000 : 1_500_000;
  return Math.min(dpr, low ? 0.8 : 1.25, Math.sqrt(pixels / Math.max(1, width * height)));
}

/* Keep a deadline separate from the last actual frame. A 144 Hz display
   sometimes has four refreshes between pictures, sometimes five. The
   simulation always gets the full elapsed time, including skipped refreshes. */
export class FramePacer {
  private last: number | null = null;
  private next = 0;
  reset() { this.last = null; }
  step(now: number, rate: number) {
    const period = 1000 / rate;
    if (this.last !== null && now + 0.5 < this.next) return 0;
    const dt = this.last === null ? 0.001 : Math.min(0.4, (now - this.last) / 1000);
    if (this.last === null || now - this.next >= period) this.next = now;
    this.next += period;
    this.last = now;
    return dt;
  }
}
