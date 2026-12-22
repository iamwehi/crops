/** A place, drawn: ground, houses, everything standing in it sorted front to back, what lives there, and the light. */
import { flutter } from '../art/flutter';
import { rngFor } from '../../engine/rng';
import type { LocId } from '../../v2/content/stage';
import { PH, PW, dirOf, drawPerson, membersOf, person, type Dir } from '../art/people';
import { isFlora, plant, type FloraKind, type Plant } from '../art/flora';
import type { Built, Moving, Win } from '../art/houses';
import { blob, px, shade as tone, sprite } from '../art/paint';
import { R, type Ramp } from '../art/palette';
import { drawObject, objectSprite } from '../art/props';
import { HEAD, RAIL, RAMPART, paintMap, wallTop } from '../art/terrain';
import { DECOR } from '../world/decor';
import { MAX_LIGHTS, airAt, gpu, type Air, type RGB } from '../engine/gpu';
import { H, W, makeCanvas, type Ctx } from '../engine/screen';
import { MAPS, MH, MW, TILE, heightAt, solidAt, type Building, type TileMap } from '../world/maps';

/** Something to draw. `y` is where it stands on the flat map and decides what is in front of what. */
export interface Thing {
  y: number;
  draw: (c: Ctx) => void;
  /** Its outline on the ground: the picture, and where in it the feet are. `k` shortens the shadow. */
  cast?: { img: HTMLCanvasElement; x: number; y: number; ox: number; oy: number; k?: number; /** What burns in it after dark, the same size: water shows that too. */ lit?: () => HTMLCanvasElement | null };
  /** Goes thin when somebody who matters is behind it. In drawn coordinates. */
  hides?: { x: number; y: number; w: number; h: number };
}
/** `color` is what it burns with, `k` how strongly, `glare` how much of it hangs in the air; `still` does not flicker. */
export interface Light { x: number; y: number; r: number; color?: string; k?: number; glare?: number; still?: boolean }
/** Where shadows fall: across the ground per pixel of height, or away from a flame. */
export type Sun = { x: number; y: number; alpha: number } | { lamp: { x: number; y: number }; alpha: number };

/** What stays where it is. Knows its place in the picture, so what is out of sight costs nothing. */
interface Fixed extends Thing {
  l: number;
  t: number;
  r: number;
  b: number;
  fade: number;
  grown?: Grown;
}
/** A plant in the wind. `kick` is how far somebody has just pushed it aside, and it swings back from there. */
interface Grown { p: Plant; img: HTMLCanvasElement; x: number; y: number; low: boolean; kick: number; since: number }
interface Site {
  ground: HTMLCanvasElement;
  buildings: Array<{ b: Building; built: Built }>;
  /** Per pixel of the ground, for the shader: r open water, g pixels below the shore above, b pixels from any shore, a how it takes rain. */
  info: Uint8Array;
  /** The box round all open water, in drawn coordinates. */
  water: { l: number; t: number; r: number; b: number } | null;
}
const sites = new Map<LocId, Site>();
type Layer = { canvas: HTMLCanvasElement; ctx: Ctx };
let veil: Layer | null = null;
let shade: Layer | null = null;
let mirror: Layer | null = null;
/** A layer as large as the screen is now. */
const layer = (l: Layer | null): Layer => (l && l.canvas.width === W && l.canvas.height === H ? l : makeCanvas(W, H));

const FLAME = '#ffa04c';
/** Clutter that burns. */
const FIRES: readonly string[] = ['brazier', 'lantern'];
const cut = new Map<string, RGB>();
const rgb = (hex: string): RGB => {
  let v = cut.get(hex);
  if (!v) {
    const n = parseInt(hex.slice(1), 16);
    cut.set(hex, (v = [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]));
  }
  return v;
};
const clamp = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v));
/** The wind from the left: a slow breathing everywhere, and gusts that cross the map as a front. -1 to 1. */
export function wind(x: number, y: number, t: number): number {
  const front = Math.sin(x * 0.017 + y * 0.008 - t * 1.05) * 0.75 + Math.sin(x * 0.006 - y * 0.011 - t * 0.41) * 0.45;
  const gust = clamp((front - 0.35) * 1.7, 0, 1) * (0.72 + 0.28 * Math.sin(t * 7 + x * 0.21));
  return 0.32 * Math.sin(t * 1.7 + x * 0.06 + y * 0.04) + gust;
}

function site(m: TileMap): Site {
  let s = sites.get(m.id);
  if (s) return s;
  const { ground, water, buildings } = paintMap(m);
  const w = ground.width;
  const h = ground.height;
  const info = new Uint8Array(w * h * 4);
  const c = ground.getContext('2d')!;
  for (let y = 0; y < MH; y++)
    for (let x = 0; x < MW; x++) {
      const i = y * MW + x;
      const g = m.ground[i]!;
      if (g === 'water' || g === 'stair' || m.buildings.some((k) => x >= k.x && x < k.x + k.w && y >= k.y && y < k.y + k.h)) continue;
      const v = g === 'grass' || g === 'soil' ? 100 : g === 'dirt' ? 160 : 255;
      const top = y * TILE - m.height[i]! + HEAD;
      for (let j = Math.max(0, top); j < top + TILE; j++) for (let k = 0; k < TILE; k++) info[(j * w + x * TILE + k) * 4 + 3] = v;
    }
  // What lies flat, never moves and is not afloat may as well be part of the ground.
  for (const d of DECOR[m.id]) if (d.flat && !(isFlora(d.kind) && plant(d.kind, variantOf(d)).frames.length > 1)) {
    const [x, y] = [d.x * TILE, d.y * TILE];
    const z = heightAt(m, x, y - 1) - HEAD;
    if (isFlora(d.kind)) {
      const p = plant(d.kind, variantOf(d));
      c.drawImage(p.frames[0]!, Math.round(x) - p.ox, Math.round(y - z) - p.oy);
    } else drawObject(c, d.kind, x - 8, y - z);
  }
  sites.set(m.id, (s = { ground, buildings, info, water: shores(m, info, water, w, h) }));
  return s;
}
const variantOf = (d: { x: number; y: number; variant?: number }): number => d.variant ?? Math.floor(d.x * 7 + d.y * 13);
/** Writes the water into `info`: where it is, and how far each pixel of it is from land. */
function shores(m: TileMap, info: Uint8Array, mask: HTMLCanvasElement | null, w: number, h: number): Site['water'] {
  const box = { l: w, t: h, r: 0, b: 0 };
  let data: Uint8ClampedArray | null = null;
  if (mask) data = mask.getContext('2d')!.getImageData(0, 0, w, h).data;
  else if (!m.ground.includes('water')) return null;
  const near = new Uint16Array(w * h);
  for (let y = 0, i = 0; y < h; y++)
    for (let x = 0; x < w; x++, i++) {
      const on = data ? data[i * 4 + 3]! > 127 : y >= HEAD && m.ground[Math.floor((y - HEAD) / TILE) * MW + Math.floor(x / TILE)] === 'water';
      if (!on) continue;
      if (x < box.l) box.l = x;
      if (x > box.r) box.r = x;
      if (y < box.t) box.t = y;
      box.b = y;
      info[i * 4] = 255;
      info[i * 4 + 1] = y ? Math.min(255, info[i * 4 - w * 4]! ? info[i * 4 - w * 4 + 1]! + 1 : 0) : 255;
      near[i] = Math.min(765, (y ? near[i - w]! : 765) + 3, (x ? near[i - 1]! : 765) + 3, (x && y ? near[i - w - 1]! : 765) + 4, (y && x < w - 1 ? near[i - w + 1]! : 765) + 4);
    }
  if (box.r < box.l) return null;
  for (let y = h - 1, i = w * h - 1; y >= 0; y--)
    for (let x = w - 1; x >= 0; x--, i--) {
      if (!near[i]) continue;
      near[i] = Math.min(near[i]!, (y < h - 1 ? near[i + w]! : 765) + 3, (x < w - 1 ? near[i + 1]! : 765) + 3);
      info[i * 4 + 2] = Math.min(255, near[i]! / 3);
    }
  box.t -= HEAD;
  box.b -= HEAD;
  return box;
}

