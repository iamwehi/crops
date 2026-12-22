/**
 * Everything that grows, and the stones it grows round.
 *
 * A plant is painted into a small grid of colours, leaf by leaf, then given its outline and put on a canvas. Leaves are
 * hand-drawn stamps whose tones are relative: the same leaf is stamped in brighter tones where its bough faces the sun
 * and in darker ones underneath. Trees keep their leaves as a list, so that each frame of wind can move them one by one.
 */
import { rngFor, type Rng } from '../../engine/rng';
import { makeCanvas } from '../engine/screen';
import { R, type Ramp } from './palette';

export const FLORA = ['oak', 'maple', 'pine', 'blossom', 'willow', 'sapling', 'bush', 'bush-berry', 'bush-flower', 'hedge', 'tallgrass', 'tuft', 'clover', 'fern', 'reeds', 'lilypad', 'flowers-red', 'flowers-white', 'flowers-blue', 'flowers-mix', 'sunflower', 'rosebush', 'lavender', 'cabbage', 'carrot', 'tomato', 'beans', 'corn', 'pumpkin', 'stump', 'log', 'rock', 'boulder', 'pebbles', 'mushroom', 'leaves', 'ivy'] as const;
export type FloraKind = (typeof FLORA)[number];
export const isFlora = (k: string): k is FloraKind => (FLORA as readonly string[]).includes(k);

/** `frames` are the plant leaning from fully left to fully right in the wind; the middle one is at rest. Always an odd number; 1 for what does not move. */
export interface Plant { frames: HTMLCanvasElement[]; /** Where it stands, in the picture. */ ox: number; oy: number }

const cache = new Map<string, Plant>();
/** `variant` picks between a few individuals of a kind. */
export function plant(kind: FloraKind, variant = 0): Plant {
  const v = ((Math.floor(variant) % 4) + 4) % 4;
  const key = `${kind}${v}`;
  let p = cache.get(key);
  if (!p) cache.set(key, (p = PAINT[kind](v, rngFor('flora', kind, v))));
  return p;
}

// ---- the grid ----

/** Shade on the ground under a plant: see-through, and no edge for the outline. */
const SHADE = 1;
const num = new Map<string, number>();
/** A colour as a number that is never 0: 0 is nothing. */
const col = (hex: string): number => {
  let n = num.get(hex);
  if (n === undefined) num.set(hex, (n = 0x1000000 | parseInt(hex.slice(1), 16)));
  return n;
};
class Grid {
  readonly d: Int32Array;
  constructor(readonly w: number, readonly h: number, /** Goes round at the sides, so that it tiles. */ readonly wrap = false) {
    this.d = new Int32Array(w * h);
  }
  at(x: number, y: number): number {
    if (this.wrap) x = ((x % this.w) + this.w) % this.w;
    return x < 0 || y < 0 || x >= this.w || y >= this.h ? 0 : this.d[y * this.w + x]!;
  }
  set(x: number, y: number, c: number): void {
    if (this.wrap) x = ((x % this.w) + this.w) % this.w;
    if (x >= 0 && y >= 0 && x < this.w && y < this.h) this.d[y * this.w + x] = c;
  }
  rect(hex: string, x: number, y: number, w = 1, h = 1): void {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, col(hex));
  }
  /** Copies this onto another grid, every row moved sideways by its own whole number of pixels. */
  onto(g: Grid, by: (y: number) => number = () => 0): void {
    for (let y = 0; y < this.h; y++) {
      const s = by(y);
      for (let x = 0; x < this.w; x++) { const c = this.d[y * this.w + x]!; if (c) g.set(x + s, y, c); }
    }
  }
}

/** The outline takes its colour from what it borders, darker and towards violet: the same rule as sprite() in paint.ts. */
function outlined(g: Grid, soft = false): Grid {
  const o = new Grid(g.w, g.h, g.wrap);
  for (let y = 0; y < g.h; y++)
    for (let x = 0; x < g.w; x++) {
      const c = g.at(x, y);
      if (c > SHADE) { o.set(x, y, c); continue; }
      // Thin blades would drown in a full outline: `soft` keeps to their shadow side, and is lighter.
      const n = (soft ? [g.at(x - 1, y), g.at(x, y - 1)] : [g.at(x, y + 1), g.at(x + 1, y), g.at(x - 1, y), g.at(x, y - 1)]).find((k) => k > SHADE);
      const [m, q] = soft ? [0.42, 0.5] : [0.26, 0.34];
      o.set(x, y, n ? 0x1000000 | (Math.round(((n >> 16) & 255) * q + (soft ? 0 : 14)) << 16) | (Math.round(((n >> 8) & 255) * m + 6) << 8) | Math.round((n & 255) * q + 20) : c);
    }
  return o;
}

/** Cuts all frames to one common box and paints them, one colour after the other. */
function finish(grids: Grid[], ox: number, oy: number, crop = true): Plant {
  const [w, h] = [grids[0]!.w, grids[0]!.h];
  let [l, t, r, b] = crop ? [w, h, 0, 0] : [0, 0, w, h];
  if (crop) for (const g of grids) for (let i = 0; i < g.d.length; i++) if (g.d[i]) {
    const x = i % w;
    const y = (i - x) / w;
    if (x < l) l = x;
    if (x >= r) r = x + 1;
    if (y < t) t = y;
    if (y >= b) b = y + 1;
  }
  const frames = grids.map((g) => {
    const { canvas, ctx } = makeCanvas(r - l, b - t);
    const runs = new Map<number, number[]>();
    for (let y = t; y < b; y++)
      for (let x = l; x < r; ) {
        const c = g.d[y * w + x]!;
        let e = x + 1;
        while (e < r && g.d[y * w + e] === c) e++;
        if (c) { let k = runs.get(c); if (!k) runs.set(c, (k = [])); k.push(x - l, y - t, e - x); }
        x = e;
      }
    for (const [c, k] of runs) {
      ctx.fillStyle = c === SHADE ? 'rgba(28,18,56,0.3)' : `#${(c & 0xffffff).toString(16).padStart(6, '0')}`;
      for (let i = 0; i < k.length; i += 3) ctx.fillRect(k[i]!, k[i + 1]!, k[i + 2]!, 1);
    }
    return canvas;
  });
  return { frames, ox: ox - l, oy: Math.min(oy, b) - t };
}

/** How the five frames lean. */
const LEAN = [-1, -0.5, 0, 0.5, 1] as const;
/** Something small in the wind: rows shear more the higher they are. The foot stays where it is. */
function sway(g: Grid, ox: number, foot: number, amp: number, soft = false): Plant {
  let top = 0;
  while (top < foot && !g.d.subarray(top * g.w, (top + 1) * g.w).some((c) => c > SHADE)) top++;
  const tall = Math.max(1, foot - top);
  const frames = LEAN.map((k) => {
    const o = new Grid(g.w, g.h, g.wrap);
    g.onto(o, (y) => (y >= foot ? 0 : Math.round(k * amp * ((foot - y) / tall) ** 1.3)));
    return outlined(o, soft);
  });
  return finish(frames, ox, foot, !g.wrap);
}
const still = (g: Grid, ox: number, foot: number): Plant => finish([outlined(g)], ox, foot);

// ---- stamps ----

const clamp = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v));
/** What is darker than the darkest tone of a ramp: the inside of a crown. */
const DEEP = new Map<Ramp, string>([[R.leaf, '#0b2a30'], [R.leafCool, '#0a2834'], [R.grass, '#164438'], [R.autumn, '#451a34'], [R.blossom, '#481f54']]);
const tone = (ramp: Ramp, i: number): number => col(i < -0.5 ? (DEEP.get(ramp) ?? ramp[0]!) : ramp[Math.min(5, Math.round(i))]!);

type Art = readonly string[];
/** A leaf: digits are tones, 2 is the tone asked for. */
function leaf(g: Grid, x: number, y: number, a: Art, ramp: Ramp, t: number, flip = false): void {
  const w = a[0]!.length;
  x = Math.round(x - w / 2);
  y = Math.round(y - a.length / 2);
  for (let j = 0; j < a.length; j++) for (let i = 0; i < w; i++) {
    const k = a[j]!.charCodeAt(flip ? w - 1 - i : i) - 48;
    if (k >= 0) g.set(x + i, y + j, tone(ramp, t + k - 2));
  }
}
/** A drawing with its own fixed colours: 0-5 from the first ramp, A-F from the second, a-f from the third. Its top left corner is at (x, y). */
function art(g: Grid, x: number, y: number, a: Art, r1: Ramp, r2: Ramp = r1, r3: Ramp = r1, flip = false): void {
  const w = Math.max(...a.map((s) => s.length));
  for (let j = 0; j < a.length; j++) for (let i = 0; i < a[j]!.length; i++) {
    const k = a[j]!.charCodeAt(i);
    const c = k >= 97 ? r3[k - 97] : k >= 65 ? r2[k - 65] : k >= 48 ? r1[k - 48] : undefined;
    if (c) g.set(Math.round(x) + (flip ? w - 1 - i : i), Math.round(y) + j, col(c));
  }
}
function ellipse(g: Grid, c: number, x: number, y: number, rx: number, ry: number): void {
  for (let j = Math.ceil(-ry); j <= ry; j++) {
    const w = Math.round(rx * Math.sqrt(Math.max(0, 1 - (j / ry) ** 2)));
    for (let i = -w; i < w; i++) if (c !== SHADE || !g.at(Math.round(x) + i, Math.round(y) + j)) g.set(Math.round(x) + i, Math.round(y) + j, c);
  }
}
/** Soft smooth noise in one dimension. */
function wave(r: Rng, n: number): (x: number) => number {
  const v = Array.from({ length: n + 2 }, () => r() * 2 - 1);
  return (x) => {
    const i = clamp(Math.floor(x), 0, n);
    const f = clamp(x - i, 0, 1);
    return v[i]! + (v[i + 1]! - v[i]!) * f * f * (3 - 2 * f);
  };
}

/** Leaves by the way they point: down, down and left, left, up and left, up. The right-hand ones are mirrored. */
const BROAD: Art[] = [
  ['.122..', '134421', '134431', '.23420', '..320.', '...0..'],
  ['..1221', '.24431', '244320', '134310', '.2210.', '.00...'],
  ['..122.', '.24431', '344421', '233310', '.1100.'],
  ['.22...', '3442..', '244421', '.33431', '..2210', '...00.'],
  ['..3...', '.2431.', '.34421', '134420', '.13310', '..100.'],
];
const STAR: Art[] = [
  ['3.3.2.', '344420', '.34431', '234420', '..3210', '..20..'],
  ['..3.2.', '.34432', '344431', '.34420', '34321.', '.2.00.'],
  ['..3.2.', '.34432', '344431', '.33420', '..3210', '...0..'],
  ['34.3..', '34432.', '.34431', '344320', '..3210', '..2.0.'],
  ['..3...', '3.43.2', '344431', '.34420', '.33210', '..00..'],
];
const PETAL: Art[] = [
  ['.343.', '34542', '24431', '.3310', '..00.'],
  ['..342', '.3443', '34431', '24310', '.100.'],
  ['.343.', '34542', '34431', '.2200'],
  ['.42..', '34532', '34431', '.2320', '..00.'],
  ['.43..', '3453.', '34431', '.3310', '..00.'],
];

// ---- wood ----

