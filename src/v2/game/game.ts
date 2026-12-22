/**
 * The v2 game, without any rendering. It owns a v1 `Run` and is the only thing that calls
 * v1's `choose`: a decision in a dialogue names a v1 arc and option, and v1 applies it.
 * Everything else here (skills, doctrines, clock, journal, conversations) is v2's own layer
 * and never writes to v1 state.
 */
import { lockReason } from '../../engine/conditions';
import { hash, mulberry32 } from '../../engine/rng';
import { characterStatus, getArc, getWalk, type Story } from '../../engine/story';
import { choose, cluesFor, openPlaces, startRun, type Run } from '../../engine/tree';
import { HOME, type GameState, type Place } from '../../engine/types';
import { VERDICTS } from '../../engine/walkaway';
import { cropsAverage } from '../../engine/state';
import { CAST } from '../content/cast';
import { LOCATIONS, RESIDENTS, SEASONS, STAGING_BY_ARC, WALK_PLACES, WALK_SEEN, homeOf, lookOf, type Evening, type Home, type Hotspot, type LocId, type Staging } from '../content/stage';
import { DOCTRINE_BY_ID, DOCTRINE_SLOTS, type DoctrineState } from './doctrines';
import { evalExpr, parseExpr, type Expr } from './expr';
import { END, type Check, type Choice, type Node, type Op, type Script } from './script';
import {
  ATTRS,
  ATTR_MAX,
  ATTR_MIN,
  START_POINTS,
  VOICES,
  VOICE_CAP,
  VOICE_IDS,
  PASSIVE_BASE,
  XP_DECISION,
  XP_LOOK,
  XP_NODE,
  XP_PER_LEVEL,
  odds,
  rollCheck,
  type Attr,
  type Roll,
  type VoiceId,
} from './skills';
import { EVERY_OVERLAY, PROSPERITY_LOW, lookAt, overlaysFor, type OverlayInstance } from './world';

export type Stage = 'create' | 'brief' | 'open' | 'desk' | 'out' | 'walkaway' | 'over';

export interface LogLine {
  who: string | null;
  text: string;
  voice?: VoiceId;
  tone?: 'memory' | 'system' | 'picked' | 'decree' | 'check' | 'title';
}

export interface V2State {
  version: 1;
  seed: number;
  /** Every v1 choice id in order: options, walk places, "home". Replayed through v1 on load. */
  v1: string[];
  vars: Record<string, number>;
  seen: Record<string, 1>;
  taken: Record<string, 1>;
  /** Failed white checks: the bonus they were failed at. */
  locks: Record<string, number>;
  attrs: Record<Attr, number>;
  points: Record<VoiceId, number>;
  unspent: number;
  xp: number;
  doctrines: Record<string, DoctrineState>;
  tasks: Array<{ id: string; text: string; done: boolean }>;
  items: Array<{ id: string; name: string }>;
  decided: Array<{ arc: string; option: string; day: number }>;
  day: number;
  /** Minutes since the day (or evening) opened. */
  minutes: number;
  /** Set between signing a decree and the end of its aftermath: the node to read again on reload. */
  aftermath?: string;
  /** Minutes played in all, for doctrines. */
  clock: number;
  loc: LocId;
  /** Anchor the Ruler stands at when a location is entered. */
  at: string;
  stage: Stage;
  rolls: number;
  log: LogLine[];
}

export interface CheckView {
  kind: 'white' | 'red';
  voice: VoiceId;
  target: number;
  bonus: number;
  odds: number;
  level: number;
  mods: Array<{ label: string; value: number }>;
}

export interface ChoiceView {
  index: number;
  text: string;
  /** Set when the choice is shown but cannot be picked. */
  disabled?: string;
  check?: CheckView;
  decide?: { arc: string; option: string; description: string };
  /** Leads only to text already read. */
  stale: boolean;
  /** The node this leads to ("END" closes the conversation). */
  to: string;
}

export type Beat =
  | ({ kind: 'line' } & LogLine)
  | { kind: 'passive'; voice: VoiceId; diff: number; success: boolean; text: string }
  | { kind: 'roll'; check: CheckView; roll: Roll; text: string }
  | { kind: 'card'; title: string; sub: string }
  | { kind: 'choices'; choices: ChoiceView[] }
  | { kind: 'end' };

export interface Placement {
  who: string;
  anchor: string;
  /** Second, third… person at the same anchor. */
  slot?: number;
  /** Conversation to start; null when there is nothing to say now. */
  node: string | null;
  /** Which drawing of them is shown (see lookOf). */
  look?: string;
}

export type GameEvent =
  | { type: 'beat' }
  | { type: 'travel' }
  | { type: 'world' }
  | { type: 'time' }
  | { type: 'stage'; cmd: string; args: string[] }
  | { type: 'toast'; text: string; tone: 'xp' | 'task' | 'doctrine' | 'level' | 'item' }
  | { type: 'checkpoint' };

/** 'fail-first' fails every check once and lets white checks through on the retry: the auto-player's way of reading both outcomes. */
export type ForceChecks = 'pass' | 'fail' | 'fail-first' | null;

const LOG_MAX = 120;

export function defaultAttrs(): Record<Attr, number> {
  return { voice: 2, source: 2, veil: 2, ward: 2 };
}

export function validAttrs(a: Record<Attr, number>): boolean {
  return ATTRS.every((k) => Number.isInteger(a[k]) && a[k] >= ATTR_MIN && a[k] <= ATTR_MAX) && ATTRS.reduce((n, k) => n + a[k], 0) === START_POINTS;
}