/** Where the flame is in a lamp's picture: the middle of its brightest yellow. */
function glassOf(img: HTMLCanvasElement): { x: number; y: number } {
  const { data } = img.getContext('2d')!.getImageData(0, 0, img.width, img.height);
  let [n, x, y] = [0, 0, 0];
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3]! < 200 || data[i]! < 238 || data[i + 1]! < 200 || data[i + 2]! > 225) continue;
    n++;
    x += (i >> 2) % img.width;
    y += Math.floor((i >> 2) / img.width);
  }
  return n ? { x: Math.round(x / n), y: Math.round(y / n) } : { x: 12, y: 33 };
}
/** The same house after dark: only the panes somebody is sitting behind. The shader knows the three brightest colours by heart. */
const PANE = ['#ffb449', '#ffd873', '#fff3b1'] as const;
const evening = new WeakMap<HTMLCanvasElement, HTMLCanvasElement>();
function litPanes(house: HTMLCanvasElement, wins: Win[]): HTMLCanvasElement {
  let e = evening.get(house);
  if (e) return e;
  const { canvas, ctx } = makeCanvas(house.width, house.height);
  const src = house.getContext('2d')!;
  for (const w of wins) {
    const r = rngFor('pane', w.x, w.y, house.width);
    const d = src.getImageData(w.x, w.y, w.w, w.h).data;
    let glass = 0;
    for (let i = 0; i < d.length; i += 4) if (d[i + 2]! >= d[i]!) glass++;
    const known = glass > w.w * w.h * 0.3;
    const curtain = r() < 0.45 ? 1 + Math.floor(w.w * 0.2) : 0;
    const guest = w.w >= 7 && w.h >= 10 && r() < 0.3 ? Math.floor(w.w * (0.3 + r() * 0.4)) : -9;
    for (let y = 0; y < w.h; y++)
      for (let x = 0; x < w.w; x++) {
        const i = (y * w.w + x) * 4;
        const bar = known ? d[i + 2]! < d[i]! : x === w.w >> 1 || y === Math.floor(w.h * 0.45);
        const far = Math.abs(x + 0.5 - w.w / 2) / w.w + Math.abs(y + 0.5 - w.h * 0.62) / w.h;
        const head = Math.abs(x - guest) < (y > w.h - 4 ? 3 : 2) && y > w.h - 8;
        const color = bar ? '#8a4a30' : head ? '#7c3c34' : x < curtain || x >= w.w - curtain ? (x + (y >> 2)) % 2 ? '#d87838' : '#e8944a' : far < 0.3 ? PANE[2] : far < 0.55 ? PANE[1] : PANE[0];
        px(ctx, color, w.x + x, w.y + y);
      }
  }
  evening.set(house, (e = canvas));
  return e;
}

