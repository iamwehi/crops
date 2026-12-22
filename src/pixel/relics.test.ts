import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { hasRelicArt } from './art/relics';
import { Game, defaultAttrs, newState } from '../v2/game/game';
import { loadStory } from '../content';
import { measure } from './engine/font';
import { BASE_W } from './engine/screen';
import { BOONS, endlessStats, statsFor } from './night/muster';
import { POCKETS, keep, relics, wear } from './relics';
import { endNight, freshNights, load, save, wonSoFar } from './save';
import { shortScript } from './story/script';

const store = new Map<string, string>();
beforeEach(() => {
  store.clear();
  vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) });
});
afterEach(() => vi.unstubAllGlobals());

describe('things carried into the endless night', () => {
  it('are kept when the main story wins them, and outlive the reign', () => {
    const story = loadStory();
    const script = shortScript(story);
    const g = new Game(story, script, newState(3));
    const n = freshNights();
    endNight(g, n, true, 'oil');
    save(g, n);
    expect(relics().found).toEqual(['oil']);
    save(new Game(story, script, newState(4)), freshNights());
    expect(relics().found).toEqual(['oil']);
  });
  it('include what an older save already holds', () => {
    const story = loadStory();
    const script = shortScript(story);
    const g = new Game(story, script, newState(3));
    store.set('crops.pixel.save', JSON.stringify({ version: 1, game: g.serialize(), nights: { done: 3, kept: 2, lost: 0, boons: ['coat', 'bell'] } }));
    expect(wonSoFar()).toEqual(['coat', 'bell']);
    load(story, script);
    expect(relics().found).toEqual(['coat', 'bell']);
  });
  it('are worn a pocketful at a time, and only once found', () => {
    expect(wear('oil')).toBe(false);
    keep(BOONS.map((b) => b.id));
    const ids = BOONS.map((b) => b.id);
    for (const id of ids.slice(0, POCKETS)) expect(wear(id)).toBe(true);
    expect(wear(ids[POCKETS]!)).toBe(false);
    expect(wear(ids[0]!)).toBe(true);
    expect(wear(ids[POCKETS]!)).toBe(true);
    expect(relics().worn).toEqual([...ids.slice(1, POCKETS), ids[POCKETS]]);
  });
  it('survive a broken store', () => {
    store.set('crops.pixel.relics', '{"found":["oil","nonsense",7],"worn":["bell"]}');
    expect(relics()).toEqual({ found: ['oil'], worn: [] });
    store.set('crops.pixel.relics', 'not json');
    expect(relics()).toEqual({ found: [], worn: [] });
  });
  it('can be named on one line, whichever three are carried', () => {
    const w = BOONS.map((b) => measure(b.name)).sort((a, b) => b - a);
    expect(w[0]! + w[1]! + w[2]! + 2 * measure(', ') + 8).toBeLessThanOrEqual(BASE_W);
  });
  it('each change the endless night, and each have a picture', () => {
    for (const b of BOONS) {
      expect(endlessStats([b.id]), b.id).not.toEqual(endlessStats([]));
      expect(hasRelicArt(b.id), b.id).toBe(true);
    }
    expect(endlessStats([]).mend).toBe(statsFor(defaultAttrs(), []).mend + 1);
  });
});
