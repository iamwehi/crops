import { describe, expect, it } from 'vitest';
import { CONTENT, loadStory } from '../content';
import { resolveImpact } from './catastrophe';
import { lockReason, meets } from './conditions';
import { hash, mulberry32, parseSeed, pickWeighted } from './rng';
import { applyOption, cropsAverage, initialState } from './state';
import { characterStatus, getArc, makeStory, resolveAct, type StoryContent } from './story';
import {
  choose,
  cluesFor,
  countPaths,
  createRoot,
  getOrCreateChild,
  lockStats,
  nodeChoices,
  nodeOptions,
  plannedLength,
  playChoices,
  playGreedy,
  samplePaths,
  startRun,
  type Run,
} from './tree';
import { AXES, HOME, type GameState, type Option } from './types';
import { selectCatastrophe, selectSuccessor, verdictFor, walkaway } from './walkaway';

const story = loadStory();

/** Sum of an option's effects on the four CROPS axes. */
const cropsScore = (o: Option) => AXES.reduce((t, a) => t + (o.effects[a] ?? 0), 0);

const state = (over: Partial<GameState> = {}): GameState => ({ ...initialState(), ...over });

const clone = (): StoryContent => structuredClone(CONTENT);

// The two extremes, played deterministically.
const CROPS_PATH = ['release', 'open-payments', 'sign', 'elections', 'audit', 'publish', 'comment', 'talk', 'sensors', 'trial', 'simplify', 'ask'];
const CONTROL_PATH = ['detain', 'question', 'rigged', 'certificate', 'deport', 'pass', 'messages', 'build', 'punish', 'grant', 'arrest'];

describe('rng', () => {
  it('mulberry32 is deterministic and in [0, 1)', () => {
    const a = mulberry32(42);
    const b = mulberry32(42);
    for (let i = 0; i < 100; i++) {
      const x = a();
      expect(x).toBe(b());
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThan(1);
    }
  });

  it('parseSeed keeps integers and hashes strings', () => {
    expect(parseSeed('123')).toBe(123);
    expect(parseSeed('hello')).toBe(parseSeed('hello'));
    expect(parseSeed('hello')).not.toBe(parseSeed('world'));
  });

  it('pickWeighted respects weights', () => {
    const rng = mulberry32(1);
    const picks = Array.from({ length: 2000 }, () => pickWeighted(rng, ['a', 'b'], (x) => (x === 'a' ? 3 : 1)));
    const a = picks.filter((x) => x === 'a').length / picks.length;
    expect(a).toBeGreaterThan(0.68);
    expect(a).toBeLessThan(0.82);
  });
});

describe('content validation', () => {
  it('the shipped story is valid', () => {
    expect(() => loadStory()).not.toThrow();
  });

  it('rejects an unknown flag', () => {
    const c = clone();
    c.arcs[0]!.options[0]!.setsFlags = ['no_such_flag'];
    expect(() => makeStory(c)).toThrow(/unknown flag/);
  });

  it('rejects an arc whose options could all be locked', () => {
    const c = clone();
    for (const o of c.arcs[0]!.options) o.requires = [{ flag: 'elections', reason: 'x' }];
    expect(() => makeStory(c)).toThrow(/without requirements/);
  });

  it('rejects a gated option without a reason', () => {
    const c = clone();
    c.arcs[0]!.options[0]!.requires = [{ flag: 'elections' }];
    expect(() => makeStory(c)).toThrow(/reason/);
  });

  it('rejects an arc that is in no act, and an unknown character', () => {
    const c = clone();
    c.acts[0]!.slots.pop();
    expect(() => makeStory(c)).toThrow(/not in any act/);
    const d = clone();
    d.arcs[0]!.characters = ['nobody'];
    expect(() => makeStory(d)).toThrow(/unknown character/);
  });

  it('rejects a missing successor and a character without a fallback epilogue', () => {
    const c = clone();
    c.successors = c.successors.filter((s) => s.id !== 'steward');
    expect(() => makeStory(c)).toThrow(/Missing successor/);
    const d = clone();
    d.epilogues = d.epilogues.filter((e) => !(e.character === 'dace' && !e.when && !e.successor));
    expect(() => makeStory(d)).toThrow(/fallback epilogue/);
  });

  it('requires a catastrophe that can always strike', () => {
    const c = clone();
    for (const x of c.catastrophes) x.requires = [{ flag: 'elections' }];
    expect(() => makeStory(c)).toThrow(/always strike/);
  });

  it('every character appears in at least one arc', () => {
    for (const ch of story.characters) expect(story.arcs.some((a) => a.characters.includes(ch.id))).toBe(true);
  });
});

