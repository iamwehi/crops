/**
 * The ground of a place, drawn once per map: every pixel asks the tile map what lies there, through a wobble, so that
 * nothing that grows ends on a tile line. Then stones, blades and boards are laid on it, and the edges are dressed.
 * Two spaces: the flat map (tiles times 16), and the drawn one, where raised floors are shifted up by their height.
 */
import { hash, rngFor, type Rng } from '../../engine/rng';
import { makeCanvas, type Ctx } from '../engine/screen';
import { MH, MW, TILE as T, type Building, type Ground, type TileMap } from '../world/maps';
import { DECOR } from '../world/decor';
import { paintBuilding, type Built } from './houses';
import { R, type Ramp } from './palette';

/** Room above the map for what stands taller than its top row. */
export const HEAD = 96;
/** How far the view reaches down behind the back row of houses. */
const VIEW = 64;
const FW = MW * T;
const FH = MH * T;

// ---------------------------------------------------------------- colour and pixels

const hex = (s: string): number => {
  const n = parseInt(s.slice(1), 16);
  return (0xff000000 | ((n & 255) << 16) | (n & 0xff00) | (n >> 16)) >>> 0;
};
/** From a to b. */
const mix = (a: number, b: number, k: number): number => {
  const f = (s: number): number => Math.round(((a >> s) & 255) * (1 - k) + ((b >> s) & 255) * k) << s;
  return (0xff000000 | f(16) | f(8) | f(0)) >>> 0;
};
const DARK = hex('#2a1448');
const LIGHT = hex('#fff6c0');
const dim = (a: number, k: number): number => mix(a, DARK, k);
/** A ramp with the steps between its steps: eleven tones, dark to light. Can lean towards another ramp. */
type Tones = number[];
const tones = (a: Ramp, b: Ramp = a, k = 0): Tones => {
  const p = a.map((s, i) => mix(hex(s), hex(b[i]!), k));
  return Array.from({ length: 11 }, (_, i) => (i % 2 ? mix(p[i >> 1]!, p[(i >> 1) + 1]!, 0.5) : p[i >> 1]!));
};
const at = (t: Tones, i: number): number => t[i < 0 ? 0 : i > 10 ? 10 : Math.round(i)]!;

/** A picture as numbers: far quicker than fillRect for one pixel at a time. */
class Buf {
  readonly d: Uint32Array;
  constructor(readonly w: number, readonly h: number) {
    this.d = new Uint32Array(w * h);
  }
  get(x: number, y: number): number {
    return x >= 0 && y >= 0 && x < this.w && y < this.h ? this.d[y * this.w + x]! : 0;
  }
  set(x: number, y: number, c: number): void {
    if (x >= 0 && y >= 0 && x < this.w && y < this.h) this.d[y * this.w + x] = c;
  }
  rect(x: number, y: number, w: number, h: number, c: number): void {
    for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) this.set(i, j, c);
  }
  dim(x: number, y: number, k: number): void {
    const c = this.get(x, y);
    if (c) this.set(x, y, dim(c, k));
  }
  onto(c: Ctx, x: number, y: number): void {
    const t = makeCanvas(this.w, this.h);
    t.ctx.putImageData(new ImageData(new Uint8ClampedArray(this.d.buffer as ArrayBuffer), this.w, this.h), 0, 0);
    c.drawImage(t.canvas, x, y);
  }
}

// ---------------------------------------------------------------- noise

const LAT = 128;
/** Smooth noise from -1 to 1, about `s` pixels from hill to hill. */
class Noise {
  private v = new Float32Array(LAT * LAT);
  constructor(seed: string) {
    const r = rngFor('noise', seed);
    for (let i = 0; i < this.v.length; i++) this.v[i] = r() * 2 - 1;
  }
  at(x: number, y: number, s: number, layer = 0): number {
    const u = x / s + layer * 17.3 + 40;
    const w = y / s + layer * 31.7 + 40;
    const i = Math.floor(u);
    const j = Math.floor(w);
    let a = u - i;
    let b = w - j;
    a = a * a * (3 - 2 * a);
    b = b * b * (3 - 2 * b);
    const p = (j & 127) * LAT;
    const q = ((j + 1) & 127) * LAT;
    const k = i & 127;
    const l = (i + 1) & 127;
    const { v } = this;
    return (v[p + k]! * (1 - a) + v[p + l]! * a) * (1 - b) + (v[q + k]! * (1 - a) + v[q + l]! * a) * b;
  }
  /** Rough: one value from 0 to 1 per pixel. */
  dot(x: number, y: number): number {
    return (this.v[((y * 53 + (x >> 7) * 29) & 127) * LAT + ((x + (y >> 7) * 41) & 127)]! + 1) / 2;
  }
}

// ---------------------------------------------------------------- what lies where

const KINDS: readonly Ground[] = ['cobble', 'rail', 'grass', 'dirt', 'soil', 'pave', 'terrace', 'plank', 'stair', 'water'];
const [COBBLE, RAILS, GRASS, DIRT, SOIL, PAVE, TERRACE, PLANK, STAIR, WATER] = KINDS.map((_, i) => i) as [number, number, number, number, number, number, number, number, number, number];
/** Up to soil things mingle at their edges; from paving on they were laid along a line. */
const loose = (k: number): boolean => k <= SOIL;
const soft = (k: number): boolean => k >= GRASS && k <= SOIL;
const paved = (k: number): boolean => k === PAVE || k === TERRACE;

const G = tones(R.grass);
const D = tones(R.dirt, R.gold, 0.3);
const S = tones(R.soil);
const P = tones(R.sand, R.marble, 0.42);
const M = tones(R.marble, R.sand, 0.2);
const ST = tones(R.stone, R.sand, 0.4);
const W = tones(R.water);
const PL = tones(R.plank);
const WOOD = tones(R.wood);
const LEAF = tones(R.leaf);
const IRON = tones(R.iron);
const BRICK = tones(R.brick);
/** Flagstones: limestone, and beds of it that run honey, rose and grey. */
const FLAGS = [P, tones(R.sand, R.dirt, 0.15), tones(R.sand, R.brick, 0.1), tones(R.sand, R.stone, 0.42)];
const SLABS = [M, tones(R.marble, R.sand, 0.55), tones(R.marble, R.brick, 0.12), tones(R.marble, R.stone, 0.4)];
/** Setts: mostly a warm grey-brown, with rose, honey and a few cool ones between. */
const SETTS = [tones(R.sand, R.stone, 0.42), tones(R.sand, R.brick, 0.1), tones(R.sand, R.stone, 0.25), tones(R.sand, R.brick, 0.24), tones(R.sand, R.dirt, 0.16), tones(R.stone, R.sand, 0.4)];
const MOSS = mix(hex(R.grass[1]), hex(R.sand[1]), 0.35);
const PETALS = ['#ffffff', '#fbdc6c', '#f4a0c4', '#c8a0f0', '#ffffff'].map(hex);

const TREES = new Set<string>(['oak', 'maple', 'pine', 'blossom', 'willow']);

/** Small hand-drawn things. Letters are tones relative to what they stand on: a b darker, c d lighter, and o a petal. */
const TUFTS = [
  ['..d...', 'd.c.d.', 'cbc.c.', '.bcbc.', '.aabb.'],
  ['...d..', '.d.c.d', '.cbcbc', '..babb', '..aaa.'],
  ['d...d', 'c.d.c', 'bcbcb', '.aab.'],
  ['..d..', '..c.d', 'd.bcc', 'cbcb.', '.aaa.'],
  ['.d...d.', '.cd..c.', 'dbcdbc.', 'cbbcbbc', '.aaaab.'],
];
const CLOVER = [
  ['.cc.cc.', 'cdccdcc', '.ccbcca', 'cc.ccb.', 'cdcadcc', '.cca.cb', '..a..a.'],
  ['..cc...', '.cdcbcc', '..cbcdc', '.cc.bca', 'cdcca..', '.cba...'],
];
const CLOVERS = tones(R.leaf, R.grass, 0.5);
const BLOOM = [['.o.', 'oyo', '.o.', '.b.'], ['o.o', '.y.', 'o.o', '.a.'], ['oo', 'oo', 'ab'], ['.oo', 'oyo', 'oo.', '.a.']];

