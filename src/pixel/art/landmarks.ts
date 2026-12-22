/** The landmarks (Building.role), each drawn by hand. Light falls from the upper left; shadows turn violet, lights turn yellow. */
import type { Rng } from '../../engine/rng';
import { drawBits, measureBits } from '../engine/font';
import { makeCanvas, type Ctx } from '../engine/screen';
import { TILE as T, type Building } from '../world/maps';
import type { Fittings } from './masonry';
import { R, type Ramp } from './palette';

export type Draw = (c: Ctx, f: Fittings, r: Rng, X: number, Y: number, W: number, H: number, b: Building) => void;
type Paint = (c: Slate, f: Fittings, r: Rng, W: number, H: number, b: Building) => void;

// ---------------------------------------------------------------- the slate

const inks = new Map<string, [number, number, number, number]>();
function mix(s: string): [number, number, number, number] {
  let k = inks.get(s);
  if (!k) {
    const v = s[0] === '#' ? [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16)) : s.slice(s.indexOf('(') + 1, -1).split(',').map(Number);
    inks.set(s, (k = [v[0]!, v[1]!, v[2]!, v[3] ?? 1]));
  }
  return k;
}
type Box = readonly [number, number, number, number];
/**
 * Pixels kept in memory until a building is finished. These pictures take some 30,000 small strokes each, which is slow
 * on a canvas and instant here. A film (any colour that is not solid) only tints what is already painted, so shadows
 * never fall on the sky.
 */
class Slate {
  readonly d: Uint8ClampedArray<ArrayBuffer>;
  fillStyle = '#000000';
  private box: Box;
  private mask: Uint8Array | null = null;
  constructor(readonly w: number, readonly h: number) {
    this.d = new Uint8ClampedArray(w * h * 4);
    this.box = [0, 0, w, h];
  }
  fillRect(x: number, y: number, w: number, h: number): void {
    const [r, g, b, a] = mix(this.fillStyle);
    const { d, mask, box } = this;
    const x1 = Math.min(box[2], x + w);
    const y1 = Math.min(box[3], y + h);
    for (let j = Math.max(box[1], y); j < y1; j++)
      for (let i = Math.max(box[0], x); i < x1; i++) {
        if (mask && !mask[j * this.w + i]) continue;
        const k = (j * this.w + i) * 4;
        if (a >= 1) { d[k] = r; d[k + 1] = g; d[k + 2] = b; d[k + 3] = 255; }
        else if (d[k + 3]) { d[k] = d[k]! + (r - d[k]!) * a; d[k + 1] = d[k + 1]! + (g - d[k + 1]!) * a; d[k + 2] = d[k + 2]! + (b - d[k + 2]!) * a; }
      }
  }
  /** Draws with everything outside these boxes covered. */
  within(boxes: readonly Box[], draw: () => void): void {
    const { box, mask } = this;
    if (boxes.length === 1) {
      const [x, y, w, h] = boxes[0]!;
      this.box = [Math.max(box[0], x), Math.max(box[1], y), Math.min(box[2], x + w), Math.min(box[3], y + h)];
    } else {
      this.mask = new Uint8Array(this.w * this.h);
      for (const [x, y, w, h] of boxes) for (let j = Math.max(0, y); j < Math.min(this.h, y + h); j++) for (let i = Math.max(0, x); i < Math.min(this.w, x + w); i++) if (!mask || mask[j * this.w + i]) this.mask[j * this.w + i] = 1;
    }
    draw();
    this.box = box;
    this.mask = mask;
  }
  /** Copies part of another slate; what is empty there leaves this one alone. */
  copy(s: Slate, sx: number, sy: number, w: number, h: number, x: number, y: number): void {
    for (let j = 0; j < h; j++)
      for (let i = 0; i < w; i++) {
        const u = x + i;
        const v = y + j;
        if (sx + i < 0 || sy + j < 0 || sx + i >= s.w || sy + j >= s.h || u < 0 || v < 0 || u >= this.w || v >= this.h) continue;
        const k = ((sy + j) * s.w + sx + i) * 4;
        if (s.d[k + 3]) this.d.set(s.d.subarray(k, k + 4), (v * this.w + u) * 4);
      }
  }
  /** The coloured outline of sprite() in paint.ts, for a slate. */
  ring(): this {
    const { d, w, h } = this;
    const on = Uint8Array.from({ length: w * h }, (_, i) => (d[i * 4 + 3] ? 1 : 0));
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        if (on[i]) continue;
        const n = y + 1 < h && on[i + w] ? i + w : x + 1 < w && on[i + 1] ? i + 1 : x > 0 && on[i - 1] ? i - 1 : y > 0 && on[i - w] ? i - w : -1;
        if (n >= 0) d.set([d[n * 4]! * 0.34 + 14, d[n * 4 + 1]! * 0.26 + 6, d[n * 4 + 2]! * 0.34 + 20, 255], i * 4);
      }
    return this;
  }
}
function px(c: Slate, color: string, x: number, y: number, w = 1, h = 1): void {
  c.fillStyle = color;
  c.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}
function blob(c: Slate, color: string, cx: number, cy: number, rx: number, ry: number): void {
  for (let y = Math.ceil(-ry); y <= ry; y++) {
    const w = Math.round(rx * Math.sqrt(Math.max(0, 1 - (y / ry) ** 2)));
    if (w > 0) px(c, color, Math.round(cx) - w, Math.round(cy) + y, w * 2, 1);
  }
}
/** The game's own letters. They only ask for fillStyle and fillRect. */
const write = (c: Slate, text: string, cx: number, y: number, color: string, shadow?: string): void =>
  drawBits(c as unknown as Ctx, text, cx, y, color, { align: 'center', shadow });

// ---------------------------------------------------------------- pixels

const DARK = '#22142e';
const GLASS: Ramp = ['#1c2650', '#2a447c', '#3f74ac', '#6cacd2', '#aedcea', '#f0fcf2'];
const AQUA: Ramp = ['#2a5470', '#468898', '#74b8b4', '#a2d8c6', '#ccecd4', '#f4fce6'];
const ROSE: Ramp = ['#5a2640', '#8a4252', '#b66a66', '#d8967e', '#eec09c', '#fde6c4'];
/** Shadow is a violet film, never black. */
const film = (a: number): string => `rgba(48,16,82,${a})`;
const at = (p: Ramp, i: number): string => p[Math.max(0, Math.min(p.length - 1, Math.round(i)))]!;
const int = (r: Rng, n: number): number => Math.floor(r() * n);
const one = <V>(r: Rng, a: readonly V[]): V => a[int(r, a.length)]!;

/** Colours an area pixel by pixel; equal neighbours go down as one stroke. */
function weave(c: Slate, x: number, y: number, w: number, h: number, f: (i: number, j: number) => string | null): void {
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; ) {
      const k = f(i, j);
      let n = i + 1;
      while (n < w && f(n, j) === k) n++;
      if (k) px(c, k, x + i, y + j, n - i, 1);
      i = n;
    }
}
/** Smooth random hills between 0 and 1, `s` pixels apart: where dirt, moss and paler stones gather. */
function hills(r: Rng, s: number): (x: number, y: number) => number {
  const g = Array.from({ length: 1024 }, r);
  const e = (t: number): number => t * t * (3 - 2 * t);
  return (x, y) => {
    const a = Math.floor(x / s);
    const b = Math.floor(y / s);
    const u = e(x / s - a);
    const v = e(y / s - b);
    const k = (i: number, j: number): number => g[(((b + j) & 31) << 5) | ((a + i) & 31)]!;
    return (k(0, 0) * (1 - u) + k(1, 0) * u) * (1 - v) + (k(0, 1) * (1 - u) + k(1, 1) * u) * v;
  };
}
/** Small things drawn by hand: a digit is a step of the first ramp, a letter one of the second. */
function stamp(c: Slate, rows: readonly string[], x: number, y: number, p: Ramp, q: Ramp = R.gold, flip = false): void {
  rows.forEach((s, j) => {
    for (let i = 0; i < s.length; i++) {
      const k = s.charCodeAt(flip ? s.length - 1 - i : i);
      if (k >= 48 && k < 54) px(c, p[k - 48]!, x + i, y + j);
      else if (k >= 97 && k < 103) px(c, q[k - 97]!, x + i, y + j);
    }
  });
}
/** Something standing free gets its own outline. */
function free(c: Slate, x: number, y: number, w: number, h: number, draw: (c: Slate) => void): void {
  const s = new Slate(w, h);
  draw(s);
  c.copy(s.ring(), 0, 0, w, h, Math.round(x), Math.round(y));
}

// ---------------------------------------------------------------- materials

/** One stone: broken light on the upper left, shade at the lower right, a dent or two. */
function stone(c: Slate, r: Rng, p: Ramp, x: number, y: number, w: number, h: number, t: number, cut: 0 | 1 | 2, gap: string): void {
  if (w < 1 || h < 1) return;
  px(c, at(p, t), x, y, w, h);
  if (w < 3) return;
  if (h > 4 && w > 7) {
    const n = 1 + int(r, (w * h) / 34);
    for (let i = 0; i < n; i++) {
      const a = x + 1 + int(r, w - 5);
      const b = y + 1 + int(r, h - 3);
      const k = at(p, t + (r() < 0.55 ? -1 : 1));
      px(c, k, a, b, 2 + int(r, 3), 1);
      if (r() < 0.6) px(c, k, a + 1, b + 1, 1 + int(r, 2), 1);
    }
  }
  const s = int(r, Math.max(1, w * 0.45));
  px(c, at(p, t + 1), x + 1, y, w - 1 - s, 1);
  if (h > 2) px(c, at(p, t + 1), x, y + 1, 1, h - 2);
  if (h > 7) {
    px(c, at(p, t + 1), x + 1, y + 1, 2 + int(r, w * 0.4), 1);
    px(c, at(p, t + 2), x + 2, y, 1 + int(r, w * 0.3), 1);
    px(c, at(p, t - 1), x + w * 0.45, y + h - 2, w * 0.55, 1);
  }
  px(c, at(p, t - 1), x + int(r, w * 0.4), y + h - 1, w, 1);
  px(c, at(p, t - 1), x + w - 1, y + 1 + int(r, h * 0.4), 1, h);
  // What ran over the right and lower edge goes back to mortar.
  px(c, gap, x + w, y, 1, h + 1);
  px(c, gap, x, y + h, w + 1, 1);
  if (cut) for (const [a, b] of [[0, 0], [w - 1, 0], [0, h - 1], [w - 1, h - 1]] as const) {
    px(c, gap, x + a, y + b);
    if (cut > 1 && r() < 0.8) { px(c, gap, x + (a ? a - 1 : 1), y + b); if (h > 6) px(c, gap, x + a, y + (b ? b - 1 : 1)); }
  }
  if (h > 6 && w > 9 && r() < 0.1) {
    // A crack that wanders down.
    let a = x + 3 + int(r, w - 6);
    for (let j = 0; j < h - 1; j++) { px(c, at(p, t - 2), a, y + j); if (r() < 0.5) a += r() < 0.5 ? 1 : -1; }
  }
}
interface Laid { w: [number, number]; h: [number, number]; t?: number; vary?: number; cut?: 0 | 1 | 2; gap?: string }
/** A wall of stones in uneven courses, no joint above another. Bricks are only small stones. */
function courses(c: Slate, r: Rng, ramps: readonly Ramp[], x: number, y: number, w: number, h: number, o: Laid): void {
  const gap = o.gap ?? ramps[0]![1]!;
  const n = hills(r, 17);
  c.within([[x, y, w, h]], () => {
  px(c, gap, x, y, w, h);
  let last: number[] = [];
  for (let j = 0; j < h; ) {
    let q = o.h[0] + int(r, o.h[1] - o.h[0] + 1);
    if (h - j - q < o.h[0] * 0.7) q = h - j + 1;
    const cuts: number[] = [];
    for (let i = -int(r, o.w[0]); i < w; ) {
      let s = o.w[0] + int(r, o.w[1] - o.w[0] + 1);
      if (last.some((k) => Math.abs(k - i - s) < 2)) s += 2;
      const t = (o.t ?? 3) + (n(i + s / 2, j) - 0.5) * 2 * (o.vary ?? 1.2) + (r() - 0.5) * 0.9;
      stone(c, r, ramps.length > 1 && r() < 0.3 ? one(r, ramps) : ramps[0]!, x + i, y + j, s - 1, q - 1, Math.round(t), o.cut ?? 0, gap);
      i += s;
      cuts.push(i);
    }
    last = cuts;
    j += q;
  }
  });
}
/** The same wrapped round a tower. */
function drum(c: Slate, r: Rng, ramps: readonly Ramp[], cx: number, y: number, half: number, h: number, o: Laid): void {
  const gap = o.gap ?? ramps[0]![0]!;
  px(c, gap, cx - half, y, half * 2, h);
  for (let j = 0; j < h; ) {
    let q = o.h[0] + int(r, o.h[1] - o.h[0] + 1);
    if (h - j - q < o.h[0] * 0.7) q = h - j + 1;
    for (let a = -1.6 + r() * 0.2; a < 1.57; ) {
      const e = Math.min(1.571, a + (o.w[0] + r() * (o.w[1] - o.w[0])) / half);
      const p = Math.round(cx + Math.sin(Math.max(-1.571, a)) * half);
      const s = Math.round(cx + Math.sin(e) * half) - p;
      const m = (a + e) / 2;
      const lit = m < -1.15 ? -0.6 : m < -0.75 ? 0.4 : m < -0.1 ? 1 : m < 0.4 ? 0.2 : m < 0.85 ? -0.8 : -1.6;
      if (s > 0) stone(c, r, ramps.length > 1 && r() < 0.3 ? one(r, ramps) : ramps[0]!, p, y + j, Math.max(1, s - 1), Math.min(q - 1, h - j), Math.round((o.t ?? 3) + lit + (r() - 0.5) * 1.1), o.cut ?? 0, gap);
      a = e;
    }
    j += q;
  }
}
interface Tiled { w?: number; h?: number; t?: number; moss?: number; edge?: (j: number) => [number, number] }
/** Clay or slate, laid from the eaves up: each tile has a shaded top, a lit lip and rounded lower corners. */
function tiles(c: Slate, r: Rng, p: Ramp, x: number, y: number, w: number, h: number, o: Tiled = {}): void {
  const tw = o.w ?? 7;
  const th = o.h ?? 6;
  const n = hills(r, 21);
  const m = hills(r, 13);
  const rows = Math.ceil(h / th);
  for (let k = 0; k < rows; k++) {
    const j = h - (rows - k) * th;
    const [l, e] = o.edge?.(Math.max(0, j + th / 2)) ?? [0, 0];
    const lo = x + Math.round(l);
    const hi = x + w - Math.round(e);
    const cell = (col: string, a: number, b: number, q: number, s: number): void => {
      const a1 = Math.max(lo, a);
      const b1 = Math.max(y, b);
      if (Math.min(hi, a + q) > a1 && b + s > b1) px(c, col, a1, b1, Math.min(hi, a + q) - a1, b + s - b1);
    };
    for (let i = (k % 2 ? -Math.ceil(tw / 2) : 0) - (k % 3 === 2 ? 1 : 0), q = 0; i < w; i += q) {
      q = tw + (r() < 0.24 ? (r() < 0.5 ? 1 : -1) : 0);
      const t = Math.round((o.t ?? 3) + (n(i, j) - 0.52) * 2.6 + (r() - 0.5) * 1.5 - (k === rows - 1 ? 0.4 : 0));
      const a = x + i;
      const b = y + j + (r() < 0.06 ? 1 : 0);
      cell(at(p, t), a, b, q, th);
      // Its upper edge takes the light, then a worn face, then the shade it throws on the row below.
      cell(at(p, t + 1), a, b, q - 1 - int(r, 3), 1);
      if (r() < 0.4) cell(at(p, t + 1), a + int(r, 3), b + 1, 2 + int(r, 2), 1);
      if (r() < 0.3) cell(at(p, t + 2), a + 1, b, 2, 1);
      if (r() < 0.3) cell(at(p, t - 1), a + 1 + int(r, 3), b + 2 + int(r, 2), 2, 1);
      cell(at(p, t - 1), a + 1 + int(r, 3), b + th - 2, q, 1);
      cell(at(p, t - 1), a + q - 2, b + 2, 1, th - 3);
      cell(at(p, t - 2), a + q - 1, b, 1, th);
      cell(at(p, Math.min(1, t - 2)), a, b + th - 1, q, 1);
      cell(at(p, Math.min(1, t - 2)), a, b + th - 2, 1, 1);
      if (o.moss && m(i, j) * (0.6 + (0.6 * k) / rows) > 1 - o.moss) {
        const l = 2 + int(r, tw - 2);
        cell(R.leaf[2]!, a + 1, b + th - 3, l, 2);
        cell(R.leaf[4]!, a + 1, b + th - 3, l - 1, 1);
        cell(R.leaf[1]!, a + 1, b + th - 1, l - 1, 1);
      }
    }
  }
}
/** Sheets of copper with standing seams, gone green, streaked by the rain. */
function copper(c: Slate, r: Rng, x: number, y: number, w: number, h: number, edge?: (j: number) => [number, number], p: Ramp = R.roofGreen): void {
  const run = hills(r, 4);
  const spot = hills(r, 7);
  const seam: number[] = [];
  const lap: number[] = [];
  for (let i = 0, k = 0; i < w; k++) {
    const s = 8 + int(r, 3);
    const l = 3 + int(r, h);
    for (let n = 0; n < s; n++) { seam[i + n] = n === s - 1 ? -1 : n; lap[i + n] = l; }
    i += s;
  }
  weave(c, x, y, w, h, (i, j) => {
    const e = edge?.(j);
    if (e && (i < e[0] || i >= w - e[1])) return null;
    const s = seam[i]!;
    if (s === 0) return at(p, j < 3 ? 5 : 4);
    if (s < 0) return at(p, 1);
    const l = (j - lap[i]! + 99) % 15;
    if (l === 0) return at(p, 2);
    // Rain runs down in long thin tongues, brown where the metal still shows.
    const v = run(i * 2.6, j * 0.45);
    if (v > 0.8 && j < h * 0.6) return v > 0.88 ? R.bark[4]! : R.bark[3]!;
    if (v < 0.2) return at(p, 5);
    const g = spot(i, j);
    return at(p, (l === 1 ? 4 : 3) + (g > 0.66 ? 1 : g < 0.32 ? -1 : 0) - (j > h - 3 ? 1 : 0));
  });
}
interface Sawn { w?: [number, number]; t?: number; along?: boolean; nails?: number[]; rot?: boolean }
/** Boards, upright or lying: grain that bends round knots, nails, worn edges. */
function boards(c: Slate, r: Rng, p: Ramp, x: number, y: number, w: number, h: number, o: Sawn = {}): void {
  const lie = o.along;
  const across = lie ? h : w;
  const len = lie ? w : h;
  const q = (col: string, a: number, b: number, s: number, l: number): void => {
    s = Math.min(s, across - a);
    l = Math.min(l, len - b);
    if (s > 0 && l > 0) if (lie) px(c, col, x + b, y + a, l, s); else px(c, col, x + a, y + b, s, l);
  };
  const [lo, hi] = o.w ?? [6, 9];
  let was = 0;
  for (let a = 0; a < across; ) {
    let s = lo + int(r, hi - lo + 1);
    if (across - a - s < lo - 1) s = across - a;
    let d = one(r, [-1, 0, 0, 0, 1]);
    if (d === was && d) d = 0;
    was = d;
    const t = (o.t ?? 3) + d;
    q(at(p, t), a, 0, s, len);
    for (let g = 1; g < s - 1; g += 1 + int(r, 2)) {
      for (let b = int(r, 8); b < len; ) {
        const l = 4 + int(r, 14);
        q(at(p, t + (r() < 0.75 ? -1 : 1)), a + g, b, 1, l);
        b += l + 2 + int(r, 9);
      }
    }
    q(at(p, t + 1), a, 0, 1, len);
    for (let b = int(r, 9); b < len; b += 8 + int(r, 12)) q(at(p, t + 2), a, b, 1, 2 + int(r, 4));
    q(at(p, t > 2 ? 1 : 0), a + s - 1, 0, 1, len);
    if (s > 5 && r() < 0.05 * Math.sqrt(len) + 0.1) {
      const b = 4 + int(r, Math.max(1, len - 12));
      q(at(p, t - 1), a + 1, b - 1, 4, 6);
      q(at(p, t + 1), a + 1, b, 4, 1);
      q(at(p, t - 2), a + 2, b + 1, 2, 3);
      q(at(p, 0), a + 2, b + 2, 1, 1);
    }
    if (o.rot && !lie) {
      const l = 2 + int(r, 5);
      q(at(p, t - 2), a, len - l, s - 1, l);
      if (r() < 0.5) { const g = int(r, 3); const k = 2 + int(r, 3); q(R.leaf[2]!, a + g, len - 3, k, 2); q(R.leaf[4]!, a + g, len - 3, k - 1, 1); }
    }
    for (const b of o.nails ?? []) { q(at(p, 0), a + s / 2 - 1, b, 1, 1); q(at(p, t + 2), a + s / 2 - 1, b - 1, 1, 1); }
    a += s;
  }
}
/** Something round like a lathe turns: `half` gives its width by row, `f` its colour by angle. */
function turned(c: Slate, cx: number, y: number, h: number, half: (j: number) => number, f: (a: number, j: number, u: number) => string): void {
  for (let j = 0; j < h; j++) {
    const k = Math.round(half(j));
    if (k > 0) weave(c, cx - k, y + j, k * 2, 1, (i) => { const u = (i + 0.5 - k) / k; return f(Math.asin(Math.max(-1, Math.min(1, u))), j, u); });
  }
}
const round = (a: number): number => (a < -1.1 ? -0.7 : a < -0.75 ? 0.4 : a < -0.25 ? 1 : a < 0.35 ? 0 : a < 0.85 ? -1 : -1.8);
/** A dome of copper between ribs. */
function dome(c: Slate, r: Rng, cx: number, y: number, h: number, half: (j: number) => number, ribs: number, p: Ramp = R.roofGreen): void {
  const run = hills(r, 4);
  const spot = hills(r, 6);
  turned(c, cx, y, h, half, (a, j) => {
    const k = ((a / Math.PI + 0.5) * ribs) % 1;
    const s = 1.7 / Math.max(3, half(j)) * ribs / Math.PI;
    if (k < s * 0.55) return at(p, 4.4 + round(a));
    if (k > 1 - s * 0.55) return at(p, 1.4 + round(a) * 0.5);
    const v = run(a * 60, j * 0.3);
    const g = spot(a * 24, j);
    if (v > 0.88 && j > h * 0.3) return at(R.bark, 3.4 + round(a));
    return at(p, 3 + round(a) + (v < 0.2 ? 1.5 : 0) + (g > 0.7 ? 0.7 : g < 0.3 ? -0.7 : 0));
  });
}
/** A pointed roof of tiles. */
function cone(c: Slate, r: Rng, p: Ramp, cx: number, y: number, h: number, half: (j: number) => number, n = 15, th = 5): void {
  const g = Array.from({ length: 512 }, () => (r() - 0.5) * 1.5);
  turned(c, cx, y, h, half, (a, j) => {
    const row = Math.floor((j + (th - (h % th))) / th);
    const q = (j + (th - (h % th))) % th;
    const v = (a / Math.PI + 0.5) * n + (row % 2) / 2;
    const w = v % 1;
    const e = n / (Math.PI * Math.max(2, half(j)));
    const t = 3 + round(a) + g[(row * 17 + Math.floor(v)) & 511]!;
    if (q === th - 1) return at(p, Math.min(1, t - 2));
    if (w < e) return at(p, t - 2);
    if (q === 0) return at(p, t - 1);
    return at(p, t + (q === th - 2 || w < e * 2 ? 1 : 0));
  });
}
/** Rain marks under a ledge. */
function streaks(c: Slate, r: Rng, x: number, y: number, w: number, len: number, n: number, a = 0.13): void {
  for (let i = 0; i < n; i++) {
    const l = len * (0.3 + 0.7 * r());
    const k = x + int(r, w);
    px(c, film(a), k, y, 1, l);
    if (r() < 0.6) px(c, film(a), k + 1, y, 1, l * 0.55);
  }
}
/** Plaster: slow clouds of tone, trowel marks, and brick where it has fallen off. */
function plaster(c: Slate, r: Rng, p: Ramp, x: number, y: number, w: number, h: number, holes = 2): void {
  const n = hills(r, 11);
  const m = hills(r, 4);
  weave(c, x, y, w, h, (i, j) => at(p, 3 + (n(i, j * 1.4) > 0.62 ? 1 : n(i, j * 1.4) < 0.27 ? -1 : 0) * (m(i, j) > 0.3 ? 1 : 0)));
  for (let k = 0; k < holes; k++) {
    const a = x + 3 + int(r, w - 20);
    const b = y + h - 16 + int(r, 6);
    c.within(([[3, 0, 7], [1, 2, 12], [0, 4, 15], [2, 7, 10], [5, 9, 5]] as const).map(([i, j, q]) => [a + i, b + j, q, j === 4 ? 3 : 2] as const), () => {
    courses(c, r, [R.brick], a, b, 16, 12, { w: [5, 7], h: [3, 3], vary: 0.8 });
    px(c, film(0.4), a, b, 16, 1);
    });
    px(c, p[5]!, a + 4, b + 11, 5, 1);
  }
}

