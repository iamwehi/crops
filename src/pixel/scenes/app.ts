import { Audio } from '../engine/audio';
import { LINE, drawText, measure, wrap } from '../engine/font';
import { Input } from '../engine/input';
import { H, W, makeCanvas, type Ctx, type Screen } from '../engine/screen';
import type { Story } from '../../engine/story';
import type { Script } from '../../v2/game/script';
import { rngFor } from '../../engine/rng';
import { R, type Ramp } from '../art/palette';
import { blob, px } from '../art/paint';
import { relic } from '../art/relics';
import { slack, touching } from '../engine/touch';
import { Settings, drawWheel, overWheel } from './settings';
import { Thumbs, type Pad } from './thumbs';

export interface Scene {
  update(dt: number): void;
  draw(c: Ctx): void;
  /** Whether the settings can be opened now, by the wheel in the corner. */
  readonly wheel?: boolean;
  /** What there is for thumbs to do. Nothing said: reading and picking. */
  readonly pad?: Pad;
}
export interface Assets { portraits: Map<string, HTMLCanvasElement> }

export const C = { text: '#fff2d4', dim: '#b2a8cc', gold: '#ffd05c', red: '#ff7458', panel: '#1b1648', edge: '#a4601e', lit: '#54242c', green: '#9ce070' };
/** Inks for writing on parchment. */
export const INKS = { text: '#3e1a2c', dim: '#84583c', red: '#a4202c' } as const;
/** What a voice, a warning or a bare heading casts on whatever is behind it. */
const UNDER = '#0c0828';
export const ATTR_COLOR = { voice: '#ffae54', source: '#6ce0ae', veil: '#bca4ff', ward: '#ff8c78' } as const;

export class App {
  readonly audio = new Audio();
  readonly input: Input;
  private readonly thumbs: Thumbs;
  scene: Scene | null = null;
  time = 0;
  private settings: Settings | null = null;
  private black = 1;
  private next: (() => Scene) | null = null;
  private toasts: Array<{ text: string; color: string; left: number }> = [];

  constructor(readonly screen: Screen, readonly story: Story, readonly script: Script, readonly assets: Assets) {
    this.input = new Input(screen.canvas, (x, y) => screen.toScreen(x, y), () => this.audio.unlock());
    this.thumbs = new Thumbs(this.input, screen);
    // A call, or another app: the fight waits.
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && touching() && !this.settings && !this.next && ['night', 'endless'].includes(this.scene?.pad?.hands ?? '')) this.openSettings();
    });
  }
  /** Fade to black, change the scene, fade back. */
  go(make: () => Scene): void {
    this.next = make;
  }
  openSettings(): void {
    this.settings = new Settings(this, () => {
      this.settings = null;
      this.input.clear();
    });
    this.input.clear();
  }
  dip(): void {
    this.black = 1;
  }
  toast(text: string, color: string = C.gold): void {
    if (this.toasts.some((t) => t.text === text)) return;
    this.toasts.push({ text, color, left: 3.4 });
    if (this.toasts.length > 3) this.toasts.shift();
  }
  hush(): void {
    this.toasts = [];
  }
  update(dt: number): void {
    this.time += dt;
    this.input.begin();
    if (this.input.pressed('mute')) {
      this.audio.toggle();
      this.toast(this.audio.muted ? 'Sound off' : 'Sound on', C.dim);
    }
    for (const t of this.toasts) t.left -= dt;
    this.toasts = this.toasts.filter((t) => t.left > 0);
    if (this.next) {
      this.black = Math.min(1, this.black + dt * 4);
      if (this.black >= 1) {
        // Cleared first: the new scene may itself ask for another (a new reign opens on a night).
        const make = this.next;
        this.next = null;
        this.scene = make();
        this.input.clear();
      }
      return;
    }
    this.black = Math.max(0, this.black - dt * 3);
    if (this.settings) return this.settings.update();
    const { mouse } = this.input;
    if (this.scene?.wheel && (this.input.pressed('settings') || (mouse.click && overWheel(mouse.x, mouse.y)))) {
      this.audio.play('ok');
      return this.openSettings();
    }
    this.scene?.update(dt);
  }
  draw(): void {
    const c = this.screen.ctx;
    this.thumbs.show(this.next ? null : this.settings ? { hands: 'menu' } : (this.scene?.pad ?? { hands: 'menu' }));
    this.screen.reset();
    this.scene?.draw(c);
    this.settings?.draw(c);
    if (this.scene?.wheel || this.settings) drawWheel(c, this.input.mouse.active && overWheel(this.input.mouse.x, this.input.mouse.y));
    this.toasts.forEach((t, i) => {
      const w = measure(t.text) + 14;
      const x = W - w - 6;
      panel(c, x, 58 + i * 20, w, 17);
      drawText(c, t.text, x + 7, 63 + i * 20, t.color, { shadow: UNDER });
    });
    if (this.black > 0) {
      // The fade closes in steps, like a palette fade.
      c.fillStyle = `rgba(10,7,18,${Math.ceil(this.black * 6) / 6})`;
      c.fillRect(0, 0, W, H);
    }
  }
}

