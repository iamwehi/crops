/** One saved reign: the story's own save as it writes it, and beside it what the nights have added. */
import { rngFor } from '../engine/rng';
import type { Story } from '../engine/story';
import { Game } from '../v2/game/game';
import type { Script } from '../v2/game/script';
import { ATTRS, ATTR_MIN, type Attr } from '../v2/game/skills';
import { keep } from './relics';

export interface Nights {
  /** How many nights are behind the Ruler; the first is before any decree. */
  done: number;
  kept: number;
  lost: number;
  boons: string[];
  /** The Ruler died on the night before the last one: the reign is over, though the story has a day left. */
  fell?: boolean;
  /** What the reign before ended in; this one gets something else if chance has any say in it. */
  avoid?: string;
  /** How dark the city is by day, 0 to GLOOM_MAX: a lost night adds a step, a kept one lifts a step. */
  gloom: number;
  /** The Ruler's traits after what the nights took; the story's own save may be older than the last night. */
  attrs?: Record<Attr, number>;
  /** What the last night took, until the morning has said so. `attr` is null when there was nothing left to take. */
  toll?: { attr: Attr | null; from: number };
}
export const GLOOM_MAX = 3;
export const freshNights = (): Nights => ({ done: 0, kept: 0, lost: 0, boons: [], gloom: 0 });

/** A night falls before the first morning and after every decree, once the evening's walk (if any) is over. */
export function nightDue(g: Pick<Game, 's' | 'walkId'>, n: Nights): boolean {
  if (g.walkId || g.s.aftermath || g.s.stage === 'create' || g.s.stage === 'over') return false;
  return g.s.decided.length >= n.done;
}
/** A lost night darkens the city and takes a point of a trait at random. The same night always takes the same one. */
export function endNight(g: Pick<Game, 's'>, n: Nights, won: boolean, boon?: string): void {
  const night = g.s.decided.length;
  n.done = g.s.decided.length + 1;
  if (won) {
    n.kept++;
    n.gloom = Math.max(0, n.gloom - 1);
  } else {
    n.lost++;
    n.gloom = Math.min(GLOOM_MAX, n.gloom + 1);
    const has = ATTRS.filter((a) => g.s.attrs[a] > ATTR_MIN);
    const attr = has[Math.floor(rngFor(g.s.seed, 'toll', night)() * has.length)] ?? null;
    n.toll = { attr, from: attr ? g.s.attrs[attr] : 0 };
    if (attr) g.s.attrs[attr]--;
    n.attrs = { ...g.s.attrs };
  }
  if (boon) n.boons.push(boon);
}

const KEY = 'crops.pixel.save';
const BEST = 'crops.pixel.best';
interface Saved { version: 1; game: string; nights: Nights }

let lastGame = '';
export function save(g: Game, n: Nights, checkpoint = false): void {
  // Mid-conversation the story cannot be written down; the last time it could be still stands.
  if (checkpoint || g.canSave()) lastGame = g.serialize();
  keep(n.boons);
  try {
    if (lastGame) localStorage.setItem(KEY, JSON.stringify({ version: 1, game: lastGame, nights: n } satisfies Saved));
  } catch (e) {
    console.warn('Could not save', e);
  }
}
export function begin(g: Game): void {
  lastGame = g.serialize();
}
export const hasSave = (): boolean => !!localStorage.getItem(KEY);
export function load(story: Story, script: Script): { game: Game; nights: Nights } | null {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Saved | null;
    if (s?.version !== 1) return null;
    // A save made before the story was shortened may be waiting at a line that is no longer in it.
    const state = JSON.parse(s.game) as { aftermath?: string; attrs: Record<Attr, number> };
    const nights = { ...freshNights(), ...s.nights };
    if (nights.attrs) state.attrs = { ...nights.attrs };
    if (state.aftermath && !script.nodes.has(state.aftermath)) delete state.aftermath;
    lastGame = JSON.stringify(state);
    // Taken before there was a collection to put them in.
    keep(nights.boons);
    return { game: Game.load(story, script, lastGame), nights };
  } catch (e) {
    console.warn('That save cannot be read', e);
    return null;
  }
}
/** What the reign in hand has won, without opening it. */
export function wonSoFar(): string[] {
  try {
    return (JSON.parse(localStorage.getItem(KEY) ?? 'null') as Saved | null)?.nights.boons ?? [];
  } catch {
    return [];
  }
}
export function reignIsOver(): boolean {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Saved | null;
    return !!s && (!!s.nights.fell || (JSON.parse(s.game) as { stage?: string }).stage === 'over');
  } catch {
    return false;
  }
}
export const best = (): number => Number(localStorage.getItem(BEST) ?? 0);
export function setBest(n: number): void {
  if (n > best()) localStorage.setItem(BEST, String(n));
}
