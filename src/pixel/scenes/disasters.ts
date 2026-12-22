/**
 * The six catastrophes, played out in the city itself. Each is a pure function of time, so it can be stopped, looked at
 * and tested anywhere. `m` is how hard it lands (0.1 to 2): a well-kept city sees less of it.
 */
import type { LocId } from '../../v2/content/stage';
import { drawPerson, type Dir } from '../art/people';
import { blob, px, sprite } from '../art/paint';
import { R } from '../art/palette';
import { drawObject } from '../art/props';
import type { Sfx } from '../engine/audio';
import { DECOR } from '../world/decor';
import { MAPS, MH, MW, TILE, heightAt } from '../world/maps';
import type { Ctx } from '../engine/screen';
import { castOf, shadow, type Light, type Thing } from './world';

export interface Shot {
  things: Thing[];
  lights: Light[];
  /** Drawn in the street, over the light: fire and flashes. */
  over: (c: Ctx) => void;
  /** Where to look, in tiles, and how much the picture shakes. */
  at: [number, number];
  shake: number;
  hour: number;
  fog?: boolean;
  /** Rows of the picture torn sideways, 0 to 1. */
  torn?: number;
}
export interface Disaster { loc: LocId; length: number; sounds: Array<[number, Sfx]>; /** The moment and the place (in tiles) for its picture in the gallery. */ face: [number, number, number]; shot: (t: number, m: number) => Shot }

const T = TILE;
const clamp = (v: number, a = 0, b = 1): number => Math.max(a, Math.min(b, v));
/** The same number every time for the same thing. */
export const chance = (i: number, k = 0): number => {
  const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453;
  return v - Math.floor(v);
};
const lift = (loc: LocId, x: number, y: number): number => heightAt(MAPS[loc], clamp(x, 0, MW * T - 1), clamp(y, 0, MH * T - 1));
const FOLK = ['man1', 'woman1', 'man2', 'woman2', 'man3', 'child'];
const frameAt = (t: number, i: number): 1 | 2 => ((Math.floor(t * 7 + i * 0.7) % 2) + 1) as 1 | 2;