// ---------------------------------------------------------------- green things

/** One leaf, four pixels long: lit on its back, dark below. */
function leaf(c: Slate, p: Ramp, x: number, y: number, t: number, k: number): void {
  px(c, at(p, t - 1), x, y + 1, 3, 2);
  px(c, at(p, t), x + (k & 1), y, 3, 2);
  px(c, at(p, t + 1), x + (k & 1), y, 2, 1);
  if (k & 2) px(c, at(p, t - 1), x + 1, y + 3);
}
/** A mass of leaves. `f` says how thick it grows at a point; its clumps are hills that catch the light from the upper left. */
function foliage(c: Slate, r: Rng, p: Ramp, x: number, y: number, w: number, h: number, f: (u: number, v: number) => number, bloom?: Ramp): void {
  const n = hills(r, 6);
  const m = hills(r, 3);
  const pts: Array<[number, number, number]> = [];
  for (let v = 0; v < h; v += 2)
    for (let u = (v % 4) - 1; u < w; u += 3) {
      if (f(Math.max(0, u / w), v / h) + (n(u, v) - 0.5) * 0.75 + (m(u, v) - 0.5) * 0.5 <= 0) continue;
      pts.push([x + u + int(r, 2), y + v + int(r, 2), 2.4 + (n(u + 2, v + 2) - n(u - 1, v - 2)) * 5 + (r() - 0.5) * 0.9]);
    }
  for (const [a, b] of pts) px(c, film(0.3), a + 2, b + 2, 4, 4);
  for (const [a, b] of pts) px(c, p[0]!, a, b + 1, 4, 3);
  for (const [a, b, t] of pts) leaf(c, p, a, b, Math.max(1, Math.min(4, Math.round(t))), int(r, 4));
  if (bloom) for (const [a, b, t] of pts) if (t > 1.6 && r() < 0.24) flower(c, bloom, a + int(r, 2), b);
}
function flower(c: Slate, p: Ramp, x: number, y: number): void {
  px(c, p[2]!, x, y, 2, 2);
  px(c, p[4]!, x, y, 2, 1);
  px(c, p[5]!, x, y);
}
const BLOOMS: readonly Ramp[] = [R.red, R.blossom, R.gold, R.cloth, R.red];
/** Ivy climbing from the foot of a wall: thick below, in fingers above. */
function ivy(c: Slate, r: Rng, x: number, foot: number, w: number, h: number, p: Ramp = R.leaf, bloom?: Ramp): void {
  const top = hills(r, 7);
  foliage(c, r, p, x, foot - h, w, h, (u, v) => Math.min(0.55, (v - top(u * w, 0) * 0.95) * 1.5), bloom);
}
/** Trails hanging over an edge. */
function trails(c: Slate, r: Rng, x: number, y: number, w: number, h: number, p: Ramp = R.leaf, bloom?: Ramp): void {
  const low = hills(r, 5);
  foliage(c, r, p, x, y, w, h, (u, v) => Math.min(0.5, (0.12 + low(u * w, 0) * 0.95 - v) * 1.7), bloom);
}
/** A round bush or the head of a small tree, in clumps of leaves. */
function bush(c: Slate, r: Rng, p: Ramp, cx: number, cy: number, rx: number, ry: number, bloom?: Ramp): void {
  blob(c, p[0]!, cx, cy, rx, ry);
  for (let i = 0; i < rx * ry * 0.75; i++) {
    const a = r() * 6.28;
    const d = Math.sqrt(r()) * 0.95;
    const u = Math.cos(a) * d;
    const v = Math.sin(a) * d;
    const t = 2.6 - (u + v * 1.4) * 1.5 + (r() - 0.5);
    leaf(c, p, Math.round(cx + u * rx) - 2, Math.round(cy + v * ry) - 1, Math.max(1, Math.min(4, Math.round(t))), int(r, 2));
  }
  if (bloom) for (let i = 0; i < rx * ry * 0.12; i++) { const a = r() * 6.28; const d = Math.sqrt(r()) * 0.8; flower(c, bloom, Math.round(cx + Math.cos(a) * d * rx), Math.round(cy + Math.sin(a) * d * ry)); }
}
function flowerBox(c: Slate, r: Rng, x: number, y: number, w: number, bloom = one(r, BLOOMS)): void {
  px(c, film(0.35), x + 1, y + 7, w, 2);
  px(c, R.bark[1]!, x, y + 3, w, 4);
  px(c, R.bark[4]!, x, y + 3, w, 1);
  px(c, R.bark[3]!, x, y + 4, w - 1, 2);
  for (let i = -1; i < w - 1; i += 2) leaf(c, R.leaf, x + i, y + int(r, 2), 2 + int(r, 2), int(r, 4));
  for (let i = 0; i < w - 1; i += 2 + int(r, 2)) flower(c, bloom, x + i, y - 1 + int(r, 3));
  if (r() < 0.6) leaf(c, R.leaf, x + int(r, w - 3), y + 4, 3, 3);
}
/** Grass and moss where a wall meets the street. */
function weeds(c: Slate, r: Rng, x: number, foot: number, w: number, n: number): void {
  for (let k = 0; k < n; k++) {
    const a = x + int(r, w - 6);
    const s = 4 + int(r, 5);
    px(c, R.leaf[0]!, a, foot - 1, s, 1);
    for (let i = 0; i < s; i++) { const l = 1 + int(r, 4); px(c, at(R.grass, 1 + int(r, 3)), a + i, foot - l, 1, l); if (l > 2) px(c, R.grass[4]!, a + i, foot - l); }
    if (r() < 0.2) px(c, one(r, [R.gold[4]!, R.cloth[5]!, R.blossom[3]!]), a + 1, foot - 4);
  }
}
function pot(c: Slate, r: Rng, cx: number, foot: number, kind: 'ball' | 'bloom' = 'ball'): void {
  free(c, cx - 9, foot - 27, 18, 28, (k) => {
    px(k, R.bark[2]!, 8, 14, 2, 6);
    if (kind === 'ball') bush(k, r, R.leaf, 9, 9, 7, 7); else bush(k, r, R.leafCool, 9, 13, 7, 5, one(r, BLOOMS));
    px(k, R.brick[3]!, 4, 19, 10, 2);
    px(k, R.brick[5]!, 4, 19, 5, 1);
    px(k, R.brick[3]!, 5, 21, 8, 5);
    px(k, R.brick[4]!, 6, 21, 2, 5);
    px(k, R.brick[1]!, 11, 21, 2, 5);
    px(k, R.brick[1]!, 5, 21, 8, 1);
  });
}

// ---------------------------------------------------------------- openings

