/** Every building without a role: streets of separate houses, no two alike, and the backs of houses. */
import { rngFor, type Rng } from '../../engine/rng';
import { makeCanvas, type Ctx } from '../engine/screen';
import { TILE as T, type Building, type TileMap } from '../world/maps';
import { LANDMARKS } from './landmarks';
import {
  apart, band, barrel, beam, boards, brickwork, canopy, casement, cat, crate, creeper, dim, doorway, dormer, drainpipe, eave, firewood, gableRoof, gableRows,
  garland, hanging, hood, inside, lantern, oriel, plaster, plinth, pigeons, pot, quoins, roofing, sheet, shopfront, slope, stack, stoop, timber, verge, washing, worn, balcony,
  type Cover, type Roofing, type Fittings, type Leaf, type Look, type Trade, type Trademark,
} from './masonry';
import { px } from './paint';
import { R, type Ramp } from './palette';
export type { Fittings, Moving, Win } from './masonry';

/** Limewash colours. */
const OCHRE: Ramp = ['#7c3820', '#b06024', '#dc9438', '#f2b652', '#fad07a', '#ffecac'];
const ROSE: Ramp = ['#742a48', '#ac4c58', '#dc7c68', '#ee987c', '#f8b896', '#ffe0c0'];
const TEAL: Ramp = ['#1c4460', '#2c7080', '#56a898', '#76bea6', '#9cd4b6', '#daf2d4'];
const CREAM: Ramp = ['#6c4a50', '#a47c68', '#dcb888', '#eed2a2', '#f8e4ba', '#fff6dc'];
const SKY: Ramp = ['#24386c', '#40609c', '#7aa8d0', '#98c0de', '#b8d8ea', '#ecfaf8'];
const CORAL: Ramp = ['#641c34', '#9c3438', '#d05c46', '#e67a54', '#f4986c', '#fcccA0'];
const LIME: Ramp = ['#34502c', '#5c7c34', '#a4b850', '#bccc6a', '#d2de88', '#f4f8c4'];
const FLORA = { hot: [R.red, R.gold], pink: [R.blossom, R.cloth], mix: [R.red, R.blossom, R.gold], cool: [R.blue, R.cloth] } as const;

type Wall = 'plaster' | 'timber' | 'brick' | 'boards';
type Form = 'saddle' | 'hip' | 'gable' | 'stepped' | 'mansard';
/** What stands on the ground floor, by its left edge in pixels from the house's own. */
type Ground =
  | ['shop', number, number, Trade, Ramp] | ['window', number, Look?] | ['gate', number, Ramp] | ['logs', number, number, number] | ['barrel', number]
  | ['crate', number, number, Ramp] | ['pot', number, number, (readonly Ramp[])?, number?];
interface Plan {
  /** Width in tiles. */
  w: number;
  floors: 0 | 1 | 2;
  wall: Wall;
  tone: Ramp;
  /** Another skin for the ground floor. */
  foot?: [Wall, Ramp];
  form: Form;
  cover: Cover;
  slate: Ramp;
  moss?: number;
  /** How far the roof runs back, in pixels. */
  deep: number;
  paint: Ramp;
  trim: Ramp;
  leaf?: Leaf;
  arch?: boolean;
  /** Middles of the upper windows, and what they look like. */
  cols: number[];
  look: Look;
  /** Upper windows without a flower box, by number. */
  bare?: number[];
  /** A roof over the door; steps up to it; a bay window, by its middle. */
  hood?: boolean;
  stoop?: boolean;
  bay?: number;
  dormers?: number[];
  /** Chimneys: distance from the left, and height. */
  stacks?: Array<[number, number, Ramp?]>;
  ground: Ground[];
  extra?: (h: Site) => void;
}
/** A house being drawn: its corner, its eave, its foot. */
interface Site { c: Ctx; f: Fittings; r: Rng; X: number; W: number; fy: number; foot: number; mid: number; cover: Roofing }

const skin = (s: Site, kind: Wall, k: Ramp, y: number, h: number): void => {
  const { c, r, X, W } = s;
  if (kind === 'brick') brickwork(c, r, k, X, y, W, h);
  else if (kind === 'boards') boards(c, r, k, X, y, W, h);
  else if (kind === 'timber') {
    const posts = W > 70 ? [0, Math.round(W / 3) - 2, Math.round((W * 2) / 3) - 3, W - 5] : W > 60 ? [0, W / 2 - 2, W - 5] : [0, W - 5];
    timber(c, r, k, X, y, W, h, posts, Math.min(21, h - 8), W > 70 ? [[4, 1], [W - 23, -1]] : []);
  } else plaster(c, r, k, X, y, W, h);
};