type Joint = readonly [x: number, y: number, w: number];
/** A limb or a root: a round tapering bar, lit from the upper left, with streaks of bark along it. */
function limb(g: Grid, pts: readonly Joint[], ramp: Ramp, r: Rng, dim = 0): void {
  const phase = r() * 9;
  for (let k = 0; k + 1 < pts.length; k++) {
    const [x0, y0, w0] = pts[k]!;
    const [x1, y1, w1] = pts[k + 1]!;
    const [dx, dy] = [x1 - x0, y1 - y0];
    const L = Math.hypot(dx, dy) || 1;
    const m = Math.max(w0, w1) / 2 + 1;
    for (let y = Math.floor(Math.min(y0, y1) - m); y <= Math.max(y0, y1) + m; y++)
      for (let x = Math.floor(Math.min(x0, x1) - m); x <= Math.max(x0, x1) + m; x++) {
        const t = clamp(((x - x0) * dx + (y - y0) * dy) / (L * L), 0, 1);
        const [ex, ey] = [x - x0 - dx * t, y - y0 - dy * t];
        const h = (w0 + (w1 - w0) * t) / 2;
        const d = Math.hypot(ex, ey);
        if (d > h) continue;
        const side = ((ex * dy - ey * dx) / L / h) * (dy < 0 ? -1 : 1);
        const lit = -(ex * 0.75 + ey * 0.65) / Math.max(1, h);
        const streak = Math.sin((t * L) * 0.45 + side * 5 + phase + k * 2) > 0.55 ? -1 : 0;
        g.set(x, y, tone(ramp, clamp(Math.round(2.4 + lit * 1.7 + streak - dim), 0, 4)));
      }
  }
}
interface Bole { x: number; top: number; foot: number; w: number; /** How far the foot spreads. */ flare: number; lean?: number; ramp?: Ramp; knots?: readonly (readonly [number, number])[]; roots?: readonly (readonly [number, number])[]; /** How much of the top is in the shade of the crown. */ shade?: number }
/** The trunk: plates of bark, each with its lit and its dark side, on a round bole that spreads into roots. */
function bole(g: Grid, r: Rng, { x, top, foot, w, flare, lean = 0, ramp = R.bark, knots = [], roots = [], shade = 0.24 }: Bole): void {
  const n = foot - top;
  const wob = wave(r, 8);
  const edge = [wave(r, 12), wave(r, 12), wave(r, 12), wave(r, 12), wave(r, 12), wave(r, 12)];
  const breaks = Array.from({ length: 8 }, () => [r() * 12, 8 + r() * 6] as const);
  // Roots first: the bole stands on them.
  for (const [dx, len] of roots) limb(g, [[x + dx * 0.35, foot - 9, 6], [x + dx * 0.8, foot - 3, 5], [x + dx, foot + len, 2]], ramp, r, dx > 0 ? 0.6 : 0);
  for (let y = top; y < foot; y++) {
    const t = (y - top) / n;
    const c = x + lean * (1 - t) ** 1.6 + wob(t * 5) * 1.1;
    const h = w / 2 + flare * Math.exp(-(foot - y) / 5) + (1 - t) ** 3 * 1.5;
    for (let q = Math.ceil(c - h); q < c + h; q++) {
      const u = (q - c) / h;
      // Plates narrow towards the sides, as they do on something round.
      const a = Math.asin(clamp(u, -1, 1)) * 1.75 + 3;
      const i = Math.floor(a + edge[0]!(t * 5) * 0.4);
      const e = a + edge[clamp(i + 1, 0, 5)]!(t * 6) * 0.35;
      const f = e - Math.floor(e);
      const [o, s] = breaks[clamp(Math.floor(e), 0, 7)]!;
      const row = ((y + o + f * 2.2) % s) / s;
      let v = 3.7 - 2.4 * Math.abs(u + 0.4) ** 1.5 - (u > 0.55 ? 0.7 : 0);
      if (f < 0.24) v -= 2;
      else if (f < 0.45) v += 0.7;
      if (row < 1.2 / s) v -= 1.3;
      else if (row < 2.4 / s) v += 0.5;
      // Shade of the crown, and earth at the foot.
      if (t < shade) v -= (shade - t) * 7;
      if (y > foot - 3) v -= 0.6;
      g.set(q, y, tone(ramp, clamp(Math.round(v), 0, 5)));
    }
  }
  for (const [kx, ky] of knots) art(g, kx - 3, ky - 3, ['.0110.', '033210', '032010', '121001', '013321', '.0110.'], ramp);
}

// ---- crowns ----

type Lump = readonly [x: number, y: number, rx: number, ry: number];
interface Sprig { x: number; y: number; a: Art; flip: boolean; t: number; ramp: Ramp; n: number }
/**
 * A crown is a few boughs, each a mound of leaves that lie outwards from its top like shingles. Far boughs first:
 * the lit top of a near one stands out against the dark underside of the one behind it.
 */
function foliage(r: Rng, lumps: readonly Lump[], set: readonly Art[], ramp: (i: number, light: number) => Ramp, { step = 4.8, lift = 0 } = {}): Sprig[][] {
  const top = Math.min(...lumps.map(([, y, , b]) => y - b));
  const deep = Math.max(...lumps.map(([, y, , b]) => y + b)) - top;
  const left = Math.min(...lumps.map(([x, , a]) => x - a));
  const wide = Math.max(...lumps.map(([x, , a]) => x + a)) - left;
  return lumps.map(([lx, ly, a, b], n) => {
    const out: (Sprig & { d: number })[] = [];
    const [px, py] = [lx - a * 0.12, ly - b * 0.42];
    const spin = r();
    for (let j = -Math.ceil(b / step) - 1; j <= Math.ceil(b / step) + 1; j++)
      for (let i = -Math.ceil(a / step) - 1; i <= Math.ceil(a / step) + 1; i++) {
        const x = lx + (i + (j & 1) * 0.5 + spin * 0.4 + (r() - 0.5) * 0.7) * step;
        const y = ly + (j + spin * 0.5 + (r() - 0.5) * 0.7) * step * 0.92;
        const [nx, ny] = [(x - lx) / a, (y - ly) / b];
        const q = nx * nx + ny * ny;
        if (q > 1) continue;
        const light = -nx * 0.5 - ny * 0.95 + Math.sqrt(1 - q) * 0.3 - (ny > 0.45 ? 0.35 : 0);
        const all = (0.42 - (y - top) / deep) * 1.5 - ((x - left) / wide - 0.45) * 0.7;
        const ang = Math.atan2(y - py, x - px) + (r() - 0.5) * 0.7;
        // 0 down, 4 up, whichever side.
        const dir = clamp(Math.round(((Math.PI / 2 - Math.asin(Math.sin(ang))) / Math.PI) * 4), 0, 4);
        out.push({ x, y, n, a: set[dir]!, flip: Math.cos(ang) > 0, t: clamp(Math.round(1.75 + lift + light * 1.9 + all + (r() - 0.5) * 0.9), 0, 4), ramp: ramp(n, light), d: Math.hypot(x - px, (y - py) * 1.1) + r() * 2 });
      }
    return out.sort((p, q) => q.d - p.d);
  });
}
interface Tree {
  w: number; h: number; ox: number; foot: number;
  lumps: readonly Lump[]; crown: Sprig[][]; deep: number;
  wood: (g: Grid) => void;
  /** The wood is drawn after this many of the far boughs, and its tips are then covered with their leaves again. */
  limbAt?: number; tips?: readonly (readonly [number, number])[];
  /** How far the top goes in the wind. */
  amp?: number;
  /** Half the width of the shade at the foot. */
  shade?: number;
  under?: (g: Grid, k: number, by: (y: number) => number) => void;
  over?: (g: Grid, k: number, by: (y: number) => number) => void;
}
function tree({ w, h, ox, foot, lumps, crown, deep, wood, limbAt = 0, tips = [], amp = 3, shade = 17, under, over }: Tree): Plant {
  const trunk = new Grid(w, h);
  wood(trunk);
  const top = Math.min(...lumps.map(([, y, , b]) => y - b));
  const frames = LEAN.map((k, f) => {
    const g = new Grid(w, h);
    const by = (y: number): number => (y >= foot ? 0 : Math.round(k * amp * ((foot - y) / (foot - top)) ** 1.6));
    const put = (p: Sprig): void => {
      const s = by(lumps[p.n]![1]);
      // Clusters of leaves turn over one after the other as the gust goes through.
      const stir = k !== 0 && (Math.floor(p.x / 7) * 5 + Math.floor(p.y / 6) * 3 + p.n) % 5 === f ? 1 : 0;
      leaf(g, p.x + s + stir * Math.sign(k), p.y + stir, p.a, p.ramp, p.t, p.flip);
    };
    under?.(g, k, by);
    lumps.forEach(([x, y, a, b], n) => {
      if (n === limbAt) {
        trunk.onto(g, by);
        for (const c of crown.slice(0, n)) for (const p of c) if (tips.some(([tx, ty]) => Math.hypot(p.x - tx, p.y - ty) < 5)) put(p);
      }
      ellipse(g, deep, x + by(y), y + 0.5, a - 2.5, b - 2.5);
      crown[n]!.forEach(put);
    });
    if (limbAt >= lumps.length) trunk.onto(g, by);
    over?.(g, k, by);
    const o = outlined(g);
    ellipse(o, SHADE, ox + 2, foot, shade, shade > 10 ? 3 : 2);
    return o;
  });
  return finish(frames, ox, foot);
}