/** How far a row of an arch steps in: row 0 is the top of a rise of `a`. */
const bend = (w: number, a: number, j: number): number => (j >= a ? 0 : Math.round((w / 2) * (1 - Math.sqrt(1 - ((a - j - 0.4) / a) ** 2))));
function arched(c: Slate, col: string, x: number, y: number, w: number, h: number, a: number): void {
  for (let j = 0; j < a; j++) { const s = bend(w, a, j); px(c, col, x + s, y + j, w - s * 2, 1); }
  px(c, col, x, y + a, w, h - a);
}
interface Opening { p?: Ramp; arch?: number; cloth?: Ramp; hood?: 'tri' | 'flat'; box?: boolean; bars?: boolean; warm?: boolean; sash?: Ramp; sill?: boolean; bare?: boolean; cols?: number }
/** A window: frame, deep reveal, panes that catch the sky, curtains, sill. (x, y) is the corner of the glass, arch included. */
function win(c: Slate, f: Fittings, r: Rng, x: number, y: number, w: number, h: number, o: Opening = {}): void {
  x = Math.round(x);
  y = Math.round(y);
  const p = o.p ?? R.marble;
  const a = o.arch ?? 0;
  if (!o.bare) {
    arched(c, film(0.35), x - 1, y - 1, w + 5, h + 5, a && a + 2);
    arched(c, p[1]!, x - 3, y - 3, w + 6, h + 4, a && a + 2);
    arched(c, p[4]!, x - 2, y - 2, w + 4, h + 3, a && a + 1);
    px(c, p[5]!, x - 2, y + a, 1, h - a);
    px(c, p[3]!, x + w + 1, y + a, 1, h - a);
    if (a) { px(c, p[2]!, x + w / 2 - 2, y - 3, 4, 4); px(c, p[5]!, x + w / 2 - 1, y - 4, 2, 4); px(c, p[4]!, x + w / 2, y - 3, 1, 3); }
    else px(c, p[5]!, x - 2, y - 2, w + 3, 1);
    for (let j = a + 3; j < h - 1; j += 5) { px(c, p[2]!, x - 2, y + j, 1, 1); px(c, p[2]!, x + w + 1, y + j + 1, 1, 1); }
  }
  arched(c, GLASS[0]!, x, y, w, h, a);
  const s = o.sash ?? p;
  const at0 = int(r, 6) - 2;
  const half = Math.floor(w / 2);
  const cw = o.cloth ? Math.max(2, Math.floor(w * 0.28)) : 0;
  weave(c, x, y, w, h, (i, j) => {
    const e = bend(w, a, j);
    if (i < e || i >= w - e || j === 0 || (i === e && i < 1)) return null;
    if (j === 1 || i === 1 - e) return GLASS[1]!;
    if (cw) {
      const k = Math.min(i - e, w - 1 - e - i);
      const g = j < h * 0.55 ? cw : cw - 1;
      if (k < g) return at(o.cloth!, (k % 2 ? 2 : 4) - (i > half ? 1 : 0) - (j < 3 ? 1 : 0));
    }
    const d = (i + j + at0) % 13;
    if (o.warm) return at(R.gold, d < 3 ? 4 : j < h * 0.4 ? 3 : 2);
    return at(GLASS, d < 1 ? 5 : d < 3 ? 4 : d < 6 ? 3 : j < h * 0.35 ? 1 : 2);
  });
  const n = o.cols ?? (w > 7 ? 2 : 1);
  for (let k = 1; k < n; k++) { const m = Math.round((w * k) / n); px(c, s[4]!, x + m, y + 1, 1, h - 1); if (w > 11) px(c, s[2]!, x + m + 1, y + 1, 1, h - 1); }
  for (let j = a ? a + 1 : Math.round(h * 0.42); j < h - 3; j += 7) px(c, s[4]!, x, y + j, w, 1);
  if (o.bars) for (let i = 1; i < w; i += 3) { px(c, R.iron[0]!, x + i, y, 1, h); px(c, R.iron[4]!, x + i, y + 3, 1, 2); }
  if (o.hood) {
    const m = x + w / 2;
    if (o.hood === 'tri') for (let j = 0; j < 6; j++) { const k = Math.round((w / 2 + 5) * ((j + 1) / 6)); px(c, j < 5 ? p[4]! : p[3]!, m - k, y - 10 + j, k * 2, 1); px(c, p[5]!, m - k, y - 10 + j, 2, 1); px(c, p[1]!, m + k - 1, y - 10 + j, 1, 1); if (k > 4) px(c, p[2]!, m - k + 4, y - 10 + j, k * 2 - 7, 1); }
    px(c, p[5]!, x - 5, y - 4, w + 10, 1);
    px(c, p[3]!, x - 4, y - 3, w + 8, 1);
    px(c, film(0.42), x - 3, y - 2, w + 7, 2);
  }
  if (o.sill !== false) {
    px(c, p[5]!, x - 3, y + h, w + 6, 1);
    px(c, p[3]!, x - 3, y + h + 1, w + 6, 1);
    px(c, p[2]!, x - 2, y + h + 2, 2, 2);
    px(c, p[2]!, x + w, y + h + 2, 2, 2);
    px(c, film(0.32), x, y + h + 2, w, 2);
    streaks(c, r, x - 3, y + h + 4, w + 6, 10, 2);
  }
  if (o.box) flowerBox(c, r, x - 2, y + h - 3, w + 4);
  f.windows.push({ x, y: y + (a ? a - 1 : 0), w, h: h - (a ? a - 1 : 0) });
}
function lantern(c: Slate, f: Fittings, x: number, y: number): void {
  stamp(c, ['..11..', '.1331.', '1baab1', '1bffd1', '1cfec1', '1cedc1', '.1dc1.', '..11..'], x - 3, y, R.iron);
  f.windows.push({ x: x - 1, y: y + 3, w: 2, h: 3 });
}
/** A pair of door leaves with carved panels, in a frame of blocks. */
function door(c: Slate, wood: Ramp, cx: number, foot: number, w: number, h: number, o: { p?: Ramp; arch?: number; fan?: boolean; step?: boolean; bronze?: boolean } = {}): void {
  const p = o.p ?? R.marble;
  const x = Math.round(cx - w / 2);
  const y = foot - h;
  const a = o.arch ?? 0;
  arched(c, film(0.4), x - 3, y - 3, w + 10, h + 3, a && a + 3);
  arched(c, p[1]!, x - 5, y - 5, w + 10, h + 5, a && a + 4);
  arched(c, p[4]!, x - 4, y - 4, w + 8, h + 4, a && a + 3);
  px(c, p[5]!, x - 4, y + a, 1, h - a);
  px(c, p[2]!, x + w + 3, y + a, 1, h - a);
  px(c, p[3]!, x + w + 1, y + a, 2, h - a);
  for (let j = a + 2; j < h - 2; j += 6) { px(c, p[2]!, x - 4, y + j, 4, 1); px(c, p[5]!, x - 4, y + j + 1, 3, 1); px(c, p[1]!, x + w, y + j, 4, 1); }
  if (a) { for (const k of [-0.62, 0.62]) px(c, p[2]!, cx + k * (w / 2 + 2), y - 1 + a * 0.2, 1, 3); px(c, p[2]!, cx - 3, y - 5, 6, 6); px(c, p[5]!, cx - 2, y - 6, 4, 6); px(c, p[3]!, cx + 1, y - 5, 1, 5); }
  arched(c, DARK, x, y, w, h, a);
  const t = o.fan === false ? 1 : a || 2;
  if (a && o.fan !== false) {
    weave(c, x, y, w, a, (i, j) => { const e = bend(w, a, j); if (i < e + 1 || i >= w - e - 1 || j < 1) return null; const u = Math.round(Math.abs(i + 0.5 - w / 2)); return u === Math.round((a - j) * 0.7) || i === w / 2 ? wood[4]! : at(GLASS, (i + j) % 7 < 2 ? 4 : 2); });
    px(c, wood[4]!, x + 1, y + a, w - 2, 1);
    px(c, wood[1]!, x + 1, y + a + 1, w - 2, 1);
  }
  const top = y + t + 1;
  const dh = foot - top;
  const lw = Math.floor(w / 2) - 1;
  weave(c, x, top, w, dh, (i, j) => { const e = a && o.fan === false ? bend(w, a, j + t) : 0; if (i < 1 + e || i >= w - 1 - e) return null; return at(wood, 3 + (j < 2 ? -1.6 : 0) + (i === 1 || i === lw + 2 ? 1 : 0)); });
  const rows: Array<[number, number]> = dh > 24 ? [[0.1, 0.24], [0.4, 0.2], [0.66, 0.26]] : [[0.12, 0.34], [0.56, 0.34]];
  for (const l of [x + 1, x + lw + 1])
    for (const [u, v] of rows) {
      const py = top + Math.round(dh * u);
      const ph = Math.round(dh * v);
      px(c, wood[1]!, l + 1, py, lw - 2, ph);
      px(c, wood[4]!, l + 1, py + ph, lw - 2, 1);
      px(c, wood[4]!, l + lw - 2, py + 1, 1, ph);
      px(c, wood[3]!, l + 3, py + 2, Math.max(1, lw - 6), Math.max(1, ph - 3));
      px(c, wood[4]!, l + 3, py + 2, Math.max(1, lw - 6), 1);
      if (o.bronze) px(c, R.gold[4]!, l + lw / 2, py + ph / 2, 1, 1);
    }
  px(c, wood[0]!, cx, top, 1, dh);
  px(c, R.gold[1]!, cx - 3, top + dh * 0.52, 2, 4);
  px(c, R.gold[4]!, cx - 3, top + dh * 0.52, 1, 3);
  px(c, R.gold[1]!, cx + 2, top + dh * 0.52, 2, 4);
  px(c, R.gold[5]!, cx + 2, top + dh * 0.52, 1, 2);
  px(c, film(0.4), x, top, w, 2);
  px(c, film(0.3), x, top, 2, dh);
  px(c, wood[1]!, x + 1, foot - 2, w - 2, 1);
  if (o.step !== false) { px(c, p[5]!, x - 6, foot - 2, w + 12, 1); px(c, p[2]!, x - 6, foot - 1, w + 12, 1); }
}

// ---------------------------------------------------------------- carved work

/** A fluted column with a scrolled head, standing off the wall. */
function column(c: Slate, r: Rng, x: number, y: number, h: number, w: number, p: Ramp, cap: Ramp = p): void {
  x = Math.round(x);
  px(c, film(0.34), x + w, y + 5, 4, h - 6);
  const cut = [3, 5, 4, 5, 4, 3, 4, 2, 3, 1, 2, 1];
  weave(c, x, y + 6, w, h - 10, (i, j) => {
    // Slightly slimmer towards the top.
    if (j < h * 0.4 && (i === 0 || i === w - 1)) return i ? film(0.34) : null;
    const t = cut[Math.floor((i * 12) / w)]!;
    return at(p, j < 2 ? t - 2 : j < 4 ? t - 1 : t);
  });
  for (let j = 14 + int(r, 9); j < h - 12; j += 17 + int(r, 5)) { px(c, p[2]!, x + 1, y + j, w - 2, 1); px(c, p[5]!, x + 1, y + j + 1, 3, 1); }
  const v = x - 2;
  px(c, cap[1]!, v, y + 2, w + 4, 3);
  px(c, cap[5]!, v - 1, y, w + 6, 1);
  px(c, cap[3]!, v - 1, y + 1, w + 6, 1);
  px(c, cap[4]!, v, y + 2, w + 4, 2);
  for (const s of [v, v + w + 1]) { px(c, cap[5]!, s, y + 2, 3, 3); px(c, cap[2]!, s + 1, y + 3); px(c, cap[2]!, s + 2, y + 4); }
  px(c, cap[2]!, x + 1, y + 4, w - 2, 1);
  px(c, cap[4]!, x + 1, y + 5, w - 2, 1);
  px(c, cap[2]!, x + w - 3, y + 5, 2, 1);
  const b = y + h - 5;
  px(c, p[4]!, x - 1, b, w + 2, 2);
  px(c, p[5]!, x, b, w / 2, 1);
  px(c, p[1]!, x - 1, b + 1, w + 2, 1);
  px(c, p[4]!, x - 2, b + 2, w + 4, 3);
  px(c, p[5]!, x - 2, b + 2, w + 2, 1);
  px(c, p[2]!, x + w - 1, b + 3, 3, 2);
}
/** Mouldings, brackets, and the deep shade below them. 10 pixels tall with its shadow following. */
function cornice(c: Slate, r: Rng, p: Ramp, x: number, y: number, w: number, dent = 5, fall = 7): void {
  px(c, p[5]!, x, y, w, 1);
  px(c, p[4]!, x, y + 1, w, 2);
  px(c, p[2]!, x, y + 3, w, 1);
  px(c, p[4]!, x, y + 4, w, 1);
  px(c, p[1]!, x, y + 5, w, 4);
  for (let i = 1; i < w - 2; i += dent) { px(c, p[4]!, x + i, y + 5, dent - 2, 3); px(c, p[5]!, x + i, y + 5, 1, 3); px(c, p[2]!, x + i, y + 7, dent - 2, 1); }
  // Worn and washed out here and there.
  for (let i = int(r, 20); i < w - 6; i += 9 + int(r, 26)) { px(c, p[3]!, x + i, y + 1 + int(r, 2), 3 + int(r, 6), 1); if (r() < 0.4) px(c, p[3]!, x + i + 2, y, 2, 1); }
  if (fall) {
    px(c, film(0.44), x, y + 9, w, Math.ceil(fall * 0.5));
    px(c, film(0.24), x, y + 9 + Math.ceil(fall * 0.5), w, Math.floor(fall * 0.5));
    streaks(c, r, x, y + 9, w, 22, w / 12);
  }
}
function ledge(c: Slate, p: Ramp, x: number, y: number, w: number): void {
  px(c, p[5]!, x, y, w, 1);
  px(c, p[4]!, x, y + 1, w, 1);
  px(c, p[2]!, x, y + 2, w, 1);
  px(c, film(0.34), x, y + 3, w, 2);
}
const RECLINING = [
  '......................44....', '.....................4554...', '.....................3543...', '..................4..344....', '.................43454432...',
  '.............44..354554432..', '..........44555444455543.32.', '.....4455555444544445543..2.', '.3445544443333443344554432..', '4433322222332222333344433322',
];
/** A gable with a carved field. */
function pediment(c: Slate, r: Rng, cx: number, y: number, half: number, h: number, p: Ramp): void {
  for (let j = 0; j < h; j++) {
    const k = Math.round((half * (j + 1)) / h);
    px(c, p[0]!, cx - k - 2, y + j - 1, k * 2 + 4, 1);
  }
  for (let j = 0; j < h; j++) {
    const k = Math.round((half * (j + 1)) / h);
    px(c, p[4]!, cx - k, y + j, k * 2, 1);
    px(c, p[5]!, cx - k, y + j, 4, 1);
    px(c, p[3]!, cx + k - 5, y + j, 5, 1);
    const q = Math.round((half * (j + 1)) / h) - Math.round(half * 0.17);
    if (j < h - 2 && q > 0) {
      px(c, p[2]!, cx - q - 2, y + j, q * 2 + 4, 1);
      px(c, ROSE[2]!, cx - q, y + j, q * 2, 1);
      if (j > h * 0.3) px(c, film(0.3), cx - q, y + j, Math.min(6, q), 1);
    }
  }
  const dark = p.map(() => ROSE[0]!);
  for (const [i, j, q] of [[-1, 0, dark], [1, 0, dark], [0, -1, dark], [0, 0, p]] as const) { stamp(c, RECLINING, cx - 41 + i, y + h - 12 + j, q); stamp(c, RECLINING, cx + 13 + i, y + h - 12 + j, q, q, true); }
  px(c, p[5]!, cx - half - 2, y + h - 2, half * 2 + 4, 1);
  px(c, p[4]!, cx - half - 2, y + h - 1, half * 2 + 4, 2);
  px(c, p[2]!, cx - half - 2, y + h + 1, half * 2 + 4, 1);
  streaks(c, r, cx - half, y + h, half * 2, 3, 9, 0.2);
}
const FIGURES = [
  ['....45....', '....55....', '...4543...', '....43....', '..345432..', '.45554432.', '.44555432.', '.43.5443.2', '.4.455432.', '.42455432.', '..3455432.', '...4544321', '...4554321', '..34543321', '..34543321', '..34554321', '..24543321'],
  ['.5........', '.44..45...', '..43.553..', '..34.443..', '...345432.', '....5554432', '....5554332', '....454333.', '....445432.', '...3455432.', '...3454432.', '...3454321.', '...3554321.', '...3544321.', '..33544321.', '..34543321.', '..34543321.'],
] as const;
function statue(c: Slate, cx: number, foot: number, k: 0 | 1, p: Ramp = R.marble): void {
  free(c, cx - 7, foot - 23, 14, 24, (q) => {
    stamp(q, FIGURES[k], 1, 1, p);
    px(q, p[5]!, 2, 18, 9, 1);
    px(q, p[4]!, 2, 19, 9, 1);
    px(q, p[4]!, 3, 20, 7, 3);
    px(q, p[2]!, 8, 20, 2, 3);
    px(q, p[2]!, 3, 20, 7, 1);
  });
}
const LION = ['..3443..........', '.345543.........', '.3515443........', '.355544332......', '..45543433333...', '...2443455444332', '...3444444443322', '...344344443332.', '...34.344.33432.', '..344.34..334.2.', '..34..34..33.32.', '3444444444444432', '2333333333333321', '.34444444444332.', '.34433333333322.', '3444444444444432'];
function lion(c: Slate, cx: number, foot: number, flip: boolean, p: Ramp): void {
  free(c, cx - 9, foot - 17, 18, 18, (q) => stamp(q, LION, 1, 1, p, p, flip));
}
function balustrade(c: Slate, x: number, y: number, w: number, p: Ramp): void {
  px(c, film(0.5), x, y + 2, w, 6);
  for (let i = 1; i < w - 2; i += 5) {
    px(c, p[4]!, x + i, y + 2, 3, 6);
    px(c, p[2]!, x + i + 2, y + 2, 1, 6);
    px(c, p[2]!, x + i, y + 3, 1, 1);
    px(c, p[5]!, x + i, y + 5, 1, 2);
    px(c, p[2]!, x + i, y + 7, 3, 1);
  }
  px(c, p[5]!, x, y, w, 1);
  px(c, p[3]!, x, y + 1, w, 1);
  px(c, p[4]!, x, y + 8, w, 1);
}
/** Cloth hanging in folds, with fringe and a device. */
function banner(c: Slate, cx: number, y: number, w: number, h: number, p: Ramp, mark: 'crown' | 'key' | 'tower' = 'crown'): void {
  const x = Math.round(cx - w / 2);
  px(c, film(0.34), x + 3, y + 3, w, h + 2);
  px(c, R.gold[1]!, x - 2, y - 1, w + 4, 2);
  px(c, R.gold[4]!, x - 2, y - 1, w + 4, 1);
  for (const k of [x - 3, x + w + 1]) { px(c, R.gold[3]!, k, y - 2, 2, 3); px(c, R.gold[5]!, k, y - 2); }
  weave(c, x, y + 1, w, h, (i, j) => {
    const tail = Math.abs(i + 0.5 - w / 2) < (j - h + 7) * 0.9;
    if (tail) return null;
    if (i === 1 || i === w - 2) return at(R.gold, 3);
    const fold = Math.sin(i * 0.95 + Math.sin(j * 0.12) * 1.1);
    return at(p, (j < 2 ? 1 : 2.4) + (fold > 0.45 ? 1 : fold < -0.55 ? -1 : 0));
  });
  const m = { crown: ['e..f..d', 'ee.f.dd', 'eedfddc', 'eeedddc', 'ccccccb', 'feeeddc'], key: ['.fed.', 'f...c', 'f...c', '.edc.', '..e..', '..d..', '..edc', '..d..', '..edc'], tower: ['f.e.d', 'feedc', '.eed.', '.ebd.', '.eed.', 'feedc'] }[mark];
  stamp(c, m, Math.round(cx - m[0]!.length / 2), y + Math.round(h * 0.28), R.gold);
}
function clock(c: Slate, cx: number, cy: number, k: number): void {
  blob(c, R.gold[0]!, cx, cy, k + 3, k + 3);
  blob(c, R.gold[2]!, cx, cy, k + 2, k + 2);
  blob(c, R.gold[4]!, cx - 1, cy - 1, k + 1, k + 1);
  blob(c, R.gold[1]!, cx, cy, k + 1, k + 1);
  blob(c, R.cloth[3]!, cx, cy, k, k);
  blob(c, R.cloth[5]!, cx, cy + 1, k - 1, k - 1);
  for (let i = 0; i < 12; i++) px(c, i % 3 ? R.cloth[2]! : R.red[1]!, cx - 0.5 + Math.sin(i * 0.5236) * (k - 1.2), cy + Math.cos(i * 0.5236) * (k - 1.2));
  px(c, DARK, cx - 1, cy - k + 3, 1, k - 2);
  px(c, DARK, cx - 1, cy, k - 2, 1);
  px(c, R.red[2]!, cx - 1, cy);
}
/** A painted board with a gilt edge. */
function sign(c: Slate, text: string, cx: number, y: number, p: Ramp, ink: string, pad = 6, pale = false): number {
  const w = measureBits(text) + pad * 2;
  const x = Math.round(cx - w / 2);
  px(c, film(0.36), x + 2, y + 3, w, 13);
  px(c, p[0]!, x - 1, y - 1, w + 2, 15);
  px(c, R.gold[3]!, x, y, w, 13);
  px(c, R.gold[5]!, x, y, w - 3, 1);
  px(c, R.gold[1]!, x + 2, y + 12, w - 2, 1);
  px(c, p[1]!, x + 1, y + 1, w - 2, 11);
  px(c, p[2]!, x + 2, y + 2, w - 3, 10);
  for (const [a, b, l] of [[5, 3, 9], [w - 18, 10, 8], [w / 2, 2, 6]] as const) px(c, p[1]!, x + a, y + b, l, 1);
  write(c, text, cx, y + 3, ink, pale ? p[1]! : p[0]!);
  return w;
}
function chimney(c: Slate, f: Fittings, r: Rng, x: number, y: number, w: number, h: number, smoke = true): void {
  px(c, film(0.32), x + w, y + 6, 5, h - 2);
  courses(c, r, [R.brick], x, y + 3, w, h - 3, { w: [4, 6], h: [3, 3], vary: 0.7, gap: R.brick[1]! });
  px(c, film(0.34), x + w - 3, y + 3, 3, h - 3);
  // Lead dressed round the foot.
  px(c, film(0.5), x - 1, y + h, w + 2, 2);
  px(c, R.iron[1]!, x - 1, y + h - 2, w + 2, 2);
  px(c, R.iron[3]!, x - 1, y + h - 2, w, 1);
  px(c, R.brick[0]!, x - 1, y + 3, w + 2, 2);
  px(c, R.sand[4]!, x - 1, y, w + 2, 3);
  px(c, R.sand[5]!, x - 1, y, w, 1);
  px(c, R.sand[2]!, x - 1, y + 2, w + 2, 1);
  for (const k of [1, w - 5]) { px(c, R.brick[3]!, x + k, y - 4, 4, 4); px(c, R.brick[5]!, x + k, y - 4, 1, 4); px(c, R.brick[1]!, x + k + 3, y - 4, 1, 4); px(c, DARK, x + k, y - 5, 4, 1); }
  if (smoke) f.moving.push({ kind: 'smoke', x: x + 3, y: y - 6, color: '#f4e8f0' });
}
/** Draws a building aside and rings its silhouette. */
const ringed = (draw: Paint): Draw => (c, f, r, X, Y, W, H, b) => {
  const s = new Slate(W, H);
  draw(s, f, r, W, H, b);
  const { canvas, ctx } = makeCanvas(W, H);
  ctx.putImageData(new ImageData(s.ring().d, W, H), 0, 0);
  c.drawImage(canvas, X, Y);
};

