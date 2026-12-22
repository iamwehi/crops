/**
 * The whole city from above, drawn in code: sea, river, fields, a few hundred houses and the five places
 * the Ruler goes to, each as a small landmark. Laid out in fractions of the screen, so it fits any window.
 */
import { rngFor, type Rng } from '../../engine/rng';
import type { LocId } from '../../v2/content/stage';
import { makeCanvas, type Ctx } from '../engine/screen';
import { R, type Ramp } from './palette';
import { blob, px, sprite } from './paint';

/** Where each place stands (its foot, in fractions of the screen) and how much room it takes above that, in pixels. */
export const PLACES: Record<LocId, { u: number; v: number; w: number; h: number; name: string }> = {
  a: { u: 0.42, v: 0.6, w: 70, h: 62, name: 'Assembly Square' },
  b: { u: 0.62, v: 0.37, w: 72, h: 58, name: 'Market' },
  c: { u: 0.86, v: 0.45, w: 78, h: 66, name: 'Bank Row' },
  d: { u: 0.2, v: 0.86, w: 84, h: 52, name: 'Harbor Yard' },
  e: { u: 0.145, v: 0.39, w: 64, h: 58, name: 'Old Fort' },
};
export interface CityMap {
  img: HTMLCanvasElement;
  at: Record<LocId, { x: number; y: number }>;
  /** The way between two places, as points to walk a dotted line along. */
  way: (from: LocId, to: LocId) => Array<[number, number]>;
  water: Array<[number, number]>;
  windows: Array<[number, number]>;
  smoke: Array<[number, number]>;
  rail: Array<[number, number]>;
}

type Pt = [number, number];
/** Roads by the places they join, with a bend or two in fractions of the screen. */
export const ROADS: Array<{ ends: [LocId, LocId]; via: Pt[] }> = [
  { ends: ['e', 'a'], via: [[0.24, 0.44], [0.33, 0.5]] },
  { ends: ['d', 'a'], via: [[0.28, 0.8], [0.35, 0.72]] },
  { ends: ['a', 'b'], via: [[0.5, 0.56], [0.55, 0.45]] },
  { ends: ['b', 'c'], via: [[0.7, 0.42], [0.78, 0.49]] },
];
const LANES: Pt[][] = [[[0.62, 0.37], [0.6, 0.2], [0.66, 0.08], [0.64, -0.05]], [[0.86, 0.45], [0.94, 0.49], [1.05, 0.46]], [[0.42, 0.6], [0.5, 0.72], [0.52, 0.86], [0.6, 1.05]], [[0.145, 0.39], [0.2, 0.24], [0.17, 0.1], [0.22, -0.05]], [[0.6, 0.2], [0.74, 0.17], [0.88, 0.2], [1.05, 0.14]]];
const RIVER: Pt[] = [[0.43, -0.08], [0.37, 0.08], [0.41, 0.2], [0.35, 0.33], [0.3, 0.46], [0.2, 0.55], [0.02, 0.6]];

/** A smooth line through points, a step about every two pixels. */
function curve(p: Pt[]): Pt[] {
  const out: Pt[] = [];
  for (let i = 0; i < p.length - 1; i++) {
    const [a, b, c, d] = [p[Math.max(0, i - 1)]!, p[i]!, p[i + 1]!, p[Math.min(p.length - 1, i + 2)]!];
    const n = Math.max(2, Math.ceil(Math.hypot(c[0] - b[0], c[1] - b[1]) / 2));
    for (let k = 0; k < n; k++) {
      const t = k / n;
      const f = (j: 0 | 1): number => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t ** 3);
      out.push([f(0), f(1)]);
    }
  }
  out.push(p.at(-1)!);
  return out;
}
function noise(name: string): (x: number, y: number) => number {
  const r = rngFor('citymap', name);
  const g = Array.from({ length: 4096 }, () => r());
  return (x, y) => {
    const [i, j] = [Math.floor(x), Math.floor(y)];
    const [a, b] = [x - i, y - j];
    const [p, q] = [a * a * (3 - 2 * a), b * b * (3 - 2 * b)];
    const k = (m: number, n: number): number => g[((n & 63) << 6) | (m & 63)]!;
    return (k(i, j) * (1 - p) + k(i + 1, j) * p) * (1 - q) + (k(i, j + 1) * (1 - p) + k(i + 1, j + 1) * p) * q;
  };
}
const rgb = (hex: string): [number, number, number] => [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];

// ------------------------------------------------------------ small things

