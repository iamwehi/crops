import { describe, expect, it } from 'vitest';
import { loadStory } from '../../content';
import { FAIL_MIN_MULTIPLIER, PASS_MAX_MULTIPLIER } from '../../engine/walkaway';
import { choose, startRun } from '../../engine/tree';
import fixtures from '../../v2/game/fixtures.json';
import { MAPS } from '../world/maps';
import { DISASTERS } from './disasters';
import { OUTCOME, sum } from './ending';

const story = loadStory();

describe('the ending', () => {
  it('has a scene for every catastrophe, on a real map, with its sounds inside it', () => {
    expect(Object.keys(DISASTERS).sort()).toEqual(story.catastrophes.map((c) => c.id).sort());
    for (const d of Object.values(DISASTERS)) {
      expect(MAPS[d.loc]).toBeDefined();
      for (const [at] of d.sounds) expect(at).toBeLessThan(d.length);
    }
  });
  it('says what became of the city for every catastrophe and verdict, each in its own words', () => {
    expect(Object.keys(OUTCOME).sort()).toEqual(story.catastrophes.map((c) => c.id).sort());
    expect(new Set(Object.values(OUTCOME).flatMap((o) => [o.passed, o.shaken, o.failed])).size).toBe(story.catastrophes.length * 3);
  });
  it('works the sum out to the figure the story reached, in every recorded reign', () => {
    const verdicts = new Set<string>();
    for (const r of fixtures.runs) {
      const run = startRun(r.seed, story);
      for (const c of r.choices.split(' ')) choose(run, c);
      const w = run.walkaway!;
      const steps = sum(w.impact.held, w.impact.turned, w.impact.multiplier);
      expect(steps).toHaveLength(w.impact.held.length + w.impact.turned.length);
      if (!steps.length) expect(w.impact.multiplier).toBe(1);
      else expect(steps.at(-1)!.blow).toBe(w.impact.multiplier);
      // No jump at the end: every step is as large as the thing itself, unless the limits cut it short.
      const all = [...w.impact.held, ...w.impact.turned];
      steps.forEach((x, i) => expect(Math.abs(x.blow - (i ? steps[i - 1]!.blow : 1)), x.label).toBeLessThanOrEqual(all[i]!.strength + 0.011));
      if (w.verdict === 'passed') expect(w.impact.multiplier).toBeLessThanOrEqual(PASS_MAX_MULTIPLIER);
      if (w.impact.multiplier >= FAIL_MIN_MULTIPLIER) expect(w.verdict).toBe('failed');
      verdicts.add(w.verdict);
    }
    expect(verdicts.size).toBe(3);
  });
});
