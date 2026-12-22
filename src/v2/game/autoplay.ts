/**
 * A headless player. Given a list of v1 choice ids (options, walk places, "home"), it plays
 * v2 the way a person would have to: travelling, talking to the presenter, finding the
 * decision in the dialogue, walking the evening walks. With `explore` it first talks to
 * everyone, looks at everything and exhausts every conversation, to measure coverage.
 */
import { HOME } from '../../engine/types';
import { LOC_IDS } from '../content/stage';
import type { Beat, ChoiceView, Game } from './game';
import { END, type Node, type Script } from './script';

export interface AutoOptions {
  explore: boolean;
  /** Read a hub's unread choices from the bottom up, so that two runs do not read alike. */
  reverse?: boolean;
  /** Among equally deep unread choices, which to take first: lets different runs read different branches. */
  spin?: number;
  /** Called each morning the Ruler is free to walk, before that day's decision (for the screenshot harness). */
  onDay?: (g: Game) => void;
  /** Called for every beat, e.g. to collect the transcript. */
  onBeat?: (b: Beat) => void;
}

export class AutoplayError extends Error {}

const MAX_STEPS = 4000;

/** Static successors of a node: choice targets, jumps and the fall-through. */
function successors(node: Node): string[] {
  const out: string[] = [];
  for (const op of node.ops) if (op.t === 'jump') out.push(op.to);
  for (const c of node.choices) {
    out.push(c.to);
    if (c.fail) out.push(c.fail);
  }
  if (node.goto) out.push(node.goto);
  return out.filter((id) => id !== END);
}

/** Distance (in nodes) from every node to the nearest node satisfying `goal`; Infinity if none. */
function distances(script: Script, goal: (n: Node) => boolean): Map<string, number> {
  const dist = new Map<string, number>();
  const preds = new Map<string, string[]>();
  for (const n of script.nodes.values()) for (const s of successors(n)) preds.set(s, [...(preds.get(s) ?? []), n.id]);
  let frontier: string[] = [];
  for (const n of script.nodes.values())
    if (goal(n)) {
      dist.set(n.id, 0);
      frontier.push(n.id);
    }
  while (frontier.length) {
    const next: string[] = [];
    for (const id of frontier)
      for (const p of preds.get(id) ?? [])
        if (!dist.has(p)) {
          dist.set(p, (dist.get(id) as number) + 1);
          next.push(p);
        }
    frontier = next;
  }
  return dist;
}

export class AutoPlayer {
  private toExit: Map<string, number>;
  private decideDist = new Map<string, Map<string, number>>();
  steps = 0;

  constructor(
    readonly game: Game,
    readonly opts: AutoOptions,
  ) {
    // A node "exits" when the conversation can end from it without a choice, or a choice leads to END.
    this.toExit = distances(game.script, (n) => (n.choices.length === 0 && (n.goto ?? END) === END) || n.choices.some((c) => c.to === END && !c.decide));
  }

  private distToDecision(arc: string, option: string): Map<string, number> {
    const key = `${arc}/${option}`;
    let d = this.decideDist.get(key);
    if (!d) this.decideDist.set(key, (d = distances(this.game.script, (n) => n.choices.some((c) => c.decide?.arc === arc && c.decide.option === option))));
    return d;
  }

  /**
   * Run the open conversation to its end. `want` is the v1 option to decide, if any.
   * Returns false when the decision was wanted and this conversation would not give it yet
   * (something has to be heard elsewhere first): the conversation is then left politely.
   */
  private drain(want: { arc: string; option: string } | null): boolean {
    const g = this.game;
    const nodeOf = (c: ChoiceView): string => this.targetOf(c);
    const asked = !!want;
    let blocked = false;
    const tried = new Set<string>();
    for (;;) {
      if (++this.steps > MAX_STEPS * 50) throw new AutoplayError('The run does not end');
      const b = g.next();
      this.opts.onBeat?.(b);
      if (b.kind === 'end') return !asked || (!want && !blocked);
      if (b.kind !== 'choices') continue;
      const open = b.choices.filter((c) => !c.disabled);
      if (!open.length) throw new AutoplayError(`Dead end: every choice is closed (${b.choices.map((c) => c.text).join(' / ')})`);

      if (want) {
        const goal = want;
        const isGoal = (c: ChoiceView): boolean => c.decide?.arc === goal.arc && c.decide?.option === goal.option;
        const hit = open.find(isGoal);
        if (hit) {
          g.pick(hit.index);
          want = null;
          continue;
        }
        const closed = b.choices.find((c) => isGoal(c) && c.disabled);
        const dist = this.distToDecision(goal.arc, goal.option);
        // Otherwise move toward a node that offers it (or toward anything unread, which may open it).
        const toward = open
          .filter((c) => !c.decide)
          .map((c) => ({ c, d: dist.get(nodeOf(c)) ?? Infinity, fresh: !c.stale }))
          .sort((x, y) => Number(y.fresh && !!closed) - Number(x.fresh && !!closed) || x.d - y.d)[0];
        // A closed way on (a choice that needs something first) and nothing new to read here:
        // going round again will not open it. Leave, and let the caller look elsewhere.
        const key = toward ? `${toward.c.text}>${nodeOf(toward.c)}` : '';
        const gated = b.choices.some((c) => c.disabled && !c.decide && (dist.get(nodeOf(c)) ?? Infinity) < Infinity);
        if (!toward || (toward.d === Infinity && !(closed && toward.fresh)) || (tried.has(key) && !toward.fresh)) {
          if (!gated && !closed) throw new AutoplayError(`Cannot reach the decision ${goal.arc}/${goal.option}`);
          blocked = true;
          want = null;
        } else {
          tried.add(key);
          g.pick(toward.c.index);
          continue;
        }
      }

      // Exploring: read what is unread, never decide, then leave by the shortest way out.
      const unread = open.filter((c) => !c.decide && !c.stale && this.targetOf(c) !== END);
      // Prefer what leads deeper over what leads out, so that leaving is the last thing read.
      const depth = (c: ChoiceView): number => this.toExit.get(this.targetOf(c)) ?? 99;
      const deepest = Math.max(...unread.map(depth));
      const deep = unread.filter((c) => depth(c) === deepest);
      const fresh = this.opts.spin !== undefined ? deep[this.opts.spin % deep.length] : this.opts.reverse ? deep[deep.length - 1] : deep[0];
      if (fresh) {
        g.pick(fresh.index);
        continue;
      }
      const out = open
        .filter((c) => !c.decide)
        .map((c) => ({ c, d: this.targetOf(c) === END ? -1 : (this.toExit.get(this.targetOf(c)) ?? Infinity) }))
        .sort((x, y) => x.d - y.d)[0];
      if (!out || out.d === Infinity) throw new AutoplayError(`No way out of a conversation (${b.choices.map((c) => c.text).join(' / ')})`);
      g.pick(out.c.index);
    }
  }

