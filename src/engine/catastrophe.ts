import { meets } from './conditions';
import type { Catastrophe, Effects, GameState, ImpactResult } from './types';
import { STATS } from './types';

/** Even a perfectly defended city feels something; even the worst can't take more than double. */
export const MIN_MULTIPLIER = 0.1;
export const MAX_MULTIPLIER = 2;

/** How a catastrophe lands on a city in `state`. Pure. */
export function resolveImpact(state: GameState, catastrophe: Catastrophe): ImpactResult {
  const { impact } = catastrophe;
  const held = impact.shields.filter((f) => meets(state, f.when));
  const lacked = impact.shields.filter((f) => !meets(state, f.when));
  const turned = impact.amplifiers.filter((f) => meets(state, f.when));
  const raw = 1 - held.reduce((s, f) => s + f.strength, 0) + turned.reduce((s, f) => s + f.strength, 0);
  const multiplier = Math.round(Math.min(MAX_MULTIPLIER, Math.max(MIN_MULTIPLIER, raw)) * 100) / 100;

  const damage: Effects = {};
  for (const stat of STATS) {
    let v = Math.round((impact.base[stat] ?? 0) * multiplier);
    for (const f of turned) v += f.effects?.[stat] ?? 0;
    if (v !== 0) damage[stat] = v;
  }
  return { catastropheId: catastrophe.id, multiplier, held, lacked, turned, fullBlow: { ...impact.base }, damage };
}