/** Four ways a crown can be built. Far boughs first; coordinates from the foot of the trunk, y up. */
const CROWNS: readonly (readonly Lump[])[] = [
  // Broad and round.
  [[1, 82, 15, 12], [-16, 76, 14, 12], [18, 75, 14, 12], [-28, 61, 11, 11], [30, 60, 10, 11], [2, 67, 18, 13], [-17, 57, 14, 11], [20, 55, 14, 11], [-29, 48, 9, 8], [30, 46, 8, 7], [2, 52, 13, 10]],
  // Tall, in storeys.
  [[-2, 90, 13, 11], [13, 80, 13, 11], [-15, 77, 14, 11], [2, 71, 17, 12], [24, 66, 11, 10], [-24, 62, 12, 10], [14, 57, 15, 11], [-9, 54, 15, 11], [-25, 48, 9, 8], [27, 50, 9, 8]],
  // Forked: a gap between two heads, with the limbs showing.
  [[-15, 83, 14, 12], [17, 76, 14, 12], [-28, 71, 10, 10], [30, 65, 9, 10], [-9, 68, 15, 12], [16, 60, 15, 11], [-24, 56, 13, 11], [30, 51, 9, 8], [-10, 50, 10, 8]],
  // Blown to one side.
  [[8, 85, 15, 11], [-9, 78, 14, 12], [25, 76, 12, 11], [10, 68, 18, 13], [-21, 66, 13, 11], [31, 62, 9, 10], [-10, 55, 14, 11], [21, 55, 14, 10], [-28, 52, 9, 8]],
];
function broad(kind: 'oak' | 'maple' | 'blossom', v: number, r: Rng): Plant {
  const [ox, foot] = [46, 104];
  const lumps = CROWNS[(v + (kind === 'maple' ? 1 : kind === 'blossom' ? 2 : 0)) % 4]!.map(([x, y, a, b]): Lump => [ox + x * 0.92 + (r() - 0.5) * 2, foot + 6 - y + (r() - 0.5) * 2, a * 0.94, b]);
  const main = { oak: v === 1 ? R.grass : R.leaf, maple: R.autumn, blossom: R.blossom }[kind];
  // No two boughs of an autumn tree have turned by the same amount.
  const ramps = { oak: [main], maple: [R.autumn, R.autumn, EMBER, AMBER], blossom: [R.blossom] }[kind];
  const own = lumps.map(() => ramps[Math.floor(r() * ramps.length)]!);
  const crown = foliage(r, lumps, { oak: BROAD, maple: STAR, blossom: PETAL }[kind], (i) => own[i]!, { lift: kind === 'maple' ? 0.3 : 0 });
  const ramp = kind === 'blossom' ? CHERRY : R.bark;
  const lean = [0, -3, 2, 4][v]!;
  return tree({
    w: 96, h: 112, ox, foot, lumps, crown, deep: tone(main, -1), limbAt: 5, tips: LIMBS.map(([dx, h]) => [ox + dx, foot - h] as const),
    wood: (g) => {
      const y = foot - 34;
      const w = [14, 12, 15, 13][v]! - (kind === 'blossom' ? 3 : 0);
      bole(g, r, { x: ox, top: y, foot, w, flare: 5, lean, ramp, knots: [[ox + [2, -2, 3, -2][v]!, foot - [15, 19, 13, 17][v]!]], roots: ROOTS[v]! });
      for (const [dx, h, q] of LIMBS) {
        const mid: Joint = [ox + lean + dx * 0.5, foot - h + 11, q - 1];
        limb(g, [[ox + lean, y + 5, w * 0.6], mid], ramp, r, 0.6);
        limb(g, [mid, [ox + dx, foot - h, 2]], ramp, r, 1.6);
      }
    },
  });
}
/** How far each root runs to the side, and down. */
const ROOTS = [[[-15, 1], [14, 0], [-6, 3], [7, 3]], [[-12, 2], [16, 1], [2, 3]], [[-17, 0], [12, 2], [-8, 3], [3, 4]], [[-13, 2], [17, 0], [8, 3]]] as const;
const EMBER: Ramp = ['#5c1c30', '#8c2830', '#bc3c2c', '#e05c30', '#f28c44', '#fcc070'];
const AMBER: Ramp = ['#74301c', '#a4501c', '#d07c20', '#eca42c', '#f8cc4c', '#fff094'];
const CHERRY: Ramp = ['#3c1a26', '#602a2a', '#8a4232', '#b0603e', '#d08a58', '#ecb884'];
/** Where the limbs end: to the side, up, and how thick. */
const LIMBS = [[-21, 54, 6], [20, 52, 6], [-10, 64, 6], [11, 66, 5]] as const;

/** Branches of a fir: a lit ridge, and needles hanging from it in ragged teeth. */
const NEEDLES: Art[] = [
  ['...343...', '..34432..', '.3443432.', '.2432332.', '24321321.', '2.210.210', '1..1..1.0', '...0..0..'],
  ['.......2344.', '....234443..', '..2344332432', '.34432432132', '2432.31.21.1', '.21..20.10.0', '.....0..0...'],
  ['.....23443', '..23444322', '.344324321', '2432132.21', '32.12.1..0', '1..0..0...'],
];
function pine(v: number, r: Rng): Plant {
  const [ox, foot] = [36, 106];
  const { tall, wide, tiers } = [{ tall: 96, wide: 27, tiers: 8 }, { tall: 100, wide: 22, tiers: 9 }, { tall: 86, wide: 30, tiers: 7 }, { tall: 92, wide: 25, tiers: 7 }][v]!;
  const skirt = 17;
  // Tiers of drooping branches, the lowest first, each overhung by the next.
  const paws: { x: number; y: number; a: Art; flip: boolean; t: number; k: number }[] = [];
  const floors = Array.from({ length: tiers }, (_, i) => {
    const t = i / (tiers - 1);
    const y = foot - skirt - 6 - t * (tall - skirt - 12);
    const half = (wide * (1 - t * 0.93) + (r() - 0.5) * 4) * (v === 2 && i % 2 ? 0.8 : 1);
    const lean = (r() - 0.5) * 3;
    return { y, half, lean, t };
  });
  floors.forEach(({ y, half, lean, t }, k) => {
    const n = Math.max(1, Math.round(half / 4));
    const row = Array.from({ length: n * 2 + 1 }, (_, i) => (i - n) / n).sort((a, b) => Math.abs(b) - Math.abs(a));
    for (const u of row) {
      const x = ox + lean * 0.4 + u * half * 0.86 + (r() - 0.5) * 2;
      const side = Math.abs(u) > 0.35;
      paws.push({ x, y: y + Math.abs(u) ** 1.6 * 4 + (r() - 0.5) * 3.4, a: NEEDLES[side ? 1 + (r() < 0.45 ? 1 : 0) : 0]!, flip: u > 0, t: clamp(Math.round(1.9 - u * 1.2 + (t - 0.4) * 1.3 + (r() - 0.5) * 1.7), 0, 4), k });
    }
  });
  const trunk = new Grid(76, 114);
  bole(trunk, r, { x: ox, top: foot - 24, foot, w: 9, flare: 3.5, roots: [[-10, 1], [10, 1], [2, 3]], knots: [], shade: 0.6 });
  const cones = v % 2 ? Array.from({ length: 9 }, () => paws[Math.floor(r() * paws.length * 0.8)]!) : [];
  const frames = LEAN.map((k, f) => {
    const g = new Grid(76, 114);
    const by = (y: number): number => (y >= foot ? 0 : Math.round(k * 3 * ((foot - y) / tall) ** 1.7));
    trunk.onto(g, by);
    let at = -1;
    for (const p of paws) {
      const s = by(p.y);
      if (p.k !== at) {
        const { y, half } = floors[(at = p.k)]!;
        // The dark between this tier and the one above.
        ellipse(g, tone(R.leafCool, -1), ox + s, y - 2, half * 0.8, 5);
      }
      leaf(g, p.x + s + (k && (p.k + Math.floor(p.x / 9)) % 3 === f % 3 ? Math.sign(k) : 0), p.y, p.a, R.leafCool, p.t, p.flip);
      if (cones.includes(p)) art(g, p.x + s - 1, p.y + 1, ['43', '32', '31', '.1'], R.wood);
    }
    const tip = foot - tall - 1;
    art(g, ox + by(tip) - 3, tip - 3, ['...4...', '...43..', '..3431.', '..4321.', '.343320', '.243210'], R.leafCool);
    const o = outlined(g);
    ellipse(o, SHADE, ox + 2, foot, 13, 3);
    return o;
  });
  return finish(frames, ox, foot);
}

const WILLOW: Ramp = ['#1a4a38', '#2e703a', '#528f36', '#80b43a', '#b2d64c', '#e2f088'];
DEEP.set(WILLOW, '#10323a');
const SLIP: Art[] = [
  ['.32', '342', '331', '320', '.1.'],
  ['..32', '.342', '3431', '320.', '10..'],
  ['..33', '.342', '3421', '210.'],
  ['.33.', '3432', '.332', '..10'],
  ['.3.', '343', '342', '.31', '.0.'],
];
/** Long hanging withes all round, parted in front so that the bole shows. */
function willow(v: number, r: Rng): Plant {
  const [ox, foot] = [46, 102];
  const base = ([
    [[2, 82, 18, 12], [-17, 74, 16, 12], [20, 73, 15, 12], [1, 68, 20, 12]],
    [[-6, 84, 16, 11], [12, 78, 16, 12], [-21, 70, 14, 12], [4, 67, 17, 11], [26, 66, 11, 10]],
    [[6, 81, 18, 13], [-14, 77, 15, 11], [24, 69, 13, 11], [-24, 66, 11, 10], [2, 67, 18, 11]],
    [[-3, 80, 20, 12], [-22, 70, 14, 12], [21, 70, 15, 12], [0, 67, 17, 11]],
  ] as const)[v]! as readonly Lump[];
  const lumps = base.map(([x, y, a, b]): Lump => [ox + x * 0.88, foot - y, a * 0.92, b]);
  const crown = foliage(r, lumps, SLIP, () => WILLOW, { step: 4, lift: 0.4 });
  const gap = [-2, 4, -6, 3][v]!;
  // The withes hang in tresses, each with a lit and a dark side, and night between them.
  const tresses = Array.from({ length: 13 }, (_, i) => {
    const front = i >= 5;
    const u = clamp((front ? ((i - 5) / 7) * 2 - 1 : ((i / 4) * 2 - 1) * 0.72) + (r() - 0.5) * 0.12, -1, 1);
    const x = ox + u * 28.5;
    const mid = Math.abs(x - ox - gap) < 9;
    const len = front ? (mid ? 17 + r() * 8 : 44 + r() * 14 - Math.abs(u) * 6) : 46 + r() * 8;
    return { x, u, front, len, top: foot - 76 + Math.abs(u) ** 2 * 15, wide: 4.4 + r() * 1.3, p: r() * 6, t: (front ? 2.5 : 0.8) - u * 0.7 + (r() - 0.5) * 0.7, seed: Array.from({ length: 12 }, () => r()) };
  }).sort((a, b) => Math.abs(b.u) - Math.abs(a.u));
  const hang = (g: Grid, k: number, by: (y: number) => number, front: boolean): void => {
    for (const w of tresses) {
      if (w.front !== front) continue;
      // The free end goes farthest, and a little late.
      const at = (q: number): number => w.x + w.u * 4 * q + by(w.top) + k * 3.6 * q ** 1.5 + (k ? Math.sin(w.p + q * 4) * 0.8 * q : 0);
      const half = (q: number): number => w.wide * (q > 0.5 ? 1 - ((q - 0.5) / 0.5) ** 2 * 0.7 : Math.min(1, 0.5 + q * 3));
      for (let j = 0; j < w.len * 0.93; j++) { const q = j / w.len; const m = Math.round(half(q)); g.rect(DEEP.get(WILLOW)!, Math.round(at(q)) - m, Math.round(w.top + j), m * 2 + 1, 1); if (w.front && m > 1) g.rect(WILLOW[q < 0.7 ? 1 : 0]!, Math.round(at(q)) - m + 1, Math.round(w.top + j), m * 2 - 2, 1); }
      // Each withe: long narrow leaves end to end, now on one side of the stem and now on the other.
      for (let i = 0; i < 5; i++) {
        const s = (i / 4) * 2 - 1;
        const long = w.len * (0.98 - s * s * 0.14 + (w.seed[i]! - 0.5) * 0.22);
        for (let j = long - w.seed[i + 5]! * 4, n = i; j > 0; j -= 4, n++) {
          const q = j / w.len;
          const t = clamp(Math.round(w.t + 0.7 - s * 1.25 - q * 1.2 + (j > long - 7 ? 0.7 : 0) + (w.seed[n % 12]! - 0.5) * 1.3), 0, 4);
          leaf(g, at(q) + s * half(q), w.top + j, ['..3', '.43', '.32', '32.', '2..'], WILLOW, t, s > 0.1);
        }
      }
    }
  };
  return tree({
    w: 96, h: 110, ox, foot, lumps, crown, deep: tone(WILLOW, -1), limbAt: 0, shade: 19,
    under: (g, k, by) => hang(g, k, by, false),
    over: (g, k, by) => hang(g, k, by, true),
    wood: (g) => {
      bole(g, r, { x: ox, top: foot - 50, foot, w: 13, flare: 5, lean: [3, -4, 5, -2][v]!, knots: [[ox + 1, foot - 16]], roots: ROOTS[v]!, shade: 0.45 });
      for (const dx of [-16, 15]) limb(g, [[ox, foot - 44, 8], [ox + dx, foot - 66, 3]], R.bark, r, 1);
    },
  });
}

