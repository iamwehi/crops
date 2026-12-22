/**
 * The spirits. Each is modelled out of soft solids on a 64x64 grid (balls, limbs and flat plates that know their depth),
 * lit from the upper left, cut down to a short ramp, and then finished by hand: eyes, teeth, stitches, claws, embers.
 */
import { rngFor } from '../../engine/rng';
import { makeCanvas, type Ctx } from '../engine/screen';
import type { Spirit, SpiritKind } from '../night/fight';
import { R, type Ramp } from './palette';
import { whiten } from './paint';

const S = 64;
const FRAMES = 4;
/** The colour each kind glows in. */
export const GLOW: Record<SpiritKind, string> = { gnaw: '#ff6a48', hush: '#b08cff', lock: '#ffb040', watcher: '#58e8cc', mourner: '#7cb0ff', throne: '#ff4a70' };

const FUR: Ramp = ['#4a1038', '#841a3c', '#c02c3c', '#e8503c', '#fa8450', '#ffc47c'];
const EAR: Ramp = ['#6a1c4a', '#a83458', '#e05c68', '#f88c80', '#fcb498', '#fcd8b4'];
const VIOLET: Ramp = ['#24145a', '#3e2888', '#6040b8', '#8662dc', '#b490f6', '#e4ccff'];
const BONE: Ramp = ['#5c3a6c', '#8c6488', '#c49ca4', '#ecd0b8', '#fcf0d4', '#ffffff'];
const TEAL: Ramp = ['#0e2a54', '#145270', '#1c8084', '#30b094', '#74e0ac', '#d0ffd8'];
const PEARL: Ramp = ['#4c5a98', '#7c94bc', '#b0d0d8', '#dcf0e4', '#f8fff0', '#ffffff'];
const WEEDS: Ramp = ['#1c1a5c', '#28348c', '#3c58b8', '#5c84dc', '#8cb4f4', '#c8e4ff'];
const VEIL: Ramp = ['#34408c', '#5068b8', '#7898dc', '#a4c0f4', '#ccdeff', '#f4f8ff'];
const VELVET: Ramp = ['#4c0c3c', '#7c1444', '#b0204c', '#dc3c54', '#f46c68', '#ffac90'];
const OAK: Ramp = ['#3c1430', '#5e2234', '#8a3a34', '#b45c3a', '#dc8c4c', '#f8c478'];

const L = [-0.56, -0.62, 0.55] as const;
interface Skin { tex?: number; lift?: number }

/** A little sculptor's bench: a depth, a ramp and a tone for every pixel. Everything is drawn facing right. */
class Clay {
  private z = new Float32Array(S * S).fill(-99);
  private tone = new Float32Array(S * S);
  private ramp: Array<Ramp | null> = new Array<Ramp | null>(S * S).fill(null);
  private raw: Array<string | null> = new Array<string | null>(S * S).fill(null);
  /** What shines: drawn last, without an outline. */
  private hot: Array<string | null> = new Array<string | null>(S * S).fill(null);
  ox = 0;
  oy = 0;
  constructor(private flip: boolean, private grain: Float32Array) {}

