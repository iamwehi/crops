import { availableOptions, lockReason, meetsAll } from './conditions';
import { mulberry32, randInt } from './rng';
import { applyOption, initialState } from './state';
import { getArc, getOption, getWalk, resolveAct, sceneAt, walkReports, type Story } from './story';
import { HOME, type Arc, type GameState, type Option, type Place, type Report, type Scene, type TreeNode, type Walk, type WalkPosition } from './types';
import { walkaway, type WalkawayResult } from './walkaway';

/** Where a node sits in the story: act, the act's arcs, and the slot within them (or a walk after the act). */
interface Position {
  act: number;
  actArcs: string[];
  slot: number;
  walk: WalkPosition | null;
}

/** First playable position at or after act `from`, given the state when it begins. */
function startOfAct(story: Story, from: number, state: GameState): Position | null {
  for (let act = from; act < story.acts.length; act++) {
    const actArcs = resolveAct(story, act, state);
    if (actArcs.length) return { act, actArcs, slot: 0, walk: null };
  }
  return null;
}

/** What follows the last arc of an act: its evening walk if it has one, else the next act. */
function afterAct(story: Story, act: number, actArcs: readonly string[], state: GameState): Position | null {
  const walk = story.walkAfter.get(story.acts[act]?.id ?? '');
  if (walk) return { act, actArcs: [...actArcs], slot: actArcs.length, walk: { id: walk.id, visited: [] } };
  return startOfAct(story, act + 1, state);
}

/** True when an arc that has not been reached yet no longer applies. */
function isSkipped(story: Story, arcId: string, state: GameState): boolean {
  const skipIf = getArc(story, arcId).skipIf;
  return !!skipIf?.length && meetsAll(state, skipIf);
}

export function isWalk(node: TreeNode): node is TreeNode & { walk: WalkPosition } {
  return node.walk !== null;
}

/** Places still open on a walk node: not visited yet, while visits remain. */
export function openPlaces(node: TreeNode, story: Story): Place[] {
  if (!node.walk) return [];
  const walk = getWalk(story, node.walk.id);
  if (node.walk.visited.length >= walk.visits) return [];
  return walk.places.filter((p) => !node.walk?.visited.includes(p.id));
}