class Painter {
  /** Flat picture, and the material of each of its pixels. */
  readonly b = new Buf(FW, FH);
  readonly mat = new Uint8Array(FW * FH);
  /** The material by tile, with what is hidden under houses and walls filled in from beside it. */
  readonly g = new Uint8Array(MW * MH);
  /** 1 a house, 2 a wall. */
  readonly masonry = new Uint8Array(MW * MH);
  readonly n: Noise;
  readonly r: Rng;
  constructor(readonly m: TileMap) {
    this.n = new Noise(m.id);
    this.r = rngFor('ground', m.id);
    for (const b of m.buildings) for (let y = Math.max(0, b.y); y < Math.min(MH, b.y + b.h); y++) for (let x = Math.max(0, b.x); x < Math.min(MW, b.x + b.w); x++) this.masonry[y * MW + x] = 1;
    for (const w of m.walls) this.masonry[w.y * MW + w.x] = 2;
    this.fill();
    this.spread();
    this.pits();
    this.lawnEdge();
  }
  kind(x: number, y: number): number {
    return this.g[Math.max(0, Math.min(MH - 1, y)) * MW + Math.max(0, Math.min(MW - 1, x))]!;
  }
  private fill(): void {
    const { m, g } = this;
    for (let i = 0; i < g.length; i++) g[i] = this.masonry[i] ? 255 : KINDS.indexOf(m.ground[i]!);
    for (let more = true; more; ) {
      more = false;
      const was = g.slice();
      for (let i = 0; i < g.length; i++) {
        if (was[i] !== 255) continue;
        const x = i % MW;
        const near = [i + MW < g.length ? i + MW : -1, x > 0 ? i - 1 : -1, x < MW - 1 ? i + 1 : -1, i - MW].filter((j) => j >= 0 && was[j] !== 255 && was[j] !== STAIR && was[j] !== WATER);
        const j = near.find((k) => m.height[k] === m.height[i]) ?? near[0];
        if (j === undefined) continue;
        g[i] = was[j]!;
        more = true;
      }
    }
    for (let i = 0; i < g.length; i++) if (g[i] === 255) g[i] = KINDS.indexOf(m.ground[i]!);
  }
  /** Decides the material of every pixel. */
  private spread(): void {
    const { m, g, mat, n } = this;
    const share = new Float32Array(KINDS.length);
    for (let ty = 0; ty < MH; ty++)
      for (let tx = 0; tx < MW; tx++) {
        const i = ty * MW + tx;
        const own = g[i]!;
        // The nine tiles around, other floors not counted.
        const nb: number[] = [];
        for (let y = -1; y < 2; y++)
          for (let x = -1; x < 2; x++) {
            const [a, b] = [tx + x, ty + y];
            nb.push(a < 0 || b < 0 || a >= MW || b >= MH || m.height[b * MW + a] !== m.height[i] ? own : g[b * MW + a]!);
          }
        const plain = nb.every((k) => k === own);
        const calm = nb.includes(RAILS) ? 0.35 : 1;
        for (let ly = 0; ly < T; ly++)
          for (let lx = 0; lx < T; lx++) {
            const x = tx * T + lx;
            const y = ty * T + ly;
            const o = y * FW + x;
            mat[o] = own;
            if (plain || own === STAIR) continue;
            // Bend the grid first, so that long edges wander; then round it off, so that single tiles are not square.
            const bend = loose(own) || own === WATER ? 9 * calm : 0;
            const ax = Math.max(0, Math.min(1.99, (lx + 8.5 + n.at(x, y, 29, 30) * bend) / T));
            const ay = Math.max(0, Math.min(1.99, (ly + 8.5 + n.at(x, y, 29, 31) * bend) / T));
            const cx = Math.floor(ax);
            const cy = Math.floor(ay);
            let u = ax - cx;
            let v = ay - cy;
            u = u * u * (3 - 2 * u);
            v = v * v * (3 - 2 * v);
            const c = cy * 3 + cx;
            share.fill(0);
            share[nb[c]!]! += (1 - u) * (1 - v);
            share[nb[c + 1]!]! += u * (1 - v);
            share[nb[c + 3]!]! += (1 - u) * v;
            share[nb[c + 4]!]! += u * v;
            const w = (n.at(x, y, 15) * 0.3 + n.at(x, y, 6, 1) * 0.2) * calm;
            let best = -1;
            let most = 0;
            for (let k = 0; k <= SOIL; k++) {
              if (!share[k]) continue;
              const q = share[k]! + (k === GRASS ? w + 0.05 : k === SOIL ? w * 0.4 : k === DIRT ? -w * 0.8 : n.at(x, y, 11, 32) * 0.3);
              if (q > most) [best, most] = [k, q];
            }
            const wild = share[GRASS]! + share[DIRT]! + share[SOIL]!;
            if (own === WATER) {
              if (wild > 0.1 && wild + w * 0.8 > 0.56) mat[o] = share[GRASS]! > share[DIRT]! ? GRASS : best < 0 ? DIRT : best;
            } else if (loose(own)) {
              if (soft(own) && share[WATER]! + w * 0.8 > 0.56) mat[o] = WATER;
              else if (best >= 0) mat[o] = best;
            } else if (own !== PLANK && wild > 0.12 && wild + w > 0.6) mat[o] = share[GRASS]! >= share[DIRT]! ? GRASS : DIRT;
          }
      }
  }
  /** A tree in the paving has a patch of its own to stand in. */
  private pits(): void {
    const { m, mat, n } = this;
    const trees = [...m.objects.filter((o) => o.kind === 'tree').map((o) => [o.x + 0.5, o.y + 1]), ...DECOR[m.id].filter((d) => TREES.has(d.kind)).map((d) => [d.x, d.y])];
    for (const [tx, ty] of trees as Array<[number, number]>)
      for (let j = -11; j <= 11; j++)
        for (let i = -19; i <= 19; i++) {
          const [x, y] = [Math.round(tx * T) + i, Math.round(ty * T) - 3 + j];
          if (x < 0 || y < 0 || x >= FW || y >= FH) continue;
          const k = mat[y * FW + x]!;
          if ((k === COBBLE || paved(k)) && (i / 17) ** 2 + (j / 9) ** 2 + n.at(x, y, 7, 33) * 0.3 < 1) mat[y * FW + x] = GRASS;
        }
  }
  /** Grass does not stop at its line: single blades reach over it, up, down and sideways. */
  private lawnEdge(): void {
    const { mat, r } = this;
    const add: number[] = [];
    const reach = (x: number, y: number): void => {
      if (x < 0 || y < 0 || x >= FW || y >= FH) return;
      const k = mat[y * FW + x]!;
      if (k !== STAIR && k !== PLANK) add.push(y * FW + x);
    };
    for (let y = 1; y < FH - 1; y++)
      for (let x = 1; x < FW - 1; x++) {
        const o = y * FW + x;
        if (mat[o] !== GRASS) continue;
        if (mat[o + FW] !== GRASS && r() < 0.42) {
          const l = 2 + Math.floor(r() * 3.2);
          const s = r() < 0.5 ? -1 : 1;
          for (let k = 1; k <= l; k++) reach(x + (k === l && l > 2 ? s : 0), y + k);
          for (let k = 1; k < l - 1; k++) reach(x - s, y + k);
        }
        if (mat[o - FW] !== GRASS && r() < 0.34) {
          const l = 1 + Math.floor(r() * 3.4);
          const s = r() < 0.5 ? -1 : 1;
          for (let k = 1; k <= l; k++) reach(x + (k === l && l > 1 ? s : 0), y - k);
          if (l > 2) reach(x - s, y - 1);
        }
        for (const s of [-1, 1]) if (mat[o + s] !== GRASS && r() < 0.3) {
          reach(x + s, y);
          reach(x + s * 2, y + (r() < 0.6 ? 1 : -1));
          reach(x + s, y + 1);
        }
      }
    for (const o of add) mat[o] = GRASS;
  }
  is(x: number, y: number, k: number): boolean {
    return x >= 0 && y >= 0 && x < FW && y < FH && this.mat[y * FW + x] === k;
  }
  /** Places a small drawing with its foot at (x, y), only on one material (or on any, for k < 0). */
  stamp(art: readonly string[], x: number, y: number, t: Tones, base: number, k: number, flip = false, petal = 0): void {
    const w = art[0]!.length;
    x -= w >> 1;
    y -= art.length - 1;
    for (let j = 0; j < art.length; j++)
      for (let i = 0; i < w; i++) {
        const q = art[j]![flip ? w - 1 - i : i]!;
        if (q === '.' || (k >= 0 && !this.is(x + i, y + j, k))) continue;
        this.b.set(x + i, y + j, q === 'o' ? petal : q === 'y' ? hex('#f8b830') : at(t, base + (q === 'a' ? -3 : q === 'b' ? -1.6 : q === 'c' ? 1 : 3)));
      }
  }

  // -------------------------------------------------------------- grass

  private lawnTone(x: number, y: number): number {
    const p = this.n.at(x, y, 42, 2) + this.n.at(x, y, 13, 3) * 0.45;
    return p > 0.42 ? 7 : p < -0.38 ? 5 : 6;
  }
  grass(): void {
    const { mat, b, n, r } = this;
    const lift = Array.from({ length: FW }, () => Math.floor(r() * 5));
    for (let y = 0; y < FH; y++)
      for (let x = 0; x < FW; x++) {
        if (mat[y * FW + x] !== GRASS) continue;
        // Short upright blades: a light tip, a body, a dark foot.
        const c = y + lift[x]!;
        const q = n.dot(x, Math.floor(c / 4) * 3 + 1);
        const p = c & 3;
        let t = this.lawnTone(x, y);
        if (q > 0.72) t += p === 0 ? 1.4 : p === 1 ? 1 : 0;
        else if (q < 0.3) t += p > 1 ? -1 : 0;
        b.set(x, y, at(G, t));
      }
    // Thicker growth, in patches.
    for (let y = 4; y < FH; y += 6)
      for (let x = 2; x < FW; x += 8) {
        const i = x + Math.floor(r() * 7);
        const j = y + Math.floor(r() * 5);
        const q = r();
        const f = r();
        if (!this.is(i, j, GRASS)) continue;
        const rich = n.at(i, j, 26, 4);
        const t = this.lawnTone(i, j);
        if (q < 0.2 + rich * 0.34) this.stamp(TUFTS[Math.floor(f * TUFTS.length)]!, i, j, G, t, GRASS, f * 10 % 1 < 0.5);
        else if (rich < -0.52 && q > 0.45) this.stamp(CLOVER[Math.floor(f * 2)]!, i, j, CLOVERS, 6, GRASS, q > 0.7);
        else if (q > 0.965 || (rich > 0.45 && q > 0.86)) {
          b.dim(i + 1, j + 1, 0.2);
          this.stamp(BLOOM[Math.floor(f * 4)]!, i, j, G, t, GRASS, false, PETALS[Math.floor((n.at(i, j, 60, 5) + 1) * 2.5 + f) % 5]!);
        }
      }
    // The rim: lit where it faces the light, dark at the hanging side, and a shadow under it.
    const edge: Array<[number, number]> = [];
    for (let y = 0; y < FH; y++)
      for (let x = 0; x < FW; x++) {
        const me = mat[y * FW + x] === GRASS;
        const up = y > 0 && mat[(y - 1) * FW + x] === GRASS;
        if (!me) {
          const k = up ? 0.46 : y > 1 && mat[(y - 2) * FW + x] === GRASS ? 0.24 : x > 0 && mat[y * FW + x - 1] === GRASS ? 0.26 : y > 2 && mat[(y - 3) * FW + x] === GRASS ? 0.1 : 0;
          if (k) edge.push([y * FW + x, dim(b.d[y * FW + x]!, k)]);
          continue;
        }
        const down = y >= FH - 1 || mat[(y + 1) * FW + x] === GRASS;
        const down2 = y >= FH - 2 || mat[(y + 2) * FW + x] === GRASS;
        const right = x >= FW - 1 || mat[y * FW + x + 1] === GRASS;
        const left = x === 0 || mat[y * FW + x - 1] === GRASS;
        if (!down) edge.push([y * FW + x, at(G, right && left ? 1 : 2)]);
        else if (!down2) edge.push([y * FW + x, at(G, 3)]);
        else if (!right) edge.push([y * FW + x, at(G, 3)]);
        else if (y > 0 && !up) edge.push([y * FW + x, at(G, 8.6)]);
        else if (!left) edge.push([y * FW + x, at(G, 7.6)]);
        else if (y > 3 && y < FH - 4 && mat[(y + 4) * FW + x] !== GRASS && n.dot(x, y) < 0.6) edge.push([y * FW + x, at(G, 4.4)]);
      }
    for (const [o, c] of edge) b.d[o] = c;
  }

  // -------------------------------------------------------------- earth

