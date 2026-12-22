/** Everything made by hand that stands in the street: the story's objects, what decrees leave behind, and clutter. */
import { rngFor } from '../../engine/rng';
import { makeCanvas, type Ctx } from '../engine/screen';
import type { ObjKind } from '../world/maps';
import { px, sprite, whiten } from './paint';
import { R, type Ramp } from './palette';

/** Clutter placed by world/decor.ts. */
export const CLUTTER = ['barrel', 'barrel-open', 'pot', 'pot-flower', 'planter', 'fence', 'fence-post', 'handcart', 'barrow', 'sacks', 'bucket', 'bin', 'mailbox', 'woodpile', 'bollard', 'bicycle', 'cafe-table', 'cafe-chair', 'parasol', 'beehive', 'statue', 'hay', 'ladder', 'rope', 'anchor', 'rowboat', 'nets', 'cat', 'cat-black', 'dog', 'chicken', 'pigeon', 'rug', 'tools', 'milk', 'puddle', 'manhole', 'signboard', 'cellar-door', 'steps', 'trough', 'scarecrow', 'brazier', 'cabbage-crate', 'apple-crate', 'fish-crate', 'cable-reel', 'pallet', 'oil-drum', 'gravestone', 'cannon', 'cannonballs', 'weapon-rack', 'target', 'tent', 'wagon-wheel', 'lantern', 'bunting', 'newspapers'] as const;
export type Clutter = (typeof CLUTTER)[number];
export const isClutter = (k: string): k is Clutter => (CLUTTER as readonly string[]).includes(k);

const OW = 104;
const OH = 72;
/** Objects are drawn standing on (4, 68) as their bottom left corner: the lowest row of a thing is 67. */
type Art = (c: Ctx) => void;

// ---- Materials. Each lights its own pieces, so a plank, a stone or a leaf is always a thing with a lit side. ----

/** Repeatable noise: a value in [0, 1) for any pair of whole numbers. */
function noise(key: string): (a: number, b?: number) => number {
  const r = rngFor('prop', key);
  const t = Array.from({ length: 509 }, r);
  return (a, b = 0) => t[(((a * 71 + b * 163 + ((a * b) & 15) * 37) % 509) + 509) % 509]!;
}
/** A tone of the ramp for every pixel of a box; null leaves a hole. */
function field(c: Ctx, k: Ramp, x: number, y: number, w: number, h: number, f: (i: number, j: number) => number | null): void {
  for (let j = 0; j < h; j++) {
    let from = 0;
    let was: number | null = null;
    for (let i = 0; i <= w; i++) {
      const t = i < w ? f(i, j) : null;
      const n = t === null ? null : Math.max(0, Math.min(5, Math.round(t)));
      if (n === was) continue;
      if (was !== null) px(c, k[was]!, x + from, y + j, i - from, 1);
      from = i;
      was = n;
    }
  }
}
/** Pixels placed by hand: every letter is a tone of one of the ramps, '.' is nothing. `under` is a dark edge that lifts it off what lies behind. */
function dots(c: Ctx, x: number, y: number, legend: Record<string, Ramp>, rows: string, under?: string): void {
  const l = new Map<string, string>();
  for (const [keys, k] of Object.entries(legend)) [...keys].forEach((ch, i) => l.set(ch, k[i]!));
  const lines = rows.trim().split('\n').map((row) => row.trim());
  if (under) lines.forEach((row, j) => { for (const m of row.matchAll(/[^.]+/g)) { px(c, under, x + m.index - 1, y + j, m[0].length + 2, 1); px(c, under, x + m.index, y + j - 1, m[0].length, 3); } });
  lines.forEach((row, j) => [...row].forEach((ch, i) => { const k = l.get(ch); if (k) px(c, k, x + i, y + j); }));
}
/** Tone across something round, `u` from -1 (left) to 1: brightest left of the middle, turning away to the right. */
const turn = (u: number): number => 4.3 - 1.5 * (u + 0.35) ** 2;

interface Boards { /** Boards stand upright. */ v?: boolean; /** Width of a board. */ b?: number; t?: number; key?: string; /** Extra tone along the wall, for what is round or in shade. */ dt?: (i: number, j: number) => number | null; nails?: boolean }
/** Boards with a lit edge, a dark seam, running grain and a knot here and there. */
function boards(c: Ctx, k: Ramp, x: number, y: number, w: number, h: number, { v = false, b = 5, t = 3, key = '', dt, nails = false }: Boards = {}): void {
  const n = noise(`boards${key}${x},${y},${w},${h}`);
  const [L, A] = v ? [h, w] : [w, h];
  field(c, k, x, y, w, h, (i, j) => {
    const d = dt ? dt(i, j) : 0;
    if (d === null) return null;
    const [l, a] = v ? [j, i] : [i, j];
    const at = Math.floor(a / b);
    const e = a - at * b;
    const last = Math.min(b, A - at * b) - 1;
    let q = t + (n(at, 3) - 0.5) * 0.9;
    // Grain runs with the board in broken streaks, a different one on every line.
    const g = n(Math.floor((l + n(a, 9) * 17) / (4 + (a % 3) * 2)), a);
    if (g > 0.8) q += 1;
    else if (g < 0.24) q -= 1;
    const kl = Math.floor(n(at, 5) * L * 1.5) + 3;
    const [kd, ka] = [l - kl, e - (last >> 1)];
    if (last >= 3 && kl < L - 3) {
      if (Math.abs(kd) <= 1 && ka === 0) q = kd === 0 ? 0.6 : 1.4;
      else if (Math.abs(kd) <= 2 && Math.abs(ka) <= 1) q = ka < 0 ? t + 1 : t - 1;
    }
    if (e === 0) q = n(l >> 2, a) > 0.2 ? t + 1.2 : t + 0.3;
    if (e === last && last > 0) q = t - 2;
    if (l === 0) q += 0.6;
    if (l === L - 1) q -= 0.8;
    if (nails && last >= 3 && e === (last >> 1) && (l === 1 || l === L - 2)) q = 0;
    return q + d;
  });
}
type Lay = (i: number, j: number) => [u: number, v: number, dt: number] | null;
const flat: Lay = (i, j) => [i, j, 0];
/**
 * Stones laid in courses, every one with its own colour, lit on its upper left and dark along the joint. `lay` bends the
 * wall; here and there a stone comes from another quarry (`alt`).
 */
function stones(c: Ctx, k: Ramp, x: number, y: number, w: number, h: number, rh: number, cw: number, key: string, lay: Lay = flat, t = 3, alt: Ramp = k === R.stone || k === R.marble ? R.sand : k === R.sand ? R.marble : R.plank): void {
  const n = noise(`stones${key}`);
  const [W, H] = [w + 2, h + 3];
  const ids = new Int32Array(W * H).fill(-1);
  for (let j = 0; j < H; j++)
    for (let i = 0; i < W; i++) {
      const p = lay(i - 1, j - 1);
      if (!p) continue;
      const row = Math.floor(p[1] / rh);
      const u = p[0] + 400 + (row & 1) * cw * 0.5 + n(row, 7) * cw * 0.4;
      let col = Math.floor(u / cw + (n(Math.floor(u / cw), row) - 0.5) * 0.3);
      if (n(col, row + 31) > 0.82) col--;
      ids[j * W + i] = (row + 9) * 1000 + col;
    }
  const id = (i: number, j: number): number => ids[(j + 1) * W + i + 1]!;
  for (const [ramp, other] of [[k, false], [alt, true]] as const)
    field(c, ramp, x, y, w, h, (i, j) => {
      const me = id(i, j);
      if (me < 0 || n(me, 17) > 0.8 !== other) return null;
      const [r, d] = [id(i + 1, j), id(i, j + 1)];
      const base = t + lay(i, j)![2];
      if ((r !== me && r >= 0) || (d !== me && d >= 0)) return base - 2.1;
      const [l, u] = [id(i - 1, j), id(i, j - 1)];
      // A corner knocked off makes it a stone and not a brick.
      if (l !== me && u !== me && n(me, 2) > 0.45) return base - 1.6;
      let q = base + (n(me) - 0.5) * 1.3;
      if (u !== me) q += 1.1;
      else if (l !== me) q += 0.7;
      else if (id(i, j + 2) !== me) q -= 0.6;
      return n(i >> 1, j) > 0.9 ? q - 0.9 : q;
    });
}
/** The front half of a round wall standing on an ellipse. (cx, cy) is the middle of its top. */
const round = (rx: number, ry: number, h: number): Lay => (i, j) => {
  const u = (i + 0.5 - rx) / rx;
  const v = j - Math.round(ry * Math.sqrt(1 - u * u));
  return Math.abs(u) > 1 || v < 0 || v >= h ? null : [Math.asin(u) * rx, v, turn(u) - 3.7 - (v > h - 3 ? 0.6 : 0)];
};
/** The top of a round wall: a ring of stones. */
function rim(c: Ctx, k: Ramp, cx: number, cy: number, rx: number, ry: number, inx: number, iny: number, count: number, key: string, t = 4): void {
  const n = noise(`rim${key}`);
  const id = (x: number, y: number): number => Math.floor(((Math.atan2(y / ry, x / rx) + Math.PI) / (Math.PI * 2)) * count);
  field(c, k, cx - rx, cy - ry, rx * 2, ry * 2 + 1, (i, j) => {
    const [x, y] = [i + 0.5 - rx, j - ry];
    if ((x / rx) ** 2 + (y / (ry + 0.3)) ** 2 > 1 || (x / inx) ** 2 + (y / iny) ** 2 < 1) return null;
    const me = id(x, y);
    if (id(x + 1, y) !== me && Math.abs(y) > ry * 0.35) return t - 2;
    if (id(x, y + 1) !== me && Math.abs(y) <= ry * 0.6) return t - 1.6;
    const q = t + (n(me) - 0.5) * 1.3 - (x / rx) * 0.4;
    return (x / (rx - 1.2)) ** 2 + (y / (ry - 1)) ** 2 > 1 ? q + (y < 0 ? 0.8 : -0.9) : q;
  });
}
/** Overlapping roof tiles with rounded ends. `inside` trims the slope. */
function tiles(c: Ctx, k: Ramp, x: number, y: number, w: number, h: number, tw: number, th: number, key: string, inside: (i: number, j: number) => boolean = () => true): void {
  const n = noise(`tiles${key}`);
  field(c, k, x, y, w, h, (i, j) => {
    if (!inside(i, j)) return null;
    const row = Math.floor(j / th);
    const u = i + (row & 1) * (tw >> 1);
    const [col, e, f] = [Math.floor(u / tw), u % tw, j % th];
    const q = 2.9 + (n(col, row) - 0.5) * 1.7 - (i / w) * 0.5;
    if (f === 0) return 0.6;
    if (e === tw - 1) return 1;
    if (f === th - 1) return e === 0 || e === tw - 2 ? 0.8 : q + 1.2;
    return f === 1 ? q - 0.8 : e === 0 ? q + 0.9 : q;
  });
}
/** A round thing lit from the upper left, a little lumpy. */
function ball(c: Ctx, k: Ramp, cx: number, cy: number, rx: number, ry: number, key = 'b', t = 3): void {
  const n = noise(`ball${key}`);
  field(c, k, cx - rx, cy - ry, rx * 2 + 1, ry * 2 + 1, (i, j) => {
    const [u, v] = [(i - rx) / (rx + 0.4), (j - ry) / (ry + 0.4)];
    if (u * u + v * v > 1) return null;
    return t + 0.7 - (u * 1.1 + v * 1.5) - (u * u + v * v) * 0.9 + (n(i >> 1, j) - 0.5) * 0.5;
  });
}
const LEAVES = [[[0, 0], [1, 0], [1, 1], [2, 1]], [[1, 0], [0, 1], [1, 1]], [[0, 1], [1, 0], [2, 0]], [[0, 0], [0, 1], [1, 1]], [[1, 0], [0, 1], [1, 1], [2, 1], [1, 2]]] as const;
/** A cushion of separate leaves, laid from the dark inside out to the lit upper left. */
function leaves(c: Ctx, k: Ramp, cx: number, cy: number, rx: number, ry: number, key: string, dense = 1): void {
  const r = rngFor('leaves', key);
  const count = Math.round(rx * ry * 1.5 * dense);
  for (let i = 0; i < count; i++) {
    const depth = i / count;
    const a = r() * 6.283;
    const d = Math.sqrt(r()) * (1 - depth * 0.12);
    const [u, v] = [Math.cos(a) * d, Math.sin(a) * d];
    const lit = depth < 0.35 ? 0.6 + r() * 0.8 : 2.6 - u * 1.1 - v * 1.7 + (r() - 0.5) * 1.2;
    const t = Math.max(0, Math.min(4, Math.round(lit)));
    const [x, y] = [Math.round(cx + u * rx) - 1, Math.round(cy + v * ry) - 1];
    LEAVES[Math.floor(r() * LEAVES.length)]!.forEach(([p, q], m) => px(c, k[Math.min(5, t + (m === 0 ? 1 : 0))]!, x + p, y + q));
  }
}
/** One open flower, three pixels across. */
function bloom(c: Ctx, k: Ramp, x: number, y: number, eye: string = R.gold[4]): void {
  px(c, k[2]!, x, y + 1, 3, 1);
  px(c, k[2]!, x + 1, y + 2);
  px(c, k[4]!, x + 1, y);
  px(c, k[3]!, x, y + 1);
  px(c, eye, x + 1, y + 1);
}
const PETALS: Ramp[] = [R.red, R.blossom, R.gold, R.cloth, R.blue];
/** Flowers strewn over a cushion of leaves, no two in one spot. */
function blooms(c: Ctx, cx: number, cy: number, rx: number, ry: number, count: number, key: string, kinds: Ramp[] = PETALS): void {
  const r = rngFor('blooms', key);
  const at: Array<[number, number]> = [];
  for (let i = 0; i < count * 6 && at.length < count; i++) {
    const a = r() * 6.283;
    const d = Math.sqrt(r());
    const p: [number, number] = [Math.round(cx + Math.cos(a) * d * rx) - 1, Math.round(cy + Math.sin(a) * d * ry) - 1];
    if (at.some((q) => Math.abs(q[0] - p[0]) + Math.abs(q[1] - p[1]) < 4)) continue;
    at.push(p);
    bloom(c, kinds[at.length % kinds.length]!, p[0], p[1]);
  }
}
/** An upright post or pipe: lit left side, dark right side. */
function rod(c: Ctx, k: Ramp, x: number, y: number, w: number, h: number, t = 2.4): void {
  field(c, k, x, y, w, h, (i, j) => t + (w === 1 ? 0 : 1 - (i / (w - 1)) * 2.4) + (j % 11 === 4 && i === 0 ? 1 : 0));
}
/** A rope from one point to another, hanging down by `sag`. */
function rope(c: Ctx, k: Ramp, x0: number, y0: number, x1: number, y1: number, sag: number, w = 1): void {
  const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    px(c, k[i % 3 === 0 ? 2 : 4]!, x0 + (x1 - x0) * t, y0 + (y1 - y0) * t + Math.round(sag * 4 * t * (1 - t)), 1, w);
  }
}
/** A hoop one pixel wide, light above and dark below. */
function hoop(c: Ctx, k: Ramp, cx: number, cy: number, r: number, t = 2, w = 1): void {
  field(c, k, cx - r, cy - r, r * 2 + 1, r * 2 + 1, (i, j) => {
    const d = Math.hypot(i - r, j - r);
    return d > r + 0.4 || d < r - w + 0.45 ? null : t - (i - r + (j - r) * 1.4) / r;
  });
}
/** A sheet of paper with writing on it, one corner lifting. */
function paper(c: Ctx, x: number, y: number, w: number, h: number, key: string, ink: string = R.cloth[1], k: Ramp = R.cloth): void {
  const r = rngFor('paper', key);
  px(c, k[4]!, x, y, w, h);
  px(c, k[5]!, x, y, w - 1, 1);
  px(c, k[3]!, x + w - 1, y + 1, 1, h - 1);
  px(c, k[2]!, x + w - 1, y + h - 1);
  for (let j = 2; j < h - 1; j += 2) px(c, ink, x + 1, y + j, Math.max(1, Math.floor((w - 2) * (0.5 + r() * 0.5))), 1);
}
const pin = (c: Ctx, x: number, y: number, k: Ramp = R.red): void => { px(c, k[3]!, x, y); px(c, k[1]!, x, y + 1); };
/** A tuft of grass round a foot, so that nothing merely stops at the ground. */
function tuft(c: Ctx, x: number, y = 67): void {
  dots(c, x, y - 3, { '012345': R.leaf }, `
    3..4.
    2.34.
    23231
    12210`);
}

// ---- Things to sell and to carry. ----

const loaf = (c: Ctx, x: number, y: number): void => dots(c, x, y, { '012345': R.wood, w: ['#fce4ac'] }, `
  ..3444..
  .45w5w43
  4w5w5443
  34444332
  .222221.`, R.wood[0]);
const bun = (c: Ctx, x: number, y: number): void => dots(c, x, y, { '012345': R.wood, w: ['#fce4ac'] }, `
  .454.
  45w43
  34432
  .221.`, R.wood[0]);
const fish = (c: Ctx, x: number, y: number, k: Ramp = R.roofBlue): void => dots(c, x, y, { '012345': k, w: ['#f4f8f0'], e: ['#1c1a30'] }, `
  ..34443...3
  .3e5445443.
  4www5434432
  .wwwww43..2
  ...ww......`, R.night[2]);
const apple = (c: Ctx, x: number, y: number, k: Ramp = R.red): void => dots(c, x, y, { '012345': k, s: [R.wood[1]], g: [R.leaf[4]] }, `
  ..sg.
  .4s33
  45543
  35433
  .322.`, R.wood[0]);
const cabbage = (c: Ctx, x: number, y: number): void => dots(c, x, y, { '012345': R.leaf, w: ['#d8f094'] }, `
  ..344..
  .45w543
  35w4543
  4w55342
  3445332
  .23321.`, R.leaf[0]);
const tomato = (c: Ctx, x: number, y: number, k: Ramp = R.red): void => dots(c, x, y, { '012345': k, g: ['#449c34'] }, `
  .gg.
  2453
  3532
  2332
  .11.`, R.wood[0]);
const carrot = (c: Ctx, x: number, y: number): void => dots(c, x, y, { '012345': R.autumn, abcdef: R.leaf }, `
  e.d.e
  .dee.
  .cd..
  .443.
  .432.
  .432.
  .32..
  ..2..`, R.wood[0]);
const aubergine = (c: Ctx, x: number, y: number): void => dots(c, x, y, { '012345': ['#2a1240', '#40205c', '#5c3080', '#7c48a4', '#a878cc', '#d8b4ec'], g: ['#449c34'] }, `
  ..gg.
  .344.
  .353.
  24332
  23321
  .211.`, R.night[1]);

/** A box of boards seen from a little above: lit rim, inside, framed front with nails. */
function crate(c: Ctx, x: number, y: number, w: number, h: number, key: string, { top = 4, k = R.plank as Ramp, open = false, brace = false } = {}): void {
  boards(c, k, x, y, w, top, { b: open ? 99 : Math.max(2, top >> 1), t: open ? 1 : 4, key });
  if (open) { px(c, k[5]!, x, y, w, 1); px(c, k[4]!, x, y, 1, top); px(c, k[2]!, x + w - 1, y + 1, 1, top); }
  const f = y + top;
  boards(c, k, x, f, w, h, { b: 4, t: 2.8, key });
  if (brace) for (let i = 0; i < w - 6; i++) { const j = 2 + Math.round((i / (w - 7)) * (h - 5)); px(c, k[4]!, x + 3 + i, f + j - 1); px(c, k[3]!, x + 3 + i, f + j); px(c, k[1]!, x + 3 + i, f + j + 1); }
  for (const e of [0, w - 3]) { boards(c, k, x + e, f, 3, h, { v: true, b: 3, t: 3.4, key }); for (const j of [1, h - 3]) px(c, k[0]!, x + e + 1, f + j); }
  px(c, k[5]!, x, f, w - 1, 1);
  px(c, k[1]!, x + 3, f + 1, w - 6, 1);
  px(c, k[1]!, x, f + h - 1, w, 1);
}
/** A barrel: staves that belly out, two hoops, a lid or an open top. */
function barrel(c: Ctx, cx: number, foot: number, r: number, h: number, key: string, { k = R.plank as Ramp, open = false } = {}): void {
  const ry = Math.max(2, Math.round(r * 0.36));
  const top = foot - h + ry;
  const n = noise(`barrel${key}`);
  field(c, k, cx - r - 1, top, r * 2 + 2, h, (i, j) => {
    const f = j / (h - ry);
    const wide = r - 1 + Math.sin(Math.min(1, f) * Math.PI) * 1.9;
    const u = (i + 0.5 - r - 1) / wide;
    if (Math.abs(u) > 1) return null;
    const v = j - Math.round(ry * Math.sqrt(1 - u * u));
    if (v > h - ry * 2 || j < 0) return null;
    const s = Math.asin(u) * r;
    const seam = Math.floor((s + 40) / 3.4) !== Math.floor((s + 41) / 3.4);
    const g = n(Math.floor((s + 40) / 3.4), (j + i * 3) >> 2);
    return turn(u) - 0.5 + (seam ? -1.6 : g > 0.72 ? 0.8 : g < 0.25 ? -0.8 : 0) - (v < 1 ? 1.2 : 0);
  });
  for (const v of [2, h - ry * 2 - 3])
    field(c, R.iron, cx - r - 1, top, r * 2 + 2, h, (i, j) => {
      const f = j / (h - ry);
      const u = (i + 0.5 - r - 1) / (r - 1 + Math.sin(Math.min(1, f) * Math.PI) * 1.9);
      if (Math.abs(u) > 1) return null;
      const w = j - Math.round(ry * Math.sqrt(1 - u * u)) - v;
      return w === 0 ? turn(u) + 0.3 : w === 1 ? turn(u) - 1.5 : null;
    });
  field(c, k, cx - r, top - ry, r * 2, ry * 2 + 1, (i, j) => {
    const [u, w] = [(i + 0.5 - r) / r, (j - ry) / (ry + 0.3)];
    const d = u * u + w * w;
    if (d > 1) return null;
    if (d > (open ? 0.66 : 0.72)) return w < 0 && !open ? 4 : u > 0.4 ? 3 : 5;
    return open ? 0.6 : (i - r + 30) % 4 === 0 ? 2 : 3.7 - u * 0.6 + (n(i, j >> 1) > 0.75 ? 0.7 : 0);
  });
}
/** A striped cloth roof: narrower behind, hanging in scallops in front, its underside in shade. */
function awning(c: Ctx, x: number, y: number, w: number, drop: number, a: Ramp, b: Ramp, stripes: number, key: string): void {
  const n = noise(`awning${key}`);
  const lip = 6;
  for (const [k, odd] of [[a, 0], [b, 1]] as const)
    field(c, k, x, y, w, drop + lip, (i, j) => {
      const back = Math.round(Math.max(0, 1 - j / drop) * 5);
      if (i < back || i >= w - back) return null;
      const p = ((i - back + 0.5) / (w - back * 2)) * stripes;
      const s = Math.floor(p);
      if ((s & 1) !== odd) return null;
      const e = p - s;
      if (j >= drop) {
        const q = Math.abs(e - 0.5) * 2;
        if (j - drop > (q > 0.9 ? 1 : q > 0.6 ? lip - 3 : lip - 2)) return null;
        return (j === drop ? 1.6 : j === drop + 1 ? 2.7 : 3.4) - (e > 0.75 ? 0.9 : 0) + (e < 0.2 ? 0.5 : 0) - (i / w) * 0.4;
      }
      // Each strip sags a little between its seams, and the whole cloth catches the sun along the top of the slope.
      const f = j / drop;
      return (j === 0 ? 5 : j === drop - 1 ? 4.9 : 4.3 - Math.abs(f - 0.62) * -1.2 - (f > 0.4 && f < 0.75 ? 1 : 0)) - (e > 0.78 ? 1 : 0) + (e < 0.2 ? 0.4 : 0) - (n(s, j >> 1) > 0.78 ? 0.7 : 0) - (i / w) * 0.4;
    });
}
/** A market stall: posts, awning, a dark inside, and a wooden counter with the goods heaped above it. */
const stall = (a: Ramp, key: string, front: Art, goods: Art): Art => (c) => {
  field(c, R.wood, 7, 30, 42, 24, (i, j) => (j < 9 ? 0 : 1) + (i % 7 === 0 ? -1 : 0) + (j > 12 && i % 7 === 2 ? 0.6 : 0));
  for (const x of [5, 48]) rod(c, R.plank, x, 24, 3, 43, 2.8);
  goods(c);
  front(c);
  awning(c, 1, 8, 54, 19, a, R.cloth, 9, key);
};
const lemon = (c: Ctx, x: number, y: number): void => dots(c, x, y, { '012345': R.gold }, `
  .4544.
  455443
  344332
  .332..`, R.wood[0]);