export function newState(seed: number, attrs: Record<Attr, number> = defaultAttrs()): V2State {
  if (!validAttrs(attrs)) throw new Error('Attributes must be 1–4 each and add up to 8');
  return {
    version: 1,
    seed,
    v1: [],
    vars: {},
    seen: {},
    taken: {},
    locks: {},
    attrs: { ...attrs },
    points: Object.fromEntries(VOICE_IDS.map((v) => [v, 0])) as Record<VoiceId, number>,
    unspent: 0,
    xp: 0,
    doctrines: {},
    tasks: [],
    items: [],
    decided: [],
    day: 0,
    minutes: 0,
    clock: 0,
    loc: 'a',
    at: 'desk',
    stage: 'create',
    rolls: 0,
    log: [],
  };
}

/** v1's successor names that are people the city has drawings of. Castellan Systems sends its envoy. */
const SUCCESSOR_CAST: Record<string, string> = { Teo: 'teo', 'Councillor Brandt': 'brandt', 'Sergeant Dace': 'dace', Hollis: 'hollis', 'Castellan Systems': 'vale' };

export class Game {
  readonly story: Story;
  readonly script: Script;
  readonly run: Run;
  s: V2State;
  /** For the auto-player and the parity test: decide every check instead of rolling. */
  forceChecks: ForceChecks = null;

  private conv: { node: Node; ip: number } | null = null;
  private pending: Beat[] = [];
  private offered: Array<{ choice: Choice; view: ChoiceView; key: string }> = [];
  private afterDecision = false;
  private listeners: Array<(e: GameEvent) => void> = [];
  private exprCache = new Map<string, Expr>();

  constructor(story: Story, script: Script, state: V2State) {
    this.story = story;
    this.script = script;
    this.s = state;
    this.run = startRun(state.seed, story);
    for (const id of state.v1) choose(this.run, id);
    if (state.aftermath && script.nodes.has(state.aftermath)) {
      this.afterDecision = true;
      this.enter(state.aftermath);
    }
  }

  static fresh(story: Story, script: Script, seed: number, attrs?: Record<Attr, number>): Game {
    const g = new Game(story, script, newState(seed, attrs));
    g.begin();
    return g;
  }

  /** Start a new game's first day. Call after listeners are attached. */
  begin(): void {
    if (this.s.stage === 'create') this.enterBeat();
  }

  // ---------------------------------------------------------------- events

  on(fn: (e: GameEvent) => void): void {
    this.listeners.push(fn);
  }
  private emit(e: GameEvent): void {
    for (const fn of this.listeners) fn(e);
  }

  // ---------------------------------------------------------------- v1 views

  /** v1 state right now. */
  get state(): GameState {
    return this.run.states[this.run.states.length - 1] as GameState;
  }
  /** v1's catastrophe, once the walkaway has reached it ("years later"); null before. */
  get struck(): string | null {
    return this.s.vars.years ? (this.run.walkaway?.catastrophe.id ?? null) : null;
  }
  /** What the streets show: v1's state, and after the catastrophe v1's state as the catastrophe left it. */
  get worldState(): GameState {
    return this.s.vars.years && this.run.walkaway ? this.run.walkaway.after : this.state;
  }
  /**
   * Who is at the Ruler's desk the morning after: one of the cast if v1 names one, otherwise
   * a figure with no face (v1 gives those successors an office and not a name).
   */
  get successorWho(): string | null {
    const w = this.run.walkaway;
    if (!w || !this.s.vars.ruler_gone) return null;
    return SUCCESSOR_CAST[w.successorName] ?? 'successor';
  }
  get arcId(): string | null {
    const n = this.run.current;
    return n && !n.walk ? n.arcId : null;
  }
  get walkId(): string | null {
    return this.run.current?.walk?.id ?? null;
  }
  get act(): number {
    return this.run.current ? this.run.current.act : this.story.acts.length;
  }
  get staging(): Staging | null {
    const arc = this.arcId;
    return arc ? (STAGING_BY_ARC.get(arc) ?? null) : null;
  }
  /**
   * The scene on the stage. While a decree's aftermath is being read v1 has already moved on to
   * the next matter, but the people on the plate are still the ones the decree was signed in front of.
   */
  get scene(): Staging | null {
    const last = this.s.aftermath ? this.s.decided.at(-1) : undefined;
    return last ? (STAGING_BY_ARC.get(last.arc) ?? null) : this.staging;
  }
  get inConversation(): boolean {
    return this.conv !== null || this.pending.length > 0;
  }
  get finished(): boolean {
    return this.s.stage === 'over';
  }

  /** Hour of the day, 0–24, for the light. */
  get hour(): number {
    const base = this.s.stage === 'desk' || this.s.stage === 'out' ? 21 : this.s.stage === 'walkaway' || this.s.stage === 'over' ? (this.s.vars['light.hour'] ?? 23) : (this.s.vars['day.hour'] ?? this.staging?.hour ?? 9);
    // A day's light stops moving after two and a half hours of talk; an evening can run on past midnight.
    const evening = this.s.stage === 'desk' || this.s.stage === 'out';
    return (base + Math.min(this.s.minutes, evening ? 300 : 150) / 60) % 24;
  }
  get night(): boolean {
    const h = this.hour;
    return h >= 20.5 || h < 5.5;
  }

  /** `card` is the line under the day on the card between days: the season is named when it turns, not every morning. */
  dayTitle(): { title: string; sub: string; card?: string } {
    // An aftermath still belongs to the day its decree was signed on.
    const st = this.s.aftermath ? this.scene : this.staging;
    if (st) {
      const before = this.s.decided.filter((d) => d.arc !== st.arc).at(-1);
      const turned = !before || STAGING_BY_ARC.get(before.arc)?.season !== st.season;
      const arc = getArc(this.story, st.arc).title;
      return { title: `Day ${this.s.day}`, sub: `${SEASONS[st.season]} · ${arc}`, card: turned ? `${SEASONS[st.season]} · ${arc}` : arc };
    }
    if (this.walkId) return { title: 'Evening', sub: getWalk(this.story, this.walkId).title };
    return { title: 'After', sub: 'The city without you' };
  }