function folk(loc: LocId, who: string, x: number, y: number, dir: Dir, walks: boolean, t: number, i = 0, extra?: (c: Ctx, x: number, y: number) => void): Thing {
  const z = y - lift(loc, x, y);
  const f = walks ? frameAt(t, i) : 0;
  return { y, cast: castOf(who, dir, f, x, z), draw: (c) => { shadow(c, x, z); drawPerson(c, who, dir, f, x, z); extra?.(c, Math.round(x), Math.round(z)); } };
}
/** Between points in tiles, at so many tiles a second; stands still at the end. */
function along(path: Array<[number, number]>, d: number): { x: number; y: number; dir: Dir; moving: boolean } {
  let left = Math.max(0, d);
  for (let i = 1; i < path.length; i++) {
    const [a, b] = [path[i - 1]!, path[i]!];
    const n = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const dir: Dir = Math.abs(b[0] - a[0]) > Math.abs(b[1] - a[1]) ? (b[0] < a[0] ? 'left' : 'right') : b[1] < a[1] ? 'up' : 'down';
    if (left < n) return { x: (a[0] + ((b[0] - a[0]) * left) / n) * T, y: (a[1] + ((b[1] - a[1]) * left) / n) * T, dir, moving: d > 0 };
    left -= n;
    if (i === path.length - 1) return { x: b[0] * T, y: b[1] * T, dir, moving: false };
  }
  return { x: path[0]![0] * T, y: path[0]![1] * T, dir: 'down', moving: false };
}
/** Fire: `size` 1 is a window, 3 a roof. */
function fire(c: Ctx, x: number, y: number, size: number, t: number, i: number): void {
  if (size <= 0) return;
  for (let k = 0; k < 4; k++) {
    const q = (t * 0.5 + k / 4 + chance(i, k)) % 1;
    c.globalAlpha = 0.5 * (1 - q);
    blob(c, '#2c2438', x + q * 16 * size * 0.5 + Math.sin(q * 6 + k) * 3, y - 8 * size - q * 34 * Math.sqrt(size), (3 + q * 6) * Math.sqrt(size), (2 + q * 4) * Math.sqrt(size));
  }
  c.globalAlpha = 1;
  for (const [n, color] of [[1, '#c8321c'], [0.74, '#f0702c'], [0.5, '#fca83c'], [0.26, '#fff0a8']] as const)
    for (let k = -2; k <= 2; k++) {
      const h = (11 - Math.abs(k) * 2.6) * size * n * (0.75 + 0.3 * Math.sin(t * (9 + k) + i * 3 + k * 2));
      const w = Math.max(1, 3.4 * size * n);
      px(c, color, x + k * 2.6 * size - w / 2 + Math.sin(t * 7 + k + i) * size * 0.6, y - h, w, h);
      px(c, color, x + k * 2.6 * size - w / 4 + Math.sin(t * 8 + k + i) * size, y - h - size * 1.5, w / 2, size * 1.6);
    }
  for (let k = 0; k < 5; k++) { const q = (t * 0.8 + chance(i, k + 9)) % 1; px(c, q < 0.5 ? '#ffe08a' : '#ff8a3c', x + (chance(i, k) - 0.5) * 20 * size + Math.sin(q * 9) * 3, y - 8 * size - q * 40, 1, 1); }
}
const glow = (x: number, y: number, r: number, color = '#ff8a3c', k = 1.1): Light => ({ x, y, r, color, k, glare: 0.6 });
/** Something bursts. `age` in seconds since. */
function burst(c: Ctx, x: number, y: number, age: number, i: number): void {
  if (age < 0 || age > 1.1) return;
  if (age < 0.3) for (const [n, color] of [[1, '#f0702c'], [0.75, '#fcc050'], [0.45, '#fffbe0']] as const) blob(c, color, x, y, (8 + age * 60) * n, (7 + age * 50) * n);
  c.globalAlpha = clamp(1.1 - age);
  for (let k = 0; k < 9; k++) { const a = chance(i, k) * 6.3; const d = 6 + age * (24 + chance(i, k + 20) * 26); blob(c, k % 2 ? '#4a3c50' : '#6c5a64', x + Math.cos(a) * d, y + Math.sin(a) * d * 0.7 - age * 14, 5 * (1.2 - age), 4 * (1.2 - age)); }
  c.globalAlpha = 1;
  for (let k = 0; k < 14; k++) { const a = chance(i, k + 40) * 6.3; const d = age * (50 + chance(i, k + 60) * 70); px(c, k % 3 ? '#8a5c3c' : '#fcc050', x + Math.cos(a) * d, y + Math.sin(a) * d * 0.7 + age * age * 60 - age * 40, 2, 2); }
}

let hull: HTMLCanvasElement | null = null;
const warship = (): HTMLCanvasElement => (hull ??= sprite(124, 74, (c) => {
  const k = R.iron;
  for (let y = 0; y < 18; y++) { const w = 116 - y * 1.6; px(c, k[y < 2 ? 4 : y < 9 ? 2 : 1], 4 + y * 1.1, 50 + y, w, 1); }
  px(c, R.red[2], 20, 64, 84, 3);
  for (let i = 0; i < 9; i++) { px(c, k[0], 22 + i * 10, 56, 4, 3); px(c, '#fcc050', 23 + i * 10, 57, 2, 1); }
  px(c, k[3], 34, 36, 54, 14); px(c, k[4], 34, 36, 54, 2); px(c, k[1], 82, 38, 6, 12);
  px(c, k[2], 46, 22, 28, 14); px(c, k[4], 46, 22, 28, 2); for (let i = 0; i < 4; i++) px(c, '#fcdc80', 49 + i * 6, 27, 3, 3);
  for (const x of [52, 64]) { px(c, k[1], x, 8, 7, 14); px(c, R.red[2], x, 10, 7, 3); px(c, k[3], x, 8, 2, 14); }
  px(c, k[1], 40, 4, 2, 32); px(c, R.red[2], 26, 5, 14, 9); px(c, R.gold[3], 31, 8, 4, 3);
  for (const [x, d] of [[22, -1], [94, 1]] as const) { px(c, k[2], x, 42, 12, 8); px(c, k[4], x, 42, 12, 2); px(c, k[1], d < 0 ? x - 14 : x + 12, 44, 14, 3); }
}, '#120c24'));

// ------------------------------------------------------------ one by one

/** The harbor side of the water, in drawn pixels; the pier stands in the middle of it. */
const WATER = { y: 22 * T + 12, deck: [18 * T, 27 * T, 25 * T + 2] as const };

