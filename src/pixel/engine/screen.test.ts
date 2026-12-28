import { describe, expect, it } from 'vitest';
import { shape } from './screen';

describe('the screen', () => {
  it.each([[960, 540], [1440, 900], [2294, 1624], [3024, 1964], [2560, 1440], [3440, 1440], [1024, 768], [2000, 1900]])('fills a window of %i by %i to the edge, in whole pixels', (dw, dh) => {
    const { w, h, scale } = shape(dw, dh);
    expect(Number.isInteger(scale)).toBe(true);
    for (const [n, d] of [[w, dw], [h, dh]] as const) {
      expect(n * scale).toBeGreaterThanOrEqual(d);
      expect(n * scale - d).toBeLessThan(2 * scale);
    }
  });
  it.each([[1600, 700], [900, 530], [2559, 1100]])('fills a window of %i by %i even where whole pixels cannot', (dw, dh) => {
    const { w, h, scale } = shape(dw, dh);
    expect(w * scale).toBeGreaterThanOrEqual(dw - 1);
    expect(h * scale).toBeGreaterThanOrEqual(dh - 1);
  });
  it.each([[2532, 1170], [1334, 640], [2400, 1080], [2048, 1400]])('is as large as it goes on a phone or tablet of %i by %i', (dw, dh) => {
    const { w, h, scale } = shape(dw, dh, true);
    expect(scale).toBeCloseTo(Math.min(dw / 480, dh / 270));
    expect(w * scale).toBeGreaterThanOrEqual(dw - 1);
    expect(h * scale).toBeGreaterThanOrEqual(dh - 1);
  });
  it('is never smaller than the layout needs, nor larger than a map', () => {
    for (const [dw, dh] of [[300, 200], [390, 844], [5120, 1440], [500, 2000]] as const) {
      const { w, h } = shape(dw, dh);
      expect(w >= 480 && h >= 270 && w <= 704 && h <= 512).toBe(true);
    }
  });
});