/** One house, drawn apart so that its outline runs round roof, eaves and chimneys and cuts it from its neighbours. */
const PAD = 5;
function house(c0: Ctx, f: Fittings, r: Rng, p: Plan, X: number, foot: number, doors: number[]): number {
  const W = p.w * T;
  const front = 36 + p.floors * 30;
  const fy = foot - front;
  const mid = X + W / 2;
  const half = W / 2 + 3;
  const pointed = p.form === 'gable' || p.form === 'stepped';
  const over = p.stacks ? 14 : 4;
  const rise = pointed ? Math.min(Math.round(half * 0.86), fy - over - 6) : 0;
  const deep = Math.max(6, Math.min(p.deep, fy - rise - over));
  const top = fy - rise - deep;
  apart(c0, X - PAD, 0, W + PAD * 2, foot, (c) => {
    const cover = roofing(r, p.cover, p.slate, p.moss ?? 0.5);
    const bare = roofing(r, p.cover, p.slate, 0);
    const s: Site = { c, f, r, X, W, fy, foot, mid, cover };

    // The roof.
    if (pointed) gableRoof(c, cover, p.slate, mid, top, half, rise, deep + 4);
    else if (p.form === 'mansard') {
      const lid = Math.round(deep * 0.3);
      slope(c, cover, p.slate, X + 3, top, W - 6, lid, 10, 7);
      slope(c, cover, p.slate, X - 1, top + lid, W + 2, deep - lid, 0, 4);
      px(c, p.trim[0]!, X + 1, top + lid - 2, W - 2, 5);
      px(c, p.trim[4]!, X + 2, top + lid - 2, W - 4, 2);
      px(c, p.trim[2]!, X + 2, top + lid, W - 4, 2);
      dim(c, 0.35, X + 2, top + lid + 3, W - 4, 3);
    } else slope(c, cover, p.slate, X - 3, top, W + 6, deep, p.form === 'hip' ? Math.min(20, W * 0.32) : 0, p.form === 'hip' ? 8 : 0);
    if (p.form === 'saddle') for (const a of [X - 3, X + W]) for (let j = top + 3; j < fy; j += 6) { px(c, p.slate[0]!, a, j, 3, 6); px(c, p.slate[a < X ? 4 : 2]!, a, j, 3, 4); px(c, p.slate[a < X ? 5 : 3]!, a, j, 2, 1); }
    for (const [a, h, k] of p.stacks ?? []) stack(c, f, r, X + a, pointed ? top + Math.round((Math.abs(X + a + 7 - mid) * rise) / half) + 4 : Math.max(8, top - 6), h, a % 2 ? 1 : 2, k);

    // The wall.
    skin(s, p.wall, p.tone, fy, front);
    if (pointed) {
      inside(c, gableRows(mid, fy - rise + 3, half - 2, rise), () => {
        if (p.wall === 'timber') {
          plaster(c, r, p.tone, X - 3, fy - rise, W + 6, rise + 3);
          for (const a of [-14, 9]) beam(c, r, mid + a, fy - rise, 5, rise + 2);
          beam(c, r, X, fy - 8, W, 5);
        } else skin({ ...s, X: X - 3, W: W + 6 }, p.wall, p.tone, fy - rise, rise + 1);
      });
    }
    const gy = foot - 33;
    if (p.foot) { skin(s, p.foot[0], p.foot[1], gy, 33); }
    // Shade gathers on the side away from the sun, and the near edge catches it.
    dim(c, 0.16, X + W - 6, fy, 6, front);
    dim(c, 0.14, X + W - 3, fy, 3, front);
    if (p.wall === 'plaster' && p.floors) quoins(c, p.trim, X, fy + 8, foot - fy - 41, false);
    if (p.wall === 'plaster' && p.floors) quoins(c, p.trim, X + W, fy + 8, foot - fy - 41, true);
    if (p.floors) {
      if (p.wall === 'timber') {
        // The upper floor stands out over the street on the ends of its joists.
        dim(c, 0.45, X, gy + 3, W, 6);
        beam(c, r, X - 1, gy - 5, W + 2, 6);
        for (let i = 2; i < W - 3; i += 8) { px(c, R.bark[0], X + i, gy + 1, 5, 4); px(c, R.bark[3], X + i, gy + 1, 4, 3); px(c, R.bark[4], X + i, gy + 1, 3, 1); }
      } else band(c, p.trim, X, gy - 2, W);
    }
    plinth(c, r, R.stone, X, foot - 8, W, 8);

    // Windows upstairs.
    for (let i = 0; i < p.floors; i++) p.cols.forEach((a, n) => casement(c, f, r, X + a - 5, fy + 11 + i * 30, 10, 13, { trim: p.trim, ...p.look, box: i === p.floors - 1 && !p.bare?.includes(n) ? p.look.box : undefined }));
    if (p.bay !== undefined) oriel(c, f, r, bare, p.slate, X + p.bay, fy + 12, p.paint, p.trim, p.look.box);
    if (p.floors > 1) band(c, p.trim, X, fy + 35, W);

    // The street.
    for (const g of p.ground) {
      const a = X + g[1];
      if (g[0] === 'window') casement(c, f, r, a, foot - 26, 10, 12, { trim: p.trim, ...p.look, ...g[2] });
      else if (g[0] === 'gate') doorway(c, g[2], p.trim, a + 13, foot, 26, 27, true, 'plank');
    }
    for (const d of doors) {
      if (d < X || d > X + W) continue;
      if (p.stoop) stoop(c, p.trim, d, foot);
      doorway(c, p.paint, p.trim, d, foot - (p.stoop ? 5 : 0), 16, 25, p.arch ?? false, p.leaf ?? 'glazed');
      if (p.hood) hood(c, bare, p.slate, d, foot - (p.stoop ? 33 : 30));
    }
    for (const g of p.ground) if (g[0] === 'shop') { shopfront(c, f, r, X + g[1], foot, g[2], p.paint, g[3]); canopy(c, g[4], X + g[1] - 3, foot - 34, g[2] + 6); }

    // The edge of the roof comes last: it hangs over everything.
    if (p.form === 'gable') verge(c, p.slate, mid, fy - rise - 3, half + 1, rise + 1, p.wall === 'timber' ? R.bark : R.wood);
    else if (p.form === 'stepped') steps(c, p.trim, mid, fy, half - 2, rise, p.tone, r);
    else eave(c, p.slate, X - 4, fy - 4, W + 8);
    if (p.dormers) for (const a of p.dormers) dormer(c, f, r, bare, p.slate, X + a, fy - 8, p.tone, { trim: p.trim, curtain: p.look.curtain });
    if (pointed && rise > 24) casement(c, f, r, mid - 4, fy - 14, 8, 9, { trim: p.trim, kind: 'round' });
    for (const g of p.ground) {
      const a = X + g[1];
      if (g[0] === 'logs') firewood(c, r, a, foot, g[2], g[3]);
      else if (g[0] === 'barrel') barrel(c, a, foot);
      else if (g[0] === 'crate') crate(c, r, a, foot, g[2], g[3]);
      else if (g[0] === 'pot') pot(c, r, a, foot, g[2], g[3], g[4]);
    }
    p.extra?.(s);
  });
  return top;
}