// ------------------------------------------------------------ joinery

/**
 * Paint something once out of thousands of single pixels. That is quick on a canvas kept in memory and slow on one kept
 * on the graphics card; showing it every frame is the other way round. So: paint on the first, keep it on the second.
 */
export function paintOnce(w: number, h: number, paint: (c: Ctx) => void): HTMLCanvasElement {
  const bench = document.createElement('canvas');
  bench.width = w;
  bench.height = h;
  const c = bench.getContext('2d', { willReadFrequently: true })!;
  c.imageSmoothingEnabled = false;
  paint(c);
  const { canvas, ctx } = makeCanvas(w, h);
  ctx.drawImage(bench, 0, 0);
  return canvas;
}
/** Lit relief: any shape, given a round edge of `bevel` pixels, in a ramp. Outline included; the canvas is one pixel larger all round. */
export function emboss(w: number, h: number, inside: (x: number, y: number) => boolean, ramp: Ramp, bevel = 2, tex?: (x: number, y: number, d: number) => number | string | null): HTMLCanvasElement {
  const on = new Uint8Array((w + 2) * (h + 2));
  const W2 = w + 2;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (inside(x, y)) on[(y + 1) * W2 + x + 1] = 1;
  const is = (x: number, y: number): boolean => x >= 0 && y >= 0 && x < W2 && y < h + 2 && on[y * W2 + x] === 1;
  // How deep inside the shape each pixel is, as far as the bevel goes.
  const deep = new Float32Array(on.length);
  const near: Array<[number, number, number]> = [];
  const far = Math.ceil(bevel);
  for (let b = -far; b <= far; b++) for (let a = -far; a <= far; a++) if (a || b) near.push([a, b, Math.hypot(a, b)]);
  near.sort((p, q) => p[2] - q[2]);
  for (let y = 0; y < h + 2; y++) for (let x = 0; x < W2; x++) if (is(x, y)) deep[y * W2 + x] = near.find(([a, b]) => !is(x + a, y + b))?.[2] ?? bevel + 1;
  const d = (x: number, y: number): number => (x < 0 || y < 0 || x >= W2 || y >= h + 2 ? 0 : Math.min(bevel + 0.6, deep[y * W2 + x]!));
  return paintOnce(W2, h + 2, (ctx) => {
    for (let y = 0; y < h + 2; y++) for (let x = 0; x < W2; x++) {
      if (!is(x, y)) {
        if (is(x + 1, y) || is(x - 1, y) || is(x, y + 1) || is(x, y - 1)) px(ctx, '#2c0e2c', x, y);
        continue;
      }
      const slope = (d(x + 1, y) - d(x - 1, y)) * 0.8 + (d(x, y + 1) - d(x, y - 1));
      const t = tex?.(x - 1, y - 1, deep[y * W2 + x]!) ?? 0;
      px(ctx, typeof t === 'string' ? t : ramp[Math.max(0, Math.min(5, Math.round(2.9 + slope * 0.95 + t)))]!, x, y);
    }
  });
}

