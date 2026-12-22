/**
 * Building parts: roofs, walls, windows, doors, shops, plants. Everything takes a ramp of six tones, dark to light,
 * and is lit from the upper left. The helpers that take a plain colour make a ramp of it first.
 */
import type { Rng } from '../../engine/rng';
import { drawBits, measureBits } from '../engine/font';
import type { Ctx } from '../engine/screen';
import { INK, blob, px, shade } from './paint';
import { R, type Ramp } from './palette';

export interface Win { x: number; y: number; w: number; h: number }
/** Parts that move; drawn over the still picture every frame. */
export interface Moving { kind: 'flag' | 'smoke' | 'torch' | 'blink'; x: number; y: number; color: string }
export interface Fittings { windows: Win[]; moving: Moving[] }

export const GLASS = '#3c64a8';
export const STONE = '#eadcc0';
const PANES: Ramp = ['#1e2458', '#2c4084', '#4470b8', '#74acdc', '#b0dcf2', '#f2fcff'];

// ---------------------------------------------------------------- tools

function mix(a: string, b: string, k: number): string {
  const p = parseInt(a.slice(1), 16);
  const q = parseInt(b.slice(1), 16);
  const f = (s: number): number => Math.round(((p >> s) & 255) * (1 - k) + ((q >> s) & 255) * k);
  return `#${((f(16) << 16) | (f(8) << 8) | f(0)).toString(16).padStart(6, '0')}`;
}
const made = new Map<string, Ramp>();
/** Six tones round one colour: shadows turn to violet, lights to yellow. */
export function rampOf(col: string): Ramp {
  let k = made.get(col);
  if (!k) made.set(col, (k = [mix(shade(col, -0.7), '#3c1450', 0.25), mix(shade(col, -0.45), '#54205c', 0.2), mix(shade(col, -0.2), '#7c3460', 0.12), col, mix(col, '#fff0a8', 0.32), mix(col, '#fffce4', 0.66)]));
  return k;
}
const tone = (k: Ramp, t: number): string => k[Math.max(0, Math.min(5, Math.round(t)))]!;
/** Shadow laid over what is already there. */
export const dim = (c: Ctx, k: number, x: number, y: number, w = 1, h = 1): void => px(c, `rgba(38,2,60,${k})`, x, y, w, h);
export const glow = (c: Ctx, k: number, x: number, y: number, w = 1, h = 1): void => px(c, `rgba(255,240,160,${k})`, x, y, w, h);
const int = (r: Rng, n: number): number => Math.floor(r() * n);
const pick = <V>(r: Rng, a: readonly V[]): V => a[int(r, a.length)]!;