export class World {
  readonly map: TileMap;
  private site: Site;
  /** After dark some windows have somebody behind them. */
  dusk = false;
  sun: Sun = { x: 0.4, y: 0.3, alpha: 0.5 };
  /** The hour and the weather. Set before `begin`. */
  air: Air = airAt(12);
  /** Who must not be lost behind a house, and who treads the grass down: feet on the flat map. */
  watch: Array<{ x: number; y: number }> = [];
  /** Fires that throw sparks, besides the torches on the walls. In drawn coordinates. */
  fires: Array<{ x: number; y: number }> = [];
  /** Seconds. The previews turn it by hand. */
  clock = (): number => performance.now() / 1000;
  private fixed: Fixed[] = [];
  private panes: Light[] = [];
  readonly torches: Light[] = [];
  private life: Life;
  private now = 0;
  private dt = 0;
  /** The top left corner of the picture as last drawn. */
  private cx = 0;
  private cy = 0;
  /** How far down the flame sits in a street lamp's picture. */
  private glass: number;
  private seen: Thing[] = [];
  private casting: Thing[] = [];
  readonly lamps: Light[];
  cam = { x: 0, y: 0 };
  constructor(readonly loc: LocId) {
    this.map = MAPS[loc];
    const m = this.map;
    const g = (this.site = site(m));
    for (const o of m.objects) {
      const y = (o.y + o.h) * TILE;
      const x = o.x * TILE;
      if (o.kind === 'tree') this.grow('oak', o.x * 3 + o.y, x + 8, y, false);
      else this.put(o.kind, x, y - this.lift(x + 8, y - 8), o.solid ? y : o.y * TILE, o.solid);
    }
    for (const d of DECOR[loc]) {
      const [x, y] = [d.x * TILE, d.y * TILE];
      if (isFlora(d.kind)) {
        if (!d.flat || plant(d.kind, variantOf(d)).frames.length > 1) this.grow(d.kind, variantOf(d), x, y, d.flat ?? false);
      } else if (!d.flat) {
        const z = y - this.lift(x, y - 1);
        this.put(d.kind, x - 8, z, y, true);
        if (!FIRES.includes(d.kind)) continue;
        const f = glassOf(objectSprite(d.kind));
        this.torches.push({ x: x - 12 + f.x, y: z - 68 + f.y, r: d.kind === 'brazier' ? 78 : 50, color: '#ff983c', glare: 0.6 });
      }
    }
    for (const { b, built } of g.buildings) this.stand(b, built);
    for (const w of m.walls) this.rail(w.x, w.y);
    this.fixed.sort((a, b) => a.y - b.y);
    const glass = glassOf(objectSprite('lamp'));
    this.glass = glass.y;
    this.lamps = m.objects.filter((o) => o.kind === 'lamp').map((o) => ({ x: o.x * TILE - 4 + glass.x, y: (o.y + 1) * TILE - 68 + glass.y - this.lift((o.x + 0.5) * TILE, (o.y + 0.5) * TILE), r: 100, color: '#ff9c3c', k: 1.05, glare: 0.6 }));
    this.life = new Life(this);
  }
  private add(f: Omit<Fixed, 'fade' | 'l' | 't' | 'r' | 'b'>, l: number, t: number, w: number, h: number): Fixed {
    const e: Fixed = { ...f, l, t, r: l + w, b: t + h, fade: 1 };
    this.fixed.push(e);
    return e;
  }
  /** `x`, `y`: left edge and ground line as drawn; `sort` on the flat map. */
  private put(kind: string, x: number, y: number, sort: number, casts: boolean): void {
    const img = objectSprite(kind);
    this.add({ y: sort, draw: (c) => drawObject(c, kind, x, y), cast: casts ? { img, x, y: y - 1, ox: 4, oy: 68, k: 0.8 } : undefined }, Math.round(x) - 4, Math.round(y) - 68, img.width, img.height);
  }
  private grow(kind: FloraKind, variant: number, x: number, y: number, flat: boolean): void {
    const p = plant(kind, variant);
    const rest = p.frames[p.frames.length >> 1]!;
    const l = Math.round(x) - p.ox;
    const t = Math.round(y - this.lift(x, y - 1)) - p.oy;
    const g: Grown = { p, img: rest, x, y, low: rest.height <= 40, kick: 0, since: 0 };
    this.add({
      y: flat ? -1000 + y : y,
      grown: p.frames.length > 1 ? g : undefined,
      draw: (c) => c.drawImage(g.img, l, t),
      cast: flat ? undefined : { img: rest, x: Math.round(x), y: t + p.oy - 1, ox: p.ox, oy: p.oy, k: rest.height > 48 ? 0.95 : 0.8 },
      hides: rest.height > 48 ? { x: l + 6, y: t, w: rest.width - 12, h: rest.height - 24 } : undefined,
    }, l, t, rest.width, rest.height);
  }
  private stand(b: Building, { canvas, fittings }: Built): void {
    const foot = (b.y + b.h) * TILE;
    const z = this.map.height[b.y * MW + b.x]!;
    const x = b.x * TILE;
    const y = foot - z - canvas.height;
    const lit = fittings.windows.filter((w) => ((w.x + x) * 7 + (w.y + y) * 13) % 10 < 4);
    const moving = fittings.moving.map((v) => ({ ...v, x: v.x + x, y: v.y + y }));
    // The light falls out of a window and down onto the street.
    for (const w of lit) this.panes.push({ x: w.x + x + w.w / 2, y: w.y + y + w.h + 1, r: 15 + w.w + w.h * 0.5, color: '#ff9a48', k: 0.62, glare: 0.22, still: true });
    this.torches.push(...moving.filter((v) => v.kind === 'torch').map((v) => ({ x: v.x, y: v.y - 3, r: 62, color: '#ff8c3c', glare: 0.8 })));
    this.add({
      y: foot,
      hides: { x, y, w: canvas.width, h: canvas.height },
      cast: { img: canvas, x, y: foot - z, ox: 0, oy: canvas.height, k: 0.42, lit: () => (this.dusk && lit.length ? litPanes(canvas, lit) : null) },
      draw: (c) => {
        c.drawImage(canvas, x, y);
        if (this.dusk && lit.length) c.drawImage(litPanes(canvas, lit), x, y);
        for (const v of moving) stir(c, v, this.now);
      },
      // Smoke and flags reach past the roof.
    }, x - 30, y - 40, canvas.width + 60, canvas.height + 40);
  }
  private rail(tx: number, ty: number): void {
    const m = this.map;
    const fort = m.id === 'e';
    const h = fort ? RAMPART : RAIL + 2;
    // A wall that runs up the screen shows its end, not its face.
    const side = !fort && m.walls.some((w) => w.x === tx && w.y === ty + 1);
    const { canvas, ctx } = makeCanvas(TILE, h);
    wallTop(ctx, m, tx, ty, side);
    const x = tx * TILE;
    const top = fort ? (ty + 1) * TILE - h : ty * TILE - m.height[ty * MW + tx]! - RAIL + 3;
    this.add({ y: ty * TILE + (fort ? TILE : 6), draw: (c) => c.drawImage(canvas, x, top), cast: fort ? { img: canvas, x, y: top + h, ox: 0, oy: h, k: 0.7 } : undefined }, x, top, TILE, h);
  }
  /** Height of the ground under a pair of feet. */
  lift = (x: number, y: number): number => heightAt(this.map, x, y);
  /** The same for what flies: it does not drop off an edge all at once. */
  float = (x: number, y: number): number => (this.lift(x, y - 14) + this.lift(x, y - 7) + this.lift(x, y) + this.lift(x, y + 7) + this.lift(x, y + 14)) / 5;
  /** From a point on the screen to the flat map. */
  under(sx: number, sy: number): { x: number; y: number } {
    const x = sx + this.cam.x;
    const y = sy + this.cam.y;
    let g = y;
    for (let i = 0; i < 4; i++) g = y + this.lift(x, g);
    return { x, y: g };
  }
  solid = (x: number, y: number): boolean => solidAt(this.map, x / TILE, y / TILE);
  /** Whether feet can stand here: a small box, so corners do not catch. */
  blocked(x: number, y: number): boolean {
    return this.solid(x - 5, y - 4) || this.solid(x + 5, y - 4) || this.solid(x - 5, y) || this.solid(x + 5, y);
  }
  look(x: number, y: number, k = 1, below = 0): void {
    const tx = Math.max(0, Math.min(MW * TILE - W, x - W / 2));
    const ty = Math.max(-HEAD, Math.min(MH * TILE - H + below, y - this.lift(x, y) - H / 2 + below));
    this.cam.x += (tx - this.cam.x) * k;
    this.cam.y += (ty - this.cam.y) * k;
  }
  inView(x: number, y: number, m = 0): boolean {
    return x > this.cx - m && x < this.cx + W + m && y > this.cy - m && y < this.cy + H + m;
  }
  /** Draws the scene and leaves the context translated to world coordinates. */
  begin(c: Ctx, things: Thing[], sx = 0, sy = 0): void {
    const t = this.clock();
    this.dt = clamp(t - this.now, 0, 0.1);
    this.now = t;
    const cx = (this.cx = Math.round(this.cam.x + sx));
    const cy = (this.cy = Math.round(this.cam.y + sy));
    this.life.update(t, this.dt);
    // What can be seen, back to front, and what throws its shadow in from the side.
    const { fixed, seen, casting } = this;
    const all = [...things, ...this.life.things].sort((a, b) => a.y - b.y);
    seen.length = casting.length = 0;
    for (let i = 0, j = 0; i < fixed.length || j < all.length; ) {
      if (i >= fixed.length || (j < all.length && all[j]!.y < fixed[i]!.y)) {
        const d = all[j++]!;
        seen.push(d);
        if (d.cast) casting.push(d);
        continue;
      }
      const f = fixed[i++]!;
      const here = f.l < cx + W && f.r > cx && f.t < cy + H && f.b > cy;
      if (f.cast && f.l < cx + W + 40 && f.r > cx - 110 && f.t < cy + H + 40 && f.b > cy - 110) {
        if (f.grown) this.bend(f.grown), (f.cast.img = f.grown.img);
        casting.push(f);
      } else if (here && f.grown) this.bend(f.grown);
      if (here) seen.push(f);
    }
    const g = gpu();
    const w = this.site.water;
    const wet = this.air.rain > 0;
    const shaded = this.shadows(casting, cx, cy);
    if (g) {
      g.enter(this.site);
      const mirrored = wet || (w && w.l < cx + W && w.r > cx && w.t < cy + H && w.b > cy) ? this.reflect(casting, cx, cy) : null;
      g.ground(c, cx, cy + HEAD, t % 3600, this.air, shaded, this.sun.alpha, mirrored);
      c.translate(-cx, -cy);
    } else {
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.fillStyle = '#17131f';
      c.fillRect(0, 0, W, H);
      c.translate(-cx, -cy);
      c.drawImage(this.site.ground, 0, -HEAD);
      this.glints(c, t);
      if (shaded) {
        c.globalAlpha = this.sun.alpha * 0.7;
        c.drawImage(shaded, cx, cy);
        c.globalAlpha = 1;
      }
    }
    if (wet) this.splashes(c, t);
    for (const f of seen) {
      const h = f.hides;
      if (!h) {
        f.draw(c);
        continue;
      }
      let behind = false;
      for (const p of this.watch) {
        const y = p.y - this.lift(p.x, p.y) - 8;
        if (p.y < f.y && p.x > h.x - 4 && p.x < h.x + h.w + 4 && y > h.y && y < h.y + h.h) behind = true;
      }
      const e = f as Fixed;
      e.fade += ((behind ? 0.42 : 1) - e.fade) * Math.min(1, this.dt * 9);
      if (e.fade < 0.97) c.globalAlpha = e.fade;
      f.draw(c);
      c.globalAlpha = 1;
    }
    this.life.over(c, t);
  }
  /** Which way a plant leans now: the wind, or whoever is walking through it. */
  private bend(g: Grown): void {
    const { frames } = g.p;
    let lean = wind(g.x, g.y, this.now) * (this.air.rain ? 1.3 : 1);
    if (g.low) {
      for (const w of this.watch) {
        const dx = w.x - g.x;
        if (dx > 12 || dx < -12 || Math.abs(w.y - g.y + 2) > 9) continue;
        g.kick = dx > 0 ? -1.2 : 1.2;
        g.since = this.now;
      }
      if (g.kick) {
        const a = this.now - g.since;
        lean = a > 1.4 ? lean : lean * Math.min(1, a) + g.kick * Math.exp(-a * 3) * Math.cos(a * 11);
        if (a > 1.4) g.kick = 0;
      }
    }
    const mid = frames.length >> 1;
    g.img = frames[mid + Math.round(clamp(lean, -1, 1) * mid)]!;
  }
  /** Every outline laid flat on one layer, so that two shadows together are no darker than one. */
  private shadows(things: Thing[], cx: number, cy: number): HTMLCanvasElement | null {
    const { sun } = this;
    if (sun.alpha <= 0) return null;
    shade = layer(shade);
    const s = shade.ctx;
    s.setTransform(1, 0, 0, 1, 0, 0);
    s.globalCompositeOperation = 'source-over';
    s.clearRect(0, 0, W, H);
    for (const { cast: k } of things) {
      if (!k) continue;
      let vx: number;
      let vy: number;
      if ('lamp' in sun) {
        const mid = k.x + (k.ox < 5 ? 8 : 0);
        const [dx, dy] = [mid - sun.lamp.x, k.y - sun.lamp.y];
        const d = Math.hypot(dx, dy) || 1;
        if (d > 170 || k.img.height > 100) continue;
        const far = Math.min(1.5, 0.45 + d / 110);
        vx = (dx / d) * far;
        vy = (dy / d) * far * 0.75;
      } else {
        vx = sun.x;
        vy = sun.y;
      }
      const q = k.k ?? 1;
      vx *= q;
      vy *= q;
      if (Math.abs(vy) < 0.12) vy = vy < 0 ? -0.12 : 0.12;
      s.setTransform(1, 0, -vx, -vy, Math.round(k.x - k.ox + k.oy * vx - cx), Math.round(k.y + k.oy * vy - cy));
      s.drawImage(k.img, 0, 0);
    }
    s.setTransform(1, 0, 0, 1, 0, 0);
    s.globalCompositeOperation = 'source-in';
    s.fillStyle = '#1c1238';
    s.fillRect(0, 0, W, H);
    return shade.canvas;
  }
  /** Everything upside down below its own feet: what water and wet stone show. */
  private reflect(things: Thing[], cx: number, cy: number): HTMLCanvasElement {
    mirror = layer(mirror);
    const s = mirror.ctx;
    s.setTransform(1, 0, 0, 1, 0, 0);
    s.clearRect(0, 0, W, H);
    for (const { cast: k } of things) {
      if (!k || k.y > cy + H || k.y + k.oy < cy) continue;
      s.setTransform(1, 0, 0, -1, Math.round(k.x - k.ox) - cx, Math.round(k.y + k.oy) - cy);
      s.drawImage(k.img, 0, 0);
      const e = k.lit?.();
      if (e) s.drawImage(e, 0, 0);
    }
    s.setTransform(1, 0, 0, 1, 0, 0);
    // A lamp leaves a long broken streak below itself.
    if (this.air.lamp > 0.5)
      for (const some of [this.lamps, this.torches, this.fires])
        for (const { x, y } of some) {
          const foot = this.footOf(x, y);
          const [X, Y] = [Math.round(x) - cx, 2 * foot - y - cy];
          if (X < -4 || X > W + 4 || foot - cy > H) continue;
          for (let i = -30; i < 22; i++) {
            const a = Math.abs(i);
            if (a < 9 || (i * 7 + X + cx) % 3) px(s, PANE[a < 6 ? 2 : a < 14 ? 1 : 0], X - (a < 8 ? 2 : 1), Y + i, a < 8 ? 4 : a < 18 ? 2 : 1, 1);
          }
        }
    return mirror.canvas;
  }
  /** The ground straight below a flame, as drawn. */
  private footOf(x: number, y: number): number {
    for (const l of this.lamps) if (l.x === x && l.y === y) return y + 68 - this.glass;
    return y + 34;
  }
  /** Light moving on the water, where there is no shader to do it. */
  private glints(c: Ctx, t: number): void {
    const { ground } = this.map;
    for (let i = 3; i < ground.length; i += 3) {
      if (ground[i] !== 'water') continue;
      const k = Math.sin(t * 1.3 + i * 2.1);
      if (k > 0.45) px(c, '#a8dcec', (i % MW) * TILE + ((i * 5) % 9) + k * 3, Math.floor(i / MW) * TILE + ((i * 7) % 13), 3 + k * 4, 1);
    }
  }
  /** Drops breaking on the ground: a spark, a crown, a ring. */
  private splashes(c: Ctx, t: number): void {
    const { info } = this.site;
    for (let i = 0; i < 70; i++) {
      const a = t * 2.6 + i * 0.37;
      const n = Math.floor(a);
      const x = this.cx + ((((i * 7919 + n * 104729) % W) + W) % W);
      const y = this.cy + ((((i * 6131 + n * 15485863) % H) + H) % H);
      const at = ((y + HEAD) * MW * TILE + x) * 4;
      if (!info[at + 3]) continue;
      const f = Math.floor((a - n) * 5);
      if (f === 0) px(c, '#e8f4ff', x, y - 1, 1, 2);
      else if (f === 1) px(c, '#c4dcf4', x - 1, y - 1), px(c, '#c4dcf4', x + 1, y - 1), px(c, '#e8f4ff', x, y);
      else if (f === 2) px(c, '#a0bce0', x - 2, y - 2), px(c, '#a0bce0', x + 2, y - 2), px(c, '#a0bce0', x - 1, y, 3, 1);
    }
  }
  /** Falling rain, in front of everything. */
  rain(c: Ctx): void {
    const t = this.now;
    c.setTransform(1, 0, 0, 1, 0, 0);
    // Two depths: near drops are long, bright and fast.
    for (let i = 0; i < 130; i++) {
      const near = i % 3 === 0;
      const v = near ? 420 : 300;
      const n = i * 0.618 + (t * v) / (H + 20);
      const y = (n % 1) * (H + 20) - 14;
      const x = ((((i * 97 + Math.floor(n) * 61 - y * 0.22 - this.cx * (near ? 1 : 0.8)) % W) + W) % W) | 0;
      const color = near ? 'rgba(214,230,255,0.75)' : 'rgba(150,176,222,0.5)';
      px(c, color, x, y, 1, near ? 5 : 3);
      px(c, color, x - 1, y + (near ? 5 : 3), 1, near ? 4 : 3);
    }
  }
  /** The hour and the lamps over all that has been drawn; then whatever glows by itself. `lights` in drawn coordinates. */
  light(c: Ctx, lights: Light[]): void {
    const { air, cx, cy, now } = this;
    const g = gpu();
    const list: Light[][] = [lights, this.life.lights, this.torches, this.dusk ? this.panes : []];
    if (g) {
      let n = 0;
      if (air.lamp > 0.01)
        for (const some of list)
          for (const l of some) {
            if (n >= MAX_LIGHTS || !this.inView(l.x, l.y, l.r)) continue;
            // Flames jump, a dozen times a second.
            const f = l.still ? 1 : 1 + 0.035 * Math.sin(Math.floor(now * 12) * 2.4 + l.x) + 0.03 * Math.sin(Math.floor(now * 12) * 0.9 + l.y);
            const k = rgb(l.color ?? FLAME);
            g.at.set([Math.round(l.x) - cx, Math.round(l.y) - cy, l.r * f, l.k ?? 1], n * 4);
            g.tint.set([k[0], k[1], k[2], l.glare ?? 0.5], n * 4);
            n++;
          }
      g.shine(c, cx, cy + HEAD, now % 3600, air, n);
    } else this.plainLight(c, list);
    c.translate(-cx, -cy);
    this.life.shine(c, now);
    c.setTransform(1, 0, 0, 1, 0, 0);
  }
  /** The same idea without a shader: the colour of the hour, with holes in it, laid over the picture. Hard steps instead of a gradient. */
  private plainLight(c: Ctx, list: Light[][]): void {
    const { air, cx, cy } = this;
    veil = layer(veil);
    const v = veil.ctx;
    const [r, g, b] = air.mul.map((k) => Math.round(Math.min(1, k + 0.03) * 255));
    v.globalCompositeOperation = 'source-over';
    v.fillStyle = `rgb(${r},${g},${b})`;
    v.fillRect(0, 0, W, H);
    v.globalCompositeOperation = 'lighter';
    if (air.lamp > 0.01)
      for (const [f, a] of [[1, 0.18], [0.74, 0.24], [0.46, 0.4]] as const)
        for (const some of list)
          for (const l of some) {
            if (!this.inView(l.x, l.y, l.r)) continue;
            v.globalAlpha = a * air.lamp * (l.k ?? 1);
            v.fillStyle = l.color ?? FLAME;
            v.beginPath();
            v.ellipse(Math.round(l.x - cx), Math.round(l.y - cy), l.r * f, l.r * f * 0.82, 0, 0, 7);
            v.fill();
          }
    v.globalAlpha = 1;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.globalCompositeOperation = 'multiply';
    c.drawImage(veil.canvas, 0, 0);
    c.globalCompositeOperation = 'source-over';
  }
}