const rebellion: Disaster = {
  loc: 'a', length: 10, face: [7, 22, 11.4],
  sounds: [[0.4, 'wave'], [2.6, 'wave'], [4.4, 'burst'], [5, 'die'], [6.2, 'burst'], [7.6, 'die']],
  shot(t, m) {
    const n = Math.round(14 + m * 12);
    const things: Thing[] = [];
    const lights: Light[] = [];
    const torch = (i: number) => (c: Ctx, x: number, y: number): void => { px(c, R.wood[2], x + 8, y - 30, 2, 16); const f = Math.floor(t * 9 + i) % 3; blob(c, '#e85a2c', x + 9, y - 32, 3, 3); blob(c, '#fca83c', x + 9, y - 33, 2, 2); px(c, '#fca83c', x + 8 + (f === 1 ? 1 : 0), y - 37 - f, 1, 3 + f); };
    for (let i = 0; i < n; i++) {
      const lane = [18.7, 19.6, 24.5, 25.4][i % 4]!;
      const row = Math.floor(i / 4);
      const to = 11.9 + (row % 5) * 0.95;
      const p = along([[lane, 27 + row * 1.3], [lane, 16], [20.4 + (i % 4) * 1.05, to]], t * 3.1 - chance(i) * 0.8);
      things.push(folk('a', FOLK[(i * 3 + row) % 5]!, p.x, p.y, 'up', p.moving, t, i, i % 2 ? torch(i) : undefined));
      if (i % 2) lights.push(glow(p.x + 9, p.y - 34 - lift('a', p.x, p.y), 40, '#ff9c48', 0.8));
    }
    // Brandt goes first, up the steps to the desk.
    const b = along([[22, 25.5], [22, 19.6], [19.2, 19.2], [19.2, 16], [22, 14], [22, 8.8]], t * 3.4);
    things.push(folk('a', 'brandt', b.x, b.y, 'up', b.moving, t, 0, torch(3)));
    lights.push(glow(b.x + 9, b.y - 34 - lift('a', b.x, b.y), 48));
    // The constables hold the steps, until they do not.
    const flee = clamp((t - 4.2) / 3);
    for (let i = 0; i < 4; i++) { const s = i < 2 ? -1 : 1; things.push(folk('a', 'constable', (22 + s * (0.8 + (i % 2)) + s * flee * 9) * T, 9.2 * T, flee > 0 && flee < 1 ? (s < 0 ? 'left' : 'right') : 'down', flee > 0 && flee < 1, t, i)); }
    const fires = [[13, 1.8], [31, 1.8], [11.2, -0.4], [27.6, -0.6], [16.4, 2], [33, -0.3]].slice(0, Math.round(1 + m * 2.6)) as Array<[number, number]>;
    fires.forEach(([x, y], i) => { const k = clamp((t - 4.4 - i * 0.55) * 1.2); if (k) lights.push(glow(x * T, y * T - 24, 96 * k)); });
    return { things, lights, at: [22, 14 - clamp(t / 6) * 8.5], shake: t > 4.4 && t < 4.9 ? 4 : 0, hour: 21.5,
      over: (c) => fires.forEach(([x, y], i) => { const k = clamp((t - 4.4 - i * 0.55) * 1.2); burst(c, x * T, y * T - 20, t - 4.4 - i * 0.55, i); fire(c, x * T, y * T, 2.4 * k, t, i); }) };
  },
};

