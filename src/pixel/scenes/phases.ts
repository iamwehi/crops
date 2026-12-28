/** The shape of the days, said on screen: most go straight into a night, and the last of a season has an evening first. */
import { getWalk } from '../../engine/story';
import type { Game } from '../../v2/game/game';
import { px } from '../art/paint';
import { drawText, measure } from '../engine/font';
import type { Ctx } from '../engine/screen';
import { C } from './app';
import { forHands } from './lines';

export type Phase = 'day' | 'evening' | 'night';
const NAME: Record<Phase, string> = { day: 'Day', evening: 'Evening', night: 'Night' };
export const TELLS: Record<Phase, string> = {
  day: 'Talk to people, then sign one decree.',
  evening: 'Two quiet visits. Nothing to sign, nobody to fight.',
  night: 'Keep the lamp burning until the spirits are gone.',
};
/** `now` is lit; what comes after it is only named. */
export function phases(c: Ctx, cx: number, y: number, now: Phase, evening: boolean): void {
  const all: Phase[] = evening ? ['day', 'evening', 'night'] : ['day', 'night'];
  const gap = 24;
  let x = Math.round(cx - (all.reduce((n, p) => n + measure(NAME[p]), 0) + gap * (all.length - 1)) / 2);
  all.forEach((p, i) => {
    const w = measure(NAME[p]);
    drawText(c, NAME[p], x, y, p === now ? C.gold : C.dim, { shadow: '#0c0828' });
    if (p === now) px(c, C.gold, x, y + 11, w, 1);
    if (i < all.length - 1) drawText(c, '→', x + w + 9, y, C.dim);
    x += w + gap;
  });
}
/** Visits left on tonight's walk; null when there is none. */
export function visitsLeft(g: Game): number | null {
  if (!g.walkId || g.s.aftermath) return null;
  return Math.max(0, getWalk(g.story, g.walkId).visits - g.run.visits.filter((v) => v.walk.id === g.walkId).length);
}
export const visitsLine = (n: number): string => (n ? `Visits left tonight: ${n}${forHands('  (M map)', '  (map)')}` : forHands('No visits left. Open the map (M) to go home.', 'No visits left. Open the map to go home.'));
