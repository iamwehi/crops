/**
 * Where the roads leave each place, and where they come out. The same roads as on the city map
 * (art/citymap.ts): fort and harbor meet at the square, the square leads to the market, the market to the bank.
 */
import { LOC_IDS, type LocId } from '../../v2/content/stage';
import { MH, MW, TILE } from './maps';

export type Side = 'left' | 'right' | 'bottom';
/** `at` is along that side, in tiles: where the signboard hangs and where somebody comes in. */
export interface Exit { side: Side; to: LocId; at: number }
export const EXITS: Record<LocId, Exit[]> = {
  a: [{ side: 'left', to: 'e', at: 14 }, { side: 'right', to: 'b', at: 14.5 }, { side: 'bottom', to: 'd', at: 22 }],
  b: [{ side: 'left', to: 'a', at: 16.6 }, { side: 'right', to: 'c', at: 15.5 }, { side: 'bottom', to: 'a', at: 22 }],
  c: [{ side: 'left', to: 'b', at: 14.6 }, { side: 'bottom', to: 'b', at: 17 }],
  d: [{ side: 'right', to: 'a', at: 19.6 }],
  e: [{ side: 'bottom', to: 'a', at: 22 }],
};
/** The road the Ruler is walking out by: at the edge, and still going that way. */
export function leaving(loc: LocId, x: number, y: number, dx: number, dy: number): Exit | null {
  return EXITS[loc].find((e) => (e.side === 'left' ? dx < 0 && x < 8 : e.side === 'right' ? dx > 0 && x > MW * TILE - 8 : dy > 0 && y > MH * TILE - 8)) ?? null;
}
/** Where they come out, a little way in, and which way they are then facing. */
export function arriving(from: LocId, to: LocId): { x: number; y: number; dir: 'up' | 'left' | 'right' } {
  const e = EXITS[to].find((q) => q.to === from)!;
  if (e.side === 'left') return { x: 18, y: e.at * TILE, dir: 'right' };
  if (e.side === 'right') return { x: MW * TILE - 18, y: e.at * TILE, dir: 'left' };
  return { x: e.at * TILE, y: MH * TILE - 18, dir: 'up' };
}
/** The next place on the way to another. */
export function towards(from: LocId, to: LocId): LocId | null {
  if (from === to) return null;
  const via = new Map<LocId, LocId>([[to, to]]);
  for (const at of via.keys()) for (const id of LOC_IDS) if (!via.has(id) && EXITS[id].some((e) => e.to === at)) via.set(id, at);
  return via.get(from) ?? null;
}
