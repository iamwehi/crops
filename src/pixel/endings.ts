/** Which catastrophes any reign has ever ended in, so that they can be watched again, and which was the last. */
import type { VerdictId, WalkawayResult } from '../engine/walkaway';
import { finalState } from '../engine/tree';
import { walkaway } from '../engine/walkaway';
import type { Game } from '../v2/game/game';

/** As much of a result as the ending needs to be played. */
export interface Ended {
  successorName: string;
  successor: { id: string; title: string };
  catastrophe: { id: string; title: string };
  impact: { multiplier: number; held: Array<{ label: string; strength: number }>; turned: Array<{ label: string; strength: number }> };
  verdict: VerdictId;
}
export interface Endings {
  /** What the reign before ended in. */
  last?: string;
  /** By catastrophe: the latest one seen, and every verdict it has ever come to. */
  seen: Record<string, { ended: Ended; verdicts: VerdictId[] }>;
}
const KEY = 'crops.pixel.endings';

export function endings(): Endings {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Endings | null;
    if (s && typeof s.seen === 'object' && s.seen) return s;
  } catch {
    // Unreadable: begin again.
  }
  return { seen: {} };
}
export function record(w: WalkawayResult): void {
  const all = endings();
  const { id, title } = w.catastrophe;
  const short = (l: WalkawayResult['impact']['held']): Ended['impact']['held'] => l.map(({ label, strength }) => ({ label, strength }));
  const ended: Ended = {
    successorName: w.successorName,
    successor: { id: w.successor.id, title: w.successor.title },
    catastrophe: { id, title },
    impact: { multiplier: w.impact.multiplier, held: short(w.impact.held), turned: short(w.impact.turned) },
    verdict: w.verdict,
  };
  all.last = id;
  all.seen[id] = { ended, verdicts: [...new Set([...(all.seen[id]?.verdicts ?? []), w.verdict])] };
  try {
    localStorage.setItem(KEY, JSON.stringify(all));
  } catch (e) {
    console.warn('Could not keep the ending', e);
  }
}
/**
 * The same thing does not happen to two reigns running, unless this one's choices made it certain: chance is asked
 * again until it says something else. The same reign always gets the same answer, also when it is loaded again.
 */
export function settle(g: Game, avoid: string | undefined): void {
  const w = g.run.walkaway;
  if (!avoid || !w || w.certain || w.catastrophe.id !== avoid) return;
  for (let i = 1; i < 200; i++) {
    const other = walkaway(finalState(g.run), g.story, (g.s.seed + i) >>> 0);
    if (other.catastrophe.id === avoid) continue;
    g.run.walkaway = other;
    return;
  }
}
