/** The things left on the paving after a night, 24 by 24. */
import { R } from './palette';
import { blob, px, sprite } from './paint';
import type { Ctx } from '../engine/screen';

const I = R.iron;
const G = R.gold;
const W = R.wood;
const DRAW: Record<string, (c: Ctx) => void> = {
  'long-seal': (c) => {
    for (let k = 0; k < 15; k++) { px(c, W[3], 5 + k, 18 - k, 2, 2); px(c, W[5], 5 + k, 18 - k, 1, 1); }
    px(c, R.red[2], 2, 16, 6, 6); px(c, R.red[4], 2, 16, 6, 2); px(c, R.red[3], 2, 18, 2, 4);
    px(c, G[3], 19, 3, 3, 3); px(c, G[5], 19, 3, 1, 1);
  },
  'heavy-seal': (c) => {
    px(c, W[3], 10, 2, 4, 8); px(c, W[5], 10, 2, 1, 8); blob(c, W[4], 12, 3, 3, 2);
    px(c, I[2], 5, 10, 14, 7); px(c, I[4], 5, 10, 14, 2); px(c, I[5], 5, 10, 5, 1); px(c, I[1], 16, 12, 3, 5);
    px(c, R.red[2], 4, 17, 16, 4); px(c, R.red[4], 4, 17, 16, 1);
  },
  'quick-step': (c) => {
    for (const [x, y] of [[2, 3], [11, 13]] as const) { px(c, R.blue[2], x, y, 5, 6); px(c, R.blue[2], x, y + 4, 11, 4); px(c, R.blue[4], x, y, 5, 1); px(c, R.blue[3], x, y + 4, 9, 1); px(c, '#fff4dc', x, y + 8, 11, 1); px(c, G[4], x + 5, y + 5, 2, 1); }
  },
  coat: (c) => {
    for (let k = 0; k < 16; k++) { const w = 5 + Math.floor(k / 3); px(c, R.blue[1], 12 - w, 5 + k, w * 2, 1); px(c, R.blue[2], 12 - w, 5 + k, 3, 1); }
    px(c, R.blue[1], 3, 7, 4, 9); px(c, R.blue[1], 17, 7, 4, 9); px(c, R.blue[3], 3, 7, 1, 9);
    px(c, R.red[3], 9, 3, 6, 3); px(c, R.blue[0], 12, 6, 1, 15);
    for (const y of [9, 13, 17]) px(c, G[4], 13, y, 2, 2);
  },
  oil: (c) => {
    px(c, W[4], 10, 2, 4, 3); px(c, '#fff4dc', 9, 5, 6, 3);
    blob(c, G[2], 12, 14, 8, 7); blob(c, G[3], 11, 13, 6, 5); blob(c, G[4], 9, 11, 3, 3); px(c, '#ffffff', 7, 9, 2, 3); px(c, G[1], 7, 19, 10, 1);
  },
  mirror: (c) => {
    px(c, G[2], 10, 15, 4, 7); px(c, G[4], 10, 15, 1, 7);
    blob(c, G[2], 12, 9, 9, 8); blob(c, G[4], 11, 8, 8, 7); blob(c, R.water[3], 12, 9, 7, 6); blob(c, R.water[4], 11, 8, 5, 4);
    for (let k = 0; k < 6; k++) px(c, '#ffffff', 8 + k, 11 - k, 2, 1);
  },
  bell: (c) => {
    px(c, W[2], 9, 1, 6, 3);
    for (let k = 0; k < 13; k++) { const w = k < 9 ? 4 + Math.floor(k * 0.35) : 6 + (k - 8); px(c, G[3], 12 - w, 4 + k, w * 2, 1); px(c, G[5], 12 - w + 1, 4 + k, 2, 1); px(c, G[1], 12 + w - 3, 4 + k, 3, 1); }
    px(c, G[1], 2, 17, 20, 1); blob(c, I[3], 12, 20, 2, 2);
  },
  embers: (c) => {
    for (const [x, y, h] of [[4, 20, 7], [9, 21, 14], [15, 20, 10], [19, 21, 6]] as const) for (let k = 0; k < h; k++) { const w = Math.max(1, Math.round((1 - k / h) * 4)); px(c, k < h * 0.4 ? '#fff0a0' : k < h * 0.7 ? '#ffb040' : '#e8503c', x - (w >> 1), y - k, w, 1); }
    for (const [x, y] of [[3, 6], [16, 4], [20, 9]] as const) px(c, '#ffc858', x, y, 2, 2);
  },
  tinder: (c) => {
    px(c, R.red[2], 3, 10, 18, 11); px(c, R.red[3], 3, 10, 18, 2); px(c, R.red[1], 3, 18, 18, 3); px(c, '#fff4dc', 6, 13, 12, 5); px(c, G[3], 10, 14, 4, 3);
    for (const [x, y] of [[6, 5], [11, 3], [16, 5]] as const) { px(c, W[5], x, y, 2, 6); px(c, '#ff8850', x - 1, y - 2, 4, 3); px(c, '#fff0a0', x, y - 1, 1, 1); }
  },
  bread: (c) => {
    blob(c, R.autumn[2], 12, 14, 10, 7); blob(c, R.autumn[3], 11, 12, 9, 6); blob(c, R.autumn[4], 9, 10, 6, 3);
    for (const x of [7, 12, 17]) { px(c, R.autumn[5], x, 8, 2, 5); px(c, R.autumn[1], x + 2, 9, 1, 5); }
  },
  thorns: (c) => {
    for (let k = 0; k < 21; k++) { const y = Math.round(Math.sin(k * 0.6) * 5); px(c, R.leafCool[4], 2 + k, 11 + y, 2, 2); px(c, R.red[3], 2 + k, 11 - y, 2, 2); }
    for (const [x, y] of [[5, 3], [13, 2], [19, 17], [9, 19]] as const) { px(c, '#fff4b0', x, y, 1, 4); px(c, '#fff4b0', x - 1, y + 1, 3, 1); }
  },
};
const made = new Map<string, HTMLCanvasElement>();
export const hasRelicArt = (id: string): boolean => id in DRAW;
export function relic(id: string): HTMLCanvasElement {
  let s = made.get(id);
  if (!s) made.set(id, (s = sprite(24, 24, DRAW[id] ?? ((c) => blob(c, G[3], 12, 12, 6, 6)))));
  return s;
}