const marrow = (c: Ctx, x: number, y: number): void => dots(c, x, y, { '012345': R.leaf }, `
  ..23
  .343
  2453
  3543
  3543
  .43.`, R.leaf[0]);
const mushroom = (c: Ctx, x: number, y: number): void => dots(c, x, y, { '012345': R.cloth, ab: R.wood }, `
  .454.
  45543
  34432
  .43..`, R.wood[0]);
const GREENS = [tomato, carrot, cabbage, lemon, aubergine, apple, marrow, mushroom] as const;
/** Four greengrocers, no two with the same awning or the same mind about what goes in front. */
const vegStall = (v: number): Art => stall([R.leaf, R.gold, R.blossom, R.red][v]!, `veg${v}`, (c) => {
  boards(c, R.plank, 4, 54, 48, 13, { v: true, b: 6, t: 2.2 });
  // Boxes tipped towards the street, all of them too full.
  for (const [n, [x, w]] of ([[2, 17], [20, 16], [37, 16]] as const).entries()) {
    field(c, R.soil, x + 1, 53, w - 2, 7, () => 0);
    const what = GREENS[(v * 3 + n) % GREENS.length]!;
    if (what === carrot || what === aubergine || what === marrow) for (let i = 0; i < 4; i++) what(c, x + 1 + Math.floor(i * 3.4), 51 + (i & 1));
    else if (what === cabbage) { what(c, x + 1, 53); what(c, x + 8, 53); }
    else for (const [i, e] of [[1, 53], [6, 52], [11, 53], [3, 55], [8, 55]] as const) what(c, x + i, e);
    crate(c, x, 58, w, 8, `veg${v}${x}`, { top: 2 });
  }
}, (c) => {
  // Onions, garlic and peppers plaited to the beam.
  for (const [i, x] of [12, 22, 34, 43].entries()) { const k = [R.autumn, R.cloth, R.red, R.gold][(i + v) % 4]!; for (let j = 0; j < 4; j++) { ball(c, k, x + (j % 2 ? 1 : -1), 32 + j * 3, 1, 1, 'on', 3.6); px(c, R.leaf[3], x, 30 + j * 3); } }
  boards(c, R.plank, 5, 46, 46, 8, { b: 8, t: 1.6 });
  const [a, b] = [GREENS[(v * 3 + 4) % 8]!, GREENS[(v * 3 + 3) % 8]!];
  const px0 = [30, 14, 43, 28][v]!;
  for (const x of [6, 12, 18, 24, 34, 40, 45]) if (Math.abs(x + 2 - px0) > 7) (x < 23 ? a : b)(c, x, a === carrot || b === carrot ? 41 : 43 - (x % 4 ? 0 : 1));
  // The pride of the stall.
  ball(c, R.autumn, px0, 45, 6, 5, 'pumpkin', 3.2); for (const x of [-3, 0, 3]) px(c, R.autumn[1], px0 + x, 42 + (x ? 0 : -1), 1, 7);
  px(c, R.leaf[2], px0, 38, 1, 2); px(c, R.leaf[4], px0 + 1, 38, 2, 1);
});
const basket = (c: Ctx, cx: number, y: number, key: string, kinds: Ramp[]): void => {
  leaves(c, R.leaf, cx, y, 5, 3, key);
  blooms(c, cx, y - 1, 4.5, 2.5, 4, key, kinds);
  field(c, R.wood, cx - 4, y + 2, 8, 4, (i, j) => (j === 3 && (i < 2 || i > 5) ? null : 3.8 - i * 0.3 - ((i + j) % 2) * 1.2));
  for (const [dx, dy] of [[-5, 3], [4, 4], [-4, 5]] as const) { px(c, R.leaf[4], cx + dx, y + dy); px(c, R.leaf[2], cx + dx, y + dy + 1); }
};
const lamp = (kinds: Ramp[]): Art => (c) => {
  // Cast iron: a stepped foot, a collared stem, a lantern under a little crown, and somebody waters the baskets.
  dots(c, 5, 58, { '012345': R.iron }, `
    .....2432.....
    .....2431.....
    .....2431.....
    ....334321....
    .....2321.....
    ....334321....
    ...33443211...
    ...22332110...
    .3344444332211
    .2233333221100`);
  rod(c, R.iron, 11, 24, 3, 34, 2.8);
  for (const y of [28, 44]) { px(c, R.iron[4], 10, y, 4, 1); px(c, R.iron[2], 10, y + 1, 5, 1); px(c, R.iron[1], 11, y + 2, 3, 1); }
  // Scrolled arms.
  dots(c, 1, 27, { '012345': R.iron }, `
    ...333.........333...
    ..3...3.......3...2..
    .3.33..3.....3..22.2.
    .3.3.3..3...3..3.2.2.
    .2..33...3.3...22..1.
    ..22......3......11..`);
  for (const x of [3, 20]) { px(c, R.iron[3], x, 32, 1, 3); basket(c, x, 37, `lamp${x}`, kinds); }
  dots(c, 6, 5, { '012345': R.iron, abcdef: R.gold, w: ['#ffffff'] }, `
    .....34......
    .....32......
    ....3432.....
    ...344321....
    ..34443211...
    .3444432211..
    333333222211.
    .3effeede1...
    .3fwwfeed1...
    .3fwwfeed1...
    .3fwwwfed1...
    .3ffwwfed1...
    .3effwfed1...
    ..3effed1....
    ..3eefed1....
    ..344332.....
    ...3321......
    ....32.......
    ....32.......`);
};
/** A fluted column. The old vine climbs one, half of the next, and has given up on the third. */
const column = (v: number): Art => (c) => {
  stones(c, R.marble, 1, 62, 22, 6, 3, 22, 'plinth', flat, 3.4);
  px(c, R.marble[5], 1, 62, 21, 1);
  field(c, R.marble, 3, 58, 18, 4, (i, j) => turn((i - 8.5) / 9) - (j === 3 ? 1.3 : j === 1 ? -0.5 : 0));
  // Flutes: every hollow has a dark side and a lit lip.
  field(c, R.marble, 5, 18, 14, 40, (i, j) => {
    const u = (i - 6.5) / 7;
    if (Math.abs(u) > (j < 14 ? 0.86 : 1)) return null;
    return turn(u) + 0.1 - (i % 3 === 2 ? 1.7 : i % 3 === 0 ? -0.5 : 0) - (j < 3 ? 1.6 - j * 0.4 : 0) - ((i * 7 + (j >> 2) * 5) % 13 === 0 ? 0.8 : 0);
  });
  px(c, R.marble[1], 15, 37, 1, 3); px(c, R.marble[1], 14, 40, 1, 2); px(c, R.marble[2], 9, 30, 1, 4);
  dots(c, 1, 8, { '012345': R.marble }, `
    .5555555555555555444333.
    .4444444444444443333222.
    ..11111111111111111111..
    .454.45.454.45.44.4332..
    4315453454345434344.332.
    421354345345343343..321.
    .31244344334334332.321..
    ..342.434.343.332.21....
    ...434334343343322......
    ....33322323322211......`);
  const r = rngFor('column vine', v);
  const phase = [2.4, 5.6, 0.4][v]!;
  for (let i = 0; i < [40, 20, 46][v]!; i++) {
    const [y, w] = [66 - i, i * 0.23 + phase];
    if (Math.cos(w) < -0.35) continue;
    px(c, R.bark[2], 11 + Math.sin(w) * 7.5, y);
    if (i % 2 === 0) leaves(c, R.leaf, 11 + Math.sin(w) * 7.5 + r() * 2 - 1, y, 2, 2, `v${v}${i}`);
  }
  leaves(c, R.leaf, v === 1 ? 19 : 5, 65, 5, 3, `vfoot${v}`);
  if (v === 1) { dots(c, 9, 25, { '012345': R.marble }, `
    1....
    .10..
    ..1..
    ..01.
    ...1.
    ..1..`); blooms(c, 19, 64, 4, 2, 3, 'vfoot', [R.blossom, R.cloth]); }
};
/** Rails, rungs and red lead: a lattice mast tapering to a lamp. */
const mast: Art = (c) => {
  const at = (y: number): number => 1.6 + ((y - 9) / 52) ** 1.25 * 8.4;
  for (let y = 10; y < 62; y++) {
    const w = Math.round(at(y));
    const n = Math.floor((y - 9) / 9);
    const k = n % 2 ? R.cloth : R.red;
    const f = ((y - 9) % 9) / 9;
    if (n > 1) { px(c, k[2]!, 12 - w + f * w * 2 - 1, y, 2, 1); px(c, k[3]!, 12 + w - f * w * 2 - 1, y, 2, 1); } else px(c, k[2]!, 12 - w, y, w * 2, 1);
    px(c, k[5]!, 12 - w - 1, y); px(c, k[4]!, 12 - w, y); px(c, k[2]!, 13 - w, y);
    px(c, k[3]!, 10 + w, y); px(c, k[3]!, 11 + w, y); px(c, k[1]!, 12 + w, y);
    if ((y - 9) % 9 === 0) { px(c, k[5]!, 12 - w - 1, y, w * 2 + 2, 1); px(c, k[3]!, 12 - w - 1, y + 1, w * 2 + 2, 1); px(c, R.iron[1], 12 - w, y + 1); px(c, R.iron[1], 11 + w, y + 1); }
  }
  // A gallery with a rail, where the man with the paint pot stands.
  px(c, R.iron[4], 5, 35, 15, 1); px(c, R.iron[1], 5, 36, 15, 1); px(c, R.iron[4], 5, 31, 15, 1); for (const x of [5, 9, 15, 19]) px(c, R.iron[3], x, 32, 1, 3);
  stones(c, R.stone, 1, 61, 23, 7, 4, 7, 'mast', flat, 3.4);
  px(c, R.stone[5], 1, 61, 22, 1);
  px(c, R.iron[4], 11, 6, 2, 5); px(c, R.iron[2], 13, 6, 1, 5);
  ball(c, R.red, 12, 4, 2, 2, 'lamp', 3.6); px(c, '#ffffff', 11, 3);
  // A dish and a pair of horns, for the voice that goes out over the roofs.
  field(c, R.iron, 14, 17, 9, 11, (i, j) => { const d = ((i - 3) / 3.6) ** 2 + ((j - 5) / 5.4) ** 2; return d > 1 ? null : 5.2 - i * 0.4 - j * 0.18 - (d < 0.25 ? 1.6 : 0); });
  px(c, R.iron[1], 16, 22, 6, 1); px(c, R.red[3], 22, 21, 1, 3);
  dots(c, 1, 23, { '012345': R.iron }, `
    45.....
    3543332
    3543221
    15.....
    .......`, R.night[0]);
};

