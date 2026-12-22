import { describe, expect, it } from 'vitest';
import { loadStory } from '../../content';
import type { PlateData } from '../../v2/content/plates';
import a from '../../v2/content/plates/a.json';
import b from '../../v2/content/plates/b.json';
import c from '../../v2/content/plates/c.json';
import d from '../../v2/content/plates/d.json';
import e from '../../v2/content/plates/e.json';
import { LOC_IDS, STAGING } from '../../v2/content/stage';
import { AutoPlayer } from '../../v2/game/autoplay';
import fixtures from '../../v2/game/fixtures.json';
import { Game, newState } from '../../v2/game/game';
import { lint } from '../../v2/game/lint';
import { SCAFFOLD_FILE } from '../../v2/game/scaffold';
import { measure, wrap } from '../engine/font';
import { BASE_W } from '../engine/screen';
import { hearEveryone } from './hear';
import { LEADS, leadsNow, nextStep, shortScript, stepLine } from './script';

const story = loadStory();
const script = shortScript(story);
const plates = { a, b, c, d, e } as unknown as Record<'a' | 'b' | 'c' | 'd' | 'e', PlateData>;
// What is said after the day's decree is walked through in rest.test.ts.
const mine = [...script.nodes.values()].filter((n) => n.file !== SCAFFOLD_FILE && !n.id.startsWith('rest.'));
const spoken = (n: (typeof mine)[number]) => n.ops.filter((o) => o.t === 'say' || o.t === 'voice');