  dirt(): void {
    const { mat, b, n, r } = this;
    for (let y = 0; y < FH; y++)
      for (let x = 0; x < FW; x++) {
        if (mat[y * FW + x] !== DIRT) continue;
        const p = n.at(x, y * 1.5, 34, 6) + n.at(x, y * 1.7, 9, 7) * 0.55;
        // Old wheel tracks: pairs of long shallow lines.
        const way = y + n.at(x, 0, 90, 8) * 14 + n.at(x, y, 20, 8) * 2;
        const q = ((way % 74) + 74) % 74;
        const worn = n.at(x, y, 48, 9) > -0.25;
        const rut = worn && ((q > 20 && q < 24) || (q > 32 && q < 36));
        const lip = worn && ((q >= 24 && q < 25) || (q >= 36 && q < 37));
        b.set(x, y, at(D, rut ? 6 : lip ? 8 : p > 0.5 ? 8 : p < -0.45 ? 6.6 : 7));
      }
    const put = (x: number, y: number, t: number): void => { if (this.is(x, y, DIRT)) b.set(x, y, at(D, t)); };
    for (let y = 1; y < FH; y += 4)
      for (let x = 0; x < FW; x += 7) {
        const i = x + Math.floor(r() * 6);
        const j = y + Math.floor(r() * 4);
        const q = r();
        const f = r();
        const l = 2 + Math.floor(f * 3);
        if (!this.is(i, j, DIRT)) continue;
        // Scuffs: a dent has a dark upper lip and catches light below.
        if (q < 0.3) for (let k = 0; k < l; k++) put(i + k, j + (k > l / 2 ? 1 : 0), 6);
        else if (q < 0.52) for (let k = 0; k < l; k++) put(i + k, j - (k > l / 2 ? 1 : 0), 8);
        else if (q < 0.6) { for (let k = 0; k <= l; k++) { put(i + k, j, 5); put(i + k + 1, j + 1, 8.6); } }
        else if (q > 0.99) this.dimple(i, j);
        else if (q > 0.968) {
          const c = Math.floor(f * 2.4) + 1;
          for (let k = 0; k < c; k++) this.pebble(i + k * 6 - (k & 1), j + ((k * 5) % 7), 2 + Math.floor((f * 7 + k) % 2));
        } else if (q > 0.93 && n.at(i, j, 50, 34) > -0.1) this.stamp(TUFTS[Math.floor(f * TUFTS.length)]!, i, j, G, 6, DIRT, f > 0.5);
      }
    // Trodden darker along the foot of other things, and crumbs of it on the paving beside.
    for (let y = 1; y < FH - 1; y++)
      for (let x = 1; x < FW - 1; x++) {
        const o = y * FW + x;
        const k = mat[o]!;
        if (k === DIRT) {
          const above = mat[o - FW]!;
          if (above !== DIRT && above !== GRASS) b.d[o] = at(D, 4.6);
        }
      }
  }
  private dimple(x: number, y: number): void {
    const { b } = this;
    for (let j = -3; j <= 3; j++)
      for (let i = -5; i <= 5; i++) {
        const d = (i / 5) ** 2 + (j / 3) ** 2;
        if (d > 1.05 || !this.is(x + i, y + j, DIRT)) continue;
        b.set(x + i, y + j, at(D, d > 0.5 ? (i + j * 1.6 < 0 ? 5 : 8.6) : 6));
      }
  }
  pebble(x: number, y: number, s: number, any = false): void {
    const { b } = this;
    if (!any && !(this.is(x, y, DIRT) && this.is(x + s, y + s, DIRT))) return;
    for (let i = 0; i <= s; i++) b.dim(x + i + 1, y + s, 0.34);
    for (let j = 0; j < s; j++) for (let i = 0; i <= s; i++) if (s < 3 || !((i === 0 || i === s) && (j === 0 || j === s - 1))) b.set(x + i, y + j, at(P, j === 0 ? (i < s ? 8.6 : 7) : i === s ? 3 : j === s - 1 ? 3.6 : 6.4));
  }
  soil(): void {
    const { mat, b, n, r } = this;
    for (let y = 0; y < FH; y++)
      for (let x = 0; x < FW; x++) {
        const o = y * FW + x;
        if (mat[o] !== SOIL) continue;
        // Furrows: a rounded ridge, then a trench. They sway a little.
        const f = (((y + n.at(x, y, 22, 10) * 1.6 + n.at(x, y, 5, 11) * 0.8) % 8) + 8) % 8;
        const q = n.dot(x, y) + n.at(x, y, 4, 12) * 0.4;
        let t = f < 1 ? 7.2 : f < 3 ? 6.4 : f < 5 ? 5.4 : f < 6 ? 4 : f < 7.2 ? 2.4 : 4.4;
        if (q > 0.94) t += 1.5;
        else if (q < 0.1) t -= 1.4;
        const above = y > 0 ? mat[o - FW]! : SOIL;
        const below = y < FH - 1 ? mat[o + FW]! : SOIL;
        if (above !== SOIL) t = 2;
        else if (y > 1 && mat[o - 2 * FW] !== SOIL) t = 3.2;
        else if (below !== SOIL) t = 7.4;
        else if (x > 0 && mat[o - 1] !== SOIL) t = 3;
        b.d[o] = at(S, t);
      }
    // Clods thrown out of the bed.
    for (let y = 2; y < FH - 3; y += 3)
      for (let x = 2; x < FW - 3; x += 5) {
        const [i, j, q] = [x + Math.floor(r() * 4), y + Math.floor(r() * 3), r()];
        if (this.is(i, j, SOIL)) {
          if (q < 0.1) { b.set(i, j, at(S, 8.6)); b.set(i + 1, j, at(S, 7)); b.set(i, j + 1, at(S, 3)); b.set(i + 1, j + 1, at(S, 2)); }
        } else if (this.is(i, j, DIRT) && q < 0.5 && (this.is(i - 4, j, SOIL) || this.is(i + 4, j, SOIL) || this.is(i, j - 4, SOIL) || this.is(i, j + 4, SOIL))) { b.set(i, j, at(S, 7)); b.set(i + 1, j, at(S, 5.4)); b.set(i, j + 1, at(S, 4)); }
      }
  }

  // -------------------------------------------------------------- stone

