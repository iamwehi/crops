import { availableOptions, lockReason } from './conditions';
import { mulberry32, randInt } from './rng';
import { applyOption, initialState } from './state';
import { getArc, getOption, resolveAct, type Story } from './story';
import type { Arc, GameState, Option, TreeNode } from './types';
import { walkaway, type WalkawayResult } from './walkaway';

/** Where a node sits in the story: act, the act's arcs, and the slot within them. */
interface Position {
  act: number;
  actArcs: string[];
  slot: number;
}

/** First playable position at or after act `from`, given the state when it begins. */
function startOfAct(story: Story, from: number, state: GameState): Position | null {
  for (let act = from; act < story.acts.length; act++) {
    const actArcs = resolveAct(story, act, state);
    if (actArcs.length) return { act, actArcs, slot: 0 };
  }
  return null;
}

/** Nodes from the root down to (and including) `node`. */
export function pathTo(node: TreeNode): TreeNode[] {
  const path: TreeNode[] = [];
  for (let n: TreeNode | null = node; n; n = n.parent) path.push(n);
  return path.reverse();
}

export function createRoot(story: Story): TreeNode {
  const state = initialState();
  const pos = startOfAct(story, 0, state);
  if (!pos) throw new Error('Story has no playable arcs');
  return {
    id: 'root',
    arcId: pos.actArcs[0] as string,
    depth: 0,
    ...pos,
    state,
    children: new Map(),
    parent: null,
  };
}

/** Options the player can actually pick at a node. */
export function nodeOptions(node: TreeNode, story: Story): Option[] {
  return availableOptions(node.state, getArc(story, node.arcId));
}

/**
 * The node reached by picking `optionId` at `node`, created on first access.
 * The next arc is the next slot of the act; after the last slot, the next act
 * is resolved from the state at that moment (so arc variants can react to every
 * earlier choice). Returns null after the last arc of the last act: the
 * walkaway test follows. Throws if the option is locked.
 */
export function getOrCreateChild(node: TreeNode, optionId: string, story: Story): TreeNode | null {
  const arc = getArc(story, node.arcId);
  const optionIndex = arc.options.findIndex((o) => o.id === optionId);
  const option = arc.options[optionIndex];
  if (!option) throw new Error(`Arc "${arc.id}" has no option "${optionId}"`);
  const locked = lockReason(node.state, option);
  if (locked) throw new Error(`Option "${arc.id}/${optionId}" is locked: ${locked}`);

  const existing = node.children.get(optionId);
  if (existing) return existing;

  const state = applyOption(node.state, option);
  const pos: Position | null =
    node.slot + 1 < node.actArcs.length
      ? { act: node.act, actArcs: [...node.actArcs], slot: node.slot + 1 }
      : startOfAct(story, node.act + 1, state);
  if (!pos) return null;

  const child: TreeNode = {
    id: `${node.id}/${optionIndex}`,
    arcId: pos.actArcs[pos.slot] as string,
    depth: node.depth + 1,
    ...pos,
    state,
    children: new Map(),
    parent: node,
  };
  node.children.set(optionId, child);
  return child;
}

/** Visit every node that has been created under (and including) `node`. */
export function forEachNode(node: TreeNode, fn: (n: TreeNode) => void): void {
  fn(node);
  for (const child of node.children.values()) forEachNode(child, fn);
}

/** Number of decisions in a full run if every act resolves all its slots. */
export function plannedLength(story: Story): number {
  return story.acts.reduce((n, a) => n + a.slots.length, 0);
}

// ---------------------------------------------------------------------------
// Runs: one playthrough walking down the tree.
// ---------------------------------------------------------------------------

export interface Step {
  node: TreeNode;
  arc: Arc;
  option: Option;
}

export interface Run {
  /** Decides how the walkaway test plays out (death, catastrophe). The story itself is authored. */
  seed: number;
  story: Story;
  root: TreeNode;
  /** Node awaiting a choice, or null once every act is decided. */
  current: TreeNode | null;
  steps: Step[];
  /** states[0] is the initial state; states[i] is the state after i decisions. */
  states: GameState[];
  /** Set once the last decision is made. */
  walkaway: WalkawayResult | null;
}

