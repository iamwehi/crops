import { describe, expect, it } from 'vitest';
import { loadStory } from '../../content';
import { AutoPlayer } from '../../v2/game/autoplay';
import fixtures from '../../v2/game/fixtures.json';
import { Game, newState } from '../../v2/game/game';
import { measure } from '../engine/font';
import { BASE_W } from '../engine/screen';
import { hearEveryone } from '../story/hear';
import { shortScript } from '../story/script';
import { TELLS, visitsLeft, visitsLine } from './phases';

const story = loadStory();
const script = shortScript(story);

describe('days, evenings and nights', () => {
  it('are explained truthfully: every evening has the two visits it promises', () => {
    expect(story.walks).toHaveLength(3);
    for (const w of story.walks) expect(w.visits, w.id).toBe(2);
    for (const t of [...Object.values(TELLS), visitsLine(0), visitsLine(2)]) expect(measure(t) + 16, t).toBeLessThanOrEqual(BASE_W);
  });
  it('counts the visits down, and only on an evening', () => {
    const g = new Game(story, script, newState(1));
    g.forceChecks = 'pass';
    const seen: number[] = [];
    g.on(() => {
      const n = visitsLeft(g);
      if (n === null) expect(g.walkId === null || !!g.s.aftermath).toBe(true);
      else if (seen.at(-1) !== n) seen.push(n);
    });
    g.begin();
    new AutoPlayer(g, { explore: false, onDay: (d) => void hearEveryone(d) }).play(fixtures.runs[0]!.choices.split(' '));
    expect(seen.filter((n) => n === 2)).toHaveLength(3);
    expect(Math.min(...seen)).toBeGreaterThanOrEqual(0);
  });
});