  /** What is seen between stones: earth, or moss where few feet go. */
  private joint(x: number, y: number, t: Tones, base: number): number {
    const p = this.n.at(x, y, 38, 13) + this.n.at(x, y, 7, 14) * 0.6;
    if (p > 0.5 && this.n.at(x, y, 5, 35) > -0.2) return this.n.dot(x, y) > 0.7 ? at(G, 5) : MOSS;
    return at(t, base + (p < -0.5 ? 0.8 : 0));
  }
  /** One rounded stone lit from the upper left. `rough` is how proud it stands. */
  private sett(x: number, y: number, w: number, h: number, t: Tones, base: number, rough: number, on: (x: number, y: number) => boolean): void {
    const { b } = this;
    for (let j = 0; j < h; j++)
      for (let i = 0; i < w; i++) {
        if ((i === 0 || i === w - 1) && (j === 0 || j === h - 1)) continue;
        if (!on(x + i, y + j)) continue;
        let k = base;
        if (j === h - 1) k -= 1.6 * rough + 0.5;
        else if (i === w - 1) k -= 1.1 * rough + 0.3;
        else if (j === 0) k += 1.1 * rough;
        else if (i === 0) k += 0.6 * rough;
        else if (j === 1 && i < w * 0.55) k += 0.9 * rough;
        b.set(x + i, y + j, at(t, k));
      }
  }
  cobble(): void {
    const { mat, b, n, r } = this;
    const J = tones(R.sand, R.stone, 0.3);
    for (let y = 0; y < FH; y++) for (let x = 0; x < FW; x++) if (mat[y * FW + x] === COBBLE) b.set(x, y, this.joint(x, y, J, 2.5));
    const on = (x: number, y: number): boolean => x >= 0 && y >= 0 && x < FW && y < FH && loose(mat[y * FW + x]!) && mat[y * FW + x] !== GRASS;
    // Laid in fans, the way old squares are.
    const fan = (x: number, row: number): number => {
      const u = ((x % 80) + 80) % 80 / 40 - 1;
      return u * u * 10 + n.at(x, row * 7, 40, 15) * 2.4;
    };
    const lay = (x: number, y: number, w: number, h: number, q: number, f: number): void => {
      const cx = x + (w >> 1);
      const cy = y + (h >> 1);
      const by = (d: number, k: number): boolean => this.is(cx + d, cy, k) || this.is(cx - d, cy, k) || this.is(cx, cy + d, k) || this.is(cx, cy - d, k);
      if (this.is(cx, cy, DIRT) && q < 0.2 && by(10, COBBLE)) { this.strays.push([x, y, w, f]); return; }
      if (!this.is(cx, cy, COBBLE)) return;
      if (q < 0.012) { this.stamp(TUFTS[Math.floor(f * TUFTS.length)]!, cx, cy + 2, G, 5.6, COBBLE); return; }
      const wear = n.at(cx, cy, 70, 16) + n.at(cx, cy, 24, 17) * 0.4;
      const near = this.beside(cx, cy, 7);
      // One quarry, with now and then a stone from another; whole stretches run warmer or cooler.
      const t = SETTS[f < 0.86 ? (n.at(cx, cy, 60, 36) + (f - 0.43) * 0.9 > 0.12 ? 0 : n.at(cx, cy, 44, 39) > 0.1 ? 1 : 2) : f < 0.9 ? 3 : f < 0.95 ? 4 : 5]!;
      // Where people walk the stones are polished flat and pale; where nobody does they stay dark and proud.
      const old = Math.max(-0.8, Math.min(0.5, n.at(cx, cy, 90, 40) * 1.5));
      const base = 5.9 + old + (wear > 0.15 ? 0.6 : 0) + (f * 31 % 1 - 0.5) * 1.3 - (near ? 0.4 : 0);
      this.sett(x, y, w, h, t, base, wear > 0.15 ? 0.7 : 1, on);
      if (w > 7 && f * 23 % 1 < 0.4) for (let k = 0; k < 2; k++) if (on(cx + k, cy + 1)) b.set(cx + k, cy + 1, at(t, base - 0.9));
      if (near && f * 13 % 1 < 0.3) b.set(cx, cy, at(G, 5));
    };
    for (let row = -2; row < FH / 7 + 2; row++)
      for (let x = -Math.floor(r() * 8); x < FW; ) {
        const w = 6 + Math.floor(r() * 5.4);
        const y = Math.round(row * 7 + fan(x + w / 2, row) - 6);
        const [q, f] = [r(), r()];
        // Now and then two small ones do the work of a large.
        if (w < 8 && f > 0.55) { lay(x, y, w, 4, q, f); lay(x, y + 3, w, 4, q, 1 - f); }
        else lay(x, y, w, f * 17 % 1 < 0.35 ? 7 : 6, q, f);
        x += w;
      }
    // Sand blown over the stones, thick in the joints and thin on the crowns.
    for (let y = 0; y < FH; y++)
      for (let x = 0; x < FW; x++) {
        if (mat[y * FW + x] !== COBBLE) continue;
        const p = n.at(x, y, 10, 42) * 0.6 + this.sandy(x, y);
        if (p < 0.5) continue;
        const c = b.get(x, y);
        const low = (c & 255) < 0xb4;
        if (p > 0.86 ? low || n.dot(x, y) < 0.35 : low && p > 0.6) b.set(x, y, mix(c, at(D, p > 0.86 ? 6.4 : 5.4), p > 0.86 ? 0.75 : 0.5));
      }
  }
  /** More sand the nearer the bare earth. */
  private sandy(x: number, y: number): number {
    for (const d of [4, 9]) if (this.is(x + d, y, DIRT) || this.is(x - d, y, DIRT) || this.is(x, y + d, DIRT) || this.is(x, y - d, DIRT)) return d === 4 ? 0.8 : 0.42;
    return 0;
  }
  /** Setts that lie loose in the earth beside their paving; put down after the earth. */
  private strays: Array<[number, number, number, number]> = [];
  loose(): void {
    for (const [x, y, w, f] of this.strays) {
      this.sett(x, y, w, 5, SETTS[f < 0.8 ? 0 : 3]!, 6, 1, (a, c) => this.is(a, c, DIRT));
      for (let i = 1; i < w; i++) if (this.is(x + i, y + 5, DIRT)) this.b.dim(x + i, y + 5, 0.3);
    }
  }
  /** Something soft within d pixels. */
  private beside(x: number, y: number, d: number): boolean {
    for (const [i, j] of [[d, 0], [-d, 0], [0, d], [0, -d]] as const) {
      const [a, c] = [x + i, y + j];
      if (a >= 0 && c >= 0 && a < FW && c < FH && soft(this.mat[c * FW + a]!)) return true;
    }
    return false;
  }
  /** Flagstones of all sizes, fitted together on an 8-pixel lattice. */
  flags(kind: number): void {
    const { r, m } = this;
    const beds = kind === PAVE ? FLAGS : SLABS;
    const CW = FW / 8;
    const CH = FH / 8;
    const free = new Uint8Array(CW * CH);
    const lvl = (x: number, y: number): number => m.height[(y >> 1) * MW + (x >> 1)]!;
    for (let y = 0; y < CH; y++) for (let x = 0; x < CW; x++) free[y * CW + x] = this.g[(y >> 1) * MW + (x >> 1)] === kind ? 1 : 0;
    const fits = (x: number, y: number, w: number, h: number): boolean => {
      if (x + w > CW || y + h > CH) return false;
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (!free[(y + j) * CW + x + i] || lvl(x + i, y + j) !== lvl(x, y)) return false;
      return true;
    };
    const SIZES = [[3, 2], [2, 2], [4, 2], [2, 3], [3, 3], [2, 2], [3, 2], [2, 1]] as const;
    for (let y = 0; y < CH; y++)
      for (let x = 0; x < CW; x++) {
        if (!free[y * CW + x]) continue;
        const first = Math.floor(r() * SIZES.length);
        let [w, h]: readonly [number, number] = [1, 1];
        for (let k = 0; k < SIZES.length; k++) {
          const s = SIZES[(first + k) % SIZES.length]!;
          if (fits(x, y, s[0], s[1])) { [w, h] = s; break; }
        }
        for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) free[(y + j) * CW + x + i] = 0;
        // Mostly one stone; warmer and cooler beds lie in drifts.
        const q = this.n.at(x * 8, y * 8, 64, 43) + (r() - 0.5) * 1.3;
        this.flag(x * 8, y * 8, w * 8, h * 8, beds[q > 0.5 ? 1 : q > 0.28 ? 2 : q < -0.42 ? 3 : 0]!, kind);
      }
  }
  private flag(x: number, y: number, w: number, h: number, t: Tones, kind: number): void {
    const { b, n, r } = this;
    const on = (i: number, j: number): boolean => this.is(i, j, kind);
    const wear = n.at(x + w / 2, y + h / 2, 60, 18);
    const base = 6.9 + (r() - 0.5) * 1.4 + wear * 0.6;
    const J = kind === PAVE ? P : M;
    // The joint wanders, so no two stones have quite straight sides.
    for (let j = 0; j < h; j++)
      for (let i = 0; i < w; i++) {
        const [a, c] = [x + i, y + j];
        if (!on(a, c)) continue;
        const l = n.at(a, c, 9, 19) > 0.35 ? 1 : 0;
        const u = n.at(a, c, 9, 20) > 0.35 ? 1 : 0;
        const right = w - 1 - i;
        const down = h - 1 - j;
        const corner = (i - l) + (j - u) < 1 || right + (j - u) < 1 || (i - l) + down < 1 || right + down < 2;
        if (i < l || j < u || right < 1 || down < 1 || corner) { b.set(a, c, this.joint(a, c, J, 3.4)); continue; }
        let k = base;
        if (down === 1) k -= 1.3;
        else if (right === 1) k -= 0.9;
        else if (j === u) k += 1.2;
        else if (i === l) k += 0.8;
        else {
          // Worn hollows, drawn as patches with an edge.
          const p = n.at(a + x * 3, c * 1.6 + y, 7, 21);
          if (p > 0.52) k += 0.6;
          else if (p < -0.6) k -= 0.6;
        }
        b.set(a, c, at(t, k));
      }
    if (n.at(x, y, 38, 13) > 0.25 && r() < 0.5) this.stamp(TUFTS[Math.floor(r() * 5)]!, x + 1, y + h, G, 5.4, kind, r() < 0.5);
    if (r() < 0.2 && w > 8 && h > 8) {
      // A crack, with a lit edge below it.
      let [i, j] = [x + 3 + Math.floor(r() * (w - 8)), y + 1];
      const end = y + h - 2 - Math.floor(r() * 6);
      const s = r() < 0.5 ? 1 : -1;
      while (j < end) {
        if (on(i, j)) b.set(i, j, at(t, 3.6));
        if (on(i + 1, j)) b.set(i + 1, j, at(t, 8.4));
        if (r() < 0.55) i += s;
        else j++;
        if (i <= x + 1 || i >= x + w - 2) break;
      }
    }
    for (let k = 0; k < (w * h) / 90; k++) {
      const [i, j, q] = [x + 3 + Math.floor(r() * (w - 6)), y + 3 + Math.floor(r() * (h - 6)), r()];
      for (let e = 0; e < 1 + q * 3; e++) if (on(i + e, j) && e < w - 5) b.set(i + e, j, at(t, base + (q < 0.6 ? -1.1 : 1)));
    }
  }
  /** A dressed edge wherever paving meets something else: it stands a little higher, so its front shows. */
  kerbs(): void {
    const { b, m, r } = this;
    const other = (x: number, y: number, k: number, z: number): boolean => {
      if (x < 0 || y < 0 || x >= MW || y >= MH) return false;
      const i = y * MW + x;
      return this.g[i] !== k && this.g[i] !== STAIR && !this.masonry[i] && m.height[i] === z;
    };
    for (let y = 0; y < MH; y++)
      for (let x = 0; x < MW; x++) {
        const k = this.g[y * MW + x]!;
        if (!paved(k) || this.masonry[y * MW + x]) continue;
        const z = m.height[y * MW + x]!;
        const t = k === PAVE ? P : M;
        const [X, Y] = [x * T, y * T];
        const put = (i: number, j: number, v: number): void => { if (this.is(i, j, k)) b.set(i, j, at(t, v)); };
        const cut = [2 + Math.floor(r() * 5), 10 + Math.floor(r() * 4)];
        const tone = [r(), r(), r()].map((q) => 7.6 + (q - 0.5) * 1.1);
        const stone = (i: number): number => tone[i < cut[0]! ? 0 : i < cut[1]! ? 1 : 2]!;
        const line = (across: boolean, a: number, far: boolean): void => {
          for (let i = 0; i < T; i++)
            for (let d = 0; d < 5; d++) {
              const e = far ? 4 - d : d;
              const seam = i === cut[0] || i === cut[1];
              const v = d === 4 ? 3.4 : seam ? 4 : i - 1 === cut[0] || i - 1 === cut[1] ? stone(i) + 1.2 : e === 0 ? stone(i) + 1.3 : e === (far ? 4 : 3) ? stone(i) - 1 : stone(i);
              if (across) put(X + i, a + (far ? -d : d), v);
              else put(a + (far ? -d : d), Y + i, v);
            }
        };
        if (other(x - 1, y, k, z)) line(false, X, false);
        if (other(x + 1, y, k, z)) line(false, X + 15, true);
        if (other(x, y - 1, k, z)) line(true, Y, false);
        if (other(x, y + 1, k, z)) {
          line(true, Y + 13, true);
          for (let i = 0; i < T; i++) { put(X + i, Y + 14, i === cut[0] || i === cut[1] ? 2 : 4.4); put(X + i, Y + 15, 3); for (const [d, q] of [[16, 0.4], [17, 0.22]] as const) if (!this.is(X + i, Y + d, GRASS)) b.dim(X + i, Y + d, q); }
        }
        if (other(x + 1, y, k, z)) for (let j = 0; j < T; j++) if (!this.is(X + 16, Y + j, GRASS)) b.dim(X + 16, Y + j, 0.3);
      }
  }

  // -------------------------------------------------------------- wood, iron, water

  planks(): void {
    const { b, n, r, m } = this;
    const lines: Array<{ next: number; tone: number }> = [];
    for (let row = 0; row < Math.ceil(FH / 5); row++) lines.push({ next: 0, tone: 6 });
    lines.forEach((l, row) => {
      let from = 0;
      for (let x = 0; x < FW; x++) {
        if (x >= l.next) { from = x; l.next = x + 22 + Math.floor(r() * 34); l.tone = 6.2 + (r() - 0.5) * 2.2; }
        const wave = n.at(x, row * 9, 16, 22);
        const knot = n.at(x, row * 7, 11, 23) > 0.72;
        for (let j = 0; j < 5; j++) {
          const y = row * 5 + j;
          if (!this.is(x, y, PLANK)) continue;
          let k = l.tone;
          if (j === 4) k = l.tone - 3;
          else if (x === l.next - 1) k = 2.6;
          else if (j === 0) k += 1.1;
          else if (j === 3) k -= 1;
          else if (j === (wave > 0.1 ? 1 : 2) && Math.abs(wave) > 0.22) k -= 0.9;
          if (knot && j > 0 && j < 3) k = j === 1 ? 3.6 : 4.4;
          if (j === 1 && (x === from + 2 || x === l.next - 4)) k = 2.4;
          b.set(x, y, at(PL, k));
        }
      }
    });
    // The rim of a deck: a beam along each open side.
    for (let i = 0; i < this.g.length; i++) {
      if (this.g[i] !== PLANK || this.masonry[i]) continue;
      const [x, y] = [i % MW, Math.floor(i / MW)];
      const [X, Y] = [x * T, y * T];
      const open = (a: number, c: number): boolean => a >= 0 && c >= 0 && a < MW && c < MH && this.g[c * MW + a] !== PLANK && !this.masonry[c * MW + a] && m.height[c * MW + a] === m.height[i];
      for (const [side, a] of [[open(x - 1, y), X], [open(x + 1, y), X + 11]] as const)
        if (side) for (let j = 0; j < T; j++) for (let d = 0; d < 5; d++) b.set(a + d, Y + j, at(PL, d === 0 ? 8 : d === 4 ? 2 : (y * T + j) % 23 === 0 ? 3 : d === 1 ? 7.4 : 6));
      if (open(x, y + 1)) for (let k = 0; k < T; k++) for (let d = 0; d < 5; d++) b.set(X + k, Y + 11 + d, at(PL, d === 0 ? 8.6 : d === 1 ? 7 : d === 4 ? 1.6 : (X + k) % 29 === 0 ? 2 : 4.4));
    }
  }
  rails(): void {
    const { mat, b, n, r } = this;
    for (let y = 0; y < FH; y++) for (let x = 0; x < FW; x++) if (mat[y * FW + x] === RAILS) b.set(x, y, at(ST, 2.6 + n.dot(x, y)));
    const on = (x: number, y: number): boolean => x >= 0 && y >= 0 && x < FW && y < FH && loose(mat[y * FW + x]!);
    // Ballast: small broken stones, thinning out over the edge.
    for (let y = 0; y < FH; y += 3)
      for (let x = 0; x < FW; x += 4) {
        const [i, j, q] = [x + Math.floor(r() * 2), y + Math.floor(r() * 2), r()];
        if (this.is(i + 1, j + 1, RAILS)) this.sett(i, j, 3 + (q < 0.5 ? 1 : 0), 3, q < 0.2 ? SETTS[3]! : ST, 5.4 + (q * 7 % 1) * 1.8, 1, on);
        else if (q < 0.12 && this.is(i, j, DIRT) && (this.is(i, j - 7, RAILS) || this.is(i, j + 7, RAILS))) this.pebble(i, j, 2);
      }
    for (let i = 0; i < this.g.length; i++) {
      if (this.g[i] !== RAILS || this.masonry[i]) continue;
      const [X, Y] = [(i % MW) * T, Math.floor(i / MW) * T];
      for (const a of [1, 9]) {
        const d = Math.floor(n.dot(X + a, Y) * 2);
        for (let k = 0; k < 14; k++) for (let j = 0; j < 6; j++) b.set(X + a + j, Y + 1 + k, at(WOOD, j === 0 ? 6 + d : j === 5 ? 1 : k === 0 ? 7 : k === 13 ? 1 : (k + d * 3) % 5 === 0 && j > 1 ? 3 : 4 + (j === 3 ? -1 : 0)));
        for (let j = 0; j < 14; j++) b.dim(X + a + 6, Y + 2 + j, 0.4);
      }
      for (const j of [3, 11])
        for (let k = 0; k < T; k++) {
          const tie = (k >= 1 && k < 7) || (k >= 9 && k < 15);
          b.set(X + k, Y + j - 1, at(IRON, k % 16 === 5 ? 10 : 9.4));
          b.set(X + k, Y + j, at(IRON, 6));
          b.set(X + k, Y + j + 1, tie && k % 8 === 2 ? at(BRICK, 6) : at(BRICK, 1.6));
          b.dim(X + k, Y + j + 2, 0.4);
        }
    }
  }
  /** Water by its distance from the shore, and the quay above it. Marks what is open water in `mask`. */
  water(mask: Buf): void {
    const { mat, b, n, r } = this;
    const far = new Uint8Array(FW * FH);
    for (let i = 0; i < far.length; i++) far[i] = mat[i] === WATER || mat[i] === PLANK ? 60 : 0;
    const relax = (o: number, p: number): void => { if (far[p]! + 1 < far[o]!) far[o] = far[p]! + 1; };
    for (let y = 0; y < FH; y++) for (let x = 0; x < FW; x++) if (far[y * FW + x]) { if (x) relax(y * FW + x, y * FW + x - 1); if (y) relax(y * FW + x, (y - 1) * FW + x); }
    for (let y = FH - 1; y >= 0; y--) for (let x = FW - 1; x >= 0; x--) if (far[y * FW + x]) { if (x < FW - 1) relax(y * FW + x, y * FW + x + 1); if (y < FH - 1) relax(y * FW + x, (y + 1) * FW + x); }
    const quay = (x: number, y: number): boolean => {
      const k = mat[y * FW + x]!;
      return k !== WATER && !soft(k) && k !== PLANK;
    };
    for (let x = 0; x < FW; x++) {
      let top = -99;
      let stone = false;
      for (let y = 0; y < FH; y++) {
        const o = y * FW + x;
        if (mat[o] !== WATER) continue;
        if (y > 0 && mat[o - FW] !== WATER) { top = y; stone = quay(x, y - 1); }
        const drop = y - top;
        const high = stone ? 12 : 4;
        if (drop < high && mat[(top - 1) * FW + x] !== PLANK) {
          // A single blade over the water has no bank under it.
          if (!stone && top > 3 && mat[(top - 3) * FW + x] === WATER) { b.d[o] = at(W, 2); mask.d[o] = 0xffffffff; continue; }
          if (!stone) b.d[o] = mat[(top - 1) * FW + x] === GRASS && drop < 2 ? at(S, 3) : at(D, 5 - drop);
          continue;
        }
        const pier = top > 0 && mat[(top - 1) * FW + x] === PLANK && drop < 9;
        const d = far[o]! - (stone || top > 0 && drop < 12 ? Math.min(high, drop) * 0.6 : 0) + n.at(x, y * 1.6, 16, 24) * 5 + n.at(x, y * 2, 6, 25) * 2;
        let t = d < 6 ? 7 : d < 12 ? 6 : d < 20 ? 5 : d < 32 ? 4 : 3;
        if (pier) t = drop < 5 ? 1 : 2.4;
        b.d[o] = at(W, t);
        mask.d[o] = 0xffffffff;
      }
    }
    // Ripples: short curved strokes, lying flat.
    for (let y = 1; y < FH; y += 5)
      for (let x = 0; x < FW; x += 11) {
        const [i, j, q] = [x + Math.floor(r() * 10), y + Math.floor(r() * 5), r()];
        const l = 5 + Math.floor(q * 6);
        for (let k = 0; k < l; k++) {
          const a = i + k;
          const s = j + (k === 0 || k === l - 1 ? 0 : -1);
          const c = b.get(a, s);
          if (mask.get(a, s) && mask.get(a, s + 1)) { b.set(a, s, mix(c, at(W, q > 0.75 ? 10 : 8), 0.55)); if (q > 0.4) b.set(a, s + 1, mix(c, at(W, 2), 0.35)); }
        }
      }
    // Foam where water meets what stands in it, broken up.
    for (let y = 1; y < FH - 1; y++)
      for (let x = 1; x < FW - 1; x++) {
        const o = y * FW + x;
        if (!mask.d[o]) continue;
        const rim = !mask.d[o - FW] ? 0 : !mask.d[o - 2 * FW] && y > 1 ? 1 : !mask.d[o - 1] || !mask.d[o + 1] || !mask.d[o + FW] ? 1 : 9;
        const q = n.at(x, y, 8, 26);
        if (rim === 0 && q > -0.55) b.d[o] = at(W, 10);
        else if (rim === 1 && q > 0) b.d[o] = at(W, 8.6);
        else if (y > 4 && !mask.d[o - 4 * FW] && mask.d[o - 3 * FW] && q < -0.1) b.d[o] = at(W, 8);
      }
    // The quay: a lip of dressed stone, two courses, weed at the waterline.
    for (let ty = 1; ty < MH; ty++)
      for (let tx = 0; tx < MW; tx++) {
        const up = this.g[(ty - 1) * MW + tx]!;
        if (this.g[ty * MW + tx] !== WATER || up === WATER || soft(up) || up === PLANK) continue;
        const [X, Y] = [tx * T, ty * T];
        for (let k = 0; k < T; k++) {
          const lip = this.n.dot(Math.floor((X + k + 4) / 11), 7) * 3;
          const seam = (X + k + 4) % 11 === 0;
          for (let d = -5; d < 0; d++) if (!this.is(X + k, Y + d, GRASS)) b.set(X + k, Y + d, at(P, d === -5 ? 3.4 : seam ? 4 : d === -4 ? 9 : d === -1 ? 6.4 : 7.4 + lip * 0.4));
          for (let d = 0; d < 12; d++) if (this.is(X + k, Y + d, WATER)) {
            const row = Math.floor(d / 6);
            const w = (X + k + row * 6) % 13;
            const j = d % 6;
            const v = 5 + this.n.dot(Math.floor((X + k + row * 6) / 13), row) * 1.5;
            const slime = d > 8.4 + this.n.at(X + k, 0, 3, 27) * 2 + this.n.at(X + k, 5, 14, 27) * 3;
            b.set(X + k, Y + d, d === 0 ? at(ST, 2) : at(slime ? LEAF : ST, (w === 0 || j === 5 ? 1.8 : j === 0 || (d === 1) ? v + 1.6 : j === 4 || w === 12 ? v - 1 : v) - (slime ? 2.6 : 0)));
          }
        }
      }
    // Piles under a pier.
    for (let i = MW; i < this.g.length; i++) {
      if (this.g[i] !== WATER || this.g[i - MW] !== PLANK || (i % MW) % 2) continue;
      const [X, Y] = [(i % MW) * T + 4, Math.floor(i / MW) * T];
      for (let j = 0; j < 9; j++) for (let k = 0; k < 6; k++) { b.set(X + k, Y + j, at(j > 6 ? LEAF : WOOD, k === 0 ? 5 : k === 5 ? 1 : k < 3 ? 4.4 : 3)); mask.set(X + k, Y + j, 0); }
      for (let k = -1; k < 7; k++) b.set(X + k, Y + 9, at(W, 9.4));
    }
  }

  // -------------------------------------------------------------- what the walls do to it

  contact(): void {
    const { b, m, n, r } = this;
    // A ragged step down in light, deepest right at the foot.
    const S1 = [0.5, 0.42, 0.34, 0.26, 0.2, 0.13, 0.08];
    for (let y = 0; y < MH; y++)
      for (let x = 0; x < MW; x++) {
        const i = y * MW + x;
        if (this.masonry[i] === 1 || this.g[i] === WATER || (this.masonry[i] && m.id === 'e')) continue;
        const [X, Y] = [x * T, y * T];
        const wall = (a: number, c: number): boolean => a >= 0 && c >= 0 && a < MW && c < MH && this.masonry[c * MW + a]! > 0 && !(this.masonry[c * MW + a] === 2 && m.height[c * MW + a] === m.height[i] && m.id !== 'e');
        if (this.masonry[i]) continue;
        if (y > 0 && wall(x, y - 1)) {
          for (let k = 0; k < T; k++) {
            const e = n.at(X + k, Y, 5, 28) > 0.2 ? 1 : 0;
            for (let d = 0; d < 7; d++) if (d - e < 6 - (d & 1)) b.dim(X + k, Y + d, S1[Math.max(0, d - e)]!);
          }
          // Weeds take the foot of every wall.
          for (let k = 0; k < 3; k++) {
            const [a, q] = [X + Math.floor(r() * T), r()];
            if (m.ground[i] === 'stair' || m.ground[i] === 'rail' || m.ground[i] === 'plank') continue;
            if (q < 0.42) this.stamp(TUFTS[Math.floor(q * 100) % 5]!, a, Y + 2 + Math.floor(r() * 3), G, 5.4, -1, q < 0.2);
            else if (q < 0.47) this.stamp(BLOOM[Math.floor(q * 1000) % 4]!, a, Y + 4, G, 6, -1, false, PETALS[Math.floor(q * 3000) % 5]);
          }
        }
        if (x > 0 && wall(x - 1, y)) for (let k = 0; k < T; k++) for (let d = 0; d < 6; d++) b.dim(X + d, Y + k, [0.42, 0.34, 0.26, 0.2, 0.12, 0.06][d]!);
        if (x < MW - 1 && wall(x + 1, y)) for (let k = 0; k < T; k++) for (let d = 0; d < 3; d++) b.dim(X + 15 - d, Y + k, [0.32, 0.2, 0.08][d]!);
      }
  }
}

