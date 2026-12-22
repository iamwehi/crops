/** Where things stand on a plate: pure geometry, shared by the stage, the linter and the tests. */
import { STAND_INS } from '../content/cast';
import { figureAt, type PlateData, type PropPlacement } from '../content/plates';
import sizes from '../content/prop-sizes.json';
import type { Pt, WalkGrid } from './path';

const SIZES = sizes as unknown as Record<string, [number, number]>;

/**
 * Where the Ruler stands to look at something put on the plate: open paving in front of it or
 * beside it, with room to stand, on the ground nearest to it. Never a parapet or a kerb's edge.
 */
export function standNear(data: PlateData, grid: WalkGrid, foot: Pt): Pt | undefined {
  const home = grid.regionOf(foot);
  const f = figureAt(data, foot);
  const room = (p: Pt): boolean =>
    [
      [0, 0],
      [f * 0.14, 0],
      [-f * 0.14, 0],
      [0, f * 0.08],
      [0, -f * 0.08],
    ].every(([dx, dy]) => grid.walkable([p[0] + (dx as number), p[1] + (dy as number)]));
  // In front first (lower on the plate), then to either side, then behind; near before far.
  for (const r of [0.4, 0.55, 0.7, 0.9, 1.2, 1.6, 2.2])
    for (const deg of [90, 55, 125, 20, 160, -20, 200, -55, 235]) {
      const a = (deg * Math.PI) / 180;
      const p: Pt = [foot[0] + Math.cos(a) * r * f, foot[1] + Math.sin(a) * r * f * 0.7];
      if (room(p) && grid.regionOf(p) === home) return p;
    }
  // High on a wall or out over the water: the paving nearest to it, and a step in from its edge.
  const n = grid.nearest(foot, 400);
  if (!grid.walkable(n)) return undefined;
  for (const r of [0.15, 0.3, 0.5])
    for (let deg = 0; deg < 360; deg += 30) {
      const a = (deg * Math.PI) / 180;
      const p: Pt = [n[0] + Math.cos(a) * r * f, n[1] + Math.sin(a) * r * f * 0.7];
      if (room(p) && grid.regionOf(p) === grid.regionOf(n)) return p;
    }
  return n;
}

/** The ground something stands on: a box round its feet, in plate pixels. */
export interface Footprint {
  id: string;
  x: number;
  y: number;
  /** Half its width on the ground. */
  hw: number;
  /** Half its depth on the ground. */
  hd: number;
}

/** The footprint of a cut-out prop; null for paint, patches and things flat on a wall. */
export function propFootprint(data: PlateData, id: string, pl: PropPlacement): Footprint | null {
  if (!pl.prop || pl.patch || pl.flat || pl.over !== undefined) return null;
  const size = SIZES[pl.prop];
  if (!size) return null;
  const w = size[0] * (pl.scale ?? 1) * (figureAt(data, pl.at) / 250);
  return { id, x: pl.at[0], y: pl.at[1], hw: w * 0.3, hd: Math.max(10, w * 0.09) };
}

/** The footprint of somebody standing at an anchor (a crowd cut-out is as wide as it is drawn). */
export function personFootprint(data: PlateData, who: string, anchor: string, slot = 0): Footprint | null {
  const a = data.anchors[anchor];
  if (!a) return null;
  const f = figureAt(data, a.at);
  const standIn = STAND_INS[who];
  const w = standIn && SIZES[standIn] ? ((SIZES[standIn] as [number, number])[0] * f) / 250 : f * 0.34;
  return { id: who, x: a.at[0] + slot * f * 0.45, y: a.at[1] + slot * 6, hw: w * 0.3, hd: Math.max(10, w * 0.09) };
}

export function collide(a: Footprint, b: Footprint): boolean {
  return Math.abs(a.x - b.x) < a.hw + b.hw && Math.abs(a.y - b.y) < a.hd + b.hd;
}
