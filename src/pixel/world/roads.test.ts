import { describe, expect, it } from 'vitest';
import { LOC_IDS } from '../../v2/content/stage';
import { ROADS } from '../art/citymap';
import { MAPS, MH, MW, TILE, reachable, solidAt } from './maps';
import { EXITS, arriving, leaving, towards } from './roads';

describe('the roads between places', () => {
  it('are the roads on the city map, and can be walked both ways', () => {
    const drawn = new Set(ROADS.map((r) => [...r.ends].sort().join('')));
    const walked = new Set(LOC_IDS.flatMap((id) => EXITS[id].map((e) => [id, e.to].sort().join(''))));
    expect(walked).toEqual(drawn);
    for (const id of LOC_IDS) for (const e of EXITS[id]) expect(EXITS[e.to].some((q) => q.to === id)).toBe(true);
  });
  it('join every place to every other', () => {
    for (const a of LOC_IDS)
      for (const b of LOC_IDS) {
        let at = a;
        for (let n = 0; at !== b; n++) {
          expect(n).toBeLessThan(5);
          at = towards(at, b)!;
        }
      }
  });
  it.each(LOC_IDS)('leave %s by open ground, three tiles wide or more', (id) => {
    const open = reachable(MAPS[id]);
    for (const e of EXITS[id]) for (const k of [-1, 0, 1]) {
      const at = Math.floor(e.at) + k;
      const i = e.side === 'bottom' ? (MH - 1) * MW + at : at * MW + (e.side === 'left' ? 0 : MW - 1);
      expect(open[i], `${id} ${e.side} ${at}`).toBe(1);
    }
  });
  it('come out on open ground, and not straight back again', () => {
    for (const id of LOC_IDS)
      for (const e of EXITS[id]) {
        const p = arriving(id, e.to);
        for (const [a, b] of [[-5, -4], [5, -4], [-5, 0], [5, 0]] as const) expect(solidAt(MAPS[e.to], (p.x + a) / TILE, (p.y + b) / TILE), `${id} to ${e.to}`).toBe(false);
        // And the first few steps in are not into a stall.
        const [ix, iy] = p.dir === 'up' ? [0, -1] : p.dir === 'left' ? [-1, 0] : [1, 0];
        for (let k = 0; k < 48; k += 4) expect(solidAt(MAPS[e.to], (p.x + ix * (k + 5)) / TILE, (p.y + iy * (k + 4)) / TILE), `${id} to ${e.to}, ${k}`).toBe(false);
        for (const [dx, dy] of [[-1, 0], [1, 0], [0, 1], [0, -1]] as const) expect(leaving(e.to, p.x, p.y, dx, dy)).toBeNull();
      }
  });
});