/** A small picture from rows of letters. */
function stamp(rows: string[], pal: Record<string, string>, flip = false): HTMLCanvasElement {
  const w = rows[0]!.length;
  const { canvas, ctx } = makeCanvas(w, rows.length);
  rows.forEach((row, y) => [...row].forEach((k, x) => pal[k] && px(ctx, pal[k], flip ? w - 1 - x : x, y)));
  return canvas;
}
const BIRD = {
  stand: ['......hh..', '.....hehb.', '.....nnh..', '..wwwnnn..', 'twwwwwcc..', '.ttwwccc..', '....ccc...', '....l.l...'],
  peck: ['..........', '..........', '....ww....', '..wwwwnn..', 'twwwwwnnh.', '.ttwwccheh', '....ccc..b', '....l.l...'],
  up: ['....ww......', '....www.....', '.....www.hh.', '.t...wwwnehb', 'ttttnnnnnnh.', '..ttcccccn..', '....cccc....'],
  down: ['............', '.........hh.', '.t......nehb', 'ttttnnnnnnh.', '..twwwwwcn..', '....wwwwc...', '...www......', '...w........'],
};
const COATS = {
  pigeon: { h: '#5a6a94', e: '#f8a048', b: '#e8b888', n: '#4c9a88', w: '#9aa4c0', c: '#7484a8', t: '#3e4468', l: '#d8685c' },
  sparrow: { h: '#a4602c', e: '#2a1820', b: '#4c3038', n: '#c47c3c', w: '#8c4c28', c: '#f0d4a0', t: '#5c3024', l: '#c47c50' },
  gull: { h: '#fffaea', e: '#2a2440', b: '#f2a63c', n: '#fffaea', w: '#a8bcd4', c: '#e8ecf0', t: '#3a3c58', l: '#f2a63c' },
  crow: { h: '#3a3458', e: '#fcdc6c', b: '#1c1a30', n: '#4a4470', w: '#2e2a4c', c: '#241f3c', t: '#1c1a30', l: '#1c1a30' },
} as const;
type Coat = keyof typeof COATS;
type Pose = keyof typeof BIRD;
const birdPics = new Map<string, HTMLCanvasElement>();
function birdPic(coat: Coat, pose: Pose, left: boolean): HTMLCanvasElement {
  const key = coat + pose + left;
  let p = birdPics.get(key);
  if (!p) {
    const bare = stamp(BIRD[pose], COATS[coat], left);
    birdPics.set(key, (p = sprite(bare.width + 2, bare.height + 2, (c) => c.drawImage(bare, 1, 1))));
  }
  return p;
}
interface Bird { coat: Coat; home: number; x: number; y: number; z: number; vx: number; vy: number; vz: number; left: boolean; peck: number; wait: number; mode: 'ground' | 'startled' | 'flying' | 'gone' | 'landing'; thing: Thing }