/** A young tree tied to its stake. */
function sapling(v: number, r: Rng): Plant {
  const [ox, foot] = [20, 52];
  const lumps = (([[[1, 38, 8, 8], [-5, 30, 8, 7], [6, 28, 8, 7]], [[0, 40, 7, 8], [5, 32, 8, 7], [-4, 26, 8, 6]], [[-2, 38, 9, 7], [6, 32, 7, 7], [-5, 27, 7, 6]], [[2, 38, 8, 7], [-6, 32, 8, 7], [6, 28, 8, 7]]] as const)[v]! as readonly Lump[]).map(([x, y, a, b]): Lump => [ox + x, foot - y, a, b]);
  const ramp = [R.leaf, R.grass, R.autumn, R.blossom][v]!;
  return tree({
    w: 40, h: 58, ox, foot, lumps, crown: foliage(r, lumps, [BROAD, BROAD, STAR, PETAL][v]!, () => ramp), deep: tone(ramp, -1), limbAt: 1, amp: 2, shade: 7,
    wood: (g) => {
      for (let i = 0; i < 30; i++) art(g, ox + 5, foot - i, [i > 28 ? '45' : i % 9 === 4 ? '31' : '42'], R.plank);
      limb(g, [[ox, foot - 1, 4], [ox - 1, foot - 12, 3], [ox + 1, foot - 32, 2]], R.bark, r);
      art(g, ox - 2, foot - 13, ['fedcbbbb', '.dcba...'], R.cloth, R.cloth, R.cloth);
      art(g, ox - 4, foot - 2, ['..1..2..1', '.12321221', '012210110'], R.bark);
    },
  });
}

// ---- bushes ----

const VIOLET: Ramp = ['#38226a', '#5a3a9c', '#7e5cc8', '#a486e4', '#cbb2f6', '#ece0ff'];
const MOUNDS: readonly (readonly Lump[])[] = [
  [[-6, 15, 8, 7], [6, 14, 8, 7], [0, 8, 13, 8]],
  [[3, 17, 8, 7], [-7, 11, 8, 8], [8, 9, 7, 7], [0, 7, 11, 7]],
  [[0, 15, 11, 8], [-9, 8, 7, 7], [8, 8, 8, 7]],
  [[-4, 18, 8, 7], [6, 14, 7, 7], [-8, 9, 7, 7], [4, 8, 11, 8]],
];
const BERRY: Art = ['34.', '233', '.21'];
const BLOOM: Art = ['.454.', '45435', '34C44', '24432', '.321.'];
const ROSE: Art = ['..343..', '.34254.', '3425143', '3413342', '.432321', '..211..'];
function bush(kind: 'bush' | 'bush-berry' | 'bush-flower' | 'rosebush', v: number, r: Rng): Plant {
  const [ox, foot] = [20, 32];
  const lumps = MOUNDS[(v + (kind === 'bush' ? 0 : kind === 'bush-berry' ? 1 : 2)) % 4]!.map(([x, y, a, b]): Lump => [ox + x, foot - y, a, b]);
  const ramp = kind === 'bush' && v === 1 ? R.grass : kind === 'bush-berry' && v === 3 ? R.leafCool : R.leaf;
  const crown = foliage(r, lumps, BROAD, () => ramp, { lift: kind === 'rosebush' ? -0.4 : 0.1 });
  const petals = kind === 'rosebush' ? [R.red, R.blossom, R.gold, R.cloth][v]! : kind === 'bush-berry' ? [R.red, R.blue, R.red, R.gold][v]! : [R.blossom, R.cloth, R.blue, VIOLET][v]!;
  // Blooms sit apart from each other, on the side of the light more than under it.
  const spots: [number, number][] = [];
  const gap = kind === 'bush-berry' ? 4.6 : 6.2;
  for (let i = 0; i < 300 && spots.length < (kind === 'bush-berry' ? 13 : 9); i++) {
    const [x, y, a, b] = lumps[Math.floor(r() * lumps.length)]!;
    const [px, py] = [x + (r() - 0.5) * a * 1.6, y - b * 0.2 + (r() - 0.5) * b * 1.4];
    if (py < foot - 4 && spots.every(([sx, sy]) => Math.hypot(sx - px, (sy - py) * 1.15) > gap)) spots.push([px, py]);
  }
  spots.sort((a, b) => a[1] - b[1]);
  return tree({
    w: 40, h: 38, ox, foot, lumps, crown, deep: tone(ramp, -1), amp: 1.6, shade: 13,
    wood: (g) => { for (const dx of [-5, 0, 6]) limb(g, [[ox + dx * 0.6, foot - 8, 3], [ox + dx, foot, 2]], R.bark, r, 1); },
    over: kind === 'bush' ? undefined : (g, _, by) => {
      for (const [x, y] of spots) {
        const s = Math.round(x) + by(y);
        if (kind === 'bush-berry') art(g, s, y, BERRY, petals);
        else art(g, s - 2, y - 2, kind === 'rosebush' ? ROSE : BLOOM, petals, R.gold);
      }
    },
  });
}
/** Clipped once and shaggy since: a lit top, a darker face. Leaves on the seam are the same in every variant, so any two fit. */
function hedge(v: number, r: Rng): Plant {
  const g = new Grid(16, 26, true);
  const foot = 25;
  const seam = rngFor('flora', 'hedge', 'seam');
  for (let y = 7; y < foot; y++) for (let x = 0; x < 16; x++) g.set(x, y, tone(R.leaf, -1));
  const all: { x: number; y: number; t: number; a: Art; flip: boolean }[] = [];
  for (let j = 0; j < 7; j++) for (let i = 0; i < 4; i++) {
    const q = i === 0 ? seam : r;
    const x = i * 4 + (j & 1) * 2 + (q() - 0.5) * (i ? 1.8 : 1);
    const y = 6 + j * 2.8 + (q() - (j ? 0.5 : 0.8)) * (j ? 2 : 6);
    // Two swellings to a tile, so that the face is not flat.
    const bulge = Math.cos(((x - 5) / 8) * Math.PI * 2) * 0.55 + (j === 3 ? 0.5 : 0);
    const gone = i > 0 && j > 1 && q() < 0.14;
    const t = clamp(Math.round((y < 9 ? 3.5 : 2.7 - (y - 9) * 0.11) + bulge + (q() - 0.5) * 1.3), 0, 4);
    if (!gone) all.push({ x: i === 0 ? x - (j & 1) : clamp(x, 4, 12), y, t, a: BROAD[y < 7 ? 4 : Math.floor(q() * 3)]!, flip: q() < 0.5 });
  }
  all.sort((a, b) => b.y - a.y);
  for (const p of all) leaf(g, p.x, p.y, p.a, R.leaf, p.t, p.flip);
  for (let i = 0; i < 3 + (v % 2); i++) {
    const [x, y] = [2 + ((i * 5 + v * 3) % 11), 5 + ((i * 7 + v * 4) % 14)];
    art(g, x, y, ['.f.', 'fCe', '.d.'], R.cloth, R.gold, i % 2 ? R.blossom : R.cloth);
  }
  // Its foot is in the grass.
  for (let i = 0; i < 6; i++) { const x = 1 + i * 2.6; for (let k = 0; k < 3 + ((i * 5 + v) % 4); k++) g.set(Math.round(x), foot - 1 - k, tone(R.leaf, k > 2 ? 3 : 1 + (i % 2))); }
  return sway(g, 8, foot, 1);
}

// ---- grasses and flowers ----