const ART: Record<ObjKind, Art> = {
  desk: (c) => {
    // The top is leather let into walnut; everything on it has been put down in a hurry.
    boards(c, R.wood, 4, 45, 48, 7, { b: 7, t: 4 });
    field(c, R.roofGreen, 8, 46, 40, 4, (i, j) => 1.8 + (j === 0 ? -0.8 : 0) + (i > 5 && i < 22 && j > 0 ? 0.7 : 0));
    px(c, R.gold[3], 7, 45, 42, 1); px(c, R.gold[2], 7, 50, 42, 1);
    px(c, R.wood[5], 4, 51, 47, 1); px(c, R.wood[1], 4, 52, 48, 1);
    for (const x of [5, 36]) {
      boards(c, R.wood, x, 53, 15, 14, { v: true, b: 15, t: 2.6 });
      for (const y of [54, 60]) {
        field(c, R.wood, x + 2, y, 11, 5, (i, j) => (j === 0 || i === 0 ? 1 : j === 4 || i === 10 ? 4.4 : 3.2 - i * 0.05 + ((i * 5 + j * 3) % 7 === 0 ? -1 : 0)));
        px(c, R.gold[4], x + 6, y + 2, 3, 1); px(c, R.gold[2], x + 6, y + 3, 3, 1);
      }
      px(c, R.gold[3], x, 66, 15, 1); px(c, R.gold[1], x, 67, 15, 1);
    }
    field(c, R.wood, 20, 53, 16, 13, (i, j) => (i === 0 || i === 15 ? 4 : j === 0 ? 0.6 : 1.8 + ((i + j) % 5 === 0 ? 0.8 : 0)));
    // The arms of the city, carved and gilded.
    dots(c, 23, 54, { '012345': R.gold, abcdef: R.red }, `
      .4.44.4...
      4554554.4.
      34eeed3...
      .3eddd2.4.
      .3edcc2...
      ..3dc2....
      ...32.....`);
    dots(c, 20, 63, { '012345': R.wood }, `
      ..44443333333222
      .433...22...3322
      43............21`);
    paper(c, 12, 41, 10, 8, 'desk1'); paper(c, 17, 43, 9, 7, 'desk2', R.blue[1]);
    px(c, R.red[2], 23, 48, 2, 2); px(c, R.red[4], 23, 48);
    for (const [i, k] of [R.blue, R.red, R.roofGreen].entries()) { px(c, k[3], 6 + (i & 1), 46 - i * 3, 9 - i, 1); px(c, k[2], 6 + (i & 1), 47 - i * 3, 9 - i, 1); px(c, R.cloth[4], 7 + (i & 1), 48 - i * 3, 8 - i, 1); px(c, k[1], 6 + (i & 1), 47 - i * 3, 1, 2); }
    // Inkwell and quill, the great seal, a green lamp.
    dots(c, 27, 36, { '012345': R.cloth, abcdef: R.blue }, `
      .....55.
      ....554.
      ...5543.
      ...543..
      ..543...
      ..23....
      ..1.....
      .eed....
      eddcb...
      .cbb....`);
    dots(c, 35, 39, { '012345': R.gold, abcdef: R.red }, `
      .454.
      45443
      .342.
      ..3..
      ..32.
      .edd.
      eeddc
      .dcc.`);
    dots(c, 41, 34, { '012345': R.leafCool, abcdef: R.gold }, `
      ..344443..
      .35554432.
      3455443322
      .effeeedd.
      ....dc....
      ....ec....
      ....ec....
      ...edcb...
      ..eeddcb..`);
  },
  fountain: (c) => {
    // Basin: a ring of worn stones round deep water.
    stones(c, R.sand, 3, 48, 66, 20, 5, 9, 'basin', round(33, 12, 8), 3.1);
    field(c, R.water, 7, 37, 58, 23, (i, j) => {
      const [x, y] = [i - 28.5, j - 11];
      const d = (x / 29) ** 2 + (y / 10.6) ** 2;
      if (d > 1) return null;
      const rip = Math.sin(Math.sqrt((x / 2.9) ** 2 + y * y) * 2.1 + Math.sin(x * 0.7) * 0.7);
      return (y < -6 ? 0.8 : 2.4) + (rip > 0.72 ? 1.4 : rip < -0.6 ? -0.8 : 0) + (x < -6 && y > -3 ? 0.5 : 0) + (d > 0.86 && y > 0 ? -1 : 0);
    });
    rim(c, R.marble, 36, 48, 33, 13, 28, 9.6, 26, 'basin', 3.9);
    // The stem, with a collar of leaves, and two bowls that brim over.
    field(c, R.marble, 30, 26, 12, 26, (i, j) => { const w = j < 6 ? 3 + j * 0.2 : j < 14 ? 4.2 : 4 + (j - 14) * 0.18; const u = (i - 5.5) / w; return Math.abs(u) > 1 ? null : turn(u) - 0.5 - (j < 3 ? 1.4 : 0) - (j === 13 || j === 7 ? 1.4 : 0) + (j === 8 || j === 14 ? 0.8 : 0); });
    for (const [cx, cy, rx, ry, h] of [[36, 29, 17, 4, 7], [36, 15, 9, 3, 5]] as const) {
      field(c, R.marble, cx - rx, cy, rx * 2, h + ry, (i, j) => {
        const u = (i + 0.5 - rx) / rx;
        const v = j - Math.round(ry * Math.sqrt(1 - u * u));
        const s = Math.asin(u) * rx;
        return v < 0 || v > h * (1 - Math.abs(u) ** 2.2) ? null : turn(u) - 0.2 - v * 0.35 - (v > 1 && Math.floor((s + 60) / 3) !== Math.floor((s + 61) / 3) ? 1.3 : 0) + (v === 0 ? 0.7 : 0);
      });
      field(c, R.marble, cx - rx, cy - ry, rx * 2, ry * 2 + 1, (i, j) => { const d = ((i + 0.5 - rx) / rx) ** 2 + ((j - ry) / (ry + 0.3)) ** 2; return d > 1 ? null : 4.6 - (i / rx) * 0.5; });
      field(c, R.water, cx - rx + 2, cy - ry + 1, rx * 2 - 4, ry * 2 - 1, (i, j) => { const a = rx - 2; const d = ((i + 0.5 - a) / a) ** 2 + ((j - ry + 1) / (ry - 0.6)) ** 2; return d > 1 ? null : j < 2 ? 2.4 : ((i + j * 3) % 7 < 3 ? 4.6 : 3.6); });
    }
    field(c, R.marble, 33, 9, 6, 6, (i, j) => turn((i - 2.5) / 3) - (j === 3 ? 1.5 : 0));
    // Water: threads bend over each lip and fall into the next, a plume stands on top.
    const fall = (x: number, y: number, h: number, w: number, out: number): void => {
      px(c, R.water[5], x - out, y - 1, w, 1);
      field(c, R.water, x, y, w, h, (i, j) => ((j * 3 + i * 5 + x) % 7 < 2 ? 3 : 5 - (i ? 0.8 : 0)));
      px(c, R.water[4], x - 2, y + h, w + 4, 1); px(c, '#ffffff', x - 1, y + h - 1, w + 2, 1);
    };
    fall(28, 19, 8, 1, -1); fall(36, 19, 9, 2, 0); fall(43, 19, 8, 1, 1);
    fall(19, 33, 14, 2, -1); fall(27, 36, 16, 1, 0); fall(44, 36, 16, 1, 0); fall(51, 33, 14, 2, 1);
    dots(c, 29, 1, { abcdef: R.water, w: ['#ffffff'] }, `
      ....ff.w..f....
      ..fee.fwf.eef..
      .fe..ffwe..edf.
      .e..fefwed..ed.
      ....e.fwe.d....
      ......fwe......
      .....efwed.....
      ...eeffwfeedd..`);
    for (const [x, y] of [[6, 58], [60, 59]] as const) leaves(c, R.leaf, x, y + 5, 4, 3, `f${x}`);
  },
  column: column(0),
  notice: (c) => {
    for (const x of [3, 19]) rod(c, R.wood, x, 34, 3, 34, 3);
    boards(c, R.wood, 1, 34, 23, 21, { b: 21, t: 2 });
    boards(c, R.plank, 3, 36, 19, 17, { b: 5, t: 2.6 });
    px(c, R.wood[4], 1, 34, 1, 20); px(c, R.wood[5], 1, 54, 22, 1);
    paper(c, 4, 37, 8, 9, 'n1', R.iron[2]); paper(c, 13, 38, 7, 6, 'n2', R.red[2], R.gold); paper(c, 14, 45, 7, 8, 'n3'); paper(c, 5, 47, 7, 6, 'n4', R.blue[1], R.blue);
    px(c, R.red[2], 15, 47, 4, 2);
    pin(c, 8, 36); pin(c, 16, 37, R.blue); pin(c, 17, 44); pin(c, 8, 46, R.gold);
    tiles(c, R.roofRed, 1, 25, 23, 9, 5, 3, 'notice', (i, j) => i >= 2 - (j >> 2) && i < 21 + (j >> 2));
    px(c, R.roofRed[5], 3, 24, 18, 1); px(c, R.roofRed[2], 4, 25, 17, 1);
    tuft(c, 0); tuft(c, 19);
  },
  mast,
  lamp: lamp([R.red, R.blossom, R.cloth]),
  tree: (c) => {
    boards(c, R.bark, 10, 46, 6, 22, { v: true, b: 3, t: 3 });
    leaves(c, R.leaf, 13, 30, 12, 17, 'tree', 0.9);
  },
  'stall-bread': stall(R.autumn, 'bread', (c) => {
    boards(c, R.plank, 4, 54, 48, 13, { v: true, b: 6, t: 2.8 });
    px(c, R.plank[5], 3, 53, 50, 1); px(c, R.plank[3], 3, 54, 50, 1); px(c, R.plank[0], 4, 55, 48, 1);
    // A checked cloth hangs over the front of the board.
    field(c, R.red, 18, 53, 22, 9, (i, j) => (j > 6 && i % 6 > 3 ? null : (i % 4 < 2) === (j % 4 < 2) ? 3 : 2));
    field(c, R.cloth, 18, 53, 22, 9, (i, j) => (j > 6 && i % 6 > 3 ? null : (i % 4 < 2) !== (j % 4 < 2) ? (j < 1 ? 5 : 4) : null));
    // Long loaves standing in a basket.
    for (const [x, h] of [[13, 12], [5, 11], [9, 15]] as const) { px(c, R.wood[0], x - 1, 57 - h, 5, h + 1); px(c, R.wood[0], x, 56 - h, 3, 1); field(c, R.plank, x, 57 - h, 3, h, (i, j) => 4.8 - i * 1.1 - (j % 4 === 3 - i ? 1.3 : 0)); }
    field(c, R.wood, 4, 57, 13, 10, (i, j) => turn((i - 6) / 7) - 0.6 - ((i >> 1) + (j >> 1)) % 2 * 1.4 + (j === 0 ? 1.2 : 0) - (j > 7 ? 0.7 : 0));
    // A sack of flour and a slate with today's price.
    dots(c, 41, 55, { '012345': R.cloth }, `
      ...434....
      ..45543...
      ...333....
      ..45544...
      .4555443..
      .4554443..
      45544443..
      45444433..
      44443432..
      34443322..
      .3333222..
      ..22222...`);
  }, (c) => {
    boards(c, R.plank, 8, 36, 40, 3, { b: 3, t: 2.4 });
    for (const x of [9, 16, 23, 30, 37]) bun(c, x, 32);
    boards(c, R.plank, 5, 47, 46, 7, { b: 7, t: 2 });
    for (const x of [17, 26, 35, 42]) loaf(c, x, 43);
    for (const x of [21, 30, 39]) loaf(c, x, 48);
    dots(c, 7, 43, { '012345': R.wood }, `
      .344.443.
      35..5..42
      3.45.44.2
      .3.2.3.2.
      ..3322...`);
  }),
  'stall-fish': stall(R.blue, 'fish', (c) => {
    boards(c, R.roofBlue, 4, 54, 48, 13, { v: true, b: 6, t: 3 });
    px(c, R.roofBlue[5], 3, 53, 50, 1); px(c, R.roofBlue[2], 3, 54, 50, 1); px(c, R.roofBlue[0], 4, 55, 48, 1);
    // Meltwater, a tub of mussels, a board shaped like what it sells.
    for (const [x, h] of [[15, 5], [23, 3], [37, 6], [44, 4]] as const) { px(c, R.water[4], x, 54, 1, h); px(c, R.water[5], x, 54 + h); }
    dots(c, 23, 58, { '012345': R.cloth, e: ['#2c4070'] }, `
      ...33444...3
      .444444443.4
      45e44444334.
      4444444433.3
      .3444333...3`);
    barrel(c, 9, 67, 6, 12, 'mussels', { open: true });
    for (const [x, y] of [[5, 57], [8, 56], [11, 57], [7, 59], [10, 59]] as const) { px(c, R.blue[0], x, y, 3, 2); px(c, R.blue[2], x, y); px(c, R.blue[4], x + 1, y); }
  }, (c) => {
    // Dried fish on a line at the back.
    px(c, R.sand[3], 7, 33, 42, 1);
    for (const x of [11, 18, 25, 32, 39, 45]) dots(c, x - 1, 34, { '012345': x % 2 ? R.roofBlue : R.sand }, `
      3.3
      .3.
      242
      342
      342
      .3.`);
    field(c, R.water, 5, 41, 46, 13, (i, j) => (j === 0 && i % 5 < 2 ? null : 5 - ((i * 7 + j * 11) % 13 === 0 ? 1.4 : 0) - (j > 10 ? 1.4 : 0)));
    fish(c, 6, 42); fish(c, 21, 42, R.autumn); fish(c, 9, 48, R.iron); fish(c, 25, 48, R.red);
    dots(c, 39, 42, { '012345': R.red, w: ['#17131f'] }, `
      .43......43
      4..4....4..
      .43.w.w.43.
      ..44545443.
      .4454444332
      3.35444332.
      .3.33332.3.
      3..3..3..3.`, R.red[0]);
    for (const x of [39, 45]) { px(c, R.wood[1], x - 3, 51, 7, 3); ball(c, R.gold, x, 51, 2, 2, 'lemon', 3.4); }
  }),
  'stall-veg': vegStall(0),
  scales: (c) => {
    // Brass balance on a draped keg: it never hangs quite level.
    barrel(c, 12, 67, 9, 19, 'scales');
    field(c, R.red, 3, 48, 18, 8, (i, j) => { const u = (i - 8.5) / 9; const v = j - Math.round(3 * Math.sqrt(1 - u * u)); return v > 2 + (i % 5 === 2 ? 1 : 0) || (j < 3 - 3 * Math.sqrt(1 - u * u)) ? null : v < 0 ? 3.4 : turn(u) - 1 - (i % 5 === 4 ? 1 : 0); });
    dots(c, 1, 24, { '012345': R.gold }, `
      ...........44...........
      ..........4543..........
      ...........32...........
      .....4444444443333......
      ..344..1..3432..12333...
      .43.......343......322..
      .4........343.......2...
      2.2.......343......1.1..
      2.2.......343......1.1..
      2..2......343.....1...1.
      2...2.....343.....2...2.
      2...2.....343.....4555433
      ....2.....343......43322.
      5555433...343.......222..
      .44332....343............
      ..222.....343............
      ..........343............
      ..........343............
      .........34432...........
      ........4544321..........
      .......345444321.........
      .......333322211.........`);
    dots(c, 1, 33, { '012345': R.autumn }, `
      ......
      .454..
      45433.
      34322.`);
    px(c, R.iron[3], 21, 32, 3, 3); px(c, R.iron[5], 21, 32); px(c, R.iron[4], 22, 31);
  },
  antenna: (c) => {
    stones(c, R.brick, 5, 60, 15, 8, 3, 6, 'antenna', flat, 3);
    px(c, R.brick[5], 5, 60, 14, 1);
    rod(c, R.iron, 11, 9, 3, 52, 3);
    // Bars of a roof aerial, each longer than the last, rust at the joints.
    for (const [y, w] of [[12, 5], [18, 7], [24, 9], [30, 11]] as const) {
      px(c, R.iron[5], 12 - w, y, w * 2, 1); px(c, R.iron[2], 12 - w, y + 1, w * 2 + 1, 1);
      for (const x of [12 - w, 12 + w]) { px(c, R.iron[4], x, y - 1, 1, 3); }
      px(c, R.autumn[3], 10, y - 1, 5, 1); px(c, R.autumn[2], 10, y, 5, 2); px(c, R.autumn[0], 11, y + 2, 4, 1);
    }
    ball(c, R.red, 12, 7, 2, 2, 'ant', 3.6); px(c, '#ffffff', 11, 6);
    field(c, R.iron, 13, 37, 10, 13, (i, j) => { const d = ((i - 4) / 4.6) ** 2 + ((j - 6) / 6.4) ** 2; return d > 1 ? null : 5.2 - i * 0.35 - j * 0.16 - (d < 0.3 ? 1.6 : 0); });
    px(c, R.iron[1], 17, 42, 6, 1); px(c, R.gold[4], 22, 41, 1, 3);
    rope(c, R.iron, 11, 36, 4, 66, -2); rope(c, R.iron, 13, 50, 20, 66, 2);
    field(c, R.iron, 5, 50, 6, 8, (i, j) => (j === 0 ? 5 : i === 5 ? 1.5 : 3.3)); px(c, R.leaf[5], 7, 52); px(c, R.red[3], 7, 54);
  },
  counter: (c) => {
    // A slab of marble on carved oak, wide enough to keep people at arm's length.
    field(c, R.marble, 2, 45, 68, 7, (i, j) => (j === 6 ? 2 : j === 5 ? 5 : j === 0 ? 3.6 : 4.2 + (Math.abs(Math.sin(i * 0.31 + j * 0.9) + Math.sin(i * 0.13 - j)) < 0.13 ? -1.4 : 0) - (i > 60 ? 0.6 : 0)));
    boards(c, R.wood, 4, 52, 64, 15, { v: true, b: 4, t: 2.2 });
    px(c, R.wood[0], 4, 52, 64, 1);
    for (let n = 0; n < 4; n++) {
      const x = 8 + n * 15;
      field(c, R.wood, x, 54, 11, 10, (i, j) => { const e = Math.min(i, 10 - i, j, 9 - j); return e === 0 ? (i === 0 || j === 0 ? 0.6 : 4.2) : e === 1 ? 3 : e === 2 ? (i === 2 || j === 2 ? 4.6 : 1.8) : 3.6 - i * 0.08; });
      dots(c, x + 3, 57, { '012345': R.gold }, `
        ..4..
        .4.3.
        4.5.2
        .3.2.
        ..2..`);
    }
    for (let n = 0; n < 5; n++) { const x = 4 + n * 15; rod(c, R.wood, x, 53, 4, 13, 4); px(c, R.gold[4], x, 53, 4, 1); px(c, R.gold[2], x, 54, 4, 1); }
    px(c, R.gold[3], 4, 66, 64, 1); px(c, R.gold[1], 4, 67, 64, 1);
    // Ledger, coins, bell, and a lamp with a green glass.
    dots(c, 11, 41, { '012345': R.cloth, abcdef: R.red }, `
      ..4555..5554..
      .455554555543.
      45111545111543
      45555545555543
      e444443444443c
      .eddddccddddb.`);
    for (const [x, h] of [[30, 5], [34, 7], [38, 3]] as const) for (let i = 0; i < h; i++) { px(c, R.gold[i % 2 ? 2 : 4], x, 49 - i, 4, 1); px(c, R.gold[1], x + 3, 49 - i); }
    px(c, R.gold[5], 30, 44, 3, 1); px(c, R.gold[5], 34, 42, 3, 1); px(c, R.gold[5], 38, 46, 3, 1);
    dots(c, 45, 43, { '012345': R.gold }, `
      ...4...
      ..454..
      .45543.
      .45432.
      4544321
      1111111`);
    dots(c, 55, 35, { '012345': R.leafCool, abcdef: R.gold }, `
      ..344443..
      .35554432.
      3455443322
      .effeeedd.
      ....dc....
      ....ec....
      ....ec....
      ....ec....
      ...edcb...
      ..eeddcb..
      ..dccbbb..`);
  },
  grating: (c) => {
    field(c, R.iron, 5, 54, 14, 12, (i, j) => (j < 3 ? 0 : i % 4 === 3 ? 1 : 0));
    // A glow a long way down: somebody left a light on.
    px(c, R.gold[0], 9, 61, 6, 4); px(c, R.gold[1], 10, 63, 4, 2);
    stones(c, R.stone, 4, 52, 16, 16, 4, 6, 'grate', (i, j) => (i > 1 && i < 14 && j > 2 && j < 14 ? null : [i, j, 0]), 3.6);
    for (let i = 0; i < 4; i++) rod(c, R.iron, 6 + i * 3, 55, 2, 11, 3.4);
    px(c, R.iron[4], 6, 60, 12, 1); px(c, R.iron[1], 6, 61, 12, 1);
  },
  crates: (c) => {
    crate(c, 3, 48, 16, 15, 'c1', { brace: true, top: 5 });
    crate(c, 20, 51, 16, 13, 'c2', { top: 4, k: R.wood });
    dots(c, 23, 57, { '012345': R.wood }, `
      .000.0.0..
      0....0.0..
      0....000..
      .000.0.0..`);
    // The top one is open and has straw and something green in it.
    crate(c, 8, 34, 16, 11, 'c3', { top: 5, open: true });
    for (const [i, x] of [9, 12, 15, 18, 21].entries()) { px(c, R.gold[i % 2 ? 4 : 3], x, 34 - (i % 3), 2, 3); px(c, R.gold[2], x + 1, 36, 2, 1); }
    ball(c, R.red, 13, 35, 2, 2, 'ap1'); ball(c, R.red, 18, 34, 2, 2, 'ap2'); px(c, R.leaf[4], 13, 32); px(c, R.leaf[4], 19, 31);
    rope(c, R.sand, 24, 51, 24, 64, 0); rope(c, R.sand, 31, 51, 31, 64, 0);
    dots(c, 25, 45, { '012345': R.sand }, `
      ..444...
      .4...43.
      4.443..3
      34...333
      .333332.`);
    tuft(c, 2);
  },
  signal: (c) => {
    stones(c, R.stone, 1, 62, 22, 6, 3, 7, 'signal', flat, 3.2);
    rod(c, R.iron, 10, 24, 4, 38, 3);
    for (let y = 34; y < 48; y += 4) { px(c, R.iron[5], 5, y, 5, 1); px(c, R.iron[1], 5, y + 1, 5, 1); } px(c, R.iron[3], 5, 33, 1, 15);
    // A white-edged board, three hooded lamps.
    field(c, R.cloth, 4, 2, 17, 30, (i, j) => (Math.min(i, 16 - i) + Math.min(j, 29 - j) < 3 ? null : i > 13 || j > 27 ? 2.4 : 4.4));
    field(c, R.night, 5, 3, 15, 28, (i, j) => (Math.min(i, 14 - i) + Math.min(j, 27 - j) < 3 ? null : 1.5 - (i > 11 ? 0.8 : 0) + (i === 1 ? 1 : 0)));
    for (const [y, k, on] of [[6, R.red, true], [14, R.gold, false], [22, R.leaf, false]] as const) {
      field(c, k, 8, y, 9, 7, (i, j) => { const d = ((i - 4) / 3.6) ** 2 + ((j - 3) / 3.4) ** 2; return d > 1 ? null : (on ? 4.6 : 1.6) - (i - 4) * 0.2 - (j - 3) * 0.25 - d * 0.8; });
      px(c, on ? '#ffffff' : k[3]!, 10, y + 2, 2, 1);
      px(c, R.iron[4], 8, y - 1, 8, 1); px(c, R.iron[2], 7, y, 10, 1); px(c, R.iron[2], 7, y + 1, 1, 3); px(c, R.iron[1], 16, y + 1, 1, 3);
    }
    // The box that decides, with its lever.
    field(c, R.roofGreen, 2, 48, 19, 15, (i, j) => (j === 0 ? 5 : j === 1 ? 4 : i === 0 ? 4 : i === 18 || j === 14 ? 1 : i === 9 ? 1 : i === 10 ? 3.8 : 2.7 + ((i * 3 + j * 5) % 19 === 0 ? -0.8 : 0)));
    for (const y of [52, 54, 56]) { px(c, R.roofGreen[0], 4, y, 5, 1); px(c, R.roofGreen[4], 4, y + 1, 5, 1); }
    dots(c, 13, 51, { '012345': R.gold, n: ['#17131f'] }, `
      ...4...
      ..4n4..
      ..4n3..
      .44n43.
      .444433
      444n333`);
    rod(c, R.iron, 21, 41, 2, 14, 4); ball(c, R.red, 21, 40, 2, 2, 'lever', 3.5); px(c, R.iron[2], 19, 54, 4, 3);
  },
  bars: (c) => {
    // Joins to the next one: rails and sill run through from edge to edge. Whoever is behind must be seen, so the gaps are wide.
    stones(c, R.stone, 4, 62, 16, 6, 6, 8, 'sill', flat, 3.4, R.stone);
    px(c, R.stone[5], 4, 62, 16, 1); px(c, R.stone[0], 4, 67, 16, 1);
    for (const x of [6, 14]) {
      rod(c, R.iron, x, 34, 2, 28, 4);
      dots(c, x - 1, 29, { '012345': R.iron }, `
        .54.
        .54.
        4543
        2432
        .32.`);
      px(c, R.autumn[2], x, 60, 1, 2); px(c, R.autumn[1], x + 1, 60, 1, 2); px(c, R.iron[1], x - 1, 61); px(c, R.iron[1], x + 2, 61);
    }
    for (const y of [37, 56]) { px(c, R.iron[4], 4, y, 16, 1); px(c, R.iron[2], 4, y + 1, 16, 1); for (const x of [6, 14]) { px(c, R.iron[5], x - 1, y - 1, 3, 1); px(c, R.iron[4], x - 1, y, 1, 2); px(c, R.iron[1], x + 2, y, 1, 3); px(c, R.iron[1], x - 1, y + 2, 3, 1); } }
  },
  well: (c) => {
    const [cx, cy, rx, ry] = [20, 45, 17, 7];
    // Down inside: the far wall, then black water with a scrap of sky.
    stones(c, R.stone, cx - 14, cy - 6, 28, 13, 4, 6, 'wellin', (i, j) => { const u = (i + 0.5 - 14) / 14; const y = j - 6; return u * u + (y / 5.4) ** 2 > 1 ? null : [Math.asin(u) * 14, j + 5.4 * Math.sqrt(1 - u * u), u * 0.8 - 0.2 - j * 0.05]; }, 1.7);
    field(c, R.water, cx - 9, cy + 1, 18, 6, (i, j) => (((i - 8.5) / 9) ** 2 + ((j - 2.5) / 3) ** 2 > 1 ? null : j < 2 ? 0 : i > 4 && i < 9 ? 3.6 : 1));
    stones(c, R.stone, cx - rx, cy, rx * 2, ry + 17, 5, 7, 'well', round(rx, ry, 16), 3);
    rim(c, R.stone, cx, cy, rx, ry, 13, 4.4, 17, 'well', 3.9);
    // Moss where the sun does not get to it.
    for (const [x, y] of [[29, 60], [33, 56], [25, 63]] as const) { px(c, R.leaf[2], x, y, 3, 1); px(c, R.leaf[3], x, y - 1, 2, 1); px(c, R.leaf[4], x, y - 2); }
    for (const x of [4, 33]) boards(c, R.wood, x, 26, 3, 20, { v: true, b: 3, t: 3 });
    // Windlass, rope and bucket.
    field(c, R.plank, 7, 29, 26, 4, (_, j) => (j === 0 ? 4.4 : j === 3 ? 1 : 3)); field(c, R.sand, 16, 28, 8, 6, (i, j) => (i % 2 ? 4.4 : 2.2) - (j === 5 ? 1.4 : 0) + (j === 0 ? 0.6 : 0));
    px(c, R.iron[3], 36, 29, 2, 1); px(c, R.iron[3], 38, 29, 1, 5); px(c, R.iron[4], 38, 34, 3, 1);
    rope(c, R.sand, 20, 34, 20, 40, 0); px(c, R.sand[2], 21, 34, 1, 6);
    dots(c, 15, 38, { '012345': R.plank, abcdef: R.iron }, `
      ...ee.ee...
      ..e.....d..
      .454444433.
      .411111113.
      .454344332.
      .fedddccbb.
      ..4344332..
      ..4343322..
      ...33322...`);
    // A little gabled roof, a tile missing.
    tiles(c, R.roofRed, 0, 9, 41, 18, 6, 4, 'well', (i, j) => i >= 5 - (j >> 2) && i < 36 + (j >> 2));
    field(c, R.wood, 25, 18, 5, 3, (i, j) => (j === 0 ? 0 : 1 + (i % 2)));
    field(c, R.roofRed, 4, 6, 33, 4, (i, j) => (j === 0 ? 5 : j === 3 ? 0.6 : i % 6 === 5 ? 1 : 3.7 - j * 0.4));
    px(c, R.wood[1], 1, 27, 39, 1);
    leaves(c, R.leaf, 5, 65, 5, 3, 'wellfoot'); bloom(c, R.cloth, 2, 62); bloom(c, R.blossom, 7, 63);
  },
  sign: (c) => {
    boards(c, R.wood, 10, 27, 4, 41, { v: true, b: 4, t: 3 });
    dots(c, 10, 24, { '012345': R.wood }, `
      .44.
      4543
      3432`);
    const arm = (x: number, y: number, w: number, left: boolean, k: Ramp): void => {
      field(c, k, x, y, w, 8, (i, j) => { const e = left ? i : w - 1 - i; const cut = Math.abs(j - 3.5) - 0.5; return e < cut ? null : j === 0 ? 4.8 : j === 7 ? 1.4 : 3.4 - ((i * 3 + j * 7) % 11 < 2 ? 1 : 0) + (j === 1 ? 0.6 : 0); });
      px(c, k[0]!, x + (left ? 5 : 3), y + 2, w - 9, 1); px(c, k[0]!, x + (left ? 5 : 3), y + 4, Math.floor((w - 8) * 0.6), 1);
      px(c, R.iron[4], 11, y + 1); px(c, R.iron[1], 11, y + 2); px(c, R.iron[4], 12, y + 5); px(c, R.iron[1], 12, y + 6);
    };
    arm(1, 29, 21, true, R.plank); arm(3, 39, 21, false, R.wood); arm(2, 49, 18, true, R.plank);
    leaves(c, R.leaf, 12, 65, 8, 3, 'sign'); blooms(c, 12, 65, 7, 2, 4, 'sign', [R.gold, R.cloth, R.red]);
  },
  laundry: (c) => {
    for (const x of [4, 50]) { rod(c, R.wood, x, 31, 3, 37, 3); px(c, R.wood[4], x - 2, 33, 6, 1); px(c, R.wood[1], x - 2, 34, 6, 1); tuft(c, x - 2); }
    rope(c, R.cloth, 6, 33, 51, 33, 4);
    // Shirts and sheets with a breath of wind under them.
    const hang = (x: number, y: number, w: number, h: number, k: Ramp, shirt = false): void => {
      field(c, k, x - (shirt ? 2 : 0), y, w + (shirt ? 4 : 0), h, (i, j) => {
        const m = i - (shirt ? 2 : 0);
        const wave = Math.sin(m * 1.1 + j * 0.25);
        if (shirt && j > 4 && (m < 0 || m >= w)) return null;
        if (shirt && j === 0 && m > 1 && m < w - 2) return null;
        if (j >= h - 1 && wave < 0) return null;
        return 3.6 + wave * 0.9 - (m / w) * 0.6 - (shirt && (m === 0 || m === w - 1) && j < 5 ? 1.4 : 0) - (j === h - 1 ? 0.6 : 0);
      });
      px(c, R.wood[4], x + 1, y - 2, 1, 3); px(c, R.wood[4], x + w - 2, y - 2, 1, 3);
    };
    hang(9, 36, 11, 20, R.cloth); hang(23, 37, 8, 13, R.blue, true); hang(35, 37, 7, 12, R.red, true); hang(44, 35, 5, 16, R.gold);
    px(c, R.red[3], 10, 40, 9, 1); px(c, R.red[3], 10, 42, 9, 1);
    px(c, R.cloth[4], 26, 40); px(c, R.cloth[4], 26, 43); px(c, R.cloth[4], 26, 46); px(c, R.blue[1], 28, 44, 3, 3); px(c, R.blue[4], 28, 44, 2, 2);
    dots(c, 20, 61, { '012345': R.wood, abcdef: R.cloth }, `
      ...eff.ffe...
      ..effeefeed..
      45555555544443
      .434343434332.
      .343434343322.
      .434343434332.
      ..2222222211..`);
  },
  bench: (c) => {
    // Slats between two iron ends that curl like ferns.
    for (const y of [47, 51]) boards(c, R.plank, 5, y, 30, 4, { b: 4, t: 3.2, key: 'back' });
    px(c, R.wood[0], 6, 55, 28, 3);
    boards(c, R.plank, 4, 57, 32, 5, { b: 2, t: 3.9, key: 'seat' });
    px(c, R.plank[1], 5, 62, 30, 1);
    for (const x of [3, 32]) dots(c, x, 45, { '012345': R.iron }, `
      .343.
      3..32
      34.32
      .3332
      ...32
      ...32
      .3432
      34432
      3...3
      3...2
      .3332
      ..32.
      ..32.
      ..32.
      ..32.
      ..32.
      ..32.
      .332.
      3..32
      3..22
      .32.1
      3...2
      3...1`);
    tuft(c, 15); tuft(c, 34);
  },
};

