import { describe, expect, it } from 'vitest';
import { loadStory } from '../../content';
import { DIALOGUE } from '../../v2/content/dialogue';
import { LOCATIONS, LOC_IDS, RESIDENTS, STAGING, WALK_PLACES, WALK_SEEN, homeOf, type LocId } from '../../v2/content/stage';
import { EVERY_OVERLAY } from '../../v2/game/world';
import { hasGlyph, measure, wrap } from '../engine/font';
import { SPIRIT_INFO } from '../night/muster';
import { FLORA } from '../art/flora';
import { CLUTTER } from '../art/props';
import { DECOR, PLAN, TREES, footprint, type Decor } from './decor';
import { MAPS, MH, MW, TILE, heightAt, reachable } from './maps';
import { REACH } from './reach';

const used = Object.fromEntries(LOC_IDS.map((l) => [l, new Set(['entry'])])) as Record<LocId, Set<string>>;
const lit = Object.fromEntries(LOC_IDS.map((l) => [l, new Set<string>()])) as Record<LocId, Set<string>>;
used.a.add('desk');
for (const s of STAGING) for (const c of s.cast) used[c.loc ?? s.loc].add(c.anchor);
for (const p of Object.values(WALK_PLACES)) used[p.loc].add(p.anchor);
for (const places of Object.values(WALK_SEEN))
  for (const [place, evs] of Object.entries(places))
    for (const e of evs) {
      const at = e.at ?? WALK_PLACES[place]!;
      used[at.loc].add(at.anchor);
      for (const [, anchor] of e.cast ?? []) used[at.loc].add(anchor);
      if (e.lit) lit[at.loc].add(e.lit);
    }
for (const act of [0, 1, 2, 3])
  for (const f of [[], ['noor_detained'], ['noor_hired'], ['brandt_arrested'], ['hollis_arrested']])
    for (const who of RESIDENTS) {
      const h = homeOf(who, new Set(f), act);
      if (h) used[h.loc].add(h.anchor);
    }

describe.each(LOC_IDS)('map %s', (loc) => {
  const m = MAPS[loc];
  const open = reachable(m);
  const near = (p: { x: number; y: number }): boolean => {
    for (let i = 0; i < open.length; i++) if (open[i] && Math.hypot((i % MW) + 0.5 - p.x, Math.floor(i / MW) + 0.4 - p.y) * TILE < REACH - 4) return true;
    return false;
  };
  it('has every anchor the story stands somebody at, within reach', () => {
    for (const a of used[loc]) {
      expect(m.anchors[a], `anchor ${loc}.${a}`).toBeDefined();
      expect(near(m.anchors[a]!), `${loc}.${a} cannot be reached`).toBe(true);
    }
  });
  it('puts the Ruler only on open ground', () => {
    const own = ['entry', ...(loc === 'a' ? ['desk'] : []), ...Object.values(WALK_PLACES).filter((p) => p.loc === loc).map((p) => p.anchor)];
    for (const a of own) {
      const p = m.anchors[a]!;
      expect(open[Math.floor(p.y) * MW + Math.floor(p.x)], `${loc}.${a}`).toBe(1);
    }
  });
  it('has every hotspot and every lit window', () => {
    for (const h of LOCATIONS[loc].hotspots) {
      expect(m.spots[h.id], `spot ${loc}.${h.id}`).toBeDefined();
      expect(near(m.spots[h.id]!), `${loc}.${h.id} cannot be reached`).toBe(true);
    }
    for (const l of lit[loc]) expect(m.lit[l], `lit ${loc}.${l}`).toBeDefined();
  });
  it('changes height only on steps', () => {
    for (let i = 0; i < open.length; i++) {
      if (!open[i]) continue;
      for (const j of [i + 1, i + MW]) {
        if (!open[j] || (j === i + 1 && j % MW === 0)) continue;
        const at = (k: number, dx: number, dy: number): number => heightAt(m, ((k % MW) + dx) * TILE, (Math.floor(k / MW) + dy) * TILE);
        const [a, b] = j === i + 1 ? [at(i, 0.99, 0.5), at(j, 0.01, 0.5)] : [at(i, 0.5, 0.99), at(j, 0.5, 0.01)];
        expect(Math.abs(a - b), `${loc} ${i % MW},${Math.floor(i / MW)}`).toBeLessThan(2);
      }
    }
  });
  it('has room for everything a reign can put in the street, and for the lamp', () => {
    expect(m.sights.length).toBeGreaterThanOrEqual(EVERY_OVERLAY.filter((o) => o.locs.includes(loc)).length);
    // The Ruler starts a night just below the lamp, with room to move.
    for (const [dx, dy] of [[0, 0], [0, 20], [-8, 20], [8, 20], [0, 30]] as const)
      expect(open[Math.floor(m.lamp.y + dy / TILE) * MW + Math.floor(m.lamp.x + dx / TILE)], `${loc} lamp ${dx},${dy}`).toBe(1);
  });
});