/** The parapet of a stepped gable, with a coping on every step. */
function steps(c: Ctx, k: Ramp, cx: number, fy: number, half: number, rise: number, tone: Ramp, r: Rng): void {
  const n = 4;
  const w = Math.floor((half - 7) / (n - 1));
  const h = Math.round((rise + 2) / n);
  for (let i = 0; i < n; i++) {
    const a = i === n - 1 ? 7 : half - i * w;
    const y = fy - (i + 1) * h + 2;
    for (const s of [0, 1]) {
      const x = s ? cx + a - (i === n - 1 ? 7 : w) : cx - a;
      const q = i === n - 1 ? 7 : w;
      brickwork(c, r, tone, x, y + 3, q, h + 1);
      if (s) dim(c, 0.18, x, y + 3, q, h + 1);
      px(c, k[0]!, s ? x + q : x - 1, y + 3, 1, h - 2);
      px(c, k[0]!, x - 1, y - 1, q + 2, 5);
      px(c, k[4]!, x - 1, y, q + 2, 2);
      px(c, k[5]!, x - 1, y, q + 1, 1);
      px(c, k[2]!, x - 1, y + 2, q + 2, 1);
      dim(c, 0.35, x, y + 4, q, 2);
    }
  }
}

// ---------------------------------------------------------------- the houses

