import { describe, expect, it } from 'vitest';
import { loadStory } from '../../content';
import { LOC_IDS } from '../../v2/content/stage';
import { AutoPlayer } from '../../v2/game/autoplay';
import fixtures from '../../v2/game/fixtures.json';
import { Game, newState } from '../../v2/game/game';
import { freshNights, nightDue } from '../save';
import { hearEveryone } from './hear';
import { Rest, dayIsDone, endDay, readOut } from './rest';
import { nextStep, shortScript } from './script';

const story = loadStory();
const script = shortScript(story);
const drain = (g: Game): void => {
  for (let b = g.next(); b.kind !== 'end'; b = g.next()) if (b.kind === 'choices') g.pick(b.choices.at(-1)!.index);
};
/** Signs the decree a recorded run signs, and stops at the last word of the day. */
function sign(g: Game, option: string): void {
  hearEveryone(g);
  const st = g.staging!;
  if (g.s.loc !== st.loc) g.travel(st.loc);
  g.talk(st.presenter);
  for (let b = g.next(); !(b.kind === 'choices' && dayIsDone(g)); b = g.next()) {
    if (b.kind === 'end') throw new Error(`${st.arc}/${option} was not signed`);
    if (b.kind === 'choices') g.pick((b.choices.find((c) => c.decide?.option === option) ?? b.choices.find((c) => c.check && !c.disabled) ?? b.choices.at(-1)!).index);
  }
}
function play(seed: number, choices: string[], linger: boolean): { g: Game; rests: number } {
  const g = new Game(story, script, newState(seed));
  g.forceChecks = 'pass';
  g.begin();
  let rests = 0;
  const plan = [...choices];
  drain(g);
  while (!g.finished) {
    if (g.arcId) {
      const arcs = g.s.decided.length;
      sign(g, plan.shift()!);
      expect(nightDue(g, { ...freshNights(), done: arcs + 1 })).toBe(false);
      if (linger) {
        rests++;
        const day = g.dayTitle().title;
        const before = JSON.stringify([g.s.decided, g.state, g.s.vars]);
        const rest = new Rest(g);
        for (const loc of LOC_IDS) {
          if (g.s.loc !== loc) g.travel(loc);
          for (const p of g.people()) if (p.node) (rest.talk(p.who), drain(g), rest.hold());
          for (const h of g.hotspots()) (rest.look(h.id), drain(g), rest.hold());
          for (const o of g.overlays()) (rest.look(o.id), drain(g), rest.hold());
          expect(g.dayTitle().title).toBe(day);
          expect(nextStep(g)).toBeNull();
          expect(g.canSave() && Game.load(story, script, g.serialize()).inConversation).toBe(true);
        }
        const [decided, state, vars] = JSON.parse(before) as [unknown, unknown, Record<string, number>];
        expect([g.s.decided, g.state]).toEqual([decided, state]);
        // Walking about marks the Ruler as gone from the desk; nothing of tomorrow has been heard.
        expect(Object.keys(g.s.vars).filter((k) => !(k in vars) && k !== 'day.left')).toEqual([]);
        rest.end();
      } else endDay(g);
      expect(g.s.aftermath).toBeUndefined();
      if (g.inConversation) drain(g);
    } else if (g.walkId) {
      while (g.walkPlaces().some((p) => p.id === plan[0])) (g.visit(plan.shift()!), drain(g));
      if (plan[0] === 'home') plan.shift();
      if (g.walkId) g.goHome();
      drain(g);
    } else throw new Error(g.s.stage);
  }
  return { g, rests };
}

describe('the rest of the day', () => {
  it.each(fixtures.runs.filter((_, i) => i % 17 === 0).map((r) => [r.seed, r.choices] as const))('changes nothing in the story, however long the Ruler stays (seed %i)', (seed, choices) => {
    const a = play(seed, choices.split(' '), true);
    const b = play(seed, choices.split(' '), false);
    expect(a.rests).toBe(a.g.s.decided.length);
    expect([a.g.s.v1, a.g.state, a.g.run.walkaway]).toEqual([b.g.s.v1, b.g.state, b.g.run.walkaway]);
  });
  it('reads the ending out to its end, straight from the last night or from a save made there', () => {
    const r = fixtures.runs[0]!;
    const stop = new Error('here');
    const g = new Game(story, script, newState(r.seed));
    g.forceChecks = 'pass';
    g.begin();
    expect(() => new AutoPlayer(g, { explore: false, onDay: (d) => void hearEveryone(d), onBeat: () => { if (g.s.stage === 'walkaway') throw stop; } }).play(r.choices.split(' '))).toThrow(stop);
    const again = Game.load(story, script, g.serialize());
    expect(again.inConversation).toBe(false);
    for (const x of [g, again]) {
      readOut(x);
      expect([x.finished, x.inConversation, !!x.run.walkaway]).toEqual([true, false, true]);
      readOut(x);
    }
  });
  it('waits after every decree, and still plays by itself', () => {
    for (const n of script.nodes.values()) if (/^arc\..+\.after\./.test(n.id)) expect(n.choices, n.id).toHaveLength(1);
    const g = new Game(story, script, newState(1));
    g.forceChecks = 'pass';
    g.begin();
    new AutoPlayer(g, { explore: false, onDay: (d) => void hearEveryone(d) }).play(fixtures.runs[0]!.choices.split(' '));
    expect(g.finished).toBe(true);
  });
});