describe('the short story', () => {
  it('is sound: names, ways out, and every decree within reach', () => expect(lint(story, script, plates).errors).toEqual([]));
  it('plays every recorded run to its ending, offers every decree, and has nothing nobody can read', () => {
    const seen = new Set<string>();
    const options = new Set<string>();
    const failures: string[] = [];
    fixtures.runs.forEach((r, i) => {
      const g = new Game(story, script, newState(r.seed));
      g.forceChecks = i % 2 ? 'fail-first' : 'pass';
      g.begin();
      try {
        new AutoPlayer(g, { explore: i % 3 === 0, reverse: i % 2 === 1, onDay: (day) => {
          hearEveryone(day, i % 2);
          // Knock once more at a door that has already opened.
          for (const l of LEADS[day.arcId!]!) if (l.door && !day.inConversation) {
            if (day.s.loc !== l.loc) day.travel(l.loc);
            day.look(l.door);
            while (day.next().kind !== 'end');
          }
        } }).play(r.choices.split(' '));
        if (!g.finished) throw new Error('no ending');
      } catch (err) {
        failures.push(`run ${i}: ${(err as Error).message}`);
      }
      for (const id of Object.keys(g.s.seen)) seen.add(id);
      for (const x of g.s.decided) options.add(`${x.arc}/${x.option}`);
    });
    expect(failures).toEqual([]);
    expect(options.size).toBe(story.arcs.reduce((n, arc) => n + arc.options.length, 0));
    expect(mine.filter((n) => !seen.has(n.id)).map((n) => n.id)).toEqual([]);
  });
  it('lets people talk, but not for long: few lines, one voice at most, few choices', () => {
    for (const n of mine) {
      if (n.id.startsWith('walkaway') || n.id.startsWith('years')) continue;
      const lines = spoken(n);
      expect(new Set(lines.filter((l) => !l.cond)).size, n.id).toBeLessThanOrEqual(5);
      expect(lines.filter((l) => l.t === 'voice').length, n.id).toBeLessThanOrEqual(1);
      for (const l of lines) expect(l.text.split(/\s+/).length, `${n.id}: ${l.text}`).toBeLessThanOrEqual(48);
      // One box each, even beside a portrait: nobody's line is cut in two.
      for (const l of lines) expect(wrap(l.text, 374).length, `${n.id}: ${l.text}`).toBeLessThanOrEqual(5);
      const talk = n.choices.filter((x) => !x.decide && !x.check && x.to !== 'END');
      expect(talk.length, n.id).toBeLessThanOrEqual(2);
    }
  });
  it.each(Object.keys(LEADS))('%s: one decree is open at once, and people open the others', (arc) => {
    const hub = mine.find((n) => n.choices.some((x) => x.decide?.arc === arc))!;
    const decrees = hub.choices.filter((x) => x.decide);
    expect(decrees).toHaveLength(story.arcs.find((x) => x.id === arc)!.options.length);
    expect(decrees.filter((x) => !x.needs && !x.cond)).toHaveLength(1);
    const wanted = new Set(hub.choices.flatMap((x) => (x.needs ? [x.needs.name] : [])));
    expect(new Set(LEADS[arc]!.map((l) => l.knows))).toEqual(wanted);
  });
  it.each(Object.keys(LEADS))('%s: once everybody is heard, somebody will not let it go, once, and then it is the Ruler\'s to sign', (arc) => {
    const hub = mine.find((n) => n.choices.some((x) => x.decide?.arc === arc))!;
    const jump = hub.ops[0]!;
    expect(jump.t).toBe('jump');
    if (jump.t !== 'jump') return;
    const press = script.nodes.get(jump.to)!;
    expect(press.id).toMatch(/\.press$/);
    expect(press.goto).toBe(hub.id);
    expect(spoken(press).length).toBeGreaterThan(1);
  });
  it('gives everybody something short to say when the Ruler comes back', () => {
    for (const st of STAGING)
      for (const c of st.cast) {
        const id = c.who === st.presenter ? `arc.${st.arc}.scene` : c.node!;
        const first = script.nodes.get(id)!;
        const back = first.ops.find((o) => o.t === 'jump');
        expect(back, id).toBeDefined();
        if (back?.t === 'jump') expect(spoken(script.nodes.get(back.to)!).length, back.to).toBeLessThanOrEqual(1);
      }
    for (const l of Object.values(LEADS).flat()) {
      const n = mine.find((x) => x.ops.some((o) => o.t === 'cmd' && o.name === 'set' && o.args[0] === l.knows))!;
      // Noor's door opens in the middle of a talk; the node before it asks.
      if (!l.door) expect(n.ops[0]!.t, n.id).toBe('jump');
    }
  });
  it('finds everyone it sends the Ruler to where it says they are, and their talk opens the decree', () => {
    const heard = new Set<string>();
    for (const [i, r] of fixtures.runs.entries()) {
      if (i % 3) continue;
      const g = new Game(story, script, newState(r.seed));
      g.forceChecks = 'pass';
      g.begin();
      new AutoPlayer(g, {
        explore: false,
        onDay: (day) => {
          if (day.inConversation) return;
          const arc = day.arcId!;
          const missing = new Set(LEADS[arc]!.map((l) => l.knows));
          for (const l of leadsNow(day)) missing.delete(l.knows);
          // Hollis keeps away from a Ruler who never heard him out; v1 closes that decree too.
          if (arc === 'bank-suspicion' && day.name('locked.bank-suspicion/ask')) missing.delete('bs_hollis');
          expect([...missing], `${arc}, run ${r.seed}`).toEqual([]);
          // One thing to do at a time: the owner of the matter, then the others, then back.
          const says = (kind: string): void => {
            const step = nextStep(day)!;
            expect(step.kind, `${arc}, run ${r.seed}`).toBe(kind);
            for (const l of LOC_IDS) expect(8 + measure(stepLine(step, l)) + 8, stepLine(step, l)).toBeLessThanOrEqual(BASE_W);
          };
          says('first');
          expect(nextStep(day)!.at[0]!.who).toBe(day.staging!.presenter);
          if (day.s.loc !== day.staging!.loc) day.travel(day.staging!.loc);
          day.talk(day.staging!.presenter);
          for (let b = day.next(); b.kind !== 'end'; b = day.next()) if (b.kind === 'choices') day.pick(b.choices.at(-1)!.index);
          says('hear');
          for (const k of hearEveryone(day)) heard.add(k);
          says('decide');
          expect(leadsNow(day)).toEqual([]);
        },
      }).play(r.choices.split(' '));
    }
    expect(heard.size).toBe(new Set(Object.values(LEADS).flat().map((l) => l.knows)).size);
  });
});