describe('story structure', () => {
  it('has four playable acts, one per CROPS axis, with 12 decisions', () => {
    expect(story.acts.map((a) => a.axis)).toEqual(['cr', 'os', 'pr', 'se']);
    expect(plannedLength(story)).toBe(12);
  });

  it('every complete run makes 12 decisions through the acts in order, or 11 if Noor was detained', () => {
    for (const run of samplePaths(3, story, 300)) {
      const detained = run.steps[0]!.option.id === 'detain';
      expect(run.steps).toHaveLength(detained ? 11 : 12);
      const acts = run.steps.map((s) => s.node.act);
      expect(acts).toEqual(detained ? [0, 0, 0, 1, 1, 1, 2, 2, 3, 3, 3] : [0, 0, 0, 0, 1, 1, 1, 2, 2, 3, 3, 3]);
      expect(run.steps.some((s) => s.arc.id === 'bank-account')).toBe(!detained);
      expect(run.walkaway).not.toBeNull();
    }
  });

  it('nobody asks for a bank account for a woman in a cell: detaining Noor drops that arc', () => {
    const run = startRun(1, story);
    expect(run.current!.actArcs).toEqual(['papers-please', 'bank-account', 'teo-bill', 'brandt-elections']);
    choose(run, 'detain');
    expect(run.current!.arcId).toBe('teo-bill');
    expect(run.current!.actArcs).toEqual(['papers-please', 'teo-bill', 'brandt-elections']);
    const free = startRun(1, story);
    choose(free, 'release');
    expect(free.current!.arcId).toBe('bank-account');
  });

  it('the whole act is known when it starts, so the player can preview every arc', () => {
    const run = playChoices(1, story, ['release', 'open-payments', 'sign', 'elections']);
    const node = run.current!;
    expect(node.act).toBe(1);
    expect(node.actArcs).toEqual(['railway-audit', 'noor-castellan', 'brandt-law']);
    choose(run, 'audit');
    expect(run.current!.actArcs).toEqual(node.actArcs);
    expect(run.current!.arcId).toBe('noor-castellan');
  });

  it('arc variants react to earlier acts: detaining Noor brings Castellan to your door', () => {
    expect(resolveAct(story, 1, state({ flags: ['noor_detained'] }))).toContain('castellan-favor');
    expect(resolveAct(story, 1, state({ flags: ['noor_free'] }))).toContain('noor-castellan');
  });

  it('Teo only comes to you himself if you listened and never read his messages', () => {
    expect(resolveAct(story, 3, state({ flags: ['teo_trusts_you'] }))[0]).toBe('teo-truth');
    expect(resolveAct(story, 3, state({ flags: ['teo_heard'] }))[0]).toBe('teo-truth');
    expect(resolveAct(story, 3, state({ flags: ['teo_heard', 'teo_betrayed'] }))[0]).toBe('teo-caught');
    expect(resolveAct(story, 3, state({ flags: ['teo_ignored'] }))[0]).toBe('teo-caught');
  });

  it('character status lines follow the story', () => {
    const noor = story.characterById.get('noor')!;
    expect(characterStatus(noor, initialState())).toBe('Selling bread at the market');
    expect(characterStatus(noor, state({ flags: ['noor_detained', 'noor_deported'] }))).toMatch(/Deported/);
  });
});