// ---- Clutter: what people leave standing about. ----

const RUST: Ramp = [R.wood[0], R.brick[1], R.autumn[1], R.autumn[2], R.autumn[3], R.autumn[4]];
const CLAY = R.brick;
const STEEL: Ramp = ['#2a2a44', '#454a68', '#6a7490', '#94a2b4', '#bccad0', '#e4eeec'];
const INKY: Ramp = ['#120e22', '#1e1a36', '#2e2a4c', '#454268', '#6a688c', '#9a9ab4'];
/** A thrown pot: rim, shoulder, narrow foot. */
function pot(c: Ctx, k: Ramp, cx: number, top: number, r: number, h: number): void {
  field(c, k, cx - r, top + 3, r * 2, h - 3, (i, j) => { const w = r - 0.5 - (j / h) * r * 0.45; const u = (i + 0.5 - r) / w; return Math.abs(u) > 1 ? null : turn(u) - 0.4 - (j === 0 ? 1.4 : 0) - (j === h - 4 ? 0.8 : 0) - ((i * 5 + j * 3) % 17 === 0 ? 1 : 0); });
  field(c, k, cx - r - 1, top, r * 2 + 2, 3, (i, j) => turn(((i + 0.5) / (r * 2 + 2)) * 2 - 1) + (j === 0 ? 0.9 : j === 2 ? -1.2 : 0));
}
/** A cart wheel seen from the side: felloes, spokes, an iron tyre. */
function wheel(c: Ctx, cx: number, cy: number, r: number, spokes = 8, k: Ramp = R.plank): void {
  field(c, R.wood, cx - r + 2, cy - r + 2, r * 2 - 3, r * 2 - 3, (i, j) => (Math.hypot(i - r + 2, j - r + 2) < r - 1.5 ? 0 : null));
  for (let s = 0; s < spokes; s++) { const a = (s / spokes) * Math.PI * 2 + 0.2; for (let d = 1; d < r - 1; d++) px(c, k[Math.sin(a) < 0.3 ? 4 : 2]!, cx + Math.cos(a) * d, cy + Math.sin(a) * d); }
  hoop(c, k, cx, cy, r - 1, 3.2, 2);
  hoop(c, R.iron, cx, cy, r, 2.4);
  px(c, R.iron[2], cx - 1, cy - 1, 3, 3); px(c, R.iron[4], cx - 1, cy - 1, 2, 1); px(c, R.iron[0], cx + 1, cy + 1);
}
const flowerbox = (c: Ctx, x: number, w: number, key: string): void => {
  leaves(c, R.leaf, x + w / 2, 55, w / 2, 6, key);
  blooms(c, x + w / 2, 54, w / 2 - 2, 4.5, Math.round(w / 2.6), key);
  crate(c, x, 57, w, 9, key, { top: 1 });
  px(c, R.soil[1], x + 1, 57, w - 2, 1);
  for (const e of [x + 1, x + w - 4]) px(c, R.wood[1], e, 66, 3, 2);
  leaves(c, R.leaf, x + 5, 59, 3, 2, `${key}a`, 0.8); leaves(c, R.leaf, x + w - 6, 60, 3, 3, `${key}b`, 0.8);
};
const fence = (end: boolean): Art => (c) => {
  // Rails run out of both sides at the same height, so that fences of any length join.
  for (const y of [50, 58]) {
    field(c, R.plank, 4, y, 16, 5, (i, j) => (j === 0 ? 4.6 : j === 4 ? 0.8 : 3 - (j - 1) * 0.4 + ((i * 3 + j * 5 + y) % 13 < 3 ? -0.9 : (i + j * 7 + y) % 9 === 0 ? 0.8 : 0)));
    px(c, R.plank[0], 4, y + 5, 16, 1); px(c, R.plank[0], 4, y - 1, 16, 1);
  }
  const [x, w, y] = end ? [8, 8, 39] : [9, 6, 43];
  px(c, R.plank[0], x - 1, y, w + 2, 24);
  field(c, R.plank, x, y, w, 68 - y, (i, j) => (j === 0 && (i === 0 || i === w - 1) ? null : 4 - (i * 3.3) / w + (i === 0 ? 0.6 : 0) + ((i * 5 + (j >> 1) * 3) % 11 < 2 ? -1.2 : 0) - (j > 64 - y ? 0.8 : 0)));
  // The sawn end, with its rings.
  dots(c, x, y - 2, { '012345': R.plank }, end ? `
    .444433.
    45533443
    45353343
    44533442
    .433332.` : `
    .4443.
    453543
    443442
    .3322.`);
  for (const r of [52, 60]) { px(c, R.iron[1], x + (w >> 1) - 1, r, 2, 2); px(c, R.iron[4], x + (w >> 1) - 1, r); }
  if (end) { px(c, R.sand[4], x, 45, w, 1); px(c, R.sand[3], x, 46, w, 2); px(c, R.sand[1], x, 47, w, 1); }
  tuft(c, x - 3); if (end) tuft(c, x + 5);
};
const table = (c: Ctx, cx: number): void => {
  field(c, R.cloth, cx - 11, 45, 22, 13, (i, j) => { const u = (i - 10.5) / 11; const e = 4 * Math.sqrt(1 - u * u); if (j - 4 < -e) return null; const v = j - 4 - e; return v < 0 ? 4.7 - (i / 22) * 0.6 : v > 5 + (i % 6 < 3 ? 1 : 0) ? null : turn(u) - 0.4 - (i % 6 === 4 ? 1.2 : i % 6 === 0 ? -0.7 : 0); });
  field(c, R.red, cx - 11, 45, 22, 13, (i, j) => { const u = (i - 10.5) / 11; const v = j - 4 - Math.round(4 * Math.sqrt(1 - u * u)); return v === 3 ? 3.4 - u : null; });
  rod(c, R.iron, cx - 1, 58, 2, 6, 3); dots(c, cx - 6, 63, { '012345': R.iron }, `
    ....3432....
    ..333.2222..
    .33..32..22.
    33...32...11`);
};
const tabby = (k: Ramp, eye: string): Art => (c) => dots(c, 4, 48, { '012345': k, w: ['#fffaea'], n: ['#e294ca'], e: [eye] }, `
  .4......3....
  .54....43....
  .4n4444n3....
  .443434332...
  4444444433...
  4eb4443eb3...
  44wwnww432...
  .4wwwww32.33.
  ..34ww332.443
  ..45443322.32
  .4554343322.3
  .454433332232
  .4w5443233232
  45ww443322232
  45ww4433322322
  454w443323322.
  454443433332..
  444443433322..
  .ww4.ww33332..
  .www.www222...`.replaceAll('b', '0'));