  // ---------------------------------------------------------------- skills

  level(v: VoiceId): number {
    let n = this.s.attrs[VOICES[v].attr] + this.s.points[v];
    for (const [id, d] of Object.entries(this.s.doctrines)) {
      const def = DOCTRINE_BY_ID.get(id);
      if (!def) continue;
      if (d.status === 'settling') n += def.settling[v] ?? 0;
      else if (d.status === 'held') n += def.bonus[v] ?? 0;
    }
    return n;
  }

  canRaise(v: VoiceId): boolean {
    return this.s.unspent > 0 && this.s.points[v] < VOICE_CAP;
  }
  raise(v: VoiceId): void {
    if (!this.canRaise(v)) throw new Error(`Cannot raise ${v}`);
    this.s.points[v]++;
    this.s.unspent--;
  }

  private gainXp(n: number): void {
    if (this.s.stage === 'over') return; // nobody is left to learn anything
    this.s.xp += n;
    while (this.s.xp >= XP_PER_LEVEL) {
      this.s.xp -= XP_PER_LEVEL;
      this.s.unspent++;
      this.emit({ type: 'toast', text: 'A point to spend on a voice', tone: 'level' });
    }
  }

  heldDoctrines(): number {
    return Object.values(this.s.doctrines).filter((d) => d.status !== 'offered').length;
  }
  adoptDoctrine(id: string): void {
    const d = this.s.doctrines[id];
    const def = DOCTRINE_BY_ID.get(id);
    if (!def || !d || d.status !== 'offered') throw new Error(`Doctrine "${id}" is not on offer`);
    if (this.heldDoctrines() >= DOCTRINE_SLOTS) throw new Error('No free slot');
    this.s.doctrines[id] = { status: 'settling', until: this.s.clock + def.minutes };
  }
  dropDoctrine(id: string): void {
    if (!this.s.doctrines[id] || this.s.doctrines[id].status === 'offered') throw new Error(`Doctrine "${id}" is not held`);
    this.s.doctrines[id] = { status: 'offered' };
  }

  private addTime(minutes: number): void {
    this.s.minutes += minutes;
    this.s.clock += minutes;
    for (const [id, d] of Object.entries(this.s.doctrines)) {
      if (d.status === 'settling' && this.s.clock >= d.until) {
        this.s.doctrines[id] = { status: 'held' };
        this.emit({ type: 'toast', text: `${DOCTRINE_BY_ID.get(id)?.name}: it has settled`, tone: 'doctrine' });
      }
    }
    this.emit({ type: 'time' });
  }

  // ---------------------------------------------------------------- conditions

  private expr(src: string): Expr {
    let e = this.exprCache.get(src);
    if (!e) this.exprCache.set(src, (e = parseExpr(src)));
    return e;
  }

  test(src: string): boolean {
    return this.holds(this.expr(src));
  }
  private holds(e: Expr | undefined): boolean {
    return !e || evalExpr(e, (n) => this.name(n)) !== 0;
  }

  /** The value of a name in a dialogue condition. */
  name(n: string): number {
    const dot = n.indexOf('.');
    const head = dot < 0 ? n : n.slice(0, dot);
    const rest = dot < 0 ? '' : n.slice(dot + 1);
    const st = this.state;
    switch (head) {
      case 'flag':
        return st.flags.includes(rest) ? 1 : 0;
      case 'opt': {
        const [a, o] = rest.split('/');
        return this.run.steps.some((s) => s.arc.id === a && s.option.id === o) ? 1 : 0;
      }
      case 'arc':
        return this.arcId === rest ? 1 : 0;
      case 'cat':
        return this.run.walkaway?.catastrophe.id === rest ? 1 : 0;
      case 'successor':
        return this.successorWho === rest ? 1 : 0;
      case 'done':
        return this.run.steps.some((s) => s.arc.id === rest) ? 1 : 0;
      case 'walk':
        return this.walkId === rest ? 1 : 0;
      case 'visited':
        return this.run.visits.some((v) => v.place.id === rest || `${v.walk.id}/${v.place.id}` === rest) ? 1 : 0;
      case 'seen':
        return this.s.seen[rest] ? 1 : 0;
      case 'voice':
        return this.level(rest as VoiceId);
      case 'attr':
        return this.s.attrs[rest as Attr] ?? 0;
      case 'doctrine':
        return this.s.doctrines[rest]?.status === 'held' ? 1 : 0;
      case 'stat':
        return (st as unknown as Record<string, number>)[rest] ?? 0;
      case 'clues':
        return cluesFor(this.run, rest).length;
      case 'locked': {
        const [a, o] = rest.split('/');
        const opt = getArc(this.story, a ?? '').options.find((x) => x.id === o);
        return opt && lockReason(st, opt) ? 1 : 0;
      }
      case 'has':
        return this.s.items.some((i) => i.id === rest) ? 1 : 0;
      case 'day':
        if (!rest) return this.s.day;
        break;
      case 'act':
        if (!rest) return this.act + 1;
        break;
      case 'night':
        if (!rest) return this.night ? 1 : 0;
        break;
      case 'hour':
        if (!rest) return this.hour;
        break;
    }
    return this.s.vars[n] ?? 0;
  }

  // ---------------------------------------------------------------- beats of the story