  private idx(x: number, y: number): number {
    x = Math.round(x + this.ox);
    y = Math.round(y + this.oy);
    if (x < 0 || y < 0 || x >= S || y >= S) return -1;
    return y * S + (this.flip ? S - 1 - x : x);
  }
  /** One lit point. `n` is its normal, facing right. */
  private lay(x: number, y: number, z: number, ramp: Ramp, nx: number, ny: number, nz: number, k: Skin): void {
    const i = this.idx(x, y);
    if (i < 0 || z < this.z[i]!) return;
    const l = (this.flip ? -nx : nx) * L[0] + ny * L[1] + nz * L[2];
    const g = this.grain[((y | 0) & 63) * S + ((x | 0) & 63)]!;
    this.z[i] = z;
    this.ramp[i] = ramp;
    this.raw[i] = null;
    this.tone[i] = (l * 0.68 + 0.2) * 6 + g * (k.tex ?? 0.8) + (k.lift ?? 0);
  }
  ball(cx: number, cy: number, rx: number, ry: number, z: number, ramp: Ramp, k: Skin = {}): void {
    for (let y = Math.floor(cy - ry); y <= cy + ry; y++)
      for (let x = Math.floor(cx - rx); x <= cx + rx; x++) {
        const nx = (x + 0.5 - cx) / rx;
        const ny = (y + 0.5 - cy) / ry;
        const r = nx * nx + ny * ny;
        if (r > 1) continue;
        const nz = Math.sqrt(1 - r);
        this.lay(x, y, z + nz * Math.min(rx, ry), ramp, nx, ny, nz, k);
      }
  }
  /** A tapering round bar through any number of [x, y, radius]. */
  limb(pts: Array<readonly [number, number, number]>, z: number, ramp: Ramp, k: Skin = {}): void {
    for (let i = 1; i < pts.length; i++) {
      const [ax, ay, ar] = pts[i - 1]!;
      const [bx, by, br] = pts[i]!;
      const [dx, dy] = [bx - ax, by - ay];
      const len = dx * dx + dy * dy || 1;
      const m = Math.max(ar, br);
      for (let y = Math.floor(Math.min(ay, by) - m); y <= Math.max(ay, by) + m; y++)
        for (let x = Math.floor(Math.min(ax, bx) - m); x <= Math.max(ax, bx) + m; x++) {
          const t = Math.max(0, Math.min(1, ((x + 0.5 - ax) * dx + (y + 0.5 - ay) * dy) / len));
          const r = Math.max(0.55, ar + (br - ar) * t);
          const nx = (x + 0.5 - ax - dx * t) / r;
          const ny = (y + 0.5 - ay - dy * t) / r;
          const q = nx * nx + ny * ny;
          if (q > 1) continue;
          const nz = Math.sqrt(1 - q);
          this.lay(x, y, z + nz * r, ramp, nx, ny, nz, k);
        }
    }
  }
  /** A flat face of one tone. */
  poly(pts: Array<readonly [number, number]>, z: number, ramp: Ramp, tone: number, tex = 0.5): void {
    const ys = pts.map((p) => p[1]);
    for (let y = Math.floor(Math.min(...ys)); y < Math.max(...ys); y++) {
      const cut: number[] = [];
      pts.forEach(([ax, ay], i) => {
        const [bx, by] = pts[(i + 1) % pts.length]!;
        const m = y + 0.5;
        if (ay <= m !== by <= m) cut.push(ax + ((m - ay) / (by - ay)) * (bx - ax));
      });
      cut.sort((a, b) => a - b);
      for (let k = 0; k + 1 < cut.length; k += 2) for (let x = Math.round(cut[k]!); x < Math.round(cut[k + 1]!); x++) this.set(x, y, ramp, tone + this.grain[((y | 0) & 63) * S + ((x | 0) & 63)]! * tex, z);
    }
  }
  /** One pixel of a ramp, whatever is under it. */
  set(x: number, y: number, ramp: Ramp, tone: number, z?: number): void {
    const i = this.idx(x, y);
    if (i < 0 || (z !== undefined && z < this.z[i]!)) return;
    this.ramp[i] = ramp;
    this.raw[i] = null;
    this.tone[i] = tone + 0.5;
    if (z !== undefined) this.z[i] = z;
    else if (this.z[i]! < -50) this.z[i] = 0;
  }
  /** Lighter or darker by whole tones, only where there is something already. */
  bump(x: number, y: number, d: number, w = 1, h = 1): void {
    for (let b = 0; b < h; b++) for (let a = 0; a < w; a++) {
      const i = this.idx(x + a, y + b);
      if (i >= 0) this.tone[i]! += d;
    }
  }
  px(color: string, x: number, y: number, w = 1, h = 1): void {
    for (let b = 0; b < h; b++) for (let a = 0; a < w; a++) {
      const i = this.idx(x + a, y + b);
      if (i < 0) continue;
      this.raw[i] = color;
      if (this.z[i]! < -50) this.z[i] = 0;
    }
  }
  glow(color: string, x: number, y: number, w = 1, h = 1): void {
    for (let b = 0; b < h; b++) for (let a = 0; a < w; a++) {
      const i = this.idx(x + a, y + b);
      if (i >= 0) this.hot[i] = color;
    }
  }
  /** Rows of letters, one a pixel; a space is nothing. Lower case is laid down, upper case shines. */
  stamp(x: number, y: number, rows: string[], pal: Record<string, string>): void {
    rows.forEach((r, b) => [...r].forEach((ch, a) => {
      const col = pal[ch];
      if (col) (ch === ch.toUpperCase() && ch !== ch.toLowerCase() ? this.glow : this.px).call(this, col, x + a, y + b);
    }));
  }
  /** Everything below `y` sinks into the night, `k` tones a pixel. */
  sink(y: number, k: number): void {
    this.dusk = [y, k];
  }
  private dusk: [number, number] = [S, 0];
  /** Contact shadows between the parts, light in the spirit's own colour round the far side, then the outline and the aura. */
  finish(rim: string): Look {
    const { z, tone, ramp, raw } = this;
    const at = (x: number, y: number): number => (x < 0 || y < 0 || x >= S || y >= S ? -99 : z[y * S + x]!);
    const lit = new Int32Array(S * S).fill(-1);
    const [dy, dk] = this.dusk;
    for (let y = 0; y < S; y++)
      for (let x = 0; x < S; x++) {
        const i = y * S + x;
        if (z[i]! < -50) continue;
        let col = raw[i];
        if (!col) {
          let t = tone[i]! - Math.max(0, y - this.oy - dy) * dk;
          const over = Math.max(at(x - 1, y - 1), at(x - 2, y - 2), at(x, y - 1), at(x, y - 2)) - z[i]!;
          if (over > 6) t -= 2;
          else if (over > 2.4) t -= 1;
          if (at(x + 1, y) < -50 && at(x - 1, y) > -50 && at(x - 2, y) > -50) col = rim;
          else col = ramp[i]![Math.max(0, Math.min(5, Math.floor(t)))]!;
        }
        lit[i] = rgb(col);
      }
    const on = (x: number, y: number): number => (x < 0 || y < 0 || x >= S || y >= S ? -1 : lit[y * S + x]!);
    const hot = Int32Array.from(this.hot, (c) => (c ? rgb(c) : -1));
    // The outline takes its colour from what it borders, far darker and turned to violet.
    const all = lit.slice();
    for (let y = 0; y < S; y++)
      for (let x = 0; x < S; x++) {
        const i = y * S + x;
        if (hot[i]! >= 0) all[i] = hot[i]!;
        else if (lit[i]! < 0) {
          const n = [on(x, y + 1), on(x + 1, y), on(x - 1, y), on(x, y - 1)].find((v) => v >= 0);
          if (n !== undefined) all[i] = (Math.round((n >> 16) * 0.26 + 12) << 16) | (Math.round(((n >> 8) & 255) * 0.18 + 4) << 8) | Math.round((n & 255) * 0.3 + 24);
        }
      }
    // Its own light in the air: strong against the outline, thin two pixels further out.
    const near = new Uint8Array(A * A);
    const g = rgb(rim);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) if (lit[y * S + x]! >= 0) for (let b = -4; b <= 4; b++) for (let a = -4; a <= 4; a++) {
      const d = a * a + b * b;
      const v = d <= 5 ? 200 : d <= 10 ? 110 : d <= 17 ? 48 : 0;
      const i = (y + b + 4) * A + x + a + 4;
      if (v > near[i]!) near[i] = v;
    }
    return { body: canvasOf(S, all), hot: canvasOf(S, hot), aura: canvasOf(A, new Int32Array(A * A).fill(g), near) };
  }
}
const A = S + 8;
interface Look { body: HTMLCanvasElement; hot: HTMLCanvasElement; aura: HTMLCanvasElement; white?: HTMLCanvasElement }
const known = new Map<string, number>();
function rgb(hex: string): number {
  let n = known.get(hex);
  if (n === undefined) known.set(hex, (n = parseInt(hex.slice(1), 16)));
  return n;
}
/** Pixels straight to a canvas: a spirit is made in the frame it first shows a pose, so this has to be quick. */
function canvasOf(n: number, col: Int32Array, alpha?: Uint8Array): HTMLCanvasElement {
  const { canvas, ctx } = makeCanvas(n, n);
  const d = ctx.createImageData(n, n);
  col.forEach((v, i) => {
    if (v < 0) return;
    d.data[i * 4] = v >> 16;
    d.data[i * 4 + 1] = (v >> 8) & 255;
    d.data[i * 4 + 2] = v & 255;
    d.data[i * 4 + 3] = alpha ? alpha[i]! : 255;
  });
  ctx.putImageData(d, 0, 0);
  return canvas;
}

/** Uneven clusters rather than speckle: two sizes of soft noise, stretched along the fall of cloth and fur. */
function grainOf(name: string): Float32Array {
  const r = rngFor('spirit', name);
  const a = Array.from({ length: 1024 }, () => r() * 2 - 1);
  const out = new Float32Array(S * S);
  const mix = (x: number, y: number): number => {
    const [i, j] = [Math.floor(x), Math.floor(y)];
    const [u, v] = [x - i, y - j];
    const g = (p: number, q: number): number => a[((q & 31) * 32 + (p & 31)) & 1023]!;
    return (g(i, j) * (1 - u) + g(i + 1, j) * u) * (1 - v) + (g(i, j + 1) * (1 - u) + g(i + 1, j + 1) * u) * v;
  };
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) out[y * S + x] = mix(x / 2.1 + y * 0.18, y / 3.4) * 0.9 + mix(x / 5 + 9, y / 6 + 5) * 0.5;
  return out;
}

type Pose = { f: number; act: boolean; /** Goes round once in the four frames. */ a: number };
const wave = (p: Pose, at = 0, k = 1): number => Math.sin(p.a + at) * k;

/** A tongue of fire, `h` high, standing on (x, y). */
function flame(k: Clay, x: number, y: number, h: number, n: number, pal: readonly [string, string, string]): void {
  const lean = n % 2 ? 1 : -1;
  for (let i = 0; i < h; i++) {
    const q = i / h;
    const w = Math.max(1, Math.round((1 - q) * h * 0.55));
    const d = q > 0.6 ? lean : 0;
    k.glow(pal[0], x - Math.floor(w / 2) + d, y - i, w);
    if (w > 2) k.glow(pal[1], x - Math.floor(w / 2) + 1 + d, y - i, w - 2);
    if (w > 4) k.glow(pal[2], x - Math.floor(w / 2) + 2 + d, y - i, w - 4);
  }
}
const FIRE = ['#ff5a30', '#ffa838', '#fff2a8'] as const;

