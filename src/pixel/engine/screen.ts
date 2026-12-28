/**
 * The low-resolution screen, scaled up by whole device pixels. Nothing is ever smaller than 480x270; a window of
 * another shape shows more of the city instead of bars, up to the size of a map. W and H change with the window.
 * On a phone it is made as large as it goes, whole pixels or not; held upright, there is a deck for the thumbs below it.
 */
import { onTouching, touching } from './touch';

export const BASE_W = 480;
export const BASE_H = 270;
export let W = BASE_W;
export let H = BASE_H;
const MAX_W = 704;
const MAX_H = 512;
/** The picture for a window of so many device pixels: its size, and how many device pixels make one of its own. `large`: reading matters more than whole pixels, which are too fine to be missed on a phone. */
export function shape(dw: number, dh: number, large = false): { w: number; h: number; scale: number } {
  const raw = Math.min(dw / BASE_W, dh / BASE_H);
  // Whole pixels, unless the window would then want more than a map has to show: filling it matters more.
  const scale = Math.max(raw >= 1 && !large ? Math.floor(raw) : raw, Math.min(raw, Math.max(dw / MAX_W, dh / MAX_H)));
  // Even, and rounded up: the window cuts off less than one pixel at each edge and never shows a gap.
  const fill = (d: number, least: number, most: number): number => Math.max(least, Math.min(most, Math.ceil(d / scale / 2 - 1e-6) * 2));
  return { w: fill(dw, BASE_W, MAX_W), h: fill(dh, BASE_H, MAX_H), scale };
}

/** The least height of the deck, in page pixels: room for three rows of a thumb's reach. */
export const DECK = 196;
/** How much of a window goes to the deck, before the picture takes what it needs of the rest. */
export const deckFor = (w: number, h: number): number => (touching() && h > w ? DECK : 0);

export type Ctx = CanvasRenderingContext2D;

export function makeCanvas(w: number, h: number): { canvas: HTMLCanvasElement; ctx: Ctx } {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: false })!;
  ctx.imageSmoothingEnabled = false;
  return { canvas, ctx };
}

export class Screen {
  /** What is shown: as fine as the window, but drawn on in game pixels. Menus and writing go straight here. */
  readonly ctx: Ctx;
  /** The world is composed on this one, W by H, and laid over the other by `show`. */
  readonly low: Ctx;
  private k = 1;
  /** Height of the deck under the picture, in page pixels; none when the picture fills the window. */
  deck = 0;
  /** Told whenever the picture or the deck has another size. */
  onFit: () => void = () => {};
  constructor(readonly canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext('2d', { alpha: false })!;
    this.low = document.createElement('canvas').getContext('2d', { alpha: false })!;
    this.fit();
    addEventListener('resize', () => this.fit());
    onTouching(() => this.fit());
  }
  private fit(): void {
    const dpr = devicePixelRatio || 1;
    const least = deckFor(innerWidth, innerHeight);
    const { w, h, scale } = shape(innerWidth * dpr, (innerHeight - least) * dpr, touching());
    // A whole number of fine pixels to a game pixel, so that edges stay sharp; the page makes up any difference.
    const k = Math.max(1, Math.ceil(scale - 1e-6));
    if (this.low.canvas.width !== w || this.low.canvas.height !== h || this.k !== k) {
      this.k = k;
      this.low.canvas.width = W = w;
      this.low.canvas.height = H = h;
      this.canvas.width = w * k;
      this.canvas.height = h * k;
      this.ctx.imageSmoothingEnabled = this.low.imageSmoothingEnabled = false;
    }
    this.canvas.style.imageRendering = k === scale ? '' : 'auto';
    this.canvas.style.width = `${(W * scale) / dpr}px`;
    this.canvas.style.height = `${(H * scale) / dpr}px`;
    this.deck = least ? Math.max(least, Math.floor(innerHeight - (H * scale) / dpr)) : 0;
    document.body.classList.toggle('upright', this.deck > 0);
    this.onFit();
  }
  /** Back to game pixels, for a new frame. */
  reset(): void {
    this.ctx.setTransform(this.k, 0, 0, this.k, 0, 0);
    this.low.setTransform(1, 0, 0, 1, 0, 0);
  }
  /** Lays the finished world over the whole screen. */
  show(): void {
    this.low.setTransform(1, 0, 0, 1, 0, 0);
    this.ctx.drawImage(this.low.canvas, 0, 0);
  }
  toScreen(x: number, y: number): { x: number; y: number } {
    const r = this.canvas.getBoundingClientRect();
    return { x: ((x - r.left) / r.width) * W, y: ((y - r.top) / r.height) * H };
  }
}