const war: Disaster = {
  loc: 'd', length: 10.5, face: [6.8, 32.6, 23],
  sounds: [[0.6, 'wave'], [3, 'shot'], [3.7, 'burst'], [4.4, 'shot'], [5.1, 'burst'], [5.8, 'burst'], [6.6, 'shot'], [7.3, 'burst'], [8.4, 'burst']],
  shot(t, m) {
    const things: Thing[] = [];
    const lights: Light[] = [];
    const ships = [[7.2, 25.4, 0], [31, 25.6, 0.7]] as const;
    const sail = (i: number): number => { const [x, , wait] = ships[i]!; const k = clamp((t - wait) / 3.2); return (x + (i ? 1 : -1) * 16 * (1 - k) ** 2) * T; };
    ships.forEach(([, y], i) => things.push({ y: y * T, draw: (c) => c.drawImage(warship(), Math.round(sail(i)), Math.round(y * T - 74 + Math.sin(t * 1.3 + i) * 1.5)) }));
    const hits = ([[33, 12, 3.7], [8, 12.4, 5.1], [23, 14.6, 5.8], [38, 14, 6.5], [13, 5, 7.3], [30.6, 14.6, 7.9], [5, 14, 8.4], [36, 3, 9]] as Array<[number, number, number]>).slice(0, Math.round(2 + m * 3.2));
    for (const [x, y, at] of hits) {
      if (t > at) lights.push(glow(x * T, y * T - 14, t - at < 0.3 ? 170 : 88));
    }
    for (let i = 0; i < 12; i++) {
      const from: [number, number] = [6 + ((i * 7) % 30), 18 + (i % 4) * 0.8];
      const p = along([from, [i % 2 ? 46 : -2, from[1] - 1 + chance(i) * 2]], (t - 3.2 - chance(i, 2) * 1.4) * 5.2);
      things.push(folk('d', FOLK[i % 6]!, p.x, p.y, t < 3.2 ? 'down' : p.dir, p.moving, t * 1.5, i));
    }
    // Soldiers off the boats, along the pier and up the quay.
    for (let i = 0; i < Math.round(3 + m * 4); i++) { const p = along([[22.5 + (i % 3) * 1.1, 27 + i * 0.7], [22.5 + (i % 3) * 1.1, 19.5 - (i % 3) * 0.6], [i % 2 ? 32 : 13, 18.6 + (i % 3) * 0.7]], (t - 4.6) * 3); if (p.moving || p.y < 20 * T) if (p.y < 25.2 * T) things.push(folk('d', 'successor', p.x, p.y, p.dir, p.moving, t, i)); }
    const last = hits.filter(([, , at]) => t > at && t < at + 0.35).length;
    return { things, lights, at: [22, 17.5], shake: last ? 7 : 0, hour: 18.9,
      over: (c) => {
        ships.forEach(([, y], i) => { for (const at of [3, 4.4, 5.2, 6.6, 7.7]) { const a = t - at - i * 0.12; if (a > 0 && a < 0.16) blob(c, '#fff0a8', sail(i) + (i ? 6 : 118), y * T - 28, 9, 6); } });
        hits.forEach(([x, y, at], i) => {
          const a = t - at;
          if (a < 0 && a > -0.7) { const q = 1 + a / 0.7; const s = i % 2 ? 1 : 0; const [sx, sy] = [sail(s) + (s ? 6 : 118), 24 * T]; const [hx, hy] = [sx + (x * T - sx) * q, sy + (y * T - 14 - sy) * q - Math.sin(q * Math.PI) * 90]; blob(c, '#241830', hx, hy, 3, 3); px(c, '#fcc050', hx - 1, hy - 1, 2, 2); }
          burst(c, x * T, y * T - 14, a, i);
          fire(c, x * T, y * T - 6, clamp(a) * (1.5 + (i % 3) * 0.6), t, i);
        });
      } };
  },
};