const WINGS = {
  open: ['da.ad', 'aabaa', '.aba.', '.d.d.'],
  half: ['.a.a.', '.aba.', '.dbd.', '.....'],
  shut: ['..a..', '..a..', '..b..', '.....'],
};
const FLIERS = [['#f2bc3c', '#fff4b4', '#6e3a1c'], ['#e8544a', '#fcac68', '#541430'], ['#8cc0f0', '#e8f8ff', '#2a3c8c'], ['#fff6dc', '#ffffff', '#968c9c'], ['#e294ca', '#fde4f2', '#6e3468']].map(([a, , d]) => (['open', 'half', 'shut', 'half'] as const).map((k) => [k, { a: a!, d: d!, b: '#3a2030' }] as const));
let flierPics: HTMLCanvasElement[][] | null = null;

/** Loose things in the air. `kind` says how they fall. */
interface Mote { on: boolean; kind: 'leaf' | 'ember' | 'dust' | 'grass'; x: number; y: number; floor: number; vx: number; vy: number; left: number; seed: number; ramp: Ramp }
const LEAVES: Partial<Record<FloraKind, readonly [Ramp, number]>> = { oak: [R.leaf, 1], maple: [R.autumn, 2.4], blossom: [R.blossom, 3.4], willow: [R.leaf, 1.2] };