// ---------------------------------------------------------------- the buildings

const hall: Paint = (c, f, r, W, H, b) => {
  const cx = W / 2;
  const ds = b.doors.map((d) => (d + 0.5) * T);
  const M = R.marble;
  // The bell tower, behind everything.
  const tw = cx - 18;
  stamp(c, ['.f.', 'fed', '.e.', '.d.'], cx - 1, 0, R.gold);
  dome(c, r, cx, 4, 11, (j) => (j < 3 ? 2 + j * 1.6 : 6 + Math.sqrt((j - 2) / 9) * 11), 9);
  courses(c, r, [R.sand], tw, 20, 36, 24, { w: [6, 10], h: [4, 5], t: 4, vary: 0.8, gap: R.sand[2]! });
  px(c, film(0.4), cx + 12, 20, 6, 24);
  for (const k of [-15, -5, 5]) {
    arched(c, M[2]!, cx + k - 1, 21, 12, 20, 5);
    arched(c, M[5]!, cx + k - 1, 21, 11, 20, 5);
    arched(c, DARK, cx + k, 22, 10, 19, 5);
    if (k === -5) stamp(c, ['...cc...', '..cedb..', '.cfedcb.', '.cfedcb.', 'cfeddccb', 'bbbbbbbb', '...ed...'], cx - 4, 24, R.gold);
  }
  cornice(c, r, M, cx - 21, 12, 42, 4, 3);
  // Copper over the long halls, steep caps over the corner pavilions.
  copper(c, r, 0, 32, W, 26);
  px(c, R.roofGreen[5]!, 60, 30, W - 120, 1);
  px(c, R.roofGreen[1]!, 60, 31, W - 120, 1);
  for (let i = 62; i < W - 60; i += 6) if (Math.abs(i - cx) > 24) { px(c, R.gold[3]!, i, 27, 1, 3); px(c, R.gold[5]!, i, 27); px(c, R.gold[1]!, i - 1, 29, 3, 1); }
  chimney(c, f, r, 71, 19, 13, 20);
  chimney(c, f, r, W - 84, 19, 13, 20, false);
  for (const s of [0, 1]) {
    const x = s ? W - 64 : 0;
    const edge = (j: number): [number, number] => { const e = 7 * (1 - Math.sqrt(1 - Math.max(0, 1 - j / 30) ** 2)) + 6 * Math.max(0, 1 - j / 24); return [e, e]; };
    copper(c, r, x, 16, 64, 42, edge);
    px(c, film(0.26), x + 50, 18, 9, 40);
    px(c, R.gold[1]!, x + 12, 15, 40, 1);
    px(c, R.gold[4]!, x + 12, 14, 40, 1);
    for (let i = 13; i < 52; i += 5) { px(c, R.gold[3]!, x + i, 11, 1, 3); px(c, R.gold[5]!, x + i, 11); }
    // An ox-eye window in a carved frame.
    blob(c, M[1]!, x + 32, 36, 11, 11);
    blob(c, M[4]!, x + 32, 36, 10, 10);
    blob(c, M[5]!, x + 31, 35, 9, 9);
    blob(c, M[2]!, x + 32, 36, 8, 8);
    win(c, f, r, x + 26, 30, 12, 12, { arch: 6, bare: true, sill: false });
    weave(c, x + 26, 36, 12, 6, (i, j) => (Math.hypot(i - 5.5, j) > 6 ? M[2]! : null));
    for (const k of [-15, 11]) stamp(c, ['.45..', '5443.', '4.43.', '..443', '..342', '.443.', '443..'], x + 32 + k, 38, M, M, k > 0);
  }
  // Balustrade, with somebody on every other post.
  for (const [a, w] of [[64, cx - 62 - 64], [cx + 62, W - 64 - cx - 62]] as const) {
    balustrade(c, a, 48, w, M);
    for (let i = 0; i <= 2; i++) { const p = a + 3 + (i * (w - 6)) / 2; px(c, M[4]!, p - 3, 47, 7, 10); px(c, M[5]!, p - 3, 47, 2, 10); px(c, M[2]!, p + 3, 48, 1, 9); if (i === 1) statue(c, p, 48, a < cx ? 0 : 1); }
  }
  // The walls: honey limestone, rougher at street level.
  courses(c, r, [R.sand, M], 0, 57, W, 48, { w: [9, 17], h: [6, 7], t: 4, vary: 1.1, gap: R.sand[2]! });
  courses(c, r, [R.sand], 0, 104, W, H - 104, { w: [13, 21], h: [9, 10], t: 3, vary: 0.8, cut: 1, gap: R.sand[1]! });
  for (const x of [64, W - 64]) { px(c, film(0.3), x === 64 ? 64 : x - 1, 57, x === 64 ? 6 : 1, H - 57); }
  cornice(c, r, M, 0, 55, W);
  cornice(c, r, M, 0, 53, 65);
  cornice(c, r, M, W - 65, 53, 65);
  ledge(c, M, 0, 101, W);
  for (const x of [1, 55, W - 63, W - 9]) for (let j = 0; j < 9; j++) if (68 + j * 9 < 98 || j > 4) stone(c, r, M, x - (j % 2), 67 + j * 9, 7 + (j % 2) * 2, 8, 4, 1, R.sand[1]!);
  const bay = (x: number, box: boolean): void => {
    if (!ds.some((d) => Math.abs(d - x) < 24)) win(c, f, r, x - 5, 113, 10, 25, { arch: 5, cloth: R.red, p: M });
    win(c, f, r, x - 5, 73, 10, 22, { hood: box ? 'tri' : 'flat', cloth: R.cloth, box, p: M });
  };
  for (const x of [15, 49, W - 49, W - 15]) bay(x, false);
  for (const x of [77, W - 77]) bay(x, true);
  bay(284, false);
  for (const d of ds) {
    // Each door under a balcony full of flowers.
    win(c, f, r, d - 7, 69, 14, 24, { arch: 5, cloth: R.red, p: M, sill: false });
    door(c, R.wood, d, H, 20, 33, { arch: 7, p: M });
    px(c, film(0.4), d - 20, 104, 44, 6);
    px(c, M[5]!, d - 20, 97, 40, 1);
    px(c, M[4]!, d - 20, 98, 40, 3);
    px(c, M[2]!, d - 20, 101, 40, 1);
    for (const s of [-17, 12]) { px(c, M[4]!, d + s, 102, 5, 4); px(c, M[5]!, d + s, 102, 2, 4); px(c, M[2]!, d + s + 1, 106, 3, 2); }
    px(c, R.iron[0]!, d - 19, 87, 38, 1);
    for (let i = -19; i < 19; i += 3) { px(c, R.iron[1]!, d + i, 88, 1, 9); px(c, R.iron[3]!, d + i, 91, 1, 1); }
    flowerBox(c, r, d - 17, 89, 13, R.red);
    flowerBox(c, r, d + 4, 89, 13, R.red);
    px(c, R.iron[0]!, d, 102, 1, 2);
    lantern(c, f, d, 104);
  }
  for (const x of [32, W - 32]) banner(c, x, 66, 14, 58, R.red);
  // The great porch.
  px(c, R.sand[1]!, cx - 60, 60, 120, H - 60);
  courses(c, r, [R.sand], cx - 60, 60, 120, H - 60, { w: [10, 16], h: [8, 9], t: 2, vary: 0.7, gap: R.sand[0]! });
  for (const k of [-37, 0, 37]) {
    win(c, f, r, cx + k - 8, 80, 16, 52, { arch: 8, cloth: R.red, p: R.sand, warm: k === 0 });
    px(c, R.iron[0]!, cx + k, 60, 1, 10);
    lantern(c, f, cx + k, 68);
  }
  px(c, film(0.52), cx - 60, 60, 120, 16);
  px(c, film(0.3), cx - 60, 76, 120, 12);
  px(c, film(0.16), cx - 60, 88, 120, H - 88);
  px(c, film(0.3), cx - 60, 60, 12, H - 60);
  for (let i = 0; i < 6; i++) column(c, r, cx - 59 + i * 21.6, 66, H - 74, 10, M);
  px(c, M[5]!, cx - 65, 57, 130, 1);
  px(c, M[4]!, cx - 65, 58, 130, 7);
  px(c, M[3]!, cx - 65, 62, 130, 1);
  px(c, M[2]!, cx - 65, 65, 130, 1);
  // A line of letters nobody has read for years.
  write(c, 'CONCORDIA', cx, 58, R.gold[1]!);
  pediment(c, r, cx, 33, 64, 23, M);
  clock(c, cx, 47, 7);
  for (let j = 0; j < 4; j++) { const k = 64 + j * 3; px(c, M[5]!, cx - k, H - 8 + j * 2, k * 2, 1); px(c, M[j % 2 ? 2 : 3]!, cx - k, H - 7 + j * 2, k * 2, 1); for (let i = 0; i < 9; i++) px(c, M[1]!, cx - k + int(r, k * 2), H - 7 + j * 2); }
  ivy(c, r, W - 20, H, 20, 84);
  ivy(c, r, 58, H, 13, 60);
  trails(c, r, W - 63, 58, 24, 18);
  for (const d of ds) for (const s of [-1, 1]) pot(c, r, d + s * 21, H, 'ball');
  weeds(c, r, 0, H, 58, 5);
  weeds(c, r, W - 62, H, 60, 7);
  for (const s of [-1, 1]) f.moving.push({ kind: 'flag', x: cx + s * 62, y: 26, color: '#d0383c' });
};

const bank: Paint = (c, f, r, W, H, b) => {
  const cx = W / 2;
  const M = R.marble;
  const ds = b.doors.map((d) => (d + 0.5) * T);
  // Slate, hipped at both ends.
  tiles(c, r, R.roofBlue, 0, 30, W, 24, { w: 8, h: 5, edge: (j) => [Math.max(0, 14 - j * 2.4), Math.max(0, 14 - j * 2.4)] });
  px(c, R.roofBlue[5]!, 14, 28, W - 28, 1);
  px(c, R.roofBlue[2]!, 14, 29, W - 28, 1);
  for (const x of [44, W - 58]) chimney(c, f, r, x, 17, 14, 22, x < cx);
  for (const x of [78, W - 78]) {
    // Round-headed dormers in lead.
    blob(c, R.roofBlue[0]!, x, 39, 10, 9);
    blob(c, R.roofBlue[3]!, x, 40, 9, 9);
    blob(c, R.roofBlue[5]!, x - 1, 39, 7, 7);
    px(c, M[4]!, x - 8, 40, 16, 13);
    win(c, f, r, x - 4, 36, 8, 14, { arch: 4, p: M, sill: false });
  }
  // The dome on its ring of windows, with a gilt figure of Thrift.
  stamp(c, ['..ff..', '..ed..', '.fedc.', 'f.ed.c', '..eec.', '..edc.', '.feedc'], cx - 3, 0, R.gold);
  dome(c, r, cx, 7, 27, (j) => 41 * Math.sqrt(1 - ((27 - j) / 27.5) ** 2) + 2, 15);
  px(c, film(0.2), cx + 20, 16, 14, 18);
  for (const [a, l] of [[-22, 7], [-19, 4], [-25, 5]] as const) px(c, R.roofGreen[5]!, cx + a, 17 - a / 11, 2, l);
  cornice(c, r, M, cx - 46, 33, 92, 4, 0);
  courses(c, r, [M], cx - 42, 42, 84, 16, { w: [6, 9], h: [5, 5], t: 3, gap: M[1]! });
  px(c, film(0.4), cx - 42, 42, 84, 3);
  // Two floors of dressed stone on a rough base.
  courses(c, r, [M, R.sand], 0, 54, W, 70, { w: [10, 18], h: [7, 8], t: 3.6, vary: 1.1, gap: M[1]! });
  courses(c, r, [R.sand, M], 0, 122, W, H - 122, { w: [14, 24], h: [10, 11], t: 3, vary: 0.9, cut: 2, gap: R.sand[0]! });
  cornice(c, r, M, 0, 52, W);
  ledge(c, M, 0, 119, W);
  px(c, film(0.2), W - 9, 54, 9, H - 54);
  for (const x of [0, W - 10]) for (let j = 0; j < 7; j++) stone(c, r, M, x + (x ? j % 2 : 0), 63 + j * 8, 9 - (j % 2), 7, 4, 1, M[1]!);
  for (const x of [24, 52, 80, W - 80, W - 52, W - 24]) {
    win(c, f, r, x - 5, 69, 11, 21, { hood: x === 52 || x === W - 52 ? 'tri' : 'flat', cloth: R.blue, p: M });
    win(c, f, r, x - 5, 97, 11, 17, { cloth: R.cloth, p: M, box: x === 24 || x === W - 80 });
    if (!ds.some((d) => Math.abs(d - x) < 16)) win(c, f, r, x - 6, 132, 12, 20, { arch: 5, bars: true, p: R.sand });
  }
  for (const d of ds) { door(c, R.iron, d, H, 16, 28, { arch: 6, p: M, bronze: true }); lantern(c, f, d - 17, 134); }
  // The porch: rose granite, gilt capitals, bronze doors.
  courses(c, r, [R.sand], cx - 68, 66, 136, H - 66, { w: [11, 18], h: [8, 9], t: 2, vary: 0.6, gap: R.sand[0]! });
  for (const k of [-43, 43]) win(c, f, r, cx + k - 7, 92, 14, 46, { arch: 7, p: R.sand, warm: true, bars: true });
  door(c, ['#3e1c24', '#6e3a1c', '#96561e', '#b87a28', '#e0ac44', '#fcdc6c'], cx, H - 6, 30, 56, { arch: 12, p: M, bronze: true });
  for (const s of [-1, 1]) lantern(c, f, cx + s * 24, 112);
  px(c, film(0.55), cx - 68, 66, 136, 14);
  px(c, film(0.34), cx - 68, 80, 136, 10);
  px(c, film(0.16), cx - 68, 90, 136, H - 98);
  px(c, film(0.28), cx - 68, 66, 11, H - 74);
  for (let i = 0; i < 6; i++) column(c, r, cx - 66 + i * 23.6 + (i > 2 ? 3 : 0) - (i < 3 ? 1 : 0), 73, H - 81, 11, ROSE, R.gold);
  px(c, M[5]!, cx - 73, 64, 146, 1);
  px(c, M[4]!, cx - 73, 65, 146, 7);
  px(c, M[2]!, cx - 73, 72, 146, 1);
  for (let i = -70; i < 70; i += 7) if (Math.abs(i + 2) > 34) { px(c, M[2]!, cx + i, 66, 4, 4); px(c, M[5]!, cx + i, 66, 3, 3); px(c, R.gold[3]!, cx + i + 1, 67, 2, 2); }
  write(c, 'BANK', cx, 65, R.gold[1]!);
  pediment(c, r, cx, 35, 73, 28, M);
  // A great coin, scales on it.
  blob(c, R.gold[0]!, cx, 51, 11, 11);
  blob(c, R.gold[2]!, cx, 51, 10, 10);
  blob(c, R.gold[5]!, cx - 1, 50, 9, 9);
  blob(c, R.gold[3]!, cx, 51, 9, 9);
  stamp(c, ['.....b.....', '.bbbbbbbbb.', '.b...b...b.', 'b.b..b..b.b', 'bbb..b..bbb', '.....b.....', '.....b.....', '...bbbbb...'], cx - 6, 47, R.gold);
  for (let j = 0; j < 4; j++) { const k = 72 + j * 3; px(c, M[5]!, cx - k, H - 8 + j * 2, k * 2, 1); px(c, M[j % 2 ? 2 : 3]!, cx - k, H - 7 + j * 2, k * 2, 1); for (let i = 0; i < 9; i++) px(c, M[1]!, cx - k + int(r, k * 2), H - 7 + j * 2); }
  // Red carpet down the steps.
  for (let j = 0; j < 4; j++) { px(c, R.red[3]!, cx - 11, H - 8 + j * 2, 22, 1); px(c, R.red[2]!, cx - 11, H - 7 + j * 2, 22, 1); px(c, R.gold[3]!, cx - 11, H - 8 + j * 2, 1, 2); px(c, R.gold[2]!, cx + 10, H - 8 + j * 2, 1, 2); }
  const bronze: Ramp = ['#3e1c24', '#6e3a1c', '#96561e', '#c88830', '#f2bc3c', '#fcdc6c'];
  lion(c, cx - 84, H, true, bronze);
  lion(c, cx + 84, H, false, bronze);
  ivy(c, r, 0, H, 17, 96);
  trails(c, r, W - 24, 60, 24, 30);
  weeds(c, r, 30, H, 56, 5);
  weeds(c, r, W - 40, H, 38, 5);
  for (const d of ds) pot(c, r, d + 21, H, 'bloom');
};