describe('determinism', () => {
  it('the same seed and choices give the same walkaway', () => {
    const a = playChoices(99, story, CROPS_PATH);
    const b = playChoices(99, story, CROPS_PATH);
    expect(a.states).toEqual(b.states);
    expect(a.walkaway!.catastrophe.id).toBe(b.walkaway!.catastrophe.id);
    expect(a.walkaway!.death).toBe(b.walkaway!.death);
  });

  it('different seeds vary the catastrophe and death, not the story', () => {
    const cats = new Set<string>();
    const deaths = new Set<string>();
    for (let seed = 1; seed <= 40; seed++) {
      const r = playChoices(seed, story, CROPS_PATH);
      cats.add(r.walkaway!.catastrophe.id);
      deaths.add(r.walkaway!.death);
      expect(r.steps.map((s) => s.arc.id)).toEqual(playChoices(1, story, CROPS_PATH).steps.map((s) => s.arc.id));
    }
    expect(cats.size).toBeGreaterThan(2);
    expect(deaths.size).toBeGreaterThan(1);
  });

  it('samplePaths is deterministic', () => {
    const ids = (rs: Run[]) => rs.map((r) => r.steps.map((s) => s.option.id).join(',') + r.walkaway!.catastrophe.id);
    expect(ids(samplePaths(5, story, 50))).toEqual(ids(samplePaths(5, story, 50)));
  });

  it('the tree is built lazily and reused', () => {
    const root = createRoot(story);
    const a = getOrCreateChild(root, 'release', story);
    expect(getOrCreateChild(root, 'release', story)).toBe(a);
    expect(root.children.size).toBe(1);
  });
});

describe('locks across acts', () => {
  it('backing Ruth means the treasury cannot pay Noor later', () => {
    const run = playChoices(1, story, ['release', 'back-ruth', 'sign', 'elections', 'audit']);
    const arc = getArc(story, run.current!.arcId);
    const hire = arc.options.find((o) => o.id === 'hire')!;
    expect(lockReason(run.current!.state, hire)).toMatch(/no bank account/);
    expect(() => choose(run, 'hire')).toThrow(/locked/);
  });

  it("you can't read Teo's messages in a city of open, encrypted software", () => {
    const run = playChoices(1, story, CROPS_PATH.slice(0, 7));
    expect(run.current!.arcId).toBe('teo-parents');
    expect(nodeOptions(run.current!, story).map((o) => o.id)).not.toContain('messages');
    const control = playChoices(1, story, CONTROL_PATH.slice(0, 6));
    expect(nodeOptions(control.current!, story).map((o) => o.id)).toContain('messages');
  });

  it("Brandt's unreadable law makes an open trial impossible", () => {
    const run = playChoices(1, story, CONTROL_PATH.slice(0, 8));
    const trial = getArc(story, run.current!.arcId).options.find((o) => o.id === 'trial')!;
    expect(lockReason(run.current!.state, trial)).toMatch(/classified/);
  });

  it('privacy-preserving sensors need code someone can check', () => {
    const sensors = getArc(story, 'camera-grid').options.find((o) => o.id === 'sensors')!;
    expect(lockReason(state(), sensors)).toMatch(/Nobody could check/);
    expect(lockReason(state({ flags: ['audited_railway'] }), sensors)).toBeNull();
  });

  it('every gated option is sometimes open and sometimes locked', () => {
    for (const s of lockStats(samplePaths(11, story, 2000))) {
      expect(s.locked, `${s.arcId}/${s.optionId} never locks`).toBeGreaterThan(0);
      expect(s.locked, `${s.arcId}/${s.optionId} always locks`).toBeLessThan(s.shown);
    }
  });

  it('no run is ever stuck: every arc always has an open option', () => {
    for (const run of samplePaths(13, story, 500)) {
      for (const st of run.steps) expect(nodeOptions(st.node, story).length).toBeGreaterThan(0);
    }
  });
});

