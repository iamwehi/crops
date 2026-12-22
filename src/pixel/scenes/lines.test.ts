import { describe, expect, it } from 'vitest';
import { LOCATIONS, LOC_IDS } from '../../v2/content/stage';
import { measure } from '../engine/font';
import { BASE_W } from '../engine/screen';
import { HELP_LINE, KEYS_LINE, bestLine, placeLine } from './lines';

describe('writing that shares a row', () => {
  // Left text starts at 14 or 8, right text ends 8 from the edge, boards stand 6 out, and there is air between.
  it('fits the narrowest screen on the title, whatever the record', () => expect(14 + measure(bestLine(99999)) + 6 + 8 + 6 + measure(KEYS_LINE) + 8).toBeLessThanOrEqual(BASE_W));
  it.each(LOC_IDS)('fits the narrowest screen in the street (%s)', (id) => expect(8 + measure(placeLine('Day 12', LOCATIONS[id].name)) + 4 + 8 + 4 + measure(HELP_LINE) + 8).toBeLessThanOrEqual(BASE_W));
});