type Inset = 'night' | 'paper';
const OUT = '#2c0e2c';
/** Streaks along a length of timber: how many tones each pixel is off, so that no stretch of it is plain. */
function streaks(name: string, n: number): number[] {
  const r = rngFor('timber', name);
  const out: number[] = [];
  while (out.length < n) {
    const d = r() < 0.52 ? 0 : r() < 0.62 ? -1 : 1;
    for (let i = 2 + Math.floor(r() * (d ? 6 : 13)); i > 0; i--) out.push(d);
  }
  return out;
}
/** One moulding, from the outside in. Numbers are tones of wood, G is gold leaf, letters are fixed. */
const RAILS = {
  big: { top: ['x', 5, 4, 3, 2, 'G4', 's'], left: ['x', 5, 4, 3, 1, 'G4', 's'], bottom: ['x', 0, 1, 2, 3, 'G2', 'G5'], right: ['x', 0, 1, 2, 4, 'G2', 'G3'] },
  small: { top: ['x', 5, 3, 'G4'], left: ['x', 4, 3, 'G3'], bottom: ['x', 1, 2, 'G3'], right: ['x', 1, 2, 'G2'] },
} as const;
const MOTIF = ['.....#.....', '....###....', '....###....', '..#..#..#..', '.##.###.##.', '####.#.####', '.##..#..##.', '...#####...', '....###....', '.....#.....'];

function lay(c: Ctx, inset: Inset, x: number, y: number, w: number, h: number): void {
  const r = rngFor('inset', inset, w, h);
  const T = inset === 'night' ? { base: '#1b1648', lo: '#161140', hi: '#1e194e', motif: '#211b55', edge: '#100c34' } : { base: '#f6e2b4', lo: '#f3deae', hi: '#f9e8c0', motif: '#f0d8a6', edge: '#d4a468' };
  px(c, T.base, x, y, w, h);
  // Cloth or parchment: short uneven runs, never single dots.
  for (let i = (w * h) / 46; i > 0; i--) {
    const [a, b, n] = [x + Math.floor(r() * w), y + Math.floor(r() * h), 2 + Math.floor(r() * 6)];
    const col = r() < 0.5 ? T.lo : T.hi;
    px(c, col, a, b, Math.min(n, x + w - a));
    if (r() < 0.55 && b + 1 < y + h) px(c, col, a + 1, b + 1, Math.min(Math.max(1, n - 2), x + w - a - 1));
  }
  if (h >= 40 && inset === 'night')
    for (let j = 0, b = y + 8; b < y + h - 10; b += 18, j++) for (let a = x + 12 + (j % 2) * 17; a < x + w - 14; a += 34) { const worn = r() < 0.25; MOTIF.forEach((row, q) => [...row].forEach((ch, p) => { if (ch === '#') px(c, worn && (p + q) % 3 ? T.hi : T.motif, a + p, b + q); })); }
  // Darker where the frame stands over it, with a ragged edge.
  px(c, T.edge, x, y, w, 1);
  px(c, T.edge, x, y, 1, h);
  const e = inset === 'night' ? '#130f3a' : '#e4bc80';
  for (let i = 0; i < w; ) { const n = 2 + Math.floor(r() * 7); px(c, e, x + i, y + 1, Math.min(n, w - i), 1 + Math.floor(r() * (h > 30 ? 3 : 2))); if (h > 30) px(c, T.lo, x + i, y + h - 1 - Math.floor(r() * 2), Math.min(n, w - i), 2); i += n; }
  for (let i = 0; i < h; ) { const n = Math.min(h - i, 2 + Math.floor(r() * 5)); px(c, e, x + 1, y + i, 1 + Math.floor(r() * 2), n); px(c, T.lo, x + w - 1 - Math.floor(r() * 2), y + i, 2, n); i += n; }
}
const leafIn = (x: number, y: number, cx: number, cy: number, rx: number, ry: number): boolean => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1;
/** Brass corner: a rose, and two acanthus leaves lying along the rails. */
function corner(fx: boolean, fy: boolean): HTMLCanvasElement {
  const n = 19;
  return emboss(n, n, (a, b) => {
    const x = (fx ? n - 1 - a : a) + 0.5;
    const y = (fy ? n - 1 - b : b) + 0.5;
    const along = (u: number, v: number): boolean => leafIn(u, v, 11.5, 3.4, 5, 2.9 + (Math.floor(u) % 3 ? 0 : -0.8)) || (v > 2.4 && v < 4.4 && u > 14 && u < 18.4);
    return leafIn(x, y, 4.6, 4.6, 4.7, 4.7) || along(x, y) || along(y, x);
  }, R.gold, 1.6, (a, b) => {
    const x = fx ? n - 1 - a : a;
    const y = fy ? n - 1 - b : b;
    if (x === 4 && y === 4) return R.red[4];
    if ((x === 5 && y === 4) || (x === 4 && y === 5) || (x === 5 && y === 5)) return R.red[2];
    if (x > 2 && x < 7 && y > 2 && y < 7) return -2;
    if ((y === 3 && x > 8 && x < 15) || (x === 3 && y > 8 && y < 15)) return -1.6;
    return (x * 3 + y * 5) % 7 === 0 ? -0.7 : 0;
  });
}
/** The carving in the middle of a long top rail: a small crown between two sprays of leaves. */
function crest(): HTMLCanvasElement {
  const leaves = [[13.5, 7.5, 4, 2.6], [8.5, 8.4, 4, 2.2], [3.8, 9.2, 3.6, 1.5]] as const;
  return emboss(45, 13, (a, b) => {
    const x = Math.abs(a - 22) + 0.01;
    const y = b + 0.5;
    if (x < 5.6 && y > 5.5 && y < 11) return true;
    if ((x < 1.2 && y < 6) || (Math.abs(x - 5) < 1.2 && y > 1.5 && y < 7) || leafIn(x, y, 0, 1.6, 1.8, 1.7)) return true;
    return leaves.some(([u, v, p, q]) => leafIn(22 - x, y, u, v, p, q));
  }, R.gold, 1.6, (a, b) => {
    const x = Math.abs(a - 22);
    if (x < 5 && b === 9) return -2;
    if (x < 2 && b > 6 && b < 9) return R.red[a <= 22 && b === 7 ? 4 : 2];
    if (x === 4 && b === 7) return R.water[4];
    return x > 6 && b === Math.round(9.5 - (22 - x) * 0.12) ? -1.5 : 0;
  });
}
const nail = (c: Ctx, x: number, y: number): void => {
  px(c, OUT, x, y, 3, 3);
  px(c, R.gold[3], x, y, 2, 2);
  px(c, R.gold[5], x, y);
  px(c, R.gold[1], x + 1, y + 1);
};
const PAD = 6;
let fittings: { corners: HTMLCanvasElement[]; crest: HTMLCanvasElement } | null = null;

