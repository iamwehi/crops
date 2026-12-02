import { AXES, STATS, type Effects, type GameState, type Option, type Stat } from './types';

export const BOUNDS: Record<Stat, readonly [number, number]> = {
  cr: [-10, 10],
  os: [-10, 10],
  pr: [-10, 10],
  se: [-10, 10],
  prosperity: [0, 100],
  stability: [0, 100],
  // Fragility has no natural ceiling; it only accumulates.
  fragility: [0, Number.POSITIVE_INFINITY],
};

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function initialState(): GameState {
  return { cr: 0, os: 0, pr: 0, se: 0, prosperity: 50, stability: 50, fragility: 0, flags: [] };
}

/** Pure: returns a new state with effects added and every stat clamped. */
export function applyEffects(state: GameState, effects: Effects): GameState {
  const next = { ...state };
  for (const stat of STATS) {
    const delta = effects[stat] ?? 0;
    const [min, max] = BOUNDS[stat];
    next[stat] = clamp(state[stat] + delta, min, max);
  }
  return next;
}

/** Pure: effects plus flag changes of an option. Flags stay sorted and unique. */
export function applyOption(state: GameState, option: Option): GameState {
  const next = applyEffects(state, option.effects);
  const flags = new Set(state.flags);
  for (const f of option.clearsFlags ?? []) flags.delete(f);
  for (const f of option.setsFlags ?? []) flags.add(f);
  return { ...next, flags: [...flags].sort() };
}

/** Mean of the four CROPS axes, in [-10, 10]. */
export function cropsAverage(state: GameState): number {
  return AXES.reduce((sum, a) => sum + state[a], 0) / AXES.length;
}
