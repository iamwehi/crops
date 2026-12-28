import { describe, expect, it } from 'vitest';
import { TAP, THROW, lean } from './touch';

describe('the stick under a thumb', () => {
  it('stays still for a finger that only trembles', () => expect(lean(100, 100, 100 + TAP - 1, 100)).toEqual({ x: 0, y: 0, ox: 100, oy: 100 }));
  it('is all the way over as soon as it leans', () => {
    const s = lean(100, 100, 112, 116);
    expect(Math.hypot(s.x, s.y)).toBeCloseTo(1);
    expect(s.x).toBeCloseTo(0.6);
  });
  it('follows a finger that runs away, so that turning back is quick', () => {
    const s = lean(0, 0, 200, 0);
    expect(s.ox).toBeCloseTo(200 - THROW);
    expect(lean(s.ox, s.oy, 140, 0).x).toBeCloseTo(-1);
  });
});
