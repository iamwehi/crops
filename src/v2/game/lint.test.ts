import { describe, expect, it } from 'vitest';
import { loadStory } from '../../content';
import { DIALOGUE } from '../content/dialogue';
import type { PlateData } from '../content/plates';
import a from '../content/plates/a.json';
import b from '../content/plates/b.json';
import c from '../content/plates/c.json';
import d from '../content/plates/d.json';
import e from '../content/plates/e.json';
import { coverage } from './coverage';
import fixtures from './fixtures.json';
import { lint } from './lint';
import { buildScript } from './scaffold';

const story = loadStory();
const script = buildScript(story, DIALOGUE);
const plates = { a, b, c, d, e } as unknown as Record<'a' | 'b' | 'c' | 'd' | 'e', PlateData>;

describe('v2 dialogue', () => {
  it('passes the linter', () => {
    expect(lint(story, script, plates).errors).toEqual([]);
  });

  it('is read by the auto-player: no dead ends, 90% of nodes, every option', () => {
    // Every sixth fixture run, exploring; the CLI (bun run v2:play) plays all of them.
    const some = fixtures.runs.filter((_r, i) => i % 6 === 0);
    const r = coverage(story, script, some);
    expect(r.failures).toEqual([]);
    expect(r.reached / r.nodes).toBeGreaterThanOrEqual(0.9);
  });

  it('offers every v1 option somewhere in the fixture runs', () => {
    const r = coverage(story, script, fixtures.runs, false);
    expect(r.failures).toEqual([]);
    expect(r.options).toBe(story.arcs.reduce((n, arc) => n + arc.options.length, 0));
  });
});