const sign = (mark: Trademark, a: number, up: number, back: Ramp, left = false) => (s: Site): void => hanging(s.c, s.X + a, s.foot - up, mark, back, left);
const all = (...k: Array<(s: Site) => void>) => (s: Site): void => k.forEach((f) => f(s));
const vine = (a: number, w: number, h: number, bloom?: readonly Ramp[], k: Ramp = R.leaf) => (s: Site): void => creeper(s.c, s.r, s.X + a, s.foot - h, w, h, k, bloom);
const pipe = (a: number, k: Ramp = R.roofGreen) => (s: Site): void => drainpipe(s.c, s.X + a, s.fy + 2, s.foot - s.fy - 2, k);
const lamp = (a: number, up = 26) => (s: Site): void => lantern(s.c, s.f, s.X + a, s.foot - up);
const hole = (a: number, up: number, w: number, h: number, k: Ramp) => (s: Site): void => worn(s.c, s.r, k, s.X + a, s.foot - up, w, h);

const rose = (at: Array<[number, number]>, bloom?: readonly Ramp[], thick = 6) => (s: Site): void => garland(s.c, s.r, at.map(([a, b]) => [s.X + a, s.foot - b]), thick, R.leaf, bloom);

const STREET: Record<string, Plan[]> = {
  a0: [
    { w: 4, floors: 1, wall: 'brick', tone: R.brick, form: 'stepped', cover: 'round', slate: R.roofBlue, deep: 60, paint: R.leafCool, trim: R.sand, cols: [15, 49], look: { kind: 'arch', curtain: R.leafCool, box: FLORA.pink },
      stacks: [[7, 24]], ground: [['shop', 14, 44, 'bread', R.red], ['barrel', 0]], extra: sign('pretzel', 25, 56, R.blue) },
    { w: 5, floors: 1, wall: 'plaster', tone: OCHRE, form: 'saddle', cover: 'round', slate: R.roofRed, deep: 86, paint: R.roofBlue, trim: R.marble, cols: [18, 62], look: { shutters: R.roofBlue, curtain: R.red, box: FLORA.hot }, bare: [1], stoop: true,
      dormers: [22, 58], stacks: [[52, 30]], ground: [['shop', 45, 29, 'fruit', R.leafCool], ['crate', 47, 13, R.red], ['crate', 61, 13, R.leaf]], extra: all(hole(33, 56, 11, 12, OCHRE), (s) => cat(s.c, s.X + 57, s.fy + 25), rose([[2, 0], [3, 24], [7, 38], [24, 40], [34, 37]], FLORA.pink)) },
  ],
  a35: [
    { w: 3, floors: 2, wall: 'plaster', tone: TEAL, form: 'mansard', cover: 'round', slate: R.roofBlue, deep: 66, paint: R.red, trim: R.marble, cols: [24], look: { shutters: R.red, curtain: R.blossom, box: FLORA.mix },
      dormers: [24], stacks: [[4, 26, R.sand]], ground: [['window', 19, { shutters: R.red }], ['pot', 41, 10, FLORA.hot]], extra: vine(0, 16, 88, FLORA.pink) },
    { w: 3, floors: 1, wall: 'timber', tone: CREAM, foot: ['brick', R.brick], form: 'gable', cover: 'round', slate: R.brick, deep: 80, paint: R.leafCool, trim: R.plank, leaf: 'plank', arch: true, cols: [24], look: { box: FLORA.hot, bars: 2 },
      stacks: [[32, 24]], ground: [['pot', 42, 9, FLORA.pink]], extra: lamp(3) },
    { w: 3, floors: 1, wall: 'plaster', tone: ROSE, form: 'hip', cover: 'pan', slate: R.roofRed, deep: 78, paint: R.leafCool, trim: R.marble, cols: [], bay: 22, look: { box: FLORA.pink },
      dormers: [24], stacks: [[30, 24]], ground: [['shop', 4, 37, 'books', R.blue]], extra: pipe(43) },
  ],
  b0: [
    { w: 4, floors: 1, wall: 'timber', tone: CREAM, foot: ['plaster', CREAM], form: 'gable', cover: 'round', slate: R.roofRed, deep: 50, paint: R.roofBlue, trim: R.plank, cols: [18, 46], look: { box: FLORA.hot, bars: 2 },
      stacks: [[8, 24]], ground: [['window', 12], ['logs', 32, 28, 22]], extra: vine(50, 15, 72) },
    { w: 3, floors: 1, wall: 'plaster', tone: SKY, form: 'mansard', cover: 'slate', slate: R.roofBlue, deep: 56, paint: R.gold, trim: R.marble, cols: [24], look: { shutters: R.gold, curtain: R.red, box: FLORA.hot },
      dormers: [24], stacks: [[31, 22, R.sand]], ground: [['shop', 5, 38, 'jars', R.gold]] },
    { w: 5, floors: 1, wall: 'plaster', tone: CORAL, form: 'saddle', cover: 'pan', slate: R.brick, deep: 66, paint: R.leafCool, trim: R.sand, cols: [18, 62], look: { shutters: R.leafCool, curtain: R.red, box: FLORA.pink }, stoop: true, arch: true,
      dormers: [40], stacks: [[6, 28], [59, 24]], ground: [['shop', 45, 31, 'cloth', R.blue]], extra: all((s) => washing(s.c, s.r, s.X + 27, s.fy + 14, 28), hole(1, 28, 9, 12, CORAL)) },
  ],
  b12: [
    { w: 5, floors: 1, wall: 'brick', tone: R.brick, form: 'hip', cover: 'slate', slate: R.roofGreen, deep: 64, paint: R.leafCool, trim: R.sand, cols: [13, 67], bay: 40, look: { kind: 'arch', curtain: R.blossom, box: FLORA.pink },
      dormers: [22, 58], stacks: [[33, 24]], ground: [['gate', 6, R.leafCool], ['window', 56, {}], ['barrel', 38]], extra: vine(68, 12, 66, FLORA.pink) },
    { w: 3, floors: 1, wall: 'plaster', tone: OCHRE, form: 'gable', cover: 'pan', slate: R.roofRed, deep: 56, paint: R.blue, trim: R.marble, cols: [24], look: { shutters: R.blue, curtain: R.red, box: FLORA.hot }, hood: true,
      stacks: [[4, 22]], ground: [['pot', 43, 9, FLORA.hot], ['pot', 5, 9, FLORA.pink]] },
    { w: 4, floors: 1, wall: 'timber', tone: ROSE, foot: ['brick', R.brick], form: 'saddle', cover: 'shingle', slate: R.wood, deep: 58, paint: R.leafCool, trim: R.plank, cols: [17, 47], look: { box: FLORA.mix }, bare: [0],
      dormers: [32], stacks: [[45, 26]], ground: [['shop', 9, 46, 'flowers', R.blossom], ['pot', 5, 9, FLORA.mix], ['pot', 59, 9, FLORA.pink]], extra: (s) => cat(s.c, s.X + 12, s.fy + 25, R.stone, true) },
  ],
  c0: [
    { w: 3, floors: 1, wall: 'plaster', tone: TEAL, form: 'gable', cover: 'round', slate: R.roofRed, deep: 24, paint: R.wood, trim: R.marble, cols: [24], look: { shutters: R.plank, curtain: R.red, box: FLORA.hot },
      stacks: [[33, 20]], ground: [['window', 8, {}], ['logs', 26, 20, 18]] },
    { w: 4, floors: 1, wall: 'brick', tone: R.brick, form: 'hip', cover: 'slate', slate: R.roofBlue, deep: 42, paint: R.leafCool, trim: R.sand, arch: true, cols: [16, 48], look: { kind: 'arch', curtain: R.red },
      dormers: [32], stacks: [[6, 22]], ground: [['window', 46, {}], ['pot', 41, 8, FLORA.hot]], extra: all((s) => balcony(s.c, s.r, s.X + 5, s.fy + 20, 54), vine(54, 10, 62, FLORA.pink)) },
    { w: 2, floors: 1, wall: 'plaster', tone: OCHRE, form: 'gable', cover: 'pan', slate: R.brick, deep: 36, paint: R.red, trim: R.marble, cols: [16], look: { curtain: R.red, box: FLORA.mix }, ground: [['window', 11, {}]], extra: pipe(27) },
  ],
  c34: [
    { w: 3, floors: 1, wall: 'brick', tone: R.brick, form: 'stepped', cover: 'round', slate: R.roofBlue, deep: 28, paint: R.gold, trim: R.sand, cols: [15], look: { kind: 'arch', curtain: R.red, box: FLORA.hot },
      ground: [['shop', 5, 38, 'jars', R.leafCool]], extra: sign('grapes', 28, 58, R.gold) },
    { w: 4, floors: 1, wall: 'plaster', tone: LIME, form: 'saddle', cover: 'round', slate: R.roofRed, deep: 40, paint: R.blue, trim: R.marble, cols: [17, 47], look: { shutters: R.blue, curtain: R.red, box: FLORA.pink }, stoop: true,
      dormers: [18, 46], stacks: [[26, 20]], ground: [['window', 47, {}], ['crate', 45, 16, R.autumn]], extra: vine(56, 9, 50) },
    { w: 3, floors: 1, wall: 'timber', tone: CREAM, foot: ['boards', R.plank], form: 'hip', cover: 'shingle', slate: R.wood, deep: 44, paint: R.red, trim: R.plank, cols: [24], look: { bars: 2, box: FLORA.hot },
      dormers: [24], stacks: [[32, 22]], ground: [['gate', 11, R.red]] },
  ],
};
/** What rises behind the front row where a street is deep. */
const BEHIND: Plan[] = [
  { w: 4, floors: 1, wall: 'plaster', tone: ROSE, form: 'hip', cover: 'slate', slate: R.roofBlue, deep: 44, paint: R.red, trim: R.marble, cols: [16, 48], look: {}, stacks: [[8, 22]], ground: [] },
  { w: 3, floors: 1, wall: 'plaster', tone: CREAM, form: 'gable', cover: 'round', slate: R.brick, deep: 30, paint: R.red, trim: R.marble, cols: [24], look: {}, ground: [] },
  { w: 4, floors: 1, wall: 'timber', tone: CREAM, form: 'saddle', cover: 'pan', slate: R.roofRed, deep: 40, paint: R.red, trim: R.plank, cols: [16, 48], look: {}, stacks: [[40, 24]], ground: [] },
];
/** Seen from the yards and roofs behind them: no doors, few windows, pipes and creepers. */
const BACKS: Plan[] = [
  { w: 4, floors: 0, wall: 'brick', tone: R.brick, form: 'saddle', cover: 'round', slate: R.roofRed, deep: 18, paint: R.leafCool, trim: R.sand, cols: [], look: { kind: 'arch', curtain: R.red }, stacks: [[44, 12]],
    ground: [['window', 10, { box: FLORA.pink }], ['window', 42, { box: FLORA.hot }], ['barrel', 50]], extra: all(pipe(29), (s) => pigeons(s.c, s.X + 12, s.fy - 13, 3)) },
  { w: 3, floors: 0, wall: 'plaster', tone: OCHRE, form: 'gable', cover: 'pan', slate: R.roofRed, deep: 10, paint: R.leafCool, trim: R.marble, cols: [], look: { shutters: R.leafCool, curtain: R.red },
    ground: [['window', 19, { box: FLORA.pink }], ['pot', 6, 9, FLORA.hot], ['pot', 42, 8, FLORA.pink]] },
  { w: 5, floors: 0, wall: 'timber', tone: CREAM, form: 'saddle', cover: 'shingle', slate: R.wood, deep: 14, paint: R.red, trim: R.plank, cols: [], look: { bars: 2 }, stacks: [[10, 13]],
    ground: [['window', 35, { box: FLORA.mix }], ['logs', 55, 24, 17]], extra: all(vine(0, 20, 38), (s) => cat(s.c, s.X + 50, s.fy - 14)) },
  { w: 3, floors: 0, wall: 'plaster', tone: TEAL, form: 'saddle', cover: 'slate', slate: R.roofBlue, deep: 19, paint: R.red, trim: R.marble, cols: [], look: { shutters: R.red, curtain: R.cloth }, stacks: [[30, 13, R.sand]],
    ground: [['window', 19, { box: FLORA.hot }], ['crate', 1, 14, R.autumn], ['pot', 43, 8, FLORA.pink]] },
  { w: 4, floors: 0, wall: 'plaster', tone: ROSE, form: 'saddle', cover: 'pan', slate: R.brick, deep: 15, paint: R.blue, trim: R.sand, cols: [], look: { curtain: R.blue }, stacks: [[24, 13]],
    ground: [['window', 8, {}], ['window', 46, { box: FLORA.pink }], ['barrel', 26]], extra: all((s) => washing(s.c, s.r, s.X + 20, s.fy + 13, 26), hole(1, 14, 8, 8, ROSE)) },
  { w: 4, floors: 0, wall: 'boards', tone: R.plank, form: 'gable', cover: 'slate', slate: R.roofGreen, deep: 8, paint: R.red, trim: R.sand, cols: [], look: {}, ground: [['window', 27, { kind: 'arch', box: FLORA.hot }], ['pot', 12, 10, FLORA.pink], ['crate', 44, 15, R.red]] },
];
/** Plans side by side over `w` tiles; the last one takes up what is left. */
function fit(plans: Plan[], w: number, from = 0): Plan[] {
  const out: Plan[] = [];
  for (let i = from, left = w; left > 0; i++) {
    const next = plans[i % plans.length]!;
    const p = next.w > left ? plans.find((k) => k.w === left) ?? next : next;
    // Too narrow a rest goes to the neighbour.
    const q = left - p.w < 2 ? left : p.w;
    out.push(q === p.w ? p : { ...p, w: q, cols: p.cols.filter((a) => a + 9 < q * T), ground: p.ground.filter((g) => g[1] + 16 < q * T) });
    left -= q;
  }
  return out;
}
function row(c: Ctx, f: Fittings, r: Rng, plans: Plan[], foot: number, doors: number[]): void {
  let x = 0;
  const at = plans.map((p) => { const X = x; x += p.w * T; return { p, X, top: -1 }; });
  // Low ones first, so that the eaves of the tall ones hang over them and their shadow falls on them.
  for (const h of [...at].sort((a, b) => a.p.floors - b.p.floors || a.p.w - b.p.w)) {
    h.top = house(c, f, r, h.p, h.X, foot, doors);
    const next = at[at.indexOf(h) + 1];
    if (!next || next.top < 0) continue;
    const low = foot - 40 - next.p.floors * 30;
    c.save();
    c.globalCompositeOperation = 'source-atop';
    for (let i = 0; i < 11; i++) { const y = h.top + 8 + i * 2; if (y < low) dim(c, 0.3, next.X + 4 + i, y, 1, low - y); }
    c.restore();
  }
}
function terrace(c: Ctx, f: Fittings, r: Rng, m: TileMap, b: Building, H: number): void {
  if (H > 180) {
    const back: Fittings = { windows: [], moving: f.moving };
    row(c, back, r, fit(BEHIND, b.w, b.x % 3), H - 92, []);
    // Air between the two rows.
    c.save();
    c.globalCompositeOperation = 'source-atop';
    px(c, 'rgba(150,176,232,0.2)', 0, 0, b.w * T, H);
    c.restore();
  }
  row(c, f, r, STREET[m.id + b.x] ?? fit([...STREET.b0!, ...STREET.b12!], b.w, b.x), H, b.doors.map((d) => (d - b.x + 0.5) * T));
}

// ---------------------------------------------------------------- all buildings

export interface Built { canvas: HTMLCanvasElement; fittings: Fittings }
/** A building as a thing of its own: its picture is `up` taller than its footprint, and clear where there is no building. */
export function paintBuilding(m: TileMap, b: Building): Built {
  const r = rngFor('house', m.id, b.x, b.y);
  const W = b.w * T;
  const H = b.h * T + b.up;
  const { canvas, ctx } = makeCanvas(W, H);
  const f: Fittings = { windows: [], moving: [] };
  // Everything is drawn from the building's own corner.
  const local = { ...b, doors: b.doors.map((d) => d - b.x) };
  const landmark = b.role ? LANDMARKS[b.role] : undefined;
  if (landmark) landmark(ctx, f, r, 0, 0, W, H, local);
  else {
    const draft = sheet(W, H);
    if (b.h <= 2) row(draft.ctx, f, r, fit(BACKS, b.w, b.x + m.id.charCodeAt(0) * 2), H, []);
    else terrace(draft.ctx, f, r, m, b, H);
    ctx.drawImage(draft.canvas, 0, 0);
  }
  return { canvas, fittings: f };
}