/** Pixel by pixel, joining runs of one colour. */
function area(c: Ctx, x: number, y: number, w: number, h: number, f: (x: number, y: number) => string | null): void {
  for (let j = y; j < y + h; j++) {
    let from = x;
    let last: string | null = null;
    for (let i = x; i <= x + w; i++) {
      const k = i < x + w ? f(i, j) : null;
      if (k === last) continue;
      if (last) px(c, last, from, j, i - from, 1);
      last = k;
      from = i;
    }
  }
}
/** Draw only inside some rows of pixels. */
function within(c: Ctx, rows: Array<[number, number, number]>, draw: () => void): void {
  c.save();
  c.beginPath();
  for (const [x, y, w] of rows) c.rect(Math.round(x), y, Math.round(w), 1);
  c.clip();
  draw();
  c.restore();
}
/** A little picture written out by hand: rows parted by '/', '.' is clear. */
export function stamp(c: Ctx, x: number, y: number, art: string, pal: Ramp | Record<string, string>, flip = false): void {
  x = Math.round(x);
  y = Math.round(y);
  art.split('/').forEach((row, j) => {
    for (let i = 0; i < row.length; i++) {
      const k = (pal as Record<string, string>)[row[i]!];
      if (k) px(c, k, x + (flip ? row.length - 1 - i : i), y + j);
    }
  });
}
/** A canvas kept in main memory. Houses are thousands of tiny rectangles read back for their outlines, and that is ten times slower on the graphics card. */
export function sheet(w: number, h: number): { canvas: HTMLCanvasElement; ctx: Ctx } {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  return { canvas, ctx: canvas.getContext('2d', { willReadFrequently: true })! };
}
/** Draws a part on a sheet of its own first and rings it in its own colours, much darker (as `sprite` in paint.ts), so that it stands out from what is behind it. */
export function apart(c: Ctx, x: number, y: number, w: number, h: number, draw: (c: Ctx) => void): void {
  const { canvas, ctx: g } = sheet(w, h);
  g.save();
  g.translate(-x, -y);
  draw(g);
  g.restore();
  const d = g.getImageData(0, 0, w, h).data;
  const on = (i: number, j: number): boolean => i >= 0 && j >= 0 && i < w && j < h && d[(j * w + i) * 4 + 3]! > 128;
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      if (on(i, j)) continue;
      const k = on(i, j + 1) ? (j + 1) * w + i : on(i + 1, j) ? j * w + i + 1 : on(i - 1, j) ? j * w + i - 1 : on(i, j - 1) ? (j - 1) * w + i : -1;
      if (k >= 0) px(g, `rgb(${Math.round(d[k * 4]! * 0.34 + 14)},${Math.round(d[k * 4 + 1]! * 0.26 + 6)},${Math.round(d[k * 4 + 2]! * 0.34 + 20)})`, i, j);
    }
  c.drawImage(canvas, x, y);
}
/** Smooth hills of 0..1, for moss, wear and weather. */
function field(r: Rng): (x: number, y: number) => number {
  const t = Array.from({ length: 256 }, () => r());
  const at = (i: number, j: number): number => t[(Math.floor(t[i & 255]! * 256) + j * 7) & 255]!;
  return (x, y) => {
    const i = Math.floor(x);
    const j = Math.floor(y);
    const s = (k: number): number => k * k * (3 - 2 * k);
    const a = s(x - i);
    const b = s(y - j);
    return (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b;
  };
}

// ---------------------------------------------------------------- roofs

export type Cover = 'round' | 'pan' | 'slate' | 'shingle';
/** One tile of each kind, in tones of its ramp. The first column is the joint, the first row lies in the shadow of the course above. */
const TILE: Record<Cover, string[]> = {
  round: ['12222222', '13444433', '13433332', '13333332', '02333320', '00122100'],
  pan: ['112211', '134421', '134431', '134331', '133321', '133321', '012210'],
  slate: ['1222222', '1444443', '1433333', '1333332', '0111111'],
  shingle: ['12222', '14434', '13433', '13323', '13332', '01111'],
};
const MOSS: Ramp = ['#1c4430', '#345c2c', '#527c2c', '#74a034', '#9cbc44', '#c8d864'];
/** The tone of a roof at u along the course and v up from the eave. */
export type Roofing = (u: number, v: number, light: number) => string;
export function roofing(r: Rng, kind: Cover, k: Ramp, moss = 0.5): Roofing {
  const art = TILE[kind].map((s) => [...s].map(Number));
  const ph = art.length;
  const pw = art[0]!.length;
  const n = field(r);
  const luck = Array.from({ length: 512 }, () => r());
  return (u, v, light) => {
    const row = Math.floor(v / ph);
    const j = ph - 1 - (v - row * ph);
    const slip = kind === 'round' ? (row & 1) * 4 : kind === 'pan' ? 0 : Math.floor(luck[(row * 13) & 511]! * pw);
    const col = Math.floor((u + slip + 640) / pw);
    const i = u + slip + 640 - col * pw;
    const q = luck[(col * 37 + row * 101) & 511]!;
    let t = art[j]![i]!;
    // Tiles come in lots: broad patches of older and newer ones, then a few odd ones.
    const lot = n(col * 0.31 + 9, row * 0.37);
    let b = lot > 0.66 ? 0.6 : lot < 0.3 ? -0.6 : 0;
    if (q > 0.88) b += 1;
    else if (q < 0.1) b -= 1;
    if (t >= 2) t += b + light;
    else t += Math.min(0, light);
    // Moss starts in the joints and spreads over whole tiles where it is damp; the shape of the tile still shows.
    const damp = n(u * 0.075 + 40, v * 0.1 + 7) - Math.min(0.08, v * 0.0012);
    const edge = 1 - moss * 0.36;
    if (damp > edge + 0.05 ? q < 0.8 || t < 3 : damp > edge - 0.06 && (art[j]![i]! < 2 || j === 1)) return tone(MOSS, t + (t > 2 ? 0 : 1));
    return tone(k, t);
  };
}
/** Caps along the top of a roof. */
export function ridge(c: Ctx, k: Ramp, x: number, y: number, w: number): void {
  for (let i = 0; i < w; i += 9) {
    const n = Math.min(9, w - i);
    px(c, k[3]!, x + i, y, n, 5);
    px(c, k[5]!, x + i + 1, y, n - 3, 1);
    px(c, k[4]!, x + i, y + 1, n - 2, 2);
    px(c, k[2]!, x + i, y + 4, n, 1);
    px(c, k[1]!, x + i + n - 1, y, 1, 5);
    px(c, k[4]!, x + i, y, 1, 4);
  }
  px(c, k[0]!, x, y + 5, w, 1);
  dim(c, 0.3, x, y + 6, w, 2);
}
/** The lip of a roof: the round ends of the last tiles, a board, and the shadow they throw on the wall. */
export function eave(c: Ctx, k: Ramp, x: number, y: number, w: number, deep = 7): void {
  dim(c, 0.46, x + 4, y + 6, w - 8, deep - 4);
  for (let i = 4; i < w - 4; i += 6) { dim(c, 0.46, x + i, y + 2 + deep, Math.min(5, w - 4 - i), 1); dim(c, 0.46, x + i + 1, y + 3 + deep, Math.min(3, w - 5 - i), 1); }
  dim(c, 0.14, x + 4, y + 2 + deep, w - 8, 5);
  for (let i = 0; i < w; i += 6) {
    const n = Math.min(6, w - i);
    px(c, k[0]!, x + i, y, n, 4);
    px(c, k[3]!, x + i + 1, y, n - 1, 3);
    px(c, k[4]!, x + i + 1, y, Math.max(1, n - 3), 2);
    px(c, k[5]!, x + i + 2, y, 1, 1);
    px(c, k[1]!, x + i + n - 1, y + 1, 1, 2);
    if (n > 4) px(c, k[1]!, x + i + 2, y + 3, 3, 1);
  }
  px(c, R.wood[0], x + 1, y + 4, w - 2, 2);
  px(c, R.wood[2], x + 2, y + 4, w - 4, 1);
}
/** A slope facing the street. `side` px at each end belong to the slopes that turn the corner (a hip). */
export function slope(c: Ctx, f: Roofing, k: Ramp, x: number, y: number, w: number, h: number, side: number, slant = 0): void {
  const at = (j: number, n: number): number => Math.round(n * Math.max(0, 1 - (j + 1) / h));
  area(c, x, y, w, h, (i, jj) => {
    const j = jj - y;
    const o = at(j, slant);
    const a = i - x;
    const b = x + w - 1 - i;
    if (a < o || b < o) return null;
    const s = at(j, side);
    const v = h - 1 - j;
    if (a < s) return f(a + v, v, 0.7);
    if (b < s) return f(b + v, v, -1.2);
    return f(a, v, 0);
  });
  if (side) {
    // Caps down the two corners.
    for (let j = 4; j < h - 1; j += 5)
      for (const s of [0, 1]) {
        const a = at(j, side);
        const q = s ? x + w - a - 3 : x + a - 2;
        px(c, k[0]!, q - 1, j + y + 3, 6, 2);
        px(c, k[s ? 2 : 4]!, q, j + y, 5, 3);
        px(c, k[s ? 1 : 3]!, q, j + y + 2, 5, 2);
        px(c, k[s ? 3 : 5]!, q, j + y, 2, 2);
      }
  }
  const m = Math.max(side, slant);
  ridge(c, k, x + m - 1, y - 2, w - m * 2 + 2);
}
/**
 * A roof whose gable faces the street: two slopes running back. (cx, y) is the tip at the back, `deep` how far the
 * ridge runs, `half` the half width, `rise` how far the slopes fall over it.
 */
export function gableRoof(c: Ctx, f: Roofing, k: Ramp, cx: number, y: number, half: number, rise: number, deep: number): void {
  const fall = (d: number): number => Math.round((d * rise) / half);
  for (let d = 0; d < half; d++)
    for (const s of [0, 1]) {
      const top = y + fall(d);
      const x = s ? cx + d : cx - 1 - d;
      area(c, x, top, 1, deep, (_i, j) => f(j - top + (s ? 300 : 0), half - 1 - d, s ? -0.9 : 0.5));
    }
  for (let j = 0; j < deep; j += 8) {
    const n = Math.min(8, deep - j);
    px(c, k[4]!, cx - 3, y + j, 3, n);
    px(c, k[5]!, cx - 2, y + j + 1, 1, n - 3);
    px(c, k[3]!, cx, y + j, 1, n);
    px(c, k[2]!, cx + 1, y + j, 2, n);
    px(c, k[0]!, cx - 3, y + j + n - 1, 6, 1);
    dim(c, 0.35, cx + 3, y + j + 2, 2, n);
  }
}
/** The boards along a gable, with the tile ends on top and the shadow below. (cx, y) is the tip. */
export function verge(c: Ctx, k: Ramp, cx: number, y: number, half: number, rise: number, wood: Ramp = R.wood): void {
  const fall = (d: number): number => Math.round((d * rise) / half);
  for (let d = half - 1; d >= 0; d--)
    for (const s of [0, 1]) {
      const x = s ? cx + d : cx - 1 - d;
      const t = y + fall(d);
      if (d < half - 3) { dim(c, 0.46, x, t + 8, 1, 5); dim(c, 0.2, x, t + 13, 1, 2 + (d % 3)); }
      px(c, k[s ? 3 : 5]!, x, t, 1, 1);
      px(c, k[d % 5 === 4 ? 1 : s ? 2 : 4]!, x, t + 1, 1, 2);
      px(c, k[0]!, x, t + 3, 1, 1);
      px(c, wood[s ? 3 : 4]!, x, t + 4, 1, 1);
      px(c, wood[s ? 2 : 3]!, x, t + 5, 1, 2);
      px(c, wood[0]!, x, t + 7, 1, 1);
    }
  // A finial holds the tip together.
  px(c, wood[0]!, cx - 2, y - 2, 4, 12);
  px(c, wood[4]!, cx - 1, y - 2, 1, 10);
  px(c, wood[2]!, cx, y - 2, 1, 10);
}
/** The rows inside a gable, for `inside`. */
export const gableRows = (cx: number, y: number, half: number, rise: number): Array<[number, number, number]> =>
  Array.from({ length: rise }, (_, j) => { const n = Math.floor(((j + 1) * half) / rise); return [cx - n, y + j, n * 2]; });
export const inside = within;

export function tiles(c: Ctx, r: Rng, col: string, x: number, y: number, w: number, h: number): void {
  const f = roofing(r, 'round', rampOf(col), 0.3);
  const [x0, y0] = [Math.round(x), Math.round(y)];
  area(c, x0, y0, Math.round(w), Math.round(h), (i, j) => f(i - x0, y0 + Math.round(h) - 1 - j, 0));
}

// ---------------------------------------------------------------- walls

/** Rows of single bricks, each with its own lit edge. */
export function brickwork(c: Ctx, r: Rng, k: Ramp, x: number, y: number, w: number, h: number, bw = 8, bh = 4): void {
  // Mortar close to the bricks in tone, or the wall turns into a grid.
  px(c, mix(k[1]!, k[2]!, 0.45), x, y, w, h);
  const n = field(r);
  for (let j = 0, row = 0; j < h; j += bh, row++)
    for (let i = row % 2 ? -Math.floor(bw / 2) : 0; i < w; i += bw) {
      const a = Math.max(0, i);
      const b = Math.min(w, i + bw - 1);
      const t = Math.min(bh - 1, h - j);
      if (b <= a || t < 1) continue;
      const lot = n((i + x) * 0.05, row * 0.23);
      const q = r();
      const m = q > 0.95 ? 4 : q < 0.08 ? 2 : lot > 0.7 ? 4 : lot < 0.3 ? 2 : 3;
      px(c, k[m]!, x + a, y + j, b - a, t);
      if (bh > 5 || q > 0.4) px(c, mix(k[m]!, tone(k, m + 1), 0.7), x + a, y + j, b - a - 1, 1);
      if (t > 2) px(c, mix(k[m]!, tone(k, m - 1), 0.6), x + a + 1, y + j + t - 1, b - a - 1, 1);
      if (bh > 5) { px(c, tone(k, m + 1), x + a, y + j, 1, t - 1); px(c, tone(k, m - 1), x + b - 1, y + j + 1, 1, t - 1); if (q > 0.3 && q < 0.55) px(c, tone(k, m - 1), x + a + 2 + int(r, bw - 6), y + j + 2 + int(r, 3), 3, 1); }
    }
}
export const bricks = (c: Ctx, r: Rng, col: string, x: number, y: number, w: number, h: number, bw = 8, bh = 4): void => brickwork(c, r, rampOf(col), Math.round(x), Math.round(y), Math.round(w), Math.round(h), bw, bh);
export const stoneBlocks = (c: Ctx, r: Rng, col: string, x: number, y: number, w: number, h: number): void => bricks(c, r, col, x, y, w, h, 16, 8);

/** Limewash laid on with a trowel: short strokes that gather into lighter and darker clouds. */
export function plaster(c: Ctx, r: Rng, k: Ramp, x: number, y: number, w: number, h: number): void {
  px(c, k[3]!, x, y, w, h);
  const n = field(r);
  c.save();
  c.beginPath();
  c.rect(x, y, w, h);
  c.clip();
  for (let j = 0; j < h; j += 3)
    for (let i = (j % 2) * 3; i < w; i += 6) {
      const m = n((x + i) * 0.055, (y + j) * 0.075);
      const a = i + int(r, 4);
      if (m > 0.6 && r() < 0.75) stamp(c, x + a, y + j, pick(r, ['.44444/4444..', '4444/.44', '.4444/444444/..44']), k);
      else if (m < 0.33 && r() < 0.6) stamp(c, x + a, y + j, pick(r, ['.2222/2222', '222', '..222/22222/.22']), k);
    }
  if (h > 26) for (let i = 0; i < w / 40; i++) stamp(c, x + 3 + int(r, w - 10), y + 8 + int(r, h - 18), pick(r, ['2...../.12.../...1../...212/.....1', '..2./.1../.12./...1/...2', '1.../.2../.1../..12/....2']), k, r() < 0.5);
  c.restore();
}
/** Where the plaster has come away: whole bricks showing in broken rows, the rim of the plaster catching the light. */
export function worn(c: Ctx, r: Rng, k: Ramp, x: number, y: number, w: number, h: number): void {
  const at: Array<[number, number, number]> = [];
  const rows = Math.max(2, Math.round(h / 4));
  for (let j = 0; j < rows; j++) {
    const v = Math.abs((j + 0.5) / rows - 0.5) * 2;
    const n = Math.max(1, Math.round((w / 7) * Math.sqrt(1.15 - v * v)));
    let a = x + (w - n * 7) / 2 + (j % 2 ? 3 : 0) + int(r, 3) - 1;
    for (let i = 0; i < n; i++, a += 7) { const q = (i === 0 || i === n - 1) && r() < 0.5 ? 4 : 6; at.push([Math.round(a), y + j * 4, q]); if (q < 6) a -= 2; }
  }
  for (const [a, b, n] of at) { px(c, k[5]!, a, b + 2, n + 2, 3); px(c, k[4]!, a - 1, b + 1, n + 3, 1); }
  for (const [a, b, n] of at) px(c, k[1]!, a - 1, b - 1, n + 2, 5);
  for (const [a, b, n] of at) { const m = 2 + int(r, 3); px(c, tone(R.brick, m), a, b, n, 3); px(c, tone(R.brick, m + 1), a, b, n - 1, 1); }
}
export function stucco(c: Ctx, r: Rng, col: string, x: number, y: number, w: number, h: number): void {
  const k = rampOf(col);
  plaster(c, r, k, x, y, w, h);
  if (r() < 0.6 && w > 30) worn(c, r, k, Math.round(x + 4 + r() * (w - 26)), Math.round(y + h - 18 - r() * 10), 14, 10);
}
/** Field stones along the foot of a wall: two courses, corners knocked off, weeds in the cracks. */
export function plinth(c: Ctx, r: Rng, k: Ramp, x: number, y: number, w: number, h: number): void {
  px(c, k[0]!, x, y, w, h);
  const rows = Math.max(1, Math.round(h / 5));
  for (let j = 0; j < rows; j++) {
    const a = y + Math.round((j * h) / rows);
    const t = y + Math.round(((j + 1) * h) / rows) - a - 1;
    for (let i = j % 2 ? -4 : 0; i < w; ) {
      const n = 5 + int(r, 6);
      const p = Math.max(0, i);
      const q = Math.min(w, i + n - 1);
      const m = r() < 0.3 ? 4 : r() < 0.25 ? 2 : 3;
      if (q - p > 1) {
        px(c, k[m]!, x + p, a, q - p, t);
        px(c, tone(k, m + 1), x + p + 1, a, q - p - 2, 1);
        px(c, tone(k, m - 1), x + p, a + t - 1, q - p, 1);
        px(c, k[1]!, x + (r() < 0.5 ? p : q - 1), a + (r() < 0.5 ? 0 : t - 1));
      }
      i += n;
    }
  }
  for (let i = int(r, 12); i < w - 4; i += 9 + int(r, 22)) stamp(c, x + i, y + h - 3, pick(r, ['.4.3./34.43/23332', '..4/4.3/332', '.3../3432/2321']), R.leaf);
}
/** Sawn timber with grain, lit along its upper or left edge. */
export function beam(c: Ctx, r: Rng, x: number, y: number, w: number, h: number, k: Ramp = R.bark): void {
  px(c, k[0]!, x, y, w, h);
  const flat = w > h;
  const [n, t] = flat ? [w, h] : [h, w];
  const line = (m: number, a: number, b: number, len: number): void => (flat ? px(c, k[m]!, x + a, y + b, Math.min(len, n - a), 1) : px(c, k[m]!, x + b, y + a, 1, Math.min(len, n - a)));
  for (let b = 0; b < t - 1; b++) line(b ? 2 : 4, 0, b, n);
  for (let a = int(r, 6); a < n; a += 5 + int(r, 9)) line(pick(r, [1, 3, 3]), a, 1 + int(r, Math.max(1, t - 2)), 3 + int(r, 6));
  for (let a = int(r, 9); a < n; a += 7 + int(r, 12)) line(5, a, 0, 2 + int(r, 3));
}
/** A slanting timber between two points, `w` thick. */
export function brace(c: Ctx, x0: number, y0: number, x1: number, y1: number, w = 5, k: Ramp = R.bark): void {
  const n = Math.abs(y1 - y0);
  for (let j = 0; j <= n; j++) {
    const x = Math.round(x0 + ((x1 - x0) * j) / n);
    const y = y0 + (y1 > y0 ? j : -j);
    px(c, k[0]!, x, y, w, 1);
    px(c, k[4]!, x, y, 1, 1);
    px(c, k[j % 7 < 3 ? 3 : 2]!, x + 1, y, w - 3, 1);
    px(c, k[j % 5 < 2 ? 1 : 2]!, x + w - 2, y, 1, 1);
  }
}
/** Boards standing side by side, with knots, nails and split ends. */
export function boards(c: Ctx, r: Rng, k: Ramp, x: number, y: number, w: number, h: number, bw = 6): void {
  for (let i = 0; i < w; i += bw) {
    const n = Math.min(bw, w - i);
    const m = r() < 0.3 ? 4 : r() < 0.2 ? 2 : 3;
    px(c, k[m]!, x + i, y, n, h);
    px(c, tone(k, m + 1), x + i, y, 1, h);
    px(c, k[1]!, x + i + n - 1, y, 1, h);
    for (let j = int(r, 8); j < h; j += 6 + int(r, 9)) px(c, tone(k, m - 1), x + i + 1 + int(r, Math.max(1, n - 3)), y + j, 1, 3 + int(r, 6));
    if (r() < 0.4 && h > 16) stamp(c, x + i + 1, y + 4 + int(r, h - 12), '.2./212/202/.2.', k);
    px(c, k[1]!, x + i + 2, y + 2, 1, 1);
    px(c, k[2]!, x + i + 1, y + h - 3 - int(r, 3), n - 2, 6);
  }
}
/** A timber frame filled with plaster. `posts` are the places of the uprights, `rail` the height of the cross beam. */
export function timber(c: Ctx, r: Rng, fill: Ramp, x: number, y: number, w: number, h: number, posts: number[], rail: number, braces: Array<[number, 1 | -1]>, k: Ramp = R.bark): void {
  plaster(c, r, fill, x, y, w, h);
  for (const [a, s] of braces) { brace(c, x + a + (s > 0 ? 0 : 14), y + rail, x + a + (s > 0 ? 14 : 0), y + h - 5, 5, k); }
  for (const p of posts) { beam(c, r, x + p, y, 5, h, k); dim(c, 0.18, x + p + 5, y + 4, 1, h - 4); }
  for (const j of [0, rail, h - 5]) { beam(c, r, x, y + j, w, 5, k); dim(c, 0.28, x, y + j + 5, w, 1); }
  for (const p of posts) for (const j of [0, rail, h - 5]) { px(c, k[0]!, x + p + 1, y + j + 1, 2, 2); px(c, k[5]!, x + p + 1, y + j + 1, 1, 1); }
}
/** Dressed stones up a corner. */
export function quoins(c: Ctx, k: Ramp, x: number, y: number, h: number, right = false): void {
  for (let j = 0, i = 0; j + 5 < h; j += 7, i++) {
    const w = i % 2 ? 5 : 8;
    const a = right ? x - w : x;
    px(c, k[1]!, right ? a - 1 : a, y + j, w + 1, 7);
    px(c, k[right ? 3 : 4]!, a, y + j, w, 6);
    px(c, k[5]!, a, y + j, w - 1, 1);
    px(c, k[2]!, a, y + j + 5, w, 1);
  }
}
/** A course of stone standing out from the wall. */
export function band(c: Ctx, k: Ramp, x: number, y: number, w: number): void {
  px(c, k[5]!, x, y, w, 1);
  px(c, k[4]!, x, y + 1, w, 1);
  px(c, k[2]!, x, y + 2, w, 1);
  dim(c, 0.35, x, y + 3, w, 2);
}
export function wedge(c: Ctx, col: string, cx: number, y: number, half: number, h: number): void {
  for (let j = 0; j < h; j++) {
    const k = Math.round((half * (j + 1)) / h);
    px(c, col, cx - k, y + j, k * 2, 1);
  }
}

// ---------------------------------------------------------------- windows

export type Pane = 'square' | 'arch' | 'round';
/** Glass between two bars: sky at the top, a slanting glint, the dark room below. */
function glassOf(c: Ctx, k: Ramp, x: number, y: number, w: number, h: number, lower: boolean): void {
  px(c, k[lower ? 2 : 3]!, x, y, w, h);
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const d = i + j * 0.8;
      if (d > (w + h) * 0.62) px(c, k[lower ? 1 : 2]!, x + i, y + j);
      else if (d < 2 || (d > 3 && d < 4.4)) px(c, k[lower ? 3 : 4]!, x + i, y + j);
    }
  if (!lower) px(c, k[5]!, x, y, 2, 1);
}
export interface Look { trim?: Ramp; kind?: Pane; glass?: Ramp; curtain?: Ramp; shutters?: Ramp; box?: readonly Ramp[]; bars?: 1 | 2; head?: boolean; warm?: boolean }
/** A window set back in the wall. (x, y, w, h) is the glass. */
export function casement(c: Ctx, f: Fittings, r: Rng, x: number, y: number, w: number, h: number, o: Look = {}): void {
  x = Math.round(x);
  y = Math.round(y);
  const t = o.trim ?? R.marble;
  const g = o.glass ?? PANES;
  const bent = o.kind === 'arch' || o.kind === 'round';
  if (o.shutters) for (const a of [x - 9, x + w + 3]) leaf(c, o.shutters, a, y - 2, 6, h + 4);
  // Surround.
  px(c, t[0]!, x - 3, y - 2, w + 6, h + 4);
  if (bent) { px(c, t[0]!, x - 2, y - 4, w + 4, 2); px(c, t[0]!, x, y - 5, w, 1); }
  else px(c, t[0]!, x - 3, y - 3, w + 6, 1);
  px(c, t[4]!, x - 2, y - 2, w + 4, h + 3);
  px(c, t[5]!, x - 2, y - 2, 1, h + 3);
  px(c, t[2]!, x + w + 1, y, 1, h + 1);
  if (bent) { px(c, t[4]!, x - 1, y - 3, w + 2, 1); px(c, t[5]!, x, y - 4, w - 1, 1); }
  else px(c, t[5]!, x - 2, y - 2, w + 4, 1);
  // The hole, with the shadow of its own edge.
  px(c, g[0]!, x, y, w, h);
  if (bent) px(c, g[0]!, x + 1, y - 1, w - 2, 1);
  const m = o.bars === 2 ? 3 : 2;
  const bar = (i: number): number => Math.round((i * (w + 1)) / m);
  const mid = h > 9 ? Math.round(h * 0.42) : h;
  for (let i = 0; i < m; i++) {
    const a = x + bar(i);
    const n = bar(i + 1) - bar(i) - 1;
    glassOf(c, g, a, y, n, mid, false);
    if (mid < h) glassOf(c, g, a, y + mid + 1, n, h - mid - 1, true);
  }
  if (o.curtain) {
    const k = o.curtain;
    // Tied back: wide at the rail, gathered at the waist, a little fuller at the hem.
    for (let j = 1; j < h; j++) {
      const n = j < 3 ? 4 : j < 5 ? 3 : j < h * 0.6 ? 2 : j < h - 3 ? 1 : 2;
      px(c, k[4]!, x, y + j, n, 1); px(c, k[2]!, x + n - 1, y + j, 1, 1);
      px(c, k[3]!, x + w - n, y + j, n, 1); px(c, k[1]!, x + w - n, y + j, 1, 1);
    }
  }
  dim(c, 0.4, x, y, w, 1);
  dim(c, 0.3, x, y + 1, 1, h - 1);
  for (let i = 1; i < m; i++) { px(c, t[4]!, x + bar(i) - 1, y, 1, h); }
  if (mid < h) { px(c, t[4]!, x, y + mid, w, 1); px(c, t[2]!, x, y + mid + 1, w, 0); }
  if (o.head) { px(c, t[0]!, x - 4, y - 5, w + 8, 4); px(c, t[4]!, x - 3, y - 5, w + 6, 2); px(c, t[5]!, x - 3, y - 5, w + 5, 1); px(c, t[2]!, x - 3, y - 3, w + 6, 1); }
  // Sill.
  dim(c, 0.42, x - 3, y + h + 4, w + 8, 2);
  px(c, t[0]!, x - 4, y + h + 1, w + 8, 3);
  px(c, t[5]!, x - 3, y + h + 1, w + 6, 1);
  px(c, t[3]!, x - 3, y + h + 2, w + 6, 1);
  if (o.box) windowBox(c, r, x - 4, y + h - 1, w + 8, o.box);
  else for (const a of [x - 2, x + w]) dim(c, 0.12, a, y + h + 6, 1, 4 + int(r, 5));
  f.windows.push({ x, y, w, h: o.box ? h - 3 : h });
}
/** A shutter leaf with its slats. */
function leaf(c: Ctx, k: Ramp, x: number, y: number, w: number, h: number): void {
  px(c, k[0]!, x, y, w, h);
  px(c, k[3]!, x, y + 1, w - 1, h - 2);
  px(c, k[4]!, x, y + 1, 1, h - 2);
  px(c, k[4]!, x, y + 1, w - 1, 1);
  const m = Math.round(h * 0.5);
  for (const [a, b] of [[3, m - 1], [m + 1, h - 2]] as const) for (let j = a; j < b; j++) px(c, k[(j - a) % 2 ? 4 : 1]!, x + 1, y + j, w - 3, 1);
}
export function pane(c: Ctx, f: Fittings, x: number, y: number, w: number, h: number, trim: string, kind: Pane = 'square', glass = GLASS): void {
  x = Math.round(x);
  y = Math.round(y);
  w = Math.round(w);
  h = Math.round(h);
  const t = rampOf(trim);
  const g = glass === GLASS || glass === '#3f5a78' ? PANES : rampOf(glass);
  px(c, t[1]!, x - 2, y - 1, w + 4, h + 2);
  px(c, t[3]!, x - 1, y - 1, w + 2, h + 1);
  px(c, t[4]!, x - 1, y - 1, 1, h + 1);
  if (kind !== 'square') { px(c, t[1]!, x - 1, y - 3, w + 2, 2); px(c, t[4]!, x, y - 3, w, 2); }
  px(c, g[0]!, x, y, w, h);
  if (kind !== 'square') px(c, g[0]!, x + 1, y - 1, w - 2, 1);
  const n = w > 26 ? Math.round(w / 12) : 2;
  const mid = h > 8 ? Math.floor(h * 0.45) : h;
  for (let i = 0; i < n; i++) {
    const a = Math.round((i * (w + 1)) / n);
    const b = Math.round(((i + 1) * (w + 1)) / n) - 1;
    glassOf(c, g, x + a, y, b - a, mid, false);
    if (mid < h) glassOf(c, g, x + a, y + mid + 1, b - a, h - mid - 1, true);
    if (i) px(c, t[3]!, x + a - 1, y, 1, h);
  }
  if (mid < h) px(c, t[3]!, x, y + mid, w, 1);
  dim(c, 0.35, x, y, w, 1);
  px(c, t[5]!, x - 2, y + h, w + 4, 1);
  px(c, t[3]!, x - 2, y + h + 1, w + 4, 1);
  px(c, t[0]!, x - 2, y + h + 2, w + 4, 1);
  f.windows.push({ x, y, w, h });
}
export function shutters(c: Ctx, col: string, x: number, y: number, w: number, h: number): void {
  for (const a of [x - 7, x + w + 2]) leaf(c, rampOf(col), Math.round(a), Math.round(y - 1), 5, h + 2);
}