const cache = new Map<string, HTMLCanvasElement>();
const once = (k: string, make: () => HTMLCanvasElement): HTMLCanvasElement => {
  let s = cache.get(k);
  if (!s) cache.set(k, (s = make()));
  return s;
};
const ROOFS: Ramp[] = [R.roofRed, R.roofRed, R.brick, R.autumn, R.roofBlue, R.roofGreen];
const WALLS = ['#fbeccb', '#f6d49c', '#f0b898', '#e8dcd0', '#c8dcd8', '#f4c4b4'];
/** A town house with its roof towards us, 11 to 17 wide, standing on the last row but one. */
function house(kind: number): HTMLCanvasElement {
  return once(`house${kind}`, () => {
    const r = rngFor('mini house', kind);
    const w = 11 + (kind % 4) * 2;
    const tall = 7 + Math.floor(r() * 4);
    const roof = ROOFS[kind % ROOFS.length]!;
    const wall = WALLS[Math.floor(r() * WALLS.length)]!;
    const gable = kind % 3 === 0;
    const h = tall + 14;
    return sprite(w + 4, h, (c) => {
      const y = h - 1 - tall;
      px(c, wall, 2, y, w, tall);
      px(c, 'rgba(70,30,90,0.28)', w - 1, y, 3, tall);
      px(c, 'rgba(70,30,90,0.35)', 2, y, w, 1);
      for (let x = 4; x < w - 1; x += 4) px(c, '#3c5a90', x, y + 2, 2, 2);
      px(c, R.wood[1], 2 + (w >> 1) - 1, h - 5, 3, 4);
      if (gable) {
        const g = Math.ceil(w / 2) + 1;
        for (let i = 0; i < g; i++) {
          px(c, roof[2]!, 1 + i, y - i - 1, w + 2 - i * 2, 2);
          px(c, roof[4]!, 1 + i, y - i - 1, 2, 1);
          px(c, roof[1]!, w + 1 - i, y - i - 1, 2, 1);
        }
        for (let i = 2; i < g - 2; i++) px(c, wall, 3 + i, y - i + 1, w - 2 - i * 2, 1);
        px(c, '#3c5a90', 1 + (w >> 1), y - 2, 2, 2);
      } else {
        for (let i = 0; i < 9; i++) {
          const n = i > 6 ? i - 6 : 0;
          px(c, roof[i % 3 === 2 ? 2 : 3]!, 1 + n, y - i, w + 2 - n * 2, 1);
          px(c, roof[4]!, 1 + n, y - i, 2, 1);
        }
        for (let k = 0; k < w; k++) px(c, roof[k % 3 ? 4 : 2]!, 2 + Math.floor(r() * w), y - 1 - Math.floor(r() * 6), 2, 1);
        px(c, roof[5]!, 3, y - 8, w - 3, 1);
        px(c, R.brick[2], w - 3, y - 11, 3, 5);
        px(c, R.brick[4], w - 3, y - 11, 1, 5);
      }
    });
  });
}
function tree(kind: number): HTMLCanvasElement {
  return once(`tree${kind}`, () => {
    if (kind % 6 === 5)
      return sprite(9, 18, (c) => {
        px(c, R.bark[2], 4, 14, 2, 3);
        for (let i = 0; i < 13; i++) { const w = 1 + Math.floor((i * 0.55) % 4 + i / 6); px(c, R.leafCool[i % 4 > 2 ? 1 : 2], 4 - w, 2 + i, w * 2 + 1, 1); px(c, R.leafCool[4], 4 - w, 2 + i, Math.max(1, w - 1), 1); }
      });
    const p = kind % 6 === 4 ? R.blossom : kind % 6 === 3 ? R.autumn : kind % 2 ? R.leaf : R.leafCool;
    return sprite(15, 17, (c) => {
      px(c, R.bark[1], 6, 11, 3, 5);
      px(c, R.bark[3], 6, 11, 1, 5);
      blob(c, p[1]!, 7, 8, 6, 5);
      blob(c, p[2]!, 7, 7, 6, 5);
      blob(c, p[3]!, 6, 6, 4, 3);
      const r = rngFor('mini tree', kind);
      for (let i = 0; i < 11; i++) px(c, p[r() < 0.6 ? 4 : 2]!, 2 + r() * 9, 3 + r() * 7, 2, 1);
      px(c, p[5]!, 4, 4, 2, 1);
    });
  });
}
const boat = (sail: string): HTMLCanvasElement => once(`boat${sail}`, () => sprite(16, 17, (c) => {
  px(c, R.wood[1], 7, 2, 1, 11);
  for (let i = 0; i < 9; i++) { px(c, '#fff8e8', 8, 3 + i, 1 + i * 0.6, 1); px(c, sail, 7 - i * 0.45, 4 + i, Math.max(1, i * 0.45), 1); }
  px(c, R.wood[3], 2, 12, 12, 2);
  px(c, R.wood[4], 2, 12, 12, 1);
  px(c, R.wood[1], 4, 14, 9, 1);
}));
export const sailboat = (n: number): HTMLCanvasElement => boat([R.red[3], R.gold[3], R.blue[3]][n % 3]!);