const breach: Disaster = {
  loc: 'c', length: 10, face: [6.2, 37.6, 5],
  sounds: [[1.2, 'clang'], [2, 'hush'], [2.8, 'clang'], [3.6, 'hush'], [4.6, 'burst'], [6, 'clang'], [7.2, 'hush'], [8.2, 'die']],
  shot(t, m) {
    const map = MAPS.c;
    const things: Thing[] = [];
    const lights: Light[] = [];
    const lamps = map.objects.filter((o) => o.kind === 'lamp');
    // The lamps stutter and go out, one after another; in a well-kept city some of them hold.
    lamps.forEach((o, i) => {
      const dies = 2.2 + i * 0.9;
      const holds = i >= Math.round(lamps.length * clamp(0.25 + m * 0.5));
      const on = holds ? Math.sin(t * 40 + i) > -0.6 || t > 8 : t < dies - 1 || (t < dies && Math.sin(t * 47 + i * 5) > 0);
      if (on) lights.push(glow((o.x + 0.5) * T, o.y * T - 36 - lift('c', o.x * T, (o.y + 0.5) * T), 74, '#ffc070', 1));
    });
    for (let i = 0; i < 12; i++) { const x = (4 + ((i * 11) % 30)) * T; things.push(folk('c', FOLK[i % 6]!, x, (13.4 + (i % 4) * 0.75) * T, t > 2 ? 'up' : i % 2 ? 'left' : 'right', false, t, i)); }
    things.push(folk('c', 'ruth', 11 * T, 9.6 * T, Math.sin(t * 5) > 0 ? 'left' : 'right', false, t));
    const bad = clamp((t - 1) / 3);
    lights.push(glow(40.5 * T, 3 * T, 60 + bad * 110, Math.sin(t * 17) > 0 ? '#ff3c8c' : '#3cf0e0', 0.7 + bad * 0.6), glow(13 * T, 4 * T, bad * 90, Math.sin(t * 13 + 1) > 0 ? '#3cf0e0' : '#ff3c8c', bad * 0.7));
    return { things, lights, at: [24 + clamp((t - 1) / 4) * 6, 9.5], shake: Math.sin(t * 9) > 0.93 ? 3 : 0, hour: 21, torn: bad * (0.35 + 0.65 * clamp(m)) * (Math.sin(t * 6.3) > 0.2 ? 1 : 0.25),
      over: (c) => {
        // The tower's glass shows things it should not.
        for (let y = -3; y < 8; y++) for (let x = 0; x < 9; x++) { const k = chance(x + y * 9, Math.floor(t * 8 + x)); if (k < bad * 0.75) px(c, k < 0.2 ? '#ff3c8c' : k < 0.45 ? '#3cf0e0' : '#0c0828', 38.3 * T + x * 9, y * 10 + 6, 8, 7); }
        // What the city knew about its people blows out over the street.
        for (let i = 0; i < Math.round(40 + m * 50); i++) {
          const q = (t * (0.13 + chance(i) * 0.12) + chance(i, 3)) % 1;
          if (t < 1.4 + chance(i, 5) * 3) continue;
          const [sx, sy] = i % 3 ? [39 * T, 20 + chance(i, 7) * 100] : [14 * T, 40 + chance(i, 7) * 60];
          const x = sx - q * (180 + chance(i, 8) * 420) * (i % 3 ? 1 : -0.7);
          const y = sy + q * 190 + Math.sin(q * 14 + i) * 9;
          if (i % 2) { px(c, '#fff8ec', x, y, 6, 4 + (Math.floor(q * 40 + i) % 2)); px(c, '#8c7cb0', x + 1, y + 1, 4, 1); px(c, '#8c7cb0', x + 1, y + 3, 3, 1); }
          else px(c, i % 4 ? '#3cf0e0' : '#ff6cb0', x, y, chance(i, 11) > 0.5 ? 1 : 3, 5);
        }
      } };
  },
};