/** What the tower sees: sky, clouds, and the old town small at its feet. */
function mirrored(r: Rng, w: number, h: number): Slate {
  const c = new Slate(w, h);
  const sky: Ramp = ['#1c5490', '#2478b4', '#3694cc', '#5cb4dc', '#94d6e8', '#c8f0f0'];
    const n = hills(r, 26);
    weave(c, 0, 0, w, h, (i, j) => at(sky, 0.8 + (j / h) * 4 + (n(i, j * 2) - 0.5) * 1.3));
    const cloud = (x: number, y: number, k: number): void => {
      const lumps = [[-1.5, 0.35, 0.7], [-0.7, -0.15, 0.95], [0.25, -0.5, 1.1], [1.1, 0, 0.85], [1.9, 0.4, 0.55]] as const;
      for (const [a, b, s] of lumps) blob(c, '#8cb4dc', x + a * k + 1, y + b * k * 0.7 + 3, s * k, s * k * 0.75);
      for (const [a, b, s] of lumps) blob(c, '#d4e4f0', x + a * k, y + b * k * 0.7, s * k, s * k * 0.75);
      for (const [a, b, s] of lumps) blob(c, '#fffaea', x + a * k - 1, y + b * k * 0.7 - 2, s * k * 0.78, s * k * 0.52);
    };
    cloud(w * 0.3, 40, 13);
    cloud(w * 0.85, 74, 11);
    cloud(w * 0.2, 104, 10);
    cloud(w * 0.7, 14, 7);
    for (let x = -6, y = 0; x < w; ) {
      const q = 13 + int(r, 9);
      y = h - 48 - int(r, 24);
      const wall = one(r, [R.sand, R.cloth, R.sand, ROSE, R.brick]);
      const roof = one(r, [R.roofRed, R.roofRed, R.roofBlue]);
      for (let j = 0; j < 10; j++) px(c, at(roof, j % 3 === 2 ? 1 : 3), x + 5 - j / 2, y + j, q - 10 + j, 1);
      px(c, wall[3]!, x, y + 10, q, 60);
      px(c, wall[4]!, x, y + 10, 2, 60);
      px(c, wall[1]!, x + q - 2, y + 10, 2, 60);
      for (let j = y + 14; j < h; j += 9) for (let i = 3; i < q - 4; i += 6) { px(c, GLASS[1]!, x + i, j, 3, 4); px(c, GLASS[4]!, x + i, j, 1, 2); }
      x += q;
    }
    for (let i = 0; i < 6; i++) bush(c, r, R.leafCool, 6 + i * 15 + int(r, 6), h - 6 - int(r, 5), 8, 7);
  return c;
}

const tower: Paint = (c, f, r, W, H, b) => {
  const foot = H;
  const x = 20;
  const w = 72;
  const S = R.iron;
  // The low wing on the left, terraces spilling green.
  px(c, S[1]!, 0, 77, 22, H - 77);
  for (let j = 77; j < H - 36; j += 17) {
    win(c, f, r, 2, j + 5, 18, 9, { bare: true, sill: false, cols: 3, sash: S, warm: r() < 0.3 });
    px(c, R.marble[5]!, 0, j, 22, 1);
    px(c, R.marble[3]!, 0, j + 1, 22, 2);
    px(c, R.marble[1]!, 0, j + 3, 22, 1);
    if (j > 77) trails(c, r, 0, j - 3, 20, 9, one(r, [R.leaf, R.leafCool]), r() < 0.5 ? one(r, BLOOMS) : undefined);
  }
  bush(c, r, R.leaf, 6, 72, 7, 7);
  bush(c, r, R.leafCool, 15, 74, 6, 5, R.blossom);
  // The far side of the glass, in shade.
  for (let i = 0; i < 14; i++) {
    const t = 20 + Math.round(i * 0.8);
    px(c, at(GLASS, i > 11 ? 0 : 1), x + w + i, t, 1, H - t);
    px(c, S[4]!, x + w + i, t - 1, 1, 1);
  }
  for (let j = 28; j < H - 36; j += 8) for (const k of [1, 7]) { px(c, at(GLASS, one(r, [1, 2, 2, 3])), x + w + k, j + k * 0.4, 5, 6); px(c, GLASS[0]!, x + w + k, j + 6 + k * 0.4, 6, 1); }
  // The house next door, so the street does not end in nothing.
  courses(c, r, [R.brick], W - 6, 84, 6, H - 84, { w: [7, 8], h: [4, 4], t: 2.6, vary: 0.8, gap: R.brick[0]! });
  px(c, R.sand[4]!, W - 6, 82, 6, 1);
  px(c, R.sand[2]!, W - 6, 83, 6, 2);
  for (let j = 70; j < 82; j++) px(c, at(R.roofRed, j % 4 === 1 ? 1 : 3), W - 6 + Math.max(0, 74 - j), j, 6, 1);
  px(c, film(0.4), W - 6, 85, 3, H - 85);
  // Crown and masts.
  px(c, S[3]!, x + 52, 0, 1, 12);
  px(c, S[4]!, x + 14, 5, 1, 8);
  px(c, S[3]!, x + 49, 5, 7, 1);
  f.moving.push({ kind: 'blink', x: x + 52, y: 1, color: '#ff4a3c' });
  px(c, S[1]!, x + 8, 11, w - 16, 8);
  px(c, S[3]!, x + 8, 11, w - 16, 1);
  for (let i = 12; i < w - 12; i += 4) px(c, S[3]!, x + i, 13, 1, 5);
  for (const k of [18, 36, 48]) bush(c, r, R.leaf, x + k, 13, 5, 4);
  // The face: every pane sits at its own slight angle, so the picture in it is broken up.
  const pic = mirrored(r, w + 8, H - 48);
  px(c, GLASS[0]!, x, 17, w, H - 17);
  const cols = 8;
  const cw = w / cols;
  for (let j = 0, k = 0; j < H - 52; j += 9, k++)
    for (let i = 0; i < cols; i++) {
      const a = x + i * cw;
      const y = 20 + j;
      const dx = one(r, [0, 0, 1, 2, 3]);
      const dy = one(r, [-2, -1, 0, 0, 0, 1, 2]);
      c.copy(pic, i * cw + dx + 1, Math.max(0, Math.min(H - 56, j + dy)), cw - 1, 8, a, y);
      const q = r();
      if (q < 0.04) { px(c, R.gold[3]!, a, y, cw - 1, 8); px(c, R.gold[5]!, a, y, cw - 1, 3); if (q < 0.02) { px(c, R.bark[1]!, a + 1, y + 4, 2, 4); px(c, R.bark[2]!, a + 4, y + 5, 3, 3); } else px(c, R.gold[2]!, a, y + 6, cw - 1, 2); }
      else if (q < 0.1) for (let l = 0; l < 6; l += 2) px(c, R.cloth[l ? 3 : 4]!, a, y + l, cw - 1, 1);
      else if (q < 0.13) { px(c, 'rgba(28,38,80,0.45)', a, y, cw - 1, 8); bush(c, r, R.leaf, a + 4, y + 6, 3, 2); }
      // Bevel: light on the upper left edge, a glint now and then.
      px(c, 'rgba(255,255,240,0.5)', a, y, cw - 1, 1);
      px(c, 'rgba(255,255,240,0.28)', a, y + 1, 1, 7);
      px(c, 'rgba(28,38,80,0.35)', a, y + 7, cw - 1, 1);
      if ((i * 2 + k) % 11 === 3) for (let l = 0; l < 5; l++) px(c, 'rgba(255,255,240,0.75)', a + 6 - l, y + 1 + l, 2, 1);
      f.windows.push({ x: a, y, w: cw - 1, h: 8 });
    }
  for (let i = 0; i <= cols; i++) if (i % 2 === 0) { px(c, S[4]!, x + i * cw - 1, 17, 1, H - 50); px(c, S[5]!, x + i * cw - 1, 17 + ((i * 23) % 60), 1, 30); }
  for (let j = 0; j < H - 52; j += 45) { px(c, S[5]!, x, 18 + j, w, 1); px(c, S[3]!, x, 19 + j, w, 1); }
  px(c, S[5]!, x - 2, 16, w + 3, 1);
  px(c, S[4]!, x - 2, 17, w + 3, 2);
  px(c, S[2]!, x - 2, 19, w + 3, 1);
  // Castellan's mark: a tower cut out of a white shield.
  const m = x + w / 2;
  px(c, film(0.4), m - 11, 34, 26, 27);
  px(c, R.blue[0]!, m - 14, 29, 28, 28);
  px(c, R.cloth[5]!, m - 13, 30, 26, 26);
  px(c, R.cloth[3]!, m - 13, 54, 26, 2);
  px(c, R.cloth[3]!, m + 11, 30, 2, 26);
  const B = R.blue;
  for (const k of [-9, -3, 4]) px(c, B[2]!, m + k, 33, 5, 5);
  px(c, B[2]!, m - 9, 36, 18, 4);
  px(c, B[2]!, m - 7, 40, 14, 9);
  px(c, B[2]!, m - 9, 49, 18, 4);
  for (const [i, j, w2, h2] of [[-9, 33, 1, 7], [-7, 40, 2, 9], [-9, 49, 18, 1], [-3, 33, 1, 3], [4, 33, 1, 3]] as const) px(c, B[4]!, m + i, j, w2, h2);
  for (const [i, j, w2, h2] of [[-7, 40, 14, 1], [5, 41, 2, 8], [-9, 52, 18, 1], [8, 36, 1, 4]] as const) px(c, B[1]!, m + i, j, w2, h2);
  arched(c, R.cloth[5]!, m - 3, 43, 6, 6, 3);
  // A lobby of warm stone, trees in tubs, turning doors.
  const y = foot - 38;
  courses(c, r, [R.marble], 0, y, W, 38, { w: [14, 20], h: [9, 9], t: 3, vary: 0.8, gap: R.marble[1]! });
  px(c, R.marble[5]!, 0, y - 3, W, 1);
  px(c, R.marble[4]!, 0, y - 2, W, 2);
  px(c, R.blue[0]!, 0, y, W, 13);
  px(c, R.blue[1]!, 0, y + 1, W, 11);
  px(c, R.blue[2]!, 0, y + 1, W, 1);
  px(c, S[4]!, 0, y + 12, W, 1);
  px(c, film(0.45), 0, y + 13, W, 4);
  write(c, 'CASTELLAN', W / 2, y + 3, '#fffaea', R.blue[0]!);
  const d = (b.doors[0]! + 0.5) * T;
  for (const a of [7, d - 38 + 0, d + 20, W - 25]) if (Math.abs(a + 9 - d) > 20) win(c, f, r, a, foot - 21, 18, 17, { p: S, sash: S, cols: 2, warm: r() < 0.6 });
  px(c, S[1]!, d - 13, foot - 24, 26, 24);
  px(c, S[5]!, d - 13, foot - 24, 26, 1);
  px(c, S[4]!, d - 13, foot - 23, 1, 23);
  weave(c, d - 12, foot - 22, 24, 21, (i, j) => { const u = Math.abs(i - 11.5); return u < 0.6 ? S[5]! : u > 11 ? S[3]! : Math.round(u) === 6 ? S[4]! : j < 2 ? GLASS[0]! : at(R.gold, (i + j) % 11 < 2 ? 5 : j < 9 ? 3.4 : 2 + (i % 5 === 0 ? 1 : 0)); });
  px(c, R.gold[4]!, d - 2, foot - 13, 1, 5);
  px(c, R.gold[4]!, d + 1, foot - 13, 1, 5);
  px(c, R.marble[5]!, d - 16, foot - 2, 32, 1);
  px(c, R.marble[2]!, d - 16, foot - 1, 32, 1);
  pot(c, r, d - 21, foot);
  pot(c, r, d + 21, foot);
  px(c, film(0.2), W - 8, y, 8, 38);
};

/** Fort stone is warm grey with honey and violet blocks among it. */
const ROCK: Ramp = ['#3a2e4c', '#5c4c62', '#86707a', '#b09688', '#d6bc9a', '#f4e2b8'];
const RAGSTONE: readonly Ramp[] = [ROCK, R.stone, R.sand, ROCK];
/** Battlements on stone brackets, with the dark walk behind them. */
function battlements(c: Slate, r: Rng, x: number, y: number, w: number, step = 13): void {
  px(c, ROCK[0]!, x, y + 8, w, 12);
  for (let i = 2; i < w - 3; i += 8) { px(c, ROCK[3]!, x + i, y + 14, 4, 6); px(c, ROCK[4]!, x + i, y + 14, 1, 5); px(c, ROCK[1]!, x + i, y + 18, 4, 2); }
  courses(c, r, RAGSTONE, x, y + 7, w, 7, { w: [8, 13], h: [7, 7], t: 4, vary: 0.8, cut: 1, gap: ROCK[0]! });
  for (let i = 0; i + 5 < w; i += step) {
    const k = Math.min(step - 4, w - i);
    px(c, ROCK[0]!, x + i - 1, y, k + 2, 9);
    stone(c, r, one(r, RAGSTONE), x + i, y + 1, k, 8, 4, 1, ROCK[0]!);
    px(c, ROCK[5]!, x + i, y, k, 1);
    if (r() < 0.35) { px(c, R.leaf[2]!, x + i + 1, y, 5, 2); px(c, R.leaf[4]!, x + i + 1, y, 3, 1); }
  }
}
function slit(c: Slate, x: number, y: number, cross: boolean): void {
  px(c, ROCK[1]!, x - 4, y - 2, 9, 19);
  px(c, ROCK[4]!, x - 3, y - 1, 7, 17);
  px(c, ROCK[5]!, x - 3, y - 1, 6, 1);
  px(c, ROCK[2]!, x + 3, y - 1, 1, 17);
  px(c, DARK, x - 1, y + 1, 3, 13);
  if (cross) px(c, DARK, x - 3, y + 5, 7, 3);
  px(c, R.night[3]!, x + 1, y + 2, 1, 11);
  for (const j of [3, 11]) { px(c, ROCK[2]!, x - 3, y + j, 2, 1); px(c, ROCK[1]!, x + 2, y + j, 2, 1); }
}
function chain(c: Slate, x: number, y: number, h: number): void {
  for (let j = 0; j < h; j++) { const k = j % 4; if (k < 3) { px(c, R.iron[k ? 1 : 3]!, x, y + j, 2, 1); if (k === 1) { px(c, R.iron[4]!, x, y + j); px(c, DARK, x + 1, y + j); } } else px(c, R.iron[2]!, x + (j % 8 === 3 ? 0 : 1), y + j); }
}
/** Moss in small cushions, on ledges and in joints: more of it the lower you look. */
function moss(c: Slate, r: Rng, x: number, y: number, w: number, h: number): void {
  const n = hills(r, 11);
  for (let j = 0; j < h; j += 2)
    for (let i = (j % 4) * 1.5; i < w - 4; i += 4) {
      if (n(i, j) + (j / h) * 0.4 + r() * 0.5 < 1.2) continue;
      const q = 2 + int(r, 4);
      const a = x + i + int(r, 4);
      const b = y + j + int(r, 2);
      px(c, film(0.4), a, b + 2, q, 1);
      px(c, R.leaf[2]!, a, b, q, 2);
      px(c, R.leaf[r() < 0.4 ? 4 : 3]!, a, b, Math.max(1, q - 1), 1);
      if (q > 3) px(c, R.leaf[3]!, a + 1, b - 1, 2, 1);
    }
}