// ------------------------------------------------------------ the five places, each on (w / 2, h) of its box

function columns(c: Ctx, x: number, y: number, n: number, gap: number, h: number): void {
  for (let i = 0; i < n; i++) {
    px(c, R.marble[4], x + i * gap, y, 2, h);
    px(c, R.marble[2], x + i * gap + 2, y, 1, h);
  }
}
/** A flat front with rows of windows, lit from the left. */
function front(c: Ctx, col: Ramp, x: number, y: number, w: number, h: number, rows: number): void {
  px(c, col[4]!, x, y, w, h);
  px(c, col[3]!, x + w - 4, y, 4, h);
  px(c, 'rgba(60,30,90,0.35)', x, y, w, 2);
  for (let k = 0; k < 14; k++) px(c, col[k % 2 ? 5 : 3]!, x + ((k * 13) % (w - 4)), y + 2 + ((k * 7) % Math.max(1, h - 3)), 3, 1);
  for (let j = 0; j < rows; j++) for (let i = x + 3; i < x + w - 4; i += 6) { px(c, '#34548c', i, y + 4 + j * 7, 3, 4); px(c, '#9cc8ec', i, y + 4 + j * 7, 1, 2); }
}
function slope(c: Ctx, p: Ramp, x: number, y: number, w: number, h: number, pinch = 3): void {
  for (let i = 0; i < h; i++) {
    const n = Math.round((1 - i / h) * pinch);
    px(c, p[i % 3 === 2 ? 2 : 3]!, x + n, y + i, w - n * 2, 1);
    for (let k = x + n + (i % 2) * 2; k < x + w - n; k += 5) px(c, p[i % 3 === 2 ? 1 : 4]!, k, y + i, 2, 1);
  }
  px(c, p[5]!, x + pinch, y, w - pinch * 2, 1);
}
function dome(c: Ctx, p: Ramp, x: number, y: number, r: number): void {
  for (let i = 0; i < r; i++) {
    const n = Math.round(r * Math.sqrt(1 - (i / r) ** 2));
    px(c, p[3]!, x - n, y - i, n * 2, 1);
    px(c, p[4]!, x - n, y - i, n * 0.8, 1);
    px(c, p[1]!, x + n - Math.max(1, n * 0.4), y - i, Math.max(1, n * 0.4), 1);
  }
  px(c, R.gold[4], x - 1, y - r - 4, 2, 5);
}
const LANDMARK: Record<LocId, (c: Ctx, w: number, h: number) => void> = {
  a: (c, w) => {
    const m = w / 2;
    // City Hall, its bell tower, and the fountain on the square before it.
    slope(c, R.roofGreen, 7, 14, w - 14, 9, 4);
    front(c, R.marble, 8, 23, w - 16, 19, 2);
    px(c, R.marble[4], m - 5, 6, 10, 10); px(c, R.marble[2], m + 2, 6, 3, 10); px(c, '#4c3c5c', m - 2, 9, 4, 5); px(c, R.gold[3], m - 1, 10, 2, 3);
    dome(c, R.roofGreen, m, 6, 5);
    for (let i = 0; i < 9; i++) px(c, R.marble[i < 2 ? 5 : 3], m - 2 - i * 1.6, 17 + i * 0.9, 4 + i * 3.2, 1);
    px(c, R.gold[4], m - 2, 21, 4, 3);
    px(c, '#54405c', m - 14, 26, 28, 16);
    columns(c, m - 14, 26, 6, 5, 16);
    px(c, R.marble[5], m - 17, 42, 34, 2); px(c, R.marble[3], m - 19, 44, 38, 2);
    for (const x of [12, w - 16]) { px(c, R.red[2], x, 26, 4, 11); px(c, R.gold[4], x + 1, 29, 2, 2); }
    blob(c, R.stone[2], m, 55, 10, 4); blob(c, R.stone[5], m, 54, 10, 4); blob(c, R.water[3], m, 54, 8, 3); px(c, R.stone[4], m - 1, 47, 3, 7); px(c, R.water[5], m - 3, 47, 7, 1); px(c, R.water[5], m - 4, 48, 1, 4); px(c, R.water[5], m + 4, 48, 1, 4);
    for (const x of [6, 15, w - 17, w - 8]) { blob(c, R.leaf[2], x, 53, 4, 3); px(c, R.red[4], x - 2, 51, 1, 1); px(c, R.gold[4], x + 1, 52, 1, 1); px(c, R.blossom[4], x, 54, 1, 1); }
  },
  b: (c, w, h) => {
    // Antenna Hill, and the stalls below it.
    for (let i = 0; i < 24; i++) { const n = Math.round(30 * Math.sqrt(1 - ((24 - i) / 25) ** 2)); px(c, R.grass[i < 5 ? 4 : 3], w / 2 - n, 9 + i, n * 2, 1); px(c, R.grass[5], w / 2 - n, 9 + i, n * 0.3, 1); px(c, R.grass[1], w / 2 + n * 0.7, 9 + i, n * 0.3, 1); }
    for (const [x, y, t] of [[24, 13, 12], [37, 9, 9], [49, 15, 13]] as const) { px(c, R.iron[2], x, y - t + 4, 2, t); for (let k = 0; k < 3; k++) px(c, R.iron[4], x - 3 + k, y - t + 5 + k * 3, 8 - k * 2, 1); px(c, R.red[4], x, y - t + 2, 2, 2); }
    for (const [x, k] of [[13, 1], [31, 6], [50, 3]] as const) c.drawImage(house(k), x, 14);
    px(c, R.dirt[3], 4, 35, w - 8, h - 38); px(c, R.dirt[4], 6, 36, w - 14, 2); px(c, R.dirt[2], 6, h - 6, w - 12, 2);
    const stall = (x: number, y: number, a: string, goods: readonly string[]): void => {
      px(c, R.wood[1], x, y + 5, 1, 7); px(c, R.wood[1], x + 13, y + 5, 1, 7);
      px(c, R.wood[3], x, y + 8, 14, 4); px(c, R.wood[4], x, y + 8, 14, 1);
      for (let k = 0; k < 6; k++) px(c, goods[k % goods.length]!, x + 1 + k * 2, y + 6, 2, 2);
      for (let k = 0; k < 7; k++) { px(c, k % 2 ? '#fff4dc' : a, x - 1 + k * 2.3, y, 3, 4); px(c, k % 2 ? '#e0c8b0' : a, x - 1 + k * 2.3, y + 4, 2, 1); }
      px(c, 'rgba(60,20,80,0.3)', x, y + 5, 14, 1);
    };
    stall(8, 36, R.red[3], [R.red[4], R.gold[4]]); stall(29, 34, R.gold[2], [R.wood[5], R.gold[3]]); stall(50, 36, R.blue[3], ['#c8e0f0', '#90b0d0']);
    stall(17, 46, R.grass[2], [R.leaf[4], R.autumn[3]]); stall(41, 46, R.blossom[2], [R.red[3], R.leaf[5]]);
  },
  c: (c, _w, h) => {
    // The bank with its dome, and Castellan's tower over everything.
    slope(c, R.roofBlue, 2, 27, 52, 8, 3);
    front(c, R.marble, 3, 35, 50, 22, 2);
    dome(c, R.roofGreen, 28, 27, 10);
    for (let i = 0; i < 7; i++) px(c, R.marble[i < 2 ? 5 : 4], 27 - i * 2, 29 + i, 3 + i * 4, 1);
    px(c, R.gold[3], 26, 32, 5, 3);
    px(c, '#4c3858', 15, 37, 27, 19); columns(c, 15, 37, 6, 5, 19); px(c, R.gold[3], 26, 47, 5, 9);
    px(c, R.marble[5], 12, 56, 33, 2);
    px(c, R.water[2], 57, 6, 18, 52); px(c, R.water[1], 71, 6, 4, 52);
    for (let y = 8; y < 52; y += 4) for (let x = 58; x < 71; x += 4) px(c, R.water[(x * 3 + y * 5) % 7 < 3 ? 4 : (x + y) % 5 ? 3 : 5], x, y, 3, 3);
    px(c, '#eaf4ff', 57, 5, 18, 1); px(c, '#ffffff', 61, 12, 7, 6); px(c, R.blue[1], 62, 13, 5, 5); px(c, '#ffffff', 63, 13, 1, 1); px(c, '#ffffff', 65, 13, 1, 1);
    px(c, R.blue[1], 56, 51, 20, 2); px(c, R.gold[4], 60, 54, 11, 4); px(c, R.red[4], 66, 1, 1, 4);
    for (const x of [5, 48]) { blob(c, R.leaf[1], x, h - 6, 4, 3); blob(c, R.leaf[4], x - 1, h - 7, 2, 1); }
  },
  d: (c, w, h) => {
    // The station and its clock, the red barn on the dock, a crane.
    slope(c, R.roofBlue, 1, 14, 46, 9, 3);
    front(c, R.brick, 3, 23, 42, 13, 1);
    for (let x = 2; x < 46; x += 4) px(c, x % 8 === 2 ? R.leafCool[4] : '#fff4dc', x, 32, 4, 2);
    px(c, R.marble[4], 17, 5, 10, 14); px(c, R.marble[2], 24, 5, 3, 14); for (let i = 0; i < 5; i++) px(c, R.roofGreen[i % 2 ? 3 : 4], 17 + i, 4 - i, 10 - i * 2, 1); blob(c, '#fffaf0', 22, 11, 3, 3); px(c, R.iron[0], 22, 9, 1, 3); px(c, R.iron[0], 22, 11, 2, 1);
    for (let i = 0; i < 11; i++) { px(c, R.red[i < 2 ? 1 : 2], 64 - i * 1.2, 17 + i, i * 2.4 + 2, 1); }
    px(c, R.wood[3], 53, 27, 24, 14); for (let x = 54; x < 77; x += 3) px(c, R.wood[2], x, 27, 1, 14); px(c, R.wood[4], 53, 27, 24, 1);
    px(c, R.red[3], 60, 32, 10, 9); px(c, '#fff4dc', 60, 32, 10, 1); px(c, '#fff4dc', 64, 32, 1, 9);
    px(c, R.gold[2], 80, 12, 2, 28); px(c, R.gold[3], 68, 10, 15, 2); px(c, R.iron[2], 69, 12, 1, 8); px(c, R.wood[4], 67, 20, 5, 4);
    px(c, R.plank[3], 2, h - 10, w - 4, 7); for (let x = 2; x < w - 2; x += 6) px(c, R.plank[1], x, h - 10, 1, 7); px(c, R.plank[4], 2, h - 10, w - 4, 1);
    for (const x of [8, 15, 34, 48]) { px(c, R.wood[3], x, h - 14, 5, 5); px(c, R.wood[5], x, h - 14, 5, 1); px(c, R.wood[1], x, h - 11, 5, 1); }
  },
  e: (c, w, h) => {
    const s = R.stone;
    const wall = (x: number, y: number, ww: number, hh: number): void => {
      px(c, s[4], x, y, ww, hh); px(c, s[2], x + ww - 3, y, 3, hh);
      for (let k = 0; k < ww * hh / 14; k++) px(c, s[k % 3 ? 3 : 5], x + ((k * 11) % (ww - 2)), y + 2 + ((k * 7) % (hh - 2)), 3, 1);
      for (let k = x; k < x + ww - 1; k += 4) { px(c, s[5], k, y - 2, 2, 2); }
    };
    const tower = (x: number, y: number, hh: number): void => { wall(x, y, 13, hh); px(c, s[5], x - 1, y, 15, 2); for (let k = x - 1; k < x + 13; k += 4) px(c, s[5], k, y - 2, 2, 2); px(c, '#3c2c4c', x + 5, y + 7, 2, 5); };
    px(c, s[3], 8, 16, w - 16, 24);
    wall(8, 16, w - 16, 12);
    // The keep in the yard, under a blue cap.
    wall(23, 14, 18, 24); for (let i = 0; i < 12; i++) { const n = Math.round((i / 12) * 11); px(c, R.roofBlue[3], 32 - n, 2 + i, n * 2 + 1, 1); px(c, R.roofBlue[5], 32 - n, 2 + i, Math.ceil(n * 0.5), 1); px(c, R.roofBlue[1], 32 + n * 0.5, 2 + i, n * 0.5, 1); }
    tower(4, 12, 24); tower(w - 17, 12, 24);
    wall(6, 36, w - 12, h - 39);
    tower(2, 30, h - 33); tower(w - 15, 30, h - 33);
    px(c, '#2c1c3c', 27, 41, 11, h - 44); px(c, R.wood[2], 28, 43, 9, h - 46); px(c, R.wood[4], 28, 43, 1, h - 46); px(c, R.wood[1], 32, 43, 1, h - 46);
    for (const [x, k] of [[19, R.red], [41, R.blue]] as const) { px(c, k[2], x, 38, 5, 10); px(c, k[4], x, 38, 1, 10); px(c, R.gold[4], x + 2, 41, 2, 2); }
    for (const x of [16, 47]) for (let i = 0; i < 8; i++) px(c, R.leaf[1 + (i % 4)]!, x + (i % 3), h - 11 + i, 3, 2);
  },
};
export const landmark = (id: LocId): HTMLCanvasElement => once(`place ${id}`, () => sprite(PLACES[id].w, PLACES[id].h, (c) => LANDMARK[id](c, PLACES[id].w, PLACES[id].h)));