/** One blade: broad at the foot, bending over at the tip, lighter as it rises. */
function blade(g: Grid, x: number, foot: number, h: number, bend: number, ramp: Ramp, t: number, wide = 2, turn = 2.6): void {
  for (let i = 0; i < h; i++) {
    const q = i / h;
    const X = Math.round(x + bend * q * q);
    const k = clamp(Math.round(t - turn * 0.54 + q * turn), 0, 5);
    g.set(X, foot - 1 - i, tone(ramp, k));
    if (wide > 1 && q < 0.68) g.set(X + 1, foot - 1 - i, tone(ramp, k - 1));
    if (wide > 2 && q < 0.45) g.set(X - 1, foot - 1 - i, tone(ramp, k + 1));
  }
}
/** A little fan of blades from one root. */
function spray(g: Grid, r: Rng, x: number, y: number, h: number, ramp: Ramp, t: number): void {
  y = Math.round(y);
  for (const a of [-2, 2, -1, 1, 0]) blade(g, x + a * 0.6, y, h - Math.abs(a) * 1.3 + r() * 2, a * (1.8 + r()) + (r() - 0.5) * 2, ramp, t - a * 0.25 + (a & 1 ? -0.4 : 0.4), 2, 4);
}
/** Clumps 16 apart grow into each other: the blades of one lean over the next. */
function tallgrass(v: number, r: Rng): Plant {
  const g = new Grid(36, 38);
  const [ox, foot] = [18, 34];
  for (let x = -8; x < 8; x++) g.rect(DEEP.get(R.leaf)!, ox + x, foot - 13 + Math.floor(r() * 3), 1, 11);
  // Four rows of fans, set like bricks, with the dark between them left open.
  for (let d = 0; d < 4; d++) for (let i = 0; i < 3; i++) {
    const x = ox - 6 + ((i * 2 + d) % 3) * 5.4 + (d & 1) * 2 + (r() - 0.5) * 2;
    spray(g, r, x, foot - 11 + d * 3.7 + Math.round((r() - 0.5) * 2), 10 + r() * 3 - (d === 3 ? 2 : 0), R.leaf, (i === 1 ? 2.9 : 2.2) + (r() - 0.5) * 0.8);
  }
  for (let i = 0; i < [2, 5, 4, 3][v]!; i++) {
    const [x, y] = [ox - 7 + ((i * 6 + v * 4) % 15), foot - 4 - ((i * 5 + v * 3) % 16)];
    if (v === 3) { for (let k = 0; k < 8; k++) g.set(x, y - k, tone(R.grass, 3)); art(g, x - 1, y - 14, ['..5', '.45', '454', '343', '34.', '.3.'], R.sand); }
    else art(g, x - 1, y - 1, i % 2 ? ['55', '43'] : ['.5.', '543', '.3.'], v === 1 ? R.blossom : R.cloth);
  }
  return sway(g, ox, foot, 2.4, true);
}
function tuft(v: number, r: Rng): Plant {
  const g = new Grid(28, 22);
  const n = [9, 6, 11, 8][v]!;
  for (let i = 0; i < n; i++) {
    const u = (i / (n - 1)) * 2 - 1;
    blade(g, 14 + u * 4, 19 - Math.round((1 - Math.abs(u)) * r() * 3), 6 + (1 - Math.abs(u)) * 5 + r() * 3, u * 5 + (r() - 0.5) * 2, v === 2 ? R.leaf : R.grass, 2.4 + (r() - 0.5) * 1.6 - u * 0.4, 2);
  }
  if (v === 3) for (const [x, y] of [[9, 9], [17, 7]] as const) art(g, x, y, ['.5.', '5C4', '.4.'], R.cloth, R.gold);
  ellipse(g, SHADE, 15, 19, 7, 1.6);
  return sway(g, 14, 19, 1.5, true);
}
function clover(v: number, r: Rng): Plant {
  const g = new Grid(28, 20);
  const [ox, foot] = [14, 17];
  const at = Array.from({ length: 11 }, () => [ox + (r() - 0.5) * 18, foot - 2 - r() * 7] as const).sort((a, b) => a[1] - b[1]);
  at.forEach(([x, y], i) => leaf(g, x, y, i % 2 ? ['.33.33.', '3443443', '.32.43.', '..3431.', '..1321.', '...10..'] : ['.33.', '3443', '2332', '.21.'], v === 1 ? R.leafCool : R.leaf, 2 + (i % 3 === 0 ? 1 : 0)));
  for (let i = 0; i < [3, 4, 0, 3][v]!; i++) art(g, ox - 8 + i * 5, foot - 13 + ((i * 5) % 7), ['.55.', '5454', '4343', '.32.'], [R.cloth, R.blossom, R.cloth, VIOLET][v]!);
  ellipse(g, SHADE, ox + 1, foot, 10, 2);
  return sway(g, ox, foot, 1);
}
/** Fronds that arch to the left from a root at their lower right: a bright rib with leaflets hanging off it like the teeth of a comb. */
const FROND: Art[] = [
  ['.......3..3....', '.....3.3.33.3..', '...3.34444433..', '..344432324443.', '.343.2.32.2.443', '34.2.2.2..2.244', '3..2.1.1..2..34', '2..1...1..1..34', '1............24', '..............3'],
  ['...33.3....', '..34443.3..', '.343.2443..', '34.2.2.443.', '3..2.32.443', '2..1.2..244', '1....1.2.34', '.......2.34', '.......1.24', '........224', '.........24', '.........23', '.........13'],
  ['....3.3.33..', '..3.34444433', '.34443232344', '343.2.2.2.24', '3.2.1.2.1..3', '2.1...1.....'],
];
function fern(v: number): Plant {
  const g = new Grid(48, 38);
  const [ox, foot] = [24, 33];
  const ramp = [R.leaf, R.leaf, R.leafCool, R.grass][v]!;
  // Which frond, how far its root is moved, how bright, and whether it is turned over. Back ones first.
  const list = ([
    [[1, -1, -4, 1, 0], [1, 2, -3, 1, 1], [0, -1, -3, 2, 0], [0, 1, -2, 1, 1], [2, -1, 0, 3, 0], [2, 2, 0, 2, 1]],
    [[1, 3, -5, 1, 1], [0, 0, -4, 1, 1], [1, 0, -1, 2, 0], [2, 1, 0, 2, 1], [2, -3, 1, 3, 0]],
    [[1, 0, -6, 1, 0], [1, 3, -5, 1, 1], [0, -1, -5, 1, 0], [0, 2, -5, 1, 1], [0, 0, -1, 2, 0], [0, 1, 0, 2, 1], [2, 2, 1, 3, 0]],
    [[1, -2, -3, 1, 0], [0, 1, -3, 1, 1], [1, 2, 0, 2, 1], [2, -1, 0, 3, 0]],
  ] as const)[v]!;
  for (const [k, dx, dy, t, flip] of list) {
    const a = FROND[k]!;
    const [w, h] = [a[0]!.length, a.length];
    const [x, y] = [ox + dx + (flip ? w / 2 : 1 - w / 2), foot + dy - h / 2];
    // Its own shadow first: that keeps it apart from what is behind.
    leaf(g, x, y + 1, a, ramp, -9, flip === 1);
    leaf(g, x, y, a, ramp, t, flip === 1);
  }
  for (let y = foot - 4; y < foot; y++) for (let x = ox - 2; x < ox + 4; x++) if (!g.at(x, y)) g.set(x, y, tone(ramp, -1));
  ellipse(g, SHADE, ox + 1, foot, 10, 2.4);
  return sway(g, ox, foot, 1.6, true);
}
function reeds(v: number, r: Rng): Plant {
  const g = new Grid(40, 48);
  const [ox, foot] = [20, 44];
  for (let i = 0; i < 15; i++) blade(g, ox + (r() - 0.5) * 14, foot - Math.floor(r() * 4), 18 + r() * 16, (r() - 0.5) * 16, i % 3 ? R.leafCool : R.leaf, 1.4 + (i / 15) * 1.6, 2);
  for (let i = 0; i < [3, 2, 4, 3][v]!; i++) {
    const x = ox - 7 + ((i * 5 + v * 2) % 15);
    const h = 27 + ((i * 7 + v * 5) % 11);
    g.rect(R.leaf[3], x, foot - h, 1, h - 3);
    art(g, x - 1, foot - h - 6, ['.2', '.3', '431', '432', '431', '432', '431', '321', '.1.'], R.wood);
  }
  for (let i = 0; i < 6; i++) blade(g, ox - 8 + i * 3 + r(), foot, 8 + r() * 8, (r() - 0.5) * 9, R.leaf, 2.4, 2);
  return sway(g, ox, foot, 3);
}

const BLOOMS: Record<'red' | 'white' | 'blue', { a: Art[]; ramp: Ramp }> = {
  red: { a: [['.343.', '34543', '331a3', '23322', '.211.'], ['3.4.3', '34442', '34332', '23321', '.221.']], ramp: R.red },
  white: { a: [['.5.5.', '55C54', '5CDC5', '45B43', '.4.3.'], ['.55.', '5CD4', '4BC3', '.43.']], ramp: R.cloth },
  blue: { a: [['4.5.4', '.434.', '53134', '.343.', '3.3.2'], ['.44.', '45C3', '3432', '.32.']], ramp: R.blue },
};
const SPOTS: readonly (readonly (readonly [number, number])[])[] = [
  [[-2, 14], [5, 12], [-7, 10], [1, 9], [8, 7], [-4, 6]],
  [[3, 15], [-4, 12], [7, 10], [0, 8], [-8, 7]],
  [[-6, 13], [1, 13], [7, 13], [-2, 9], [5, 8], [-8, 7], [1, 5]],
  [[-3, 15], [4, 10], [-7, 9], [0, 7]],
];
function flowers(kind: 'red' | 'white' | 'blue' | 'mix', v: number, r: Rng): Plant {
  const g = new Grid(32, 28);
  const [ox, foot] = [16, 25];
  const spots = SPOTS[(v + ['red', 'white', 'blue', 'mix'].indexOf(kind)) % 4]!.map(([x, h]) => [x, h + 3] as const);
  for (const [x, h] of spots) for (let i = 2; i < h; i++) g.set(Math.round(ox + x * (0.35 + (0.65 * i) / h)), foot - i, tone(R.leaf, 1 + (i > h / 2 ? 1 : 0)));
  // Narrow leaves round the foot, pointing out, and a few broad ones between.
  for (let i = 0; i < 11; i++) { const u = ((i * 4) % 11) / 5 - 1; blade(g, ox + u * 4, foot - Math.floor((1 - Math.abs(u)) * 2 * r()), 6 + r() * 5, u * 8 + (r() - 0.5) * 3, i % 4 ? R.leaf : R.leafCool, 2.4 - u * 0.4 + (r() - 0.5) * 1.6, 2); }
  for (let i = v & 1; i < 3; i++) leaf(g, ox + [-7, 7, -3, 4][i]! + (r() - 0.5) * 2, foot - [4, 4, 3, 2][i]!, BROAD[1]!, R.leaf, 2 + (i & 1), i % 2 === 1);
  spots.forEach(([x, h], i) => {
    const b = BLOOMS[kind === 'mix' ? (['red', 'white', 'blue'] as const)[(i + v) % 3]! : kind];
    const a = b.a[i % 3 === 2 ? 1 : 0]!;
    const ramp = kind === 'mix' && i % 4 === 3 ? R.gold : kind === 'red' && v === 2 && i % 2 ? R.blossom : b.ramp;
    art(g, ox + x - 2, foot - h - 2, a, ramp, R.gold, R.night);
  });
  ellipse(g, SHADE, ox + 1, foot, 10, 2);
  return sway(g, ox, foot, 1.5);
}
function sunflower(v: number, r: Rng): Plant {
  const g = new Grid(44, 54);
  const [ox, foot] = [22, 50];
  const heads = ([[[0, 36, 8]], [[-5, 38, 7.5], [7, 26, 6.5]], [[2, 38, 8.5]], [[4, 35, 7.5], [-8, 25, 6], [10, 19, 5]]] as const)[v]!;
  for (const [x, h, q] of [...heads].reverse()) {
    limb(g, [[ox, foot, 3], [ox + x * 0.3, foot - h * 0.5, 3], [ox + x, foot - h, 2]], R.leaf, r);
    for (const [k, side] of [[0.3, -1], [0.45, 1], [0.66, -1]] as const) if (h > 24) leaf(g, ox + x * k * k + side * 6, foot - h * k + 1, ['...333..', '.3344432', '34433331', '43322210', '.22110..', '..0.....'], R.leaf, side < 0 ? 2 : 1, side > 0);
    // Two rings of petals round a disc of seeds.
    for (let y = -9; y <= 9; y++) for (let X = -9; X <= 9; X++) {
      const d = Math.hypot(X, y * 1.1);
      const a = Math.atan2(y, X);
      const p = Math.abs(Math.cos(a * 5 + 0.4));
      const len = q * (0.78 + 0.32 * p);
      if (d > len) continue;
      const lit = (-X - y * 1.2) / q;
      g.set(ox + x + X, foot - h + y, d < q * 0.46 ? tone(R.wood, clamp(Math.round(1.6 + lit * 1.6 + ((X + y) & 1 ? 0.5 : -0.4)), 0, 4)) : tone(R.gold, clamp(Math.round(2.6 + lit * 0.8 + (p > 0.75 ? 1 : p < 0.35 ? -1.2 : 0) - (d < q * 0.6 ? 0.8 : 0)), 1, 5)));
    }
  }
  leaf(g, ox - 5, foot - 3, BROAD[1]!, R.leaf, 2);
  leaf(g, ox + 5, foot - 3, BROAD[1]!, R.leaf, 2, true);
  ellipse(g, SHADE, ox + 1, foot, 7, 2);
  return sway(g, ox, foot, 2.6);
}
function lavender(v: number, r: Rng): Plant {
  const g = new Grid(36, 34);
  const [ox, foot] = [18, 30];
  const n = [11, 9, 12, 10][v]!;
  for (let i = 0; i < 17; i++) { const u = ((i * 7) % 17) / 8 - 1; blade(g, ox + u * 5, foot - Math.floor(r() * 4), 6 + r() * 6, u * 9, R.leafCool, i % 3 === 0 ? 3.6 : i % 3 === 1 ? 2.4 : 1.2, i % 3 === 0 ? 1 : 2); }
  for (let i = 0; i < n; i++) {
    const u = (((i * 7) % n) / (n - 1)) * 2 - 1;
    const h = 14 + (1 - Math.abs(u)) * 4 + (i % 3) * 3 + r() * 2;
    const x = (q: number): number => Math.round(ox + u * 4 + u * 10 * q * q);
    for (let k = 3; k < h; k++) g.set(x(k / h), foot - k, tone(R.leafCool, (i % 3) + (k > h / 2 ? 2 : k > 6 ? 1 : 0)));
    const m = 7 + Math.round(r() * 2);
    for (let k = 0; k < m; k++) {
      const X = x((h - k) / h);
      const Y = Math.round(foot - h + k);
      const t = clamp(Math.round(3.6 - k * 0.22 - u * 0.7 + (k % 2 ? 0 : 0.8)), 1, 5);
      g.set(X, Y, tone(VIOLET, t));
      if (k > 0 && k < m - 1) { g.set(X - 1, Y, tone(VIOLET, k % 2 ? t + 1 : t - 1)); g.set(X + 1, Y, tone(VIOLET, k % 2 ? t - 2 : t - 1)); }
    }
  }
  ellipse(g, SHADE, ox + 1, foot, 10, 2.4);
  return sway(g, ox, foot, 2);
}