const THINGS: Record<Clutter, Art> = {
  barrel: (c) => { barrel(c, 12, 67, 9, 23, 'b1'); px(c, R.wood[0], 11, 57, 2, 2); tuft(c, 1); },
  'barrel-open': (c) => {
    barrel(c, 12, 67, 9, 22, 'b2', { open: true });
    field(c, R.water, 5, 46, 14, 6, (i, j) => (((i - 6.5) / 7) ** 2 + ((j - 2.5) / 2.7) ** 2 > 1 ? null : j < 1 ? 0.8 : (i + j * 2) % 9 < 3 ? 4.6 : 2.6));
    dots(c, 13, 45, { '012345': R.leaf }, `
      .45..
      4543.
      .33.2`);
    // A dipper hooked over the edge.
    px(c, R.iron[4], 3, 43, 1, 6); px(c, R.iron[5], 3, 43, 2, 1); px(c, R.iron[3], 2, 49, 4, 3); px(c, R.iron[5], 2, 49, 3, 1);
  },
  pot: (c) => {
    pot(c, CLAY, 9, 52, 7, 16); pot(c, CLAY, 18, 59, 4, 9);
    px(c, CLAY[0], 4, 53, 10, 1); px(c, CLAY[5], 3, 52, 9, 1); px(c, CLAY[5], 6, 59, 5, 1); px(c, CLAY[1], 6, 60, 5, 1);
    leaves(c, R.leafCool, 18, 56, 3, 4, 'pot');
  },
  'pot-flower': (c) => { leaves(c, R.leaf, 12, 48, 8, 8, 'potf'); blooms(c, 12, 46, 7, 6, 8, 'potf', [R.red, R.blossom, R.cloth]); pot(c, CLAY, 12, 54, 7, 14); leaves(c, R.leaf, 6, 56, 2, 3, 'potg', 0.9); bloom(c, R.red, 16, 55); },
  planter: (c) => flowerbox(c, 1, 23, 'planter'),
  fence: fence(false),
  'fence-post': fence(true),
  handcart: (c) => {
    // Two wheels, long shafts, and a load that was meant to be sold by noon.
    boards(c, R.wood, 34, 53, 15, 3, { b: 3, t: 3.4 });
    for (const [x, y] of [[9, 40], [16, 38], [23, 40], [29, 41]] as const) cabbage(c, x - 2, y);
    for (const [x, y] of [[8, 44], [14, 44], [20, 44], [26, 44]] as const) tomato(c, x, y, x % 4 ? R.red : R.autumn);
    crate(c, 4, 47, 32, 9, 'cart', { top: 1 });
    rod(c, R.wood, 32, 57, 2, 10, 2.8);
    wheel(c, 17, 58, 9, 10);
  },
  barrow: (c) => {
    leaves(c, R.leaf, 14, 48, 9, 5, 'barrow'); blooms(c, 14, 47, 8, 4, 7, 'barrow');
    field(c, R.plank, 3, 50, 24, 9, (i, j) => { const e = j * 0.7; return i < e || i > 23 - e * 0.6 ? null : j === 0 ? 5 : j % 3 === 2 ? 1.4 : 3.4 + ((i * 3 + j * 7) % 13 < 3 ? -0.9 : 0) - (i > 20 ? 1 : 0); });
    boards(c, R.wood, 14, 57, 20, 2, { b: 2, t: 3.4 }); px(c, R.wood[3], 24, 59, 2, 8); px(c, R.wood[1], 26, 59, 1, 8);
    wheel(c, 8, 61, 6, 6);
  },
  sacks: (c) => {
    const sack = (x: number, y: number, w: number, h: number, key: string): void => {
      const n = noise(key);
      field(c, R.sand, x, y, w, h, (i, j) => {
        const u = ((i + 0.5) / w) * 2 - 1;
        const v = (j / (h - 1)) * 2 - 1;
        if (Math.abs(u) ** 2.6 + Math.abs(v) ** 3.4 > 1) return null;
        return turn(u) - 0.6 - v * 0.8 - ((i + j) % 2 && n(i >> 1, j >> 1) > 0.6 ? 0.8 : 0) + (n(i >> 2, j >> 2) > 0.8 ? 0.7 : 0);
      });
      dots(c, x + (w >> 1) - 3, y - 3, { '012345': R.sand, r: [R.red[2]] }, `
        .4.44.
        454543
        .rrrr.`);
    };
    sack(11, 47, 13, 13, 's1'); sack(1, 54, 14, 14, 's2'); sack(13, 57, 13, 11, 's3');
    dots(c, 4, 60, { '012345': R.sand }, `
      .11.1.
      1..1.1
      .1.1.1
      ..11..`);
    for (const [x, y] of [[0, 67], [15, 67], [9, 67], [27, 67]] as const) px(c, R.gold[4], x, y);
  },
  bucket: (c) => {
    field(c, R.iron, 5, 54, 14, 14, (i, j) => { const w = 7 - j * 0.14; const u = (i - 6.5) / w; const v = j - Math.round(2 * Math.sqrt(Math.max(0, 1 - u * u))); return Math.abs(u) > 1 || v < 0 || v > 11 ? null : turn(u) + 0.4 - (v === 3 || v === 9 ? 1.6 : v === 4 || v === 10 ? -0.6 : 0); });
    field(c, R.water, 5, 52, 14, 5, (i, j) => { const d = ((i - 6.5) / 7) ** 2 + ((j - 2) / 2.4) ** 2; return d > 1 ? null : j === 0 ? 0 : i > 3 && i < 8 ? 4.6 : 2.6; });
    hoop(c, R.iron, 12, 51, 7, 3.4); field(c, R.iron, 5, 52, 14, 5, (i, j) => { const d = ((i - 6.5) / 7) ** 2 + ((j - 2) / 2.4) ** 2; return d > 1 || d < 0.72 ? null : 4.6; });
    px(c, R.wood[3], 9, 43, 7, 2); px(c, R.wood[5], 9, 43, 6, 1);
  },
  bin: (c) => {
    field(c, R.roofGreen, 4, 48, 17, 20, (i, j) => { const u = (i - 8) / (8.5 - j * 0.05); const v = j - Math.round(2 * Math.sqrt(Math.max(0, 1 - u * u))); return Math.abs(u) > 1 || v > 17 ? null : turn(u) - 0.2 - (i % 4 === 3 ? 1.4 : i % 4 === 0 ? -0.5 : 0) - (v < 2 ? 1 : 0) + (v === 9 ? 0.9 : v === 10 ? -1 : 0); });
    field(c, R.roofGreen, 3, 41, 19, 9, (i, j) => { const d = ((i - 9) / 9.6) ** 2 + ((j - 4.5) / 4.6) ** 2; return d > 1 ? null : 4.5 - i * 0.1 - (j > 6 ? 1.4 : 0) - (d > 0.5 && d < 0.64 ? 1.2 : 0); });
    px(c, R.iron[4], 9, 41, 7, 1); px(c, R.iron[2], 9, 42, 1, 2); px(c, R.iron[2], 15, 42, 1, 2);
    px(c, R.cloth[4], 19, 47, 4, 3); px(c, R.cloth[2], 21, 50, 2, 2); px(c, R.red[3], 2, 48, 3, 2);
  },
  mailbox: (c) => {
    field(c, R.red, 5, 38, 15, 30, (i, j) => {
      const u = (i - 7) / (j > 4 && j < 8 ? 7.6 : j > 26 ? 7.6 : 6.4);
      if (Math.abs(u) > 1 || (j < 5 && u * u + ((5 - j) / 5.4) ** 2 > 1)) return null;
      return turn(u) - (j < 5 ? j * -0.1 : 0) - (j === 8 ? 1.8 : j === 5 ? -0.9 : j === 7 ? 0.5 : j === 27 ? -0.8 : j === 26 ? 1.4 : 0) - (i % 5 === 1 && j > 18 && j < 26 ? 0.8 : 0);
    });
    px(c, R.iron[0], 8, 48, 8, 2); px(c, R.gold[3], 8, 47, 8, 1); px(c, R.cloth[5], 11, 48, 5, 1);
    dots(c, 8, 52, { '012345': R.gold }, `
      .44.33..
      45544332
      ..4433..
      ...33...`);
    px(c, R.cloth[4], 9, 57, 6, 3); px(c, R.cloth[1], 10, 58, 4, 1);
  },
  woodpile: (c) => {
    const n = noise('woodpile');
    field(c, R.wood, 2, 47, 36, 20, () => 0);
    const logs: Array<[number, number, number]> = [];
    for (let row = 0; row < 4; row++) for (let i = 0; i < 6; i++) { const x = 5 + i * 6 + (row & 1) * 3; if (x < 38 - (row === 3 ? 4 : 0) && !(row === 3 && i === 0)) logs.push([x, 64 - row * 5, n(i, row) > 0.7 ? 2 : 3]); }
    for (const [x, y, r] of logs) {
      field(c, R.bark, x - r, y - r, r * 2 + 1, r * 2 + 1, (i, j) => (Math.hypot(i - r, j - r) > r + 0.3 ? null : i + j < r * 1.6 ? 4 : 1.8));
      field(c, R.plank, x - r + 1, y - r + 1, r * 2 - 1, r * 2 - 1, (i, j) => { const d = Math.hypot(i - r + 1, j - r + 1); return d > r - 0.4 ? null : (d < 0.5 ? 2.2 : d > 1.2 ? 4.5 : 3.6) + (n(x, y) - 0.5) - (i > j + 1 ? 0 : i + j > r + 1 ? 0.8 : 0); });
    }
    for (const x of [1, 38]) { rod(c, R.wood, x, 44, 2, 24, 3.4); }
    // An axe left in the top log.
    dots(c, 20, 37, { '012345': R.iron, abcdef: R.wood }, `
      .....454.
      ..e.55432
      .edc5443.
      .dc..33..
      .ec......
      .ec......
      .dc......
      .db......`);
    tuft(c, 0); tuft(c, 34);
  },
  bollard: (c) => {
    stones(c, R.stone, 5, 64, 15, 4, 4, 5, 'bollard', flat, 3.4);
    field(c, R.iron, 7, 45, 11, 20, (i, j) => { const w = j < 6 ? 4.4 * Math.sqrt(Math.max(0.05, 1 - ((j - 4) / 4.4) ** 2)) + (j > 4 ? 1 : 0) : j < 9 ? 3 : j > 16 ? 5.4 : 3.6 + (j - 9) * 0.1; const u = (i - 5) / w; return Math.abs(u) > 1 ? null : turn(u) - (j === 9 ? 1.4 : j === 7 ? -0.8 : j === 16 ? 1.2 : 0); });
    px(c, R.gold[4], 9, 54, 6, 1); px(c, R.gold[2], 9, 55, 7, 1);
  },
  bicycle: (c) => {
    // Leant against nothing in particular, bread for the evening in the basket.
    for (const x of [9, 29]) {
      field(c, R.iron, x - 5, 54, 11, 11, (i, j) => (((i - 5) * (j - 5) === 0 || Math.abs(i - 5) === Math.abs(j - 5)) && Math.hypot(i - 5, j - 5) < 6 ? 4 : null));
      hoop(c, R.iron, x, 60, 7, 1.6); hoop(c, R.iron, x, 60, 6, 4);
      px(c, R.iron[5], x, 60);
    }
    const line = (x0: number, y0: number, x1: number, y1: number, k: Ramp = R.leafCool): void => { const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)); for (let i = 0; i <= n; i++) { px(c, k[4]!, x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n); px(c, k[2]!, x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n + 1); } };
    line(29, 59, 24, 48); line(24, 49, 13, 49); line(19, 60, 13, 49); line(19, 60, 24, 49); line(19, 60, 29, 60); line(9, 59, 13, 47);
    px(c, R.wood[4], 21, 46, 8, 1); px(c, R.wood[2], 21, 47, 8, 1); px(c, R.wood[1], 25, 48, 3, 1);
    px(c, R.iron[5], 11, 43, 5, 1); px(c, R.iron[3], 13, 44, 1, 4); px(c, R.wood[2], 15, 43, 3, 2);
    field(c, R.wood, 3, 45, 9, 7, (i, j) => 4.4 - i * 0.2 - ((i + j) % 2 ? 1.4 : 0) + (j === 0 ? 1 : 0));
    field(c, R.wood, 5, 38, 2, 8, (i, j) => 5 - i - (j % 3 === 2 ? 1.4 : 0)); field(c, R.wood, 8, 40, 2, 6, (i, j) => 5 - i - (j % 3 === 1 ? 1.4 : 0)); leaves(c, R.leaf, 10, 44, 2, 2, 'bike');
    hoop(c, R.iron, 19, 60, 2, 3.4); px(c, R.red[4], 36, 53, 1, 2);
  },
  'cafe-table': (c) => {
    table(c, 12);
    dots(c, 4, 39, { '012345': R.cloth, abcdef: R.blue, r: [R.red[3]], g: [R.leaf[3]], s: [R.wood[1]] }, `
      ..........r.r...
      ...........r.r..
      ...........gg...
      .sssss....eg....
      455554....ed....
      45554.4...edc...
      34433.4..eddc...
      .5555554..cb....`);
  },
  'cafe-chair': (c) => {
    dots(c, 5, 46, { '012345': R.wood, abcdef: R.iron }, `
      ...455443...
      ..45....32..
      .44.4.3..32.
      .4..4.3...2.
      .4.4.3.3..2.
      .4..4.3...2.
      .43.4.3..32.
      ..4......2..
      ..4......2..
      .4555554443.
      455555444433
      244444333322
      .2222222111.
      .43......32.
      .4.43332..2.
      .4........2.
      43........32
      4..4....3..2
      4..4....3..2
      4..3....2..2
      3..3....2..2
      ...3....2...`);
    field(c, R.red, 6, 54, 10, 3, (i, j) => (j === 0 ? 4.6 : j === 2 ? 2 : 3.4) - i * 0.08);
  },
  parasol: (c) => {
    rod(c, R.wood, 19, 30, 2, 26, 3.4);
    table(c, 20);
    for (const [k, odd] of [[R.red, 0], [R.cloth, 1]] as const)
      field(c, k, 0, 13, 40, 24, (i, j) => {
        const [x, y] = [i + 0.5 - 20, j];
        const f = j / 17;
        const w = 20 * Math.sin(Math.min(1, f) * 1.571);
        const edge = 3.2 * Math.sqrt(Math.max(0, 1 - (x / 20) ** 2));
        if (Math.abs(x) > w && j < 17) return null;
        if (j >= 14 + edge + (j > 0 ? 3 : 0)) return null;
        if (j >= 17 && Math.abs(x) > 19.5) return null;
        const p = (Math.asin(Math.max(-1, Math.min(1, x / Math.max(1, w)))) / 1.571 + 1) * 4;
        const s = Math.min(7, Math.floor(p));
        if ((s & 1) !== odd) return null;
        const hem = y >= 14 + edge;
        if (hem && y >= 16 + edge && (p - s < 0.18 || p - s > 0.82)) return null;
        return turn(x / 21) + 0.4 - f * 0.4 - (p - s > 0.8 ? 1 : 0) + (p - s < 0.18 ? 0.5 : 0) - (hem ? 1 : 0);
      });
    ball(c, R.gold, 20, 11, 2, 2, 'knob');
    dots(c, 12, 42, { '012345': R.cloth, abcdef: R.autumn }, `
      .......ed..
      4.4....ed..
      454....ed..
      .3....eddc.
      .4....eddc.
      343...ddcb.`);
  },
  beehive: (c) => {
    for (const x of [4, 18]) rod(c, R.wood, x, 60, 3, 8, 3);
    boards(c, R.gold, 3, 47, 19, 15, { b: 5, t: 2.6, key: 'hive' });
    for (const y of [51, 56]) px(c, R.wood[1], 3, y, 19, 1);
    px(c, R.wood[4], 2, 61, 21, 1); px(c, R.wood[2], 2, 62, 21, 2);
    px(c, R.night[0], 8, 58, 9, 2); px(c, R.wood[5], 7, 60, 11, 1);
    boards(c, R.plank, 1, 41, 23, 6, { b: 3, t: 3.6 }); px(c, R.plank[5], 2, 40, 21, 1); px(c, R.plank[1], 1, 46, 23, 1);
    for (const [x, y] of [[4, 55], [16, 53], [20, 36], [1, 50], [10, 57]] as const) { px(c, R.gold[4], x, y, 1, 1); px(c, R.night[0], x + 1, y); px(c, R.gold[3], x + 2, y); px(c, R.cloth[5], x + 1, y - 1); }
    dots(c, 14, 48, { '012345': R.gold }, `
      .55.
      5445
      .55.`);
    leaves(c, R.leaf, 4, 65, 4, 3, 'hive'); bloom(c, R.blossom, 2, 62); bloom(c, R.blue, 19, 64);
  },
  statue: (c) => {
    // Somebody important once, holding up a wheatsheaf. The birds have opinions.
    stones(c, R.stone, 1, 59, 23, 9, 5, 9, 'statue', flat, 3.3); px(c, R.stone[5], 0, 58, 24, 1); px(c, R.stone[3], 0, 59, 25, 1); px(c, R.stone[1], 1, 60, 23, 1);
    px(c, R.gold[2], 8, 62, 9, 3); px(c, R.gold[4], 8, 62, 9, 1); px(c, R.gold[0], 10, 63, 5, 1);
    dots(c, 1, 13, { '012345': R.roofGreen, w: [R.cloth[5]] }, `
      ...45.4..............
      ..4545.4.............
      ..454543.............
      ...45433....ww.......
      ....433....4444......
      ....34....454432.....
      ....43....454332.....
      ....443...443321.....
      ....443....4332......
      .....443...3432......
      .....4433454443322...
      ......44345554433322.
      .......34455443332332
      ........4455434321332
      ........4454433321.32
      ........4454343321.32
      ........4545433321.32
      ........3454433221321
      .......13333222211321
      .......4544334322133.
      .......4544334322112.
      ......45443343322111.
      ......45443343322211.
      ......45443343332211.
      ......45443433332211.
      .....454434433332211.
      .....454434433322211.
      .....4544344333322111
      ....45443443333222111
      ....45443443333322111
      ....454434433333221111
      ....454344433333222111
      ...4544344433333322111
      ...4543344333333222111
      ...4544344333333322111
      ...3443343333332222111
      ....333332222221111110
      ...4554....44322......
      ..455433..4443322.....
      ..3333222.33322221....
      .44444444433333333222.
      .33333322222222211111.
      .22222222111111111111.
      .44444433333333322222.
      .33333322222222211111.`);
    dots(c, 10, 14, { '012345': R.roofGreen }, `
      ..3443...
      .455433..
      35333332.
      34555432.
      .4155132.
      .4554332.
      .3543322.
      ..34432..`);
    leaves(c, R.leaf, 4, 66, 4, 2, 'stat');
  },
  hay: (c) => {
    const n = noise('hay');
    field(c, R.gold, 2, 47, 27, 21, (i, j) => {
      if ((i === 0 || i === 26) && (j === 0 || j === 20)) return null;
      const top = j < 6;
      const g = top ? n((i + j * 2) >> 2, j) : n(i >> 2, j + ((i * 3) >> 3));
      return (top ? 4.2 : 3) + (g > 0.7 ? 1 : g < 0.3 ? -1.1 : 0) - (i > 22 ? 0.8 : 0) - (j > 17 ? 0.9 : 0) - (j === 6 ? 1 : 0);
    });
    for (const x of [9, 21]) { px(c, R.red[2], x, 47, 1, 6); px(c, R.red[1], x, 53, 1, 15); }
    const r = rngFor('straw');
    for (let i = 0; i < 26; i++) { const [x, y] = [1 + r() * 28, r() < 0.3 ? 45 + r() * 3 : 62 + r() * 6]; px(c, R.gold[3 + Math.floor(r() * 2)]!, x, y, 3, 1); }
  },
  ladder: (c) => {
    for (let y = 12; y < 68; y++) { const s = Math.round((68 - y) * 0.08); px(c, R.plank[4], 5 + s, y); px(c, R.plank[2], 6 + s, y); px(c, R.plank[3], 16 + s, y); px(c, R.plank[1], 17 + s, y); if (y % 6 === 2) { px(c, R.plank[5], 7 + s, y, 9, 1); px(c, R.plank[2], 7 + s, y + 1, 9, 1); } }
  },
  rope: (c) => {
    for (let n = 0; n < 4; n++) field(c, R.sand, 2, 57 - n * 3, 21, 11, (i, j) => { const d = ((i - 10) / (10.4 - n * 0.3)) ** 2 + ((j - 5) / 5.4) ** 2; return d > 1 ? null : d < 0.3 ? (n === 3 ? 0 : null) : 3.7 - (i - 10) * 0.06 - ((i + (j > 5 ? j : -j) + 40) % 4 === 0 ? 1.8 : 0) + (j < 4 ? 0.4 : 0) - (j > 8 ? 0.9 : 0); });
    rope(c, R.sand, 20, 63, 30, 66, 2, 2);
  },
  anchor: (c) => dots(c, 1, 42, { '012345': RUST, abcdef: R.iron }, `
      ..........444...........
      .........4...3..........
      .........4...3..........
      ..........443...........
      .....e.ffffeeeeddd.c....
      ....eeeeeeddddddcccbb...
      .....c....543.....b.....
      ..........443...........
      ..........453...........
      ..........443...........
      ..........543...........
      ..........443...........
      ..........443...........
      ..........453...........
      ..........443...........
      ...4......443......4....
      ..444.....543.....443...
      .45544....443....44332..
      4455444...443...4443332.
      ..444.....443.....322...
      ..3443....543....3322...
      ...3443...443...3322....
      ....344444543333322.....
      .....34444443333322.....
      .......333443222........
      .........3432...........
      ...........2............`),
  rowboat: (c) => {
    // Drawn up on the ground, keel to the left, both oars shipped.
    field(c, R.wood, 1, 46, 58, 14, (i, j) => { const d = ((i - 28.5) / 28.5) ** 2 + ((j - 6) / 6.6) ** 2; return d > 1 ? null : j < 4 ? 1.4 + ((i >> 1) % 6 === 0 ? 1 : 0) : 1 + (j % 2 ? 0.7 : 0) + ((i % 9) < 1 ? 1 : 0); });
    for (const x of [13, 28, 42]) { boards(c, R.plank, x, 47, 6, 11, { v: true, b: 6, t: 3.8 }); }
    field(c, R.plank, 1, 46, 58, 22, (i, j) => {
      const x = (i - 28.5) / 28.7;
      const e = 6.4 * Math.sqrt(Math.max(0, 1 - x * x));
      const v = j - 6 - e;
      const deep = 13 * (1 - Math.abs(x) ** 3.2);
      if (Math.abs(x) > 1 || v < -0.5 || v + e * 0.35 > deep) return null;
      return v < 1 ? 5 : v < 2 ? 1.2 : turn(x) - 0.2 + (Math.floor(v) % 3 === 1 ? 1 : Math.floor(v) % 3 === 0 ? -1.4 : 0) - ((i * 3 + j * 7) % 17 === 0 ? 1 : 0);
    });
    field(c, R.blue, 1, 46, 58, 22, (i, j) => { const x = (i - 28.5) / 28.7; const v = j - 6 - 6.4 * Math.sqrt(Math.max(0, 1 - x * x)); return Math.abs(x) > 0.97 || v < 2 || v >= 5 ? null : v < 3 ? turn(x) + 0.6 : v < 4 ? turn(x) - 0.4 : turn(x) - 1.6; });
    field(c, R.cloth, 1, 45, 58, 12, (i, j) => { const x = (i - 28.5) / 28.7; const e = -6.4 * Math.sqrt(Math.max(0, 1 - x * x)); const v = j - 7 - e; return Math.abs(x) > 0.99 || v < -0.5 || v >= 1.5 ? null : v < 0.5 ? 4.6 : 2.4; });
    for (const [y, s] of [[44, 1], [50, 0]] as const) { px(c, R.wood[5], 8 + s * 4, y, 38, 1); px(c, R.wood[3], 8 + s * 4, y + 1, 38, 1); px(c, R.wood[4], 45 + s * 4, y - 1, 9, 3); px(c, R.red[3], 50 + s * 4, y - 1, 2, 3); }
    rope(c, R.sand, 3, 52, 0, 67, -1);
  },
  nets: (c) => {
    // Hemp, hung over a trestle to dry, corks all along the edge.
    for (const x of [3, 33]) { rod(c, R.wood, x, 44, 3, 24, 3); }
    boards(c, R.wood, 1, 43, 37, 3, { b: 3, t: 3.6 });
    const n = noise('nets');
    const hem = (i: number): number => 15 + Math.round(Math.sin(i * 0.21 + 0.6) * 3.4);
    field(c, R.sand, 5, 44, 29, 22, (i, j) => {
      if (j > hem(i)) return null;
      const s = i + Math.round(Math.sin(j * 0.3) * 1.4);
      const mesh = (s + j) % 4 === 0 || (s - j + 80) % 4 === 0;
      return (mesh ? 4 : 0.8) + Math.sin(i * 0.55) * 0.9 + (j < 2 ? 1 : 0) - (n(i >> 2, j >> 2) > 0.7 ? 0.6 : 0);
    });
    for (let i = 1; i < 29; i += 5) { const y = 44 + hem(i); px(c, i % 2 ? R.red[3] : R.gold[3], 4 + i, y, 4, 3); px(c, i % 2 ? R.red[4] : R.gold[5], 4 + i, y, 3, 1); px(c, i % 2 ? R.red[1] : R.gold[1], 5 + i, y + 2, 3, 1); }
    ball(c, R.leafCool, 29, 63, 4, 4, 'float', 3); px(c, '#ffffff', 27, 61, 2, 1);
    rope(c, R.sand, 6, 66, 22, 66, 1);
  },
  cat: tabby(R.autumn, R.leaf[3]),
  'cat-black': (c) => dots(c, 1, 53, { '012345': INKY, e: [R.gold[4]], n: ['#c46eae'], g: [R.gold[2]] }, `
      3......3...............
      43....34...............
      4n3333n3...............
      43333333....33333......
      433333332.334443333....
      4e0333e02344333333332..
      3333n3332343333323332..
      .3333332334333332233322
      ..2222233333333222333.3
      .g2222gg333333322233323
      .3ggg33333333322223332.
      .33333333333332222332..
      ..222.33332222333332...
      33332333322233333322...
      .222.22222.2222222.....`),
  dog: (c) => dots(c, 1, 45, { '012345': R.wood, w: ['#fffaea'], v: [R.cloth[3]], n: ['#1c1a30'], r: [R.red[3]], p: ['#f88868'], g: [R.gold[4]] }, `
      .......3333...........
      .....34444433.........
      ....3w4444433.........
      ....ww4n443322........
      ..wwww44443322........
      nnwwwwv443.322........
      .nwwvv4433.322........
      ..pvv33332.32.........
      ..p..rrrrr3.........2.
      .....rrgrr33........32
      .....www44333........3
      ....wwwww443333.....33
      ....wwwwv4443333...32.
      ....wwwwv44444333.33..
      ....wwwvv444444333332.
      ....4wwv4344444433322.
      ....44v443344444333222
      ....443343.34444433222
      ....443.33.34444433322
      ....443.33..3444433322
      ....44..33..34443.3322
      ...www.wwv.wwwwvv33322
      ..wwwv.wwv.wwwwv.2222.`),
  chicken: (c) => {
    dots(c, 1, 50, { '012345': R.autumn, r: [R.red[3]], s: [R.red[2]], y: [R.gold[3]], d: [R.gold[2]], n: ['#1c1a30'], w: ['#fffaea'], b: R.roofGreen.slice(1, 2) }, `
      ...r.r..............
      ..rrrrr.............
      ..srr4s.........bb..
      ...4544........bbbb.
      ..4n4543......bb.bb2
      yyy44543.....2bb2.b3
      .dr445543...33bb32.b
      ..r4555443333334433.
      ..s4555554444443433.
      ...455555444444433..
      ...4545543333344432.
      ...44554433333443322
      ....45544443332332..
      ....4444444433322...
      .....444433333222...
      .......33333222.....
      ........y..d........
      .......yyy.ddd......`);
    for (const x of [1, 24, 27]) px(c, R.gold[4], x, 67);
    dots(c, 23, 60, { '012345': R.gold, n: ['#1c1a30'] }, `
      .454..
      4n5443
      244433
      .4443.
      ..2.2.`);
  },
  pigeon: (c) => {
    const L = { '012345': R.iron, abcdef: R.roofGreen, n: [R.autumn[4]], p: [R.blossom[3]], r: [R.red[3]] };
    dots(c, 1, 56, L, `
      ..443......
      .4n443.....
      24444d.....
      ..pdde.....
      ..45ed443..
      .44554443..
      .444544133.
      .3444441433
      ..344444133
      ...33333.223
      ....r.r....`);
    dots(c, 14, 58, L, `
      ......433..
      .....44n43.
      .....d44432
      .....eddp..
      ...4455544.
      ..444454443
      .3314444443
      33141444432
      331.433332.
      2....r.r...`);
  },
  rug: (c) => {
    // Beaten, and laid out in the sun for whoever will buy it.
    field(c, R.red, 4, 46, 32, 21, (i, j) => {
      const e = Math.min(i, 31 - i, j, 20 - j);
      const d = Math.abs(((i + 4) % 12) - 6) + Math.abs(((j + 2) % 12) - 6);
      return (e === 0 ? 1.4 : e === 2 ? 1 : d < 2 ? 4 : d < 4 ? 1.6 : 2.6) + ((i + j) % 2 ? 0.45 : 0);
    });
    field(c, R.gold, 4, 46, 32, 21, (i, j) => { const e = Math.min(i, 31 - i, j, 20 - j); const d = Math.abs(((i + 4) % 12) - 6) + Math.abs(((j + 2) % 12) - 6); return e === 1 || (e > 3 && (d === 4 || d === 0)) ? 3 + ((i + j) % 3 ? 0 : 1) : null; });
    field(c, R.blue, 4, 46, 32, 21, (i, j) => { const e = Math.min(i, 31 - i, j, 20 - j); return e === 3 && (i + j) % 3 ? 3 : null; });
    for (let i = 0; i < 16; i++) { px(c, R.cloth[i % 2 ? 4 : 3], 4 + i * 2, 45); px(c, R.cloth[i % 3 ? 3 : 4], 4 + i * 2, 67); }
  },
  tools: (c) => {
    // Spade, rake and broom, standing in a tub.
    for (const [x, y] of [[5, 38], [11, 35], [18, 40]] as const) rod(c, R.plank, x, y, 2, 58 - y, 3.6);
    dots(c, 3, 33, { '012345': R.wood }, `
      .4443.
      4...3.
      4...3.
      .4433.
      ..43..`);
    dots(c, 8, 28, { '012345': R.iron }, `
      5.5.4.4.
      5.5.4.3.
      5.4.4.3.
      55544433
      ..3432..
      ...43...
      ...32...`);
    dots(c, 15, 30, { '012345': R.gold, r: [R.red[3]] }, `
      .4.45.4.
      45454433
      44543433
      45443432
      44443332
      .344332.
      .rrrrrr.
      ..3322..
      ...32...`);
    barrel(c, 12, 67, 8, 18, 'tools', { open: true, k: R.wood });
  },
  milk: (c) => {
    const churn = (x: number, y: number): void => dots(c, x, y, { '012345': STEEL }, `
      ...3443...
      ..345432..
      ...4432...
      ..345432..
      .35543321.
      3455433321
      2222211110
      4554333221
      4554333221
      4554333221
      4554333221
      3444322211
      2222111110
      4554333221
      4554333221
      .44333221.`);
    churn(1, 48); churn(12, 51);
    px(c, R.cloth[5], 13, 67, 6, 1); tuft(c, 19);
  },
  puddle: (c) => {
    // The sky, lying in the street.
    field(c, R.water, 1, 53, 34, 14, (i, j) => {
      const a = ((i - 13) / 13) ** 2 + ((j - 7) / 5.6) ** 2;
      const b = ((i - 25) / 8.5) ** 2 + ((j - 9) / 3.8) ** 2;
      const d = Math.min(a, b);
      if (d > 1) return null;
      return d > 0.82 ? (j < 7 ? 2 : 4.6) : (i + j * 3) % 23 < 6 && j % 3 === 1 ? 5 : j < 5 ? 2.8 : 3.6 + ((i >> 2) + j) % 5 * 0.1;
    });
    for (const [x, y, w] of [[7, 58, 6], [9, 57, 4], [21, 61, 5], [15, 63, 3]] as const) px(c, '#eefcff', x, y, w, 1);
    dots(c, 24, 58, { '012345': R.autumn }, `
      .45
      343
      .2.`);
  },
  manhole: (c) => {
    field(c, R.iron, 3, 53, 19, 14, (i, j) => {
      const [x, y] = [(i - 9) / 9.6, (j - 6.5) / 6.9];
      const d = x * x + y * y;
      if (d > 1) return null;
      if (d > 0.8) return y < 0 || x < -0.5 ? 1.2 : 4;
      if (d > 0.66) return 1;
      return (i + (j & 1) * 2) % 4 < 2 ? (j % 2 ? 3.6 : 3) : 1.6;
    });
    px(c, R.iron[4], 9, 59, 7, 3); px(c, R.iron[1], 10, 60, 5, 1);
  },
  signboard: (c) => {
    for (const [x, d] of [[3, -1], [20, 1]] as const) { rod(c, R.wood, x, 44, 2, 24, 3); px(c, R.wood[1], x + d, 64, 2, 4); }
    boards(c, R.wood, 2, 40, 21, 24, { v: true, b: 3, t: 3.4 });
    field(c, R.night, 4, 43, 17, 18, (i, j) => 1.6 + ((i * 3 + j * 5) % 17 < 2 ? 0.8 : 0));
    dots(c, 5, 44, { w: ['#f6ecd4'], y: [R.gold[4]], p: [R.blossom[4]], g: [R.leaf[4]] }, `
      .w.w.ww.w.ww.w.
      w.w.w.w.ww.w.w.
      ...............
      .....p.p.......
      ....wwwwww.....
      ....wwwwwww....
      ....wwwwww.w...
      ....wwwwwww....
      .....wwww......
      ...yyyyyyyy....
      ...............
      ..ww.w.www.gg..
      ...............
      .www.ww.w..gg..`);
    px(c, R.wood[5], 2, 40, 20, 1); leaves(c, R.leaf, 4, 39, 4, 2, 'board'); blooms(c, 4, 39, 3, 1, 2, 'board', [R.red]);
  },
  'cellar-door': (c) => {
    // Two leaves lying on a sloped stone kerb.
    stones(c, R.stone, 1, 46, 32, 22, 4, 7, 'cellar', (i, j) => (i > 3 && i < 28 && j > 2 && j < 19 ? null : [i, j, 0]), 3.4);
    boards(c, R.wood, 5, 49, 12, 16, { v: true, b: 4, t: 3 }); boards(c, R.wood, 17, 49, 12, 16, { v: true, b: 4, t: 3.2 });
    px(c, R.wood[0], 16, 49, 1, 16);
    for (const y of [51, 60]) for (const x of [5, 19]) { px(c, R.iron[3], x, y, 10, 1); px(c, R.iron[1], x, y + 1, 10, 1); px(c, R.iron[5], x + 1, y); px(c, R.iron[5], x + 8, y); }
    hoop(c, R.iron, 14, 56, 2, 4); hoop(c, R.iron, 19, 56, 2, 4);
    tuft(c, 0); tuft(c, 29);
  },
  steps: (c) => {
    // A stoop of three slabs, each smaller than the one it lies on, worn hollow where people tread.
    for (const [n, [x, y, w, h]] of ([[1, 50, 35, 14], [5, 46, 27, 12], [9, 42, 19, 10]] as const).entries()) {
      const mark = noise(`steps${n}`);
      field(c, R.sand, x, y, w, h, (i, j) => {
        if ((i === 0 || i === w - 1) && j === 0) return null;
        const worn = ((i - w / 2) / (w * 0.3)) ** 2 + ((j - h + 3) / 3) ** 2 < 1;
        return (j === h - 1 ? 5 : i === 0 || j === 0 ? 5 : i % 13 === 12 - n * 3 ? 2.8 : 4.1 - (i / w) * 0.5) - (worn && j < h - 1 ? 0.8 : 0) - (mark(i >> 1, j) > 0.93 ? 1 : 0);
      });
      stones(c, R.sand, x, y + h, w, 4, 4, 11, `riser${n}`, flat, 1.9);
      px(c, R.sand[0], x, y + h, w, 1);
      // Each slab lays its shadow on the next.
      if (n < 2) { px(c, R.sand[2], x + 4, y + 9, w - 6, 2); }
    }
    pot(c, CLAY, 30, 42, 4, 10); leaves(c, R.leaf, 30, 39, 5, 5, 'step'); blooms(c, 30, 38, 4, 4, 5, 'step', [R.red, R.blossom]);
    tuft(c, 1);
  },
  trough: (c) => {
    field(c, R.water, 5, 52, 30, 5, (i, j) => (j === 0 ? 0.7 : (i + j * 4) % 11 < 4 ? 4.6 : 2.7));
    field(c, R.stone, 2, 50, 36, 8, (i, j) => (i > 2 && i < 33 && j > 1 && j < 6 ? null : (j < 2 || j > 5 ? 4.4 : 3.8) - (i > 33 ? 0.9 : 0) - ((i * 5 + j * 3) % 23 < 2 ? 1 : 0)));
    stones(c, R.stone, 2, 58, 36, 10, 5, 11, 'trough', flat, 2.9);
    // A pump with a curled handle.
    rod(c, R.iron, 31, 34, 4, 17, 3.2); px(c, R.iron[4], 30, 33, 6, 1); ball(c, R.iron, 33, 31, 2, 2, 'pump', 3.4);
    px(c, R.iron[3], 26, 41, 5, 2); px(c, R.iron[2], 26, 43, 2, 2); px(c, R.water[5], 26, 45, 1, 8); px(c, R.water[4], 27, 45, 1, 8); px(c, R.iron[4], 35, 36, 4, 1); px(c, R.iron[3], 38, 37, 1, 10);
    leaves(c, R.leaf, 5, 66, 4, 2, 'trough');
  },
  scarecrow: (c) => {
    rod(c, R.wood, 11, 44, 3, 24, 3);
    dots(c, 0, 24, { '012345': R.gold, abcdef: R.red, w: [R.cloth[4]], n: ['#43201c'], u: [R.blue[1]], v: [R.blue[2]], x: [R.blue[3]], y: [R.blue[4]] }, `
      .........4544...........
      ........455443..........
      ........cbbbbb..........
      .....34555444433322.....
      ....2333333222222211....
      ........wwwwww..........
      .......wwnwwnww.........
      .......wwwwwwww.........
      .......4wnnnnw3.........
      ........4wwww3..........
      .......45344354.........
      45..eeededeeddcddccc..32
      454eeedeeyxxvededcccb332
      54.eedeeexxxvdeddccbb.43
      .5..ccc.exxvvdecbb...3..
      ........xxxxvvu.........
      ........yxxvyvu.........
      ........xxxvvvu.........
      ........xx4xvvu.........
      ........xxxvvvu.........
      ........yxxvvuu.........
      ........xxv.vvu.........
      ........4x4.3v3.........
      .......4543.3433........`);
    tuft(c, 5); tuft(c, 13);
  },
  brazier: (c) => {
    for (const [x, d] of [[5, 1], [18, -1], [12, 0]] as const) for (let y = 55; y < 68; y++) { px(c, R.iron[3], x - d * ((y - 55) >> 2) + d, y); px(c, R.iron[1], x - d * ((y - 55) >> 2) + d + 1, y); }
    dots(c, 4, 35, { '012345': R.gold, abcdef: R.red }, `
      ........d.......
      ...d...ed.......
      .......dde......
      .....dd.eed..d..
      ....de2dee2d....
      ...dde33e33ed...
      ..de2344344e2d..
      ..e234544543ed..
      .de3455555432ed.
      .d23455555543ed.`);
    field(c, R.iron, 3, 45, 18, 12, (i, j) => { const u = (i - 8.5) / (9.2 - j * 0.35); if (Math.abs(u) > 1) return null; return j < 2 ? turn(u) + 0.6 : j > 9 || i % 3 === 0 || j === 6 ? turn(u) - 0.6 : null; });
    field(c, R.autumn, 3, 47, 18, 8, (i, j) => { const u = (i - 8.5) / (8.2 - j * 0.35); return Math.abs(u) > 1 || i % 3 === 0 || j === 4 ? null : 4.6 - j * 0.45 - ((i * 5 + j * 3) % 7 < 3 ? 1.4 : 0); });
  },
  'cabbage-crate': (c) => { px(c, R.soil[0], 3, 52, 22, 6); for (const [x, y] of [[4, 47], [14, 46], [2, 51], [10, 50], [18, 51]] as const) cabbage(c, x, y); crate(c, 2, 56, 24, 11, 'cabbage', { top: 1 }); },
  'apple-crate': (c) => { px(c, R.soil[0], 3, 52, 21, 6); for (const [x, y] of [[6, 48], [11, 47], [16, 48], [3, 52], [8, 51], [13, 52], [18, 51]] as const) apple(c, x, y, x === 8 ? R.gold : R.red); crate(c, 2, 56, 23, 11, 'apple', { top: 1 }); apple(c, 26, 63); },
  'fish-crate': (c) => {
    field(c, R.water, 3, 50, 26, 7, (i, j) => (j === 0 && i % 5 < 2 ? null : 5 - ((i * 7 + j * 11) % 13 === 0 ? 1.4 : 0)));
    fish(c, 3, 47); fish(c, 16, 48, R.autumn); fish(c, 9, 52, R.iron);
    crate(c, 2, 57, 28, 10, 'fishc', { top: 1, k: R.plank });
    px(c, R.water[4], 7, 67, 4, 1); px(c, R.water[5], 22, 67, 3, 1);
  },
  'cable-reel': (c) => {
    // A drum with its cable still on it, seen from one end.
    const disc = (x: number, near: boolean): void => field(c, R.plank, x, 41, 17, 27, (i, j) => {
      const [u, v] = [(i - 8) / 8.4, (j - 13) / 13.4];
      const d = u * u + v * v;
      if (d > 1) return null;
      if (!near) return d > 0.8 && u > 0 ? 2.4 : 1.6;
      if (d < 0.03) return 0;
      if (d < 0.14) return u + v < 0 ? 5 : 3;
      return d > 0.82 ? (u + v < 0 ? 5 : 2) : (i + 1) % 4 === 0 ? 1 : 3.4 + (i % 4 === 0 ? 0.9 : 0) - ((i * 3 + (j >> 1) * 5) % 13 < 3 ? 0.9 : 0);
    });
    disc(15, false);
    field(c, INKY, 9, 44, 15, 21, (i, j) => { const e = Math.round(3 * Math.sqrt(Math.max(0, 1 - ((j - 10) / 10.5) ** 2))); return i > 11 + e ? null : i % 3 === 0 ? 0.6 : 4.6 - j * 0.16; });
    disc(1, true);
    for (const [x, y] of [[9, 46], [9, 62], [4, 54], [14, 54]] as const) { px(c, R.iron[5], x, y); px(c, R.iron[1], x + 1, y + 1); }
    rope(c, INKY, 22, 64, 37, 66, 2, 2);
  },
  pallet: (c) => {
    // Three of them, stacked anyhow: slats, blocks, and the dark between.
    for (const [y, x] of [[61, 2], [55, 4], [49, 1]] as const) {
      px(c, R.wood[0], x + 1, y + 2, 29, 5);
      boards(c, R.plank, x, y, 31, 2, { b: 2, t: 4, key: `p${y}` });
      for (const e of [0, 13, 26]) boards(c, R.wood, x + e, y + 2, 5, 3, { b: 3, t: 3.2, key: `q${y}` });
      boards(c, R.wood, x, y + 5, 31, 2, { b: 2, t: 3, key: `r${y}` });
    }
    for (let i = 0; i < 5; i++) boards(c, R.plank, 1 + i * 6, 43, 5, 6, { v: true, b: 5, t: 4, key: `s${i}` });
    px(c, R.wood[0], 1, 48, 30, 1); for (let i = 0; i < 5; i++) { px(c, R.iron[1], 3 + i * 6, 44); px(c, R.iron[1], 3 + i * 6, 47); }
    tuft(c, 28);
  },
  'oil-drum': (c) => {
    field(c, R.roofBlue, 3, 44, 19, 24, (i, j) => { const u = (i - 9) / 9.5; const v = j - Math.round(3 * Math.sqrt(1 - u * u)); if (v < 0 || v > 20) return null; const rust = Math.sin(i * 0.9 + 2) * 2 + 15; return v > rust ? null : turn(u) - (v === 7 || v === 14 ? 1.6 : v === 6 || v === 13 ? -0.9 : 0); });
    field(c, RUST, 3, 44, 19, 24, (i, j) => { const u = (i - 9) / 9.5; const v = j - Math.round(3 * Math.sqrt(1 - u * u)); const rust = Math.sin(i * 0.9 + 2) * 2 + 15; return v > 20 || v <= rust ? null : turn(u) - ((i * 3 + j) % 5 === 0 ? 1 : 0.2); });
    field(c, R.roofBlue, 3, 41, 19, 7, (i, j) => { const d = ((i - 9) / 9.5) ** 2 + ((j - 3) / 3.4) ** 2; return d > 1 ? null : d > 0.75 ? 5 : 3.4 - i * 0.05; });
    px(c, R.iron[0], 14, 43, 3, 1); px(c, R.iron[5], 7, 44, 2, 1);
    dots(c, 8, 52, { '012345': R.gold }, `
      ...4...
      ..454..
      ..404..
      .45043.
      .44044.
      4440433`);
  },
  gravestone: (c) => {
    stones(c, R.stone, 3, 62, 19, 6, 6, 9, 'graveb', flat, 3.2);
    const n = noise('grave');
    field(c, R.stone, 5, 42, 15, 21, (i, j) => (j < 6 && ((i - 7) / 7.6) ** 2 + ((j - 6) / 6.4) ** 2 > 1 ? null : i === 0 || (j < 6 && ((i - 7) / 6.6) ** 2 + ((j - 6) / 5.2) ** 2 > 1 && i < 10) ? 4.8 : i > 12 ? 2 : 3.3 + (n(i >> 1, j >> 1) > 0.8 ? -0.8 : n(i >> 1, j) > 0.85 ? 0.8 : 0)));
    for (const [x, y, w] of [[9, 51, 7], [8, 54, 9], [10, 57, 5]] as const) { px(c, R.stone[1], x, y, w, 1); px(c, R.stone[5], x, y + 1, w, 1); }
    dots(c, 10, 45, { '012345': R.stone }, `
      ..1..
      .111.
      .515.
      ..1..`);
    leaves(c, R.leaf, 5, 60, 3, 6, 'grave'); px(c, R.leaf[3], 15, 43, 3, 1); px(c, R.leaf[2], 17, 44, 2, 1);
    blooms(c, 16, 65, 5, 2, 4, 'grave', [R.cloth, R.red]); tuft(c, 19);
  },
  cannon: (c) => {
    // Bronze gone green, pointed at nobody since the last treaty.
    boards(c, R.wood, 14, 55, 26, 6, { b: 6, t: 3 });
    field(c, R.roofGreen, 1, 42, 40, 14, (i, j) => {
      const mid = 6 + i * 0.06;
      const w = 3.6 + i * 0.075 + (i < 3 ? 1.2 : 0) + (i === 13 || i === 25 || i === 35 ? 0.8 : 0) - (i > 36 ? (i - 36) * 1.3 : 0);
      const v = (j - mid) / w;
      return Math.abs(v) > 1 ? null : 3.9 - (v + 0.4) * 2 + (v < -0.1 && v > -0.5 ? 0.8 : 0) + ([3, 14, 26, 36].includes(i) ? -1.4 : [2, 13, 25, 35].includes(i) ? 0.7 : 0);
    });
    px(c, R.night[0], 1, 45, 1, 7); px(c, R.night[0], 2, 46, 1, 5); ball(c, R.roofGreen, 42, 50, 2, 2, 'cann', 3.4);
    for (const x of [17, 21, 28]) px(c, R.gold[3], x, 47, 2, 1);
    wheel(c, 23, 58, 9, 8, R.wood);
  },
  cannonballs: (c) => {
    for (const [x, y] of [[5, 64], [12, 64], [19, 64], [8, 58], [15, 58], [12, 52]] as const) { ball(c, R.iron, x, y, 4, 4, `cb${x}${y}`, 1.6); px(c, R.iron[5], x - 2, y - 2, 2, 1); px(c, R.iron[4], x - 2, y - 1); }
  },
  'weapon-rack': (c) => {
    for (const x of [2, 32]) rod(c, R.wood, x, 42, 3, 26, 3);
    boards(c, R.wood, 1, 62, 35, 4, { b: 4, t: 3 });
    for (const [i, x] of [7, 13, 25, 30].entries()) {
      rod(c, R.plank, x, 34, 2, 30, 3.6);
      dots(c, x - 2, i % 2 ? 25 : 27, { '012345': R.iron }, i % 2 ? `
        ..5...
        ..54..
        .454..
        .4543.
        45543.
        .443..
        2.33.1
        122211
        ..32..` : `
        ..5...
        ..54..
        .454..
        .453..
        .453..
        ..43..
        ..32..`);
      px(c, R.red[3], x - 1, 36, 4, 2); px(c, R.red[1], x, 38, 2, 2);
    }
    // One shield, the city's colours.
    dots(c, 14, 43, { '012345': R.blue, abcdef: R.gold }, `
      .eeeeeeedd.
      e444444333d
      e445ee4433d
      e44efde433c
      e4eeeddd32c
      e44efde332c
      e4445e3332c
      e444443322c
      .d4443332c.
      .d4443322c.
      ..d43332b..
      ...d432b...
      ....dcb....`);
    boards(c, R.wood, 1, 45, 35, 3, { b: 3, t: 3.6 });
    dots(c, 15, 45, { '012345': R.blue, abcdef: R.gold }, `
      445ee4433
      44efde433
      4eeeddd32`);
  },
  target: (c) => {
    for (const [x, d] of [[5, -1], [18, 1]] as const) for (let y = 40; y < 68; y++) { px(c, R.wood[4], x + d * ((y - 40) >> 3), y); px(c, R.wood[2], x + 1 + d * ((y - 40) >> 3), y); }
    field(c, R.gold, 1, 34, 23, 24, (i, j) => (Math.hypot(i - 11, j - 11.5) > 11.4 ? null : 3.4 - (i - 11) * 0.09 - (j - 11) * 0.06 - ((Math.round(Math.atan2(j - 11.5, i - 11) * 9) + 90) % 3 === 0 ? 1.4 : 0)));
    for (const [r, k] of [[9.4, R.cloth], [7.4, R.blue], [5.2, R.red], [2.8, R.gold]] as const) field(c, k, 1, 34, 23, 24, (i, j) => { const d = Math.hypot(i - 11, j - 11.5); return d > r ? null : 3.7 - (i - 11) * 0.05 - (j - 11) * 0.06 + (d > r - 1 && i + j < 20 ? 0.6 : 0); });
    for (const [x, y] of [[13, 44], [17, 49]] as const) { px(c, R.wood[4], x, y, 5, 1); px(c, R.wood[1], x, y + 1, 4, 1); px(c, R.red[4], x + 5, y - 1, 2, 1); px(c, R.cloth[5], x + 5, y, 3, 1); px(c, R.red[3], x + 5, y + 1, 2, 1); }
  },
  tent: (c) => {
    const n = noise('tent');
    for (const [k, odd] of [[R.cloth, 0], [R.red, 1]] as const)
      field(c, k, 1, 17, 50, 51, (i, j) => {
        const x = i + 0.5 - 25;
        const w = j < 26 ? 1.4 + (j / 26) ** 1.25 * 21 : j < 30 ? 22.6 : 21;
        if (Math.abs(x) > w) return null;
        const p = (x / w + 1) * 4.5;
        const s = Math.min(8, Math.floor(p));
        if ((s & 1) !== odd) return null;
        // The hem of the roof hangs in points over the walls.
        if (j >= 26 && j < 30) return Math.abs(p - s - 0.5) * 2 > 1.35 - (j - 26) * 0.3 ? 0.8 : 3.8 - (x / 24) * 0.8;
        if (j >= 30 && Math.abs(x) < 1 + (j - 30) * 0.17) return null;
        const f = Math.sin(p * 6.28 + 0.6);
        return (j < 26 ? 4 : 3) + f * 0.8 - (x / 24) * 0.9 - (j === 30 || j === 31 ? 1.6 : 0) - (n(s, j >> 2) > 0.8 ? 0.7 : 0) - (j > 48 ? 0.8 : 0);
      });
    field(c, R.night, 1, 47, 50, 21, (i, j) => { const x = Math.abs(i + 0.5 - 25); return x < 1 + j * 0.17 ? (j > 14 ? 1.4 : 0.4) : null; });
    for (const d of [-1, 1]) { rope(c, R.sand, 26 + d * 22, 45, 26 + d * 25, 66, 0); px(c, R.wood[3], 25 + d * 25, 65, 2, 3); }
    rod(c, R.wood, 25, 10, 2, 8, 4);
    dots(c, 27, 10, { '012345': R.gold }, `
      44443..
      5544433
      444332.
      33.....`);
  },
  'wagon-wheel': (c) => { wheel(c, 12, 57, 11, 10); tuft(c, 0); tuft(c, 17); },
  lantern: (c) => {
    dots(c, 5, 50, { '012345': R.iron, abcdef: R.gold, w: ['#ffffff'] }, `
      .....444......
      ....4...3.....
      ....4...3.....
      .....343......
      ....34432.....
      ..344443321...
      .33333322211..
      ..3effede1....
      ..3ffwfed1....
      ..3fwwfed1....
      ..3fwwfed1....
      ..3fwwwfe1....
      ..3effwfe1....
      ..3deffed1....
      ..3ddeedc1....
      .3444333221...
      .33332222111..
      ..2......1....`);
    px(c, R.iron[1], 5, 67, 13, 1);
  },
  bunting: (c) => {
    // Strung overhead: both ends are cut off square so that lengths can follow one another.
    const ks = [R.red, R.gold, R.blue, R.cloth, R.leaf];
    for (let i = 0; i < 64; i++) { const t = i / 64; const y = 12 + Math.round(9 * 4 * t * (1 - t)); px(c, R.cloth[i % 3 ? 4 : 2], 4 + i, y); }
    for (let n = 0; n < 8; n++) {
      const x = 5 + n * 8;
      const k = ks[n % 5]!;
      field(c, k, x, 12, 7, 20, (i, j) => { const t = (x - 4 + i) / 64; const v = j - Math.round(9 * 4 * t * (1 - t)) - 1; const w = 3.6 - v * 0.42; return v < 0 || v > 8 || Math.abs(i - 3) > w ? null : 3.8 - (i - 3) * 0.25 - (v === 0 ? 1 : 0) + (i === 1 ? 0.6 : 0) - ((v + n) % 5 === 4 ? 0.6 : 0); });
    }
  },
  newspapers: (c) => {
    for (const [x, y, n] of [[2, 66, 6], [13, 66, 4]] as const) for (let i = 0; i < n; i++) { px(c, R.cloth[i % 2 ? 4 : 3], x + (i % 3 === 1 ? 1 : 0), y - i * 2, 10, 2); px(c, R.cloth[2], x + (i % 3 === 1 ? 1 : 0), y - i * 2 + 1, 10, 1); }
    paper(c, 2, 49, 11, 7, 'np1', R.iron[2]); px(c, R.iron[1], 3, 50, 8, 1); paper(c, 13, 54, 10, 6, 'np2', R.iron[2]); px(c, R.red[2], 14, 55, 7, 1);
    px(c, R.wood[3], 7, 54, 1, 14); px(c, R.wood[3], 18, 58, 1, 10); px(c, R.iron[4], 5, 48, 3, 1);
    px(c, R.cloth[4], 22, 65, 5, 2); px(c, R.cloth[2], 23, 66, 3, 1);
  },
};