const DRAW: Record<SpiritKind, (k: Clay, p: Pose) => void> = {
  /** Nearly all mouth: a furnace with ears, on four quick feet. */
  gnaw(k, p) {
    const hop = [0, -2, -3, -1][p.f]!;
    const run = [[0, 0, 2, 1], [2, 1, 0, 0], [1, 2, 1, 0], [0, 0, 0, 2]][p.f]!;
    const open = p.act ? 4 : [1, 3, 2, 0][p.f]!;
    // Feet stay on the street while the body bounces.
    [21, 27, 35, 41].forEach((x, i) => {
      const u = run[i]!;
      k.limb([[x, 43 + hop, 2.6], [x + (i % 2 ? 2 : 0), 48 - u, 2]], i % 2 ? 4 : -4, FUR, { lift: i % 2 ? 0 : -1 });
      for (const c of [0, 2, 4]) k.px('#fcecc8', x - 1 + c + (i % 2 ? 1 : 0), 49 - u);
    });
    k.oy = hop;
    // The tail burns at the end.
    const tx = 11 + wave(p, 0, 1.5);
    k.limb([[20, 40, 2.6], [14, 40, 2], [10, 35, 1.6], [tx, 30, 1.2]], -6, FUR);
    flame(k, Math.round(tx), 29, 6 + (p.f % 2), p.f, FIRE);
    k.ball(24, 37, 9.5, 9, -2, FUR);
    k.ball(33, 36, 11.5, 11, 0, FUR);
    k.ball(35, 41 + open * 0.6, 9.5, 6.5, 1, FUR, { lift: -0.6 });
    // Ears, one of them bitten.
    k.poly([[22, 29], [17, 14], [22, 17], [31, 27]], 3, FUR, 3);
    k.poly([[23, 27], [20, 18], [27, 26]], 4, EAR, 1);
    k.poly([[36, 27], [42, 13], [45, 17], [43, 20], [46, 21], [44, 30]], 3, FUR, 2);
    k.poly([[38, 27], [42, 17], [43, 28]], 4, EAR, 1);
    for (const [x, y] of [[18, 15], [19, 18], [20, 21], [42, 14], [41, 17]] as const) k.bump(x, y, 1.6, 1, 3);
    // Hackles.
    for (const [x, y, h] of [[15, 33, 4], [17, 30, 5], [20, 28, 4], [29, 25, 4], [33, 24, 5]] as const) {
      const up = h + (p.act ? 2 : 0);
      k.poly([[x, y + 4], [x - 2, y - up + 3], [x + 4, y + 2]], 2, FUR, 4, 0.8);
    }
    // Fur lies in tufts, drawn as short strokes: light above, dark in the parting.
    for (const [x, y] of [[18, 36], [21, 40], [24, 34], [19, 43], [26, 41], [25, 30], [38, 28], [30, 29], [22, 45], [43, 33]] as const) {
      k.bump(x, y, 1.2, 2); k.bump(x + 1, y + 1, 1.2, 2); k.bump(x - 1, y + 1, -1.4, 2); k.bump(x, y + 2, -1.4, 3);
    }
    // The mouth: black at the lip, white hot in the throat.
    const h = 5 + open;
    for (let y = 0; y < h; y++) {
      const q = Math.abs((y + 0.5) / h - 0.45) * 2;
      const w = Math.round(9 * Math.sqrt(1 - q * q * 0.8));
      const x = 36 - w + 1;
      k.px('#3c0828', x, 38 + y, w * 2);
      if (y > 0 && y < h - 1) k.glow('#a01c28', x + 2, 38 + y, w * 2 - 4);
      if (y > 1 && y < h - 1) k.glow('#f0602c', x + 4, 38 + y, w * 2 - 8);
      if (y > 2 && y < h - 1) k.glow('#ffd05c', x + 6, 38 + y, w * 2 - 12);
    }
    [[28, 2], [31, 4], [34, 2], [37, 3], [40, 4], [43, 2]].forEach(([x, n]) => {
      k.glow('#fff8dc', x!, 38, 2, n! - 1);
      k.glow('#e8c8a8', x!, 37 + n!, 1);
    });
    [[30, 2], [33, 3], [36, 2], [39, 3], [42, 2]].forEach(([x, n]) => {
      k.glow('#fff8dc', x!, 38 + h - n!, 1, n!);
      k.glow('#d8a898', x! + 1, 39 + h - n!, 1, n! - 1);
    });
    // Eyes too big for it, under an angry brow.
    for (const [x, y] of [[29, 31], [38, 31]] as const) {
      k.px('#4a1038', x - 1, y - 2, 6, 7);
      k.glow('#ffb02c', x, y, 4, 4);
      k.glow('#ffec70', x, y, 3, 2);
      k.glow('#ffffff', x, y);
      k.px('#2a0620', x + 2, y + 1, 1, 3); k.glow('#2a0620', x + 2, y, 1, 3);
    }
    k.px('#841a3c', 28, 28, 3); k.px('#841a3c', 30, 29, 3); k.glow('#4a1038', 32, 30, 1);
    k.px('#841a3c', 41, 28, 3); k.px('#841a3c', 38, 29, 3); k.glow('#4a1038', 38, 30, 1);
  },

  /** A finger to the lips, and a mask sewn shut. */
  hush(k, p) {
    const by = Math.round(wave(p, 0, 1.4)) - (p.act ? 2 : 1);
    k.oy = by;
    k.sink(30, 0.11);
    // The robe comes apart into smoke below.
    for (let i = 0; i < 6; i++) {
      const x = 21.5 + i * 4.2;
      const s = wave(p, i * 1.1, 2.2);
      const end = 47 + (i % 2 ? 3 : 0) + wave(p, i * 2, 1.5) - Math.abs(i - 2.5);
      k.limb([[29 + i, 26, 4], [x, 36, 4.2], [x + s * 0.5 - 1, 42, 3], [x + s - 3, end, 0.8]], -2 + (i % 2) * 2.4, VIOLET);
      k.glow(i % 2 ? '#8662dc' : '#b490f6', Math.round(x + s - 5 - (p.f % 2)), Math.round(end + 2));
    }
    k.ball(31, 32, 11.5, 8, 0, VIOLET);
    // The hood, drooping behind.
    k.limb([[31, 17, 10], [24, 11, 5.5], [16, 11 + wave(p, 1, 1), 3], [12, 15 + wave(p, 1, 2), 1.2]], 1, VIOLET);
    k.ball(32.5, 21, 12, 12.5, 2, VIOLET);
    // Folds.
    for (const [x, y, n] of [[23, 13, 9], [22, 17, 8], [26, 10, 5], [25, 33, 7], [30, 36, 8], [37, 35, 8]] as const) for (let i = 0; i < n; i++) { k.bump(x - Math.floor(i / 3), y + i, -1.3); k.bump(x + 1 - Math.floor(i / 3), y + i, 0.9); }
    // Gold hem on the hood: it was a robe of office.
    for (let a = -2.5; a < 1.9; a += 0.09) {
      const [x, y] = [34.5 + Math.cos(a) * 8.6, 22 + Math.sin(a) * 9.8];
      k.set(x, y, R.gold, a < -1.2 ? 4 : a < 0 ? 3 : 1);
    }
    for (let y = 13; y <= 31; y++) {
      const w = Math.round(7.8 * Math.sqrt(Math.max(0, 1 - ((y - 22) / 9.4) ** 2)));
      k.px('#160a3c', 34.5 - w, y, w * 2);
    }
    k.ball(35.5, 23, 6, 7.8, 9, BONE, { tex: 0.25, lift: 0.7 });
    // Hollow eyes with something small and lit a long way back.
    const eye = p.act ? 4 : 3;
    for (const x of [31, 36]) {
      k.px('#8c6488', x, 19, 4); k.px('#24145a', x, 20, 4, eye); k.px('#160a3c', x + 1, 20 + eye, 2);
      k.glow(p.act ? '#ffffff' : '#c8a0ff', x + 1, 21, 2, p.act ? 2 : 1);
    }
    k.px('#c49ca4', 35, 24, 1, 2);
    // A crack across the porcelain.
    for (const [x, y] of [[38, 16], [38, 17], [39, 18], [40, 24], [40, 25]] as const) k.px('#8c6488', x, y);
    const hand = (x: number, y: number, up: number, spread: number): void => {
      for (let i = 0; i < 4; i++) {
        const dx = (i - 1.5) * spread;
        k.limb([[x + i * 1.4 - 2, y, 1], [x + i * 1.4 - 2 + dx, y - up + Math.abs(i - 1.4), 0.7]], 16, BONE, { tex: 0, lift: 0.8 });
      }
    };
    if (p.act) {
      // The thread gives way.
      k.px('#24145a', 32, 25, 7, 6); k.px('#160a3c', 33, 25, 5, 8);
      k.glow('#6040b8', 33, 27, 5, 4); k.glow('#b490f6', 34, 27, 3, 3); k.glow('#ffffff', 35, 28);
      for (const x of [33, 35, 37]) { k.glow('#ecd0b8', x, 25, 1, 2); k.glow('#ecd0b8', x, 32); }
      const r = p.f % 2;
      k.limb([[23, 32, 4.5], [15, 28, 4], [10, 22 - r, 5]], 6, VIOLET);
      k.limb([[41, 32, 4.5], [49, 28, 4], [54, 22 - r, 5]], 6, VIOLET);
      hand(10, 18 - r, 6, 1.6);
      hand(54, 18 - r, 6, 1.6);
    } else {
      k.px('#5c3a6c', 32, 27, 7);
      for (const x of [32, 34, 36, 38]) { k.px('#24145a', x, 26); k.px('#24145a', x, 28); }
      // One sleeve folded away, the other raised.
      k.limb([[22, 31, 5], [24, 38, 4.5], [31, 38, 4]], 7, VIOLET, { lift: 0.3 });
      k.limb([[41, 33, 4.5], [43, 38, 4.6], [38, 36, 4.2]], 9, VIOLET, { lift: 0.3 });
      for (let i = 0; i < 4; i++) k.set(35, 34 + i, R.gold, 4 - i * 0.8);
      k.ball(36.5, 33.5, 2.8, 2.4, 14, BONE, { tex: 0, lift: 0.5 });
      k.limb([[37, 33, 1.1], [36.6, 25.5, 0.8]], 18, BONE, { tex: 0, lift: 1.2 });
      for (const y of [32, 34]) k.px('#c49ca4', 34, y, 3);
    }
  },

  /** Lockjaw: a strongbox that bites, behind a door it carries. */
  lock(k, p) {
    const by = [0, -1, -2, -1][p.f]!;
    const step = [[0, 2], [0, 1], [2, 0], [1, 0]][p.f]!;
    const jaw = p.act ? 5 : [0, 1, 1, 0][p.f]!;
    for (const i of [0, 1]) {
      const x = i ? 37 : 23;
      const u = step[i]!;
      k.limb([[x, 43, 3.4], [x + 1, 47 - u, 3]], i ? 0 : -2, R.iron, { lift: 0.4 });
      k.ball(x + 2, 49 - u, 4.6, 2.6, 2, R.iron, { lift: 0.6 });
      for (const c of [1, 3, 5]) k.px('#e6dec8', x + c, 50 - u);
    }
    k.oy = by;
    // The shackle.
    const lift = p.act ? -3 : 0;
    const arch: Array<[number, number, number]> = [];
    for (let i = 0; i <= 8; i++) {
      const a = Math.PI + (i / 8) * Math.PI;
      arch.push([30 + Math.cos(a) * 7.5, 17 + lift + Math.sin(a) * 8.5, 2.9]);
    }
    k.limb([[22.5, 24, 2.9], ...arch, [37.5, (p.act ? 18 : 24) + lift, 2.9]], -3, R.iron, { lift: 0.9, tex: 0.5 });
    // Lower jaw first, the lid over it.
    const plate = (x0: number, y0: number, x1: number, y1: number, z: number): void => {
      k.poly([[x0 + 2, y0], [x1 - 2, y0], [x1, y0 + 2], [x1, y1 - 2], [x1 - 2, y1], [x0 + 2, y1], [x0, y1 - 2], [x0, y0 + 2]], z, R.gold, 2, 0.9);
      for (let x = x0 + 2; x < x1 - 2; x++) { k.set(x, y0, R.gold, 5); k.set(x, y0 + 1, R.gold, x < x0 + 14 ? 4 : 3); k.set(x, y1 - 1, R.gold, 0); k.bump(x, y1 - 2, -1); }
      for (let y = y0 + 2; y < y1 - 2; y++) { k.set(x0, y, R.gold, 4); k.set(x0 + 1, y, R.gold, 3); k.set(x1 - 1, y, R.gold, 0); k.bump(x1 - 2, y, -1.2); }
    };
    k.px('#2a0c1c', 20, 35, 21, 6 + jaw);
    k.glow('#8c2418', 22, 36, 17, 3 + jaw);
    k.glow('#ff8a2c', 24, 37, 13, 1 + jaw);
    if (jaw > 2) k.glow('#ffe078', 27, 38, 7, jaw - 1);
    plate(19, 39 + jaw, 42, 47 + jaw * 0.4, 4);
    plate(18, 21, 43, 36, 6);
    // Scrolls chased into the brass.
    for (const [x, y] of [[21, 25], [22, 24], [23, 25], [23, 26], [22, 27], [21, 31], [22, 32], [23, 31], [23, 30], [37, 25], [38, 24], [39, 25], [37, 31], [38, 32], [39, 31]] as const) { k.set(x, y, R.gold, 0.6); k.bump(x + 1, y + 1, 1.4); }
    for (const [x, y] of [[20, 23], [40, 23], [20, 33], [40, 33], [21, 44 + jaw * 0.4], [39, 44 + jaw * 0.4]] as const) { k.set(x, y, R.gold, 5); k.set(x + 1, y, R.gold, 3); k.set(x, y + 1, R.gold, 3); k.set(x + 1, y + 1, R.gold, 0); }
    // Teeth, meeting.
    for (let i = 0; i < 6; i++) {
      const x = 20 + i * 3.6;
      for (const [a, w] of [[0, 3], [1, 3], [2, 1], [3, 1]] as const) k.glow(a < 2 ? '#f4f0e0' : '#a8a4b8', x + (w === 1 ? 1 : 0), 35 + a, w);
      if (i < 5) for (const [a, w] of [[0, 1], [1, 1], [2, 3]] as const) k.glow(a ? '#d8d4d0' : '#a8a4b8', x + 2 + (w === 1 ? 1 : 0), 37 + jaw + a, w);
    }
    // The keyhole is its eye.
    k.ball(30, 27.5, 5.6, 5.6, 5, R.gold, { tex: 0.2, lift: 1 });
    k.px('#2a0c1c', 28, 24, 4, 7); k.px('#2a0c1c', 27, 25, 6, 4); k.px('#2a0c1c', 28, 31, 4, 2);
    k.glow('#c83c18', 28, 25, 4, 4); k.glow('#ffa030', p.act ? 28 : 30, 25, p.act ? 4 : 2, 4); k.glow('#fff4b0', 30, 26, p.act ? 2 : 1, 2);
    if (p.act) flame(k, 30, 24, 5 + (p.f % 2), p.f, FIRE);
    // Keys on a ring, swinging at the hip.
    const s = Math.round(wave(p, 0, 1.4));
    k.limb([[18, 31, 0.8], [14 + s, 34, 0.8]], 8, R.iron, { lift: 1.5, tex: 0 });
    for (const [x, y, t] of [[12, 34, 4], [13, 33, 5], [14, 33, 4], [15, 34, 3], [15, 35, 2], [14, 36, 2], [13, 36, 2], [12, 35, 3], [12, 37, 4], [12, 38, 4], [12, 39, 3], [12, 40, 3], [11, 40, 3], [11, 38, 3], [15, 37, 3], [15, 38, 3], [16, 39, 2], [16, 40, 2], [17, 40, 2], [17, 38, 2]] as const) k.set(x + s, y, R.gold, t, 9);
    // The shield: an iron door leaf with studs, held out in front.
    const g = p.act ? 2 : 0;
    k.poly([[41 + g, 17], [49 + g, 20], [51 + g, 24], [51 + g, 42], [48 + g, 47], [41 + g, 49]], 12, R.iron, 2, 0.9);
    for (let y = 17; y < 49; y++) { k.set(41 + g, y, R.iron, 5); k.set(42 + g, y, R.iron, 4); }
    for (let i = 0; i < 8; i++) { k.set(42 + g + i, 17 + Math.floor((i * 3) / 8), R.iron, 5); k.set(42 + g + i, 48 - Math.floor(i / 3), R.iron, 0); }
    for (const y of [25, 39]) { k.poly([[43 + g, y], [51 + g, y], [51 + g, y + 3], [43 + g, y + 3]], 13, R.gold, 2, 0.6); for (let x = 43; x < 50; x++) k.set(x + g, y, R.gold, 4); }
    for (const [x, y] of [[45, 21], [45, 34], [48, 26], [44, 26], [48, 40], [44, 40], [45, 45]] as const) { k.set(x + g, y, R.iron, 5); k.set(x + 1 + g, y + 1, R.iron, 0); }
    k.ball(47 + g, 33, 3, 4, 13, R.iron, { lift: 0.8, tex: 0.2 });
  },

  /** A moth with one eye, and two more it only pretends to have. */
  watcher(k, p) {
    const up = p.act ? [-7, -5, -8, -6][p.f]! : [0, -5, -2, 5][p.f]!;
    k.oy = -Math.round(up / 4);
    for (const d of [-1, 1]) {
      const X = (n: number): number => 32 + d * n;
      // Tails of silk.
      k.limb([[X(4), 38, 2.6], [X(5) + wave(p, d, 1.5), 44, 1.8], [X(3) + wave(p, d + 1, 2.4), 51, 0.7]], -8, TEAL, { lift: -0.4 });
      // Two fans of long feathers, the lower one first; the tips make the edge of the wing.
      const feather = (n: number, tx: number, ty: number, r: number, z: number, lift: number): void => {
        const [rx, ry] = [6, n < 3 ? 32 : 26];
        k.limb([[X(rx), ry, r * 0.7], [X(rx + (tx - rx) * 0.62), ry + (ty - ry) * 0.62, r], [X(tx), ty, 0.9]], z, TEAL, { lift, tex: 0.5 });
        // The quill, and a gilt spot at the end of it.
        for (let q = 0.35; q < 0.92; q += 0.05) k.bump(X(rx + (tx - rx) * q), ry + (ty - ry) * q + 1, -1.1);
        k.set(X(tx - 1.4), ty + (ty < ry ? 1 : -1), R.gold, 4); k.set(X(tx - 2.4), ty + (ty < ry ? 1 : -1), R.gold, 2);
      };
      feather(0, 11, 45 - up * 0.2, 3.2, -9, -1.4);
      feather(1, 17, 43 - up * 0.4, 3.6, -8, -0.8);
      feather(2, 21, 37 - up * 0.3, 3.6, -7, -0.4);
      feather(3, 24, 29 + up * 0.7, 3.8, -5, -0.3);
      feather(4, 28, 22 + up * 1.1, 4.2, -4, 0);
      feather(5, 28, 14 + up * 1.4, 4.4, -3, 0.2);
      feather(6, 22, 9 + up * 1.3, 4, -4, 0.5);
      const wy = Math.round(20 + up);
      // The false eye on the wing.
      const e = X(17.5);
      k.ball(e, wy + 1, 5, 4.6, 3, R.gold, { tex: 0.2 });
      k.ball(e, wy + 1, 3.6, 3.2, 6, VIOLET, { tex: 0, lift: -0.6 });
      k.glow('#74e0ac', e - 1, wy, 2, 2); k.glow('#ffffff', e - 1, wy);
      k.ball(X(14), 37 - up * 0.3, 2.8, 2.6, 4, R.gold, { tex: 0.2, lift: -0.4 });
      k.px('#24145a', X(14) - 1, 36 - up * 0.3, 2, 2);
      // Feathered antennae.
      const ax = [[4, 18], [6, 14], [9, 11], [13, 9]] as const;
      k.limb(ax.map(([x, y]) => [X(x), y + wave(p, d, 0.8), 0.9] as const), 0, R.gold, { tex: 0 });
      for (const [x, y] of ax.slice(1)) { k.set(X(x) + d, y - 2, R.gold, 4); k.set(X(x) + d, y + 2, R.gold, 2); }
    }
    k.ball(32, 28, 11.6, 12, 0, TEAL);
    k.ball(32, 37, 7, 4.4, 1, TEAL);
    // A ruff of down round the eye.
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2;
      const [x, y] = [32 + Math.cos(a) * 10, 28 + Math.sin(a) * 10.4];
      k.bump(x, y, i % 2 ? 1.4 : -1.2, 2, 1); k.bump(x, y + 1, i % 2 ? 1 : -1.2);
    }
    const ex = 33;
    k.ball(ex, 28, 9, 8.4, 8, PEARL, { tex: 0, lift: 0.6 });
    for (const [x, y] of [[25, 29], [26, 30], [27, 30], [39, 34], [38, 33], [26, 25], [27, 26], [40, 24]] as const) k.px('#e86a80', x, y);
    const hue = p.act ? ['#8c1c34', '#e8403c', '#ff9458', '#ffe08c'] : ['#145270', '#1ca89c', '#58e8bc', '#f2e070'];
    const disc = (r: number, col: string): void => {
      for (let y = Math.ceil(-r); y <= r; y++) { const w = Math.round(Math.sqrt(Math.max(0, r * r - y * y))); k.glow(col, ex + 1 - w, 28 + y, w * 2); }
    };
    disc(5.6, hue[0]!); disc(4.7, hue[1]!);
    for (const a of [2.6, 3.4, 4.1, 5, 5.7, 0.4, 1.2, 1.9]) k.glow(a > 2.4 && a < 5.2 ? hue[2]! : hue[0]!, ex + 0.5 + Math.cos(a) * 3.4, 28 + Math.sin(a) * 3.4);
    disc(2.6, hue[3]!); 
    if (p.act) disc(1.4, '#2a0620');
    else { k.glow('#0c1440', ex, 25, 2, 7); k.glow('#0c1440', ex - 1, 26, 4, 5); }
    k.glow('#ffffff', ex - 3, 24, 2, 2); k.glow('#ffffff', ex + 3, 31);
    // Lids: heavy until it has seen you.
    const lid = p.act ? 1 : p.f === 3 ? 5 : 3;
    for (let y = 0; y < lid + 3; y++) {
      const w = Math.round(10.4 * Math.sqrt(Math.max(0, 1 - ((y - 10) / 10.6) ** 2)));
      const last = y === lid + 2;
      for (let x = -w; x < w; x++) if (y < lid + 1 || last) { k.glow(last ? '#0e2a54' : TEAL[Math.max(1, Math.min(5, 4 - Math.floor((x + w) / 8) + (y < 2 ? 1 : 0)))]!, ex + x, 18 + y); }
    }
  },

  /** A widow bent over her roses. She does not lift the veil. */
  mourner(k, p) {
    const by = Math.round(wave(p, 0, 1.2)) - 1;
    const up = p.act ? 1 : 0;
    k.oy = by;
    k.sink(28, 0.09);
    // The gown: deep folds, torn at the hem.
    for (let i = 0; i < 7; i++) {
      const x = 17 + i * 5;
      const s = wave(p, i * 0.9, 1.4);
      const end = 48 + (i % 2 ? 2 : 0) + wave(p, i * 1.7, 1);
      k.limb([[27 + i * 1.5, 28, 3.6], [21 + i * 3.6, 38, 4], [x + s, end - 2, 3.7], [x + s - 1, end + 2, 1]], (i % 2 ? 0 : 2) - Math.abs(i - 3), WEEDS, { lift: -0.2 });
      // Lace: a row of holes and points.
      for (let q = -3; q < 3; q++) { k.set(x + s + q, Math.round(end - 3), VEIL, q % 2 ? 4 : 2); if (q % 2) k.set(x + s + q, Math.round(end - 1), VEIL, 3); }
      k.glow(i % 2 ? '#8cb4f4' : '#5c84dc', Math.round(x + s - 2), Math.round(end + 4 + ((p.f + i) % 3)));
    }
    k.ball(31, 30, 9.5, 7.5, 1, WEEDS);
    // Bodice buttons of jet.
    for (const y of [27, 30, 33]) k.set(32, y, VEIL, 5);
    const hx = 34 - up;
    const hy = 19 - up * 2;
    // The veil falls from the crown of the head to the elbows.
    k.limb([[hx - 2, hy, 9], [28, 28, 8], [23, 37, 5], [20 + wave(p, 2, 1.6), 43, 1.6]], 2, VEIL, { lift: -0.5 });
    k.limb([[hx + 2, hy, 8.4], [38, 28, 6], [42, 35, 3.6], [44 + wave(p, 2, 1.2), 40, 1.2]], 2, VEIL, { lift: -0.7 });
    k.ball(hx, hy, 10.4, 10.6, 4, VEIL);
    // Gauze: the weave, and folds hanging down it.
    for (let y = 10; y < 42; y++) for (let x = 18; x < 46; x++) if ((x + y) % 4 === 0 && (x - y + 80) % 4 === 0) k.bump(x, y, -0.9);
    for (const [x, y, n] of [[25, 18, 18], [28, 24, 12], [22, 28, 11], [40, 26, 9], [43, 24, 9]] as const) for (let i = 0; i < n; i++) { k.bump(x - Math.floor(i / 5), y + i, -1.3); k.bump(x + 1 - Math.floor(i / 5), y + i, 0.8); }
    // The dark where a face would be.
    for (let y = -7; y <= 8; y++) {
      const w = Math.round(6.8 * Math.sqrt(Math.max(0, 1 - (y / 8.6) ** 2)));
      k.px(y < -4 ? '#28348c' : '#120e3c', hx + 1 - w, hy + 2 + y, w * 2);
      if (y > -6) k.px('#1c1a5c', hx + 1 - w, hy + 2 + y);
    }
    k.ball(hx + 1.5, hy + 3, 4.6, 6, 3, WEEDS, { tex: 0.1, lift: -1.7 });
    for (const [x, s] of [[hx - 3, 0], [hx + 3, 1]] as const) {
      // Eyes turned down at the outside, and running.
      k.glow('#5c94dc', x, hy + 1 + (s ? 0 : 1)); k.glow('#c8f0ff', x + (s ? 0 : 1), hy + 1, 2, 2); k.glow('#ffffff', x + 1, hy + 1); k.glow('#5c94dc', x + (s ? 2 : 0), hy + 2);
      if (up) k.glow('#ffffff', x, hy, 3, 3);
      const drop = (p.f * 3 + s * 5) % 11;
      for (let i = 0; i < 9; i++) k.glow(i === drop ? '#ffffff' : i % 3 === 2 ? '#3c64bc' : '#7cb0ff', x + 1, hy + 3 + i);
      k.glow('#c8f0ff', x + 1, hy + 12 + drop); k.glow('#7cb0ff', x + 1, hy + 11 + drop);
    }
    // A wreath of dead roses.
    [[-8, -5], [-5, -9], [0, -11], [5, -9], [9, -5]].forEach(([x, y], i) => {
      k.ball(hx + x!, hy + y!, 3, 2.7, 14, i % 2 ? R.red : R.blossom, { tex: 0, lift: -0.3 });
      k.bump(hx + x! - 1, hy + y!, -1.6, 2); k.bump(hx + x!, hy + y! - 1, -1.2);
      if (i < 4) { k.set(hx + x! + 3, hy + y! - 1, R.leafCool, 3); k.set(hx + x! + 3, hy + y!, R.leafCool, 1); }
    });
    // Long grey hands.
    const hd = up ? -7 : 0;
    k.limb([[25, 31, 3.8], [26, 37 + hd * 0.6, 3.4], [33, 37 + hd, 2.8]], 13, WEEDS, { lift: 0.5 });
    k.limb([[40, 30, 3.6], [42, 36 + hd * 0.6, 3.2], [38, 38 + hd, 2.6]], 13, WEEDS, { lift: 0.3 });
    // The bouquet, dropping its petals.
    for (const [x, y] of [[34, 41], [36, 42], [33, 44], [38, 43], [35, 46]] as const) k.limb([[36, 37 + hd, 0.7], [x, y + hd, 0.6]], 15, R.leafCool, { tex: 0 });
    for (const [x, y, n] of [[33, 33, 0], [38, 32, 1], [36, 30, 0], [41, 35, 0]] as const) { k.ball(x + 0.5, y + hd, 2.8, 2.6, 17, n ? R.blossom : R.red, { tex: 0, lift: 0.5 }); k.bump(x, y + hd, -1.8, 2); k.bump(x + 1, y + 1 + hd, -1.2); }
    for (const [x, y] of [[33, 38], [38, 39]] as const) {
      k.ball(x, y + hd, 2.6, 2.2, 18, VEIL, { tex: 0, lift: 0.9 });
      for (let i = 0; i < 3; i++) k.px(i % 2 ? '#7898dc' : '#f4f8ff', x - 1.5 + i, y + 1 + hd, 1, 2);
    }
    k.glow('#e8544a', 40 + p.f, 41 + p.f * 2 + hd, 2); k.glow('#8c1c34', 40 + p.f, 42 + p.f * 2 + hd);
  },

  /** The Empty Chair. Nobody sits in it, and it looks at you. */
  throne(k, p) {
    const by = Math.round(wave(p, 0, 0.9));
    const hot = p.act;
    const G = R.gold;
    // Torn state drapes behind, moving as if in water.
    for (const d of [-1, 1]) for (let i = 0; i < 3; i++) {
      const X = (n: number): number => 32 + d * n;
      const s = wave(p, i * 1.3 + d, 2);
      k.limb([[X(17), 14 + i * 5, 3.4], [X(23 + i), 22 + i * 6 + s * 0.5, 3.4], [X(26 - i + s), 32 + i * 6, 2.8], [X(28 - i * 2 - s), 42 + i * 4, 0.9]], -14 - i, VELVET, { lift: -0.9 });
    }
    // Lion's feet.
    for (const d of [-1, 1]) {
      const X = (n: number): number => 32 + d * n;
      k.limb([[X(12), 42, 3], [X(11), 49, 2.4]], -9, OAK, { lift: -1.4 });
      k.limb([[X(17), 41, 4.6], [X(19), 46, 3.4], [X(18), 51, 3]], 0, OAK);
      k.ball(X(18.5), 54, 5.4, 3.4, 4, G, { tex: 0.3 });
      for (const n of [15, 18, 21]) { k.set(X(n), 55, G, 0); k.px('#fff4dc', X(n + 1), 56, 1, 2); }
      k.ball(X(17), 42, 3.6, 3.2, 8, G, { tex: 0.2 });
    }
    k.oy = by;
    // Front rail with the seal of the city on it.
    k.poly([[14, 40], [50, 40], [48, 47], [40, 47], [36, 50], [28, 50], [24, 47], [16, 47]], 2, OAK, 2, 1);
    for (let x = 15; x < 49; x++) { k.set(x, 40, OAK, 5); if (x % 4 < 2) k.set(x, 43, G, 3); else k.set(x, 44, OAK, 0); }
    // Back: a carved oak frame, gilded inside.
    const top = (x: number): number => 14 - Math.round(6 * Math.sqrt(Math.max(0, 1 - ((x - 31.5) / 18) ** 2)));
    k.limb([[14, 38, 3.8], [13.5, 26, 3.6], [13, 13, 3.8]], 3, OAK);
    k.limb([[50, 38, 3.8], [50.5, 26, 3.6], [51, 13, 3.8]], 3, OAK);
    // Barley-sugar twist on the uprights.
    for (let y = 14; y < 37; y++) for (const x of [11, 48]) { const q = (y + (x === 48 ? 3 : 0)) % 6; for (let i = 0; i < 6; i++) if ((i + q) % 6 === 0) k.bump(x + i, y, -1.8); else if ((i + q) % 6 === 1) k.bump(x + i, y, 1.2); }
    for (let x = 13; x < 51; x++) {
      const y = top(x);
      for (let i = 0; i < 6; i++) k.set(x, y + i, OAK, [5, 4, 3, 2, 1, 0][i]! - (x > 40 ? 1 : 0) + ((x * 7) % 5 === 0 ? -0.8 : 0), 8);
      k.set(x, y + 5, G, x < 34 ? 4 : 2, 8);
    }
    // Velvet, buttoned. Each diamond swells between its buttons.
    for (let y = 9; y < 37; y++)
      for (let x = 17; x < 47; x++) {
        if (y < top(x) + 6) continue;
        const u = ((x + 0.5 + y * 0.85) / 8.6 + 40) % 1 - 0.5;
        const v = ((x + 0.5 - y * 0.85) / 8.6 + 40) % 1 - 0.5;
        const l = -(u + v) * 2.6 + (v - u) * 2.2;
        const seam = Math.max(Math.abs(u), Math.abs(v)) > 0.43;
        k.set(x, y, VELVET, 2 + l * 0.75 - (seam ? 1.6 : 0) - (x > 42 ? 0.8 : 0) - (y > 28 ? 0.6 : 0), 1);
      }
    for (const y of [15, 25]) for (const x of [21, 31.5, 42]) { k.set(x, y, G, 5); k.set(x + 1, y, G, 3); k.set(x, y + 1, G, 1); }
    for (let y = 12; y < 37; y++) { k.set(17, y, G, 4); k.set(46, y, G, y % 3 ? 2 : 3); }
    // Finials: gold flames of carved leaf, and the crown over the middle.
    for (const x of [13, 51]) { k.ball(x, 9, 4, 3.6, 10, G, { tex: 0.2 }); k.limb([[x, 6, 2], [x + (x < 32 ? 0.5 : -0.5), 1.4, 0.8]], 10, G, { tex: 0 }); k.bump(x - 2, 11, -1.5, 4); }
    for (const [x, h] of [[22, 5], [27, 3], [32, 0.5], [37, 3], [42, 5]] as const) { k.limb([[x, 11, 2.5], [x, h + 1, 0.8]], 11, G, { tex: 0 }); k.glow(x === 32 ? '#ffffff' : '#ff8a90', x - 0.5, h - 1); }
    k.limb([[20, 12, 2.2], [32, 10, 2.8], [44, 12, 2.2]], 12, G, { tex: 0.3 });
    k.px('#7c1444', 29, 7, 6, 6); k.glow(hot ? '#ffd0c0' : '#ff4a70', 30, 8, 4, 4); k.glow('#ffffff', 30, 8, 2); k.glow('#b0204c', 32, 11, 2);
    for (const x of [25, 38]) { k.glow('#58e8cc', x, 10, 2, 2); k.glow('#1c8084', x + 1, 11); }
    // The face: brows of bunched velvet, sockets, and what is in them.
    for (const d of [-1, 1]) {
      const X = (n: number, w = 1): number => (d > 0 ? 32 + n : 32 - n - w);
      const eh = hot ? 7 : p.f === 3 ? 4 : 5;
      for (let i = 0; i < 11; i++) {
        const y = 14 + Math.round((10 - i) * 0.42);
        k.set(X(i + 2), y, VELVET, 4 - (d > 0 ? 1 : 0)); k.set(X(i + 2), y + 1, VELVET, 2); k.set(X(i + 2), y + 2, VELVET, 0);
        const cut = i < 1 || i > 9 ? eh - 3 : i < 2 || i > 8 ? eh - 1 : eh;
        k.px('#240420', X(i + 2), y + 2, 1, Math.max(1, cut));
        if (i > 1 && i < 9) k.glow('#c42e2c', X(i + 2), y + 3, 1, Math.max(1, cut - 2));
        if (i > 2 && i < 8) k.glow('#ffb03c', X(i + 2), y + 3, 1, Math.max(1, cut - 2));
      }
      k.glow('#fff8c8', X(5, hot ? 4 : 2), 18, hot ? 4 : 2, hot ? 4 : 3);
      // Fire leaks from the corners.
      if (hot) flame(k, Math.round(X(12)), 17, 5 + ((p.f + (d > 0 ? 1 : 0)) % 3), p.f, FIRE);
    }
    // The mouth is where a back would lean.
    const mh = hot ? 11 : [6, 7, 7, 6][p.f]!;
    for (let y = 0; y < mh; y++) {
      const q = Math.abs((y + 0.5) / mh - 0.4) * 1.5;
      const w = Math.round(13 * Math.sqrt(Math.max(0.1, 1 - q * q)));
      k.px('#240420', 32 - w, 26 + y, w * 2);
      if (y > 0) k.glow('#8c1430', 34 - w, 26 + y, w * 2 - 4);
      if (y > 1) k.glow('#e0442c', 37 - w, 26 + y, w * 2 - 10);
      if (y > 2) k.glow('#ffa038', 40 - w, 26 + y, w * 2 - 16);
      if (y > 3 && hot) k.glow('#fff0a0', 42 - w, 26 + y, w * 2 - 20);
    }
    for (const [x, n] of [[20, 3], [23, 5], [26, 3], [29, 4], [33, 4], [36, 3], [39, 5], [42, 3]] as const) for (let i = 0; i < n; i++) k.glow(i > n - 2 ? '#e0b898' : '#fff8e0', x + (i > 1 ? 1 : 0), 26 + i, i > 1 ? 1 : 2);
    for (const [x, n] of [[22, 2], [25, 3], [28, 2], [35, 2], [38, 3], [41, 2]] as const) k.glow('#f8e0c0', x, 26 + mh - n, 1, n);
    // Seat cushion, and a tongue of carpet down the front.
    k.ball(32, 39, 17, 3.8, 9, VELVET, { lift: 0.4 });
    for (let x = 16; x < 48; x++) if (x % 3) k.set(x, 41, G, x % 3 === 1 ? 4 : 2);
    const lap = Math.round(wave(p, 0, 1));
    for (let y = 36; y < 56; y++) {
      const m = y > 47 ? Math.round(lap * 0.6) : 0;
      const w = y < 40 ? 5 : y < 50 ? 6 : 7;
      for (let x = -w; x < w; x++) k.set(32 + x + m, y, VELVET, (x < -3 ? 4 : x < 1 ? 3 : 2) + (y < 40 ? 0.6 : 0) - ((x + y * 2) % 7 === 0 ? 1 : 0), 14);
      k.set(32 - w + m, y, G, 4, 15); k.set(31 + w + m, y, G, 2, 15);
    }
    for (let x = -7; x < 7; x++) { k.set(32 + x + lap * 0.6, 55, G, 4, 15); if (x % 2) k.set(32 + x + lap * 0.6, 56 + (x % 4 ? 0 : 1), G, 3, 15); }
    k.stamp(29 + Math.round(lap * 0.3), 43, [' gGg ', 'gGgGg', 'ggggg', ' ggg ', '  g  '], { g: '#f2bc3c', G: '#fff4b4' });
    // Arms that end in hands.
    for (const d of [-1, 1]) {
      const X = (n: number): number => 32 + d * n;
      const u = hot ? -14 - (p.f % 2) : Math.round(wave(p, d, 0.8));
      const ex = hot ? 25 : 23;
      k.limb([[X(18), 32, 3.6], [X(23), 33 + u * 0.3, 3.8], [X(ex), 38 + u, 3.6]], 12, OAK, { lift: 0.3 });
      k.ball(X(18.5), 31.5, 4, 3.4, 13, G, { tex: 0.2 });
      k.limb([[X(ex) - 3, 37 + u, 1.2], [X(ex) + 3, 37 + u, 1.2]], 17, G, { tex: 0 });
      k.ball(X(ex), 40.5 + u * 1.05, 4.6, 3.6, 16, OAK, { lift: 0.8 });
      for (let i = 0; i < 4; i++) {
        const x = X(ex) - 3.6 + i * 2.4;
        const dir = hot ? -1 : 1;
        k.limb([[x, 41 + u * 1.05, 1.5], [x + (i - 1.5) * 0.5, 41 + u * 1.05 + dir * 4.5, 1.2]], 18, OAK, { lift: 0.8, tex: 0 });
        k.limb([[x + (i - 1.5) * 0.6, 41 + u * 1.05 + dir * 5.5, 0.9], [x + (i - 1.5) * 0.9, 41 + u * 1.05 + dir * 8, 0.5]], 19, BONE, { lift: 1, tex: 0 });
      }
    }
    // Sparks going up round it.
    for (let i = 0; i < (hot ? 14 : 7); i++) {
      const q = (i * 0.37 + p.f / 4) % 1;
      const x = i % 2 ? 4 + ((i * 5) % 9) : 52 + ((i * 7) % 9);
      k.glow(q < 0.4 ? '#ffe08c' : q < 0.7 ? '#ff8a3c' : '#c42e4c', x + Math.sin(q * 6 + i) * 2, 58 - q * 52, q < 0.3 ? 2 : 1, q < 0.5 ? 2 : 1);
    }
  },
};