describe('walkaway test', () => {
  it('privacy neglected most gives Big Brother; with the camera grid, it is Hollis', () => {
    const s = state({ pr: -6, cr: -3, flags: ['camera_grid'] });
    expect(selectSuccessor(s, story)).toBe('big-brother');
    const w = walkaway(s, story, 1);
    expect(w.successor.title).toBe('Big Brother');
    expect(w.successorName).toBe('Hollis');
  });

  it('each neglected value has its own tyrant', () => {
    expect(selectSuccessor(state({ cr: -5 }), story)).toBe('ministry-of-truth');
    expect(selectSuccessor(state({ os: -5 }), story)).toBe('vendor-king');
    expect(selectSuccessor(state({ se: -5 }), story)).toBe('strongman');
  });

  it('ties go to privacy first', () => {
    expect(selectSuccessor(state({ pr: -4, cr: -4, se: -4, os: -4 }), story)).toBe('big-brother');
  });

  it('a city high on every value with few tools gets a steward; tools spoil it', () => {
    const good = state({ cr: 3, os: 3, pr: 3, se: 3 });
    expect(selectSuccessor(good, story)).toBe('steward');
    expect(selectSuccessor({ ...good, flags: ['camera_grid', 'police_powers', 'decree_power'] }, story)).toBe('opportunist');
  });

  it('the Iron Ward can only win an election that exists', () => {
    for (let seed = 0; seed < 200; seed++) {
      expect(selectCatastrophe(state({ flags: ['brandt_exposed'] }), story, seed).id).not.toBe('iron-ward');
    }
    const withVotes = new Set(Array.from({ length: 200 }, (_, seed) => selectCatastrophe(state({ flags: ['brandt_exposed', 'elections'] }), story, seed).id));
    expect(withVotes.has('iron-ward')).toBe(true);
  });

  it('a rebellion nobody stopped always strikes; an open trial ends it for good', () => {
    for (let seed = 1; seed <= 30; seed++) {
      // CONTROL_PATH charges Teo and buries the logs.
      expect(playChoices(seed, story, CONTROL_PATH).walkaway!.catastrophe.id).toBe('rebellion');
      expect(playChoices(seed, story, CROPS_PATH).walkaway!.catastrophe.id).not.toBe('rebellion');
    }
    // Arrested without trial, or bought off: it may still come back.
    const later = (flag: string) => new Set(Array.from({ length: 300 }, (_, seed) => selectCatastrophe(state({ flags: [flag] }), story, seed).id));
    expect(later('brandt_arrested').has('rebellion')).toBe(true);
    expect(later('brandt_deal').has('rebellion')).toBe(true);
    expect(later('brandt_arrested').size).toBeGreaterThan(1);
  });

  it('the vault hole: left open, it is turned against the city; fixed, it protects', () => {
    const run = (bank: string) => playChoices(1, story, [...CROPS_PATH.slice(0, 11), bank]);
    expect(run('guard').walkaway!.before.flags).toContain('vault_hole');
    expect(run('ask').walkaway!.before.flags).not.toContain('vault_hole');
    const bankRun = story.catastrophes.find((c) => c.id === 'bank-run')!;
    const open = resolveImpact(state({ flags: ['vault_hole'] }), bankRun);
    const fixed = resolveImpact(state({ flags: ['bank_fixed'] }), bankRun);
    expect(open.turned.map((f) => f.label)).toContain('The open vault hole');
    expect(fixed.held.map((f) => f.label)).toContain('A fixed vault');
    expect(open.multiplier).toBeGreaterThan(fixed.multiplier);
  });

  it('nobody rules from a cell: no convicted Brandt, no arrested Hollis', () => {
    for (const run of samplePaths(23, story, 3000)) {
      const w = run.walkaway!;
      const f = w.before.flags;
      if (f.includes('brandt_exposed') || f.includes('brandt_arrested')) expect(w.successorName).not.toBe('Councillor Brandt');
      if (f.includes('hollis_arrested')) expect(w.successorName).not.toBe('Hollis');
    }
  });

  it('a boy you sent to juvenile court does not inherit the city', () => {
    const base = { cr: 3, os: 3, pr: 3, se: 3 };
    expect(walkaway(state({ ...base, flags: ['teo_heard'] }), story, 1).successorName).toBe('Teo');
    const charged = walkaway(state({ ...base, flags: ['teo_heard', 'teo_punished'] }), story, 1);
    expect(charged.successor.id).toBe('steward');
    expect(charged.successorName).toBe('A forgettable councillor');
    expect(charged.epilogues.find((e) => e.character.id === 'teo')!.text).toMatch(/juvenile court/);
  });

  it('Brandt takes the chair only by his deal, and never rebels against himself', () => {
    for (const run of samplePaths(29, story, 3000)) {
      const w = run.walkaway!;
      if (w.successorName === 'Councillor Brandt') {
        expect(w.before.flags).toContain('brandt_deal');
        expect(w.catastrophe.id).not.toBe('rebellion');
      }
      // The rebellion nobody stopped is led by Brandt, so he is not the one it rises against.
      if (w.before.flags.includes('teo_punished')) {
        expect(w.catastrophe.id).toBe('rebellion');
        expect(w.successorName).not.toBe('Councillor Brandt');
      }
      expect(w.before.flags).not.toContain('brandt_rules');
    }
    // A deal with someone else in the chair still leaves the rebellion possible.
    const later = new Set(Array.from({ length: 300 }, (_, seed) => walkaway(state({ pr: -5, flags: ['brandt_deal'] }), story, seed).catastrophe.id));
    expect(later.has('rebellion')).toBe(true);
  });

  it('the CROPS path passes and the control path fails, for every seed', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const good = playChoices(seed, story, CROPS_PATH).walkaway!;
      const bad = playChoices(seed, story, CONTROL_PATH).walkaway!;
      expect(good.successor.id).toBe('steward');
      expect(good.successorName).toBe('Teo');
      expect(good.verdict).toBe('passed');
      expect(bad.verdict).toBe('failed');
      expect(bad.impact.multiplier).toBeGreaterThan(good.impact.multiplier);
    }
  });

  it('greedy CROPS play beats greedy control play', () => {
    const good = playGreedy(1, story, cropsScore).walkaway!;
    const bad = playGreedy(1, story, (o) => -cropsScore(o)).walkaway!;
    expect(good.verdict).toBe('passed');
    expect(bad.verdict).toBe('failed');
  });

  it('only CROPS softens a catastrophe: high-CROPS runs take less of the blow', () => {
    const runs = samplePaths(21, story, 3000);
    const avg = (rs: Run[]) => rs.reduce((t, r) => t + r.walkaway!.impact.multiplier, 0) / rs.length;
    const crops = runs.filter((r) => cropsAverage(r.walkaway!.before) >= 1.5);
    const control = runs.filter((r) => cropsAverage(r.walkaway!.before) <= -0.5);
    expect(crops.length).toBeGreaterThan(100);
    expect(control.length).toBeGreaterThan(100);
    expect(avg(crops)).toBeLessThan(0.8);
    expect(avg(control)).toBeGreaterThan(1.2);
  });

  it('control is tempting: it pays more prosperity and stability while you rule', () => {
    const good = playChoices(1, story, CROPS_PATH).walkaway!.before;
    const bad = playChoices(1, story, CONTROL_PATH).walkaway!.before;
    expect(bad.prosperity + bad.stability).toBeGreaterThan(good.prosperity + good.stability);
  });

  it('epilogues follow the path: a decreed account can be closed, a confession is remembered', () => {
    const decree = playChoices(1, story, ['release', 'order', 'sign', 'elections', ...CROPS_PATH.slice(4)]).walkaway!;
    const noor = decree.epilogues.find((e) => e.character.id === 'noor')!.text;
    expect(noor).not.toMatch(/nobody can|cut her off/);
    const confessed = playChoices(1, story, CROPS_PATH).walkaway!;
    expect(confessed.before.flags).toContain('teo_confessed');
    expect(meets(state({ flags: ['a', 'b'] }), { allOf: ['a', 'b'] })).toBe(true);
    expect(meets(state({ flags: ['a'] }), { allOf: ['a', 'b'] })).toBe(false);
  });

  it('every character gets an epilogue', () => {
    for (const run of samplePaths(17, story, 200)) {
      const w = run.walkaway!;
      expect(w.epilogues).toHaveLength(story.characters.length);
      for (const e of w.epilogues) expect(e.text.length).toBeGreaterThan(0);
    }
  });

  it('verdicts', () => {
    const base = resolveImpact(initialState(), story.catastrophes[0]!);
    const impact = (multiplier: number) => ({ ...base, multiplier });
    expect(verdictFor('steward', impact(0.5))).toBe('passed');
    expect(verdictFor('steward', impact(1))).toBe('shaken');
    expect(verdictFor('opportunist', impact(0.5))).toBe('shaken');
    expect(verdictFor('opportunist', impact(1.3))).toBe('failed');
    expect(verdictFor('big-brother', impact(0.2))).toBe('failed');
  });
});