// ---------------------------------------------------------------- plants

const LEAVES = ['43./332/.2.', '.4./433/.21', '34/33/21', '443/.32'];
/** Leaves heaped on a mound, light on its upper left. */
export function foliage(c: Ctx, r: Rng, cx: number, cy: number, rx: number, ry: number, k: Ramp = R.leaf, bloom?: readonly Ramp[]): void {
  blob(c, k[0]!, cx, cy, rx, ry);
  const n = Math.round(rx * ry * 0.62) + 5;
  const at: Array<[number, number]> = [];
  for (let i = 0; i < n; i++) { const a = r() * 6.283; const q = Math.sqrt(r()); at.push([Math.cos(a) * q, Math.sin(a) * q]); }
  at.sort((p, q) => q[1] - p[1]);
  for (const [a, b] of at) {
    const l = -a * 0.7 - b * 1.1 + (r() - 0.5) * 0.7;
    const m = l > 0.6 ? 1 : l < -0.35 ? -1.2 : 0;
    stamp(c, cx + a * rx - 1, cy + b * ry - 1, LEAVES[int(r, 4)]!, k.map((_, i) => tone(k, i + m)));
  }
  if (bloom) for (let i = 0; i < n * 0.3; i++) { const [a, b] = pick(r, at); flower(c, r, cx + a * rx - 1, cy + b * ry - 1, pick(r, bloom)); }
}
export function flower(c: Ctx, r: Rng, x: number, y: number, k: Ramp): void {
  stamp(c, x, y, pick(r, ['.4./453/.3.', '45/33', '54/43', '.5./44/.2']), k);
}
/** Leaves laid over a list of points: x, y and the stem they hang from. */
function leafage(c: Ctx, r: Rng, at: Array<[number, number, number]>, k: Ramp, bloom?: readonly Ramp[]): void {
  at.sort((p, q) => q[1] - p[1]);
  for (const [a, b] of at) { px(c, k[0]!, a - 1, b + 1, 4, 2); dim(c, 0.22, a + 1, b + 3, 3, 1); }
  for (const [a, b, m] of at) { const l = (m - a) * 0.35 + r() - 0.45; stamp(c, a - 1, b - 1, LEAVES[int(r, 4)]!, k.map((_, i) => tone(k, i + (l > 0.35 ? 1 : l < -0.3 ? -1 : 0)))); }
  if (bloom) for (const [a, b] of at) if (r() < 0.12) flower(c, r, a - 1, b - 1, pick(r, bloom));
}
/** A creeper: crooked stems from the foot, side shoots that wander off, heavy in some places and bare in others. */
export function creeper(c: Ctx, r: Rng, x: number, y: number, w: number, h: number, k: Ramp = R.leaf, bloom?: readonly Ramp[]): void {
  const at: Array<[number, number, number]> = [];
  const n = field(r);
  const grow = (a: number, b: number, lean: number, len: number, thick: number): void => {
    for (let i = 0; i < len && b > y; i++) {
      lean = lean * 0.9 + (r() - 0.5) * 0.9;
      a += lean;
      b -= 1.6;
      if (a < x + 1 || a > x + w - 2) { a = Math.max(x + 1, Math.min(x + w - 2, a)); lean *= -0.6; }
      px(c, R.bark[1], a, b, 1, 3);
      const q = thick * (1 - (i / len) * 0.7) * (0.35 + n(a * 0.16, b * 0.1) * 1.5);
      for (let m = 0; m < Math.max(0.7, q * 0.8); m++) if (r() < 0.85) at.push([a + (r() - 0.5) * q * 2.2, b + (r() - 0.5) * 3, a]);
      if (r() < 0.13 && len - i > 9) grow(a, b, (r() < 0.5 ? -1 : 1) * 2.4, 6 + (len - i) * 0.4, q * 0.6);
    }
  };
  const stems = Math.max(1, Math.round(w / 9));
  for (let s = 0; s < stems; s++) grow(x + ((s + 0.5) * w) / stems, y + h, (r() - 0.5) * 1.4, (h / 1.6) * (s ? 0.5 + r() * 0.35 : 1), 1.5 + w * 0.05);
  leafage(c, r, at, k, bloom);
}
/** Something trained along a line: round a door, under an eave. */
export function garland(c: Ctx, r: Rng, pts: Array<[number, number]>, thick: number, k: Ramp = R.leaf, bloom?: readonly Ramp[]): void {
  const at: Array<[number, number, number]> = [];
  for (let i = 1; i < pts.length; i++) {
    const [a, b] = pts[i - 1]!;
    const [p, q] = pts[i]!;
    const len = Math.hypot(p - a, q - b);
    for (let j = 0; j < len; j += 1.5) for (let m = 0; m < 2; m++) { const x = a + ((p - a) * j) / len; at.push([x + (r() - 0.5) * thick, b + ((q - b) * j) / len + (r() - 0.5) * thick, x]); }
  }
  leafage(c, r, at, k, bloom);
}
export const ivy = (c: Ctx, r: Rng, x: number, y: number, w: number, h: number): void => creeper(c, r, Math.round(x), Math.round(y), w, h);
/** A trough of flowers under a window, spilling over its front. */
export function windowBox(c: Ctx, r: Rng, x: number, y: number, w: number, bloom: readonly Ramp[]): void {
  const k = R.wood;
  dim(c, 0.4, x + 1, y + 9, w, 2);
  px(c, k[0], x, y + 3, w, 6);
  px(c, k[3], x + 1, y + 4, w - 2, 4);
  px(c, k[4], x + 1, y + 4, w - 2, 1);
  px(c, k[2], x + 1, y + 7, w - 2, 1);
  for (let i = 0; i < w; i += 2) stamp(c, x + i - 1, y + 1 + int(r, 3), LEAVES[int(r, 4)]!, R.leaf);
  for (let i = 1; i < w - 1; i += 5) if (r() < 0.6) { const n = 2 + int(r, 4); for (let j = 0; j < n; j += 2) stamp(c, x + i + int(r, 2), y + 4 + j, '43/32', R.leaf); }
  for (let i = 0; i < w - 1; i += 3) flower(c, r, x + i + int(r, 2) - 1, y - 1 + int(r, 3), bloom[Math.floor(i / 6) % bloom.length]!);
}
export const flowers = (c: Ctx, r: Rng, x: number, y: number, w: number): void => windowBox(c, r, Math.round(x), Math.round(y) - 1, Math.round(w), [R.red, R.gold, R.blossom]);
/** A clay pot with something growing in it. `foot` is where it stands. */
export function pot(c: Ctx, r: Rng, cx: number, foot: number, w: number, bloom?: readonly Ramp[], tall = 7, k: Ramp = R.leaf): void {
  const h = Math.round(w * 0.75);
  dim(c, 0.35, cx - w / 2 + 1, foot - 1, w + 3, 2);
  px(c, R.brick[0], cx - w / 2, foot - h, w, h);
  px(c, R.brick[3], cx - w / 2 + 1, foot - h + 1, w - 2, h - 2);
  px(c, R.brick[5], cx - w / 2 + 1, foot - h + 1, 2, h - 3);
  px(c, R.brick[2], cx + w / 2 - 3, foot - h + 2, 2, h - 3);
  px(c, R.brick[4], cx - w / 2, foot - h, w, 2);
  px(c, R.brick[1], cx - w / 2 + 1, foot - h + 2, w - 2, 1);
  foliage(c, r, cx, foot - h - tall + 3, w / 2 + 1, tall, k, bloom);
}
export function balcony(c: Ctx, r: Rng, x: number, y: number, w: number): void {
  x = Math.round(x);
  y = Math.round(y);
  dim(c, 0.4, x + 1, y + 14, w, 4);
  px(c, R.sand[0], x - 1, y + 9, w + 2, 5);
  px(c, R.sand[4], x, y + 9, w, 2);
  px(c, R.sand[5], x, y + 9, w - 1, 1);
  px(c, R.sand[2], x, y + 11, w, 2);
  for (const a of [x + 2, x + w - 5]) { px(c, R.sand[0], a, y + 13, 3, 4); px(c, R.sand[3], a, y + 13, 2, 3); }
  for (let i = 1; i < w - 1; i += 3) { px(c, R.iron[0], x + i, y, 1, 9); px(c, R.iron[1], x + i + (i % 2 ? 1 : -1), y + 4, 1, 2); }
  px(c, R.iron[0], x, y - 1, w, 2);
  px(c, R.iron[3], x, y - 1, w - 1, 1);
  px(c, R.iron[0], x, y, 1, 9);
  px(c, R.iron[0], x + w - 1, y, 1, 9);
  for (let i = 1; i + 12 < w; i += 14) if (r() < 0.85) windowBox(c, r, x + i, y - 1, 12, pick(r, [[R.red, R.blossom], [R.gold, R.red], [R.blossom, R.cloth]]));
}

