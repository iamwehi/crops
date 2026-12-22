import { expect, it } from 'vitest';
import { flutter } from './flutter';

it.each([0, 60, 3600, 40000])('a flag moves evenly from frame to frame, %i seconds into the game', (from) => {
  for (const x of [0, 146, 270, 700])
    for (let i = 0; i < 1200; i++) {
      const [a, b] = [flutter(from + i / 60, x), flutter(from + (i + 1) / 60, x)];
      expect(b.phase - a.phase).toBeGreaterThan(0.03);
      expect(b.phase - a.phase).toBeLessThan(0.15);
      expect(Math.abs(b.blow - a.blow)).toBeLessThan(0.01);
    }
});