/** Tall enough to hide a person standing just behind it. */
const TALL = new Set<string>(['sapling', 'reeds', 'sunflower', 'tomato', 'beans', 'corn', 'parasol', 'beehive', 'statue', 'ladder', 'tools', 'signboard', 'trough', 'scarecrow', 'brazier', 'weapon-rack', 'target', 'tent', 'woodpile', 'handcart', 'mailbox']);
const hides = (d: Decor, p: { x: number; y: number }): boolean => {
  const below = d.y - p.y;
  if (TREES.has(d.kind)) return Math.abs(d.x - p.x) < 2.3 && below > 0.4 && below < 5.6;
  if (!TALL.has(d.kind)) return false;
  const right = d.solid ? footprint(d).length - 0.5 : 0.5;
  return p.x > d.x - 1 && p.x < d.x + right + 0.5 && below > 0 && below <= 3;
};

describe.each(LOC_IDS)('the dressing of map %s', (loc) => {
  const m = MAPS[loc];
  const name = (d: Decor): string => `${loc} ${d.kind} ${d.x.toFixed(1)},${d.y.toFixed(1)}`;
  const doors = m.buildings.flatMap((b) => b.doors.map((x) => ({ x: x + 0.5, y: b.y + b.h + 0.5 })));
  const story = [...Object.entries(m.anchors), ...Object.entries(m.spots)];
  it('has a plan that fits the map, and plenty on it', () => {
    expect(PLAN[loc]).toHaveLength(MH);
    for (const [y, line] of PLAN[loc].entries()) expect(line.length, `${loc} row ${y}`).toBeLessThanOrEqual(MW);
    expect(DECOR[loc].length).toBeGreaterThan(150);
  });
  it('uses only kinds that somebody draws', () => {
    const known = new Set<string>([...FLORA, ...CLUTTER]);
    for (const d of DECOR[loc]) expect(known.has(d.kind), name(d)).toBe(true);
  });
  it('stays on the map; only trees may stand below its edge and frame it', () => {
    for (const d of DECOR[loc]) {
      expect(d.x > -0.5 && d.x < MW + 0.5 && d.y > 0 && d.y <= (TREES.has(d.kind) ? MH + 3 : MH), name(d)).toBe(true);
      expect(d.solid && d.flat, name(d)).toBeFalsy();
    }
  });
  it('does not stand anything on, or tall in front of, a story place or a door', () => {
    for (const d of DECOR[loc]) {
      for (const [k, p] of [...story, ...doors.map((q) => ['door', q] as const)]) {
        expect(!d.flat && Math.hypot(d.x - p.x, d.y - p.y) < 0.6, `${name(d)} is on ${k}`).toBe(false);
        expect(hides(d, p), `${name(d)} hides ${k}`).toBe(false);
        expect(footprint(d).some(([x, y]) => x === Math.floor(p.x) && y === Math.floor(p.y)), `${name(d)} blocks ${k}`).toBe(false);
      }
    }
  });
  it('leaves the ground round the night lamp open', () => {
    for (const d of DECOR[loc]) for (const [x, y] of footprint(d)) expect(Math.hypot(x + 0.5 - m.lamp.x, y + 0.5 - m.lamp.y), name(d)).toBeGreaterThan(6);
  });
  it('keeps a lane two tiles wide to every story place that had one', () => {
    // The cells are behind bars; a lamp post stands in the middle of the market's upper street, and the teller behind the counter.
    const narrow = ['c.counter', 'e.cell1', 'e.cell2', 'e.cell2b', 'e.cell3', 'b.upper', 'b.door'];
    // A block of two by two tiles pushed through the streets from the way in.
    const wide = (x: number, y: number): boolean => x >= 0 && y >= 0 && x < MW - 1 && y < MH - 1 && ![0, 1, MW, MW + 1].some((k) => m.solid[y * MW + x + k]);
    const seen = new Set<number>();
    const e = m.anchors.entry!;
    const stack: Array<[number, number]> = [[Math.floor(e.x) - 1, Math.floor(e.y)]];
    while (stack.length) {
      const [x, y] = stack.pop()!;
      if (seen.has(y * MW + x) || !wide(x, y)) continue;
      seen.add(y * MW + x);
      stack.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]);
    }
    for (const [a, p] of story) {
      if (narrow.includes(`${loc}.${a}`)) continue;
      expect([...seen].some((i) => Math.hypot((i % MW) + 1 - p.x, Math.floor(i / MW) + 1 - p.y) * TILE < REACH), `${loc}.${a}`).toBe(true);
    }
  });
});

describe('the font', () => {
  it('has every character in the script', () => {
    const missing = new Set([...Object.values(DIALOGUE).join('') + JSON.stringify(loadStory().arcs ?? '')].filter((c) => c !== '\n' && !hasGlyph(c)));
    expect([...missing]).toEqual([]);
  });
  it('fits every spirit’s hint on its line', () => {
    for (const i of Object.values(SPIRIT_INFO)) expect(measure(i.hint), i.name).toBeLessThanOrEqual(480 - 36 - 8 - 92);
  });
  it('wraps without losing a word or running over', () => {
    const t = 'You could be that. It would be restful to be that, and incomprehensibilitiesincomprehensibilities.';
    const lines = wrap(t, 120);
    for (const l of lines) expect(measure(l)).toBeLessThanOrEqual(120);
    expect(lines.join('').replace(/ /g, '')).toBe(t.replace(/ /g, ''));
  });
});