// ---------------------------------------------------------------- doors and shops

export type Leaf = 'panel' | 'plank' | 'glazed';
export function doorway(c: Ctx, k: Ramp, t: Ramp, cx: number, foot: number, w: number, h: number, arch: boolean, kind: Leaf): void {
  const x = Math.round(cx - w / 2);
  const y = foot - h;
  // Surround of cut stone.
  px(c, t[0]!, x - 5, y - 4, w + 10, h + 4);
  if (arch) { px(c, t[0]!, x - 3, y - 6, w + 6, 2); px(c, t[0]!, x + 1, y - 8, w - 2, 2); px(c, t[4]!, x - 2, y - 5, w + 4, 2); px(c, t[4]!, x + 2, y - 7, w - 4, 2); px(c, t[5]!, x + 2, y - 7, w - 5, 1); }
  px(c, t[4]!, x - 4, y - 3, w + 8, h + 1);
  px(c, t[5]!, x - 4, y - 3, 1, h + 1);
  px(c, t[2]!, x + w + 3, y - 3, 1, h + 1);
  if (!arch) px(c, t[5]!, x - 4, y - 3, w + 7, 1);
  for (let j = 4; j < h - 2; j += 7) { px(c, t[2]!, x - 4, y + j, 3, 1); px(c, t[2]!, x + w + 1, y + j, 3, 1); }
  if (arch) { px(c, t[5]!, cx - 2, y - 9, 4, 6); px(c, t[2]!, cx + 1, y - 9, 1, 6); px(c, t[0]!, cx - 2, y - 3, 4, 1); }
  // Leaf, set back.
  px(c, k[0]!, x - 1, y - (arch ? 2 : 1), w + 2, h);
  if (arch) px(c, k[0]!, x + 1, y - 3, w - 2, 1);
  px(c, k[3]!, x, y, w, h - 3);
  if (kind === 'plank') {
    for (let i = 0; i < w; i += 4) { px(c, k[4]!, x + i, y, 1, h - 3); px(c, k[1]!, x + i + 3, y, 1, h - 3); px(c, k[2]!, x + i + 1, y + ((i * 7) % 11) + 2, 1, 5); }
    for (const j of [4, h - 9]) { px(c, R.iron[0], x, y + j, w - 2, 3); px(c, R.iron[3], x, y + j, w - 3, 1); }
    if (w > 20) { px(c, k[0]!, cx - 1, y, 2, h - 3); px(c, k[5]!, cx + 1, y, 1, h - 3); }
  } else {
    px(c, k[4]!, x, y, w, 1);
    px(c, k[4]!, x, y, 1, h - 3);
    px(c, k[2]!, x + w - 1, y + 1, 1, h - 4);
    const n = w > 20 ? 2 : 1;
    const g = Math.round(h * 0.42);
    for (let i = 0; i < n; i++) {
      const a = x + 2 + Math.round((i * w) / n);
      const q = Math.round(w / n) - 4;
      if (kind === 'glazed') { px(c, k[0]!, a, y + 2, q, g); glassOf(c, PANES, a + 1, y + 3, q - 2, g - 2, false); px(c, k[3]!, a + Math.floor(q / 2), y + 3, 1, g - 2); px(c, k[4]!, a, y + g + 2, q, 1); }
      else { px(c, k[1]!, a, y + 3, q, g - 2); px(c, k[4]!, a + 1, y + 4, q - 1, g - 3); px(c, k[3]!, a + 1, y + 5, q - 2, g - 5); }
      px(c, k[1]!, a, y + g + 4, q, h - g - 10);
      px(c, k[4]!, a + 1, y + g + 5, q - 1, h - g - 11);
      px(c, k[3]!, a + 1, y + g + 6, q - 2, h - g - 13);
      if (i) { px(c, k[0]!, cx, y, 1, h - 3); px(c, k[4]!, cx + 1, y, 1, h - 3); }
    }
  }
  dim(c, 0.4, x, y, w, 2);
  dim(c, 0.25, x, y + 2, 1, h - 5);
  const a = w > 20 ? cx + 2 : x + w - 4;
  px(c, R.gold[0], a, y + Math.round(h * 0.52), 3, 3);
  px(c, R.gold[4], a, y + Math.round(h * 0.52), 2, 2);
  // Step.
  dim(c, 0.4, x - 5, foot, w + 10, 1);
  px(c, t[0]!, x - 6, foot - 4, w + 12, 4);
  px(c, t[5]!, x - 5, foot - 4, w + 10, 1);
  px(c, t[4]!, x - 5, foot - 3, w + 10, 1);
  px(c, t[2]!, x - 5, foot - 2, w + 10, 1);
}
export const door = (c: Ctx, col: string, trim: string, cx: number, foot: number, w = 18, h = 26, arch = true): void => doorway(c, rampOf(col), rampOf(trim), Math.round(cx), Math.round(foot), w, h, arch, w > 24 ? 'panel' : 'glazed');

