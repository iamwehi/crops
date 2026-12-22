import { afterAll, describe, expect, it } from 'vitest';
import { loadStory } from '../../content';
import { hasGlyph, measure, wrap } from '../engine/font';
import { LOCATIONS } from '../../v2/content/stage';
import { DOCTRINES } from '../../v2/game/doctrines';
import { BOONS, SPIRIT_INFO } from '../night/muster';
import { shortScript } from '../story/script';
import { tooLong } from './fit';
import { LANGS, LANG_IDS, tr, use, type Dict, type Glyphs, type Lang } from './index';
import { strings } from './strings';

const story = loadStory();
const all = Object.values(strings(story, shortScript(story))).flat();
const dicts = import.meta.glob<Dict>('./??.json', { import: 'default', eager: true });
const glyphFiles = import.meta.glob<Glyphs>('./glyphs-??.json', { import: 'default', eager: true });
const words = Object.fromEntries(LANG_IDS.map((l) => [l, dicts[`./${l}.json`] ?? {}])) as Record<Lang, Dict>;
const glyphs = Object.fromEntries(LANG_IDS.map((l) => [l, glyphFiles[`./glyphs-${l}.json`] ?? {}])) as Record<Lang, Glyphs>;
const holes = (s: string): string => [...new Set(s.match(/\{\d\}/g) ?? [])].sort().join('');
// `VITE_LANG_ONLY=ja` checks one language: handy while translating.
const only = import.meta.env.VITE_LANG_ONLY as string | undefined;
const ids = LANG_IDS.filter((l) => !only || l === only);
afterAll(() => use('en', {}));

describe.each(ids.filter((l) => l !== 'en'))('the game in %s', (l) => {
  it('has every text, and none that is no longer in the game', () => {
    const known = new Set(all);
    expect(all.filter((s) => !words[l][s])).toEqual([]);
    expect(Object.keys(words[l]).filter((s) => !known.has(s))).toEqual([]);
  });
  it('keeps the holes in sentences that are put together', () => expect(Object.entries(words[l]).filter(([k, v]) => holes(k) !== holes(v)).map(([k]) => k)).toEqual([]));
  it('puts sentences together out of whole texts, whatever words are in them', () => {
    use(l, words[l], glyphs[l]);
    const made = (key: string, ...parts: string[]): void => expect(tr(key.replace(/\{(\d)\}/g, (_, n: string) => parts[Number(n)]!))).toBe(words[l][key]!.replace(/\{(\d)\}/g, (_, n: string) => (/^\d+$/.test(parts[Number(n)]!) ? parts[Number(n)]! : words[l][parts[Number(n)]!]!)));
    const { things } = strings(story, shortScript(story));
    for (const a of story.arcs) {
      made('{0} · {1}', 'First season', a.title);
      for (const o of a.options) made('SIGN: {0}', o.label);
    }
    for (const loc of Object.values(LOCATIONS)) made('{0} (here)', loc.name), expect(tr(`Day 3 · ${loc.name}`)).toBe(words[l]['{0} · {1}']!.replace('{0}', tr('Day 3')).replace('{1}', words[l][loc.name]!));
    for (const d of DOCTRINES) made('A thought: {0}', d.name), made('{0}  ({1})', d.name, 'take it up'), made('{0}: it has settled', d.name);
    for (const b of BOONS) made('{0} (carried)', b.text);
    for (const s of story.successors) for (const p of s.people) for (const c of story.catastrophes) made('Elected after you: {0} ({1}). Years later: {2}.', p.name, s.title, c.title), made('In your chair: {0}, {1}', p.name, s.title);
    for (const s of Object.values(SPIRIT_INFO)) made('{0} You take the seal, because it is the heaviest thing in the house, and go down to the lamp.', s.sign);
    for (const w of story.walks) for (const r of w.reports ?? []) made('On the desk: {0}.', r.from);
    for (const t of things!) expect(tr(t)).toBe(words[l][t]);
  });
  it('has whole letters, none of them empty', () => expect(Object.entries(glyphs[l]).filter(([, g]) => !/^[0-9a-f]{144}$/.test(g) || /^0+$/.test(g)).map(([ch]) => ch)).toEqual([]));
  it('has a letter for everything it writes', () => {
    use(l, words[l], glyphs[l]);
    expect([...new Set([...Object.values(words[l]).join(''), ...LANGS[l]])].filter((ch) => !hasGlyph(ch)).join('')).toBe('');
  });
});
it.each(ids)('fits the narrowest screen in %s', (l) => {
  use(l, words[l], glyphs[l]);
  expect(tooLong(story)).toEqual([]);
});
describe('looking up', () => {
  it('fills a sentence that is put together, and translates what goes into it', () => {
    use('es', { 'The {0} night': 'La {0} noche', first: 'primera', 'The last night': 'La última noche', '{0} · {1}': '{0} · {1}', 'Day {0}': 'Día {0}' });
    expect(tr('The first night')).toBe('La primera noche');
    expect(tr('The last night')).toBe('La última noche');
    expect(tr('Day 3 · Bank Row')).toBe('Día 3 · Bank Row');
    expect(tr('Something else')).toBe('Something else');
  });
  it('breaks lines between letters where there are no spaces, but never before a full stop', () => {
    use('ja', {}, Object.fromEntries([...'王様はパンを。'].map((ch) => [ch, 'ffffff'.repeat(24)])));
    const lines = wrap('王様はパンを。', 12 * 6);
    expect(lines).toEqual(['王様はパン', 'を。']);
    for (const l of lines) expect(measure(l)).toBeLessThanOrEqual(72);
    expect(wrap('The king of bread', 60).join(' ')).toBe('The king of bread');
  });
});