  /** Set the scene for whatever v1 says comes next, and open its first conversation. */
  private enterBeat(): void {
    this.afterDecision = false;
    this.s.minutes = 0;
    const node = this.run.current;
    if (!node) {
      this.s.stage = 'walkaway';
      this.moveTo('a', 'desk');
      this.emit({ type: 'beat' });
      this.start('walkaway.start');
      return;
    }
    if (node.walk) {
      this.s.stage = 'desk';
      this.moveTo('a', 'desk');
      this.emit({ type: 'beat' });
      this.start(`walk.${node.walk.id}.desk`);
      return;
    }
    const st = STAGING_BY_ARC.get(node.arcId);
    if (!st) throw new Error(`No staging for arc "${node.arcId}"`);
    // Days are counted as lived: a run that skips a dilemma has one day fewer, not a gap.
    this.s.day = this.s.decided.length + 1;
    this.s.vars['day.hour'] = st.hour;
    this.s.vars['day.left'] = 0;
    this.s.stage = 'brief';
    this.moveTo('a', 'desk');
    const arc = getArc(this.story, node.arcId);
    this.addTask(`arc.${arc.id}`, `${arc.title}: ${arc.prompt}`);
    this.emit({ type: 'beat' });
    this.start(`day.${arc.id}.brief`);
  }

  private moveTo(loc: LocId, anchor: string): void {
    this.s.loc = loc;
    this.s.at = anchor;
    this.emit({ type: 'travel' });
  }

  /** Locations the map offers now. On an evening walk the map shows v1's places instead (see `walkPlaces`). */
  canTravel(): boolean {
    return !this.inConversation && (this.s.stage === 'open' || this.s.stage === 'over');
  }
  travel(loc: LocId): void {
    if (!this.canTravel()) throw new Error('Cannot travel now');
    if (loc === this.s.loc) return;
    // When it is over the city can still be looked at; nobody's clock runs.
    if (this.s.stage !== 'over') this.addTime(20);
    // Wren leaves her table when the Ruler leaves the desk, not before (see `placements`).
    if (this.s.stage === 'open') this.s.vars['day.left'] = 1;
    this.moveTo(loc, 'entry');
  }

  /** Places v1 still allows on tonight's walk (empty when it is time to go home). */
  walkPlaces(): Place[] {
    const node = this.run.current;
    if (!node?.walk || this.inConversation || (this.s.stage !== 'desk' && this.s.stage !== 'out')) return [];
    return openPlaces(node, this.story);
  }
  canGoHome(): boolean {
    return !!this.run.current?.walk && !this.inConversation && (this.s.stage === 'desk' || this.s.stage === 'out');
  }
  visit(placeId: string): void {
    const node = this.run.current;
    if (!node?.walk || !this.walkPlaces().some((p) => p.id === placeId)) throw new Error(`Cannot visit "${placeId}" now`);
    const walkId = node.walk.id;
    if (!WALK_PLACES[placeId]) throw new Error(`Walk place "${placeId}" is not on any plate`);
    choose(this.run, placeId);
    this.s.v1.push(placeId);
    this.s.stage = 'out';
    this.addTime(25);
    // v1 calls it "The bank, after midnight": the clock agrees.
    if (/after midnight/.test(getWalk(this.story, walkId).places.find((p) => p.id === placeId)?.name ?? '') && this.s.minutes < 200) this.addTime(200 - this.s.minutes);
    // v1 has now chosen the scene, and the scene says where it is.
    const ev = this.evening();
    for (const [who] of ev?.scene.cast ?? []) this.s.vars[`met.${who}`] = 1;
    const where = ev?.where ?? WALK_PLACES[placeId]!;
    this.moveTo(where.loc, where.anchor);
    this.emit({ type: 'world' });
    this.start(`walk.${walkId}.${placeId}`);
  }
  goHome(): void {
    if (!this.canGoHome()) throw new Error('Cannot go home now');
    choose(this.run, HOME);
    this.s.v1.push(HOME);
    this.enterBeat();
  }

  // ---------------------------------------------------------------- who and what is here

  private nodeOr(id: string | undefined, fallback: string): string {
    return id && this.script.nodes.has(id) ? id : fallback;
  }

  /** People standing at a location (by default, where the Ruler is). */
  /** Who is at a location, each with the drawing their state calls for. */
  people(loc: LocId = this.s.loc): Placement[] {
    const flags = new Set(this.state.flags);
    return this.placements(loc).map((p) => ({ ...p, look: lookOf(p.who, flags, { loc, anchor: p.anchor }) }));
  }

  /** The drawing of someone, wherever they are: where they stand here, or by their state alone. */
  lookOf(who: string): string {
    return this.people().find((p) => p.who === who)?.look ?? lookOf(who, new Set(this.state.flags));
  }

  /** Tonight's visit, while the Ruler is still out at it: v1's scene and how it is put on a plate. */
  private evening(): { scene: Evening; where: { loc: LocId; anchor: string } } | null {
    const last = this.run.visits.at(-1);
    const walk = this.run.current?.walk;
    if (this.s.stage !== 'out' || !last || !walk || last.walk.id !== walk.id) return null;
    const scene = WALK_SEEN[walk.id]?.[last.place.id]?.[last.place.scenes.indexOf(last.scene)] ?? {};
    const where = scene.at ?? WALK_PLACES[last.place.id];
    return where ? { scene, where } : null;
  }
  /** The window or door with tonight's scene behind it, if it is on this plate. */
  litWindow(loc: LocId = this.s.loc): string | null {
    const ev = this.evening();
    return ev && ev.where.loc === loc ? (ev.scene.lit ?? null) : null;
  }
  /** The Ruler has gone indoors for tonight's scene and is not in the street until it is over. */
  get rulerInside(): boolean {
    const ev = this.evening();
    return !!ev?.scene.inside && this.inConversation && ev.where.loc === this.s.loc;
  }