/** Striped canvas on a frame: a lit slope, a scalloped front, a deep shadow below. */
export function canopy(c: Ctx, k: Ramp, x: number, y: number, w: number, h = 11): void {
  const m = R.cloth;
  dim(c, 0.5, x + 2, y + h + 3, w - 2, 4);
  dim(c, 0.28, x + 3, y + h + 7, w - 3, 3);
  for (let j = 0; j < h; j++) {
    const o = Math.round(3 * (1 - j / h));
    const n = w - o * 2;
    for (let i = 0; i < n; i++) {
      const s = Math.floor((i * (w / 6)) / n);
      const q = s % 2 ? m : k;
      const t = (s % 2 ? 4 : 3) + (j < 2 ? 1 : j > h - 3 ? -1 : 0);
      const e = Math.floor(((i + 1) * (w / 6)) / n) !== s;
      px(c, tone(q, e ? t - 1 : t), x + o + i, y + j);
    }
  }
  for (let i = 0, s = 0; i < w; i += 6, s++) {
    const q = s % 2 ? m : k;
    const n = Math.min(6, w - i);
    px(c, q[1]!, x + i, y + h, n, 1);
    px(c, q[s % 2 ? 3 : 2]!, x + i, y + h + 1, n, 3);
    px(c, q[s % 2 ? 4 : 3]!, x + i + 1, y + h + 1, n - 2, 3);
    px(c, q[1]!, x + i + 1, y + h + 4, n - 2, 1);
    px(c, k[0]!, x + i, y + h + 3, 1, 1);
  }
  px(c, R.iron[1], x + 2, y - 1, w - 4, 1);
  px(c, k[5]!, x + 3, y, w - 6, 1);
}
export const awning = (c: Ctx, col: string, x: number, y: number, w: number): void => canopy(c, rampOf(col), Math.round(x), Math.round(y) - 2, Math.round(w), 8);