function joinery(w: number, h: number, inset: Inset, crested: boolean): HTMLCanvasElement {
  const [cw, ch] = [w + PAD * 2, h + PAD * 2 + 1];
  return paintOnce(cw, ch, (ctx) => {
    const big = h >= 36 && w >= 60;
    const rail = RAILS[big ? 'big' : 'small'];
    const n = rail.top.length;
    const o = PAD - (big ? 2 : 1);
    const [bw, bh] = [w + (big ? 4 : 2), h + (big ? 4 : 2)];
    px(ctx, 'rgba(12,6,34,0.38)', o + 2, o + bh, bw - 2, big ? 3 : 2);
    lay(ctx, inset, o + n, o + n, bw - n * 2, bh - n * 2);
    const tone = (t: string | number, d: number, i: number): string => (t === 'x' ? OUT : t === 's' ? '#3a1420' : typeof t === 'string' ? R.gold[Math.max(1, Number(t[1]) - (i % 5 === 0 ? 1 : 0))]! : R.wood[Math.max(0, Math.min(5, t + d))]!);
    const run = (side: 'top' | 'left' | 'bottom' | 'right'): void => {
      const flat = side === 'top' || side === 'bottom';
      const len = flat ? bw : bh;
      rail[side].forEach((t, k) => {
        // Two rails run as one grain, so streaks have some width.
        const g = streaks(`${side}${k >> 1}${w}x${h}`, len);
        // Mitred at the corners.
        for (let i = k; i < len - k; i++) {
          const [x, y] = side === 'top' ? [i, k] : side === 'bottom' ? [i, bh - 1 - k] : side === 'left' ? [k, i] : [bw - 1 - k, i];
          px(ctx, tone(t, k === 1 ? Math.min(0, g[i]!) : g[i]!, i), o + x, o + y);
        }
      });
    };
    run('left'); run('right'); run('top'); run('bottom');
    if (big) {
      fittings ??= { corners: [corner(false, false), corner(true, false), corner(false, true), corner(true, true)], crest: crest() };
      const nails = Math.max(1, Math.round(bw / 74));
      for (let i = 1; i < nails; i++) for (const y of [o + 2, o + bh - 5]) if (!(w >= 200 && y < o + 5 && Math.abs((bw * i) / nails - bw / 2) < 26)) nail(ctx, o + Math.round((bw * i) / nails) - 1, y);
      for (let i = 1; i < Math.round(bh / 60); i++) for (const x of [o + 1, o + bw - 4]) nail(ctx, x, o + Math.round((bh * i) / Math.round(bh / 60)) - 1);
      const k = 21;
      fittings.corners.forEach((img, i) => ctx.drawImage(img, i % 2 ? cw - k - 1 : 1, i > 1 ? ch - k - 2 : 1));
      if (w >= 200 && crested) ctx.drawImage(fittings.crest, Math.round(cw / 2 - 23), 0);
    } else for (const [x, y] of [[0, 0], [bw - 4, 0], [0, bh - 4], [bw - 4, bh - 4]] as const) {
      px(ctx, OUT, o + x, o + y, 4, 4);
      px(ctx, R.gold[3], o + x, o + y, 3, 3);
      px(ctx, R.gold[5], o + x, o + y, 2, 1);
      px(ctx, R.gold[1], o + x + 2, o + y + 1, 1, 2);
      px(ctx, R.gold[1], o + x + 1, o + y + 2);
    }
  });
}