// ---- What a decree leaves in the street, by overlay id. ----

const TEAL: Ramp = ['#0c3448', '#125468', '#1a7c88', '#30a4a4', '#66ccc0', '#b0f0dc'];
/** A standing board on two posts; what is pinned to it says the rest. */
const board = (w: number, h: number, y: number, on: Art, k: Ramp = R.plank): Art => (c) => {
  for (const x of [3, w - 2]) rod(c, R.wood, x, y + 2, 3, 66 - y, 3);
  boards(c, R.wood, 1, y, w + 3, h, { b: h, t: 2.4 });
  px(c, R.wood[5], 1, y, w + 2, 1); px(c, R.wood[4], 1, y, 1, h - 1); px(c, R.wood[1], 2, y + h - 1, w + 2, 1);
  boards(c, k, 2, y + 2, w, h - 4, { b: 5, t: 2.4 });
  px(c, R.wood[0], 2, y + 2, w, 1);
  on(c);
  tuft(c, 0); tuft(c, w - 3);
};
const seal = (c: Ctx, x: number, y: number): void => dots(c, x, y, { '012345': R.red }, `
  .43.
  4432
  3421
  .21.`);
const padlock = (c: Ctx, x: number, y: number): void => dots(c, x, y, { '012345': R.iron, abcdef: R.gold }, `
  .454.
  .4.3.
  .4.3.
  eeedd
  edadc
  edadc
  .ccb.`);