export type Trade = 'bread' | 'fruit' | 'books' | 'cloth' | 'jars' | 'flowers';
const WARES: Record<Trade, Array<[string, Ramp]>> = {
  bread: [['.444./45443/34332/.111.', R.gold], ['..44./.4543/43331/111..', R.dirt], ['.55./5445/3443/.22.', R.gold], ['45443443/33232332/11111111', R.dirt]],
  fruit: [['.44./4533/3332/.21.', R.red], ['.44./4543/3432/.22.', R.autumn], ['.44./4543/3432/.22.', R.leaf], ['.44./4543/3432/.22.', R.gold]],
  books: [['444/333/343/333/333/222', R.red], ['444/333/343/333/333/222', R.blue], ['44/33/43/33/33/22', R.leaf], ['444/333/343/333/222', R.gold]],
  cloth: [['.4444./444433/333332/333332/222221', R.blossom], ['.4444./444433/333332/222221', R.blue], ['.4444./444433/333332/333332/222221', R.gold]],
  jars: [['.22./4444/4533/4333/3332/.22.', R.water], ['.22./4444/4533/3332/.22.', R.autumn], ['..2../..3../.444./45333/43332/.222.', R.leaf], ['.22./4444/4533/3332/.22.', R.red]],
  flowers: [['.4.4./45453/.343./.1.1.', R.blossom], ['.44./4543/.33./.1..', R.red], ['.4.4./45453/.343./..1..', R.gold]],
};
/** Goods standing in a row on a shelf whose top is at `y`. */
export function wares(c: Ctx, r: Rng, what: Trade, x: number, y: number, w: number): void {
  for (let i = 0; ; ) {
    const [art, k] = pick(r, WARES[what]);
    const rows = art.split('/');
    if (i + rows[0]!.length > w) return;
    stamp(c, x + i, y - rows.length, art, k);
    i += rows[0]!.length + (r() < 0.3 ? 1 : 0);
  }
}
/** A shop front: a painted wooden case with a big window, goods on two shelves, and its awning. */
export function shopfront(c: Ctx, f: Fittings, r: Rng, x: number, foot: number, w: number, k: Ramp, what: Trade): void {
  const y = foot - 22;
  px(c, k[0]!, x, y - 3, w, 25);
  px(c, k[3]!, x + 1, y - 2, w - 2, 23);
  px(c, k[4]!, x + 1, y - 2, 1, 23);
  px(c, k[2]!, x + w - 2, y - 2, 1, 23);
  // The room behind: brown dark, a lit back wall, shelves.
  px(c, R.wood[0], x + 3, y, w - 6, 15);
  px(c, R.wood[1], x + 4, y + 1, w - 8, 13);
  px(c, R.wood[3], x + 4, y + 8, w - 8, 1);
  px(c, R.wood[3], x + 4, y + 14, w - 8, 1);
  wares(c, r, what, x + 4, y + 8, w - 8);
  wares(c, r, what, x + 4, y + 14, w - 8);
  const n = Math.max(2, Math.round(w / 16));
  for (let i = 1; i < n; i++) { const a = x + 3 + Math.round((i * (w - 6)) / n); px(c, k[4]!, a, y, 1, 15); px(c, k[1]!, a + 1, y, 1, 15); }
  for (let i = 0; i < 2; i++) for (let j = 0; j < 8; j++) px(c, 'rgba(200,236,255,0.34)', x + 8 + i * Math.round(w / 2) - Math.floor(j / 2) + 4, y + 5 + j, 2, 1);
  // Stall riser with two panels.
  for (let i = 0; i < n; i++) { const a = x + 2 + Math.round((i * (w - 4)) / n); const q = Math.round((w - 4) / n) - 1; px(c, k[1]!, a, y + 16, q, 4); px(c, k[4]!, a + 1, y + 17, q - 1, 3); px(c, k[3]!, a + 1, y + 17, q - 2, 2); }
  px(c, k[5]!, x + 1, y + 15, w - 2, 1);
  // Pane by pane, so that at night the light has bars in it.
  for (let i = 0; i < n; i++) { const a = x + 3 + Math.round((i * (w - 6)) / n) + (i ? 2 : 1); f.windows.push({ x: a, y: y + 1, w: x + 3 + Math.round(((i + 1) * (w - 6)) / n) - a - 1, h: 13 }); }
}
/** A slanted crate of fruit standing on the ground. */
export function crate(c: Ctx, r: Rng, x: number, foot: number, w: number, k: Ramp): void {
  dim(c, 0.35, x + 1, foot - 1, w + 2, 2);
  px(c, R.plank[0], x, foot - 9, w, 9);
  for (let j = 0; j < 2; j++) for (let i = 1; i < w - 2; i += 3) stamp(c, x + i - (j ? 0 : 0) + (j ? 1 : 0), foot - 11 + j * 2, r() < 0.8 ? '.4./453/332' : '44./433/.32', k);
  px(c, R.plank[3], x + 1, foot - 5, w - 2, 2);
  px(c, R.plank[5], x + 1, foot - 5, w - 3, 1);
  px(c, R.plank[2], x + 1, foot - 2, w - 2, 1);
  px(c, R.plank[4], x + 1, foot - 5, 1, 4);
}
export function barrel(c: Ctx, x: number, foot: number): void {
  dim(c, 0.35, x + 1, foot - 1, 13, 2);
  stamp(c, x, foot - 14, '...000000.../.0033443310./044444444330/001111111100/034432332210/a9999988888a/034433232210/034433232210/034443332210/034433232210/a9999988888a/034432332210/.0332222110./..00000000..', { ...R.wood, 9: R.iron[4], 8: R.iron[2], a: R.iron[0] });
}
/** Split logs, ends outward. */
export function firewood(c: Ctx, r: Rng, x: number, foot: number, w: number, h: number): void {
  const k = R.plank;
  px(c, R.wood[0], x, foot - h, w, h);
  // Thick ones, thin ones in the gaps, and here and there a split half.
  const ends = ['.3333./355543/354243/344443/344433/.2222.', '.333./35543/34243/34433/.222.', '.333./35543/34243/34433/.222.', '333333./3554443/.34443./..222..'];
  for (let j = 0, row = 0; j < h - 3; j += 5, row++) for (let i = row % 2 ? -3 : 0; i < w; ) {
    const a = pick(r, ends);
    const n = a.split('/')[0]!.length;
    if (i >= 0 && i + n <= w) stamp(c, x + i, foot - j - a.split('/').length, a, k);
    else if (i + 3 <= w) stamp(c, x + Math.max(0, i), foot - j - 4, '.3./353/.2.', k);
    i += n;
  }
  px(c, k[0], x, foot - h, w, 1);
}
/** An iron arm with a painted board hanging from it. */
export type Trademark = 'pretzel' | 'key' | 'boot' | 'cup' | 'fish' | 'shears' | 'grapes';
const MARKS: Record<Trademark, [string, Ramp]> = {
  pretzel: ['.44.44./4..4..4/4.4.4.4/.4...4./..444..', R.gold],
  key: ['.44..../4..4.../4..44444/.44..4.4', R.gold],
  boot: ['.444.../.444.../.444.../.44444./.444444/.22.222', R.dirt],
  cup: ['4444444/3444444/344444.4/.44444../..444../4444444', R.cloth],
  fish: ['..444..4/.4454444/44444444/.444444./..444..4', R.water],
  shears: ['4.....4/.4...4./..4.4../...4.../.44.44./.4.4.4./..4.4..', R.iron],
  grapes: ['..34.../.44544./4545454/.45454./..454../...4...', R.blossom],
};
export function hanging(c: Ctx, x: number, y: number, mark: Trademark, back: Ramp, left = false): void {
  const [art, k] = MARKS[mark];
  const w = 14;
  const a = left ? x - w : x;
  px(c, R.iron[0], a - 1, y, w + 2, 2);
  px(c, R.iron[3], a, y, w, 1);
  stamp(c, left ? a + w - 3 : a, y + 2, left ? '..00/.00./00..' : '00../.00./..00', R.iron);
  px(c, R.iron[1], a + 2, y + 2, 1, 2);
  px(c, R.iron[1], a + w - 3, y + 2, 1, 2);
  dim(c, 0.35, a + 1, y + 5, w + 1, 12);
  px(c, R.wood[0], a, y + 4, w, 12);
  px(c, R.wood[4], a + 1, y + 5, w - 2, 10);
  px(c, back[2]!, a + 2, y + 6, w - 4, 8);
  px(c, back[1]!, a + 2, y + 6, w - 4, 1);
  const n = Math.max(...art.split('/').map((s) => s.length));
  stamp(c, a + Math.round((w - n) / 2), y + 6 + Math.round((8 - art.split('/').length) / 2), art, k);
}
export function lantern(c: Ctx, f: Fittings, x: number, y: number): void {
  dim(c, 0.3, x + 2, y + 3, 6, 9);
  stamp(c, x, y, '...0.../.00000./0022200/0333330/08787a0/0877a70/08777a0/0a77a90/.00000./...0...', { ...R.iron, 7: R.gold[4], 8: R.gold[5], a: R.gold[3], 9: R.gold[2] });
  f.windows.push({ x: x + 1, y: y + 4, w: 5, h: 4 });
}
/** Down the wall from the eave, with a hopper and clips. */
export function drainpipe(c: Ctx, x: number, y: number, h: number, k: Ramp = R.roofGreen): void {
  dim(c, 0.28, x + 4, y + 4, 2, h - 6);
  px(c, k[0]!, x - 2, y, 8, 5);
  px(c, k[3]!, x - 1, y + 1, 6, 3);
  px(c, k[5]!, x - 1, y + 1, 4, 1);
  px(c, k[0]!, x, y + 5, 4, h - 5);
  px(c, k[4]!, x + 1, y + 5, 1, h - 6);
  px(c, k[2]!, x + 2, y + 5, 1, h - 6);
  for (let j = 14; j < h - 6; j += 18) { px(c, k[0]!, x - 1, y + j, 6, 3); px(c, k[4]!, x - 1, y + j, 5, 1); }
  px(c, k[0]!, x, y + h - 4, 7, 4);
  px(c, k[3]!, x + 1, y + h - 4, 5, 2);
}
/** Washing on a sagging line. */
export function washing(c: Ctx, r: Rng, x: number, y: number, w: number): void {
  const sag = (i: number): number => Math.round(4 * (1 - (2 * i / w - 1) ** 2));
  const cut = ['4444444/3344433/.34443./.34443./.33443./.22222.', '44444/43434/43.33/43.33/22.22', '44444444/44443333/44433333/44333333/43333332/22222222', '444/444/434/333/.222'];
  for (let i = 0; i < w; i++) px(c, R.cloth[1], x + i, y + sag(i));
  for (let i = 3; i < w - 9; ) {
    const a = pick(r, cut);
    const n = a.split('/')[0]!.length;
    const k = pick(r, [R.cloth, R.red, R.blue, R.cloth, R.gold, R.blossom]);
    dim(c, 0.28, x + i + 2, y + sag(i) + 3, n, 6);
    stamp(c, x + i, y + sag(i + n / 2) + 1, a, k);
    px(c, R.wood[4], x + i + 1, y + sag(i));
    i += n + 1 + int(r, 3);
  }
}
export function pigeons(c: Ctx, x: number, foot: number, n: number): void {
  for (let i = 0; i < n; i++) stamp(c, x + i * 7, foot - 5, '.11../a21../.332./.1331/..5..', { ...R.iron, 1: R.roofBlue[1], 2: R.roofGreen[3], 3: R.iron[4], 5: R.red[3], a: R.gold[3] }, i % 3 === 1);
}
/** Someone who lives here. */
export function cat(c: Ctx, x: number, foot: number, k: Ramp = R.autumn, flip = false): void {
  stamp(c, x, foot - 9, '.0.0...../040400.../0444440../0a4a44000/.05444432/.004444320/..0454433/..0404430/..0505330', { ...k, a: '#1a1430', 0: k[0]! }, flip);
}

