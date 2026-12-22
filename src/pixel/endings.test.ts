import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadStory } from '../content';
import { samplePaths } from '../engine/tree';
import { Game, newState } from '../v2/game/game';
import { endings, record, settle } from './endings';
import { measure } from './engine/font';
import { BASE_W } from './engine/screen';
import { CARDS } from './scenes/gallery';
import { shortScript } from './story/script';

const story = loadStory();
const script = shortScript(story);
const runs = samplePaths(11, story, 300);
const store = new Map<string, string>();
beforeEach(() => {
  store.clear();
  vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) });
});
afterEach(() => vi.unstubAllGlobals());
const game = (i: number): Game => {
  const g = new Game(story, script, newState(runs[i]!.seed));
  Object.assign(g, { run: runs[i]! });
  return g;
};

describe('endings', () => {
  it('never come twice running unless they were certain, and settle the same way every time', () => {
    let changed = 0;
    runs.forEach((r, i) => {
      const was = r.walkaway!;
      settle(game(i), was.catastrophe.id);
      const now = r.walkaway!;
      if (was.certain) expect(now).toBe(was);
      else {
        changed++;
        expect(now.catastrophe.id).not.toBe(was.catastrophe.id);
        // Only chance is asked again: the city and its heir are the same.
        expect([now.successorName, now.before]).toEqual([was.successorName, was.before]);
        r.walkaway = was;
        settle(game(i), was.catastrophe.id);
        expect(r.walkaway!.catastrophe.id).toBe(now.catastrophe.id);
      }
      r.walkaway = was;
      settle(game(i), undefined);
      settle(game(i), 'something-else');
      expect(r.walkaway).toBe(was);
    });
    expect(changed).toBeGreaterThan(100);
  });
  it('are kept, with every verdict each has come to', () => {
    expect(endings()).toEqual({ seen: {} });
    for (const r of runs) record(r.walkaway!);
    const e = endings();
    expect(e.last).toBe(runs.at(-1)!.walkaway!.catastrophe.id);
    expect(Object.keys(e.seen).sort()).toEqual(CARDS.map((c) => c.id).sort());
    for (const r of runs) expect(e.seen[r.walkaway!.catastrophe.id]!.verdicts).toContain(r.walkaway!.verdict);
    store.set('crops.pixel.endings', '{broken');
    expect(endings()).toEqual({ seen: {} });
  });
  it('have a card each, and every line of it fits', () => {
    expect(CARDS.map((c) => c.id).sort()).toEqual(story.catastrophes.map((c) => c.id).sort());
    for (const c of CARDS) {
      expect(measure(c.name)).toBeLessThan(96);
      expect(measure(c.hint)).toBeLessThan(BASE_W);
    }
    for (const s of story.successors) for (const p of s.people) expect(measure(`${p.name} had your chair. Test passed.`)).toBeLessThan(BASE_W);
  });
});
