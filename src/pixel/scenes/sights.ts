/** What the Ruler's decrees have left standing in the streets: the same things in the same spots by day and by night. */
import type { LocId } from '../../v2/content/stage';
import type { Game } from '../../v2/game/game';
import { EVERY_OVERLAY } from '../../v2/game/world';
import { SIGHT_ART, SIGHT_PEOPLE, drawObject, objectSprite } from '../art/props';
import { MAPS, TILE } from '../world/maps';
import type { Thing, World } from './world';

export interface Sight { id: string; label: string; x: number; y: number }

export function sightsAt(g: Game, loc: LocId = g.s.loc): Sight[] {
  const { sights } = MAPS[loc];
  return g.overlays(loc).slice(0, sights.length).map((o, i) => ({ id: o.id, label: o.label, x: sights[i]!.x * TILE, y: sights[i]!.y * TILE }));
}
/** After dark the things stay out and the people go home. What only shows years on is not there yet, also when the last night is fought again. */
const YEARS_ON = new Set(EVERY_OVERLAY.filter((o) => o.id === 'cracks' || o.after).map((o) => o.id));
export const nightSights = (g: Game, loc: LocId): Sight[] => sightsAt(g, loc).filter((s) => !SIGHT_PEOPLE[s.id] && !YEARS_ON.has(s.id));

export function sightThing(s: Sight, world: World): Thing {
  const kind = SIGHT_ART[s.id] ? s.id : 'paper';
  const y = s.y + 6 - world.lift(s.x, s.y);
  return { y: s.y + 6, draw: (k) => drawObject(k, kind, s.x - 8, y), cast: { img: objectSprite(kind), x: s.x - 8, y: y - 1, ox: 4, oy: 68, k: 0.8 } };
}