// ---- the kitchen garden ----

/** One wrapper leaf: a frilled light edge, a pale rib. */
const WRAP: Art[] = [
  ['...3434..', '.343323..', '34332332.', '433444432', '332223321', '.3322210.', '..2110...'],
  ['..34343..', '.4323234.', '343242331', '332343221', '.3224221.', '..22210..'],
];
const HEARTED: Art = ['...2332...', '.23455432.', '2355443432', '3454345432', '4543454332', '3434543321', '2343443321', '.23233210.', '...1221...'];
const PALE: Ramp = ['#1c5c4c', '#2f8258', '#58ac5e', '#90cc70', '#c4e692', '#eefac4'];
const PURPLE: Ramp = ['#381848', '#5a2468', '#823c8c', '#ac5cae', '#d08cc8', '#f0c4e4'];
function cabbage(v: number, r: Rng): Plant {
  const g = new Grid(32, 28);
  const [ox, foot] = [16, 23];
  const outer = v === 3 ? PURPLE : v === 1 ? R.leaf : R.leafCool;
  const k = v === 2 ? 0.8 : 1;
  // Wrapper leaves all round, the back ones first, then the heart.
  for (const [x, y, t] of [[-3.5, -13, 2], [4, -13, 1], [-7, -9, 3], [7.5, -9, 1], [-5.5, -4.5, 2], [6, -4, 1], [0, -3, 2]] as const) leaf(g, ox + x * k + (r() - 0.5), foot + y * k, WRAP[x === 0 ? 1 : 0]!, outer, t, x > 0);
  art(g, ox - 5, foot - 14 * k, HEARTED, v === 3 ? R.blossom : PALE, undefined, undefined, v === 1);
  ellipse(g, SHADE, ox + 1, foot, 11, 2);
  return sway(g, ox, foot, 1);
}
function carrot(v: number, r: Rng): Plant {
  const g = new Grid(34, 34);
  const [ox, foot] = [17, 29];
  const carrots = [[[0, 0]], [[-4, 0], [4, 1]], [[1, 0]], [[-3, 1], [4, 0]]][v]!;
  for (const [cx, cy] of carrots) {
    const n = carrots.length > 1 ? 5 : 8;
    for (let i = 0; i < n; i++) {
      const u = (((i * 3) % n) / (n - 1)) * 2 - 1;
      const h = 11 + (1 - Math.abs(u)) * 5 + r() * 3;
      for (let k = 0; k < h; k++) {
        const q = k / h;
        const x = Math.round(ox + cx! + u * 9 * q ** 1.4);
        const y = foot + cy! - 4 - k + Math.round(Math.abs(u) * q * q * 5);
        const t = clamp(Math.round(1.7 + q * 2 - u * 0.6 + (i & 1 ? 0 : -1)), 0, 5);
        g.set(x, y, tone(R.leaf, t));
        // Feathery: twigs on both sides, every other pixel.
        if (q > 0.3 && k % 2) { const w = q > 0.85 ? 1 : 2; for (let j = 1; j <= w; j++) { g.set(x - j, y - j + 1, tone(R.leaf, t + 1)); g.set(x + j, y - j + 1, tone(R.leaf, t - (j > 1 ? 0 : 1))); } }
      }
    }
    art(g, ox + cx! - 3, foot + cy! - 5, ['..110..', '.34321.', '3443321', '2332210', '.12110.'], ['#7a2420', '#b0401e', '#e0641e', '#f48a30', '#fcb45c', '#ffdc98']);
  }
  art(g, ox - 10, foot - 1, ['.12..2.23.1.23..2.1', '1222321223212232121.', '..111..1111..111.1..'], R.soil);
  return sway(g, ox, foot - 1, 1.6, true);
}
const TOMATO: Art = ['..A.A.', '.3CB2.', '345321', '344321', '233210', '.1210.'];
function tomato(v: number, r: Rng): Plant {
  const g = new Grid(34, 46);
  const [ox, foot] = [17, 42];
  const h = [31, 28, 33, 30][v]!;
  for (let i = 0; i < h; i++) g.rect(R.plank[i % 11 === 5 ? 1 : 3]!, ox, foot - i), g.rect(R.plank[1]!, ox + 1, foot - i);
  g.rect(R.plank[5]!, ox, foot - h, 2, 1);
  limb(g, [[ox - 3, foot - 1, 2], [ox + 2, foot - 12, 2], [ox - 1, foot - h + 6, 1.5]], R.leaf, r);
  const n = 9;
  for (let i = 0; i < n; i++) {
    const side = i & 1 ? 1 : -1;
    leaf(g, ox + 0.5 + side * (5.5 - i * 0.22 + r() * 1.5), foot - 4 - i * ((h - 9) / n) + (r() - 0.5) * 2, i % 3 === 1 ? TRI : VINE, v === 2 ? R.grass : R.leaf, clamp(Math.round(1.2 + i * 0.14 - side * 0.5 + r() * 0.8), 0, 3), side > 0);
  }
  leaf(g, ox, foot - h + 6, TRI, R.leaf, 3);
  const at = [[-7, 9], [3, 7], [-4, 16], [4, 15], [-1, 22]] as const;
  at.forEach(([x, y], i) => art(g, ox + x + ((v * i) % 3) - 1, foot - y - ((v + i) % 3), TOMATO, (v + i) % 5 === 4 ? R.gold : (v + i) % 5 === 3 ? ['#7a2420', '#b0401e', '#e0641e', '#f48a30', '#fcb45c', '#ffdc98'] : R.red, R.leaf));
  art(g, ox - 8, foot - 1, ['..12.23.2.12.1..', '1223212232123211', '.11..111..111.1.'], R.soil);
  return sway(g, ox, foot - 1, 1.4);
}
const POD: Art = ['..AA.', '.A44A', 'A454A', 'A543A', 'A454A', 'A543A', 'A444A', 'A343A', '.A34A', '..A3A', '...A.'];
const VINE: Art = ['.22..22.', '34433443', '34444332', '.3443321', '..33321.', '...321..', '....1...'];
const TRI: Art = ['..3..', '.343.', '34431', '.4431', '33210', '..1..'];
function beans(v: number, r: Rng): Plant {
  const g = new Grid(38, 52);
  const [ox, foot] = [19, 48];
  const tip = foot - 40;
  // Two poles crossed and tied, or one alone.
  if (v % 2 === 0) limb(g, [[ox + 6, foot, 2], [ox - 2, tip, 2]], R.wood, r, 0.8);
  limb(g, [[ox - (v % 2 ? 0 : 6), foot, 2.4], [ox + (v % 2 ? 0 : 2), tip, 2]], R.wood, r);
  if (v % 2 === 0) art(g, ox - 2, tip + 4, ['edcd', 'dcbc'], R.cloth, R.cloth, R.cloth);
  const n = 10;
  for (let i = 0; i < n; i++) {
    const q = i / (n - 1);
    const y = foot - 3 - q * 34;
    const x = ox + 0.5 + Math.sin(i * 1.9 + v) * (8.5 - q * 4);
    leaf(g, x, y, i % 3 === 2 ? TRI : VINE, i % 4 === 3 ? R.leafCool : R.leaf, clamp(Math.round(1.7 + q - Math.sin(i * 1.9 + v) * 0.6 + r() * 0.7), 1, 3), x > ox);
  }
  for (let i = 0; i < 4; i++) { const [x, y] = [ox + [-9, 3, -6, 2][i]!, foot - [17, 21, 31, 34][i]! + ((v * 3 + i) % 4)]; art(g, x, y, POD, v === 3 ? VIOLET : R.grass, R.leaf, R.leaf, i % 2 === 1); }
  for (let i = 0; i < 3; i++) art(g, ox - 5 + ((i * 5 + v) % 11), foot - 14 - ((i * 9 + v * 4) % 22), ['45', '34'], v === 1 ? R.cloth : R.red);
  art(g, ox - 9, foot - 1, ['..12.23.2.12.2.1..', '122321223212321221', '.11..111..111.111.'], R.soil);
  return sway(g, ox, foot - 1, 1.6);
}
/** A long leaf that rises from the stalk, arches and hangs. */
function strap(g: Grid, x: number, y: number, dx: number, up: number, t: number, ramp: Ramp): void {
  const n = Math.round(Math.abs(dx) * 2.2 + 4);
  for (let i = 0; i <= n; i++) {
    const q = i / n;
    const X = Math.round(x + dx * q);
    const Y = Math.round(y - up * Math.sin(q * 2.6) * 1.2 + q * q * 3);
    const w = q < 0.7 ? 3 : q < 0.9 ? 2 : 1;
    for (let k = 0; k < w; k++) g.set(X, Y + k, tone(ramp, clamp(t + 1 - k + (q > 0.35 && q < 0.6 && k === 0 ? 1 : 0), 0, 5)));
  }
}
const COB: Art = ['..DC..', '.DC4..', '.4543.', 'a5454b', 'a4543b', 'ab454b', 'bc543b', 'dcb4cb', '.dccb.', '..cb..'];
function corn(v: number, r: Rng): Plant {
  const g = new Grid(44, 60);
  const [ox, foot] = [22, 55];
  const h = [41, 37, 43, 39][v]!;
  for (let i = 0; i < h; i++) for (let k = 0; k < (i > h * 0.7 ? 2 : 3); k++) g.set(ox - 1 + k, foot - i, tone(R.leaf, i % 9 === 0 ? 1 : 4 - k));
  const list = [[-12, 0.18, 7], [12, 0.28, 8], [-13, 0.42, 9], [12, 0.55, 9], [-10, 0.68, 9], [9, 0.78, 8], [-6, 0.86, 7]] as const;
  list.forEach(([dx, q, up], i) => strap(g, ox, foot - h * q, (v & 1 ? -dx : dx) + (r() - 0.5) * 3, up, (i % 3 === 1 ? 1 : 2) + (q > 0.6 ? 1 : 0), i % 3 === 2 ? R.grass : R.leaf));
  // The tassel.
  for (const [dx, k] of [[-3, 5], [0, 7], [3, 5], [-1, 6], [2, 7]] as const) for (let i = 0; i < k; i++) g.set(ox + Math.round((dx * i) / k), foot - h + 1 - i, tone(R.gold, i % 2 ? 4 : 2));
  art(g, ox + (v & 1 ? -6 : 1), foot - 21, COB, R.gold, R.red, R.leaf, v % 2 === 1);
  if (v !== 1) art(g, ox + (v & 1 ? 1 : -6), foot - 29, COB, R.gold, R.wood, R.leaf, v % 2 === 0);
  art(g, ox - 8, foot - 1, ['..12.23.2.12.1..', '1223212232123211', '.11..111..111.1.'], R.soil);
  return sway(g, ox, foot - 1, 2.4);
}
const ORANGE: Ramp = ['#7a2420', '#ac3c1c', '#dc6420', '#f48c30', '#fcb454', '#ffe09c'];
function gourd(g: Grid, x: number, foot: number, a: number, b: number, ramp: Ramp): void {
  for (let j = -b; j <= b; j++) {
    const w = a * Math.sqrt(Math.max(0, 1 - (Math.abs(j) / (b + 0.4)) ** 2.3));
    for (let i = Math.ceil(-w); i <= w; i++) {
      // Ribs crowd together towards the sides.
      const rib = (Math.asin(clamp(i / (w || 1), -1, 1)) / Math.PI) * 5 + 2.5;
      const f = rib - Math.floor(rib);
      const lit = -(i / a) * 1.1 - (j / b) * 1.25;
      const v = 2.5 + lit * 1.2 + (f < 0.22 || f > 0.9 ? -1.3 : f < 0.5 ? 0.7 : 0);
      g.set(x + i, foot - b - 1 + j, tone(ramp, clamp(Math.round(v), 0, 5)));
    }
  }
  art(g, x - 2, foot - b * 2 - 4, ['.34.', '.32.', '4321', '3210'], R.leafCool);
}
const PAD: Art = ['..23.32..', '.2443443.', '234434432', '344343321', '.3343321.', '..23210..', '....1....'];
function pumpkin(v: number, r: Rng): Plant {
  const g = new Grid(42, 32);
  const [ox, foot] = [21, 27];
  leaf(g, ox - 9, foot - 9, PAD, R.leaf, 2);
  leaf(g, ox + 10, foot - 11, PAD, R.leaf, 1, true);
  if (v === 0) gourd(g, ox, foot, 9, 7, ORANGE);
  else if (v === 1) { gourd(g, ox + 5, foot - 3, 6, 5, ORANGE); gourd(g, ox - 4, foot, 7, 6, ORANGE); }
  else if (v === 2) gourd(g, ox + 1, foot, 10, 8, ORANGE);
  else { gourd(g, ox + 4, foot - 2, 7, 6, ORANGE); gourd(g, ox - 6, foot, 5, 4, R.gold); }
  leaf(g, ox + 10, foot - 3, PAD, R.leaf, 2, true);
  leaf(g, ox - 11, foot - 2, BROAD[1]!, R.leaf, 3);
  // A tendril feeling its way.
  for (const [x, y] of [[-14, -4], [-15, -5], [-16, -5], [-17, -4], [-17, -3], [-16, -2], [14, -8], [15, -9], [16, -9], [17, -8]] as const) g.set(ox + x, foot + y, tone(R.grass, 4));
  if (r() < 0.6) art(g, ox + 5, foot - 15, ['.4.4.', '45354', '.434.'], R.gold);
  ellipse(g, SHADE, ox + 2, foot, 13, 2.4);
  return still(g, ox, foot);
}

