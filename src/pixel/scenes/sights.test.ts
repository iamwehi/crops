import { describe, expect, it } from 'vitest';
import { loadStory } from '../../content';
import { AutoPlayer } from '../../v2/game/autoplay';
import fixtures from '../../v2/game/fixtures.json';
import { Game, newState } from '../../v2/game/game';
import { SIGHT_PEOPLE } from '../art/props';
import { hearEveryone } from '../story/hear';
import { shortScript } from '../story/script';
import { nightSights, sightsAt } from './sights';

const story = loadStory();
const script = shortScript(story);

describe('what decrees leave in the streets', () => {
  it('stands in the same spot at night as by day: the sheet with the four bugs too', () => {
    const run = fixtures.runs.find((r) => r.choices.split(' ').includes('audit'))!;
    const g = new Game(story, script, newState(1));
    g.forceChecks = 'pass';
    let sheet = 0;
    g.on(() => {
      if (g.s.stage === 'walkaway' || g.run.walkaway) return;
      for (const loc of ['a', 'b', 'c', 'd', 'e'] as const) {
        const night = nightSights(g, loc);
        expect(night).toEqual(sightsAt(g, loc).filter((s) => !SIGHT_PEOPLE[s.id]));
        if (loc === 'd' && night.some((s) => s.id === 'audited_railway')) sheet++;
      }
    });
    g.begin();
    new AutoPlayer(g, { explore: false, onDay: (d) => void hearEveryone(d) }).play(run.choices.split(' '));
    expect(g.state.flags).toContain('audited_railway');
    expect(sheet).toBeGreaterThan(0);
  });
});