const grains = new Map<SpiritKind, Float32Array>();
const cache = new Map<string, Look>();
const isActing = (s: Spirit): boolean => s.wind > 0 || s.mode === 9;
const leftOf = (s: Spirit, playerX: number): boolean => (s.kind === 'lock' ? s.fx < 0 : s.kind === 'throne' ? false : playerX < s.x);
const BEAT: Record<SpiritKind, number> = { gnaw: 11, hush: 5, lock: 6, watcher: 7, mourner: 4.5, throne: 5 };

function lookOf(s: Spirit, playerX: number): Look {
  const act = isActing(s);
  const f = Math.floor(s.age * BEAT[s.kind] * (act ? 1.6 : 1)) % FRAMES;
  const left = leftOf(s, playerX);
  const key = `${s.kind}${f}${left}${act}`;
  let l = cache.get(key);
  if (!l) {
    let g = grains.get(s.kind);
    if (!g) grains.set(s.kind, (g = grainOf(s.kind)));
    const clay = new Clay(left, g);
    DRAW[s.kind](clay, { f, act, a: (f / FRAMES) * Math.PI * 2 });
    cache.set(key, (l = clay.finish(GLOW[s.kind])));
  }
  return l;
}
/** The picture of a spirit as it is now. */
export function spiritSprite(s: Spirit, playerX: number): HTMLCanvasElement {
  return lookOf(s, playerX).body;
}
export function drawSpirit(c: Ctx, s: Spirit, playerX: number): void {
  const l = lookOf(s, playerX);
  const act = isActing(s);
  const x = Math.round(s.x) - S / 2;
  const y = Math.round(s.y) - 50;
  if (s.rise > 0) {
    l.white ??= whiten(l.body);
    // Comes up out of the ground, cut off at street level.
    const k = Math.max(0, Math.min(1, 1 - s.rise / 0.9));
    const h = Math.max(1, Math.floor(50 * k));
    c.globalAlpha = 0.45 + 0.5 * k;
    c.drawImage(l.white, 0, 0, S, h, x, y + 50 - h, S, h);
    c.globalAlpha = 1;
    return;
  }
  const shake = act && s.kind !== 'watcher' ? Math.round(Math.sin(s.age * 50)) : 0;
  if (s.hurt > 0.05) {
    l.white ??= whiten(l.body);
    c.drawImage(l.white, x + shake, y);
    return;
  }
  const was = c.globalAlpha;
  c.globalAlpha = was * (act ? 0.8 : 0.42 + 0.08 * Math.sin(s.age * 4));
  c.drawImage(l.aura, x + shake - 4, y - 4);
  c.globalAlpha = was;
  c.drawImage(l.body, x + shake, y);
}
/**
 * For after the dark has been laid over the street: brings a spirit back out of it, half its body and all that burns
 * (eyes, throats, embers). Where the lamp already lights it this changes nothing but the embers.
 */
export function drawSpiritLights(c: Ctx, s: Spirit, playerX: number): void {
  if (s.rise > 0 || s.hurt > 0.05) return;
  const l = lookOf(s, playerX);
  const x = Math.round(s.x) - S / 2 + (isActing(s) && s.kind !== 'watcher' ? Math.round(Math.sin(s.age * 50)) : 0);
  const y = Math.round(s.y) - 50;
  c.globalAlpha = 0.5;
  c.drawImage(l.body, x, y);
  c.globalAlpha = 1;
  c.drawImage(l.hot, x, y);
}
/** For menus: a spirit with nothing behind it. */
export function spiritIcon(c: Ctx, kind: SpiritKind, x: number, y: number, t: number): void {
  drawSpirit(c, { id: 0, kind, x, y, vx: 0, vy: 0, hp: 1, max: 1, fx: 1, fy: 0, timer: 0, wind: 0, hurt: 0, rise: 0, age: t, mode: 0, touch: 0 }, x + 1);
}