// ---- dead wood and stones ----

const MOSS: Ramp = R.leaf;
function rings(g: Grid, x: number, y: number, a: number, b: number, r: Rng): void {
  const w = wave(r, 12);
  for (let j = -b; j <= b; j++) for (let i = -a; i <= a; i++) {
    const q = Math.hypot(i / a, j / b);
    if (q > 1.02) continue;
    const t = Math.atan2(j, i) / Math.PI + 1;
    const k = (q * a * 0.62 + w(t * 5) * 0.35) % 2;
    const crack = Math.abs(t - 0.32) < 0.035 / (q + 0.1) && q > 0.25;
    g.set(x + i, y + j, tone(R.plank, crack ? 0 : q > 0.88 ? 5 - (i + j > 0 ? 1 : 0) : q < 0.16 ? 1 : k < 0.8 ? 2 : i + j * 2 < 0 ? 4 : 3));
  }
}
function stump(v: number, r: Rng): Plant {
  const g = new Grid(48, 38);
  const [ox, foot] = [24, 33];
  const a = [11, 9, 12, 10][v]!;
  bole(g, r, { x: ox, top: foot - 15, foot, w: a * 2 + 1, flare: 2.5, shade: 0, roots: ([[[-17, 1], [16, 0], [-7, 4], [6, 3]], [[-14, 2], [15, 1], [1, 4]], [[-18, 0], [17, 2], [-9, 4], [9, 4]], [[-15, 1], [14, 2], [-4, 4], [8, 2]]] as const)[v]! });
  ellipse(g, tone(R.bark, 0), ox, foot - 14, a + 1, 6);
  rings(g, ox, foot - 16, a, 5, r);
  if (v === 1 || v === 3) {
    // Moss runs over the rim, and grass has come up beside it.
    for (let i = 0; i < 12; i++) leaf(g, ox + a * 0.35 + r() * a * 0.7, foot - 13 + r() * 8 - (i < 4 ? 3 : 0), ['.33', '343', '221'], MOSS, 2 + (i % 2));
    for (let i = 0; i < 5; i++) blade(g, ox - a - 3 + i * 1.4, foot + 2, 6 + r() * 5, (i - 3) * 1.4, R.leaf, 2.4);
  }
  if (v === 2) { art(g, ox - a + 1, foot - 9, SHELF, R.plank); art(g, ox - a + 4, foot - 5, SHELF, R.plank); }
  ellipse(g, SHADE, ox + 2, foot + 1, 18, 3);
  return still(g, ox, foot);
}
const SHELF: Art = ['.4554.', '345443', '.1111.'];
function log(v: number, r: Rng): Plant {
  const g = new Grid(56, 34);
  const [ox, foot] = [28, 29];
  const half = [19, 17, 21, 18][v]!;
  const b = v === 2 ? 6 : 7;
  const cy = foot - b;
  const [w1, w2, w3] = [wave(r, 10), wave(r, 10), wave(r, 14)];
  limb(g, [[ox + 4, cy - 3, 5], [ox + 8, cy - b - 4, 3]], R.bark, r);
  for (let x = -half; x <= half; x++) {
    const h = b + w1((x + half) / 5) * 0.8;
    for (let y = -Math.round(h); y <= h; y++) {
      const u = y / h;
      const e = Math.asin(clamp(u, -1, 1)) * 1.7 + 3 + w2((x + half) / 6) * 0.3 + w3((x + half) / 3) * 0.12;
      const f = e - Math.floor(e);
      const at = (x + Math.floor(e) * 7 + 60) % 13;
      let t = 3.5 - 1.7 * (u + 0.45) - (u > 0.6 ? 0.6 : 0);
      if (f < 0.25) t -= 1.7; else if (f < 0.5) t += 0.6;
      if (at === 0) t -= 1.4; else if (at === 1) t += 0.5;
      // The end bulges round.
      if (x > half - 2 && Math.abs(u) > 0.8) continue;
      g.set(ox + x, cy + y, tone(R.bark, clamp(Math.round(t), 0, 5)));
    }
  }
  ellipse(g, tone(R.bark, 1), ox - half, cy, 5, b);
  rings(g, ox - half, cy, 4, b - 1, r);
  // Moss along the top, hanging down in tongues.
  const m = wave(r, 12);
  for (let x = -half + 5; x < half - 1; x++) {
    const d = 3 + m((x + half) / 3.4) * 4 + (v === 1 ? 1 : 0);
    for (let y = 0; y < d; y++) g.set(ox + x, cy - b - 1 + y + Math.round(Math.abs(w1((x + half) / 5)) * 0.6), tone(MOSS, clamp(Math.round(4 - y * 0.75 + ((x * 3 + y * 5) % 4 === 0 ? 1 : (x + y * 2) % 5 === 0 ? -1 : 0)), 0, 5)));
  }
  if (v % 2 === 0) { art(g, ox - 4, cy + 1, SHELF, R.plank); art(g, ox + 1, cy + 4, SHELF, R.plank); }
  else art(g, ox + 9, foot - 7, SHROOM[1]!, R.red, R.cloth, R.cloth);
  for (let i = 0; i < 8; i++) blade(g, ox - half + 3 + i * (half / 4) + r() * 2, foot + 1, 4 + r() * 4, (r() - 0.5) * 5, R.leaf, 2.2);
  ellipse(g, SHADE, ox + 2, foot, half + 3, 3);
  return still(g, ox, foot);
}
/** A stone cut by flat planes: the lowest plane over each pixel is its face, and its slope says how much sun it gets. */
function stone(g: Grid, r: Rng, x: number, foot: number, a: number, b: number, n: number, ramp: Ramp = R.stone): void {
  const planes: { nx: number; ny: number; c: number; t: number }[] = [];
  for (let i = 0; i < n; i++) {
    const t = (i / n) * Math.PI * 2 + (r() - 0.5) * 0.7;
    for (const [steep, c] of [[1, 0.98 + r() * 0.14], [0.52, 0.86 + r() * 0.12]] as const) {
      if (steep < 1 && r() < 0.25) continue;
      planes.push({ nx: Math.cos(t) * steep, ny: Math.sin(t) * steep, c, t: 2.3 - Math.cos(t) * steep * 1.5 - Math.sin(t) * steep * 1.9 + (steep < 1 ? 0.9 : 0) + (r() - 0.5) * 0.7 });
    }
  }
  planes.push({ nx: -0.08, ny: 0.1, c: 0.72, t: 4 });
  const cy = foot - b;
  const face = (px: number, py: number): { i: number; z: number } => {
    let [i, z] = [0, 9];
    planes.forEach((p, k) => { const h = p.c - (p.nx * (px - x)) / a - (p.ny * (py - cy)) / b; if (h < z) { z = h; i = k; } });
    return { i, z: planes[i]!.nx ** 2 + planes[i]!.ny ** 2 > 0.8 ? z : Math.max(0, z) };
  };
  for (let py = cy - b - 2; py < foot; py++) for (let px = x - a - 2; px <= x + a + 2; px++) {
    const f = face(px, py);
    if (f.z < 0) continue;
    const p = planes[f.i]!;
    let t = p.t;
    // An edge catches the light from above and leaves a dark line below.
    const up = face(px - 1, py - 1);
    const down = face(px + 1, py + 1);
    if (up.z >= 0 && up.i !== f.i && planes[up.i]!.t > p.t) t -= 0.35;
    if (down.z >= 0 && down.i !== f.i && planes[down.i]!.t < p.t) t += 0.9;
    // Pitted in small clusters, sparse and never in rows.
    const s = Math.sin(px * 12.9 + py * 4.1 + a) * 43758.5;
    if (s - Math.floor(s) < 0.05) t -= 1;
    if (py >= foot - 2) t -= 1;
    g.set(px, py, tone(ramp, clamp(Math.round(t), 0, 5)));
  }
}
function crack(g: Grid, ramp: Ramp, pts: readonly (readonly [number, number])[]): void {
  for (const [x, y] of pts) if (g.at(x, y) > SHADE) { g.set(x, y, tone(ramp, 0)); if (g.at(x + 1, y + 1) > SHADE) g.set(x + 1, y + 1, tone(ramp, 4)); }
}
function rock(v: number, r: Rng): Plant {
  const g = new Grid(30, 26);
  const [ox, foot] = [15, 22];
  if (v === 1) stone(g, r, ox + 5, foot - 2, 5, 5, 6);
  stone(g, r, ox - (v === 1 ? 2 : 0), foot, [8, 7, 9, 6][v]!, [6, 6, 5, 8][v]!, 7, v === 2 ? R.sand : R.stone);
  if (v === 3) stone(g, r, ox + 6, foot + 1, 4, 3, 6);
  if (v !== 2) for (let i = 0; i < 5; i++) blade(g, ox - 8 + i * 1.4, foot + 1, 3 + r() * 4, -2 + r() * 3, R.leaf, 2.4, 1);
  ellipse(g, SHADE, ox + 2, foot, 10, 2);
  return still(g, ox, foot);
}
function boulder(v: number, r: Rng): Plant {
  const g = new Grid(52, 44);
  const [ox, foot] = [26, 39];
  const [a, b] = ([[15, 12], [13, 14], [17, 11], [14, 12]] as const)[v]!;
  if (v === 1) stone(g, r, ox + 11, foot - 1, 7, 6, 7);
  if (v === 2) stone(g, r, ox - 13, foot - 1, 6, 7, 7);
  stone(g, r, ox, foot, a, b, 9);
  if (v === 3) stone(g, r, ox - 11, foot + 1, 6, 5, 7);
  crack(g, R.stone, ([[[2, -20], [3, -19], [3, -18], [4, -17], [5, -16], [5, -15], [6, -14]], [[-3, -22], [-3, -21], [-2, -20], [-2, -19], [-1, -18]], [[-4, -14], [-3, -13], [-3, -12], [-2, -11], [0, -10], [1, -10]], [[4, -12], [5, -11], [5, -10], [6, -9]]] as const)[v]!.map(([x, y]) => [ox + x, foot + y] as const));
  // Moss where the rain stays, lichen where it does not.
  const m = wave(r, 10);
  if (v !== 1) for (let x = -a; x <= a; x++) {
    let y = foot - b * 2 - 4;
    while (y < foot && g.at(ox + x, y) <= SHADE) y++;
    const d = 2 + m((x + a) / 3.5) * 4;
    if (x < a * 0.5) for (let k = 0; k < d; k++) g.set(ox + x, y + k, tone(MOSS, clamp(Math.round(4.2 - k * 0.9 + ((x * 3 + k * 5) % 4 === 0 ? 1 : 0)), 0, 5)));
  }
  for (let i = 0; i < 3; i++) art(g, ox - 6 + i * 6 + r() * 2, foot - 6 - r() * 5, ['.4', '44'], R.gold);
  for (let i = 0; i < 9; i++) blade(g, ox - a + 1 + i * (a / 4.4) + r(), foot + 1, 4 + r() * 5, (r() - 0.5) * 6, R.leaf, 2.2);
  ellipse(g, SHADE, ox + 3, foot, a + 4, 3);
  return still(g, ox, foot);
}
const PEBBLE: Art[] = [['.45.', '4543', '3321'], ['.454.', '34432', '.221.'], ['.4.', '431'], ['44', '32'], ['.45.', '34431', '.221']];
function pebbles(v: number, r: Rng): Plant {
  const g = new Grid(28, 18);
  const at = Array.from({ length: [7, 5, 9, 6][v]! }, (_, i) => [4 + ((i * 7 + v * 3) % 19) + r() * 2, 3 + ((i * 5 + v) % 9) + r()] as const).sort((a, b) => a[1] - b[1]);
  at.forEach(([x, y], i) => { const a = PEBBLE[(i + v) % 5]!; ellipse(g, SHADE, Math.round(x) + 3, Math.round(y) + a.length, a[0]!.length / 2 + 0.5, 1); art(g, x, y, a, i % 3 === 2 ? R.sand : i % 4 === 1 ? R.marble : R.stone); });
  return still(g, 14, 15);
}
const SHROOM: Art[] = [
  ['...2334...', '..2F44332.', '.244433F21', '24F3433221', '233342F321', '.01111110.', '...EDC....', '...FEC....', '...EDB....', '..FEEDC...'],
  ['..234..', '.2F432.', '244F321', '233232F', '.01110.', '..EDC..', '..FEC..', '.EEDCB.'],
  ['.343.', '34F32', '23321', '.EC..', '.FD..'],
];
const TAN: Ramp = ['#5c3020', '#8a4c2c', '#b87440', '#dca060', '#f4c888', '#ffe8b8'];
function mushroom(v: number, r: Rng): Plant {
  const g = new Grid(30, 24);
  const [ox, foot] = [15, 20];
  const caps = [R.red, TAN, R.red, VIOLET][v]!;
  const big = v === 1 ? SHROOM[1]! : SHROOM[0]!;
  art(g, ox - [7, 1, 3, 8][v]!, foot - big.length, big, caps, R.cloth);
  art(g, ox + [2, -8, 5, 1][v]!, foot + 1 - SHROOM[1]!.length, SHROOM[1]!, caps, R.cloth, R.cloth, true);
  art(g, ox + [-9, 6, -7, 7][v]!, foot + 1 - 5, SHROOM[2]!, caps, R.cloth);
  for (const x of [-9, -7, 0, 7, 9]) blade(g, ox + x + r(), foot + 1, 3 + r() * 4, x * 0.3, R.leaf, 2.5);
  ellipse(g, SHADE, ox + 1, foot, 10, 2);
  return still(g, ox, foot);
}
function fallen(v: number, r: Rng): Plant {
  const g = new Grid(36, 24);
  const at = Array.from({ length: [11, 8, 14, 10][v]! }, () => [18 + (r() + r() - 1) * 14, 12 + (r() + r() - 1) * 8] as const).sort((a, b) => a[1] - b[1]);
  at.forEach(([x, y], i) => {
    const ramp = [[AMBER, EMBER, R.autumn], [R.autumn, AMBER, R.wood], [EMBER, R.autumn, AMBER], [R.blossom, R.blossom, R.leaf]][v]![i % 3]!;
    const a = v === 3 ? ['.34', '343', '.2.'] : i % 3 === 2 ? BROAD[i % 5]! : STAR[i % 5]!;
    ellipse(g, SHADE, x + 1, y + a.length / 2, a[0]!.length / 2, 1);
    leaf(g, x, y, a, ramp, 2 + (i % 2), i % 2 === 1);
  });
  return finish([outlined(g, true)], 18, 19);
}
function lilypad(v: number): Plant {
  const g = new Grid(44, 28);
  const pads = ([[[20, 15, 12, 6, 0.5]], [[15, 14, 10, 5, 2.4], [31, 18, 7, 4, 0.6]], [[22, 15, 13, 7, 3.6]], [[13, 17, 8, 4, 0.4], [27, 12, 10, 5, 2.7], [31, 20, 5, 3, 1]]] as const)[v]!;
  for (const [x, y, a, b, cut] of pads) {
    ellipse(g, SHADE, x + 1, y + 2, a + 1, b + 1);
    for (let j = -b; j <= b; j++) for (let i = -a; i <= a; i++) {
      const [ex, ey] = [i / (a + 0.3), j / (b + 0.3)];
      const q = Math.hypot(ex, ey);
      const t = Math.atan2(ey, ex);
      const away = Math.abs(Math.atan2(Math.sin(t - cut), Math.cos(t - cut)));
      if (q > 1 || (away < 0.26 && q > 0.12)) continue;
      const vein = Math.abs(Math.sin((t - cut) * 4)) < 0.16 / (q + 0.12) && q < 0.86;
      g.set(x + i, y + j, tone(R.leaf, q > 0.87 ? (ex + ey < 0 ? 5 : 1) : vein ? 4 : ex + ey * 1.3 < -0.35 ? 3 : ex + ey > 0.7 ? 1 : 2));
    }
  }
  const LOTUS: Art = ['.....4.....', '..3.454.3..', '..44454442.', '.34354534432', '344543454322', '.3344B344321', '..22333321..', '....111.....'];
  if (v !== 1) art(g, [15, 0, 13, 21][v]!, [5, 0, 5, 3][v]!, LOTUS, v === 2 ? R.cloth : R.blossom, ['#a4601e', '#fcdc6c']);
  else art(g, 10, 8, ['..4..', '.343.', '34442', '.321.'], R.blossom);
  return still(g, 20, 22);
}
const HEART: Art[] = [['.3.3.', '34343', '34432', '.3321', '..1..'], ['3.3..', '3443.', '.3432', '.2321', '...10'], ['.33', '343', '231', '.1.']];
/** Ivy for a wall: 16 by 32, foot at the bottom. The first goes on for ever, the others climb, hang or flower. */
function ivy(v: number, r: Rng): Plant {
  const has = [(): number => 1, (y: number) => (y - 4) / 20, (y: number) => (30 - y) / 20, (): number => 0.85][v]!;
  const vines = [4, 8, 12].map((x) => ({ x, w: wave(r, 8) }));
  const at: { x: number; y: number; t: number; a: Art; flip: boolean; p: number }[] = [];
  const stem = (y: number, k: (typeof vines)[number]): number => Math.round(k.x + k.w(y / 6) * 2.5);
  for (let y = 0; y < 32; y += 2.6) for (const k of vines) if (r() < has(y) * 0.95) at.push({ x: clamp(stem(y, k) + (r() - 0.5) * 6, 3, 13), y: y + r() * 2, t: clamp(Math.round(2.4 - (y / 32) * 0.9 - (k.x - 8) * 0.05 + (r() - 0.5) * 2), 0, 4), a: HEART[Math.floor(r() * 3)]!, flip: r() < 0.5, p: Math.floor(r() * 5) });
  at.sort((a, b) => b.y - a.y);
  const frames = LEAN.map((k, f) => {
    const o = new Grid(16, 32);
    for (const w of vines) for (let y = 0; y < 32; y++) if (has(y) > 0.1) o.set(stem(y, w), y, tone(R.bark, y % 5 === 0 ? 3 : 1));
    for (const p of at) leaf(o, p.x + (k && p.p === f ? Math.sign(k) : 0), p.y + (k && p.p === (f + 1) % 5 ? 1 : 0), p.a, R.leaf, p.t, p.flip);
    if (v === 3) for (let i = 0; i < 5; i++) art(o, 1 + ((i * 7) % 12), 3 + i * 6, ['.55.', '5C54', '4543', '.32.'], VIOLET, R.gold);
    return outlined(o);
  });
  return finish(frames, 8, 32, false);
}

const PAINT: Record<FloraKind, (v: number, r: Rng) => Plant> = {
  oak: (v, r) => broad('oak', v, r), maple: (v, r) => broad('maple', v, r), blossom: (v, r) => broad('blossom', v, r), pine, willow, sapling,
  bush: (v, r) => bush('bush', v, r), 'bush-berry': (v, r) => bush('bush-berry', v, r), 'bush-flower': (v, r) => bush('bush-flower', v, r), rosebush: (v, r) => bush('rosebush', v, r), hedge,
  tallgrass, tuft, clover, fern, reeds, lilypad, sunflower, lavender,
  'flowers-red': (v, r) => flowers('red', v, r), 'flowers-white': (v, r) => flowers('white', v, r), 'flowers-blue': (v, r) => flowers('blue', v, r), 'flowers-mix': (v, r) => flowers('mix', v, r),
  cabbage, carrot, tomato, beans, corn, pumpkin,
  stump, log, rock, boulder, pebbles, mushroom, leaves: fallen, ivy,
};