/** What moves in a place besides people. None of it matters, and none of it is remembered. */
class Life {
  /** Birds, sorted in with everything else. */
  things: Thing[] = [];
  /** Fireflies light the grass a little. */
  lights: Light[] = [];
  private birds: Bird[] = [];
  private motes: Mote[] = Array.from({ length: 96 }, (_, i) => ({ on: false, kind: 'leaf', x: 0, y: 0, floor: 0, vx: 0, vy: 0, left: 0, seed: i * 1.7, ramp: R.leaf }));
  private crowns: Array<{ x: number; y: number; w: number; ramp: Ramp; rate: number }> = [];
  /** Where butterflies and fireflies keep to. */
  private green: Array<{ x: number; y: number }> = [];
  private roosts: Array<{ x: number; y: number }> = [];
  private r;
  private tread = 0;
  private last = { x: 0, y: 0 };
  constructor(private w: World) {
    const m = w.map;
    const r = (this.r = rngFor('life', m.id));
    const beds: Array<{ x: number; y: number }> = [];
    for (const o of m.objects) if (o.kind === 'tree') this.crown('oak', o.x * TILE + 8, (o.y + 1) * TILE);
    for (const d of DECOR[m.id]) {
      if (!isFlora(d.kind)) continue;
      this.crown(d.kind, d.x * TILE, d.y * TILE);
      if (/flower|rose|lavender|clover|blossom|sun|cabbage|tallgrass/.test(d.kind)) beds.push({ x: d.x * TILE, y: d.y * TILE - w.lift(d.x * TILE, d.y * TILE - 1) });
    }
    const open: Array<{ x: number; y: number }> = [];
    for (let y = 2; y < MH - 1; y++)
      for (let x = 1; x < MW - 1; x++) {
        const g = m.ground[y * MW + x]!;
        const at = { x: (x + 0.5) * TILE, y: (y + 0.7) * TILE };
        if (g === 'grass') beds.push({ x: at.x, y: at.y - w.lift(at.x, at.y) });
        if (!m.solid[y * MW + x] && !m.solid[y * MW + x + 1] && g !== 'stair' && g !== 'rail' && Math.hypot(at.x - m.anchors.entry!.x * TILE, at.y - m.anchors.entry!.y * TILE) > 60) open.push(at);
      }
    const pick = <T>(from: T[], n: number): T[] => Array.from({ length: Math.min(n, from.length) }, () => from.splice(Math.floor(r() * from.length), 1)[0]!);
    this.green = pick(beds, 18);
    this.roosts = pick(open, 5);
    const coats: Record<LocId, Coat[]> = { a: ['pigeon', 'sparrow'], b: ['sparrow', 'pigeon'], c: ['pigeon', 'pigeon'], d: ['gull', 'sparrow'], e: ['crow', 'sparrow'] };
    this.roosts.forEach((p, home) => {
      const coat = coats[m.id][home % 2]!;
      for (let i = coat === 'gull' || coat === 'crow' ? 2 : 3 + Math.floor(r() * 3); i > 0; i--) this.birds.push(this.hatch(coat, home, p.x + (r() - 0.5) * 44, p.y + (r() - 0.5) * 22));
    });
    for (let i = 0; i < 8; i++) this.lights.push({ x: -999, y: 0, r: 0, color: '#c8f05c', k: 0, glare: 0.5, still: true });
  }
  private crown(kind: FloraKind, x: number, y: number): void {
    const s = LEAVES[kind];
    if (!s) return;
    const p = plant(kind, 0);
    if (p.oy > 30) this.crowns.push({ x, y: y - this.w.lift(x, y - 1), w: p.ox * 0.8, ramp: s[0], rate: s[1] });
  }
  private hatch(coat: Coat, home: number, x: number, y: number): Bird {
    const b: Bird = { coat, home, x, y, z: 0, vx: 0, vy: 0, vz: 0, left: this.r() < 0.5, peck: 0, wait: this.r() * 2, mode: 'ground', thing: { y, draw: (c) => this.drawBird(c, b) } };
    return b;
  }
  private emit(kind: Mote['kind'], x: number, y: number, vx: number, vy: number, left: number, floor: number, ramp: Ramp): void {
    for (const m of this.motes) {
      if (m.on) continue;
      m.on = true;
      m.kind = kind;
      m.x = x;
      m.y = y;
      m.vx = vx;
      m.vy = vy;
      m.left = left;
      m.floor = floor;
      m.ramp = ramp;
      return;
    }
  }
  update(t: number, dt: number): void {
    const { w, r } = this;
    const { air } = w;
    const day = air.lamp < 0.6 && !air.rain;
    this.things.length = 0;
    for (const b of this.birds) this.fly(b, dt, day);
    // Leaves and petals come down on the gusts.
    for (const k of this.crowns) {
      if (!w.inView(k.x, k.y - 40, 50)) continue;
      const gust = Math.max(0, wind(k.x, k.y, t));
      if (r() < dt * k.rate * (0.12 + gust * 0.9)) this.emit('leaf', k.x + (r() - 0.5) * 2 * k.w, k.y - 34 - r() * 34, 8 + r() * 10, 9 + r() * 8, 9, k.y - 6 + r() * 16, k.ramp);
    }
    if (air.lamp > 0.3) for (const some of [w.fires, w.torches]) for (const f of some) if (w.inView(f.x, f.y) && r() < dt * 5) this.emit('ember', f.x + (r() - 0.5) * 6, f.y - 4, (r() - 0.3) * 12, -16 - r() * 18, 0.8 + r() * 1.1, 1e9, R.gold);
    // Something always comes off the ground under a pair of feet.
    const me = w.watch[0];
    if (me) {
      const d = Math.hypot(me.x - this.last.x, me.y - this.last.y);
      this.last.x = me.x;
      this.last.y = me.y;
      this.tread += d < 20 ? d : 0;
      if (this.tread > 15) {
        this.tread = 0;
        const g = w.map.ground[Math.floor(me.y / TILE) * MW + Math.floor(me.x / TILE)];
        const y = me.y - w.lift(me.x, me.y);
        if (g === 'grass') for (let i = 0; i < 2; i++) this.emit('grass', me.x + (r() - 0.5) * 8, y - 1, (r() - 0.5) * 30, -22 - r() * 14, 0.5, y + 1, R.grass);
        else if (!air.rain && (g === 'dirt' || g === 'soil' || g === 'cobble')) for (let i = 0; i < 2; i++) this.emit('dust', me.x + (r() - 0.5) * 8, y - 1, (r() - 0.5) * 12, -5 - r() * 5, 0.5, y + 1, g === 'cobble' ? R.sand : R.dirt);
      }
    }
    for (const m of this.motes) {
      if (!m.on) continue;
      m.left -= dt;
      if (m.left <= 0) {
        m.on = false;
        continue;
      }
      if (m.kind === 'leaf') {
        if (m.y >= m.floor) continue;
        m.x += (m.vx * (0.4 + Math.max(0, wind(m.x, m.y, t)) * 2.4) + Math.sin(t * 3 + m.seed) * 14) * dt;
        m.y += m.vy * (1 + Math.sin(t * 3 + m.seed + 1.2) * 0.55) * dt;
        if (m.y >= m.floor) m.left = 2.5;
      } else {
        m.x += (m.vx + (m.kind === 'ember' ? Math.sin(t * 6 + m.seed) * 12 : 0)) * dt;
        m.y = Math.min(m.floor, m.y + m.vy * dt);
        if (m.kind === 'grass') m.vy += 130 * dt;
      }
    }
    // Fireflies, once the sun has gone.
    const flies = !air.rain && air.lamp > 0.7 && this.green.length > 0;
    this.lights.forEach((l, i) => {
      const k = flies ? this.pulse(i, t) : 0;
      const p = this.green[i % Math.max(1, this.green.length)];
      l.k = k * 0.55;
      l.r = k > 0 ? 16 : 0;
      if (p) [l.x, l.y] = this.wander(p, i, t);
    });
  }
  private pulse(i: number, t: number): number {
    return clamp(Math.sin(t * (0.9 + (i % 5) * 0.13) + i * 2.3) * 1.6 - 0.3, 0, 1);
  }
  private wander(p: { x: number; y: number }, i: number, t: number): [number, number] {
    return [p.x + Math.sin(t * 0.37 + i * 1.9) * 26 + Math.sin(t * 0.9 + i) * 7, p.y - 14 + Math.sin(t * 0.53 + i * 2.7) * 13];
  }
  private fly(b: Bird, dt: number, day: boolean): void {
    const { w, r } = this;
    if (b.mode === 'gone') {
      b.wait -= dt;
      const h = this.roosts[b.home]!;
      const near = w.watch.some((p) => Math.hypot(p.x - h.x, p.y - h.y) < 90);
      if (b.wait > 0 || !day || near) return;
      // Back down out of the sky, to a new place near the old one.
      b.mode = 'landing';
      b.x = h.x + (r() - 0.5) * 48;
      b.y = h.y + (r() - 0.5) * 24;
      b.z = 150;
      b.left = r() < 0.5;
      b.vx = b.left ? -46 : 46;
      b.x -= (b.vx * b.z) / 62;
    }
    b.wait -= dt;
    if (b.mode === 'ground') {
      if (!day || w.watch.some((p) => Math.abs(p.x - b.x) < 40 && Math.abs(p.y - b.y) < 32)) {
        b.mode = 'startled';
        b.wait = r() * 0.22;
        const from = w.watch[0];
        b.left = from ? from.x > b.x : r() < 0.5;
      } else if (b.wait <= 0) {
        b.wait = 0.25 + r() * 1.3;
        if (b.peck) b.peck = 0;
        else if (r() < 0.55) b.peck = 1;
        else {
          // A hop.
          const nx = b.x + (r() - 0.5) * 12;
          const ny = b.y + (r() - 0.5) * 6;
          b.left = nx < b.x;
          if (!w.solid(nx, ny)) [b.x, b.y] = [nx, ny];
        }
      }
    } else if (b.mode === 'startled') {
      if (b.wait <= 0) {
        b.mode = 'flying';
        b.vx = (b.left ? -1 : 1) * (55 + r() * 40);
        b.vy = -10 - r() * 26;
        b.vz = 52 + r() * 26;
      }
    } else if (b.mode === 'flying') {
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.z += b.vz * dt;
      if (b.z > 210) {
        b.mode = 'gone';
        b.wait = 7 + r() * 9;
        return;
      }
    } else {
      b.x += b.vx * dt;
      b.z = Math.max(0, b.z - 62 * dt);
      if (!b.z) b.mode = 'ground';
    }
    if (!w.inView(b.x, b.y - b.z, 30) && !w.inView(b.x, b.y, 12)) return;
    // In the air it is in front of everything.
    b.thing.y = b.z > 12 ? b.y + 900 : b.y;
    this.things.push(b.thing);
  }
  private drawBird(c: Ctx, b: Bird): void {
    const g = b.y - this.w.lift(b.x, b.y);
    if (b.z < 90) {
      c.fillStyle = 'rgba(42,20,72,0.34)';
      c.fillRect(Math.round(b.x) - 3, Math.round(g) - 1, 7, 2);
    }
    const up = b.mode === 'flying' || b.mode === 'landing';
    const pose: Pose = up ? (b.mode === 'landing' && b.z > 26 ? 'up' : Math.floor(this.w.clock() * 14 + b.x * 0.01) % 2 ? 'up' : 'down') : b.peck && Math.floor(this.w.clock() * 5 + b.home) % 3 ? 'peck' : 'stand';
    const p = birdPic(b.coat, pose, b.left);
    c.drawImage(p, Math.round(b.x) - (p.width >> 1), Math.round(g - b.z) - p.height + 2);
  }
  /** In front of everybody, before the light: butterflies, leaves, dust in the sun. */
  over(c: Ctx, t: number): void {
    const { w } = this;
    const { air } = w;
    for (const m of this.motes) {
      if (!m.on || m.kind === 'ember') continue;
      const [x, y] = [Math.round(m.x), Math.round(m.y)];
      if (m.kind === 'leaf') {
        // It turns over as it falls: broad, edge on, broad again. On the ground it lies flat, then is gone.
        const f = m.y >= m.floor ? 1 : Math.floor(t * 5 + m.seed) % 4;
        if (m.y >= m.floor && m.left < 0.5 && Math.floor(m.left * 12) % 2) continue;
        px(c, m.ramp[4]!, x, y, f === 2 ? 1 : 3, 1);
        px(c, m.ramp[f === 1 ? 2 : 3]!, f === 0 ? x + 1 : x - 1 + (f === 2 ? 1 : 0), y + 1, 2, 1);
        if (f === 3) px(c, m.ramp[5]!, x + 2, y - 1);
      } else px(c, m.ramp[m.left > 0.25 ? 4 : 3]!, x, y, m.kind === 'dust' && m.left > 0.25 ? 2 : 1, 1);
    }
    if (air.rain || air.lamp > 0.6) return;
    flierPics ??= FLIERS.map((k) => k.map(([pose, pal]) => stamp(WINGS[pose], pal)));
    this.green.forEach((p, i) => {
      if (i % 2 || !w.inView(p.x, p.y, 30)) return;
      // From flower to flower, with a rest on each.
      const rest = Math.sin(t * 0.31 + i * 2.1) > 0.55;
      const s = rest ? Math.floor((t * 0.31 + i * 2.1) / 6.2832) * 7 : t;
      const x = p.x + Math.sin(s * 0.7 + i) * 22 + Math.sin(s * 2.3 + i * 3) * 6;
      const y = p.y - 13 + Math.sin(s * 0.9 + i * 1.7) * 9 + (rest ? 0 : Math.sin(t * 9 + i) * 2);
      const pic = flierPics![i % flierPics!.length]!;
      c.drawImage(pic[Math.floor(t * (rest ? 2 : 13) + i) % 4]!, Math.round(x) - 2, Math.round(y) - 2);
    });
    // Dust and pollen, seen only where the sun picks it out.
    for (let i = 0; i < 22; i++) {
      const x = this.wrap(i * 173.3 + t * (4 + (i % 4) * 2) + Math.sin(t * 0.6 + i) * 9, w.cam.x, W);
      const y = this.wrap(i * 97.7 - t * (1.5 + (i % 3)) + Math.sin(t * 0.8 + i * 2) * 6, w.cam.y, H);
      const k = Math.sin(t * 1.3 + i * 1.9);
      if (k > 0.2) px(c, k > 0.75 ? '#fffbe0' : '#fbdc88', x, y);
    }
  }
  /** World-fixed specks that come in again on the other side. */
  private wrap(v: number, from: number, size: number): number {
    return from + ((((v - from) % size) + size) % size);
  }
  /** After the light: what makes its own. */
  shine(c: Ctx, t: number): void {
    for (const m of this.motes) {
      if (!m.on || m.kind !== 'ember') continue;
      px(c, m.left > 0.9 ? '#fff4b4' : m.left > 0.45 ? '#f2a63c' : '#c0542a', m.x, m.y, 1, m.left > 0.9 ? 2 : 1);
    }
    const { air } = this.w;
    if (air.rain || air.lamp <= 0.7) return;
    this.green.forEach((p, i) => {
      const k = this.pulse(i, t);
      if (!k) return;
      const [x, y] = this.wander(p, i, t);
      if (!this.w.inView(x, y)) return;
      if (k > 0.6) px(c, '#9ad03c', x - 1, y, 3, 1), px(c, '#9ad03c', x, y - 1, 1, 3);
      px(c, k > 0.6 ? '#fbffc8' : '#b8e052', x, y);
    });
  }
}