// ---------------------------------------------------------------- walls

/** Rounded stones fitted in rough courses. Coordinates are the wall's own, so neighbouring pieces join up. */
function rubble(b: Buf, seed: string, t: Tones, x0: number, y0: number, w: number, h: number, course = 8): void {
  b.rect(x0, y0, w, h, at(t, 1.4));
  for (let row = 0, y = 0; y < h; row++) {
    const r = rngFor('rubble', seed, row);
    const ch = Math.min(h - y, course - 1 + Math.floor(r() * 3));
    if (ch < 3) break;
    for (let x = -Math.floor(r() * 9); x < w; ) {
      const sw = 8 + Math.floor(r() * 8);
      const sh = ch - (r() < 0.25 ? 1 : 0);
      const base = 5.4 + (r() - 0.5) * 2;
      const rose = r();
      const tt = rose < 0.12 ? SETTS[3]! : rose < 0.24 ? SETTS[5]! : t;
      for (let j = 0; j < sh - 1; j++)
        for (let i = 0; i < sw - 1; i++) {
          if (x + i < 0 || x + i >= w) continue;
          const [e, f] = [Math.min(i, sw - 2 - i), Math.min(j, sh - 2 - j)];
          if (e + f < 1 || (e + f < 2 && i > 3 && j > 2)) continue;
          let k = base;
          if (j === sh - 2) k -= 2.6;
          else if (i === sw - 2 || j === sh - 3) k -= 1.3;
          else if (j === 0) k += 1.8;
          else if (i === 0) k += 1;
          else if (j < 3 && i < sw * 0.5) k += 1;
          b.set(x0 + x + i, y0 + y + j, at(tt, k));
        }
      if (sw > 10 && sh > 5) { const q = x + 3 + Math.floor(r() * (sw - 7)); if (q >= 0 && q + 1 < w) { b.set(x0 + q, y0 + y + 3, at(tt, base - 1.4)); b.set(x0 + q + 1, y0 + y + 3, at(tt, base - 1.4)); } }
      x += sw;
    }
    y += ch;
  }
}
/** Leaves spilling down (or climbing up) a wall. */
function creeper(b: Buf, r: Rng, x: number, y: number, len: number, wide: number): void {
  for (let k = 0; k < len; k += 2) {
    const spread = wide * (1 - k / (len + 3));
    for (let q = 0; q < spread; q += 2) {
      const a = Math.round(x + (r() - 0.5) * spread * 2);
      const c = Math.round(y + k + r() * 2);
      if (!b.get(a, c)) continue;
      const v = 5 - (k / len) * 1.4 + (r() - 0.5) * 2 + (a < x ? 1 : -0.6);
      b.set(a, c, at(LEAF, v + 1.4));
      if (b.get(a + 1, c)) b.set(a + 1, c, at(LEAF, v));
      if (b.get(a, c + 1)) b.set(a, c + 1, at(LEAF, v - 1.6));
      if (b.get(a + 1, c + 1)) b.set(a + 1, c + 1, at(LEAF, v - 2.6));
    }
  }
}
const wallTones = (m: TileMap): Tones => (m.id === 'c' ? tones(R.stone, R.sand, 0.5) : tones(R.sand, R.stone, 0.2));
function face(m: TileMap, w: number, h: number, seed: string): Buf {
  const b = new Buf(w, h);
  const r = rngFor('face', seed);
  rubble(b, seed, wallTones(m), 0, 0, w, h);
  // In the shade of the coping, and damp and green at the foot.
  for (let x = 0; x < w; x++) {
    for (let y = 0; y < 5; y++) b.dim(x, y, [0.5, 0.42, 0.32, 0.2, 0.1][y]!);
    for (let y = 1; y < 6; y++) b.dim(x, h - y, 0.26 - y * 0.04);
  }
  for (let x = Math.floor(r() * 18); x < w; x += 14 + Math.floor(r() * 44)) {
    if (r() < 0.55) creeper(b, r, x, 0, 8 + r() * (h - 8), 4 + r() * 5);
    else {
      // Moss lies on top of the stones it finds.
      for (let k = 0; k < 14; k++) { const [i, j] = [x + Math.floor((r() - 0.5) * 16), h - 2 - Math.floor(r() * r() * h * 0.7)]; if (b.get(i, j)) { b.set(i, j, at(G, 5)); if (b.get(i + 1, j)) b.set(i + 1, j, at(G, 4)); } }
    }
  }
  return b;
}
/** The face of a raised floor, from its edge down to the ground below. */
export function wallFace(c: Ctx, m: TileMap, X: number, Y: number, h: number, _r: Rng, w = T): void {
  face(m, w, h, `${m.id}${X}:${Y}`).onto(c, X, Y);
}

