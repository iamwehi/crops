import { meetsAll, requirementFlags } from './conditions';
import {
  AXES,
  STATS,
  type Act,
  type Arc,
  type Catastrophe,
  type Character,
  type Epilogue,
  type FlagDefs,
  type GameState,
  type Option,
  type Requirement,
  type Successor,
  type SuccessorId,
} from './types';

export const MIN_OPTIONS = 2;
export const MAX_OPTIONS = 4;
export const SUCCESSOR_IDS: readonly SuccessorId[] = ['big-brother', 'ministry-of-truth', 'vendor-king', 'strongman', 'steward', 'opportunist'];

export interface StoryContent {
  acts: Act[];
  arcs: Arc[];
  characters: Character[];
  flags: FlagDefs;
  catastrophes: Catastrophe[];
  successors: Successor[];
  epilogues: Epilogue[];
  /** Ways the ruler dies at the start of the walkaway test; one is picked by seed. */
  deaths: string[];
}

export interface Story extends StoryContent {
  arcById: ReadonlyMap<string, Arc>;
  characterById: ReadonlyMap<string, Character>;
  successorById: ReadonlyMap<SuccessorId, Successor>;
}

class ContentError extends Error {}

function fail(msg: string): never {
  throw new ContentError(msg);
}

function checkStats(where: string, effects: object | undefined, integers: boolean): void {
  for (const [key, value] of Object.entries(effects ?? {})) {
    if (!(STATS as readonly string[]).includes(key)) fail(`${where}: unknown stat "${key}"`);
    if (integers && !Number.isInteger(value)) fail(`${where}: "${key}" must be an integer`);
  }
}

function checkReqs(where: string, reqs: readonly Requirement[] | undefined, flags: FlagDefs, needReason: boolean): void {
  for (const r of reqs ?? []) {
    if (needReason && !r.reason) fail(`${where}: every requirement needs a "reason" to show when locked`);
    checkStats(where, r.min, false);
    checkStats(where, r.max, false);
    for (const f of requirementFlags(r)) if (!(f in flags)) fail(`${where}: unknown flag "${f}"`);
  }
}

function checkOption(where: string, o: Option, flags: FlagDefs): void {
  checkStats(where, o.effects, true);
  checkReqs(where, o.requires, flags, true);
  for (const f of [...(o.setsFlags ?? []), ...(o.clearsFlags ?? [])]) if (!(f in flags)) fail(`${where}: unknown flag "${f}"`);
}

/**
 * Validate and index story content. Throws on anything that could break a run:
 * unknown ids or flags, an arc whose options could all be locked, an act that
 * could resolve to no arcs, a catastrophe that could never strike.
 */