describe('catastrophe impact', () => {
  it('an empty city takes exactly the full blow', () => {
    const x = story.catastrophes.find((c) => c.id === 'war')!;
    const r = resolveImpact(initialState(), x);
    expect(r.multiplier).toBe(1);
    expect(r.damage).toEqual(x.impact.base);
  });

  it('shields reduce and amplifiers increase the blow, within bounds', () => {
    const x = story.catastrophes.find((c) => c.id === 'great-breach')!;
    const shielded = resolveImpact(state({ os: 5, flags: ['open_gov_software', 'bug_bounty', 'minimal_systems'] }), x);
    const exposed = resolveImpact(state({ flags: ['secret_code', 'vendor_lockin', 'camera_grid', 'message_access', 'police_powers'] }), x);
    expect(shielded.multiplier).toBeLessThan(0.5);
    expect(exposed.multiplier).toBeGreaterThan(1.5);
    expect(exposed.multiplier).toBeLessThanOrEqual(2);
    expect(exposed.damage.pr).toBeLessThan(0);
  });
});

describe('state', () => {
  it('applyOption clamps, and sets and clears flags', () => {
    const s = applyOption(state({ cr: 9, flags: ['speech_licensing'] }), {
      id: 'x',
      label: '',
      description: '',
      effects: { cr: 5 },
      setsFlags: ['free_press_law'],
      clearsFlags: ['speech_licensing'],
    });
    expect(s.cr).toBe(10);
    expect(s.flags).toEqual(['free_press_law']);
  });

  it('hash is stable', () => {
    expect(hash(1, 'death')).toBe(hash(1, 'death'));
  });
});