  private placements(loc: LocId): Placement[] {
    const out: Placement[] = [];
    const stage = this.s.stage;
    if (stage === 'out' || stage === 'desk') {
      // Only who the scene leaves in plain sight (see WALK_SEEN): most of v1's evenings are indoors.
      const ev = this.evening();
      if (ev && ev.where.loc === loc)
        (ev.scene.cast ?? []).forEach(([who, anchor], i) => {
          out.push(anchor === ev.where.anchor ? { who, anchor, slot: i, node: null } : { who, anchor, node: null });
        });
      return out;
    }
    if (stage === 'walkaway' || stage === 'over') {
      // The city after the Ruler: everyone where they were last seen. Nobody answers any more.
      if (stage === 'walkaway' && !this.s.vars.ruler_gone) return out;
      for (const who of new Set([...RESIDENTS, this.successorWho ?? 'wren'])) {
        const home = this.homeOf(who);
        if (home && home.loc === loc) out.push({ who, anchor: home.anchor, node: null });
      }
      return out;
    }
    if (stage !== 'brief' && stage !== 'open') return out;
    const st = this.scene;
    const staged = new Set<string>();
    if (st) {
      for (const c of st.cast) {
        if (c.when && !this.test(c.when)) continue;
        // Wren gives every briefing from her own table. On a day staged elsewhere she is still
        // there until the Ruler sets out; then she is where the day is.
        if (c.who === 'wren' && (c.loc ?? st.loc) !== 'a' && !this.s.vars['day.left'] && !this.s.aftermath) continue;
        staged.add(c.who);
        if ((c.loc ?? st.loc) !== loc) continue;
        const node = c.who === st.presenter ? `arc.${st.arc}.scene` : this.nodeOr(c.node, `amb.${c.who}`);
        out.push({ who: c.who, anchor: c.anchor, node });
      }
    }
    for (const who of RESIDENTS) {
      if (staged.has(who)) continue;
      const home = this.homeOf(who);
      if (home && home.loc === loc) out.push({ who, anchor: home.anchor, node: `amb.${who}` });
    }
    return out;
  }

  /** Where someone is when the day is not about them, in the state as it stands. */
  private homeOf(who: string): Home | null {
    // Whoever rules next is at the desk, whatever they did before.
    if (who === this.successorWho) return { loc: 'a', anchor: 'desk' };
    if (who === 'stallholders' || who === 'shoppers') {
      // The Market by day. After dark it is shut; when money is short the buyers stay away; and after the
      // catastrophe the street belongs to whoever it brought there.
      if (this.night || this.struck) return null;
      if (who === 'shoppers' && this.worldState.prosperity <= PROSPERITY_LOW) return null;
    }
    if (this.s.vars.years) {
      // Years later v1's epilogues have let two of them out: Brandt "served his time", Hollis "was released after a year".
      const flags = this.state.flags;
      if (who === 'brandt' && flags.includes('brandt_exposed')) return { loc: 'a', anchor: 'square' };
      if (who === 'hollis' && flags.includes('hollis_arrested')) return { loc: 'd', anchor: 'balcony' };
    }
    return homeOf(who, new Set(this.state.flags), this.act, new Set(this.s.decided.map((d) => `${d.arc}/${d.option}`)));
  }

  /**
   * v1's people as the Ruler knows them: those a day or an evening has brought in front of the
   * desk so far, each with v1's own line on how they stand. One line is v2's: while Noor is
   * still drawn in her cell, v1's "released" would contradict the picture.
   */
  knownPeople(): Array<{ id: string; name: string; role: string; status: string }> {
    const met = new Set<string>();
    const arcs = this.s.decided.map((d) => d.arc);
    if (this.arcId) arcs.push(this.arcId);
    for (const id of arcs) {
      for (const c of getArc(this.story, id).characters) met.add(c);
      for (const c of STAGING_BY_ARC.get(id)?.cast ?? []) met.add(c.who);
    }
    for (const v of this.run.visits) for (const c of v.place.characters) met.add(c);
    // And anybody the Ruler has walked up to and spoken with, on a day that was not theirs.
    for (const k of Object.keys(this.s.vars)) if (k.startsWith('met.')) met.add(k.slice(4));
    // Wren has been at her table every morning for nineteen years.
    met.add('wren');
    const held = this.homeOf('noor')?.anchor === 'cell3';
    const all = this.s.stage === 'walkaway' || this.s.stage === 'over';
    const v1 = this.story.characters
      .filter((c) => met.has(c.id) || all)
      .map((c) => ({ id: c.id, name: c.name, role: c.role, status: c.id === 'noor' && held ? 'In the third cell of the Old Fort, until the magistrate sits' : characterStatus(c, this.state) }));
    // v2's own named people have no line in v1 on how they stand: a name and what they are to the others.
    // They are listed once spoken to, not for having stood somewhere in a scene.
    const own = ['wren', 'vale', 'ines', 'pau', 'dunya'].filter((id) => id === 'wren' || this.s.vars[`met.${id}`]).map((id) => ({ id, name: CAST[id]!.name, role: CAST[id]!.role, status: '' }));
    return [...v1, ...own];
  }

  hotspots(): Hotspot[] {
    if (this.s.stage === 'walkaway' || this.s.stage === 'over') return [];
    return LOCATIONS[this.s.loc].hotspots;
  }

  overlays(loc: LocId = this.s.loc): OverlayInstance[] {
    return overlaysFor(this.worldState, loc, !!this.s.vars.cracks, this.struck ?? undefined);
  }

  talk(who: string): void {
    const p = this.people().find((x) => x.who === who);
    if (!p?.node) throw new Error(`${who} has nothing to say here`);
    this.s.vars[`met.${who}`] = 1;
    this.start(p.node);
  }
  look(id: string): void {
    const spot = this.hotspots().find((h) => h.id === id);
    const overlay = spot ? null : this.overlays().find((o) => o.id === id);
    if (!spot && !overlay) throw new Error(`Nothing called "${id}" here`);
    const node = spot ? spot.node : `ov.${id}`;
    if (!this.script.nodes.has(node)) return;
    if (!this.s.seen[node]) this.gainXp(XP_LOOK);
    this.start(node);
  }