/** Ids the player can pick at a node: open options of an arc, or open places plus going home on a walk. */
export function nodeChoices(node: TreeNode, story: Story): string[] {
  if (node.walk) return [...openPlaces(node, story).map((p) => p.id), HOME];
  return nodeOptions(node, story).map((o) => o.id);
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

/** Options the player can actually pick at an arc node (none on a walk node). */
export function nodeOptions(node: TreeNode, story: Story): Option[] {
  if (node.walk) return [];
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
  if (node.walk) return walkChild(node, node.walk, optionId, story);
  const arc = getArc(story, node.arcId);
  const optionIndex = arc.options.findIndex((o) => o.id === optionId);
  const option = arc.options[optionIndex];
  if (!option) throw new Error(`Arc "${arc.id}" has no option "${optionId}"`);
  const locked = lockReason(node.state, option);
  if (locked) throw new Error(`Option "${arc.id}/${optionId}" is locked: ${locked}`);

  const existing = node.children.get(optionId);
  if (existing) return existing;

  const state = applyOption(node.state, option);
  // Arcs still ahead in this act are dropped if this decision made them moot (`skipIf`).
  const actArcs = node.actArcs.filter((id, i) => i <= node.slot || !isSkipped(story, id, state));
  const pos: Position | null =
    node.slot + 1 < actArcs.length ? { act: node.act, actArcs, slot: node.slot + 1, walk: null } : afterAct(story, node.act, actArcs, state);
  if (!pos) return null;
  return addChild(node, optionId, `${optionIndex}`, pos, state);
}

function addChild(node: TreeNode, choiceId: string, idPart: string, pos: Position, state: GameState): TreeNode {
  const child: TreeNode = {
    id: `${node.id}/${idPart}`,
    arcId: pos.walk ? '' : (pos.actArcs[pos.slot] as string),
    depth: node.depth + 1,
    ...pos,
    state,
    children: new Map(),
    parent: node,
  };
  node.children.set(choiceId, child);
  return child;
}

/**
 * A step on a walk: visiting a place applies its scene's flags and stays on the
 * walk; going home starts the next act. The walk never ends by itself, so the
 * last scene can be read before moving on.
 */
function walkChild(node: TreeNode, at: WalkPosition, choiceId: string, story: Story): TreeNode {
  const existing = node.children.get(choiceId);
  if (existing) return existing;
  if (choiceId === HOME) {
    const pos = startOfAct(story, node.act + 1, node.state);
    if (!pos) throw new Error(`Walk "${at.id}" is followed by no act`);
    return addChild(node, HOME, 'h', pos, node.state);
  }
  const walk = getWalk(story, at.id);
  const index = walk.places.findIndex((p) => p.id === choiceId);
  const place = walk.places[index];
  if (!place) throw new Error(`Walk "${walk.id}" has no place "${choiceId}"`);
  if (!openPlaces(node, story).includes(place)) throw new Error(`Place "${walk.id}/${choiceId}" can't be visited now`);
  const scene = sceneAt(place, node.state);
  const flags = new Set([...node.state.flags, ...(scene.setsFlags ?? [])]);
  const state = { ...node.state, flags: [...flags].sort() };
  const pos: Position = { act: node.act, actArcs: [...node.actArcs], slot: node.slot, walk: { id: at.id, visited: [...at.visited, place.id] } };
  return addChild(node, choiceId, `w${index}`, pos, state);
}

/** Visit every node that has been created under (and including) `node`. */
export function forEachNode(node: TreeNode, fn: (n: TreeNode) => void): void {
  fn(node);
  for (const child of node.children.values()) forEachNode(child, fn);
}

/** Number of decisions in a full run if every act resolves all its slots and no arc is skipped. */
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

/** One place visited on an evening walk. */
export interface Visit {
  node: TreeNode;
  walk: Walk;
  place: Place;
  scene: Scene;
}

export interface Run {
  /** Decides how the walkaway test plays out (death, catastrophe). The story itself is authored. */
  seed: number;
  story: Story;
  root: TreeNode;
  /** Node awaiting a choice, or null once every act is decided. */
  current: TreeNode | null;
  /** Arc decisions only: walks are not decisions about the city. */
  steps: Step[];
  /** Places visited on evening walks, in order. */
  visits: Visit[];
  /** Reports that reached the desk at the start of each walk. */
  reports: Array<{ walk: Walk; report: Report }>;
  /** states[0] is the initial state; states[i] is the state after i decisions (and any walk that followed). */
  states: GameState[];
  /** Set once the last decision is made. */
  walkaway: WalkawayResult | null;
}

export function startRun(seed: number, story: Story): Run {
  const root = createRoot(story);
  return { seed, story, root, current: root, steps: [], visits: [], reports: [], states: [root.state], walkaway: null };
}

export function isFinished(run: Run): boolean {
  return run.current === null;
}

export function finalState(run: Run): GameState {
  return run.states[run.states.length - 1] as GameState;
}

/**
 * Decide the current arc, or on a walk visit a place or go home. Mutates the
 * run (and lazily the tree). Throws if locked, unknown or finished.
 */
export function choose(run: Run, optionId: string): void {
  const node = run.current;
  if (!node) throw new Error('Run is already finished');
  if (node.walk) {
    const next = walkChild(node, node.walk, optionId, run.story);
    node.chosenOptionId = optionId;
    if (optionId !== HOME) {
      const walk = getWalk(run.story, node.walk.id);
      const place = walk.places.find((p) => p.id === optionId) as Place;
      run.visits.push({ node, walk, place, scene: sceneAt(place, node.state) });
      // A visit changes no stats, only flags: the state after the last decision now includes them.
      run.states[run.states.length - 1] = next.state;
    }
    run.current = next;
    return;
  }
  const arc = getArc(run.story, node.arcId);
  const option = getOption(arc, optionId);
  const next = getOrCreateChild(node, optionId, run.story); // validates the lock
  node.chosenOptionId = optionId;
  run.steps.push({ node, arc, option });
  run.states.push(next ? next.state : applyOption(node.state, option));
  run.current = next;
  if (!next) run.walkaway = walkaway(finalState(run), run.story, run.seed);
  else if (next.walk) {
    const walk = getWalk(run.story, next.walk.id);
    for (const report of walkReports(walk, next.state)) run.reports.push({ walk, report });
  }
}

/** Who is in front of the ruler now: the current arc's people, or on a walk, the people at the last place visited. */
export function involvedCharacters(run: Run): readonly string[] {
  const node = run.current;
  if (!node) return [];
  if (!node.walk) return run.story.arcById.get(node.arcId)?.characters ?? [];
  const last = run.visits.at(-1);
  return last && last.walk.id === node.walk.id && node.walk.visited.includes(last.place.id) ? last.place.characters : [];
}

/** What the ruler remembers from walks and reports when an arc comes up. */
export function cluesFor(run: Run, arcId: string): Array<{ from: string; text: string }> {
  const clues: Array<{ from: string; text: string }> = [];
  for (const { walk, report } of run.reports) if (report.clue?.arcs.includes(arcId)) clues.push({ from: `${walk.title}: ${report.from}`, text: report.clue.text });
  for (const v of run.visits) if (v.scene.clue?.arcs.includes(arcId)) clues.push({ from: `${v.walk.title}: ${v.place.name}`, text: v.scene.clue.text });
  return clues;
}

/**
 * Play a sequence of choice ids from a fresh run. On a walk, an id that names
 * an open place visits it; anything else goes home first, so a list of arc
 * options alone plays every walk as "go straight home".
 */
export function playChoices(seed: number, story: Story, optionIds: readonly string[]): Run {
  const run = startRun(seed, story);
  for (const id of optionIds) {
    while (run.current?.walk && !nodeChoices(run.current, story).includes(id)) choose(run, HOME);
    choose(run, id);
  }
  while (run.current?.walk) choose(run, HOME);
  return run;
}

/** Play greedily: at each arc pick the open option with the highest score (first wins ties). */
export function playGreedy(seed: number, story: Story, score: (o: Option) => number): Run {
  const run = startRun(seed, story);
  while (run.current) {
    if (run.current.walk) {
      choose(run, HOME);
      continue;
    }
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
 * `n` random playthroughs (uniform over open choices at each arc and each walk
 * step, going home included), each with its own walkaway seed. Deterministic
 * for a given `seed`.
 */
export function samplePaths(seed: number, story: Story, n: number): Run[] {
  const rng = mulberry32(seed);
  const runs: Run[] = [];
  for (let i = 0; i < n; i++) {
    const run = startRun((seed + Math.imul(i + 1, 2654435761)) >>> 0, story);
    while (run.current) {
      const open = nodeChoices(run.current, story);
      choose(run, open[randInt(rng, open.length)] as string);
    }
    runs.push(run);
  }
  return runs;
}

/**
 * Exact number of distinct complete paths through the story (DFS, nothing kept
 * in memory). A walk counts once per distinct outcome (the flags it leaves),
 * not once per order of visits: where you went only matters through what it changed.
 */
export function countPaths(story: Story): number {
  const count = (node: TreeNode): number => {
    if (node.walk) {
      const ends = new Map<string, TreeNode>();
      walkEnds(node, ends);
      let total = 0;
      for (const end of ends.values()) total += count(end);
      return total;
    }
    let total = 0;
    for (const o of nodeOptions(node, story)) {
      const child = getOrCreateChild(node, o.id, story);
      total += child ? count(child) : 1;
      node.children.delete(o.id); // don't keep the tree
    }
    return total;
  };
  /** First node after the walk, one per distinct set of flags. */
  const walkEnds = (node: TreeNode, ends: Map<string, TreeNode>): void => {
    for (const id of nodeChoices(node, story)) {
      const child = getOrCreateChild(node, id, story) as TreeNode;
      if (child.walk) walkEnds(child, ends);
      else if (!ends.has(child.state.flags.join())) ends.set(child.state.flags.join(), child);
      node.children.delete(id);
    }
  };
  return count(createRoot(story));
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