describe('snapshot', () => {
  it('number of distinct complete paths', () => {
    // Changes whenever content changes; update deliberately.
    expect(countPaths(story)).toBe(591903);
  });

  it('runs can always be completed from a fresh start', () => {
    const run = startRun(1, story);
    while (run.current) choose(run, nodeChoices(run.current, story)[0]!);
    expect(run.walkaway).not.toBeNull();
  });
});

describe('evening walks', () => {
  const ACT_1 = ['release', 'open-payments', 'file', 'elections'];
  const atWalk = (choices = ACT_1) => {
    const run = startRun(1, story);
    for (const id of choices) choose(run, id);
    return run;
  };

  it('the first act ends in a walk, not the next act', () => {
    const run = atWalk();
    expect(run.current!.walk).toEqual({ id: 'walk-1', visited: [] });
    expect(run.current!.act).toBe(0);
    expect(nodeChoices(run.current!, story)).toContain(HOME);
  });

  it('visits change flags but never stats, and add no decision', () => {
    const run = atWalk();
    const before = run.states.at(-1)!;
    choose(run, 'teo-roof');
    const after = run.states.at(-1)!;
    expect(run.states).toHaveLength(5);
    expect(run.steps).toHaveLength(4);
    expect({ ...after, flags: [] }).toEqual({ ...before, flags: [] });
    expect(after.flags).toContain('teo_listened');
    expect(run.visits.map((v) => v.place.id)).toEqual(['teo-roof']);
  });

  it('allows the set number of visits, no repeats, and ends only by going home', () => {
    const run = atWalk();
    choose(run, 'bank');
    expect(nodeChoices(run.current!, story)).not.toContain('bank');
    expect(() => choose(run, 'bank')).toThrow(/can't be visited/);
    choose(run, 'police');
    expect(nodeChoices(run.current!, story)).toEqual([HOME]);
    expect(run.current!.walk).not.toBeNull();
    choose(run, HOME);
    expect(run.current!.walk).toBeNull();
    expect(run.current!.arcId).toBe('railway-audit');
  });

  it('hearing Teo out after filing his law lets him confess in act 4', () => {
    const rest = ['audit', 'publish', 'plain', 'follow', 'refuse'];
    const listened = playChoices(1, story, [...ACT_1, 'teo-roof', HOME, ...rest]);
    const skipped = playChoices(1, story, [...ACT_1, ...rest]);
    expect(listened.current!.actArcs[0]).toBe('teo-truth');
    expect(skipped.current!.actArcs[0]).toBe('teo-caught');
  });

  it('a police file on Teo arrives as a report, and he will not talk', () => {
    const run = atWalk(['release', 'open-payments', 'question', 'elections']);
    expect(run.reports.map((r) => r.report.from)).toEqual(["Sergeant Dace's file on Teo"]);
    choose(run, 'teo-roof');
    expect(run.states.at(-1)!.flags).not.toContain('teo_listened');
    expect(run.visits[0]!.scene.clue).toBeUndefined();
  });

  it('what you learned is recalled when the arc comes up', () => {
    const run = atWalk();
    choose(run, 'bank');
    choose(run, 'freight-yard');
    expect(cluesFor(run, 'bank-suspicion').map((c) => c.text)).toEqual([expect.stringMatching(/light moving in the vault/)]);
    expect(cluesFor(run, 'railway-audit')).toHaveLength(1);
    expect(cluesFor(run, 'teo-parents')).toHaveLength(0);
  });

  it('there is a walk after every act but the last', () => {
    expect(story.walks.map((w) => w.after)).toEqual(story.acts.slice(0, -1).map((a) => a.id));
  });

  // Act 2 siding with Castellan, so Hollis is angry and "Ask Hollis" is locked in act 4.
  const CASTELLAN = ['release', 'open-payments', 'sign', 'elections'];
  const ACT_2 = ['certificate', 'publish', 'plain'];
  const askOpen = (r: ReturnType<typeof playChoices>) => {
    while (r.current && r.current.arcId !== 'bank-suspicion') choose(r, nodeChoices(r.current, story).at(-1)!);
    return nodeOptions(r.current!, story).some((o) => o.id === 'ask');
  };

  it('hearing out an angry Hollis after act 2 lets you ask him about the bank', () => {
    const heard = playChoices(1, story, [...CASTELLAN, ...ACT_2, 'freight-yard', HOME]);
    expect(heard.states.at(-1)!.flags).toEqual(expect.arrayContaining(['hollis_angry', 'hollis_heard']));
    expect(askOpen(heard)).toBe(true);
    expect(askOpen(playChoices(1, story, [...CASTELLAN, ...ACT_2]))).toBe(false);
  });

  it('owning up to having Teo followed lets him confess', () => {
    const act3 = ['audit', 'publish', 'plain', 'follow', 'refuse'];
    // Teo's law filed away and never heard out: only owning up can earn his trust.
    const owned = playChoices(1, story, [...ACT_1, ...act3, 'teo-roof', HOME]);
    const silent = playChoices(1, story, [...ACT_1, ...act3]);
    expect(owned.current!.actArcs[0]).toBe('teo-truth');
    expect(silent.current!.actArcs[0]).toBe('teo-caught');
    // With a police file from act 1 as well, he won't come down.
    const filed = playChoices(1, story, ['release', 'open-payments', 'question', 'elections', ...act3, 'teo-roof', HOME]);
    expect(filed.current!.actArcs[0]).toBe('teo-caught');
  });

  it('the camera grid reports Hollis at the bank, and walking shows the probing is older', () => {
    const run = playChoices(1, story, [...ACT_1, 'audit', 'publish', 'plain', 'talk', 'build', 'bank']);
    expect(run.reports.filter((r) => r.walk.id === 'walk-3').map((r) => r.report.from)).toContain('The camera room, overnight summary');
    const clues = cluesFor(run, 'bank-suspicion').map((c) => c.text);
    expect(clues).toEqual([expect.stringMatching(/didn't show what he was doing/), expect.stringMatching(/months before Hollis/)]);
  });

  it('rejects malformed walks', () => {
    const bad = (edit: (c: StoryContent) => void, msg: RegExp) => {
      const c = clone();
      edit(c);
      expect(() => makeStory(c)).toThrow(msg);
    };
    bad((c) => (c.walks[0]!.after = 'act-se'), /last act/);
    bad((c) => (c.walks[0]!.after = 'nope'), /unknown act/);
    bad((c) => (c.walks[0]!.visits = 99), /visits must be/);
    bad((c) => c.walks[0]!.places[0]!.scenes.pop(), /final scene/);
    bad((c) => (c.walks[0]!.places[0]!.scenes.at(-1)!.setsFlags = ['camera_grid']), /only set story flags/);
    bad((c) => (c.walks[0]!.places[0]!.id = HOME), /reserved/);
    bad((c) => (c.walks[0]!.places[0]!.scenes.at(-1)!.clue!.arcs = ['nope']), /unknown arc/);
  });
});