export function makeStory(c: StoryContent): Story {
  const { flags } = c;
  const characterById = new Map(c.characters.map((ch) => [ch.id, ch]));
  if (characterById.size !== c.characters.length) fail('Duplicate character id');
  for (const ch of c.characters) for (const s of ch.status) checkReqs(`Character "${ch.id}" status`, s.when ? [s.when] : [], flags, false);

  const arcById = new Map<string, Arc>();
  for (const arc of c.arcs) {
    if (arcById.has(arc.id)) fail(`Duplicate arc id "${arc.id}"`);
    arcById.set(arc.id, arc);
    if (arc.characters.length === 0) fail(`Arc "${arc.id}" needs at least one character`);
    for (const id of arc.characters) if (!characterById.has(id)) fail(`Arc "${arc.id}": unknown character "${id}"`);
    if (arc.options.length < MIN_OPTIONS || arc.options.length > MAX_OPTIONS) {
      fail(`Arc "${arc.id}" must have ${MIN_OPTIONS} to ${MAX_OPTIONS} options, has ${arc.options.length}`);
    }
    if (!arc.options.some((o) => !o.requires?.length)) {
      fail(`Arc "${arc.id}" needs at least one option without requirements, so it can never lock up`);
    }
    const ids = new Set<string>();
    for (const o of arc.options) {
      if (ids.has(o.id)) fail(`Arc "${arc.id}" has duplicate option id "${o.id}"`);
      ids.add(o.id);
      checkOption(`Option "${arc.id}/${o.id}"`, o, flags);
    }
    checkReqs(`Arc "${arc.id}"`, arc.requires, flags, false);
  }

  const used = new Set<string>();
  if (c.acts.length === 0) fail('Need at least one act');
  for (const act of c.acts) {
    if (!AXES.includes(act.axis)) fail(`Act "${act.id}": unknown axis "${act.axis}"`);
    if (act.slots.length === 0) fail(`Act "${act.id}" has no arcs`);
    if (!act.slots.some((slot) => slot.some((id) => !arcById.get(id)?.requires?.length))) {
      fail(`Act "${act.id}" needs a slot with an arc variant without requirements, so the act is never empty`);
    }
    for (const slot of act.slots) {
      if (slot.length === 0) fail(`Act "${act.id}" has an empty slot`);
      for (const id of slot) {
        if (!arcById.has(id)) fail(`Act "${act.id}": unknown arc "${id}"`);
        if (used.has(id)) fail(`Arc "${id}" appears in more than one slot`);
        used.add(id);
      }
    }
  }
  for (const id of arcById.keys()) if (!used.has(id)) fail(`Arc "${id}" is not in any act`);

  if (c.catastrophes.length === 0) fail('Need at least one catastrophe');
  if (!c.catastrophes.some((x) => !x.requires?.length)) fail('Need at least one catastrophe without requirements, so one can always strike');
  for (const x of c.catastrophes) {
    checkReqs(`Catastrophe "${x.id}"`, x.requires, flags, false);
    checkReqs(`Catastrophe "${x.id}" certainIf`, x.certainIf, flags, false);
    checkStats(`Catastrophe "${x.id}" base`, x.impact.base, true);
    for (const f of [...x.impact.shields, ...x.impact.amplifiers]) {
      if (!(f.strength > 0)) fail(`Catastrophe "${x.id}" factor "${f.label}" needs a positive strength`);
      checkReqs(`Catastrophe "${x.id}" factor "${f.label}"`, [f.when], flags, false);
      checkStats(`Catastrophe "${x.id}" factor "${f.label}"`, f.effects, true);
    }
  }

  const successorById = new Map(c.successors.map((s) => [s.id, s]));
  for (const id of SUCCESSOR_IDS) if (!successorById.has(id)) fail(`Missing successor "${id}"`);
  for (const s of c.successors) {
    if (!s.people.length || s.people[s.people.length - 1]?.when) fail(`Successor "${s.id}" needs a final entry without "when"`);
    for (const p of s.people) checkReqs(`Successor "${s.id}"`, p.when ? [p.when] : [], flags, false);
  }
  for (const e of c.epilogues) {
    if (!characterById.has(e.character)) fail(`Epilogue for unknown character "${e.character}"`);
    for (const s of e.successor ?? []) if (!successorById.has(s)) fail(`Epilogue: unknown successor "${s}"`);
    checkReqs(`Epilogue for "${e.character}"`, e.when ? [e.when] : [], flags, false);
  }
  for (const ch of c.characters) {
    if (!c.epilogues.some((e) => e.character === ch.id && !e.when && !e.successor)) {
      fail(`Character "${ch.id}" needs a fallback epilogue (no "when", no "successor")`);
    }
  }
  if (c.deaths.length === 0) fail('Need at least one death text');

  return { ...c, arcById, characterById, successorById };
}

export function getArc(story: Story, id: string): Arc {
  const a = story.arcById.get(id);
  if (!a) throw new Error(`Unknown arc "${id}"`);
  return a;
}

export function getOption(arc: Arc, optionId: string): Option {
  const o = arc.options.find((x) => x.id === optionId);
  if (!o) throw new Error(`Arc "${arc.id}" has no option "${optionId}"`);
  return o;
}

/** The arcs an act plays, given the state when it begins: per slot, the first variant that applies. */
export function resolveAct(story: Story, actIndex: number, state: GameState): string[] {
  const act = story.acts[actIndex];
  if (!act) return [];
  const arcs: string[] = [];
  for (const slot of act.slots) {
    const id = slot.find((x) => meetsAll(state, getArc(story, x).requires));
    if (id) arcs.push(id);
  }
  return arcs;
}

/** Current status line of a character. */
export function characterStatus(character: Character, state: GameState): string {
  return character.status.find((s) => !s.when || meetsAll(state, [s.when]))?.text ?? '';
}