const made = new Map<string, HTMLCanvasElement>();
/** Everything built of wood is built once for each size it is asked for in. */
function once(key: string, make: () => HTMLCanvasElement): HTMLCanvasElement {
  let img = made.get(key);
  if (!img) {
    if (made.size > 160) made.clear();
    made.set(key, (img = make()));
  }
  return img;
}
/** A carved frame round a sheet of blue cloth, or round parchment. The frame stands two pixels proud of the box asked for. */
export function panel(c: Ctx, x: number, y: number, w: number, h: number, alpha = 1, inset: Inset = 'night', crested = true): void {
  w = Math.round(w);
  h = Math.round(h);
  c.globalAlpha = alpha;
  c.drawImage(once(`${inset}${crested}${w}x${h}`, () => joinery(w, h, inset, crested)), Math.round(x) - PAD, Math.round(y) - PAD);
  c.globalAlpha = 1;
}
/** A raised strip of dark timber to carry a line of writing: the chosen row of a list, a name. */
export function plaque(c: Ctx, x: number, y: number, w: number, h: number, dull = false): void {
  w = Math.round(w);
  h = Math.round(h);
  const img = once(`plaque${dull}${w}x${h}`, () => paintOnce(w, h, (ctx) => {
    const [hi, mid, body, vein, lo] = dull ? ['#6a5c94', '#4a3e74', '#342a5c', '#2c2250', '#1c1440'] : [R.wood[4], '#8c4430', '#54242c', '#481c2a', '#34102a'];
    px(ctx, OUT, 1, 0, w - 2, h);
    px(ctx, OUT, 0, 1, w, h - 2);
    px(ctx, body!, 1, 1, w - 2, h - 2);
    for (let k = 2; k < h - 2; k++) streaks(`plaque${k >> 1}${w}`, w - 4).forEach((d, i) => { if (d && i < w - 4) px(ctx, d < 0 ? vein! : k % 3 ? body! : dull ? '#3a3064' : '#5e2a30', 2 + i, k); });
    px(ctx, hi!, 2, 1, w - 4);
    px(ctx, mid!, 1, 2, 1, h - 4);
    px(ctx, lo!, 2, h - 2, w - 4);
    px(ctx, lo!, w - 2, 2, 1, h - 4);
    if (!dull) for (const a of [2, w - 4]) for (const b of [2, h - 4]) if (h > 14 || a > 2) { px(ctx, R.gold[4], a, b); px(ctx, R.gold[2], a + 1, b); px(ctx, R.gold[1], a, b + 1, 2); }
  }));
  c.drawImage(img, Math.round(x), Math.round(y));
}
/** A gilded picture frame with somebody's portrait in it. (x, y) is the corner of the portrait. */
export function picture(c: Ctx, img: HTMLCanvasElement, x: number, y: number): void {
  const [w, h] = [img.width, img.height];
  const b = 5;
  c.drawImage(once(`backing${w}x${h}`, () => paintOnce(w, h, (ctx) => {
    // Behind the sitter: a painted wall with light coming in from the upper left.
    const r = rngFor('portrait wall');
    const ramp = ['#2a1850', '#3c2464', '#543072', '#74407c', '#985880', '#c07c80'];
    for (let j = 0; j < h; j++) for (let i = 0; i < w; ) {
      const n = 2 + Math.floor(r() * 6);
      const t = 4.6 - Math.hypot(i + n / 2 - w * 0.22, (j - h * 0.18) * 1.1) / (w * 0.2) + (r() - 0.5) * 0.9;
      px(ctx, ramp[Math.max(0, Math.min(5, Math.round(t)))]!, i, j, n);
      i += n;
    }
  })), x, y);
  c.drawImage(img, x, y);
  c.drawImage(once(`gilt${w}x${h}`, () => {
    const [W2, H2] = [w + b * 2, h + b * 2];
    const box = emboss(W2, H2, (p, q) => {
      const edge = Math.min(p, q, W2 - 1 - p, H2 - 1 - q);
      const [mx, my] = [Math.min(p, W2 - 1 - p), Math.min(q, H2 - 1 - q)];
      if (mx + my < 2) return false;
      // Swelling at the corners and the middles, like cut leaves.
      const swell = mx + my < 15 ? 1 : 0;
      return edge < b + swell;
    }, R.gold, 2.4, (p, q, d) => {
      const [mx, my] = [Math.min(p, W2 - 1 - p), Math.min(q, H2 - 1 - q)];
      const i = Math.max(mx, my);
      const v = Math.min(mx, my);
      if (mx < 6 && my < 6) return mx + my === 6 ? -2 : mx === my ? 1 : 0;
      if (v === 2 && i % 4 === 0) return -1.8;
      if (v === 2 && i % 4 === 1) return 1;
      return d < 1.1 && i % 7 === 3 ? -0.8 : 0;
    });
    const g = box.getContext('2d')!;
    // The frame's own shadow on the picture.
    g.fillStyle = 'rgba(20,8,44,0.45)';
    g.fillRect(b + 2, b + 1, w - 2, 1);
    g.fillRect(b + 1, b + 1, 1, h);
    return box;
  }), x - b - 1, y - b - 1);
}
/** Sealing wax, with the city's crown pressed into it. */
export function seal(c: Ctx, x: number, y: number): void {
  c.drawImage(once('seal', () => emboss(23, 22, (a, b) => {
    const [u, v] = [a - 11, b - 10.5];
    return Math.hypot(u, v) < 9.4 + Math.sin(Math.atan2(v, u) * 5 + 1) * 0.6 + Math.sin(Math.atan2(v, u) * 3) * 0.6;
  }, R.red, 3, (a, b) => {
    const [u, v] = [a - 11, b - 10];
    const r = Math.hypot(u, v);
    if (r > 5.6 && r < 6.7) return u + v < 0 ? -2 : 1.2;
    const crown = (Math.abs(u) < 4 && v > 0 && v < 3) || (Math.abs(u) % 3 === 0 && Math.abs(u) < 4 && v > -4 && v < 1);
    return crown ? 1.8 : r < 5.6 ? -0.8 : 0;
  })), x, y);
}

