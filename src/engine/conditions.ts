import { STATS, type Arc, type GameState, type Option, type Requirement } from './types';

/** True when every key present in the requirement holds for the state. */
export function meets(state: GameState, req: Requirement): boolean {
  if (req.flag !== undefined && !state.flags.includes(req.flag)) return false;
  if (req.noFlag !== undefined && state.flags.includes(req.noFlag)) return false;
  if (req.anyFlag !== undefined && !req.anyFlag.some((f) => state.flags.includes(f))) return false;
  if (req.noneOf !== undefined && req.noneOf.some((f) => state.flags.includes(f))) return false;
  if (req.allOf !== undefined && !req.allOf.every((f) => state.flags.includes(f))) return false;
  for (const stat of STATS) {
    const lo = req.min?.[stat];
    if (lo !== undefined && state[stat] < lo) return false;
    const hi = req.max?.[stat];
    if (hi !== undefined && state[stat] > hi) return false;
  }
  return true;
}

/** The first failing requirement, or null if all hold. */
export function firstUnmet(state: GameState, reqs: readonly Requirement[] | undefined): Requirement | null {
  for (const r of reqs ?? []) if (!meets(state, r)) return r;
  return null;
}

export function isOptionAvailable(state: GameState, option: Option): boolean {
  return firstUnmet(state, option.requires) === null;
}

/** Why an option is locked, or null if it can be chosen. */
export function lockReason(state: GameState, option: Option): string | null {
  const r = firstUnmet(state, option.requires);
  return r ? (r.reason ?? 'Not possible in your city as it stands.') : null;
}

export function availableOptions(state: GameState, arc: Arc): Option[] {
  return arc.options.filter((o) => isOptionAvailable(state, o));
}

/** All requirements hold (arc variants, catastrophes, status lines…). */
export function meetsAll(state: GameState, reqs: readonly Requirement[] | undefined): boolean {
  return firstUnmet(state, reqs) === null;
}

/** Human-readable summary of a requirement, for debug views. */
export function describeRequirement(r: Requirement): string {
  const parts: string[] = [];
  if (r.flag) parts.push(`has ${r.flag}`);
  if (r.noFlag) parts.push(`no ${r.noFlag}`);
  if (r.anyFlag) parts.push(`any of ${r.anyFlag.join('/')}`);
  if (r.noneOf) parts.push(`none of ${r.noneOf.join('/')}`);
  if (r.allOf) parts.push(`all of ${r.allOf.join('/')}`);
  for (const [k, v] of Object.entries(r.min ?? {})) parts.push(`${k} ≥ ${v}`);
  for (const [k, v] of Object.entries(r.max ?? {})) parts.push(`${k} ≤ ${v}`);
  return parts.join(', ');
}

/** Every flag a requirement mentions. */
export function requirementFlags(r: Requirement): string[] {
  return [r.flag, r.noFlag, ...(r.anyFlag ?? []), ...(r.noneOf ?? []), ...(r.allOf ?? [])].filter((f): f is string => f !== undefined);
}
