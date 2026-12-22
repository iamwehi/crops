import { makeCanvas, type Ctx } from '../engine/screen';

export const INK = '#17131f';

export function px(c: Ctx, color: string, x: number, y: number, w = 1, h = 1): void {
  c.fillStyle = color;
  c.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}
/** A filled ellipse with hard edges. */
export function blob(c: Ctx, color: string, cx: number, cy: number, rx: number, ry: number): void {
  c.fillStyle = color;
  for (let y = Math.ceil(-ry); y <= ry; y++) {
    const w = Math.round(rx * Math.sqrt(Math.max(0, 1 - (y / ry) ** 2)));
    if (w > 0) c.fillRect(Math.round(cx) - w, Math.round(cy) + y, w * 2, 1);
  }
}
/** Lighter (k > 0) or darker (k < 0) version of a hex colour. */
export function shade(hex: string, k: number): string {
  const n = parseInt(hex.slice(1), 16);
  const f = (v: number): number => Math.round(k > 0 ? v + (255 - v) * k : v * (1 + k));
  return `#${((f(n >> 16) << 16) | (f((n >> 8) & 255) << 8) | f(n & 255)).toString(16).padStart(6, '0')}`;
}
/**
 * Draw into a small canvas and put an outline round whatever was drawn. By default the outline takes
 * its colour from what it borders, much darker and turned towards violet, so nothing is ringed in flat black.
 */
export function sprite(w: number, h: number, draw: (c: Ctx) => void, outline: string | null = 'self'): HTMLCanvasElement {
  // Read back below, so it is kept in main memory: many times faster than fetching it from the graphics card.
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.imageSmoothingEnabled = false;
  draw(ctx);
  if (!outline) return canvas;
  const img = ctx.getImageData(0, 0, w, h);
  const on = (x: number, y: number): boolean => x >= 0 && y >= 0 && x < w && y < h && img.data[(y * w + x) * 4 + 3]! > 128;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      if (on(x, y)) continue;
      const n = on(x, y + 1) ? [x, y + 1] : on(x + 1, y) ? [x + 1, y] : on(x - 1, y) ? [x - 1, y] : on(x, y - 1) ? [x, y - 1] : null;
      if (!n) continue;
      const i = (n[1]! * w + n[0]!) * 4;
      ctx.fillStyle = outline === 'self' ? `rgb(${Math.round(img.data[i]! * 0.34 + 14)},${Math.round(img.data[i + 1]! * 0.26 + 6)},${Math.round(img.data[i + 2]! * 0.34 + 20)})` : outline;
      ctx.fillRect(x, y, 1, 1);
    }
  return canvas;
}
export function whiten(src: HTMLCanvasElement, color = '#ffffff'): HTMLCanvasElement {
  const { canvas, ctx } = makeCanvas(src.width, src.height);
  ctx.drawImage(src, 0, 0);
  ctx.globalCompositeOperation = 'source-in';
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, src.width, src.height);
  return canvas;
}

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
/** Turn a painting into pixel art: shrink it, then cut the colours down with an ordered dither. */
export function pixelate(img: CanvasImageSource, sx: number, sy: number, sw: number, sh: number, w: number, h: number, levels = 9): HTMLCanvasElement {
  const { canvas, ctx } = makeCanvas(w, h);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, w, h);
  const d = ctx.getImageData(0, 0, w, h);
  const step = 255 / (levels - 1);
  for (let i = 0; i < w * h; i++) {
    const t = (BAYER[(Math.floor(i / w) % 4) * 4 + ((i % w) % 4)]! / 16 - 0.47) * step * 0.55;
    for (let k = 0; k < 3; k++) d.data[i * 4 + k] = Math.round((d.data[i * 4 + k]! + t) / step) * step;
    d.data[i * 4 + 3] = d.data[i * 4 + 3]! > 110 ? 255 : 0;
  }
  ctx.putImageData(d, 0, 0);
  return canvas;
}
export function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((ok, no) => {
    const i = new Image();
    i.onload = () => ok(i);
    i.onerror = () => no(new Error(`Could not load ${url}`));
    i.src = url;
  });
}