const river: Disaster = {
  loc: 'd', length: 10, face: [7.5, 12.6, 24],
  sounds: [[0.6, 'hush'], [2.4, 'hush'], [4.6, 'hush'], [6.4, 'lamp'], [7.6, 'lose']],
  shot(t, m) {
    const spread = clamp((t - 0.8) / 5) * MW * T;
    const things: Thing[] = [];
    for (let i = 0; i < Math.round(8 + m * 5); i++) {
      const to = 2.5 + ((i * 6.7) % 38);
      if (to > 16.5 && to < 28.5 && i % 2) continue;
      const p = along([[to + (i % 2 ? 8 : -8), 17.8], [to, 20.6 + (i % 3) * 0.35]], (t - 1.5 - chance(i) * 2.5) * 2.6);
      const sick = t > 6 && i % 3 === 0;
      things.push(folk('d', FOLK[(i * 5 + (i >> 2)) % 6]!, p.x, p.y + (sick ? 1 : 0), p.moving ? p.dir : 'down', p.moving, t, i, sick ? (c, x, y) => { blob(c, '#a8d078', x + 7, y - 34 - ((t * 6 + i) % 6), 2, 2); blob(c, '#a8d078', x + 11, y - 38 - ((t * 5 + i) % 7), 1, 1); } : undefined));
    }
    return { things, lights: [], at: [22, 19.5], shake: 0, hour: 15.5 + clamp(t / 10) * 2.4, fog: t > 6,
      over: (c) => {
        const end = (y: number): number => spread + Math.sin(y * 0.35 + t * 2) * 12 + Math.sin(y * 0.11 - t) * 18;
        const strip = (x0: number, x1: number, y: number, color: string): void => { if (x1 > x0) px(c, color, x0, y, x1 - x0, 1); };
        const [p0, p1, under] = WATER.deck;
        for (const [mode, color] of [['multiply', '#d8323c'], ['source-over', `rgba(150,16,34,${0.3 + 0.18 * clamp(m)})`]] as const) {
          c.globalCompositeOperation = mode;
          for (let y = WATER.y; y < MH * T; y++) { const e = end(y); if (y >= under) { strip(0, Math.min(e, MW * T), y, color); continue; } strip(0, Math.min(e, p0), y, color); strip(p1, Math.min(e, MW * T), y, color); }
        }
        c.globalCompositeOperation = 'source-over';
        // The boats ride on it, they are not dyed.
        for (const d of DECOR.d) if (d.kind === 'rowboat') drawObject(c, d.kind, d.x * T - 8, d.y * T - lift('d', d.x * T, d.y * T - 1));
        for (let i = 0; i < 90; i++) {
          const x = (chance(i) * MW * T + t * 9) % (MW * T);
          const y = WATER.y + 4 + chance(i, 2) * (MH * T - WATER.y - 8);
          if (x > end(y) - 8 || (x > p0 - 6 && x < p1 + 6)) continue;
          if (i % 7 === 0 && t > 3) { const b = Math.round(Math.sin(t * 2 + i)); px(c, '#3c1020', x - 1, y + b - 1, 11, 5); px(c, '#c8ccd4', x, y + b, 8, 3); px(c, '#f0f4f4', x + 1, y + b, 6, 1); px(c, '#9aa0ac', x + 8, y + b - 1, 2, 5); px(c, '#3c1020', x + 1, y + b + 1, 1, 1); }
          else if (Math.sin(t * 2 + i * 3) > 0) px(c, i % 2 ? '#f47888' : '#7c1024', x, y, 3 + chance(i, 4) * 6, 1);
        }
      } };
  },
};

const bankrun: Disaster = {
  loc: 'c', length: 10, face: [7, 11, 11.6],
  sounds: [[0.5, 'move'], [1.6, 'move'], [2.6, 'wave'], [4.2, 'clang'], [5.2, 'wave'], [6.4, 'clang'], [7.6, 'burst'], [8.4, 'lose']],
  shot(t, m) {
    const things: Thing[] = [];
    const shut = t > 5.6;
    const n = Math.round(20 + m * 20);
    for (let i = 0; i < n; i++) {
      const row = Math.floor(i / 9);
      const to: [number, number] = [5.2 + (i % 9) * 1.45 + (row % 2) * 0.6, 11.9 + row * 0.82];
      const p = along([[i % 2 ? -3 - row * 2 : 40 + row * 2, 14.6 + chance(i) * 1.4], [to[0], 14.4 + chance(i) * 1.2], to], (t - row * 0.35 - chance(i, 1) * 0.9) * (i % 2 ? 5 : 8.4));
      const push = p.moving ? 0 : Math.sin(t * (shut ? 13 : 7) + i * 2.3) * (shut ? 2 : 0.8);
      things.push(folk('c', FOLK[(i * 5) % 6]!, p.x + push, p.y, p.moving ? p.dir : 'up', p.moving, t, i, !p.moving && i % 3 === 0 ? (c, x, y) => px(c, '#fff8ec', x + 7, y - 33 - Math.round(Math.abs(Math.sin(t * 8 + i)) * 4), 6, 7) : undefined));
    }
    if (!shut) things.push(folk('c', 'ruth', 11 * T, 9.6 * T, 'down', false, t));
    return { things, lights: [], at: [13 + (1 - clamp(t / 3)) * 5, 10.8], shake: t > 7.6 && t < 8 ? 4 : 0, hour: 12.6 + clamp((t - 5) / 5) * 5,
      over: (c) => {
        if (shut) {
          // Down comes the shutter.
          const h = Math.round(clamp((t - 5.6) * 3) * 25);
          const [x, y] = [9 * T, 10 * T - 24];
          for (let k = 0; k < h; k += 4) { px(c, R.iron[2], x, y + k, 64, 3); px(c, R.iron[4], x, y + k, 64, 1); px(c, R.iron[1], x, y + k + 3, 64, 1); }
          if (h > 20) { px(c, '#2a1420', x + 13, y + 5, 38, 13); px(c, '#fff4d6', x + 14, y + 6, 36, 11); for (const [k, w] of [[17, 30], [20, 24]] as const) px(c, R.red[2], x + k, y + (k === 17 ? 9 : 13), w, 2); }
        }
        // Slips of paper that were money this morning.
        for (let i = 0; i < Math.round(m * 60); i++) { const at = 7.6 + chance(i) * 1.6; const a = t - at; if (a < 0) continue; const x = (6 + chance(i, 2) * 12) * T + Math.sin(a * 4 + i) * 12; const y = 12 * T - a * 70 * chance(i, 3) + a * a * 26; px(c, i % 4 ? '#fff8ec' : R.gold[4], x, y, i % 4 ? 5 : 3, 3); }
      } };
  },
};

