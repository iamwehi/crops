/** How far away (in pixels) something can be looked at. */
export const REACH = 34;
/** People can be spoken to from a little further: over a counter, across a desk. */
export const TALK_REACH = 46;

export interface Reachable { x: number; y: number; mark: boolean; person?: boolean }
/** What the Ruler is facing. Somebody to talk to always comes before the furniture they stand behind. */
export function choose<T extends Reachable>(targets: readonly T[], x: number, y: number): T | null {
  let best: T | null = null;
  let score = Infinity;
  for (const t of targets) {
    const d = Math.hypot(t.x - x, t.y - y);
    if (d >= (t.person ? TALK_REACH : REACH)) continue;
    const s = d - (t.mark ? 8 : 0) + (t.person || t.mark ? 0 : 1000);
    if (s < score) [best, score] = [t, s];
  }
  return best;
}