const fort: Paint = (c, f, r, W, H, b) => {
  const L: Laid = { w: [10, 20], h: [8, 11], t: 3.3, vary: 1.4, cut: 2, gap: ROCK[0]! };
  // The keep, under a great red roof.
  courses(c, r, [ROCK, R.sand], 112, 22, 144, 40, { ...L, w: [8, 14], h: [6, 7], t: 3 });
  px(c, film(0.25), 112, 22, 144, 40);
  tiles(c, r, R.roofRed, 106, 1, 156, 23, { w: 7, h: 5, moss: 0.3, edge: (j) => [(23 - j) * 0.9, (23 - j) * 0.9] });
  px(c, R.roofRed[5]!, 127, 0, 114, 1);
  px(c, film(0.45), 112, 24, 144, 5);
  for (const i of [128, 150, 210, 232]) win(c, f, r, i, 31, 8, 14, { arch: 4, p: ROCK, warm: r() < 0.6 });
  // The far parapet, seen between the merlons; then the curtain wall.
  courses(c, r, [ROCK], 41, 40, W - 82, 14, { w: [8, 14], h: [7, 7], t: 1.6, vary: 0.6, gap: ROCK[0]! });
  px(c, ROCK[2]!, 41, 40, W - 82, 1);
  courses(c, r, RAGSTONE, 0, 54, W, H - 54, L);
  battlements(c, r, 40, 36, W - 80);
  px(c, film(0.44), 40, 56, W - 80, 5);
  px(c, film(0.2), 40, 61, W - 80, 4);
  streaks(c, r, 44, 61, W - 88, 40, 40);
  for (const k of [136, 228]) { slit(c, k - 14, 84, true); slit(c, k + 14, 84, true); banner(c, k, 74, 13, 48, k < 180 ? R.blue : R.red, 'key'); slit(c, k, 134, false); }
  for (const k of [54, 314]) slit(c, k, 88, true);
  for (const k of [112, 256]) { px(c, R.iron[0]!, k - 1, 74, 4, 3); chain(c, k, 77, 26); stamp(c, ['.0000.', '0.33.0', '0.33.0', '0bcdb0', '0cedc0', '0cfec0', '000000'], k - 2, 103, R.iron); }
  for (const d of b.doors) {
    // Gatehouse of dressed blocks: arch, portcullis half up, iron-bound oak.
    const g = (d + 0.5) * T;
    px(c, film(0.4), g + 26, 60, 5, H - 60);
    courses(c, r, [R.sand, ROCK], g - 26, 56, 52, H - 56, { w: [9, 15], h: [8, 9], t: 3.6, vary: 1, cut: 1, gap: ROCK[1]! });
    px(c, ROCK[0]!, g - 27, 56, 1, H - 56);
    px(c, ROCK[0]!, g + 26, 56, 1, H - 56);
    battlements(c, r, g - 29, 39, 58, 12);
    px(c, film(0.44), g - 26, 59, 52, 5);
    // The city's arms.
    px(c, ROCK[0]!, g - 9, 75, 18, 19);
    px(c, R.sand[5]!, g - 8, 76, 16, 16);
    const arms = d === b.doors[0] ? R.blue : R.red;
    px(c, arms[2]!, g - 6, 78, 12, 9);
    px(c, arms[3]!, g - 6, 78, 6, 9);
    for (let j = 0; j < 5; j++) px(c, arms[2]!, g - 5 + j, 87 + j, 10 - j * 2, 1);
    stamp(c, ['f.e.d', 'feedc', '.eed.', '.ebd.', '.eed.', 'feedc'], g - 3, 80, R.gold);
    const a = 15;
    const y = H - 46;
    for (let k = 0; k <= 10; k++) { const t = Math.PI * (k / 10); stone(c, r, R.sand, Math.round(g - 3 - Math.cos(t) * 20), Math.round(y + 17 - Math.sin(t) * 18), 6, 6, 4 - (k > 6 ? 1 : 0), 1, ROCK[1]!); }
    for (let j = 0; j < 4; j++) for (const s of [-23, 15]) stone(c, r, R.sand, g + s, y + 20 + j * 7, 8, 6, s < 0 ? 4 : 3, 1, ROCK[1]!);
    arched(c, DARK, g - 15, y + 2, 30, 44, a);
    boards(c, r, d === b.doors[0] ? R.bark : R.wood, g - 13, y + 15, 26, 31, { w: [5, 6], nails: [4, 14, 24] });
    for (const j of [18, 28, 38]) { px(c, R.iron[0]!, g - 13, y + j + 1, 26, 2); px(c, R.iron[2]!, g - 13, y + j, 26, 2); px(c, R.iron[4]!, g - 13, y + j, 26, 1); for (let i = -11; i < 12; i += 5) { px(c, R.iron[5]!, g + i, y + j); } }
    px(c, DARK, g, y + 15, 1, 31);
    for (const s of [-4, 3]) { px(c, R.gold[1]!, g + s - 1, y + 31, 3, 4); px(c, R.gold[4]!, g + s - 1, y + 31, 2, 1); px(c, DARK, g + s, y + 32, 1, 2); }
    px(c, film(0.5), g - 13, y + 15, 26, 5);
    for (let i = -12; i < 14; i += 5) { px(c, R.iron[1]!, g + i, y + 5, 2, 13); px(c, R.iron[4]!, g + i, y + 5, 1, 12); px(c, R.iron[3]!, g + i, y + 18, 1, 2); }
    px(c, R.iron[3]!, g - 13, y + 10, 26, 1);
    px(c, R.iron[1]!, g - 13, y + 11, 26, 1);
    for (const s of [-1, 1]) {
      chain(c, g + s * 21 - 1, y - 20, 20);
      px(c, R.iron[0]!, g + s * 21 - 2, y - 22, 4, 3);
      f.moving.push({ kind: 'torch', x: g + s * 21, y: H - 30, color: '#ff9a3c' });
      // Soot over the flame.
      px(c, film(0.24), g + s * 21 - 2, H - 45, 4, 9);
      px(c, film(0.2), g + s * 21 - 1, H - 52, 3, 7);
    }
    px(c, ROCK[5]!, g - 18, H - 2, 36, 1);
    px(c, ROCK[2]!, g - 18, H - 1, 36, 1);
  }
  // Round towers: two open to the sky, one with a witch's hat.
  for (const k of [21, 184, W - 21]) {
    const mid = k === 184;
    const q = mid ? 23 : 21;
    const top = mid ? 47 : 40;
    px(c, film(0.42), k + q, 62, 7, H - 62);
    drum(c, r, RAGSTONE, k, top, q, H - top, { w: [9, 16], h: [8, 10], t: 3, cut: 2 });
    px(c, ROCK[0]!, k - q - 1, 62, 1, H - 62);
    px(c, ROCK[0]!, k + q, 62, 1, H - 62);
    if (mid) {
      px(c, ROCK[0]!, k - 25, 42, 50, 9);
      for (let i = -24; i < 24; i += 7) { px(c, R.bark[3]!, k + i, 43, 4, 7); px(c, R.bark[4]!, k + i, 43, 1, 7); }
      for (const i of [-11, 5]) win(c, f, r, k + i, 54, 6, 11, { arch: 3, p: ROCK, warm: true });
      cone(c, r, R.roofBlue, k, 1, 43, (j) => 2 + j * 0.42 + Math.max(0, j - 32) * 0.95, 14, 5);
      px(c, film(0.45), k - 23, 48, 46, 4);
      px(c, R.gold[3]!, k - 1, 0, 2, 3);
      f.moving.push({ kind: 'flag', x: k, y: -18, color: '#3c64bc' });
    } else {
      battlements(c, r, k - 21, 24, 42, 11);
      px(c, film(0.32), k + 8, 24, 13, 20);
      px(c, film(0.45), k - 20, 44, 41, 5);
      px(c, film(0.2), k - 20, 49, 41, 4);
      banner(c, k - 1, 58, 15, 38, R.red, 'tower');
    }
    slit(c, k - 2, mid ? 76 : 106, true);
    if (mid) slit(c, k - 2, 110, true);
    // Battered foot: great boulders.
    for (let i = -q - 2; i < q; ) { const s = 9 + int(r, 6); stone(c, r, one(r, RAGSTONE), k + i, H - 11, Math.min(s, q + 2 - i) - 1, 10, i < 4 ? 3 : 2, 2, ROCK[0]!); i += s; }
    streaks(c, r, k - q, 60, q * 2, 30, 8);
  }
  ivy(c, r, 0, H, 17, 80);
  ivy(c, r, 160, H, 14, 54);
  ivy(c, r, W - 16, H, 16, 110);
  ivy(c, r, 207, H, 12, 40);
  trails(c, r, 306, 52, 18, 30);
  trails(c, r, 42, 52, 16, 26);
  for (const [x, w] of [[42, 20], [116, 46], [208, 44], [308, 18]] as const) moss(c, r, x, H - 34, w, 33);
  weeds(c, r, 0, H, 60, 6);
  weeds(c, r, 116, H, 134, 11);
  weeds(c, r, 308, H, 60, 6);
};

const cells: Paint = (c, f, r, W, H) => {
  // The back wall of the pens: rough courses, damp and mossy below the bars.
  courses(c, r, [ROCK, R.stone, R.sand], 0, 8, W, H - 8, { w: [10, 19], h: [8, 10], t: 3.1, vary: 1.3, cut: 2, gap: ROCK[0]! });
  courses(c, r, [R.sand, ROCK], 0, 1, W, 8, { w: [16, 26], h: [8, 8], t: 4, vary: 0.8, cut: 1, gap: ROCK[1]! });
  px(c, film(0.46), 0, 9, W, 4);
  px(c, film(0.22), 0, 13, W, 4);
  // Spikes along the coping.
  for (let i = 4; i < W; i += 9) { px(c, R.iron[1]!, i, 0, 2, 3); px(c, R.iron[4]!, i, 0, 1, 2); }
  streaks(c, r, 0, 13, W, 36, 34);
  const piers = [0, 112, 208, W - 16];
  const win1 = (x: number): void => {
    win(c, f, r, x - 8, 19, 16, 15, { arch: 5, p: ROCK, sash: R.iron, warm: r() < 0.4 });
    for (let i = -7; i < 8; i += 4) { px(c, R.iron[0]!, x + i, 18, 2, 17); px(c, R.iron[3]!, x + i, 19, 1, 16); px(c, R.iron[5]!, x + i, 22 + int(r, 6), 1, 2); }
    px(c, R.iron[0]!, x - 8, 27, 16, 2);
    px(c, R.iron[3]!, x - 8, 27, 16, 1);
    // Damp running from the sill, green at the end, a drop about to fall.
    for (const [i, l] of [[-7, 19], [-5, 12], [4, 25], [6, 15]] as const) { px(c, film(0.34), x + i, 39, 2, l); px(c, R.leafCool[2]!, x + i, 40 + l * 0.45, 1, l * 0.5); px(c, R.leafCool[4]!, x + i, 38 + l); px(c, R.water[5]!, x + i, 40 + l, 1, 2); }
  };
  for (const x of [40, 88, 148, 188, 248, 296]) win1(x);
  ['I', 'II', 'III'].forEach((s, i) => {
    const x = [64, 168, 272][i]!;
    px(c, ROCK[0]!, x - 8, 20, 16, 13);
    px(c, R.sand[4]!, x - 7, 21, 14, 11);
    px(c, R.sand[5]!, x - 7, 21, 13, 1);
    px(c, R.sand[2]!, x - 6, 31, 13, 1);
    write(c, s, x, 23, R.red[1]!);
    // Days scratched into the wall, rings with nobody on them.
    for (let k = 0; k < 9; k++) if (k % 5 < 4) { px(c, ROCK[5]!, x - 9 + k * 2, 41, 1, 5); px(c, ROCK[0]!, x - 8 + k * 2, 41, 1, 5); }
    px(c, ROCK[5]!, x - 10, 44, 9, 1);
    for (const k of [-14, 15]) { px(c, R.iron[0]!, x + k - 1, 49, 4, 3); px(c, R.iron[4]!, x + k, 49); chain(c, x + k, 52, 13); }
  });
  for (const x of piers) {
    px(c, film(0.4), x + 15, 9, 6, H - 9);
    courses(c, r, [R.sand, ROCK], x, 7, 16, H - 7, { w: [15, 17], h: [8, 9], t: 3.6, vary: 0.8, cut: 1, gap: ROCK[0]! });
    px(c, film(0.26), x + 11, 7, 5, H - 7);
    stone(c, r, R.sand, x, 2, 16, 6, 4, 1, ROCK[0]!);
    px(c, film(0.4), x, 8, 16, 2);
  }
  moss(c, r, 0, H - 14, W, 12);
  ivy(c, r, 210, H, 12, 64);
  trails(c, r, 0, 6, 17, 34);
  trails(c, r, 113, 5, 14, 18);
  trails(c, r, W - 40, 5, 26, 14);
  weeds(c, r, 16, H, W - 32, 9);
  for (let i = 0; i < 26; i++) { const x = 20 + int(r, W - 44); px(c, one(r, [R.gold[2]!, R.gold[4]!, R.dirt[3]!]), x, H - 1 - int(r, 3), 3 + int(r, 4), 1); }
};