const iron: Disaster = {
  loc: 'a', length: 10, face: [7.4, 19.6, 13.6],
  sounds: [[0.6, 'clang'], [1.6, 'clang'], [2.6, 'clang'], [3.6, 'clang'], [4.6, 'clang'], [5.6, 'hush'], [6.6, 'clang'], [7.6, 'clang']],
  shot(t, m) {
    const things: Thing[] = [];
    const lights: Light[] = [];
    // Ranks of them, all in step.
    const beat = Math.floor(t * 4) % 2 ? 1 : 2;
    const ranks = Math.round(5 + m * 5);
    for (let r = 0; r < ranks; r++) for (let f = 0; f < 3; f++) {
      const x = (-2 - r * 1.7 - f * 0.5 + t * 4.2) * T;
      const y = (12.3 + f * 1.55) * T;
      if (x < 0 || x > MW * T) continue;
      const z = y - lift('a', x, y);
      things.push({ y, cast: castOf('successor', 'right', beat, x, z), draw: (c) => { shadow(c, x, z); drawPerson(c, 'successor', 'right', beat, x, z); px(c, '#ff4a3c', x + 3, z - 25, 3, 1); } });
    }
    const posts = ([[16.2, 12.4], [27.8, 12.4], [12, 17.4], [31, 17.4], [17, 20.6], [27, 20.6]] as Array<[number, number]>).slice(0, Math.round(2 + m * 2.4));
    posts.forEach(([x, y], i) => {
      const up = clamp((t - 1.6 - i * 0.7) * 1.6);
      if (!up) return;
      things.push({ y: y * T, draw: (c) => { c.save(); c.beginPath(); c.rect(x * T - 30, y * T - 90, 60, 90); c.clip(); drawObject(c, 'camera_grid', x * T - 8, y * T + (1 - up) * 62); c.restore(); } });
      if (up === 1) lights.push({ x: (x + Math.sin(t * 1.3 + i * 2) * 3.4) * T, y: (y + 0.6 + Math.cos(t * 0.9 + i) * 0.8) * T, r: 44, color: '#ff4a3c', k: 1.3, glare: 0.3 });
    });
    // The citizens, set out in a square, each on their mark.
    for (let i = 0; i < 15; i++) { const [gx, gy] = [18.7 + (i % 5) * 1.65, 20.6 + Math.floor(i / 5) * 1.3]; const p = along([[gx + (chance(i) - 0.5) * 14, gy + 3], [gx, gy]], (t - 2 - chance(i, 1)) * 3); things.push(folk('a', FOLK[i % 6]!, p.x, p.y, p.moving ? p.dir : 'up', p.moving, t, i)); }
    return { things, lights, at: [22, 15.5], shake: t * 4 % 1 < 0.12 && t > 1 ? 1.5 : 0, hour: 19.6 - clamp(t / 10) * 0.2, fog: true,
      over: (c) => {
        // The hall's red banners turn to iron.
        const k = clamp((t - 3) / 2);
        for (const x of [9.0 * T + 26, 33 * T - 2]) { const h = Math.round(58 * k); px(c, '#120c24', x - 1, -2, 16, h + 1); px(c, R.iron[2], x, -2, 14, h); px(c, R.iron[3], x, -2, 3, h); if (k > 0.8) { blob(c, R.iron[5], x + 7, 22, 5, 5); blob(c, R.iron[2], x + 7, 22, 2, 2); } }
      } };
  },
};

export const DISASTERS: Record<string, Disaster> = { rebellion, war, 'great-breach': breach, 'red-river': river, 'bank-run': bankrun, 'iron-ward': iron };
