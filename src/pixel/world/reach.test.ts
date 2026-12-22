import { describe, expect, it } from 'vitest';
import { MAPS, MH, MW, TILE, solidAt } from './maps';
import { choose } from './reach';

/** Everywhere the Ruler's feet fit in a strip of floor, as World.blocked has it. */
const stands = (loc: 'c' | 'e', x0: number, x1: number, y: number): Array<[number, number]> => {
  const m = MAPS[loc];
  const free = (x: number, yy: number): boolean => ![[-5, -4], [5, -4], [-5, 0], [5, 0]].some(([a, b]) => solidAt(m, (x + a!) / TILE, (yy + b!) / TILE));
  return Array.from({ length: Math.floor((x1 - x0) * 4) }, (_, i) => [(x0 + i / 4) * TILE, y * TILE] as [number, number]).filter(([x, yy]) => x < MW * TILE && yy < MH * TILE && free(x, yy));
};

describe('who the Ruler is facing', () => {
  it.each([['c', 'counter', 'counter', 9, 13, 11.35], ['e', 'charge', 'charge', 8, 12, 12.35]] as const)('is whoever stands behind the counter, all along it (%s)', (loc, anchor, spot, x0, x1, y) => {
    const m = MAPS[loc];
    const at = (p: { x: number; y: number }) => ({ x: p.x * TILE, y: p.y * TILE, mark: false });
    const who = { ...at(m.anchors[anchor]!), person: true };
    const wood = at(m.spots[spot]!);
    const places = stands(loc, x0, x1, y);
    expect(places.length).toBeGreaterThan(8);
    for (const [x, yy] of places) expect(choose([wood, who], x, yy), `${x / TILE}, ${yy / TILE}`).toBe(who);
  });
  it('is the thing itself when nobody is near', () => {
    const wood = { x: 0, y: 0, mark: false };
    expect(choose([wood, { x: 90, y: 0, mark: false, person: true }], 10, 0)).toBe(wood);
    expect(choose([wood], 60, 0)).toBeNull();
  });
});