export function startRun(seed: number, story: Story): Run {
  const root = createRoot(story);
  return { seed, story, root, current: root, steps: [], states: [root.state], walkaway: null };
}

export function isFinished(run: Run): boolean {
  return run.current === null;
}

export function finalState(run: Run): GameState {
  return run.states[run.states.length - 1] as GameState;
}

/** Decide the current arc. Mutates the run (and lazily the tree). Throws if locked or finished. */
export function choose(run: Run, optionId: string): void {
  const node = run.current;
  if (!node) throw new Error('Run is already finished');
  const arc = getArc(run.story, node.arcId);
  const option = getOption(arc, optionId);
  const next = getOrCreateChild(node, optionId, run.story); // validates the lock
  node.chosenOptionId = optionId;
  run.steps.push({ node, arc, option });
  run.states.push(next ? next.state : applyOption(node.state, option));
  run.current = next;
  if (!next) run.walkaway = walkaway(finalState(run), run.story, run.seed);
}

/** Play a whole sequence of option ids from a fresh run. */
export function playChoices(seed: number, story: Story, optionIds: readonly string[]): Run {
  const run = startRun(seed, story);
  for (const id of optionIds) choose(run, id);
  return run;
}

/** Play greedily: at each arc pick the open option with the highest score (first wins ties). */
export function playGreedy(seed: number, story: Story, score: (o: Option) => number): Run {
  const run = startRun(seed, story);
  while (run.current) {
    const open = nodeOptions(run.current, story);
    const best = open.reduce((a, b) => (score(b) > score(a) ? b : a));
    choose(run, best.id);
  }
  return run;
}

// ---------------------------------------------------------------------------
// Designer tool: sampling and counting.
// ---------------------------------------------------------------------------

/**
 * `n` random playthroughs (uniform over open options at each arc), each with
 * its own walkaway seed. Deterministic for a given `seed`.
 */
export function samplePaths(seed: number, story: Story, n: number): Run[] {
  const rng = mulberry32(seed);
  const runs: Run[] = [];
  for (let i = 0; i < n; i++) {
    const run = startRun((seed + Math.imul(i + 1, 2654435761)) >>> 0, story);
    while (run.current) {
      const open = nodeOptions(run.current, story);
      choose(run, (open[randInt(rng, open.length)] as Option).id);
    }
    runs.push(run);
  }
  return runs;
}

/** Exact number of distinct complete paths through the story (DFS, nothing kept in memory). */
export function countPaths(story: Story): number {
  const walk = (node: TreeNode): number => {
    let total = 0;
    for (const o of nodeOptions(node, story)) {
      const child = getOrCreateChild(node, o.id, story);
      total += child ? walk(child) : 1;
      node.children.delete(o.id); // don't keep the tree
    }
    return total;
  };
  return walk(createRoot(story));
}

/** How often each gated option is offered and how often it is locked, over a set of runs. */
export interface LockStat {
  arcId: string;
  optionId: string;
  shown: number;
  locked: number;
  reasons: Map<string, number>;
}

export function lockStats(runs: readonly Run[]): LockStat[] {
  const stats = new Map<string, LockStat>();
  for (const run of runs) {
    for (const step of run.steps) {
      for (const o of step.arc.options) {
        if (!o.requires?.length) continue;
        const key = `${step.arc.id}/${o.id}`;
        const s = stats.get(key) ?? { arcId: step.arc.id, optionId: o.id, shown: 0, locked: 0, reasons: new Map() };
        s.shown++;
        const why = lockReason(step.node.state, o);
        if (why) {
          s.locked++;
          s.reasons.set(why, (s.reasons.get(why) ?? 0) + 1);
        }
        stats.set(key, s);
      }
    }
  }
  return [...stats.values()];
}