const station: Paint = (c, f, r, W, H, b) => {
  const M = R.cloth;
  const I = R.leafCool;
  const d = (b.doors[0]! + 0.5) * T;
  // Slate with a glazed lantern along the ridge.
  tiles(c, r, R.roofBlue, 0, 9, W, 42, { w: 8, h: 6, moss: 0.24, edge: (j) => [Math.max(0, 22 - j), Math.max(0, 22 - j)] });
  px(c, R.roofBlue[5]!, 22, 7, W - 44, 1);
  px(c, R.roofBlue[1]!, 22, 8, W - 44, 1);
  for (const [a, e] of [[42, 104], [170, 262]] as const) {
    px(c, film(0.4), a + 2, 20, e - a + 3, 4);
    px(c, I[0]!, a - 1, 2, e - a + 2, 18);
    for (let i = a; i < e; i += 8) { weave(c, i, 5, 7, 14, (u, v) => at(GLASS, (u + v + i) % 17 < 3 ? 5 : (u + v + i) % 17 < 7 ? 4 : v < 5 ? 3 : 2)); px(c, I[4]!, i + 7, 4, 1, 15); }
    px(c, I[5]!, a - 2, 2, e - a + 4, 1);
    px(c, I[3]!, a - 2, 3, e - a + 4, 2);
    px(c, I[4]!, a - 1, 12, e - a + 2, 1);
    px(c, I[1]!, a - 1, 19, e - a + 2, 1);
  }
  chimney(c, f, r, 24, 12, 12, 20);
  chimney(c, f, r, W - 34, 12, 12, 20);
  // Brick below, corners of pale stone.
  courses(c, r, [R.brick, R.brick, R.roofRed], 0, 51, W, H - 51, { w: [7, 8], h: [4, 4], t: 3.1, vary: 0.8, gap: R.brick[1]! });
  px(c, film(0.4), 0, 51, W, 4);
  courses(c, r, [R.sand], 0, H - 6, W, 6, { w: [13, 20], h: [6, 6], t: 3, cut: 1, gap: R.sand[0]! });
  for (let x = 14; x < W - 16; x += 26) if (Math.abs(x + 8 - d) > 24) win(c, f, r, x, H - 25, 16, 18, { p: M, sash: M, cols: 2, cloth: x % 3 ? R.red : undefined, arch: 5, warm: x % 4 === 1, sill: true });
  door(c, I, d, H, 18, 27, { p: M, arch: 6 });
  // Timetable and a poster for the sea.
  px(c, DARK, d + 19, H - 24, 11, 15);
  px(c, M[5]!, d + 20, H - 23, 9, 13);
  for (let j = 0; j < 5; j++) px(c, j ? M[1]! : R.red[2]!, d + 21, H - 21 + j * 2, 5 + (j % 2) * 2, 1);
  px(c, DARK, d - 30, H - 24, 11, 15);
  px(c, R.water[4]!, d - 29, H - 23, 9, 13);
  blob(c, R.gold[4]!, d - 23, H - 19, 2, 2);
  px(c, R.water[2]!, d - 29, H - 15, 9, 5);
  stamp(c, ['.5..', '.54.', '.543', '1111'], d - 28, H - 18, R.cloth);
  // The clock turret, straddling the eaves.
  px(c, film(0.4), d + 19, 16, 7, 38);
  courses(c, r, [R.brick, R.brick, R.roofRed], d - 18, 15, 36, 42, { w: [6, 8], h: [4, 4], t: 3.3, vary: 0.8, gap: R.brick[1]! });
  for (const s of [-18, 13]) for (let j = 0; j < 7; j++) stone(c, r, M, d + s - (s > 0 && j % 2 ? 2 : 0), 16 + j * 6, 5 + (j % 2) * 2, 5, 4, 1, R.brick[1]!);
  dome(c, r, d, 0, 14, (j) => 3 + j * 1.15 + Math.max(0, j - 9) * 1.4, 9);
  cornice(c, r, M, d - 21, 13, 42, 4, 3);
  clock(c, d, 34, 9);
  px(c, film(0.24), d + 12, 24, 6, 32);
  // The canopy: glass on green iron, a toothed valance, ferns between.
  px(c, film(0.36), 0, 67, W, 5);
  px(c, film(0.16), 0, 72, W, 4);
  px(c, I[0]!, 0, 55, W, 8);
  for (let i = 0; i < W; i += 12) {
    weave(c, i, 55, 11, 7, (u, v) => { const k = (u + 9 - v + i * 3) % 23; return at(GLASS, k < 2 ? 5 : k < 6 ? 4 : v < 2 ? 4 : 3); });
    px(c, I[3]!, i + 11, 54, 1, 8);
  }
  px(c, I[5]!, 0, 54, W, 1);
  px(c, I[4]!, 0, 61, W, 1);
  px(c, I[2]!, 0, 62, W, 2);
  for (let i = 0; i < W; i += 6) { const k = (i / 6) % 2 ? M : R.red; px(c, k[4 - ((i / 6) % 2 ? 0 : 1)]!, i, 64, 5, 4); px(c, k[2]!, i, 67, 5, 1); px(c, k[3]!, i + 1, 68, 3, 1); px(c, DARK, i + 5, 64, 1, 3); }
  for (let x = 4; x < W; x += 74) {
    const a = x > W - 12 ? W - 8 : x;
    if (Math.abs(a - d) < 16) continue;
    px(c, film(0.3), a + 4, 66, 2, H - 66);
    px(c, I[1]!, a, 65, 4, H - 65);
    px(c, I[4]!, a, 65, 1, H - 65);
    px(c, I[3]!, a + 1, 65, 1, H - 65);
    for (const s of [-1, 1]) for (const [i, j] of [[2, 5], [3, 4], [4, 3], [5, 2], [6, 2], [4, 6], [3, 7]] as const) px(c, I[s < 0 ? 4 : 3]!, a + 1.5 + s * i, 64 + j, 1, 2);
    px(c, R.gold[3]!, a - 1, 73, 6, 1);
    px(c, I[2]!, a - 1, H - 4, 6, 4);
    px(c, I[4]!, a - 1, H - 4, 5, 1);
  }
  for (const x of [34, 60, 164, 190, 242, 268]) {
    px(c, DARK, x, 65, 1, 5);
    free(c, x - 8, 66, 16, 17, (k) => {
      bush(k, r, R.leaf, 8, 7, 6, 4, one(r, [R.red, R.blossom, R.gold]));
      for (const [j, q] of [[10, 5], [11, 5], [12, 4], [13, 2]] as const) { px(k, R.bark[j < 11 ? 4 : 2]!, 8 - q, j, q * 2, 1); px(k, R.bark[j < 11 ? 5 : 3]!, 8 - q, j, q, 1); }
      for (const [i, j] of [[2, 9], [10, 10], [6, 11]] as const) leaf(k, R.leaf, i, j, 3, 2);
    });
  }
  sign(c, 'HARBOR', 215, 39, R.blue, '#fff4b4', 9);
  for (const k of [-26, 25]) px(c, I[1]!, 215 + k, 34, 1, 5);
  // Luggage waiting for its owner.
  free(c, W - 44, H - 15, 26, 15, (k) => {
    px(k, R.bark[2]!, 1, 6, 12, 8); px(k, R.bark[4]!, 1, 6, 12, 1); px(k, R.gold[3]!, 3, 6, 1, 8); px(k, R.gold[3]!, 10, 6, 1, 8);
    px(k, R.red[2]!, 13, 4, 10, 10); px(k, R.red[4]!, 13, 4, 9, 1); px(k, R.red[1]!, 21, 5, 2, 9); px(k, R.gold[4]!, 17, 8, 2, 2);
    px(k, R.roofGreen[2]!, 3, 2, 8, 4); px(k, R.roofGreen[4]!, 3, 2, 7, 1); px(k, R.gold[4]!, 6, 1, 3, 1);
  });
  weeds(c, r, 0, H, 40, 3);
};

const signals: Paint = (c, f, r, W, H, b) => {
  const d = (b.doors[0]! + 0.5) * T;
  // Saw-tooth roofs, two deep: glass to the north, tarred sheets to the south.
  const saw = (y: number, h: number, n: number, off: number): void => {
    const s = W / n;
    for (let q = -1; q < n; q++) {
      const a = Math.round(off + q * s);
      const run = hills(r, 4);
      weave(c, a, y, s, h + 1, (i, j) => {
        const lie = i - 11;
        if (i < 12) {
          if (j < (11 - i) * 0.55) return null;
          const g = (i + j + q * 5) % 15;
          if (i === 0 || i === 11 || i % 4 === 3) return i === 11 ? R.iron[1]! : R.cloth[4]!;
          return j % 9 === 8 ? R.cloth[3]! : at(GLASS, g < 2 ? 5 : g < 6 ? 4 : j < h * 0.4 ? 3 : 2);
        }
        const edge = (lie / (s - 11)) * h;
        if (j < edge) return null;
        if (j < edge + 1.2) return R.roofBlue[5]!;
        const v = run(i * 2.6, j * 0.32);
        if (i % 7 === 0) return R.roofBlue[1]!;
        if (v > 0.86) return R.brick[4]!;
        if (v > 0.78) return R.brick[2]!;
        return at(R.roofBlue, 2.4 + (i % 7 === 1 ? 1 : 0) + (v < 0.25 ? 1 : 0) - (j > h - 4 ? 1 : 0));
      });
    }
  };
  px(c, R.brick[1]!, 0, 26, W, 7);
  courses(c, r, [R.brick], 0, 33, W, 30, { w: [7, 8], h: [4, 4], t: 2, vary: 0.8, gap: R.brick[0]! });
  px(c, R.sand[3]!, 0, 32, W, 2);
  px(c, film(0.4), 0, 34, W, 5);
  saw(8, 24, 5, 14);
  chimney(c, f, r, W - 30, 6, 14, 60);
  for (const j of [22, 38]) { px(c, R.iron[1]!, W - 31, j, 16, 2); px(c, R.iron[4]!, W - 31, j, 12, 1); }
  saw(35, 28, 4, 0);
  courses(c, r, [R.brick, R.brick, R.roofRed], 0, 63, W, H - 63, { w: [7, 8], h: [4, 4], t: 2.8, vary: 1, gap: R.brick[0]! });
  cornice(c, r, R.sand, 0, 60, W, 5, 6);
  courses(c, r, [R.sand, ROCK], 0, H - 8, W, 8, { w: [12, 20], h: [8, 8], t: 3, cut: 1, gap: R.sand[0]! });
  for (const x of [0, 82, W - 8]) for (let j = 0; j < 6; j++) stone(c, r, R.sand, x + (x > 90 && j % 2 ? -2 : 0), 71 + j * 7, 8 + (j % 2) * 2, 6, 3.4, 1, R.brick[0]!);
  // The lever room, seen through its long window.
  const x = 12;
  const y = 80;
  px(c, R.sand[1]!, x - 4, y - 4, 70, 31);
  px(c, R.cloth[4]!, x - 3, y - 3, 68, 29);
  px(c, R.cloth[5]!, x - 3, y - 3, 67, 1);
  px(c, R.night[2]!, x, y, 62, 23);
  px(c, R.night[3]!, x, y + 3, 62, 10);
  px(c, R.bark[2]!, x, y + 17, 62, 6);
  px(c, R.bark[4]!, x, y + 17, 62, 1);
  // Shelf of block instruments, a lamp, then the levers.
  px(c, R.bark[3]!, x, y + 7, 62, 1);
  for (let i = 3; i < 58; i += 9) { px(c, R.bark[4]!, x + i, y + 2, 6, 5); px(c, R.cloth[5]!, x + i + 1, y + 3, 3, 3); px(c, R.red[2]!, x + i + 2, y + 4, 1, 1); px(c, R.gold[4]!, x + i + 2, y + 1, 2, 1); }
  ([R.red, R.blue, R.gold, R.cloth, R.red, R.leaf, R.blue, R.gold, R.red, R.cloth, R.leaf, R.red] as Ramp[]).forEach((p, i) => {
    const a = x + 4 + i * 5;
    const lean = i % 4 === 1 ? 2 : i % 5 === 3 ? 1 : 0;
    for (let j = 0; j < 10; j++) px(c, at(p, j < 1 ? 5 : 3), a + Math.round((lean * (10 - j)) / 5), y + 9 + j, 2, 1);
    for (let j = 0; j < 10; j++) px(c, at(p, 1), a + 1 + Math.round((lean * (10 - j)) / 5), y + 10 + j, 1, 1);
    px(c, R.iron[5]!, a + Math.round(lean * 2), y + 8, 2, 2);
  });
  weave(c, x, y, 62, 23, (i, j) => { const k = (i + j) % 31; return k < 3 ? 'rgba(200,240,250,0.4)' : k < 5 ? 'rgba(200,240,250,0.18)' : j < 2 ? film(0.5) : null; });
  for (const i of [15, 31, 46]) { px(c, R.cloth[4]!, x + i, y, 1, 23); px(c, R.cloth[2]!, x + i + 1, y, 1, 23); }
  px(c, R.cloth[5]!, x - 5, y + 24, 72, 1);
  px(c, R.sand[2]!, x - 5, y + 25, 72, 2);
  f.windows.push({ x, y, w: 15, h: 17 }, { x: x + 17, y, w: 14, h: 17 }, { x: x + 33, y, w: 13, h: 17 }, { x: x + 48, y, w: 14, h: 17 });
  flowerBox(c, r, x + 2, y + 23, 18, R.gold);
  flowerBox(c, r, x + 40, y + 23, 18, R.red);
  door(c, R.roofBlue, d, H, 18, 28, { p: R.sand, arch: 6 });
  win(c, f, r, 131, 86, 16, 24, { arch: 6, p: R.sand, sash: R.cloth, warm: true });
  sign(c, 'SIGNALS', d, 68, R.leafCool, '#fcdc6c', 7);
  // Semaphore on the roof, wires swinging to the poles.
  const m = 90;
  px(c, R.bark[1]!, m, 1, 3, 40);
  px(c, R.bark[4]!, m, 1, 1, 40);
  px(c, R.gold[3]!, m, 0, 3, 1);
  for (let j = 14; j < 38; j += 4) { px(c, R.iron[3]!, m + 4, j, 4, 1); px(c, R.iron[1]!, m + 8, j - 2, 1, 5); }
  for (let i = 0; i < 17; i++) px(c, at(R.red, i > 10 && i < 14 ? 5 : 3), m - 3 - i, 4 + Math.round(i * 0.4), 1, 5);
  for (let i = 0; i < 17; i++) px(c, at(R.red, i > 10 && i < 14 ? 4 : 1), m - 3 - i, 8 + Math.round(i * 0.4), 1, 1);
  for (let i = 0; i < 13; i++) px(c, at(R.gold, i > 7 && i < 10 ? 0 : 3), m - 3 - i, 18, 1, 4);
  px(c, DARK, m - 2, 2, 6, 6);
  px(c, R.red[3]!, m - 1, 3, 2, 4);
  px(c, R.leafCool[4]!, m + 2, 3, 2, 4);
  f.moving.push({ kind: 'blink', x: m, y: 5, color: '#ffb0a0' });
  for (const [a, y0, e, y1] of [[m + 3, 12, W - 31, 24], [0, 30, m, 14], [m + 3, 16, W - 31, 30]] as const) for (let i = a; i < e; i++) { const u = (i - a) / (e - a); px(c, DARK, i, y0 + (y1 - y0) * u + Math.sin(u * Math.PI) * 5); }
  // Insulators, conduits, dials and the fuse box: Hollis has been here.
  px(c, film(0.34), W - 18, 72, 3, H - 78);
  for (const [k, p] of [[-22, R.iron], [-18, R.gold]] as const) { px(c, p[1]!, W + k, 70, 3, H - 76); px(c, p[4]!, W + k, 70, 1, H - 76); for (const j of [76, 92, 108]) { px(c, p[2]!, W + k - 1, j, 5, 2); px(c, p[5]!, W + k - 1, j, 3, 1); } }
  for (const j of [77]) { blob(c, R.gold[1]!, W - 20, j + 3, 6, 6); blob(c, R.gold[4]!, W - 20, j + 3, 5, 5); blob(c, R.cloth[5]!, W - 20, j + 3, 4, 4); px(c, R.red[2]!, W - 20, j, 1, 4); px(c, R.red[2]!, W - 19, j + 2, 1, 1); }
  px(c, film(0.4), W - 24, H - 25, 20, 17);
  px(c, R.gold[0]!, W - 27, H - 28, 19, 18);
  px(c, R.gold[2]!, W - 26, H - 27, 17, 16);
  px(c, R.gold[4]!, W - 26, H - 27, 16, 1);
  px(c, R.gold[3]!, W - 25, H - 26, 14, 13);
  stamp(c, ['..00', '.00.', '0000', '..00', '.00.', '.0..'], W - 24, H - 24, [DARK]);
  px(c, DARK, W - 18, H - 25, 7, 10);
  px(c, R.leafCool[4]!, W - 17, H - 24, 2, 2);
  px(c, R.red[3]!, W - 14, H - 24, 2, 2);
  for (const k of [-17, -14]) px(c, R.iron[4]!, W + k, H - 20, 2, 4);
  f.moving.push({ kind: 'blink', x: W - 16, y: H - 23, color: '#a4ff9c' });
  ivy(c, r, 0, H, 10, 56);
  weeds(c, r, 0, H, 88, 6);
  weeds(c, r, 122, H, 40, 3);
};

