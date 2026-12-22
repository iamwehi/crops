import { resolveImpact } from './catastrophe';
import { meets, meetsAll } from './conditions';
import { hash, pickWeighted, rngFor } from './rng';
import { applyEffects } from './state';
import type { Story } from './story';
import {
  AXES,
  type Axis,
  type Catastrophe,
  type Character,
  type GameState,
  type ImpactResult,
  type Successor,
  type SuccessorId,
} from './types';

// Successor selection ---------------------------------------------------------

/** An axis at or below this value produces the matching tyrant successor. */
export const TYRANT_AXIS = -3;
/** A steward needs every axis at or above this… */
export const STEWARD_MIN_AXIS = 1;
/** …and at most this many tools left lying around. */
export const STEWARD_MAX_TOOLS = 2;
/** When several axes are equally bad, this order decides (privacy first: Big Brother is the classic). */
export const AXIS_PRIORITY: readonly Axis[] = ['pr', 'cr', 'se', 'os'];

const TYRANT_BY_AXIS: Record<Axis, SuccessorId> = {
  pr: 'big-brother',
  cr: 'ministry-of-truth',
  os: 'vendor-king',
  se: 'strongman',
};

// Verdict ---------------------------------------------------------------------

/** Passed: a steward, and the catastrophe landed at most this hard. */
export const PASS_MAX_MULTIPLIER = 0.75;
/** Failed: a tyrant, or the catastrophe landed at least this hard. */
export const FAIL_MIN_MULTIPLIER = 1.25;

export type VerdictId = 'passed' | 'shaken' | 'failed';

export const VERDICTS: Record<VerdictId, { title: string; text: string }> = {
  passed: {
    title: 'Walkaway test: passed',
    text: 'The city walked on without you. Nobody had to be good for it to stay free, and it was strong enough to take the blow.',
  },
  shaken: {
    title: 'Walkaway test: shaken',
    text: 'The city survived without you, but only just. A few levers were left within reach, or a few defenses were missing.',
  },
  failed: {
    title: 'Walkaway test: failed',
    text: 'Without you, the city became what your tools allowed. Whatever you meant by them, your successor meant something else.',
  },
};

export interface WalkawayResult {
  death: string;
  /** State when the ruler dies. */
  before: GameState;
  successor: Successor;
  successorName: string;
  successorText: string;
  elected: boolean;
  /** Tools the successor inherits, and the safeguards that bind them. */
  tools: string[];
  safeguards: string[];
  catastrophe: Catastrophe;
  /** True when the catastrophe was not chance but followed from the ruler's choices (`certainIf`). */
  certain: boolean;
  impact: ImpactResult;
  /** State after the catastrophe. */
  after: GameState;
  epilogues: Array<{ character: Character; text: string }>;
  verdict: VerdictId;
}

export function toolsOf(state: GameState, story: Story): string[] {
  return state.flags.filter((f) => story.flags[f]?.kind === 'tool');
}

export function safeguardsOf(state: GameState, story: Story): string[] {
  return state.flags.filter((f) => story.flags[f]?.kind === 'safeguard');
}

/** Who inherits the city: the tyrant of your worst-neglected value, a steward, or an opportunist. */
export function selectSuccessor(state: GameState, story: Story): SuccessorId {
  const tools = toolsOf(state, story).length;
  if (AXES.every((a) => state[a] >= STEWARD_MIN_AXIS) && tools <= STEWARD_MAX_TOOLS) return 'steward';
  const worst = [...AXIS_PRIORITY].sort((a, b) => state[a] - state[b])[0] as Axis; // stable: ties keep priority order
  if (state[worst] <= TYRANT_AXIS) return TYRANT_BY_AXIS[worst];
  return 'opportunist';
}

/**
 * Which catastrophe strikes after the successor takes over. A catastrophe whose
 * `certainIf` holds always strikes (the first one, in content order);
 * otherwise a seeded, weighted draw among the eligible ones.
 */
export function selectCatastrophe(state: GameState, story: Story, seed: number): Catastrophe {
  const eligible = story.catastrophes.filter((c) => meetsAll(state, c.requires));
  const certain = eligible.find((c) => c.certainIf?.length && meetsAll(state, c.certainIf));
  if (certain) return certain;
  return pickWeighted(rngFor(seed, 'catastrophe'), eligible, (c) => c.weight ?? 1);
}

export function verdictFor(successor: SuccessorId, impact: ImpactResult): VerdictId {
  const tyrant = successor !== 'steward' && successor !== 'opportunist';
  if (tyrant || impact.multiplier >= FAIL_MIN_MULTIPLIER) return 'failed';
  if (successor === 'steward' && impact.multiplier <= PASS_MAX_MULTIPLIER) return 'passed';
  return 'shaken';
}

/**
 * Act 5. The ruler dies; a successor takes the city with every tool and limit
 * the ruler left; later a catastrophe strikes the successor's city. Pure and
 * deterministic for (state, seed).
 */
export function walkaway(state: GameState, story: Story, seed: number): WalkawayResult {
  const death = story.deaths[hash(seed, 'death') % story.deaths.length] as string;
  const successorId = selectSuccessor(state, story);
  const successor = story.successorById.get(successorId) as Successor;
  const person = successor.people.find((p) => !p.when || meets(state, p.when)) ?? successor.people[successor.people.length - 1]!;
  // Facts that hold once this person rules (story flags only) apply to everything that happens after the death.
  const ruled: GameState = person.setsFlags?.length ? { ...state, flags: [...new Set([...state.flags, ...person.setsFlags])].sort() } : state;
  const catastrophe = selectCatastrophe(ruled, story, seed);
  const impact = resolveImpact(ruled, catastrophe);
  const after = applyEffects(state, impact.damage);

  const epilogues = story.characters.map((character) => {
    const e = story.epilogues.find(
      (x) =>
        x.character === character.id &&
        (!x.successor || x.successor.includes(successorId)) &&
        (!x.when || meets(state, x.when)),
    );
    return { character, text: e?.text ?? '' };
  });

  return {
    death,
    before: state,
    successor,
    successorName: person.name,
    successorText: person.text,
    elected: state.flags.includes('elections'),
    tools: toolsOf(state, story),
    safeguards: safeguardsOf(state, story),
    catastrophe,
    certain: !!catastrophe.certainIf?.length && meetsAll(ruled, catastrophe.certainIf),
    impact,
    after,
    epilogues,
    verdict: verdictFor(successorId, impact),
  };
}
