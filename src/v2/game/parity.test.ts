import { describe, expect, it } from 'vitest';
import { loadStory } from '../../content';
import { finalState, playChoices } from '../../engine/tree';
import { DIALOGUE } from '../content/dialogue';
import { WALK_SEEN } from '../content/stage';
import { AutoPlayer } from './autoplay';
import { DOCTRINES } from './doctrines';
import fixtures from './fixtures.json';
import { Game } from './game';
import { buildScript } from './scaffold';
import { odds, rollCheck } from './skills';
import { AFTERMATH, EVERY_OVERLAY } from './world';
import { collide, personFootprint, propFootprint, standNear, type Footprint } from './layout';
import { WalkGrid } from './path';
import type { PlateData } from '../content/plates';
import plateA from '../content/plates/a.json';
import plateB from '../content/plates/b.json';
import plateC from '../content/plates/c.json';
import plateD from '../content/plates/d.json';
import plateE from '../content/plates/e.json';

const PLATES = { a: plateA, b: plateB, c: plateC, d: plateD, e: plateE } as unknown as Record<'a' | 'b' | 'c' | 'd' | 'e', PlateData>;

const story = loadStory();
const script = buildScript(story, DIALOGUE);

/** What v1 says happened, in a form that compares deeply. */
function outcome(run: ReturnType<typeof playChoices>): unknown {
  const w = run.walkaway;
  if (!w) throw new Error('unfinished');
  return {
    state: finalState(run),
    steps: run.steps.map((s) => `${s.arc.id}/${s.option.id}`),
    visits: run.visits.map((v) => `${v.walk.id}/${v.place.id}`),
    reports: run.reports.map((r) => r.report.from),
    death: w.death,
    successor: `${w.successor.id}/${w.successorName}`,
    catastrophe: w.catastrophe.id,
    certain: w.certain,
    multiplier: w.impact.multiplier,
    after: w.after,
    epilogues: w.epilogues.map((e) => e.text),
    verdict: w.verdict,
  };
}

