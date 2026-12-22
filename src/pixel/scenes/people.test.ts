import { describe, expect, it } from 'vitest';
import { loadStory } from '../../content';
import { choose, startRun } from '../../engine/tree';
import fixtures from '../../v2/game/fixtures.json';
import { wrap } from '../engine/font';
import { ROWS, TEXT_W, cards } from './people';

const story = loadStory();
describe('what became of them', () => {
  it('tells of the heir and all six, says once who knocked at the bank, and fits its card, in every recorded reign', () => {
    for (const r of fixtures.runs) {
      const run = startRun(r.seed, story);
      for (const c of r.choices.split(' ')) choose(run, c);
      const all = cards(run.walkaway!);
      expect(all).toHaveLength(7);
      expect(all.filter((c) => /Hollis|Ruth/.test(c.name)).some((c) => /Brandt's people/.test(c.text)), r.choices).toBe(true);
      for (const c of all) {
        expect(c.text).toBeTruthy();
        expect(wrap(c.text, TEXT_W).length, c.text).toBeLessThanOrEqual(ROWS);
      }
    }
  });
});