/** A steel cabinet with its drawers, `tags` on the labels. */
function cabinet(c: Ctx, x: number, y: number, w: number, k: Ramp, drawers: number, out = -1): void {
  const h = 67 - y;
  field(c, k, x, y, w, 4, (i, j) => (j === 0 ? 5 : 4.4 - (i / w) * 0.6));
  field(c, k, x, y + 4, w, h - 3, (i) => (i === 0 ? 4 : i === w - 1 ? 1 : 2.4));
  const dh = Math.floor((h - 5) / drawers);
  for (let d = 0; d < drawers; d++) {
    const t = y + 5 + d * dh;
    const s = d === out ? 2 : 0;
    if (s) { px(c, k[0]!, x + 1, t, w - 2, dh); px(c, R.cloth[4], x + 2, t, w - 5, 2); px(c, R.cloth[2], x + 4, t, 1, 2); px(c, R.cloth[2], x + 7, t, 1, 2); }
    field(c, k, x + 1, t + s, w - 2, dh - 1, (i, j) => (j === 0 ? 4.8 : j === dh - 2 ? 1 : i === 0 ? 4 : i === w - 3 ? 1.6 : 3 - (i / w) * 0.4 + (s ? 0.5 : 0)));
    px(c, R.cloth[5], x + 3, t + s + 1, 4, 2); px(c, R.iron[1], x + 4 + (d % 2), t + s + 1, 1, 2);
    px(c, R.iron[1], x + w - 6, t + s + 2, 3, 1); px(c, R.iron[5], x + w - 6, t + s + 1, 3, 1);
  }
}
/** Red and white boards on two trestles. */
const barrier = (c: Ctx, x: number, y: number, w: number): void => {
  for (const e of [x + 2, x + w - 5]) for (let j = 0; j < 68 - y; j++) { px(c, R.iron[4], e - (j >> 3), y + j); px(c, R.iron[1], e + 1 - (j >> 3), y + j); px(c, R.iron[3], e + 1 + (j >> 3), y + j); px(c, R.iron[1], e + 2 + (j >> 3), y + j); }
  for (const j of [2, 10])
    for (const [k, odd] of [[R.red, 0], [R.cloth, 1]] as const)
      field(c, k, x, y + j, w, 6, (i, q) => ((Math.floor((i + q) / 5) & 1) !== odd ? null : q === 0 ? 5 : q === 5 ? 1.8 : 3.6 - (i / w) * 0.4 + (odd ? 0.5 : 0)));
  ball(c, R.gold, x + 3, y, 2, 2, 'bl', 3.6); ball(c, R.gold, x + w - 4, y, 2, 2, 'bl', 3.6);
};
/** A small tiled roof over something that stands against a wall. */
const hood = (c: Ctx, w: number, y: number, k: Ramp = R.roofRed): void => {
  tiles(c, k, 1, y, w, 9, 5, 3, 'hood', (i, j) => i >= 2 - (j >> 2) && i < w - 2 + (j >> 2));
  px(c, k[5]!, 3, y - 1, w - 5, 1); px(c, k[3]!, 3, y, w - 4, 1);
  px(c, R.night[1], 3, y + 9, w - 4, 1);
};
/** A door in its own stone frame. */
const door = (k: Ramp, more: Art): Art => (c) => {
  stones(c, R.sand, 1, 28, 23, 40, 6, 8, 'door', (i, j) => (i > 2 && i < 20 && j > 7 ? null : [i, j, 0]), 3.3);
  px(c, R.night[0], 4, 36, 17, 32);
  boards(c, k, 5, 37, 15, 31, { v: true, b: 5, t: 2.8 });
  for (const y of [41, 59]) { px(c, R.iron[3], 5, y, 11, 1); px(c, R.iron[1], 5, y + 1, 11, 1); px(c, R.iron[5], 7, y); px(c, R.iron[5], 13, y); }
  hood(c, 23, 20);
  more(c);
};
const nailed = (c: Ctx, x: number, y: number, w: number, tilt: number, key: string): void => {
  for (let i = 0; i < w; i++) { const d = Math.round((i / w) * tilt); field(c, R.plank, x + i, y + d, 1, 5, (_, j) => (j === 0 ? 4.8 : j === 4 ? 1 : 3.4 - ((i * 3 + j * 7 + key.length) % 13 < 3 ? 1 : 0))); }
  px(c, R.iron[1], x + 2, y + 2); px(c, R.iron[5], x + 2, y + 1); px(c, R.iron[1], x + w - 3, y + 2 + tilt); px(c, R.iron[5], x + w - 3, y + 1 + tilt);
};
/** A lectern: sloped top on a carved stem. */
const lectern = (c: Ctx, y: number): void => {
  boards(c, R.wood, 9, y + 8, 7, 60 - y, { v: true, b: 7, t: 3 });
  boards(c, R.wood, 5, 63, 15, 5, { b: 3, t: 3.4 });
  boards(c, R.wood, 1, y, 23, 10, { b: 10, t: 3.4 }); px(c, R.wood[5], 1, y + 9, 22, 1); px(c, R.wood[1], 2, y + 10, 21, 1);
};
const post = (top: Art, h = 34): Art => (c) => {
  rod(c, R.iron, 11, 67 - h, 3, h, 2.8);
  dots(c, 6, 63, { '012345': R.iron }, `
    ....3321....
    ...344321...
    ..34443321..
    .3444333221.
    222222111111`);
  top(c);
};
const scraps = (c: Ctx, at: ReadonlyArray<readonly [number, number]>): void => at.forEach(([x, y], i) => dots(c, x, y, { '012345': i % 3 === 1 ? R.gold : R.cloth, i: [R.iron[3]] }, i % 2 ? `
  .455.
  4ii43
  .3332` : `
  55.4.
  4ii44
  334..`));