/** Every drop in the floor: whole runs at once, so the stones run through. */
function faces(c: Ctx, m: TileMap, p: Painter): void {
  const r = rngFor('walls', m.id);
  const drop = (x: number, y: number): number => {
    const i = y * MW + x;
    if (x >= MW || p.masonry[i] === 1 || m.ground[i] === 'stair') return 0;
    const below = y < MH - 1 ? m.height[i + MW]! : 0;
    return Math.max(0, m.height[i]! - below);
  };
  for (let y = 0; y < MH; y++)
    for (let x = 0; x < MW; x++) {
      const z = drop(x, y);
      if (!z) continue;
      const walled = p.masonry[y * MW + x] === 2;
      let w = 1;
      while (drop(x + w, y) === z && (p.masonry[y * MW + x + w] === 2) === walled && m.height[y * MW + x + w] === m.height[y * MW + x]) w++;
      // A wall fills its own tile as well as the drop.
      const h = z + (walled ? T : 0);
      wallFace(c, m, x * T, (y + 1) * T - m.height[y * MW + x]! + z - h + HEAD, h, r, w * T);
      x += w - 1;
    }
}
/** Where no house closes the back of the map, a clipped hedge on a low wall does. */
function hedge(b: Buf, m: TileMap): void {
  const n = new Noise(`hedge${m.id}`);
  const r = rngFor('hedge', m.id);
  const L = tones(R.leaf, R.grass, 0.3);
  for (let x = 0; x < FW; x++) {
    const tx = x >> 4;
    if (m.ground[tx] === 'water' || m.ground[tx] === 'rail' || m.buildings.some((k) => k.y <= 0 && tx >= k.x && tx < k.x + k.w)) continue;
    const foot = HEAD - m.height[tx]! + 5;
    for (let y = 0; y < 7; y++) {
      const seam = (x + (y > 3 ? 5 : 0)) % 11 === 0;
      b.set(x, foot - y, at(P, y === 0 ? 2 : y === 6 ? 9 : seam || y === 3 ? 3.4 : 6.4 + (y === 2 || y === 5 ? 0.8 : 0)));
    }
    const top = 13 + Math.round(n.at(x, 0, 9, 1) * 3 + n.at(x, 0, 4, 2) * 1.6);
    for (let y = 7; y < 7 + top; y++) {
      const e = n.at(x, y, 4, 3) + n.at(x + 2, y - 2, 4, 3) * -0.8;
      const k = y === 7 + top - 1 ? 8 : 1.6 + ((y - 7) / top) * 4.6 + (e > 0.35 ? 2 : e < -0.4 ? -1.6 : 0);
      b.set(x, foot - y, at(L, k));
    }
    if (r() < 0.05) { const y = foot - 9 - Math.floor(r() * 9); b.set(x, y, hex('#fff4f0')); b.set(x, y + 1, hex('#f4a0c4')); }
    for (let y = 1; y < 5; y++) b.dim(x, foot + y, 0.4 - y * 0.08);
  }
}
/** Steps are as tall as the drop they cover. */
function stairs(b: Buf, m: TileMap): void {
  const n = new Noise(`stair${m.id}`);
  for (let y = 0; y < MH; y++)
    for (let x = 0; x < MW; x++) {
      const i = y * MW + x;
      if (m.ground[i] !== 'stair') continue;
      const hi = y > 0 ? m.height[i - MW]! : m.height[i]!;
      const lo = y < MH - 1 ? m.height[i + MW]! : m.height[i]!;
      const tall = T + Math.max(0, hi - lo);
      const top = y * T - hi + HEAD;
      const steps = Math.max(2, Math.round(tall / 6));
      const first = x === 0 || m.ground[i - 1] !== 'stair';
      const last = x === MW - 1 || m.ground[i + 1] !== 'stair';
      for (let j = 0; j < steps; j++) {
        const a = Math.round((j * tall) / steps);
        const e = Math.round(((j + 1) * tall) / steps);
        for (let k = 0; k < T; k++) {
          const u = x * T + k;
          const seam = (u + (j % 2) * 13) % 27 === 0;
          const wear = n.at(u, j * 9, 12) > 0.3 ? 0.7 : 0;
          for (let d = a; d < e; d++) {
            const f = d - a;
            const g = e - 1 - d;
            // The tread, its bright nose, and the riser in shade.
            let v = g === 0 ? 2.2 : g === 1 ? 4 : g === 2 ? 9.4 : f === 0 ? 5.4 : 7.2 + wear;
            if (seam) v -= g > 1 ? 2 : 1;
            if (g === 2 && n.dot(u, j) > 0.93) v = 6;
            b.set(u, top + d, at(P, v));
          }
        }
      }
      // Side blocks to hold the flight.
      for (const [on, a] of [[first, 0], [last, 12]] as const)
        if (on) for (let d = 0; d < tall; d++) for (let k = 0; k < 4; k++) b.set(x * T + a + k, top + d, at(P, d % 11 === 10 ? 3 : k === 0 ? 9 : k === 3 ? 4 : d % 11 === 0 ? 8.6 : 7.4));
    }
}