// ------------------------------------------------------------ the map

let kept: { w: number; h: number; map: CityMap } | null = null;
export function cityMap(W: number, H: number): CityMap {
  if (kept?.w === W && kept.h === H) return kept.map;
  const map = paint(W, H);
  kept = { w: W, h: H, map };
  return map;
}
function paint(W: number, H: number): CityMap {
  const { canvas } = makeCanvas(W, H);
  const c = canvas.getContext('2d')!;
  const at = Object.fromEntries(Object.entries(PLACES).map(([id, p]) => [id, { x: Math.round(p.u * W), y: Math.round(p.v * H) }])) as CityMap['at'];
  const abs = (p: Pt[]): Pt[] => p.map(([u, v]) => [u * W, v * H]);
  const roads = ROADS.map((r) => ({ ends: r.ends, line: curve([[at[r.ends[0]].x, at[r.ends[0]].y], ...abs(r.via), [at[r.ends[1]].x, at[r.ends[1]].y]]) }));
  const lanes = LANES.map((l) => curve(abs(l)));
  const river = curve(abs(RIVER));
  const rail = curve(abs([[0.17, 0.9], [0.23, 0.898], [0.3, 0.9], [0.4, 0.95], [0.46, 1.06]]));
  const [big, mid, fine] = [noise('big'), noise('mid'), noise('fine')];

  // How far every pixel is from water: below nought it is in it.
  const coast = Array.from({ length: H }, (_, y) => {
    const v = y / H;
    const bump = (m: number, s: number): number => Math.exp(-(((v - m) / s) ** 2));
    return W * (0.09 - 0.032 * bump(0.33, 0.13) + 0.035 * bump(0.6, 0.07) + 0.06 * bump(1.02, 0.12)) + (big(v * 9, 3) - 0.5) * 16 + (mid(y / 9, 1) - 0.5) * 7;
  });
  const wet = new Float32Array(W * H).fill(1e9);
  const near = (line: Pt[], reach: number, f: (i: number, d: number, k: number) => void): void => {
    line.forEach(([a, b], k) => {
      for (let y = Math.max(0, Math.floor(b - reach)); y <= Math.min(H - 1, b + reach); y++) for (let x = Math.max(0, Math.floor(a - reach)); x <= Math.min(W - 1, a + reach); x++) f(y * W + x, Math.hypot(x - a, y - b), k / line.length);
    });
  };
  near(river, 34, (i, d, k) => (wet[i] = Math.min(wet[i]!, d - 5 - k * 6)));
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x;
    wet[i] = Math.min(wet[i]!, x - coast[y]!) + (fine(x / 5, y / 5) - 0.5) * 3;
  }
  const road = new Float32Array(W * H).fill(1e9);
  for (const r of roads) near(r.line, 9, (i, d) => (road[i] = Math.min(road[i]!, d)));
  for (const l of lanes) near(l, 9, (i, d) => (road[i] = Math.min(road[i]!, d + 0.9)));

  const pal = Object.fromEntries((['grass', 'water', 'sand', 'dirt', 'soil', 'gold', 'leaf'] as const).map((k) => [k, R[k].map(rgb)])) as Record<'grass' | 'water' | 'sand' | 'dirt' | 'soil' | 'gold' | 'leaf', Array<[number, number, number]>>;
  const paving = ['#a88c78', '#c8ac8c', '#e0c8a0', '#f0dcb4'].map(rgb);
  const town = (x: number, y: number): number => Math.max(...(Object.keys(at) as LocId[]).map((id) => Math.exp(-(((x - at[id].x) / (W * 0.135)) ** 2) - ((y - at[id].y + 18) / (H * 0.2)) ** 2)));
  const img = c.createImageData(W, H);
  const field = (x: number, y: number): number => big(x / 46 + 7, y / 34 + 2);
  // Whole plots, or none of them.
  const farmed = (x: number, y: number): boolean => {
    const [a, b] = [Math.floor(x / 34) * 34 + 17, Math.floor(y / 26) * 26 + 13];
    return field(a, b) > 0.55 && town(a, b) < 0.3;
  };
  const water: Pt[] = [];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x;
    const s = wet[i]!;
    const grain = fine(x / 1.7, y / 1.3);
    let col: [number, number, number];
    if (s < 0) {
      const deep = -s + (mid(x / 16, y / 6) - 0.5) * 9;
      col = s > -1.6 ? pal.water[5]! : pal.water[deep < 5 ? 4 : deep < 13 ? 3 : deep < 30 ? 2 : 1]!;
      if (s <= -3 && fine(x / 7, y / 1.2) > 0.83) col = pal.water[deep < 13 ? 4 : 3]!;
      if (s < -7 && (x * 31 + y * 17) % 97 === 0) water.push([x, y]);
    } else if (road[i]! < 2.6) col = paving[grain > 0.7 ? 3 : grain > 0.28 ? 2 : 1]!;
    else if (road[i]! < 3.8) col = paving[0]!;
    else if (s < 4 + mid(x / 8, y / 8) * 4 && x < W * 0.3 && s < 7) col = pal.sand[s < 1.5 ? 3 : grain > 0.6 ? 5 : 4]!;
    else {
      const t = town(x, y);
      const ploughed = farmed(x, y);
      if (ploughed && s > 9 && road[i]! > 6) {
        // Ploughed land, wheat and greens, in strips that change direction from plot to plot.
        const plot = Math.floor(x / 34) * 7 + Math.floor(y / 26) * 13;
        const line = (plot % 2 ? y : x + y) % 4;
        const edge = x % 34 < 2 || y % 26 < 2;
        col = edge ? pal.grass[1]! : [pal.gold, pal.soil, pal.leaf][plot % 3]![(line < 2 ? 3 : 4) - (plot % 3 === 1 ? 1 : 0)]!;
      } else {
        const g = big(x / 26, y / 20) * 1.7 + mid(x / 7, y / 6) * 1.1 + grain * 0.9 + 1;
        // Streets and yards between the houses: one worn patch with a soft edge, not a scatter.
        const worn = t + (mid(x / 13, y / 10) - 0.5) * 0.5;
        col = worn > 0.6 ? paving[(x + (y >> 1) * 3) % 7 === 0 || y % 4 === 0 && grain > 0.6 ? 1 : 2]! : worn > 0.56 ? pal.dirt[2]! : pal.grass[Math.max(1, Math.min(4, Math.floor(g)))]!;
      }
    }
    img.data.set([col[0], col[1], col[2], 255], i * 4);
  }
  c.putImageData(img, 0, 0);

  // Bridges, where a road goes over the river.
  for (const { line } of roads) {
    const over = line.filter(([x, y]) => (wet[Math.round(y) * W + Math.round(x)] ?? 9) < 2);
    for (const [x, y] of over) px(c, R.stone[1], x - 3, y + 2, 6, 5);
    for (const [x, y] of over) { px(c, R.stone[2], x - 4, y - 4, 8, 8); }
    for (const [x, y] of over) px(c, R.stone[5], x - 3, y - 3, 6, 5);
    over.forEach(([x, y], i) => i % 3 === 0 && px(c, R.stone[3], x, y - 3, 1, 5));
  }
  // The railway along the harbor.
  rail.forEach(([x, y], i) => i % 2 === 0 && px(c, R.wood[1], x - 1, y - 2, 2, 5));
  for (const [x, y] of rail) { px(c, R.iron[4], x, y - 1, 2, 1); px(c, R.iron[4], x, y + 1, 2, 1); }

  // Houses, thick near the five places, and trees where there are none; all sorted front to back.
  const things: Array<{ y: number; draw: () => void }> = [];
  const windows: Pt[] = [];
  const smoke: Pt[] = [];
  const r: Rng = rngFor('citymap', 'things');
  const clear = (x: number, y: number, w: number, h: number): boolean => {
    for (const id of Object.keys(at) as LocId[]) {
      const p = PLACES[id];
      if (x + w > at[id].x - p.w / 2 - 1 && x < at[id].x + p.w / 2 + 1 && y > at[id].y - p.h + 6 && y - h < at[id].y + 17) return false;
    }
    for (const [a, b] of [[x, y], [x + w, y], [x + w / 2, y], [x, y - 6], [x + w, y - 6]] as const) {
      const i = Math.round(b) * W + Math.round(a);
      if (a < 0 || a >= W || b < 0) continue;
      if (b < H && (wet[i]! < 4 || road[i]! < 3.4)) return false;
    }
    return !rail.some(([a, b]) => a > x - 3 && a < x + w + 3 && b > y - 9 && b < y + 4);
  };
  const built = new Uint8Array(W * H);
  for (let y = 14, row = 0; y < H + 10; y += 10, row++) for (let x = -6 + (row % 2) * 8; x < W; x += 15) {
    const X = Math.round(x + (r() - 0.5) * 5);
    const Y = Math.round(y + (r() - 0.5) * 4);
    const t = town(X + 7, Y);
    if (r() > t * 2.3 - 0.35 || farmed(X + 7, Y)) continue;
    const kind = Math.floor(r() * 24);
    const img2 = house(kind);
    if (!clear(X, Y, img2.width, img2.height)) continue;
    things.push({ y: Y, draw: () => { px(c, 'rgba(50,20,80,0.28)', X + 3, Y - 2, img2.width, 4); c.drawImage(img2, X, Y - img2.height + 1); } });
    windows.push([X + 4, Y - 7]);
    if (kind % 3 && r() < 0.16) smoke.push([X + img2.width - 5, Y - img2.height + 2]);
    for (let b = Math.max(0, Y - 13); b < Math.min(H, Y + 3); b++) for (let a = Math.max(0, X - 2); a < Math.min(W, X + img2.width + 2); a++) built[b * W + a] = 1;
  }
  const wood = noise('wood');
  for (let y = 6; y < H + 8; y += 6) for (let x = -4; x < W; x += 9) {
    const X = Math.round(x + (r() - 0.5) * 8);
    const Y = Math.round(y + (r() - 0.5) * 5);
    const i = Math.min(H - 1, Math.max(0, Y)) * W + Math.max(0, Math.min(W - 1, X + 7));
    const dense = wood(X / 40, Y / 30);
    if (built[i] || r() > (dense > 0.58 ? 0.75 : 0.1) || farmed(X + 7, Y - 2) || !clear(X + 3, Y, 8, 12)) continue;
    // Groves of one sort; only a tree here and there is in flower or has turned.
    const sort = mid(X / 48 + 9, Y / 36);
    const k = sort > 0.72 ? 4 : sort < 0.26 ? 3 : dense > 0.66 && sort > 0.45 ? 5 : r() < 0.06 ? 4 : r() < 0.06 ? 3 : Math.floor(r() * 3);
    const img2 = tree(k + 6 * Math.floor(r() * 3));
    things.push({ y: Y, draw: () => { px(c, 'rgba(30,20,80,0.25)', X + 4, Y - 1, 10, 3); c.drawImage(img2, X, Y - img2.height + 1); } });
  }
  for (const id of Object.keys(at) as LocId[]) {
    const p = PLACES[id];
    const s = landmark(id);
    things.push({ y: at[id].y, draw: () => { blob(c, 'rgba(50,20,80,0.3)', at[id].x + 5, at[id].y - 3, p.w / 2, 5); c.drawImage(s, at[id].x - Math.round(p.w / 2), at[id].y - p.h); } });
    for (let k = 0; k < 7; k++) windows.push([at[id].x - p.w / 2 + 10 + k * ((p.w - 20) / 6), at[id].y - 22 - (k % 2) * 5]);
  }
  things.sort((a, b) => a.y - b.y).forEach((t) => t.draw());

  // Piers reaching out from the harbor.
  for (const [dv, len] of [[-0.09, 26], [0.03, 34]] as const) {
    const y = Math.round(at.d.y + dv * H);
    const x = Math.round(coast[Math.max(0, Math.min(H - 1, y))]!);
    for (let k = 0; k < len; k += 8) px(c, R.wood[0], x - k, y + 4, 2, 4);
    px(c, R.plank[3], x - len, y, len + 5, 5); px(c, R.plank[4], x - len, y, len + 5, 1); px(c, R.plank[1], x - len, y + 4, len + 5, 1);
    for (let k = 3; k < len; k += 4) px(c, R.plank[2], x - k, y + 1, 1, 3);
  }
  const way = (from: LocId, to: LocId): Pt[] => {
    // The roads make a tree, so there is one way between any two places.
    const walk = (a: LocId, seen: LocId[]): Pt[] | null => {
      if (a === to) return [];
      for (const q of roads) {
        const k = q.ends.indexOf(a);
        const b = q.ends[1 - k];
        if (k < 0 || !b || seen.includes(b)) continue;
        const rest = walk(b, [...seen, b]);
        if (rest) return [...(k ? [...q.line].reverse() : q.line), ...rest];
      }
      return null;
    };
    return walk(from, [from]) ?? [];
  };
  return { img: canvas, at, way, water, windows, smoke, rail };
}