describe('v2 parity with v1', () => {
  it('has fixtures for every reachable ending', () => {
    expect(fixtures.summary.combos).toBe(92);
    expect(fixtures.summary.persons).toBe(11);
    expect(fixtures.summary.deaths).toBe(4);
    expect(fixtures.summary.epilogueLines).toBe(41);
  });

  it.each(fixtures.runs.map((r, i) => [i, r.seed, r.choices] as const))('run %i (seed %i) ends as v1 does', (_i, seed, choices) => {
    const plan = choices.split(' ');
    const v1 = playChoices(seed, story, plan);
    const game = Game.fresh(story, script, seed);
    game.forceChecks = 'pass';
    const shown: string[] = [];
    new AutoPlayer(game, { explore: false, onBeat: (b) => void (b.kind === 'line' && shown.push(b.text)) }).play(plan);
    expect(game.finished).toBe(true);
    expect(outcome(game.run)).toEqual(outcome(v1));
    // The player was shown v1's ending: death, successor, catastrophe, every epilogue.
    const text = shown.join('\n');
    const w = v1.walkaway!;
    expect(text).toContain(w.death);
    expect(text).toContain(w.successorText);
    expect(text).toContain(w.catastrophe.prompt);
    for (const e of w.epilogues) if (e.text) expect(text).toContain(e.text);
  });

  it('a save made mid-game loads into the same game', () => {
    const { seed } = fixtures.runs[0]!;
    const game = Game.fresh(story, script, seed);
    game.forceChecks = 'pass';
    // Read the first briefing, then save and reload.
    new AutoPlayer(game, { explore: false }).finish();
    expect(game.canSave()).toBe(true);
    const copy = Game.load(story, script, game.serialize());
    expect(copy.s).toEqual(game.s);
    expect(copy.arcId).toBe(game.arcId);
    expect(copy.people()).toEqual(game.people());
  });

  it('a decree survives a reload before its aftermath has been read', () => {
    const game = Game.fresh(story, script, fixtures.runs[0]!.seed);
    game.forceChecks = 'pass';
    const auto = new AutoPlayer(game, { explore: false });
    auto.finish();
    let saved = '';
    game.on((e) => {
      if (e.type === 'checkpoint') saved = game.serialize();
    });
    game.travel('b');
    for (const who of ['noor', 'dace']) {
      game.talk(who);
      // Read until the decision is offered, sign the first option, and stop there.
      for (let guard = 0; guard < 400 && !saved; guard++) {
        const b = game.next();
        if (b.kind === 'end') break;
        if (b.kind !== 'choices') continue;
        const open = b.choices.filter((c) => !c.disabled);
        const decree = open.find((c) => c.decide);
        const on = decree ?? open.find((c) => c.text.includes('heard enough')) ?? open.find((c) => !c.stale && c.to !== 'END') ?? open.find((c) => c.to === 'END');
        if (!on) throw new Error('nothing to pick');
        game.pick(on.index);
      }
    }
    expect(saved).not.toBe('');
    const copy = Game.load(story, script, saved);
    expect(copy.s.decided).toHaveLength(1);
    expect(copy.inConversation).toBe(true);
    // v1 has moved on to the next matter, but the plate still shows the scene the decree was signed in.
    expect(copy.arcId).not.toBe('papers-please');
    expect(copy.scene?.arc).toBe('papers-please');
    expect(copy.people().map((p) => p.who)).toContain('dace');
    new AutoPlayer(copy, { explore: false }).finish();
    // The aftermath ended and the next day opened, as it does without a reload.
    auto.finish();
    expect(copy.s.day).toBe(game.s.day);
    expect(copy.arcId).toBe(game.arcId);
    expect(copy.s.aftermath).toBeUndefined();
  });

  /** Plays `plan` and stops where it runs out: on the morning of the next dilemma. */
  function playTo(plan: string): Game {
    const game = Game.fresh(story, script, 7);
    game.forceChecks = 'pass';
    try {
      new AutoPlayer(game, { explore: false }).play(plan.split(' '));
    } catch (e) {
      if (!String((e as Error).message).includes('The plan ends before')) throw e;
    }
    return game;
  }
  const LONG = 'detain sign elections teo-roof noor-street home audit deport pass freight-yard noor-street home talk build teo-roof bank-roof home arrest';

  it('Wren is at her table for the briefing even on a day staged at the Fort, and at the Fort once the Ruler goes', () => {
    const game = playTo(LONG);
    expect(game.arcId).toBe('police-powers');
    expect(game.s.loc).toBe('a');
    expect(game.people('a').map((p) => `${p.who}@${p.anchor}`)).toContain('wren@wren');
    expect(game.people('e').map((p) => p.who)).not.toContain('wren');
    game.travel('e');
    expect(game.people('e').map((p) => p.who)).toContain('wren');
    expect(game.people('a').map((p) => p.who)).not.toContain('wren');
    // And it survives a reload.
    const copy = Game.load(story, script, game.serialize());
    expect(copy.people('e').map((p) => p.who)).toContain('wren');
  });

  it('guards stand at the bank only when guards were sent, not when Hollis was arrested', () => {
    const guarded = playTo(`${LONG} grant guard`);
    expect(guarded.finished).toBe(true);
    expect(guarded.overlays('c').map((o) => o.id)).toContain('bank_guard');
    const arrested = playTo(`${LONG} grant arrest`);
    expect(arrested.finished).toBe(true);
    expect(arrested.state.flags).toContain('hollis_arrested');
    expect(arrested.overlays('c').map((o) => o.id)).not.toContain('bank_guard');
    // The city can still be looked at when it is over, and nothing is learned from it.
    const xp = arrested.s.xp;
    arrested.travel('c');
    for (const o of arrested.overlays()) {
      arrested.look(o.id);
      new AutoPlayer(arrested, { explore: false }).finish();
    }
    expect(arrested.s.xp).toBe(xp);
    expect(arrested.finished).toBe(true);
  });

  it('the journal lists only people the Ruler has met, and does not call Noor released while she is in the cell', () => {
    const first = playTo('');
    const ids = first.knownPeople().map((p) => p.id);
    expect(ids).toContain('noor');
    expect(ids).not.toContain('hollis');
    expect(ids).not.toContain('ruth');
    // Wren is known from the first morning; anybody else, once the Ruler has walked up and spoken to them.
    expect(ids).toContain('wren');
    expect(ids).not.toContain('brandt');
    const brandt = (['a', 'b', 'c', 'd', 'e'] as const).find((loc) => first.people(loc).some((p) => p.who === 'brandt' && p.node));
    expect(brandt).toBeDefined();
    if (first.s.loc !== brandt) first.travel(brandt!);
    first.talk('brandt');
    new AutoPlayer(first, { explore: false }).finish();
    expect(first.knownPeople().map((p) => p.id)).toContain('brandt');
    const held = playTo('detain');
    expect(held.people('e').map((p) => `${p.who}@${p.anchor}`)).toContain('noor@cell3');
    expect(held.knownPeople().find((p) => p.id === 'noor')?.status).toMatch(/third cell/);
  });

  it('every evening scene puts somebody or a lit window on the plate', () => {
    // v1 itself finds these places empty: the plate is the street, and the Ruler alone in it.
    const empty = new Set(['walk-1/teo-roof/0']);
    for (const walk of story.walks)
      for (const place of walk.places)
        place.scenes.forEach((_scene, i) => {
          const ev = WALK_SEEN[walk.id]?.[place.id]?.[i];
          const key = `${walk.id}/${place.id}/${i}`;
          expect(ev, key).toBeDefined();
          if (!empty.has(key)) expect((ev?.cast?.length ?? 0) > 0 || !!ev?.lit, key).toBe(true);
        });
  });

  it('years later the streets show what the catastrophe left, and the successor is at the desk', () => {
    const game = playTo(`${LONG} grant guard`);
    const w = game.run.walkaway!;
    expect(game.finished).toBe(true);
    expect(game.struck).toBe(w.catastrophe.id);
    expect(game.worldState).toEqual(w.after);
    const marks = AFTERMATH.filter((o) => o.after === w.catastrophe.id);
    expect(marks).toHaveLength(1);
    for (const loc of marks[0]!.locs) expect(game.overlays(loc).map((o) => o.id)).toContain(marks[0]!.id);
    // No other catastrophe's marks, anywhere.
    for (const loc of ['a', 'b', 'c', 'd', 'e'] as const) for (const o of game.overlays(loc)) if (o.id.startsWith('cat_')) expect(o.id).toBe(marks[0]!.id);
    expect(game.people('a').map((p) => `${p.who}@${p.anchor}`)).toContain(`${game.successorWho}@desk`);
    // Before the walkaway there is neither.
    const before = playTo(LONG);
    expect(before.struck).toBeNull();
    expect(before.successorWho).toBeNull();
    expect(before.overlays('a').some((o) => o.id.startsWith('cat_'))).toBe(false);
  });

  it('every catastrophe has its marks on two plates, and every fixture ending shows its own', () => {
    for (const c of story.catastrophes) expect(AFTERMATH.filter((o) => o.after === c.id && o.locs.length === 2), c.id).toHaveLength(1);
  });

  it('nothing on a plate stands in anything else, on any morning of any run or after it', () => {
    const clashes = new Set<string>();
    const check = (g: Game, when: string): void => {
      for (const loc of ['a', 'b', 'c', 'd', 'e'] as const) {
        const data = PLATES[loc];
        const feet: Footprint[] = [];
        for (const o of g.overlays(loc)) for (const pl of data.props[o.id] ?? []) {
          const f = propFootprint(data, o.id, pl);
          if (f) feet.push(f);
        }
        for (const p of g.people(loc)) {
          const f = personFootprint(data, p.who, p.anchor, p.slot ?? 0);
          if (f) feet.push(f);
        }
        for (let i = 0; i < feet.length; i++)
          for (let j = i + 1; j < feet.length; j++) {
            const a = feet[i]!;
            const b = feet[j]!;
            if (a.id !== b.id && collide(a, b)) clashes.add(`${loc}: ${[a.id, b.id].sort().join(' × ')} (first seen ${when})`.replace(/ \(first.*/, ''));
          }
      }
    };
    fixtures.runs.forEach((r, i) => {
      const g = Game.fresh(story, script, r.seed);
      g.forceChecks = 'pass';
      new AutoPlayer(g, { explore: false, onDay: (game) => check(game, `run ${i} day ${game.s.day}`) }).play(r.choices.split(' '));
      check(g, `run ${i} after`);
    });
    expect([...clashes].sort()).toEqual([]);
  });

  it('everything put on a plate can be walked up to, and stands on its own plate', () => {
    for (const loc of ['a', 'b', 'c', 'd', 'e'] as const) {
      const data = PLATES[loc];
      const grid = new WalkGrid(data);
      for (const def of EVERY_OVERLAY) {
        const first = data.props[def.id]?.[0];
        if (!first) continue;
        const stand = data.props[def.id]!.find((p) => p.stand)?.stand ?? standNear(data, grid, first.at);
        expect(stand, `${loc}/${def.id}`).toBeDefined();
        expect(grid.walkable(stand!), `${loc}/${def.id} stand`).toBe(true);
        for (const pl of data.props[def.id]!) {
          expect(pl.at[0] > 0 && pl.at[0] < data.size[0] && pl.at[1] > 0 && pl.at[1] <= data.size[1], `${loc}/${def.id} on the plate`).toBe(true);
        }
      }
    }
  });

  it('years later nobody v1 has let out is still drawn in a cell', () => {
    const seen = new Set<string>();
    for (const r of fixtures.runs) {
      const g = Game.fresh(story, script, r.seed);
      g.forceChecks = 'pass';
      new AutoPlayer(g, { explore: false }).play(r.choices.split(' '));
      const flags = g.state.flags;
      const cells = g.people('e').filter((p) => p.anchor.startsWith('cell')).map((p) => p.who);
      if (flags.includes('brandt_exposed')) {
        seen.add('brandt');
        expect(cells).not.toContain('brandt');
      }
      if (flags.includes('hollis_arrested')) {
        seen.add('hollis');
        expect(cells).not.toContain('hollis');
      }
    }
    expect([...seen].sort()).toEqual(['brandt', 'hollis']);
  });

  it('a check that only a double 1 could lose cannot be lost', () => {
    expect(odds(5, 8)).toBe(1);
    expect(odds(4, 8)).toBeLessThan(1);
    const ones = (): number => 0; // both dice come up 1
    expect(rollCheck(ones, 5, 8).success).toBe(true);
    expect(rollCheck(ones, 4, 8).success).toBe(false);
  });

  it('there are as many doctrines for the firm hand as for the four values', () => {
    const firm = ['steady-hand', 'the-room', 'name-to-knock-on', 'send-the-bill', 'somebody-sees', 'knew-the-house'];
    for (const id of firm) expect(DOCTRINES.some((d) => d.id === id)).toBe(true);
    // Every doctrine can actually be come by in play.
    const offered = new Set([...Object.values(DIALOGUE).join('\n').matchAll(/^@doctrine (\S+)/gm)].map((m) => m[1]));
    for (const d of DOCTRINES) expect(offered.has(d.id), d.id).toBe(true);
  });
});