/** Puffs of smoke at five sizes, each coming apart in four steps. */
const puffs = new Map<string, HTMLCanvasElement[]>();
const HOLES = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
function puff(color: string): HTMLCanvasElement[] {
  let p = puffs.get(color);
  if (p) return p;
  p = [];
  for (let size = 0; size < 5; size++)
    for (let gone = 0; gone < 4; gone++) {
      const { canvas, ctx } = makeCanvas(20, 18);
      const s = 2 + size;
      for (const [x, y, k] of [[0, 0, 1], [s * 0.8, 1, 0.75], [-s * 0.8, 1.5, 0.65]] as const) {
        blob(ctx, '#9a90b8', 10 + x, 9 + y + 1, s * k, s * k * 0.85);
        blob(ctx, color, 10 + x - 0.5, 9 + y, s * k - 0.5, s * k * 0.75);
        if (s > 2) blob(ctx, tone(color, 0.6), 10 + x - 1, 8 + y - s * 0.2, s * k * 0.55, s * k * 0.4);
      }
      for (let y = 0; y < 18; y++) for (let x = 0; x < 20; x++) if (HOLES[(y % 4) * 4 + (x % 4)]! < gone * 4 + (size > 2 ? 2 : 0)) ctx.clearRect(x, y, 1, 1);
      p.push(canvas);
    }
  puffs.set(color, p);
  return p;
}
const cloths = new Map<string, readonly [string, string, string]>();

