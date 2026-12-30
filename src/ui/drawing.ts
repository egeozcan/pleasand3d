/* The draft is viewed from above. Its companion view looks down the
   diagonal, from the south-east, with the same north as the valley map. */
import { AREA, SIDE, type Point, type Shape } from "../game/blueprints.ts";
import { DEF } from "../sim/mats.ts";
import { clamp } from "../sim/util.ts";

const shade = (color: string, light: number) => {
  const n = parseInt(color.slice(1), 16);
  const channel = (offset: number) => Math.min(255, Math.round(((n >> offset) & 255) * light));
  return `rgb(${channel(16)},${channel(8)},${channel(0)})`;
};

export function drawModel(canvas: HTMLCanvasElement, model: Shape) {
  const g = canvas.getContext("2d")!, { width: w, height: h } = canvas;
  g.clearRect(0, 0, w, h);
  if (!model.blocks.length) return;
  let left = Infinity, right = -Infinity, top = Infinity, bottom = -Infinity;
  // Colours can change with the valley. Shade each material once per preview.
  const palette: string[][] = [];
  const blocks = model.blocks.map(({ x, y, z, m }) => {
    const u = x - z, v = (x + z) / 2 - y;
    left = Math.min(left, u - 1); right = Math.max(right, u + 1);
    top = Math.min(top, v - 0.5); bottom = Math.max(bottom, v + 1.5);
    const colors = palette[m] ??= [0.82, 0.62, 1.16].map(light => shade(DEF[m].cols[0], light));
    return { u, v, depth: x + y + z, colors };
  });
  const size = Math.min(w * 0.86 / (right - left), h * 0.83 / (bottom - top), w / 4);
  const face = (color: string, x: number, y: number, dx: number, dy: number, ex: number, ey: number) => {
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + dx, y + dy);
    g.lineTo(x + dx + ex, y + dy + ey); g.lineTo(x + ex, y + ey); g.closePath();
    g.fillStyle = color; g.fill(); g.stroke();
  };
  g.save();
  g.translate((w - (left + right) * size) / 2, (h - (top + bottom) * size) / 2);
  g.scale(size, size);
  g.lineJoin = "round"; g.lineWidth = Math.min(0.055, 1.5 / size);
  g.strokeStyle = "#18122972";
  for (const { u, v, colors } of blocks.sort((a, b) => a.depth - b.depth)) {
    face(colors[0], u - 1, v, 1, 0.5, 0, 1);
    face(colors[1], u + 1, v, -1, 0.5, 0, 1);
    face(colors[2], u, v - 0.5, 1, 0.5, -1, 0.5);
  }
  g.restore();
}

/* Keep the viewport on integer cell boundaries. At every magnification
   the same bounds drive both rendering and hit-testing. */
export class Paper {
  x = 8; z = 8; span = 16;
  pan(x: number, z: number) {
    this.x = clamp(Math.round(x), 0, SIDE - this.span);
    this.z = clamp(Math.round(z), 0, SIDE - this.span);
  }
  zoom(span: number, u = 0.5, v = 0.5) {
    const n = clamp(span, 4, SIDE), delta = this.span - n;
    this.span = n;
    this.pan(this.x + delta * u, this.z + delta * v);
  }
  at(u: number, v: number): Point | null {
    if (u < 0 || v < 0 || u >= 1 || v >= 1) return null;
    return { x: this.x + Math.floor(u * this.span), z: this.z + Math.floor(v * this.span) };
  }
  draw(canvas: HTMLCanvasElement, cells: Uint8Array, y: number, cursor: Point | null, draft?: Uint8Array) {
    const g = canvas.getContext("2d")!, edge = canvas.width, size = edge / this.span;
    const at = y * AREA, width = Math.max(2, Math.round(size / 32));
    g.fillStyle = "#142041"; g.fillRect(0, 0, edge, edge);
    for (let row = 0; row < this.span; row++) for (let col = 0; col < this.span; col++) {
      const x = col + this.x, z = row + this.z, i = x + z * SIDE;
      const m = draft ? draft[i] : cells[at + i], below = cells[at + i - AREA];
      const u = col * size, v = row * size;
      if (m || below) {
        const color = DEF[m || below].cols[0];
        g.fillStyle = color; g.globalAlpha = m ? 1 : 0.28;
        g.fillRect(u, v, size, size);
        if (m) {
          g.fillStyle = "#ffffff3d"; g.fillRect(u, v, size, size * 0.13);
          g.fillStyle = "#110e2844"; g.fillRect(u, v + size * 0.85, size, size * 0.15);
        }
        g.globalAlpha = 1;
      }
    }
    const grid = (k: number) => k === SIDE / 2 ? "#87dfff99" : k % 4 ? "#6589bc55" : "#6eafe288";
    for (let k = 0; k < this.span; k++) {
      g.fillStyle = grid(this.x + k); g.fillRect(k * size, 0, width, edge);
      g.fillStyle = grid(this.z + k); g.fillRect(0, k * size, edge, width);
    }
    if (cursor) {
      const u = (cursor.x - this.x) * size, v = (cursor.z - this.z) * size;
      g.lineWidth = width * 2; g.strokeStyle = "#25172b";
      g.strokeRect(u + width * 2, v + width * 2, size - width * 4, size - width * 4);
      g.strokeStyle = "#ffda50";
      g.strokeRect(u + width, v + width, size - width * 2, size - width * 2);
    }
  }
}