const warehouse: Paint = (c, f, r, W, H, b) => {
  const g = (b.doors[0]! + 0.5) * T;
  // Shingles gone silver and green.
  tiles(c, r, R.bark, 0, 10, W, 48, { w: 6, h: 6, t: 3.2, moss: 0.52 });
  px(c, R.bark[5]!, 0, 8, W, 2);
  px(c, R.bark[1]!, 0, 10, W, 1);
  // A tin patch and two skylights.
  for (const [x, w] of [[7, 20], [W - 26, 20]] as const) {
    px(c, film(0.36), x + 1, 40, w + 2, 3);
    px(c, R.bark[0]!, x - 1, 23, w + 2, 17);
    px(c, R.cloth[4]!, x, 24, w, 15);
    weave(c, x + 1, 25, w - 2, 13, (i, j) => ((i + 1) % 6 === 0 ? R.cloth[3]! : at(GLASS, (i + j) % 14 < 2 ? 5 : (i + j) % 14 < 6 ? 4 : j < 4 ? 3 : 2)));
    px(c, R.cloth[5]!, x, 24, w, 1);
    f.windows.push({ x: x + 1, y: 25, w: w - 2, h: 13 });
  }
  // The front: tarred boards at the sides, a tall gable in the middle.
  boards(c, r, R.wood, 0, 57, W, H - 57, { w: [6, 9], t: 2.6, nails: [6, 34], rot: true });
  px(c, film(0.5), 0, 57, W, 4);
  px(c, film(0.24), 0, 61, W, 4);
  const half = (j: number): number => (j < 17 ? 4 + j * 1.55 : 30 + (j - 17) * 0.86);
  const gh = 54;
  px(c, film(0.36), g + 40, 44, 26, 16);
  c.within([...Array.from({ length: gh }, (_, j) => [Math.round(g - half(j) + 1), 4 + j, Math.round(half(j) * 2 - 2), 1] as const), [g - 50, 57, 100, H - 57]], () => {
  boards(c, r, R.plank, g - 62, 4, 124, H - 4, { w: [6, 9], t: 3.7, nails: [34, 56], rot: true });
  });
  // Bargeboards, lit on the left slope and dark on the right.
  for (let j = 0; j < gh; j++) {
    const k = Math.round(half(j));
    const y = 3 + j;
    px(c, R.bark[0]!, g - k - 4, y, 2, 1); px(c, R.red[3]!, g - k - 3, y, 4, 1); px(c, R.red[4]!, g - k - 3, y, 1, 1); px(c, R.red[1]!, g - k + 1, y, 1, 1); px(c, film(0.4), g - k + 2, y, 3, 1);
    px(c, R.red[2]!, g + k - 1, y, 4, 1); px(c, R.red[1]!, g + k + 2, y, 1, 1); px(c, film(0.24), g + k - 3, y, 2, 1); px(c, R.bark[0]!, g + k + 3, y, 1, 1);
  }
  px(c, R.red[4]!, g - 6, 1, 12, 1);
  px(c, R.red[3]!, g - 7, 2, 14, 3);
  for (const s of [-1, 1]) { px(c, R.bark[1]!, g + s * 50 - 2, 57, 4, H - 57); px(c, R.bark[4]!, g + s * 50 - 2, 57, 1, H - 57); px(c, R.bark[3]!, g + s * 50 - 1, 57, 1, H - 57); }
  px(c, film(0.3), g + 52, 60, 5, H - 60);
  // Loft door, open on the dark, sacks inside.
  px(c, R.bark[0]!, g - 11, 22, 22, 24);
  px(c, R.cloth[4]!, g - 10, 23, 20, 22);
  px(c, DARK, g - 8, 25, 16, 20);
  px(c, R.night[2]!, g - 7, 27, 14, 9);
  for (const [a, w] of [[-7, 7], [0, 7], [-4, 7]] as const) { const y = a === -4 ? 34 : 39; px(c, R.sand[2]!, g + a, y, w, 6); px(c, R.sand[4]!, g + a, y, w - 1, 4); px(c, R.sand[5]!, g + a + 1, y, 3, 1); px(c, R.sand[1]!, g + a + 2, y - 1, 2, 1); }
  px(c, R.cloth[5]!, g - 12, 45, 24, 1);
  px(c, R.bark[2]!, g - 12, 46, 24, 2);
  for (const s of [-1, 1]) { const a = s < 0 ? g - 22 : g + 11; boards(c, r, R.wood, a, 23, 11, 22, { w: [5, 6], t: 3 }); px(c, R.cloth[4]!, a, 23, 11, 1); px(c, R.cloth[3]!, a, 44, 11, 1); px(c, R.cloth[4]!, a, 23, 1, 22); px(c, R.cloth[2]!, a + 10, 23, 1, 22); for (let i = 0; i < 9; i++) px(c, R.cloth[4]!, a + 1 + i, 24 + Math.round((s < 0 ? i : 8 - i) * 2.3), 1, 3); }
  // The hoist: beam, wheel, rope, and a crate on its way up.
  px(c, film(0.34), g + 4, 20, 26, 3);
  px(c, R.bark[0]!, g - 3, 13, 35, 6);
  px(c, R.bark[3]!, g - 3, 14, 34, 4);
  px(c, R.bark[5]!, g - 3, 14, 34, 1);
  px(c, R.bark[2]!, g - 3, 17, 34, 1);
  for (let i = 0; i < 9; i++) px(c, R.bark[2]!, g + 6 + i, 27 - i, 2, 2);
  blob(c, R.iron[0]!, g + 27, 20, 4, 4);
  blob(c, R.iron[3]!, g + 27, 20, 3, 3);
  px(c, R.iron[5]!, g + 25, 18, 2, 1);
  px(c, R.gold[3]!, g + 26, 19, 2, 2);
  for (let j = 23; j < 39; j++) px(c, at(R.sand, j % 3 ? 4 : 1), g + 29, j, 1, 1);
  for (let j = 21; j < 56; j++) px(c, at(R.sand, j % 3 ? 3 : 1), g + 24, j, 1, 1);
  free(c, g + 22, 38, 15, 15, (k) => { for (let i = 0; i < 6; i++) { px(k, R.sand[4]!, 7 - i, 1 + i * 0.7); px(k, R.sand[3]!, 7 + i, 1 + i * 0.7); } boards(k, r, R.plank, 1, 5, 13, 9, { along: true, w: [3, 3], t: 4 }); px(k, R.plank[1]!, 1, 5, 2, 9); px(k, R.plank[1]!, 12, 5, 2, 9); });
  // The great door on its rail.
  const dw = 54;
  px(c, film(0.45), g - 29, H - 38, 60, 38);
  px(c, DARK, g - 28, H - 36, dw + 2, 36);
  for (const s of [0, 1]) {
    const a = g - 27 + s * 27;
    boards(c, r, R.red, a, H - 35, 26, 35, { w: [6, 7], t: 2.6, rot: true });
    const bar = (x: number, y: number, w: number, h: number): void => { px(c, R.cloth[1]!, x, y + (h > w ? 0 : 1), w, h); px(c, R.cloth[3]!, x, y, w, h); px(c, R.cloth[5]!, x, y, w > h ? w : 1, w > h ? 1 : h); };
    for (let i = 0; i < 26; i++) { const y = H - 32 + i * 1.12; const x = s ? a + 25 - i : a + i; px(c, R.red[0]!, x, y + 3, 1, 2); px(c, R.cloth[3]!, x, y, 1, 4); px(c, R.cloth[5]!, x, y, 1, 1); }
    bar(a, H - 35, 26, 3);
    bar(a, H - 4, 26, 3);
    bar(a, H - 35, 3, 34);
    px(c, R.cloth[3]!, a + 23, H - 32, 3, 28);
    px(c, R.cloth[2]!, a + 25, H - 32, 1, 28);
    for (const [i, j] of [[1, -34], [24, -34], [1, -3], [24, -3]] as const) px(c, R.iron[1]!, a + i, H + j, 1, 1);
  }
  px(c, R.iron[1]!, g - 3, H - 20, 2, 6); px(c, R.iron[1]!, g + 3, H - 20, 2, 6); px(c, R.iron[4]!, g - 3, H - 20, 1, 5); px(c, R.iron[4]!, g + 3, H - 20, 1, 5);
  px(c, R.iron[0]!, g - 36, H - 40, 72, 3);
  px(c, R.iron[3]!, g - 36, H - 40, 72, 1);
  for (const k of [-24, -6, 4, 22]) { blob(c, R.iron[0]!, g + k, H - 38, 3, 3); blob(c, R.iron[4]!, g + k, H - 38, 1, 1); }
  sign(c, 'DOCK 7', g - 0, 47, R.cloth.map((_, i) => ['#6e5448', '#d4b484', '#faeac4', '#faeac4', '#fffcf0', '#fffcf0'][i]!), R.red[1]!, 8, true);
  lantern(c, f, g - 40, 62);
  lantern(c, f, g + 40, 62);
  // Side windows, and what a dock leaves lying about.
  for (const x of [15, W - 33]) win(c, f, r, x, 68, 18, 11, { p: R.cloth, sash: R.cloth, cols: 3, warm: x > 99 });
  px(c, R.bark[0]!, 40, 64, 3, 2);
  // A coil of rope on its peg.
  weave(c, 34, 64, 15, 17, (i, j) => { const u = Math.hypot((i - 7) / 7, (j - 8) / 8.4); if (u > 1.03 || u < 0.36) return null; return u > 0.9 ? R.bark[0]! : at(R.sand, (Math.floor(u * 7.5) % 2 ? 3 : 4.4) - (i + j > 17 ? 1 : 0) - ((i + j * 2) % 5 === 0 ? 1 : 0)); });
  blob(c, R.red[0]!, W - 42, 71, 7, 7);
  for (let k = 0; k < 60; k++) { const t = (k / 60) * 6.28; for (const q of [3.4, 4.6, 5.8]) px(c, at(Math.floor(k / 7.5) % 2 ? R.red : R.cloth, q > 5 ? 3 : 4), W - 42.5 + Math.cos(t) * q, 70.5 + Math.sin(t) * q); }
  blob(c, R.wood[1]!, W - 42, 71, 2, 2);
  const barrel = (x: number, k: Ramp): void => free(c, x, H - 19, 15, 19, (q) => {
    weave(q, 1, 1, 13, 17, (i, j) => { const e = j < 2 || j > 14 ? 1 : 0; if (i < e || i > 12 - e) return null; if (j === 0) return at(k, 5); if (j < 3) return at(k, i % 4 ? 2 : 1); if (j === 4 || j === 12) return at(R.iron, i < 5 ? 5 : i < 9 ? 3 : 1); if (j === 5 || j === 13) return R.iron[0]!; return at(k, [2, 4, 5, 4, 2, 4, 4, 1, 3, 3, 1, 2, 1][i]!); });
  });
  barrel(1, R.bark);
  barrel(14, R.wood);
  barrel(W - 17, R.plank);
  free(c, W - 34, H - 16, 18, 16, (k) => { boards(k, r, R.plank, 1, 3, 16, 12, { along: true, w: [4, 4], t: 3 }); px(k, R.plank[5]!, 1, 1, 16, 2); for (const i of [1, 14]) { px(k, R.plank[2]!, i, 3, 3, 12); px(k, R.plank[4]!, i, 3, 1, 12); } for (let i = 0; i < 5; i++) px(k, one(r, [R.red[3]!, R.red[4]!, R.gold[3]!]), 3 + i * 2.6, 0, 2, 2); });
  weeds(c, r, 28, H, 24, 4);
  weeds(c, r, W - 50, H, 48, 4);
};

const laundry: Paint = (c, f, r, W, H, b) => {
  const d = (b.doors[0]! + 0.5) * T;
  const M = R.cloth;
  tiles(c, r, R.roofRed, 0, 6, W, 51, { w: 7, h: 6, moss: 0.26, edge: (j) => [Math.max(0, 9 - j * 0.5), Math.max(0, 9 - j * 0.5)] });
  px(c, R.roofRed[5]!, 9, 4, W - 18, 2);
  px(c, R.roofRed[1]!, 9, 6, W - 18, 1);
  for (let i = 12; i < W - 14; i += 8) px(c, R.roofRed[3]!, i, 4, 1, 2);
  chimney(c, f, r, 14, 8, 13, 26);
  // The boiler's copper stack, steam and all.
  px(c, film(0.34), W - 18, 12, 6, 32);
  for (let i = 0; i < 9; i++) px(c, at(R.brick, [3, 5, 5, 4, 3, 3, 2, 1, 1][i]!), W - 28 + i, 4, 1, 40);
  for (const j of [10, 24, 38]) { px(c, R.gold[1]!, W - 29, j, 11, 3); px(c, R.gold[4]!, W - 29, j, 8, 1); }
  px(c, R.brick[1]!, W - 30, 3, 13, 2); px(c, R.brick[4]!, W - 30, 2, 11, 1);
  px(c, R.brick[3]!, W - 27, 0, 7, 2);
  f.moving.push({ kind: 'smoke', x: W - 24, y: -1, color: '#ffffff' }, { kind: 'smoke', x: W - 22, y: 1, color: '#e4f4fc' });
  for (const [k, w] of [[56, 10], [120, 10]] as const) {
    // Dormers with their own little roofs and window boxes.
    px(c, film(0.4), k + 12, 28, 6, 22);
    px(c, R.roofRed[0]!, k - 11, 26, 22, 23);
    plaster(c, r, AQUA, k - 10, 26, 20, 22, 0);
    for (let j = 0; j < 12; j++) { const e = Math.round(3 + j * 0.98); px(c, at(R.roofRed, j % 4 === 3 ? 1 : 3), k - e, 15 + j, e * 2, 1); px(c, R.roofRed[5]!, k - e, 15 + j, 2, 1); px(c, R.roofRed[1]!, k + e - 2, 15 + j, 2, 1); px(c, R.roofRed[0]!, k - e - 1, 15 + j); px(c, R.roofRed[0]!, k + e, 15 + j); if (j % 4 !== 3) for (let i = -e + 3; i < e - 3; i += 5) px(c, R.roofRed[2]!, k + i + (j > 4 ? 2 : 0), 15 + j); }
    px(c, film(0.44), k - 10, 27, 20, 2);
    win(c, f, r, k - w / 2, 31, w, 13, { p: M, cloth: R.red, box: true });
  }
  // Washing across the roof.
  for (let i = 27; i < W - 28; i++) if (Math.abs(i - 56) > 11 && Math.abs(i - 120) > 11) { const u = (i - 27) / (W - 55); px(c, M[5]!, i, 18 + Math.sin(u * Math.PI) * 6); }
  ([[71, R.cloth], [81, R.red], [90, R.blue], [99, R.gold], [30, R.blue], [38, R.cloth]] as Array<[number, Ramp]>).forEach(([x, p], i) => {
    const l = 11 + (i % 3) * 3;
    const y = x < 50 ? 20 : 25;
    px(c, film(0.36), x + 2, y + 2, 7, l);
    weave(c, x, y, 7, l, (u, v) => at(p, (v < 1 ? 5 : 3.6) + (u === 1 || u === 4 ? 1 : u === 6 || u === 3 ? -1 : 0) - (v > l - 2 ? 1 : 0)));
    if (i % 2) { px(c, p[4]!, x - 2, y, 2, 4); px(c, p[2]!, x + 7, y, 2, 4); }
    px(c, R.bark[4]!, x + 1, y - 1, 1, 2); px(c, R.bark[4]!, x + 5, y - 1, 1, 2);
  });
  // Sea-green plaster, cream corners.
  plaster(c, r, AQUA, 0, 57, W, H - 57, 0);
  streaks(c, r, 10, 64, W - 20, 20, 14, 0.1);
  cornice(c, r, M, 0, 54, W, 6, 5);
  courses(c, r, [R.sand], 0, H - 8, W, 8, { w: [11, 18], h: [8, 8], t: 3, cut: 1, gap: R.sand[0]! });
  for (const x of [0, W - 8]) for (let j = 0; j < 4; j++) stone(c, r, M, x + (x && j % 2 ? -2 : 0), 65 + j * 7, 8 + (j % 2) * 2, 6, 4, 1, AQUA[1]!);
  px(c, film(0.16), W - 8, 63, 8, H - 63);
  door(c, R.red, d, H, 18, 26, { p: M, arch: 5 });
  for (const s of [0, 1]) {
    const x = s ? d + 23 : 17;
    const w = 48;
    // Drums turning behind the glass, shirts going round.
    px(c, M[1]!, x - 3, H - 26, w + 6, 21);
    px(c, M[4]!, x - 2, H - 25, w + 4, 19);
    px(c, GLASS[1]!, x, H - 23, w, 16);
    px(c, GLASS[2]!, x, H - 15, w, 8);
    for (let i = 0; i < 3; i++) {
      const a = x + 8 + i * 16;
      px(c, M[3]!, a - 6, H - 19, 13, 12); px(c, M[5]!, a - 6, H - 19, 12, 1); px(c, M[2]!, a + 6, H - 19, 1, 12);
      blob(c, R.iron[2]!, a, H - 12, 5, 5); blob(c, R.iron[5]!, a, H - 12, 4, 4); blob(c, R.water[2]!, a, H - 12, 3, 3);
      const p = one(r, [R.red, R.gold, R.blossom, R.leaf]);
      px(c, p[3]!, a - 2, H - 12, 4, 2); px(c, p[4]!, a - 1, H - 13, 2, 1); px(c, R.water[5]!, a - 2, H - 14, 2, 1);
    }
    weave(c, x, H - 23, w, 16, (i, j) => { const k = (i + j) % 27; return j < 1 ? film(0.5) : k < 3 ? 'rgba(240,255,250,0.42)' : k === 5 ? 'rgba(240,255,250,0.3)' : null; });
    for (const k of [15, 31]) { px(c, M[4]!, x + k, H - 23, 1, 16); px(c, M[2]!, x + k + 1, H - 23, 1, 16); }
    for (const k of [0, 17, 33]) f.windows.push({ x: x + k, y: H - 23, w: 14, h: 16 });
    px(c, M[5]!, x - 4, H - 7, w + 8, 1); px(c, M[2]!, x - 4, H - 6, w + 8, 1);
    // Awning: folds, scallops, sun on its top.
    px(c, film(0.42), x - 1, H - 25, w + 2, 6);
    for (let i = -4; i < w + 4; i += 6) {
      const p = (i + 4) % 12 ? M : R.water;
      const o = (i + 4) % 12 ? 1 : 0;
      for (let j = 0; j < 9; j++) { const u = x + i + Math.round(((i - w / 2) / w) * (j - 8) * -0.5); px(c, at(p, (j < 2 ? 4 : 3) + o), u, H - 35 + j, 6, 1); px(c, at(p, 2 + o), u + 5, H - 35 + j, 1, 1); }
      px(c, at(p, 2 + o), x + i, H - 26, 6, 2); px(c, at(p, 1 + o), x + i + 1, H - 24, 4, 1); px(c, at(p, 5), x + i + 1, H - 34, 3, 1);
    }
    px(c, R.iron[1]!, x - 4, H - 36, w + 8, 1);
  }
  sign(c, 'LAUNDRY', d, 57, R.water, '#fffcf0', 7);
  // Tubs on the pavement, full of suds.
  for (const [x, k] of [[d - 27, 0], [d + 14, 1], [W - 19, 0]] as const) free(c, x, H - 15, 16, 15, (q) => {
    weave(q, 1, 5, 13, 9, (i, j) => { const e = j > 6 ? 1 : 0; if (i < e || i > 12 - e) return null; if (j === 2 || j === 6) return at(R.iron, i < 6 ? 5 : 2); return at(k ? R.wood : R.bark, [3, 5, 4, 2, 4, 4, 2, 3, 3, 1, 2, 2, 1][i]!); });
    for (const [a, b2, s] of [[4, 4, 3], [9, 4, 3], [6, 3, 3], [11, 5, 2]] as const) { blob(q, R.water[4]!, a, b2 + 1, s, s - 1); blob(q, R.cloth[5]!, a, b2, s, s - 1); }
    px(q, R.blossom[4]!, 8, 2); px(q, R.water[5]!, 4, 4, 2, 1);
  });
  for (const [x, y, s] of [[d - 15, H - 21, 2], [d + 27, H - 23, 2], [d - 12, H - 28, 1], [W - 6, H - 20, 2]] as const) { blob(c, R.water[4]!, x, y, s, s); px(c, R.cloth[5]!, x - 1, y - 1, 1, 1); }
  ivy(c, r, 0, H, 10, 60, R.leaf, R.blossom);
  weeds(c, r, 8, H, 50, 5);
  weeds(c, r, 126, H, 30, 3);
};

export const LANDMARKS: Record<string, Draw> = {
  hall: ringed(hall), bank: ringed(bank), tower: ringed(tower), fort: ringed(fort), cells: ringed(cells),
  station: ringed(station), signals: ringed(signals), warehouse: ringed(warehouse), laundry: ringed(laundry),
};