function stir(c: Ctx, m: Moving, t: number): void {
  if (m.kind === 'flag') {
    let k = cloths.get(m.color);
    if (!k) cloths.set(m.color, (k = [tone(m.color, 0.34), m.color, tone(m.color, -0.34)]));
    px(c, '#43201c', m.x - 1, m.y - 1, 2, 22);
    px(c, '#d49044', m.x - 1, m.y, 1, 20);
    px(c, '#fcdc6c', m.x - 1, m.y - 2, 2, 2);
    const { phase, blow } = flutter(t, m.x);
    for (let i = 0; i < 16; i++) {
      const a = phase - i * 0.6;
      const y = m.y + 1 + Math.round(Math.sin(a) * (i / 8) + (i * i * (1 - blow)) / 60);
      const s = Math.cos(a);
      px(c, k[s > 0.45 ? 0 : s < -0.4 ? 2 : 1], m.x + 1 + i, y, 1, 9);
      px(c, k[2], m.x + 1 + i, y + 8, 1, 1);
    }
  } else if (m.kind === 'smoke') {
    const p = puff(m.color);
    c.globalAlpha = 0.72;
    for (let i = 0; i < 6; i++) {
      const k = (t * 0.17 + i / 6 + m.x * 0.013) % 1;
      const x = m.x + k * k * 26 + Math.sin(k * 6 + m.x + t * 0.4) * 2;
      c.drawImage(p[Math.min(4, Math.floor(k * 5.5)) * 4 + clamp(Math.floor((k - 0.35) * 6), 0, 3)]!, Math.round(x) - 10, Math.round(m.y - k * 36) - 9);
    }
    c.globalAlpha = 1;
  } else if (m.kind === 'torch') {
    const f = Math.floor(t * 9 + m.x) % 3;
    px(c, '#2e2c46', m.x - 1, m.y, 3, 9);
    px(c, '#66687c', m.x - 1, m.y, 1, 8);
    px(c, '#2e2c46', m.x - 3, m.y - 1, 7, 2);
    px(c, '#c42e38', m.x - 2, m.y - 5, 5, 5);
    px(c, '#ee7c44', m.x - 2 + (f === 1 ? 1 : 0), m.y - 7, 4, 6);
    px(c, '#f2bc3c', m.x - 1, m.y - 7 - f, 3, 6 + f);
    px(c, '#fff4b4', m.x, m.y - 5, 1, 4);
    if (f) px(c, '#ee7c44', m.x + (f === 1 ? 2 : -1), m.y - 9 - f, 1, 2);
  } else if (Math.floor(t * 1.5) % 2) px(c, m.color, m.x - 1, m.y - 1, 3, 3);
}

export function shadow(c: Ctx, x: number, y: number, r = 7): void {
  c.fillStyle = 'rgba(42,18,70,0.36)';
  c.fillRect(Math.round(x - r), Math.round(y) - 2, r * 2, 3);
  c.fillRect(Math.round(x - r) + 2, Math.round(y) - 3, r * 2 - 4, 5);
}
export const castOf = (who: string, dir: Dir, frame: 0 | 1 | 2, x: number, y: number): Thing['cast'] => ({ img: person(who, dir, frame), x, y, ox: PW / 2, oy: PH - 1 });
/** Someone, or a small knot of people, standing at a point. */
export function peopleThings(look: string, x: number, y: number, dir: Dir, t: number, z = 0): Thing[] {
  const m = membersOf(look);
  const off = m.length === 1 ? [[0, 0]] : m.length === 2 ? [[-9, 0], [9, 2]] : [[-15, 1], [0, -7], [14, 3]];
  return m.map((who, i) => {
    const [ox, oy] = off[i]! as [number, number];
    // Nobody stands perfectly still, and nobody moves in time with anybody else.
    const breath = Math.sin(t * 1.7 + i * 2 + x) > 0.86 ? 1 : 0;
    return { y: y + oy, cast: castOf(who, dir, 0, x + ox, y + oy - z), draw: (c) => { shadow(c, x + ox, y + oy - z); drawPerson(c, who, dir, 0, x + ox, y + oy - z - breath); } };
  });
}
export { dirOf };