export interface Item { text: string; color?: string; disabled?: boolean; note?: string; /** Why it is closed: under it, in its own colour. */ why?: string; /** A thing from the paving, by id. */ icon?: string }
const rowsOf = (it: Item, w: number): Array<{ text: string; why: boolean }> => [...wrap(it.text, w - 14).map((text) => ({ text, why: false })), ...(it.why ? wrap(it.why, w - 14).map((text) => ({ text, why: true })) : [])];
/** Rows stand further apart for fingers. */
const roomy = (): number => slack();
/** A list to pick from by keys, wheel, mouse or finger. Long items wrap; long lists scroll. */
export class List {
  sel = 0;
  private top = 0;
  private rows: Array<{ i: number; y: number; h: number }> = [];
  private box = { x: 0, y: 0, w: 0, h: 0 };
  /** `careful`: what a row does is told only once it is chosen, so a finger, which cannot hover, chooses first and takes with a second tap. */
  constructor(public items: Item[], private careful = false) {
    this.sel = Math.max(0, items.findIndex((x) => !x.disabled));
  }
  set(items: Item[]): void {
    this.items = items;
    this.sel = Math.min(this.sel, Math.max(0, items.length - 1));
  }
  height(w: number): number {
    return this.items.reduce((n, it) => n + rowsOf(it, w).length * LINE + 2 + roomy(), 0);
  }
  update(app: App): number | null {
    const { input } = app;
    const n = this.items.length;
    if (!n) return null;
    const was = this.sel;
    if (input.pressed('up') || input.pressed('prev') || input.mouse.wheel < 0) this.sel = (this.sel + n - 1) % n;
    if (input.pressed('down') || input.pressed('next') || input.mouse.wheel > 0) this.sel = (this.sel + 1) % n;
    const { x, y } = input.mouse;
    const inside = x >= this.box.x && x < this.box.x + this.box.w && y >= this.box.y && y < this.box.y + this.box.h;
    const over = inside ? this.rows.find((r) => y >= r.y && y < r.y + r.h) : undefined;
    if (over && (input.mouse.moved || input.mouse.click)) this.sel = over.i;
    if (this.sel !== was) app.audio.play('move');
    if (input.pressed('ok') || (input.mouse.click && over && !(this.careful && touching() && over.i !== was))) {
      if (this.items[this.sel]!.disabled) return null;
      app.audio.play('ok');
      return this.sel;
    }
    return null;
  }
  draw(c: Ctx, x: number, y: number, w: number, h: number): void {
    this.box = { x, y, w, h };
    this.rows = [];
    const lines = this.items.map((it) => rowsOf(it, w));
    const air = roomy();
    const hs = lines.map((l) => l.length * LINE + 2 + air);
    if (this.sel < this.top) this.top = this.sel;
    const sum = (a: number, b: number): number => hs.slice(a, b + 1).reduce((p, q) => p + q, 0);
    while (this.top < this.sel && sum(this.top, this.sel) > h) this.top++;
    while (this.top > 0 && sum(this.top - 1, this.items.length - 1) <= h) this.top--;
    let cy = y;
    for (let i = this.top; i < this.items.length; i++) {
      if (cy + hs[i]! > y + h + 1 && i !== this.sel) break;
      const it = this.items[i]!;
      if (i === this.sel) {
        plaque(c, x, cy - 1, w, hs[i]!, it.disabled);
        const mid = cy + air / 2;
        const G = it.disabled ? [C.dim, '#7a6c9c'] : [R.gold[4], R.gold[2]];
        for (let k = 0; k < 4; k++) {
          px(c, G[0]!, x + 3 + k, mid + 3 + k, 1, 4 - k);
          px(c, G[1]!, x + 3 + k, mid + 7, 1, 4 - k);
        }
      }
      lines[i]!.forEach((l, k) => drawText(c, l.text, x + 10, cy + air / 2 + 3 + k * LINE, l.why ? '#e8a878' : it.disabled ? '#a094c0' : (it.color ?? C.text), { shadow: UNDER }));
      this.rows.push({ i, y: cy, h: hs[i]! });
      cy += hs[i]!;
    }
    // Small brass arrows where there is more to see.
    const more = (ay: number, d: number): void => {
      for (let k = 0; k < 4; k++) px(c, k < 2 ? R.gold[4] : R.gold[2], x + w - 9 + k, ay + (d > 0 ? k : 3 - k), 7 - k * 2);
    };
    if (this.top > 0) more(y - 3, -1);
    if (this.rows.at(-1)!.i < this.items.length - 1) more(y + h - 4, 1);
  }
}
/** A framed picture of something left on the paving: 38 pixels square, or 62 at twice the size. */
export function drawRelic(c: Ctx, id: string, x: number, y: number, k: 1 | 2): void {
  const box = 14 + 24 * k;
  panel(c, x, y, box, box, 1, 'night', false);
  blob(c, 'rgba(255,208,92,0.14)', x + box / 2, y + box / 2, 14 * k, 14 * k);
  c.drawImage(relic(id), x + 7, y + 7, 24 * k, 24 * k);
}
export function para(c: Ctx, text: string, x: number, y: number, w: number, color: string = C.text, max = 99): number {
  const ls = wrap(text, w).slice(0, max);
  // Light writing on blue cloth gets a shadow; ink on parchment does not.
  const shadow = parseInt(color.slice(1, 3), 16) > 170 || color === C.dim ? UNDER : undefined;
  ls.forEach((l, i) => drawText(c, l, x, y + i * LINE, color, { shadow }));
  return y + ls.length * LINE;
}