  /** Read the open conversation to its end without deciding anything. */
  finish(): void {
    this.drain(null);
  }

  private targetOf(c: ChoiceView): string {
    return c.to;
  }

  private exploreHere(): void {
    const g = this.game;
    const here = g.s.loc;
    for (let round = 0; round < 12; round++) {
      let fresh = false;
      for (const p of g.people()) {
        if (!p.node) continue;
        const before = Object.keys(g.s.seen).length;
        // A conversation may have walked the Ruler somewhere else (a set piece): come back first.
        if (g.s.loc !== here) g.travel(here);
        if (!g.people().some((x) => x.who === p.who && x.node)) continue;
        g.talk(p.who);
        this.drain(null);
        if (Object.keys(g.s.seen).length > before) fresh = true;
      }
      if (!fresh) break;
    }
    if (g.s.loc !== here) g.travel(here);
    for (const h of g.hotspots()) {
      g.look(h.id);
      this.drain(null);
    }
    for (const o of g.overlays()) {
      g.look(o.id);
      this.drain(null);
    }
  }

  private exploreCity(): void {
    const g = this.game;
    const start = g.s.loc;
    this.exploreHere();
    for (const loc of LOC_IDS) {
      if (loc === g.s.loc) continue;
      g.travel(loc);
      this.exploreHere();
    }
    if (g.s.loc !== start && g.canTravel()) g.travel(start);
  }

  /** Play the whole game following `plan`. Returns when the walkaway has been read to its end. */
  play(plan: readonly string[]): void {
    const g = this.game;
    const queue = [...plan];
    this.drain(null); // the first briefing
    while (!g.finished) {
      if (++this.steps > MAX_STEPS) throw new AutoplayError('The run does not end');
      const arc = g.arcId;
      if (arc) {
        const option = queue.shift();
        if (!option) throw new AutoplayError(`The plan ends before "${arc}"`);
        if (this.opts.explore) this.exploreCity();
        this.opts.onDay?.(g);
        const st = g.staging;
        if (!st) throw new AutoplayError(`No staging for ${arc}`);
        if (g.s.loc !== st.loc) g.travel(st.loc);
        if (!g.people().some((p) => p.who === st.presenter)) throw new AutoplayError(`${st.presenter} is not at ${st.loc} for ${arc}`);
        g.talk(st.presenter);
        if (!this.drain({ arc, option })) {
          // The presenter will not take a decision yet: hear the rest of the place, then ask again.
          this.exploreHere();
          g.talk(st.presenter);
          this.drain({ arc, option });
        }
        if (g.arcId === arc) throw new AutoplayError(`Talking to ${st.presenter} did not decide ${arc}/${option}`);
        this.drain(null); // whatever opens next: a briefing, the evening desk, the walkaway
        continue;
      }
      if (g.walkId) {
        while (queue.length && g.walkPlaces().some((p) => p.id === queue[0])) {
          g.visit(queue.shift() as string);
          this.drain(null);
          if (this.opts.explore) this.exploreHere();
        }
        if (queue[0] === HOME) queue.shift();
        g.goHome();
        this.drain(null);
        continue;
      }
      throw new AutoplayError(`Stuck at stage "${g.s.stage}"`);
    }
    if (queue.length) throw new AutoplayError(`Unused plan: ${queue.join(' ')}`);
    // The city after the Ruler can still be looked at.
    if (this.opts.explore) this.exploreCity();
  }
}
