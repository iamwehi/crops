import { expect, it } from 'vitest';
import { skyOn } from './sky';

const wetDays = (shaky: boolean): number => {
  let n = 0;
  for (let seed = 0; seed < 400; seed++) for (let d = 1; d <= 12; d++) if (skyOn(seed, d, false, shaky) === 'rain') n++;
  return n / (400 * 12);
};
it('rains now and then: about one day in ten, one in five when the city is shaky', () => {
  expect(wetDays(false)).toBeGreaterThan(0.07);
  expect(wetDays(false)).toBeLessThan(0.15);
  expect(wetDays(true)).toBeGreaterThan(0.15);
  expect(wetDays(true)).toBeLessThan(0.26);
});
it('never rains on the first day, two days running, or on both a day and its evening', () => {
  for (const shaky of [false, true])
    for (let seed = 0; seed < 400; seed++) {
      expect(skyOn(seed, 1, false, shaky)).toBe('clear');
      for (let d = 1; d <= 12; d++) if (skyOn(seed, d, false, shaky) === 'rain') for (const next of [skyOn(seed, d + 1, false, shaky), skyOn(seed, d, true, shaky)]) expect(next).not.toBe('rain');
    }
});