const kiosk = (c: Ctx, k: Ramp, x: number, w: number, y: number): void => {
  boards(c, k, x, y, w, 67 - y, { v: true, b: 6, t: 3 });
  tiles(c, k, x - 2, y - 8, w + 4, 9, 5, 3, 'kiosk', (i, j) => i >= 4 - (j >> 1) && i < w + (j >> 1));
  px(c, k[5]!, x + 2, y - 9, w - 4, 1);
  px(c, k[1]!, x, 66, w, 2);
};
export const SIGHT_ART: Record<string, Art> = {
  camera_grid: post((c) => {
    for (const y of [28, 42]) { px(c, R.iron[5], 10, y, 4, 1); px(c, R.iron[1], 10, y + 1, 5, 1); }
    // The glass eye: too big, and wet looking.
    dots(c, 1, 7, { '012345': STEEL, abcdef: R.water, r: [R.red[3]], s: ['#fdbc98'], n: ['#0d0a24'], w: ['#ffffff'] }, `
      .....rr...............
      .....sr...............
      .....33...............
      ..4555555555544444....
      .455555555555444443...
      .444444444444433332...
      .43333333333322nnnnn..
      .4333rr33333322nbccbn.
      .4333rr3333322nbcwedbn
      .4333333333322nbdwedbn
      .4333333333322nbcddcbn
      .22222222222222nbccbn.
      ..11111111111111nnnn..
      ........4321..........
      ........4321..........
      .......443221.........`);
    rope(c, R.iron, 13, 24, 13, 34, -2);
  }, 45),
  privacy_sensors: post((c) => {
    field(c, STEEL, 3, 33, 18, 13, (i, j) => (j === 0 ? 5 : i === 0 ? 4.4 : i === 17 || j === 12 ? 1.4 : 3.2 - i * 0.03));
    for (const y of [36, 38, 40]) { px(c, STEEL[1]!, 5, y, 6, 1); px(c, STEEL[5]!, 5, y + 1, 6, 1); }
    ball(c, R.leaf, 16, 38, 2, 2, 'ok', 4);
    // The card, with every line ticked.
    px(c, R.iron[4], 9, 46, 1, 3); px(c, R.iron[4], 15, 46, 1, 3);
    px(c, R.cloth[5], 4, 48, 17, 13); px(c, R.cloth[3], 20, 49, 1, 12); px(c, R.cloth[2], 5, 60, 16, 1);
    for (const y of [50, 53, 56]) { px(c, R.iron[2], 6, y, 9 - (y % 2) * 2, 1); px(c, R.leaf[2], 17, y); px(c, R.leaf[3], 18, y - 1); px(c, R.leaf[3], 16, y - 1); }
  }, 24),
  cameras_refused: post((c) => {
    // An arm, a plate, four fresh holes, two wires cut short. Nothing else.
    dots(c, 1, 22, { '012345': R.iron, n: ['#0d0a24'], u: [R.autumn[4]] }, `
      .5555554.......
      5un55nu43......
      5n4444n43......
      54444444355555.
      54444444344443.
      5n4444n4322222.
      5un44nu43..43..
      .43333332.43...
      ........443....
      ........33.....`);
    px(c, R.red[3], 4, 29, 1, 5); px(c, R.blue[3], 6, 29, 1, 4); px(c, R.gold[4], 4, 34); px(c, R.gold[4], 6, 33);
  }, 40),
  censor_office: post((c) => {
    const horn = (x: number, y: number, flip: boolean): void => field(c, STEEL, x, y, 13, 13, (i, j) => { const u = flip ? 12 - i : i; const w = 6.2 - u * 0.45; const v = j - 6; if (u < 4 && (u / 3.6 - 1) ** 2 + (v / 6.3) ** 2 <= 1 && u < 4) return u < 1 ? 5 : Math.abs(v) < 3 && u > 1 ? 0 : 2 - v * 0.2; return Math.abs(v) > Math.max(1.6, w) ? null : 3.8 - v * 0.42 + (u === 8 ? -1 : 0); });
    horn(0, 12, false); horn(12, 20, true); horn(0, 28, false);
    rope(c, INKY, 14, 34, 16, 64, -2); rope(c, INKY, 16, 65, 25, 67, 0);
  }, 54),
  vendor_lockin: (c) => {
    // A banner over a kiosk, one colour from top to bottom.
    rod(c, R.iron, 4, 8, 2, 60, 3.4); px(c, R.iron[4], 4, 10, 15, 1); ball(c, R.gold, 4, 6, 2, 2, 'vl');
    field(c, TEAL, 7, 11, 13, 27, (i, j) => (j > 22 && Math.abs(i - 6) < j - 22 ? null : 3.2 + Math.sin(i * 0.9 + j * 0.12) * 0.9 - (j === 0 ? 1 : 0)));
    dots(c, 9, 16, { '012345': R.cloth }, `
      5.5.54.4
      55555544
      .555544.
      .55.144.
      .55.144.
      55511444`);
    kiosk(c, TEAL, 8, 22, 41);
    field(c, R.night, 11, 44, 16, 9, (i, j) => (i + j > 6 && i + j < 10 ? 2.6 : 1));
    px(c, TEAL[5]!, 10, 53, 18, 1); px(c, TEAL[1]!, 11, 43, 16, 1);
    px(c, R.gold[4], 14, 50, 10, 8); px(c, R.gold[5], 14, 50, 10, 1); px(c, R.red[2], 15, 52, 8, 1); px(c, R.iron[1], 15, 54, 7, 1); px(c, R.iron[1], 15, 56, 5, 1);
  },
  brandt_posters: board(21, 34, 24, (c) => {
    const poster = (x: number, y: number, specs: boolean): void => {
      dots(c, x, y, { '012345': R.gold, h: [R.wood[1]], s: ['#f2c090'], t: ['#d8946c'], b: [R.wood[2]], d: [R.wood[0]], w: ['#fffaea'], r: [R.red[2]], q: [R.red[3]], u: [R.blue[1]], n: ['#1c1a30'] }, `
        5555555555
        44hhhhhh44
        4hhhhhhhh4
        4hsssssht4
        4ssssssst4
        4${specs ? 'nwnnnwn' : 'sdsssds'}t4
        4ssstssst4
        4bbbbbbbb4
        4bwwwwwbb4
        4bbwwwbbb4
        44bbbbbb44
        4uubbbbuu4
        uuuuwwuuuu
        qqqqqqqqqq
        qwwqwqwwqr
        rrrrrrrrrr`);
    };
    poster(3, 27, false); poster(13, 28, true);
    paper(c, 4, 45, 8, 8, 'bp', R.red[2]); px(c, R.red[2], 14, 47, 8, 3); px(c, R.cloth[5], 15, 48, 5, 1);
    for (const x of [7, 17]) pin(c, x, 26, R.iron);
  }),
  open_payments: (c) => {
    // A crook with a small blue light in it, blinking since morning.
    rod(c, R.wood, 5, 26, 3, 42, 3); px(c, R.wood[4], 6, 24, 9, 2); px(c, R.wood[2], 7, 26, 8, 1); px(c, R.wood[3], 5, 25, 3, 2); px(c, R.iron[4], 15, 25, 1, 5);
    dots(c, 9, 29, { '012345': R.iron, abcdef: R.water, w: ['#ffffff'] }, `
      ....454.....
      ...45543....
      ..4555432...
      .344444332..
      ..1edffde1..
      ..1efwwfe1..
      ..1fwwwfe1..
      ..1fwwwfe1..
      ..1efwwfd1..
      ..1defedc1..
      .333333222..
      ..2222211...`);
    dots(c, 4, 42, { '012345': R.gold }, `
      .455.
      45543
      54332
      43321
      .321.`);
    boards(c, R.plank, 9, 48, 14, 10, { b: 10, t: 3.4 }); px(c, R.wood[1], 11, 51, 9, 1); px(c, R.wood[1], 11, 54, 6, 1); px(c, R.leaf[2], 18, 54, 2, 1);
    tuft(c, 3); tuft(c, 8);
  },
  elections: (c) => {
    for (const x of [3, 27]) { rod(c, R.wood, x, 55, 3, 13, 3); }
    field(c, R.blue, 1, 49, 32, 14, (i, j) => (j > 10 + ((i >> 1) % 3 === 0 ? 1 : 0) + (i % 8 < 3 ? 1 : 0) ? null : j < 4 ? 4.2 - (i / 32) * 0.5 : 3.2 + Math.sin(i * 0.9) * 0.9 - (i / 32) * 0.6 - (j === 4 ? 1.2 : 0)));
    px(c, R.cloth[4], 1, 58, 32, 1);
    crate(c, 8, 33, 18, 15, 'ballot', { top: 5, k: R.wood });
    // The lid is pale where people touch it; one paper is halfway in.
    px(c, R.wood[5], 10, 34, 14, 2); px(c, R.night[0], 12, 35, 10, 1);
    dots(c, 13, 26, { '012345': R.cloth, r: [R.red[2]] }, `
      .55554..
      .5r5r54.
      .55r554.
      55r5r54.
      5555554.
      5444443.
      5555554.
      5444443.
      5555554.`);
    padlock(c, 15, 42);
    seal(c, 27, 47); paper(c, 2, 46, 6, 5, 'vote', R.iron[2]);
  },
  informant_files: (c) => { cabinet(c, 1, 32, 15, STEEL, 4, 2); cabinet(c, 17, 35, 15, STEEL, 4, 0); padlock(c, 6, 54); paper(c, 19, 30, 9, 6, 'inf', R.iron[2]); px(c, R.gold[3], 3, 29, 9, 3); px(c, R.gold[5], 3, 29, 8, 1); px(c, R.gold[1], 3, 32, 9, 1); },
  cat_ironward: (c) => { cabinet(c, 1, 34, 14, INKY, 4); cabinet(c, 16, 34, 14, INKY, 4); cabinet(c, 31, 34, 14, INKY, 4); boards(c, R.plank, 1, 65, 46, 3, { b: 3, t: 3.6 }); rope(c, R.sand, 1, 44, 45, 44, 1); rope(c, R.sand, 23, 34, 23, 45, 0); px(c, R.cloth[5], 34, 30, 8, 4); px(c, R.red[2], 35, 31, 5, 1); },
  os_low: (c) => {
    // Shut boxes that hum.
    for (const [x, y, w] of [[1, 47, 17], [19, 41, 15]] as const) {
      field(c, STEEL, x, y, w, 5, (i, j) => (j === 0 ? 5 : 4.2 - (i / w) * 0.7));
      field(c, STEEL, x, y + 5, w, 63 - y, (i, j) => (i === 0 || j === 0 ? 4.2 : i === w - 1 || j === 62 - y ? 1 : i === (w >> 1) ? 1 : i === (w >> 1) + 1 ? 3.6 : 2.5 - ((i * 7 + j * 5) % 29 === 0 ? 1 : 0)));
      for (const j of [8, 10, 12]) { px(c, STEEL[0]!, x + 2, y + j, 4, 1); px(c, STEEL[0]!, x + w - 6, y + j, 4, 1); }
      px(c, STEEL[4]!, x + 3, y + 17, w - 6, 1); padlock(c, x + (w >> 1) - 2, y + 15);
    }
    px(c, R.red[3], 30, 44, 2, 1);
    rope(c, INKY, 33, 60, 40, 67, 2);
  },
  os_high: (c) => {
    field(c, STEEL, 12, 33, 19, 35, (i, j) => (j < 2 || i === 0 ? 4.6 : i === 18 || j > 32 ? 1.4 : 3)); px(c, R.night[0], 14, 36, 15, 29);
    for (const [i, k] of [R.red, R.gold, R.leaf, R.blue].entries()) { for (let y = 38; y < 62; y++) px(c, k[y % 6 ? 3 : 4], 16 + i * 3 + Math.round(Math.sin(y * 0.4 + i) * 0.9), y); px(c, R.gold[4], 15 + i * 3, 43 + i * 4, 3, 2); }
    for (const y of [41, 50, 59]) { px(c, STEEL[2]!, 14, y, 15, 1); for (const x of [16, 20, 24]) px(c, y === 50 ? R.leaf[5] : R.gold[4], x, y - 1); }
    // The open leaf, with the diagram pasted inside and three inks on it.
    field(c, STEEL, 1, 35, 11, 33, (i, j) => (j < i * 0.2 ? null : i === 0 ? 5 : i === 10 ? 1.4 : j < 2 + i * 0.2 ? 5 : 3.6));
    px(c, R.cloth[5], 2, 41, 8, 17); px(c, R.cloth[2], 3, 58, 7, 1);
    px(c, R.blue[2], 3, 43, 5, 1); px(c, R.blue[2], 3, 43, 1, 6); px(c, R.blue[2], 3, 48, 4, 1); px(c, R.red[2], 6, 45, 3, 3); px(c, R.cloth[5], 7, 46); px(c, R.leaf[2], 4, 51, 5, 1); px(c, R.leaf[2], 8, 51, 1, 4); px(c, R.red[2], 4, 55, 4, 1); px(c, R.blue[2], 5, 53, 2, 1);
  },
  minimal_systems: (c) => {
    // A bit of wall that still remembers what hung there.
    stones(c, R.brick, 1, 32, 25, 36, 4, 8, 'pale', flat, 3); hood(c, 25, 25, R.roofGreen);
    field(c, R.brick, 3, 37, 14, 17, (i, j) => (i === 0 || j === 0 ? 3.4 : (j % 4 === 3 ? 4.2 : 5) - ((i + (j >> 2) * 5) % 9 === 0 ? 0.9 : 0)));
    for (const [x, y] of [[4, 38], [15, 38], [4, 52], [15, 52]] as const) { px(c, R.wood[0], x, y, 2, 2); }
    px(c, R.night[0], 9, 54, 1, 5); px(c, R.red[3], 10, 58, 1, 3);
    paper(c, 18, 41, 7, 10, 'clerk', R.iron[2]); pin(c, 21, 40);
    tuft(c, 1); tuft(c, 20);
  },
  open_gov_software: (c) => {
    lectern(c, 47);
    dots(c, 2, 29, { '012345': R.sand, abcdef: ['#0c2c28', '#124438', '#1f8a58', '#4cd088', '#a4ffc0', '#ffffff'], g: [R.leaf[5]] }, `
      .555555555555555544..
      55444444444444444433.
      540000000000000000432
      540aaaaaaaaaaaaaa0432
      540adddaddddaaaaa0432
      540aaadddaeaaaaaa0432
      540aaaddaaddddaaa0432
      540aaaaaeeadddaaa0432
      540addaaaaaaaaaaa0432
      540aadddadaddaaaa0432
      540addaaeaaaaaaaa0432
      540aaaaaaaaaaaaaa0432
      540000000000000000432
      54433333333333g333332
      .333333333333333333321
      .....2222222222......`);
    dots(c, 3, 46, { '012345': R.sand }, `
      ..54545454545454...
      .454545454545453...
      4444444444444443...`);
    // Fresh wood where the stem was cut down for the children.
    px(c, R.plank[5], 9, 59, 7, 1); px(c, R.plank[4], 9, 60, 7, 1); px(c, R.red[3], 21, 58, 3, 2); boards(c, R.plank, 19, 60, 9, 8, { b: 4, t: 3.6 });
  },
  rule_of_law: (c) => {
    ART.bench(c);
    // The day's hearings, in chalk.
    for (const x of [40, 54]) rod(c, R.wood, x, 40, 2, 28, 3);
    boards(c, R.wood, 38, 33, 20, 25, { b: 25, t: 3 });
    field(c, R.night, 40, 35, 16, 21, (i, j) => 1.7 + ((i * 3 + j * 5) % 17 < 2 ? 0.7 : 0));
    dots(c, 41, 36, { w: ['#f6ecd4'], y: [R.gold[4]] }, `
      ......yy......
      ..yyyyyyyyyy..
      ..y...yy...y..
      .yyy..yy..yyy.
      ......yy......
      ....yyyyyy....
      ..............
      ww.www.ww.....
      ..............
      ww.ww.www.w...
      ..............
      ww.wwww.ww....
      ..............
      ww.w.www......
      ..............
      ww.www.w.ww...`);
  },
  police_powers: (c) => { barrier(c, 1, 44, 34); },
  cat_rebellion: (c) => {
    // Everything that could be carried, heaped behind the stripes.
    crate(c, 18, 34, 16, 13, 'reb1', { top: 4, brace: true }); crate(c, 34, 42, 15, 13, 'reb2', { top: 4, k: R.wood }); wheel(c, 9, 47, 8, 8);
    for (let i = 0; i < 26; i++) { px(c, R.wood[4], 4 + i, 40 - (i >> 1)); px(c, R.wood[2], 4 + i, 41 - (i >> 1), 1, 2); }
    barrier(c, 1, 47, 30); barrier(c, 25, 50, 30);
    rod(c, R.wood, 40, 18, 2, 26, 3); field(c, R.red, 42, 18, 14, 9, (i, j) => (i > 11 && j > 2 && j < 6 ? null : 3 + Math.sin(i * 0.8 + j * 0.3)));
  },
  cat_war: (c) => {
    for (const [x, y] of [[6, 36], [22, 36], [38, 38], [14, 22], [30, 23]] as const) { crate(c, x, y, 16, 14, `war${x}`, { top: 4, k: R.leafCool }); px(c, R.cloth[5], x + 5, y + 8, 6, 5); px(c, R.leafCool[0], x + 7, y + 9, 1, 3); px(c, R.leafCool[0], x + 9, y + 10, 1, 2); }
    barrier(c, 1, 47, 27); barrier(c, 29, 47, 27);
  },
  message_access: (c) => {
    THINGS.bucket(c);
    field(c, R.stone, 5, 49, 14, 7, (i, j) => { const d = ((i - 6.5) / 6.8) ** 2 + ((j - 5) / 5) ** 2; return d > 1 ? null : 4 - j * 0.3 - ((i * 5 + j * 3) % 7 < 2 ? 1.2 : 0); });
    dots(c, 11, 42, { '012345': R.leaf, g: [R.gold[4]] }, `
      ...3g..
      ..3343.
      .g343g3
      .34g3g.
      3g3343.
      .33g3..
      ..33...`);
    px(c, R.red[3], 7, 51, 2, 1); px(c, R.gold[4], 8, 51); px(c, R.autumn[3], 14, 52, 1, 1);
    for (const [x, y] of [[2, 67], [20, 66], [22, 67], [4, 66]] as const) px(c, R.stone[3], x, y, 2, 1);
    px(c, R.stone[4], 9, 39); px(c, R.stone[4], 11, 36); px(c, R.stone[3], 8, 34);
  },
  secret_code: (c) => {
    // Low, under the platform, and light along the bottom.
    stones(c, R.stone, 1, 36, 25, 32, 5, 8, 'secret', (i, j) => (i > 2 && i < 22 && j > 7 ? null : [i, j, 0]), 3.2); hood(c, 25, 28, R.roofBlue);
    boards(c, R.wood, 4, 44, 19, 21, { v: true, b: 5, t: 2.4 });
    px(c, R.night[0], 4, 44, 19, 1);
    for (const y of [48, 58]) { px(c, R.iron[4], 4, y, 14, 1); px(c, R.iron[1], 4, y + 1, 14, 1); }
    px(c, R.gold[5], 5, 65, 17, 1); px(c, R.gold[4], 4, 66, 19, 1); px(c, R.gold[2], 3, 67, 21, 1); px(c, R.gold[3], 23, 46, 1, 19);
    px(c, R.iron[4], 15, 52, 7, 2); px(c, R.iron[2], 15, 54, 7, 1); padlock(c, 16, 53);
  },
  se_low: door(R.wood, (c) => {
    nailed(c, 1, 45, 24, -4, 'a'); nailed(c, 1, 59, 24, 3, 'bb');
    padlock(c, 15, 50); px(c, R.gold[3], 6, 52, 3, 4); px(c, R.night[0], 7, 53, 1, 2); px(c, R.iron[4], 10, 53, 4, 3); px(c, R.night[0], 12, 54);
    px(c, R.night[0], 14, 64, 6, 1);
  }),
  se_high: door(R.leafCool, (c) => {
    for (let x = 7; x < 19; x += 3) for (const y of [38, 65]) px(c, R.iron[5], x, y);
    px(c, R.gold[3], 15, 49, 4, 6); px(c, R.gold[5], 15, 49, 4, 1); px(c, R.night[0], 16, 51, 1, 2); px(c, R.gold[4], 16, 56, 3, 2);
    paper(c, 6, 46, 7, 8, 'key', R.iron[2]); pin(c, 9, 45, R.leaf);
    px(c, R.wood[1], 7, 32, 2, 1); px(c, R.wood[1], 10, 32, 1, 1); px(c, R.wood[1], 12, 32, 3, 1); px(c, R.wood[1], 16, 32, 2, 1);
  }),
  pr_low: (c) => {
    // A window that has shut itself up; washing behind the slats.
    stones(c, R.brick, 1, 24, 35, 44, 4, 8, 'shut', flat, 3.3); hood(c, 36, 16);
    px(c, R.sand[4], 5, 29, 26, 3); px(c, R.sand[5], 5, 29, 25, 1); px(c, R.sand[2], 5, 32, 26, 1); px(c, R.night[0], 7, 33, 22, 25);
    px(c, R.stone[2], 17, 35, 3, 8); px(c, R.stone[3], 17, 34, 2, 1);
    for (const x of [6, 20]) field(c, R.roofBlue, x, 33, 11, 25, (i, j) => (i === 0 || j === 0 ? 4.4 : i === 10 || j === 24 ? 1 : i === 1 || i === 9 || j === 12 || j === 1 || j === 23 ? 3.2 : j % 2 ? 1.4 : 3.8));
    px(c, R.sand[4], 4, 58, 28, 3); px(c, R.sand[5], 4, 58, 27, 1); px(c, R.sand[1], 4, 61, 28, 1);
    px(c, R.iron[4], 14, 46, 9, 1); px(c, R.iron[1], 14, 47, 9, 1);
  },
  pr_high: (c) => {
    ART.laundry(c);
    // And a radio on a stool, not quite in time with the others.
    boards(c, R.wood, 33, 60, 14, 2, { b: 2, t: 4 }); rod(c, R.wood, 34, 62, 2, 6, 3); rod(c, R.wood, 44, 62, 2, 6, 3);
    dots(c, 33, 49, { '012345': R.wood, g: [R.gold[4]], d: [R.gold[2]], w: ['#fffaea'] }, `
      ...........g..
      ..........g...
      .54444444443..
      5444444443333.
      54gdgd44www33.
      54dgdg4wwrw32.
      54gdgd44www32.
      54dgdg4444433.
      54gdgd4g4g432.
      54444444443332
      .3222222222111`);
  },
  prosperity_low: (c) => {
    // The awning is up; there is nothing under it.
    field(c, R.wood, 7, 32, 42, 8, () => 0.4);
    for (const x of [5, 48]) rod(c, R.plank, x, 24, 3, 43, 2.8);
    for (const y of [47, 60]) { boards(c, R.wood, 5, y, 46, 3, { b: 3, t: 3 }); }
    for (let i = 0; i < 40; i++) px(c, R.wood[i % 7 ? 2 : 1], 8 + i, 50 + Math.round(i / 4.2));
    crate(c, 9, 52, 15, 11, 'pl1', { top: 5, open: true }); crate(c, 30, 54, 14, 10, 'pl2', { top: 4, open: true });
    awning(c, 1, 8, 54, 19, R.soil, R.sand, 9, 'poor');
    // Patched once, and torn since.
    field(c, R.autumn, 14, 15, 7, 6, (i, j) => ((i === 0 || i === 6 || j === 0 || j === 5) && (i + j) % 2 ? 5 : 3)); px(c, R.night[1], 36, 17, 5, 2); px(c, R.night[1], 38, 19, 2, 4); px(c, R.sand[5], 36, 16, 4, 1);
    px(c, R.cloth[4], 25, 45, 7, 2); px(c, R.cloth[2], 26, 46, 5, 1);
  },
  stability_low: (c) => {
    kiosk(c, R.brick, 3, 28, 33);
    px(c, R.night[0], 6, 37, 22, 19);
    nailed(c, 3, 38, 28, 3, 'a'); nailed(c, 2, 47, 29, -4, 'bb'); nailed(c, 4, 52, 27, 2, 'ccc');
    px(c, R.cloth[4], 8, 58, 6, 7); px(c, R.cloth[2], 10, 63, 4, 2); px(c, R.brick[2], 12, 58, 2, 2);
    scraps(c, [[30, 65], [36, 63], [1, 65], [42, 66]]);
  },
  audited_railway: (c) => {
    for (const x of [1, 41]) rod(c, R.wood, x, 22, 3, 46, 3);
    boards(c, R.wood, 1, 21, 43, 3, { b: 3, t: 3.4 });
    field(c, R.cloth, 5, 24, 35, 28, (i, j) => (j > 25 && Math.sin(i * 0.7) < 0 ? null : 4.6 + Math.sin(i * 0.35 + 1) * 0.5 - (i > 32 ? 0.8 : 0)));
    // Four faults, numbered.
    dots(c, 8, 27, { r: [R.red[2]], b: [R.blue[2]], n: [R.iron[2]] }, `
      .r..bbbbbbbbbb..n..rr....
      rr..b........b..n....r...
      .r..b..nnnn..bbbbbb.r....
      .r..b...........nb.rrr...
      .......................b.
      .bbbbbbbbbbbbbbbbbbbbbbb.
      .b..rr..n....n.......b...
      .b....r.nnnnnn..r.r..b...
      .b...r..n.......r.r..b...
      .b....r.n.......rrr..b...
      .b..rr............r..b...
      .bbbbbbbbb..bbbbbbbbbb...
      .........b..b............
      ...nn.nn.bbbb.nnn.nn.....`);
    for (const [x, y] of [[4, 23], [20, 23], [39, 23]] as const) px(c, R.wood[5], x, y, 1, 3);
    crate(c, 14, 57, 17, 8, 'proj', { top: 3 }); dots(c, 27, 60, { w: ['#fffaea'] }, `
      ww
      w.
      .w
      w.`);
    dots(c, 16, 47, { '012345': INKY, g: [R.gold[5]], y: [R.gold[4]] }, `
      ..yy.....
      .yggy....
      .3yy444..
      555444433
      544333332
      543333332
      4433.3322
      32222222.
      .2....2..`);
  },
  cracks: (c) => {
    const r = rngFor('cracks');
    const run = (x: number, y: number, n: number, dx: number, dy: number): void => { for (let i = 0; i < n; i++) { px(c, R.stone[0], x, y, 2, 1); px(c, R.stone[4], x, y + 1, 2, 1); x += dx * (r() < 0.7 ? 2 : 1); if (r() < 0.55) y += dy * (r() < 0.8 ? 1 : -1); if (i === (n >> 1) && n > 7) run(x, y, 6, dx, -dy); if (i === (n >> 2) && n > 7) run(x, y, 5, 1, dy); } };
    run(3, 57, 15, 1, 1); run(20, 63, 9, 1, -1);
  },
  speech_licensing: board(18, 24, 34, (c) => {
    // Application to speak: boxes to tick, and mostly refused.
    paper(c, 4, 37, 14, 18, 'licence', R.iron[3]); px(c, R.red[2], 5, 38, 11, 2); px(c, R.cloth[5], 7, 38, 6, 1);
    for (const y of [42, 45, 48]) { px(c, R.iron[1], 5, y, 3, 3); px(c, R.cloth[5], 6, y + 1); }
    seal(c, 13, 49); for (let i = 0; i < 9; i++) px(c, R.red[2], 6 + i, 52 - (i >> 1), 2, 1);
    pin(c, 10, 36);
  }),
  decree_power: board(26, 32, 28, (c) => {
    // The same three words, over and over. The old sheets curl.
    for (const [x, y, old] of [[3, 31, 1], [11, 30, 1], [20, 32, 0], [4, 43, 0], [13, 42, 0], [21, 45, 1]] as const) {
      paper(c, x, y, 8, 12, `dec${x}${y}`, R.iron[3], old ? R.sand : R.cloth);
      px(c, R.iron[0], x + 1, y + 2, 6, 1); if (old) { px(c, R.sand[1], x + 5, y + 11, 3, 1); px(c, R.sand[5], x + 5, y + 10, 2, 1); }
      px(c, R.red[2], x + 4, y + 8, 3, 3); px(c, R.red[4], x + 4, y + 8); px(c, R.iron[1], x + 3, y);
    }
  }),
  opaque_laws: (c) => {
    lectern(c, 45);
    // Four hundred pages, black boards, a brass lock, a chain.
    dots(c, 1, 35, { '012345': R.cloth, abcdef: INKY, g: [R.gold[3]] }, `
      ...344455..555443...
      ..4555555545555554..
      .3111115554511111541
      .45111555455111115541
      .5555555545555555552
      .4511111545511115552
      .4555555545555555542
      b444444443444444444b
      b333333332333333333b
      b222222222222222222b
      dddddddgggggddddddcb
      .bbbbbbgbbbgbbbbbba.`);
    for (let i = 0; i < 26; i++) { const x = 21 + Math.sin(i * 0.12) * 4 - i * 0.28; px(c, R.iron[i % 3 === 0 ? 5 : i % 3 === 1 ? 3 : 1], x, 45 + i * 0.85, 2, 1); }
    hoop(c, R.iron, 14, 65, 2, 4);
  },
  cr_low: board(27, 26, 32, (c) => {
    // Paler squares where the paper was, and corners under their tacks.
    for (const [x, y, w, h] of [[4, 35, 8, 9], [14, 36, 6, 7], [22, 35, 6, 10], [5, 47, 10, 7], [18, 47, 8, 6]] as const) {
      field(c, R.plank, x, y, w, h, (i, j) => 4.3 - ((i * 7 + j * 3) % 11 < 2 ? 0.9 : 0) - (j === 0 ? 0.6 : 0));
      px(c, R.cloth[4], x, y, 2, 2); px(c, R.cloth[2], x + 2, y, 1, 1); pin(c, x + 1, y - 1);
    }
    px(c, R.cloth[4], 25, 43, 3, 2); px(c, R.cloth[3], 12, 52, 3, 2);
    for (let i = 0; i < 6; i++) px(c, R.plank[1], 8 + i * 3, 45 + (i % 2), 4, 1);
  }),
  cr_high: board(27, 30, 28, (c) => {
    const r = rngFor('layers');
    for (let i = 0; i < 26; i++) paper(c, 1 + r() * 20, 28 + r() * 19, 6 + r() * 4, 6 + r() * 5, `lay${i}`, [R.iron[2], R.red[2], R.blue[1]][i % 3]!, [R.cloth, R.gold, R.cloth, R.blossom, R.sand, R.cloth, R.water][i % 7]!);
    // The window cut through to an older notice: still true.
    px(c, R.cloth[1], 10, 37, 11, 9); px(c, R.sand[4], 11, 38, 10, 8); px(c, R.sand[2], 11, 38, 10, 1); px(c, R.wood[1], 12, 40, 7, 1); px(c, R.wood[1], 12, 42, 5, 1); px(c, R.wood[1], 12, 44, 6, 1);
    px(c, R.red[2], 22, 40, 5, 1); px(c, R.red[2], 21, 41, 1, 1); px(c, R.red[2], 22, 42, 4, 1);
    scraps(c, [[6, 64]]);
  }),
  free_press_law: (c) => {
    // A column for bills, papered a thumb deep under its green cap.
    field(c, R.cloth, 2, 24, 22, 44, (i, j) => { const u = (i - 10.5) / 11; const v = j - Math.round(3 * Math.sqrt(1 - u * u)); return v > 40 ? null : turn(u); });
    const r = rngFor('press');
    for (let i = 0; i < 30; i++) { const w = 5 + Math.floor(r() * 5); paper(c, 2 + r() * (22 - w), 25 + r() * 28, w, 7 + r() * 5, `bill${i}`, [R.iron[2], R.red[2], R.blue[1]][i % 3]!, [R.cloth, R.gold, R.cloth, R.blossom, R.red, R.cloth, R.water][i % 7]!); }
    c.fillStyle = 'rgba(58,24,84,0.2)'; for (const [x, w] of [[18, 6], [21, 3]] as const) c.fillRect(x, 24, w, 40);
    px(c, R.gold[4], 8, 36, 8, 1); px(c, R.iron[1], 8, 39, 6, 1); px(c, R.iron[1], 8, 41, 7, 1); px(c, R.iron[1], 8, 43, 5, 1);
    field(c, R.stone, 1, 60, 24, 8, (i, j) => { const u = (i - 11.5) / 12; const v = j - Math.round(3 * Math.sqrt(1 - u * u)); return v < 0 || v > 4 ? null : turn(u) - (v === 0 ? -0.9 : v === 1 ? 0.8 : 0); });
    field(c, R.roofGreen, 0, 12, 26, 15, (i, j) => {
      const u = (i - 12.5) / (j < 9 ? 2 + 10 * Math.sin((j / 9) * 1.571) : 12.4);
      if (Math.abs(u) > 1) return null;
      const v = j - 9 - Math.round(3 * Math.sqrt(1 - u * u));
      return v > 2 ? null : v > 0 ? turn(u) - 1.4 : v === 0 ? turn(u) + 0.8 : turn(u) - (Math.floor((Math.asin(u) + 2) * 3) !== Math.floor((Math.asin(u) + 2.12) * 3) ? 1.6 : 0);
    });
    ball(c, R.gold, 12, 10, 2, 2, 'press');
    scraps(c, [[23, 65]]);
  },
  plain_laws: board(38, 25, 32, (c) => {
    for (let i = 0; i < 12; i++) { const [x, y] = [3 + (i % 6) * 6 + (i % 6 > 2 ? 1 : 0), 35 + Math.floor(i / 6) * 10]; paper(c, x, y, 5, 8, `law${i}`, R.iron[2]); pin(c, x + 2, y - 1, i % 2 ? R.blue : R.red); }
    px(c, R.leaf[2], 17, 42); px(c, R.leaf[3], 18, 41); px(c, R.red[3], 17, 39, 2, 1); px(c, R.sand[2], 3, 48, 2, 3);
  }),
  audited_police: board(26, 30, 30, (c) => {
    field(c, R.night, 2, 32, 26, 26, (i, j) => 1.7 + ((i * 3 + j * 5) % 17 < 2 ? 0.7 : 0));
    // A stroke for each search, in fives.
    dots(c, 4, 34, { w: ['#f6ecd4'], y: [R.gold[4]], g: [R.stone[4]] }, `
      yy.yyy.yy.yy.yyy.y....
      ......................
      w.w.w.w..w.w.w.w..w.w.
      w.w.www..w.w.www..w.w.
      wwwww.w..wwwww.w..w.w.
      w.w.w.w..w.w.w.w..w.w.
      ......................
      w.w.w.w..w.w.w........
      w.w.www..w.w.w........
      wwwww.w..w.w.w........
      w.w.w.w..w.w.w........
      ......................
      ggg.gg.ggg.gg..ggggg..
      ......................
      gg.ggg.gg.gggg.ggggg..
      ......................
      ggg.g.gggg.....ggggg..
      ......................
      gg.gg.ggg.gg...ggggg..`);
    px(c, R.cloth[5], 24, 58, 3, 1); px(c, R.cloth[3], 20, 59, 3, 1);
  }),
  bug_bounty: board(18, 26, 32, (c) => {
    paper(c, 4, 35, 14, 15, 'bounty', R.blue[1]);
    // A beetle, and what it is worth.
    dots(c, 7, 37, { '012345': R.red, n: ['#17131f'] }, `
      n.n..n.n
      .n4334n.
      n443n32n
      .n43n2n.
      n443n32n
      .n..n.n.`);
    px(c, R.cloth[4], 5, 44, 12, 5);
    for (const x of [6, 10, 14]) { px(c, R.gold[4], x, 45, 3, 3); px(c, R.gold[2], x + 1, 46, 2, 2); }
    paper(c, 7, 51, 10, 5, 'thanks', R.leaf[2]); pin(c, 10, 34); pin(c, 11, 50, R.leaf);
  }),
  migrant_registry: (c) => {
    boards(c, R.wood, 1, 46, 34, 6, { b: 6, t: 3.6 }); px(c, R.wood[5], 1, 51, 34, 1); px(c, R.wood[0], 2, 52, 32, 2);
    for (const x of [2, 30]) rod(c, R.wood, x, 52, 4, 16, 3);
    boards(c, R.wood, 6, 53, 24, 6, { b: 6, t: 2 }); px(c, R.gold[3], 16, 55, 4, 1);
    // The ledger is ruled in columns; the ink pad is dry at one end.
    dots(c, 4, 40, { '012345': R.cloth, r: [R.red[3]], n: [R.iron[2]], b: [R.blue[1]] }, `
      ..5555554.5555554...
      .55n55r554555r5n54..
      .5nn5nrn5455nrnn54..
      55555r55545555r5554.
      5nnn5rnn545nn5rnn54.
      555555r5545555r5554.
      bbbbbbbbbbbbbbbbbbb.`);
    px(c, R.iron[1], 25, 45, 8, 3); px(c, R.blue[1], 26, 45, 4, 2); px(c, R.stone[3], 30, 45, 2, 2); dots(c, 26, 37, { '012345': R.wood }, `
      .44.
      4543
      .32.
      .32.
      4432
      4322`);
    paper(c, 8, 56, 8, 9, 'reg', R.iron[2]);
  },
};
/** Overlays that are people standing about. */
export const SIGHT_PEOPLE: Record<string, string> = { stability_high: 'patrol', bank_guard: 'patrol', prosperity_high: 'shoppers', cat_breach: 'townsfolk', cat_river: 'shoppers', cat_bankrun: 'crowdmid' };

/** What lies flat or hangs has no dark line under it. */
const FLAT = new Set(['rug', 'puddle', 'manhole', 'bunting', 'cracks', 'grating', 'bars', 'fence']);
/** What joins the next one, left and right: cut square, so that no outline comes between them. */
const JOINS: Record<string, number> = { bars: 16, fence: 16, 'fence-post': 16, bunting: 64 };
const paperStand: Art = board(18, 24, 34, (c) => { paper(c, 4, 37, 14, 18, 'plain', R.iron[2]); seal(c, 13, 49); pin(c, 10, 36); });
/** Others of a kind with the same outline, so that a row of them is not one picture stamped along the street. */
const MORE: Record<string, Art[]> = {
  'stall-veg': [vegStall(1), vegStall(2), vegStall(3)],
  column: [column(1), column(2)],
  lamp: [lamp([R.gold, R.cloth, R.gold]), lamp([R.blue, R.cloth, R.blossom])],
};
const cache = new Map<string, HTMLCanvasElement>();
export function objectSprite(kind: string): HTMLCanvasElement {
  let s = cache.get(kind);
  if (!s) {
    const art = sprite(OW, OH, MORE[kind.split('#')[0]!]?.[Number(kind.split('#')[1] ?? 0) - 1] ?? ART[kind as ObjKind] ?? THINGS[kind as Clutter] ?? SIGHT_ART[kind] ?? paperStand, kind === 'cracks' ? null : 'self');
    const { canvas, ctx } = makeCanvas(OW, OH);
    const w = JOINS[kind];
    if (w) ctx.drawImage(art, 4, 0, w, OH, 4, 0, w, OH);
    else {
      // The dark line where a thing meets the ground, so that it stands and does not float.
      if (!FLAT.has(kind)) { ctx.globalAlpha = 0.34; ctx.drawImage(whiten(art, '#2c1238'), 0, 58, OW, 14, 1, 59, OW, 14); ctx.globalAlpha = 1; }
      ctx.drawImage(art, 0, 0);
    }
    cache.set(kind, (s = canvas));
  }
  return s;
}
/** `x`, `y` are the left edge and the ground line in pixels. */
export function drawObject(c: Ctx, kind: string, x: number, y: number): void {
  const n = MORE[kind] ? ((Math.round(x / 16) * 5 + Math.round(y / 16) * 3) >> 1) % (MORE[kind].length + 1) : 0;
  c.drawImage(objectSprite(n ? `${kind}#${n}` : kind), Math.round(x) - 4, Math.round(y) - 68);
}
