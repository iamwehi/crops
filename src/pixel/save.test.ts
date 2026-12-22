import { describe, expect, it, vi } from 'vitest';
import { loadStory } from '../content';
import { AutoPlayer } from '../v2/game/autoplay';
import fixtures from '../v2/game/fixtures.json';
import { Game, newState } from '../v2/game/game';
import { muster } from './night/muster';
import { ATTRS } from '../v2/game/skills';
import { GLOOM_MAX, begin, endNight, freshNights, load, nightDue, reignIsOver, save } from './save';
import { hearEveryone } from './story/hear';
import { cutShort, lastDecree } from './story/rest';
import { shortScript } from './story/script';

const story = loadStory();
const script = shortScript(story);

describe('nights in a reign', () => {
  it.each(fixtures.runs.filter((_, i) => i % 20 === 0).map((r) => [r.seed, r.choices] as const))('fall once before the first day and once after every decree (seed %i)', (seed, choices) => {
    const play = (withNights: boolean): { g: Game; at: number[]; last: number } => {
      const g = new Game(story, script, newState(seed));
      const n = freshNights();
      const at: number[] = [];
      let last = 0;
      g.on((e) => {
        if (!withNights || e.type !== 'beat' || !nightDue(g, n)) return;
        const before = JSON.stringify(g.state);
        const chair = g.s.stage === 'walkaway';
        if (chair) last++;
        at.push(g.s.decided.length);
        muster(g.state, g.s.decided.length, seed, chair);
        endNight(g, n, at.length % 3 !== 0, 'oil');
        expect(JSON.stringify(g.state)).toBe(before);
        expect(nightDue(g, n)).toBe(false);
      });
      g.begin();
      g.forceChecks = 'pass';
      new AutoPlayer(g, { explore: false, onDay: (d) => void hearEveryone(d) }).play(choices.split(' '));
      return { g, at, last };
    };
    const a = play(true);
    expect(a.at).toEqual(Array.from({ length: a.g.s.decided.length + 1 }, (_, i) => i));
    expect(a.last).toBe(1);
    // Whether the nights are won, lost or never happen, the decrees and the ending are the same.
    const b = play(false);
    expect(JSON.stringify([a.g.s.decided, a.g.state, a.g.run.walkaway])).toBe(JSON.stringify([b.g.s.decided, b.g.state, b.g.run.walkaway]));
  });
  it.each(fixtures.runs.filter((_, i) => i % 12 === 0).map((r) => [r.seed, r.choices] as const))('end the reign on the last but one, and a save of it ends the same way (seed %i)', (seed, choices) => {
    const store = new Map<string, string>();
    vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) });
    const g = new Game(story, script, newState(seed));
    const mortal: number[] = [];
    const n = freshNights();
    begin(g);
    g.on((e) => {
      if (e.type === 'checkpoint') save(g, n, true);
      if (e.type !== 'beat' || !nightDue(g, n)) return;
      n.done = g.s.decided.length + 1;
      if (!lastDecree(g)) return;
      mortal.push(g.s.decided.length);
      const was = g.run.walkaway;
      cutShort(g);
      const end = JSON.stringify(g.run.walkaway);
      expect(g.run.walkaway!.catastrophe.id).toBeTruthy();
      save(g, { ...n, fell: true });
      g.run.walkaway = was;
      expect(reignIsOver()).toBe(true);
      const back = load(story, script)!;
      expect(back.nights.fell).toBe(true);
      cutShort(back.game);
      expect(JSON.stringify(back.game.run.walkaway)).toBe(end);
    });
    g.begin();
    g.forceChecks = 'pass';
    new AutoPlayer(g, { explore: false, onDay: (d) => void hearEveryone(d) }).play(choices.split(' '));
    // One such night in a reign: the one before the last.
    expect(mortal).toEqual([g.s.decided.length - 1]);
    vi.unstubAllGlobals();
  });
  it('cost a point of one trait and a step of daylight when lost; a kept night brings the light back', () => {
    const g = new Game(story, script, newState(7, { voice: 3, source: 1, veil: 3, ward: 1 }));
    const n = freshNights();
    const sum = (): number => ATTRS.reduce((t, a) => t + g.s.attrs[a], 0);
    for (const left of [7, 6, 5, 4, 4]) {
      endNight(g, n, false);
      expect(sum()).toBe(left);
      expect(n.attrs).toEqual(g.s.attrs);
    }
    expect(ATTRS.every((a) => g.s.attrs[a] === 1)).toBe(true);
    expect([n.gloom, n.toll]).toEqual([GLOOM_MAX, { attr: null, from: 0 }]);
    endNight(g, n, true);
    expect([n.gloom, sum()]).toEqual([GLOOM_MAX - 1, 4]);
  });
  it('take the same trait however often the morning is reloaded, and not always the same one', () => {
    const toll = (seed: number): string | null | undefined => {
      const g = new Game(story, script, newState(seed));
      const n = freshNights();
      endNight(g, n, false);
      return n.toll?.attr;
    };
    expect(toll(3)).toBe(toll(3));
    expect(new Set(Array.from({ length: 40 }, (_, i) => toll(i))).size).toBe(4);
  });
  it('are remembered by a save older than the night, and by one from before nights cost anything', () => {
    const store = new Map<string, string>();
    vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) });
    const g = new Game(story, script, newState(9));
    begin(g);
    const n = freshNights();
    g.begin(); // the briefing is being read, so the story itself is not written down again
    endNight(g, n, false);
    save(g, n);
    const back = load(story, script)!;
    expect(back.game.s.attrs).toEqual(g.s.attrs);
    expect(back.nights).toEqual(n);
    store.set('crops.pixel.save', JSON.stringify({ version: 1, game: g.serialize(), nights: { done: 1, kept: 0, lost: 1, boons: [] } }));
    expect(load(story, script)!.nights.gloom).toBe(0);
    vi.unstubAllGlobals();
  });
});