  // ---------------------------------------------------------------- conversations

  start(nodeId: string): void {
    if (this.conv) throw new Error('Already in a conversation');
    this.enter(nodeId);
  }

  private enter(id: string): void {
    const node = this.script.nodes.get(id);
    if (!node) throw new Error(`No dialogue node "${id}"`);
    if (!this.s.seen[id]) {
      this.s.seen[id] = 1;
      this.gainXp(XP_NODE);
    }
    this.conv = { node, ip: 0 };
  }

  private goto(id: string): void {
    if (id !== END) return this.enter(id);
    this.conv = null;
    delete this.s.aftermath;
    this.pending.push({ kind: 'end' });
    if (this.s.stage === 'brief') this.s.stage = 'open';
    if (this.s.stage === 'walkaway') this.s.stage = 'over';
    if (this.afterDecision) this.enterBeat();
  }

  /** The next thing to show. `choices` repeats until `pick` is called; `end` means the conversation is over. */
  next(): Beat {
    for (;;) {
      const queued = this.pending.shift();
      if (queued) {
        this.record(queued);
        return queued;
      }
      const c = this.conv;
      if (!c) return { kind: 'end' };
      if (c.ip < c.node.ops.length) {
        this.exec(c.node.ops[c.ip++] as Op);
        continue;
      }
      const choices = this.viewChoices(c.node);
      if (choices.length) return { kind: 'choices', choices };
      this.goto(c.node.goto ?? END);
    }
  }

  private record(b: Beat): void {
    let line: LogLine | null = null;
    if (b.kind === 'line') line = { who: b.who, text: b.text, voice: b.voice, tone: b.tone };
    else if (b.kind === 'passive') line = { who: null, text: b.text, voice: b.voice };
    else if (b.kind === 'roll') line = { who: null, text: b.text, tone: 'check' };
    else if (b.kind === 'card') line = { who: null, text: `${b.title} · ${b.sub}`, tone: 'title' };
    if (!line) return;
    this.s.log.push(line);
    if (this.s.log.length > LOG_MAX) this.s.log.splice(0, this.s.log.length - LOG_MAX);
  }

  private say(who: string | null, text: string, tone?: LogLine['tone']): void {
    this.pending.push({ kind: 'line', who, text, tone });
  }

  private exec(op: Op): void {
    if (op.cond && !this.holds(op.cond)) return;
    switch (op.t) {
      case 'say':
        this.say(op.who, op.text);
        return;
      case 'voice': {
        if (!op.diff) {
          this.pending.push({ kind: 'line', who: null, voice: op.voice, text: op.text });
          return;
        }
        const success = this.level(op.voice) + PASSIVE_BASE >= op.diff;
        if (success !== op.onFail) this.pending.push({ kind: 'passive', voice: op.voice, diff: op.diff, success, text: op.text });
        return;
      }
      case 'jump':
        this.goto(op.to);
        return;
      case 'cmd':
        this.command(op.name, op.args);
        return;
    }
  }

  private addTask(id: string, text: string): void {
    if (this.s.tasks.some((t) => t.id === id)) return;
    this.s.tasks.push({ id, text, done: false });
    this.emit({ type: 'toast', text: 'Journal updated', tone: 'task' });
  }

  private command(name: string, args: string[]): void {
    const a0 = args[0] ?? '';
    const rest = args.slice(1).join(' ');
    switch (name) {
      case 'set':
        this.s.vars[a0] = 1;
        return;
      case 'unset':
        delete this.s.vars[a0];
        return;
      case 'add':
        this.s.vars[a0] = (this.s.vars[a0] ?? 0) + Number(args[1] ?? 1);
        return;
      case 'time':
        this.addTime(Number(a0));
        return;
      case 'xp':
        this.gainXp(Number(a0));
        return;
      case 'task':
        this.addTask(a0, rest);
        return;
      case 'done': {
        const t = this.s.tasks.find((x) => x.id === a0);
        if (t) t.done = true;
        return;
      }
      case 'item':
        if (!this.s.items.some((i) => i.id === a0)) {
          this.s.items.push({ id: a0, name: rest });
          this.emit({ type: 'toast', text: `Taken: ${rest}`, tone: 'item' });
        }
        return;
      case 'doctrine':
        if (!this.s.doctrines[a0] && DOCTRINE_BY_ID.has(a0)) {
          this.s.doctrines[a0] = { status: 'offered' };
          this.emit({ type: 'toast', text: `A thought: ${DOCTRINE_BY_ID.get(a0)?.name}`, tone: 'doctrine' });
        }
        return;
      case 'card':
        this.pending.push({ kind: 'card', title: args.join(' ').split('|')[0]?.trim() ?? '', sub: args.join(' ').split('|')[1]?.trim() ?? '' });
        return;
      case 'go':
        this.moveTo(a0 as LocId, args[1] ?? 'entry');
        return;
      case 'home': {
        // The walkaway turns to somebody where they were last seen; to the place named if they are not in the streets.
        const home = this.homeOf(a0);
        this.moveTo(home?.loc ?? (args[1] as LocId), home?.anchor ?? args[2] ?? 'entry');
        return;
      }
      case 'light':
        this.s.vars['light.hour'] = Number(a0);
        this.emit({ type: 'time' });
        return;
      case 'v1':
        this.v1(a0, args[1]);
        return;
      case 'look': {
        // An overlay's description, if the state has put it there: for scenes that show the city without the player walking it.
        const def = EVERY_OVERLAY.find((o) => o.id === a0);
        if (def && (!def.after || def.after === this.struck) && def.locs.includes(this.s.loc) && def.when(this.worldState)) this.say(null, lookAt(def, this.s.loc));
        return;
      }
      case 'cracks':
        this.s.vars.cracks = 1;
        this.emit({ type: 'world' });
        return;
      case 'years':
        // "Years later": from here on the streets show what v1's catastrophe left.
        this.s.vars.years = 1;
        this.emit({ type: 'world' });
        return;
      case 'portrait':
      case 'face':
      case 'fade':
        this.emit({ type: 'stage', cmd: name, args });
        return;
      default:
        throw new Error(`Unknown command "@${name}"`);
    }
  }

