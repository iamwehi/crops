/** The weather: chance, not a verdict. A shaky city sees a little more of the rain, and nobody gets two wet days running. */
import { rngFor } from '../../engine/rng';

export type Sky = 'clear' | 'rain' | 'mist';
const RAIN = { steady: 0.14, shaky: 0.3 };
const MIST = 0.1;

/** `evening` is the walk after that day. The same reign always has the same weather. */
export function skyOn(seed: number, day: number, evening: boolean, shaky: boolean): Sky {
  const roll = (d: number, part: string): number => rngFor(seed, 'sky', d, part)();
  const p = shaky ? RAIN.shaky : RAIN.steady;
  // The first morning is always a fine one. Wet days are counted up from there, each looking only at the one before.
  let wet = false;
  for (let d = 2; d <= day; d++) wet = !wet && roll(d, 'day') < p;
  if (evening) wet = !wet && roll(day, 'evening') < p;
  if (wet) return 'rain';
  return day > 1 && roll(day, evening ? 'evening mist' : 'mist') < MIST ? 'mist' : 'clear';
}