/** What stands on top of a wall: a stone railing, or for the Fort the wall itself. Drawn on (0, 0), T wide. */
export const RAIL = 14;
export const RAMPART = 34;
export function wallTop(c: Ctx, m: TileMap, x: number, y: number, side: boolean): void {
  const r = rngFor('rail', m.id, x, y);
  if (m.id === 'e') {
    const b = new Buf(T, RAMPART);
    const t = tones(R.stone, R.sand, 0.45);
    const has = (a: number, d: number): boolean => m.walls.some((w) => w.x === a && w.y === d);
    const front = !has(x, y + 1);
    // The walk along the top: worn slabs, counted from the corner of the map so that they run on from tile to tile.
    const [X, Y] = [x * T, y * T];
    for (let j = 4; j < (front ? 18 : 20); j++)
      for (let i = 0; i < T; i++) {
        const row = Math.floor((Y + j) / 9);
        const u = X + i + (row % 2) * 9 + (hash('walk', row) % 5);
        const k = hash('slab', row, Math.floor(u / 17)) % 5;
        const seam = u % 17 === 0 || (Y + j) % 9 === 0;
        b.set(i, j, seam ? (hash('moss', X + i >> 2, row) % 7 === 0 ? MOSS : at(t, 3.8)) : at(t, 6.2 + k * 0.3 + ((Y + j) % 9 === 1 || u % 17 === 1 ? 1.2 : 0) - ((Y + j) % 9 === 8 ? 0.8 : 0)));
      }
    if (!has(x - 1, y)) for (let j = 4; j < (front ? 18 : 20); j++) { b.set(0, j, at(t, 3)); b.set(1, j, at(t, 9.4)); b.set(2, j, at(t, 8)); }
    if (!has(x + 1, y)) for (let j = 4; j < (front ? 18 : 20); j++) { b.set(13, j, at(t, 8)); b.set(14, j, at(t, 5)); b.set(15, j, at(t, 2.4)); }
    if (front) {
      // A breastwork along the outer edge, high and low by turns, and the wall under it.
      const high = x % 2 === 0;
      const top = high ? 0 : 9;
      rubble(b, `${m.id}${x}:${y}`, t, 0, top + 4, T, RAMPART - top - 4, 7);
      for (let i = 0; i < T; i++) {
        b.set(i, top, at(t, 9.8));
        for (let j = 1; j < 4; j++) b.set(i, top + j, at(t, (X + i) % 8 === 0 ? 7 : 8.6));
        b.set(i, top + 4, at(t, 3));
        b.set(i, 18, at(t, 8.4));
        b.set(i, 19, at(t, 6.4));
        for (let j = 0; j < 3; j++) b.dim(i, 20 + j, 0.42 - j * 0.12);
        for (let j = 0; j < 5; j++) b.dim(i, RAMPART - 1 - j, 0.3 - j * 0.05);
      }
      if (high) for (let j = 0; j < 18; j++) { b.set(0, j, at(t, j < 4 ? 10 : 2)); if (j >= 4) b.set(1, j, at(t, 7.6)); b.set(15, j, at(t, j < 4 ? 6 : 1.4)); if (j >= 4) b.dim(14, j, 0.3); }
      else for (let j = 4; j < 18; j++) for (let k = 0; k < 4; k++) b.dim(k, j, 0.36 - k * 0.08);
      if (r() < 0.36) creeper(b, r, 3 + r() * 10, 18, 7 + r() * 8, 5);
    }
    b.onto(c, 0, 0);
    return;
  }
  const b = new Buf(T, RAIL + 2);
  const t = m.id === 'c' ? M : tones(R.marble, R.sand, 0.45);
  if (side) {
    // Seen from its end: a coping running away from us.
    for (let j = 0; j < RAIL + 2; j++) for (let i = 3; i < 13; i++) b.set(i, j, at(t, i === 3 ? 2 : i === 12 ? 1.6 : i === 4 ? 9.4 : i > 9 ? 4.6 : (y * T + j) % 13 === 0 ? 5 : 8));
    b.onto(c, 0, 0);
    return;
  }
  // Turned balusters between a coping and a foot.
  b.rect(0, 5, T, 8, 0);
  for (let i = 0; i < T; i += 5)
    for (let j = 5; j < 12; j++) {
      const belly = j > 6 && j < 11;
      const [a, w] = belly ? [i, 4] : [i + 1, 2];
      for (let k = 0; k < w; k++) if (a + k < T) b.set(a + k, j, at(t, k === 0 ? 8.6 : k === w - 1 ? 3 : belly && k === 1 ? 8 : 6));
    }
  b.rect(0, 0, T, 1, at(t, 9.8));
  b.rect(0, 1, T, 2, at(t, 8.6));
  b.rect(0, 3, T, 1, at(t, 5.6));
  b.rect(0, 4, T, 1, at(t, 2));
  b.rect(0, 12, T, 1, at(t, 9));
  b.rect(0, 13, T, 2, at(t, 6.6));
  b.rect(0, 15, T, 1, at(t, 2.4));
  if (x % 3 === 0) b.rect(11, 1, 1, 3, at(t, 4.4));
  if (x % 4 === 0) {
    b.rect(2, 1, 11, RAIL + 1, at(t, 1.4));
    b.rect(3, 1, 9, RAIL, at(t, 7));
    b.rect(3, 1, 2, RAIL, at(t, 9));
    b.rect(10, 1, 2, RAIL, at(t, 4));
    b.rect(2, 0, 11, 3, at(t, 9.6));
    b.rect(2, 3, 11, 1, at(t, 3.6));
    b.rect(5, 6, 4, 6, at(t, 5));
    b.rect(5, 6, 4, 1, at(t, 3.4));
    b.rect(5, 11, 4, 1, at(t, 9));
  }
  if (x % 4 === 2 && r() < 0.8) {
    // A trough of flowers hung on the coping.
    b.rect(1, 5, 14, 6, at(BRICK, 1));
    b.rect(2, 5, 12, 5, at(BRICK, 6));
    b.rect(2, 5, 12, 1, at(BRICK, 8.4));
    b.rect(2, 9, 12, 1, at(BRICK, 4));
    for (let i = 1; i < 15; i++) { const u = Math.floor(r() * 3); for (let j = u; j < 6 + (r() < 0.3 ? 2 : 0); j++) b.set(i, j, at(LEAF, j === u ? 8 : j < 4 ? 5.4 : 3)); }
    const petal = [R.red, R.blossom, R.gold][Math.floor(r() * 3)]!;
    for (let k = 0; k < 5; k++) { const [i, j] = [1 + Math.floor(r() * 12), Math.floor(r() * 5)]; b.rect(i, j, 2, 2, hex(petal[3]!)); b.set(i, j, hex(petal[5]!)); }
  }
  b.onto(c, 0, 0);
}

// ---------------------------------------------------------------- the view