  /** Lines that are v1's own text, read from the run. */
  private v1(what: string, arg?: string): void {
    const story = this.story;
    const run = this.run;
    const paragraphs = (text: string, who: string | null = null, tone?: LogLine['tone']): void => {
      for (const p of text.split(/\n+/)) if (p.trim()) this.say(who, p.trim(), tone);
    };
    switch (what) {
      case 'prompt':
        paragraphs(getArc(story, arg ?? this.arcId ?? '').prompt);
        return;
      case 'act': {
        const act = story.acts[this.act];
        if (act) paragraphs(act.intro);
        return;
      }
      case 'clues':
        for (const c of cluesFor(run, arg ?? this.arcId ?? '')) this.say(null, `You remember: ${c.text}`, 'memory');
        return;
      case 'result': {
        const last = run.steps.at(-1);
        if (last) paragraphs(last.option.description);
        return;
      }
      case 'status': {
        const c = story.characters.find((x) => x.id === arg);
        if (c) paragraphs(characterStatus(c, this.state));
        return;
      }
      case 'walkintro':
        if (this.walkId) paragraphs(getWalk(story, this.walkId).intro);
        return;
      case 'reports': {
        const id = this.walkId;
        const mine = run.reports.filter((r) => r.walk.id === id);
        for (const { report } of mine) {
          this.say(null, `On the desk: ${report.from}.`, 'system');
          paragraphs(report.text);
        }
        return;
      }
      case 'scene': {
        const v = run.visits.at(-1);
        if (v) {
          paragraphs(v.scene.text);
          // v1 words a clue as it is recalled on the day it matters: that wording waits for that day.
          if (v.scene.clue) this.say(null, 'You will remember this.', 'memory');
        }
        return;
      }
    }
    const w = run.walkaway;
    if (!w) throw new Error(`"@v1 ${what}" before the walkaway`);
    switch (what) {
      case 'death':
        paragraphs(`${w.death} The city goes on without you, with everything you built and everything you left within reach.`);
        return;
      case 'successor':
        this.say(null, w.elected ? 'The city holds elections. The winner:' : 'There are no elections. Power passes to whoever is closest to it:', 'system');
        this.pending.push({ kind: 'card', title: w.successor.title, sub: w.successorName });
        // v1 has two lines here, the kind of successor and the person. Read one after the other they
        // say the same thing twice for some successors, so the person is told here and the kind
        // is kept for the last page.
        paragraphs(w.successorText);
        return;
      case 'legacy': {
        const list = (ids: string[]): void => {
          for (const f of ids) this.say(null, `${story.flags[f]?.label ?? f}. ${story.flags[f]?.legacy ?? ''}`.trim());
        };
        this.say(null, 'Tools left within reach', 'system');
        if (w.tools.length) list(w.tools);
        else this.say(null, 'None. There is nothing to turn against the city.');
        this.say(null, 'Safeguards that bind them', 'system');
        if (w.safeguards.length) list(w.safeguards);
        else this.say(null, 'None. Nothing stops them.');
        return;
      }
      case 'catastrophe':
        this.pending.push({ kind: 'card', title: w.catastrophe.title, sub: 'Years later' });
        paragraphs(w.catastrophe.prompt);
        if (w.certain) this.say(null, 'This was not bad luck. You left it unfinished, so it was always coming.', 'system');
        return;
      case 'impact':
      case 'held':
      case 'turned':
      case 'lacked': {
        const i = w.impact;
        const all = what === 'impact';
        if (all || what === 'held') for (const f of i.held) this.say(null, `${f.label}. ${f.text}`);
        if (all || what === 'turned') for (const f of i.turned) this.say(null, `${f.label}. ${f.text}`);
        if ((all || what === 'lacked') && i.lacked.length) this.say(null, `What the city did not have: ${i.lacked.map((f) => f.label).join('; ')}.`);
        return;
      }
      case 'epilogue': {
        const e = w.epilogues.find((x) => x.character.id === arg);
        if (e?.text) {
          this.say(null, `${e.character.name}, ${e.character.role}.`, 'system');
          paragraphs(e.text);
        }
        return;
      }
      case 'verdict':
        this.pending.push({ kind: 'card', title: VERDICTS[w.verdict].title, sub: '' });
        paragraphs(VERDICTS[w.verdict].text);
        return;
      case 'numbers': {
        const b = w.before;
        const signed = (n: number): string => (n > 0 ? `+${n}` : `${n}`);
        const frag = run.steps.filter((st) => (st.option.effects.fragility ?? 0) > 0).length;
        this.say(null, `Fragility: ${b.fragility}. It was never shown to you. ${frag} of your ${run.steps.length} decisions added to it.`, 'system');
        this.say(null, `Censorship resistance ${signed(b.cr)} · Open source ${signed(b.os)} · Privacy ${signed(b.pr)} · Security ${signed(b.se)} · average ${signed(cropsAverage(b))}`, 'system');
        this.say(null, `Prosperity ${b.prosperity} → ${w.after.prosperity} · Stability ${b.stability} → ${w.after.stability} (at your death → after the catastrophe)`, 'system');
        this.say(null, `The catastrophe landed at ${Math.round(w.impact.multiplier * 100)}% of its full weight.`, 'system');
        return;
      }
      default:
        throw new Error(`Unknown "@v1 ${what}"`);
    }
  }