// ---------------------------------------------------------------- chimneys, dormers

/** A brick stack with a stone cap and clay pots; its foot is cut by the roof. */
export function stack(c: Ctx, f: Fittings, r: Rng, x: number, y: number, h: number, pots = 2, k: Ramp = R.brick, smoke = true, w = 15): void {
  // Its shadow lies down the roof to the right.
  for (let i = 0; i < 9; i++) dim(c, 0.34, x + w + i, y + Math.round(h * 0.4) + i, 1, Math.max(2, Math.round(h * 0.6) - i));
  px(c, k[0]!, x - 1, y, w + 2, h + 1);
  brickwork(c, r, k, x, y + 5, w - 4, h - 5, 6, 4);
  within(c, Array.from({ length: h - 5 }, (_, j) => [x + w - 4, y + 5 + j, 4]), () => { brickwork(c, r, k, x + w - 4, y + 5, 4, h - 5, 6, 4); });
  dim(c, 0.42, x + w - 4, y + 5, 4, h - 5);
  px(c, k[0]!, x + w - 4, y + 5, 1, h - 5);
  dim(c, 0.4, x, y + 5, w, 2);
  const s = R.sand;
  px(c, s[0], x - 2, y, w + 4, 6);
  px(c, s[4], x - 1, y + 1, w + 2, 2);
  px(c, s[5], x - 1, y + 1, w - 1, 1);
  px(c, s[2], x - 1, y + 3, w + 2, 2);
  px(c, s[1], x + w - 3, y + 3, 4, 2);
  const step = pots > 1 ? (w - 6) / (pots - 1) : 0;
  for (let i = 0; i < pots; i++) {
    const a = Math.round(pots > 1 ? x + i * step : x + w / 2 - 3);
    stamp(c, a, y - 6, '011110/044430/.0530./.0530./.0532./.0532./045321', { ...R.brick, 0: R.brick[0], 1: '#2a1020' });
    if (smoke && !i) f.moving.push({ kind: 'smoke', x: a + 2, y: y - 7, color: '#f4ecec' });
  }
  // Lead round the foot, and tiles broken round it.
  px(c, R.iron[2], x - 1, y + h - 1, w + 2, 2);
  px(c, R.iron[4], x - 1, y + h - 1, w - 4, 1);
}
export function chimney(c: Ctx, f: Fittings, x: number, y: number, h = 18, smoke = true): void {
  x = Math.round(x);
  y = Math.round(y);
  const k = R.brick;
  for (let i = 0; i < 6; i++) dim(c, 0.3, x + 11 + i, y + 6 + i, 1, Math.max(1, h - 7 - i));
  px(c, k[0], x - 1, y - 1, 12, h + 1);
  for (let j = 3; j < h; j += 3) for (let i = (j % 2) * -2; i < 10; i += 5) { const a = Math.max(0, i); const b = Math.min(10, i + 4); px(c, k[(i * 3 + j) % 4 ? 3 : 4]!, x + a, y + j, b - a, 2); px(c, k[4], x + a, y + j, b - a, 1); }
  dim(c, 0.4, x + 7, y, 3, h);
  px(c, R.sand[0], x - 2, y - 1, 14, 5);
  px(c, R.sand[4], x - 1, y, 12, 2);
  px(c, R.sand[5], x - 1, y, 9, 1);
  px(c, R.sand[2], x - 1, y + 2, 12, 1);
  for (const a of [x + 1, x + 6]) { px(c, k[0], a - 1, y - 4, 5, 4); px(c, k[4], a, y - 3, 2, 3); px(c, k[2], a + 2, y - 3, 1, 3); }
  if (smoke) f.moving.push({ kind: 'smoke', x: x + 4, y: y - 5, color: '#f4ecec' });
}
/** A window standing out of a slope, under a little gable of its own. (cx, foot) is the middle of its sill line. */
export function dormer(c: Ctx, f: Fittings, r: Rng, cover: Roofing, k: Ramp, cx: number, foot: number, wall: Ramp, o: Look = {}, half = 9): void {
  const h = 15;
  const y = foot - h;
  const rise = Math.round(half * 0.85);
  // Shadow on the slope behind.
  for (let i = 0; i < 8; i++) dim(c, 0.36, cx + half + i, y - 4 + i, 1, h + 3 - i);
  apart(c, cx - half - 6, y - rise - 12, half * 2 + 12, h + rise + 14, (g) => {
  px(g, k[0]!, cx - half - 1, y - 2, half * 2 + 2, h + 3);
  plaster(g, r, wall, cx - half, y - rise, half * 2, h + rise);
  px(g, wall[5]!, cx - half, y, 1, h);
  dim(g, 0.3, cx + half - 2, y, 2, h);
  gableRoof(g, cover, k, cx, y - rise - 8, half + 3, rise + 2, 9);
  within(g, gableRows(cx, y - rise + 1, half + 1, rise + 1), () => plaster(g, r, wall, cx - half - 1, y - rise, half * 2 + 2, rise + 3));
  for (let d = half + 2; d >= 0; d--) for (const s of [0, 1]) {
      const x = s ? cx + d : cx - 1 - d;
      const t = y - rise - 1 + Math.round((d * (rise + 2)) / (half + 3));
      if (d < half) dim(g, 0.4, x, t + 4, 1, 3);
      px(g, k[s ? 3 : 5]!, x, t, 1, 1);
      px(g, k[s ? 2 : 4]!, x, t + 1, 1, 2);
      px(g, k[0]!, x, t + 3, 1, 1);
  }
  });
  casement(c, f, r, cx - 4, foot - 13, 8, 9, { ...o, shutters: undefined });
}
/** A little roof of its own over a door, on two brackets. `y` is its eave. */
export function hood(c: Ctx, cover: Roofing, k: Ramp, cx: number, y: number, half = 15): void {
  dim(c, 0.42, cx - half + 3, y + 3, half * 2 - 2, 6);
  dim(c, 0.25, cx - half + 5, y + 9, half * 2 - 4, 3);
  for (const s of [0, 1]) stamp(c, s ? cx + half - 8 : cx - half + 2, y + 2, '044440/.04320/..0320/...020/....00', R.wood, s === 1);
  apart(c, cx - half - 2, y - 18, half * 2 + 4, 24, (g) => {
    within(g, gableRows(cx, y - 7, half - 2, 10), () => boards(g, () => 0.5, R.plank, cx - half, y - 7, half * 2, 10, 5));
    gableRoof(g, cover, k, cx, y - 13, half, 8, 6);
    for (let d = half - 1; d >= 0; d--) for (const s of [0, 1]) {
      const x = s ? cx + d : cx - 1 - d;
      const t = y - 8 + Math.round((d * 8) / half);
      if (d < half - 4) dim(g, 0.4, x, t + 5, 1, 2);
      px(g, k[s ? 3 : 5]!, x, t);
      px(g, k[d % 5 === 4 ? 1 : s ? 2 : 4]!, x, t + 1, 1, 2);
      px(g, R.wood[s ? 2 : 4], x, t + 3);
      px(g, R.wood[0], x, t + 4);
    }
  });
}
/** A bay window hung on the wall: three lights, a roof, and a foot of carved stone. (cx, y) is the middle of its cornice. */
export function oriel(c: Ctx, f: Fittings, r: Rng, cover: Roofing, k: Ramp, cx: number, y: number, paint: Ramp, trim: Ramp, bloom?: readonly Ramp[]): void {
  const x = cx - 16;
  for (let i = 0; i < 6; i++) dim(c, 0.34, x + 32 + i, y - 2 + i, 1, 27 - i);
  dim(c, 0.4, x + 5, y + 24, 28, 9);
  apart(c, x - 4, y - 12, 41, 44, (g) => {
    for (const [i, n] of [[0, 30], [1, 24], [2, 14]] as const) { px(g, trim[4]!, cx - n / 2, y + 23 + i * 3, n, 3); px(g, trim[5]!, cx - n / 2, y + 23 + i * 3, n, 1); px(g, trim[2]!, cx - n / 2 + 1, y + 25 + i * 3, n - 1, 1); }
    px(g, paint[3]!, x, y, 32, 23);
    px(g, paint[4]!, x, y, 7, 23);
    px(g, paint[1]!, x + 25, y, 7, 23);
    for (const [a, n, m] of [[2, 4, 0], [9, 14, 1], [26, 4, 2]] as const) {
      px(g, paint[0]!, x + a - 1, y + 2, n + 2, 15);
      px(g, trim[m === 2 ? 3 : 5]!, x + a, y + 3, n, 13);
      if (m === 1) for (const q of [0, 7]) { glassOf(g, PANES, x + a + q + 1, y + 4, 5, 4, false); glassOf(g, PANES, x + a + q + 1, y + 9, 5, 6, true); }
      else { glassOf(g, PANES, x + a + 1, y + 4, 2, 4, m === 2); glassOf(g, PANES, x + a + 1, y + 9, 2, 6, true); }
      px(g, paint[m === 2 ? 0 : 1]!, x + a - 1, y + 18, n + 2, 3);
      px(g, paint[m === 2 ? 2 : 4]!, x + a, y + 19, n + 1, 2);
    }
    for (const a of [7, 24]) { px(g, paint[0]!, x + a, y, 1, 23); px(g, paint[5]!, x + a - (a > 9 ? 1 : -1), y, 1, 23); }
    slope(g, cover, k, x - 2, y - 9, 36, 9, 9, 8);
    px(g, k[4]!, x - 2, y, 36, 1); px(g, k[1]!, x - 2, y + 1, 36, 1);
    dim(g, 0.4, x, y + 2, 32, 2);
  });
  f.windows.push({ x: x + 10, y: y + 4, w: 12, h: 11 });
  if (bloom) windowBox(c, r, x + 7, y + 16, 19, bloom);
}
/** Two broad steps in front of a door, with iron handrails. The door itself stands 5 px higher. */
export function stoop(c: Ctx, k: Ramp, cx: number, foot: number, w = 34): void {
  const x = cx - w / 2;
  px(c, k[0]!, x - 1, foot - 6, w + 2, 6);
  for (const [j, n] of [[6, 4], [3, 0]] as const) { px(c, k[5]!, x + n, foot - j, w - n * 2, 1); px(c, k[4]!, x + n, foot - j + 1, w - n * 2, 1); px(c, k[2]!, x + n, foot - j + 2, w - n * 2, 1); }
  for (const s of [0, 1]) {
    const a = s ? x + w - 2 : x;
    dim(c, 0.3, a + 2, foot - 12, 2, 12);
    px(c, R.iron[0], a, foot - 17, 2, 17);
    px(c, R.iron[3], a, foot - 16, 1, 14);
    px(c, R.gold[4], a, foot - 19, 2, 2);
    px(c, R.gold[2], a + 1, foot - 18, 1, 1);
    stamp(c, s ? a - 5 : a + 2, foot - 16, '3..../033../..033/....0', R.iron, s === 1);
  }
}
export function board(c: Ctx, text: string, cx: number, y: number, back: string, ink: string): void {
  const w = measureBits(text) + 12;
  const k = rampOf(back);
  const x = Math.round(cx - w / 2);
  dim(c, 0.35, x + 1, y + 12, w, 2);
  px(c, R.wood[0], x - 1, y - 1, w + 2, 13);
  px(c, R.wood[4], x, y, w, 11);
  px(c, R.wood[2], x, y + 10, w, 1);
  px(c, k[3]!, x + 1, y + 1, w - 2, 9);
  px(c, k[2]!, x + 1, y + 1, w - 2, 1);
  drawBits(c, text, cx, y + 2, ink, { align: 'center' });
}