/** What is seen over the rooftops: more of the town, then its hills, then haze and sky. */
function distance(c: Ctx, m: TileMap): void {
  const r = rngFor('distance', m.id);
  const n = new Noise(`view${m.id}`);
  const H = HEAD + VIEW;
  const b = new Buf(FW, H);
  const haze = hex('#bcdcf0');
  const veil = (k: number, q: number): number => mix(k, haze, q);
  const SKY = ['#6cb8ec', '#84c8f0', '#a0d6f4', '#c0e4f4', '#dceef0', '#f4f0dc'].map(hex);
  for (let y = 0; y < 44; y++) for (let x = 0; x < FW; x++) b.d[y * FW + x] = SKY[Math.max(0, Math.min(5, Math.floor((y + n.at(x, y, 40, 1) * 3) / 6)))]!;
  // Clouds: heaps of round heads, flat underneath.
  for (let x = Math.floor(r() * 60); x < FW; x += 70 + Math.floor(r() * 90)) {
    const [y, w] = [12 + Math.floor(r() * 9), 22 + Math.floor(r() * 26)];
    const heads = Array.from({ length: 6 }, (_, i) => [x + (i / 5) * w, y - Math.sin((i / 5) * 3.14) * 4 - r() * 3, 5 + r() * 4 + Math.sin((i / 5) * 3.14) * 3] as const);
    for (let j = y - 18; j <= y + 2; j++)
      for (let i = x - 12; i < x + w + 12; i++) {
        let v = -1;
        for (const [a, d, q] of heads) { const e = Math.hypot(i - a, (j - d) * 1.15); if (e < q) v = Math.max(v, (a - i) * 0.5 + (d - j) + 3); }
        if (v > -1 || heads.some(([a, d, q]) => Math.hypot(i - a, (j - d) * 1.15) < q)) b.set(i, j, hex(v > 5 ? '#ffffff' : v > 1.4 ? '#fdf8ec' : '#dfe4f4'));
      }
  }
  const ridge = (y0: number, amp: number, s: number, layer: number): number[] => Array.from({ length: FW }, (_, x) => Math.round(y0 + n.at(x, 0, s, layer) * amp + n.at(x, 9, s / 4, layer) * amp * 0.22));
  const L = tones(R.leaf, R.grass, 0.4);
  // Two far ranges.
  const h1 = ridge(24, 9, 110, 2);
  const h2 = ridge(34, 8, 74, 3);
  for (let x = 0; x < FW; x++) {
    for (let y = h1[x]!; y < h2[x]!; y++) b.set(x, y, y === h1[x] ? hex('#a8c8e4') : hex(n.at(x + y, y * 2, 14, 4) > 0.2 ? '#90b4d8' : '#9cbedc'));
    for (let y = h2[x]!; y < H; y++) {
      // Fields: strips of different greens and gold, with hedges between them.
      const cell = Math.floor((x + (y - h2[x]!) * 1.6 + n.at(x, y, 30, 5) * 8) / 26) + Math.floor((y - h2[x]! + 40) / 8) * 7;
      const q = Math.floor(n.dot(cell, 3) * 6);
      const e = (y - h2[x]! + 40) % 8;
      const f = q === 0 ? at(D, 8) : q === 1 ? at(G, 9) : q === 2 ? at(G, 7) : q === 3 ? at(D, 9) : at(G, 6);
      b.set(x, y, y === h2[x] ? veil(at(G, 9), 0.4) : e === 0 ? veil(at(L, 4), 0.42) : veil((y + x) % 4 === 0 && q < 2 ? dim(f, 0.12) : f, 0.42));
    }
  }
  const heap = (x: number, y: number, rx: number, ry: number, t: Tones, q: number): void => {
    for (let j = -ry; j <= ry; j++)
      for (let i = -rx; i <= rx; i++) {
        const bump = n.at(x + i, y + j, 4, 6);
        const d = (i / rx) ** 2 + (j / ry) ** 2 + bump * 0.22;
        if (d > 1) continue;
        const v = 5 - (i / rx) * 1.6 - (j / ry) * 2.6 + (n.at(x + i, y + j, 3, 7) > 0.25 ? 1.5 : 0);
        b.set(x + i, y + j, veil(at(t, d > 0.84 && j > 0 ? 1.6 : v), q));
      }
  };
  for (let x = 0; x < FW; x += 5 + Math.floor(r() * 16)) heap(x, h2[x]! + 1 + Math.floor(r() * 10), 3 + Math.floor(r() * 3), 3, L, 0.4);
  // Cypresses, and a chapel on a hill.
  for (let k = 0; k < 12; k++) { const x = Math.floor(r() * FW); const l = 8 + Math.floor(r() * 5); for (let j = 0; j < l; j++) { const w = j < 3 ? 0 : j < l - 2 ? 1 : 0; for (let i = -w; i <= w; i++) b.set(x + i, h2[x]! + 4 - l + j, veil(at(L, i < 0 ? 5 : 2), 0.34)); } }
  const far = Math.floor(FW * (0.1 + r() * 0.8));
  const roofs = [R.roofRed, R.roofRed, R.brick, R.roofRed, R.autumn, R.roofBlue];
  const walls = [R.sand, R.marble, tint('#f4c8a8'), tint('#f6dc9c'), tint('#e8b4a0'), tint('#c8dcd8')];
  const house = (x: number, y: number, w: number, h: number, q: number): void => {
    const t = tones(roofs[Math.floor(r() * roofs.length)]!);
    const k = tones(walls[Math.floor(r() * walls.length)]!);
    const gable = r() < 0.4;
    const rh = gable ? Math.round(w * 0.42) : 7 + Math.floor(r() * 5);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) b.set(x + i, y + rh + j, veil(at(k, j < 2 ? 5 : i > w - 4 ? 5.4 : i === 0 ? 8.6 : 7.4), q));
    for (let j = 0; j < rh + (gable ? 2 : 0); j++) {
      const half = gable ? Math.min(w / 2 + 1, j * (w / 2 / rh) + 1) : w / 2 + 1 - Math.max(0, 3 - j);
      const [a, e] = [Math.round(x + w / 2 - half), Math.round(x + w / 2 + half)];
      for (let i = a; i < e; i++) {
        // Front gables show wall between two sloping strips of roof.
        if (gable && i > a + 2 && i < e - 3 && j > 3) { b.set(i, y + j, veil(at(k, 7), q)); continue; }
        const v = j === 0 || (gable && i <= a) ? 8.6 : j === rh - 1 && !gable ? 2.4 : gable && i > x + w / 2 ? 4 : (j % 3 === 2 ? 4.6 : 6) + ((i * 7 + j * 3) % 11 === 0 ? 1.4 : 0) + (i % 4 === (j % 6 < 3 ? 0 : 2) && j % 3 !== 2 ? -0.8 : 0);
        b.set(i, y + j, veil(at(t, v), q));
      }
    }
    for (let i = 3; i < w - 5; i += 7) for (let j = 4; j < h - 6; j += 10) { b.rect(x + i, y + rh + j, 3, 5, veil(at(tones(R.blue), 2), q)); b.set(x + i, y + rh + j, veil(at(tones(R.blue), 8), q)); b.rect(x + i - 1, y + rh + j + 5, 5, 1, veil(at(k, 10), q)); }
    if (r() < 0.6) { const i = x + 3 + Math.floor(r() * (w - 9)); b.rect(i, y - 3, 4, 7, veil(at(BRICK, 5), q)); b.rect(i, y - 3, 1, 7, veil(at(BRICK, 8), q)); b.rect(i - 1, y - 4, 6, 1, veil(at(BRICK, 9), q)); }
  };
  const spire = (x: number, foot: number, s: number, q: number): void => {
    const k = tones(R.sand, R.marble, 0.5);
    const t = tones(R.roofGreen);
    const w = 8 * s;
    b.rect(x, foot - 20 * s, w, 60, veil(at(k, 7), q));
    b.rect(x, foot - 20 * s, 2, 60, veil(at(k, 9), q));
    b.rect(x + w - 2, foot - 20 * s, 2, 60, veil(at(k, 4.4), q));
    b.rect(x - 1, foot - 20 * s, w + 2, 1, veil(at(k, 9.6), q));
    b.rect(x + (w >> 1) - s, foot - 17 * s, 2 * s, 4 * s, veil(at(tones(R.night), 3), q));
    for (let j = 0; j < 14 * s; j++) { const a = Math.round((j / (14 * s)) * (w / 2 + 1)); for (let i = -a; i < a; i++) b.set(x + (w >> 1) + i, foot - 34 * s + j, veil(at(t, i < -a / 3 ? 8 : i > a / 3 ? 3 : 5.6), q)); }
    b.rect(x + (w >> 1) - 1, foot - 34 * s - 3, 1, 4, veil(at(tones(R.gold), 8), q));
  };
  spire(far, h2[far]! + 10, 1, 0.36);
  // The town, row before row, warmer the nearer it is.
  let row = 0;
  for (const [y, step, q] of [[42, 22, 0.42], [54, 27, 0.3], [70, 32, 0.18], [92, 36, 0.08]] as const) {
    for (let x = -14 - Math.floor(r() * 10); x < FW; ) {
      const w = Math.round(step * (0.7 + r() * 0.55));
      const j = y + Math.floor((r() - 0.5) * 9);
      if (r() < 0.24) for (let k = 0; k < 3; k++) heap(x + k * 7 + 4, j + 8 + (k % 2) * 3, 8, 8, r() < 0.12 ? tones(R.blossom) : L, q);
      else house(x, j, w, 40, q);
      x += w + Math.floor(r() * 3);
    }
    if (row++ === 1) spire(Math.floor(FW * ((far / FW + 0.45) % 1)), y + 16, 2, q);
    for (let x = Math.floor(r() * 30); x < FW; x += 26 + Math.floor(r() * 60)) heap(x, y + 22 + Math.floor(r() * 5), 6 + Math.floor(r() * 5), 6, L, q);
  }
  b.onto(c, 0, 0);
}
/** A ramp of plaster around one colour. */
function tint(mid: string): Ramp {
  const k = hex(mid);
  const s = (v: number): string => `#${(((v & 255) << 16) | (v & 0xff00) | ((v >> 16) & 255)).toString(16).padStart(6, '0')}`;
  return [dim(k, 0.62), dim(k, 0.42), dim(k, 0.22), k, mix(k, LIGHT, 0.35), mix(k, LIGHT, 0.7)].map(s);
}

// ---------------------------------------------------------------- all of it

export interface Painted {
  ground: HTMLCanvasElement;
  /** Opaque white exactly where open water shows, transparent elsewhere; same size and origin as `ground`. Null when the map has none. The water shader animates what lies under it. */
  water: HTMLCanvasElement | null;
  buildings: Array<{ b: Building; built: Built }> }

/** The floor alone, on a canvas the size of the map with HEAD above it. */
export function paintGround(m: TileMap): { canvas: HTMLCanvasElement; ctx: Ctx; water: HTMLCanvasElement | null } {
  const { canvas, ctx } = makeCanvas(FW, FH + HEAD);
  distance(ctx, m);
  const p = new Painter(m);
  const wet = m.ground.includes('water');
  const mask = new Buf(FW, FH);
  p.cobble();
  p.flags(PAVE);
  p.flags(TERRACE);
  p.kerbs();
  p.planks();
  p.rails();
  p.dirt();
  p.loose();
  p.soil();
  if (wet) p.water(mask);
  p.grass();
  p.contact();
  // Up to its own height, tile by tile. Behind the back row of houses the view stays open.
  const out = new Buf(FW, FH + HEAD);
  const open = new Buf(FW, FH + HEAD);
  for (let ty = 0; ty < MH; ty++)
    for (let tx = 0; tx < MW; tx++) {
      const up = HEAD - m.height[ty * MW + tx]!;
      if (ty * T + T + up <= HEAD + VIEW && m.buildings.some((k) => k.y < 3 && tx >= k.x && tx < k.x + k.w && ty >= k.y && ty < k.y + k.h - 1)) continue;
      for (let y = ty * T; y < ty * T + T; y++) {
        const o = y * FW + tx * T;
        out.d.set(p.b.d.subarray(o, o + T), o + up * FW);
        if (wet) open.d.set(mask.d.subarray(o, o + T), o + up * FW);
      }
    }
  stairs(out, m);
  hedge(out, m);
  out.onto(ctx, 0, 0);
  if (m.id !== 'e') faces(ctx, m, p);
  let water: HTMLCanvasElement | null = null;
  if (wet) {
    const w = makeCanvas(FW, FH + HEAD);
    open.onto(w.ctx, 0, 0);
    water = w.canvas;
  }
  return { canvas, ctx, water };
}
export function paintMap(m: TileMap): Painted {
  const { canvas, water } = paintGround(m);
  return { ground: canvas, water, buildings: m.buildings.map((b) => ({ b, built: paintBuilding(m, b) })) };
}