  // ---------------------------------------------------------------- choices

  private checkView(check: Check): CheckView {
    const mods: Array<{ label: string; value: number }> = [];
    for (const m of check.mods) if (this.holds(m.cond)) mods.push({ label: m.label, value: m.value });
    if (check.arc) for (const c of cluesFor(this.run, check.arc)) mods.push({ label: `You remember (${c.from})`, value: 1 });
    const level = this.level(check.voice);
    const bonus = level + mods.reduce((n, m) => n + m.value, 0);
    return { kind: check.kind, voice: check.voice, target: check.target, level, bonus, mods, odds: odds(bonus, check.target) };
  }

  private viewChoices(node: Node): ChoiceView[] {
    this.offered = [];
    node.choices.forEach((choice, i) => {
      const key = `${node.id}#${i}`;
      if (!this.holds(choice.cond)) return;
      if (choice.once && this.s.taken[key]) return;
      const view: ChoiceView = { index: this.offered.length, text: choice.text, stale: false, to: choice.to };
      if (choice.decide) {
        const { arc, option } = choice.decide;
        if (this.arcId !== arc) return;
        const opt = getArc(this.story, arc).options.find((o) => o.id === option);
        if (!opt) throw new Error(`Arc "${arc}" has no option "${option}"`);
        view.text = choice.text || opt.label;
        view.decide = { arc, option, description: opt.description };
        const locked = lockReason(this.state, opt);
        if (locked) view.disabled = locked;
      }
      if (choice.needs && !view.disabled && !this.name(choice.needs.name)) view.disabled = choice.needs.reason;
      if (choice.check) {
        const ck = `check:${choice.check.id}`;
        if (this.s.taken[ck]) return;
        view.check = this.checkView(choice.check);
        const lockedAt = this.s.locks[choice.check.id];
        if (lockedAt !== undefined && view.check.bonus <= lockedAt) view.disabled = 'You tried. Something has to change first: you, or what you know.';
      }
      view.stale = !view.decide && !view.check && choice.to !== END && !!this.s.seen[choice.to] && !this.leadsSomewhereNew(choice.to);
      this.offered.push({ choice, view, key });
    });
    return this.offered.map((o) => o.view);
  }

  /** True when a node the player has seen still has an unseen node one step away. */
  private leadsSomewhereNew(id: string): boolean {
    const n = this.script.nodes.get(id);
    if (!n) return false;
    return n.choices.some((c) => c.to !== END && !this.s.seen[c.to] && this.holds(c.cond));
  }

  pick(index: number): void {
    const o = this.offered[index];
    const c = this.conv;
    if (!o || !c) throw new Error(`No choice ${index}`);
    if (o.view.disabled) throw new Error(`Choice ${index} is not available: ${o.view.disabled}`);
    this.offered = [];
    const { choice, view } = o;
    if (choice.once) this.s.taken[o.key] = 1;
    if (view.text) this.say(choice.decide ? null : 'you', view.text, choice.decide ? 'decree' : 'picked');

    if (choice.check && view.check) {
      const ck = view.check;
      const rand = mulberry32(hash(this.s.seed, 'dice', this.s.rolls++));
      let roll = rollCheck(rand, ck.bonus, ck.target);
      const retry = this.forceChecks === 'fail-first' && ck.kind === 'white' && this.s.locks[choice.check.id] !== undefined;
      if (this.forceChecks) roll = { ...roll, success: this.forceChecks === 'pass' || retry };
      const text = `Dice ${roll.a} and ${roll.b}, ${VOICES[ck.voice].name} ${ck.bonus < 0 ? '−' : '+'}${Math.abs(ck.bonus)}: ${roll.a + roll.b + ck.bonus} against ${ck.target}. ${roll.success ? 'Success' : 'Failure'}.`;
      this.pending.push({ kind: 'roll', check: ck, roll, text });
      if (roll.success) {
        this.s.taken[`check:${choice.check.id}`] = 1;
        delete this.s.locks[choice.check.id];
        this.goto(choice.to);
      } else {
        if (ck.kind === 'white') this.s.locks[choice.check.id] = this.forceChecks === 'fail-first' ? ck.bonus - 1 : ck.bonus;
        else this.s.taken[`check:${choice.check.id}`] = 1;
        this.goto(choice.fail as string);
      }
      return;
    }
    if (choice.decide) {
      this.decide(choice.decide.arc, choice.decide.option);
      // Kept from here: reloading reads the aftermath again, it does not unsign the decree.
      if (choice.to !== END) this.s.aftermath = choice.to;
      this.emit({ type: 'checkpoint' });
    }
    this.goto(choice.to);
  }

  private decide(arc: string, option: string): void {
    if (this.arcId !== arc) throw new Error(`"${arc}" is not the matter in hand`);
    choose(this.run, option); // v1 validates the lock and applies the effects
    this.s.v1.push(option);
    this.s.decided.push({ arc, option, day: this.s.day });
    const t = this.s.tasks.find((x) => x.id === `arc.${arc}`);
    if (t) t.done = true;
    this.gainXp(XP_DECISION);
    this.addTime(30);
    this.afterDecision = true;
    this.emit({ type: 'world' });
  }

  // ---------------------------------------------------------------- saving

  canSave(): boolean {
    return !this.inConversation;
  }
  serialize(): string {
    return JSON.stringify(this.s);
  }
  static load(story: Story, script: Script, json: string): Game {
    const s = JSON.parse(json) as V2State;
    if (s.version !== 1 || !Array.isArray(s.v1)) throw new Error('Not a CROPS v2 save');
    return new Game(story, script, s);
  }
}