// ---------------------------------------------------------------- for the landmarks

export function clock(c: Ctx, cx: number, cy: number, r: number): void {
  blob(c, INK, cx, cy, r + 2, r + 2);
  blob(c, R.gold[2], cx, cy, r + 1, r + 1);
  blob(c, '#f8f2dc', cx, cy, r, r);
  for (const [a, b] of [[0, 1 - r], [0, r - 2], [1 - r, 0], [r - 2, 0]] as const) px(c, '#6a5a4a', cx + a, cy + b, 1, 1);
  px(c, INK, cx, cy - r + 3, 1, r - 2);
  px(c, INK, cx, cy, r - 3, 1);
}
export function column(c: Ctx, x: number, y: number, h: number, w = 8, col = '#f0e6d0'): void {
  const k = rampOf(col);
  dim(c, 0.28, x + w, y + 3, 3, h - 3);
  px(c, k[3]!, x, y, w, h);
  px(c, k[5]!, x + 1, y, 2, h);
  px(c, k[2]!, x + w / 2 + 1, y, 1, h);
  px(c, k[1]!, x + w - 1, y, 1, h);
  px(c, k[2]!, x + w - 2, y, 1, h);
  px(c, k[4]!, x - 2, y, w + 4, 3);
  px(c, k[1]!, x - 1, y + 3, w + 2, 1);
  px(c, k[4]!, x - 2, y + h - 4, w + 4, 3);
  px(c, k[2]!, x - 2, y + h - 1, w + 4, 1);
}
export function pediment(c: Ctx, cx: number, y: number, half: number, h: number, col: string): void {
  const k = rampOf(col);
  wedge(c, k[0]!, cx, y - 2, half + 3, h + 2);
  wedge(c, k[5]!, cx, y, half, h);
  wedge(c, k[2]!, cx, y + 4, half - 9, h - 5);
  wedge(c, k[3]!, cx, y + 6, half - 13, h - 7);
  px(c, k[5]!, cx - half, y + h, half * 2, 2);
  px(c, k[4]!, cx - half, y + h + 2, half * 2, 2);
  px(c, k[1]!, cx - half, y + h + 4, half * 2, 2);
}
export function banner(c: Ctx, x: number, y: number, h: number, col: string): void {
  const k = rampOf(col);
  px(c, R.gold[3], x - 1, y - 2, 14, 2);
  px(c, k[3]!, x, y, 12, h);
  px(c, k[4]!, x, y, 2, h);
  px(c, k[2]!, x + 9, y, 3, h);
  px(c, k[3]!, x, y + h, 4, 4);
  px(c, k[2]!, x + 8, y + h, 4, 4);
  px(c, R.gold[4], x + 4, y + 7, 4, 4);
  px(c, R.gold[4], x + 3, y + 9, 6, 1);
}
export function statue(c: Ctx, x: number, foot: number): void {
  const k = R.marble;
  px(c, k[3], x - 4, foot - 4, 9, 4);
  px(c, k[3], x - 2, foot - 14, 5, 10);
  px(c, k[5], x - 2, foot - 14, 1, 10);
  px(c, k[1], x + 1, foot - 14, 2, 10);
  px(c, k[4], x - 1, foot - 18, 3, 4);
  px(c, k[2], x + 3, foot - 18, 2, 8);
}
