/**
 * The game in other languages. Everything in the code, the story and the saves stays in English; the English is the key,
 * and it is looked up at the last moment, where text is measured, broken into lines or drawn (engine/font.ts).
 * So nothing can be shown without passing through here, and a save made in one language opens in any other.
 */
export const LANGS = { en: 'English', es: 'Español', ru: 'Русский', ja: '日本語', zh: '简体中文' } as const;
export type Lang = keyof typeof LANGS;
export const LANG_IDS = Object.keys(LANGS) as Lang[];
export type Dict = Record<string, string>;
/** For letters that are not drawn by hand in letters.ts: 24 rows of 24 dots, six hex digits each; two dots to a game pixel. */
export type Glyphs = Record<string, string>;

/** A key with holes in it, `Pick {0} more`, for sentences that are put together as they are shown. */
interface Pattern { re: RegExp; to: string }

const KEY = 'crops.pixel.lang';
/** Not looked for in a text, where any "and" would do: only `list` puts it together. */
const AND = '{0} and {1}';
const files = import.meta.glob<Dict>('./??.json', { import: 'default' });
const glyphFiles = import.meta.glob<Glyphs>('./glyphs-??.json', { import: 'default' });

let current: Lang = 'en';
let dict: ReadonlyMap<string, string> = new Map();
let patterns: Pattern[] = [];
const made = new Map<string, string>();
const listeners: Array<(glyphs: Glyphs) => void> = [];

export const lang = (): Lang => current;
/** The font asks to be told: other letters, other widths. */
export const onLang = (fn: (glyphs: Glyphs) => void): void => void listeners.push(fn);

const escape = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
export function toPattern(key: string): RegExp {
  return new RegExp(`^${key.split(/\{\d\}/).map(escape).join('([^]+?)')}$`);
}

export function use(id: Lang, words: Dict, glyphs: Glyphs = {}): void {
  current = id;
  dict = new Map(Object.entries(words));
  // The most particular first: of two that fit, the one with more words of its own.
  patterns = Object.entries(words).filter(([k]) => k.includes('{0}') && k !== AND).sort(([a], [b]) => b.length - a.length).map(([k, to]) => ({ re: toPattern(k), to }));
  made.clear();
  for (const fn of listeners) fn(glyphs);
}
export async function setLang(id: Lang): Promise<void> {
  const [words, glyphs] = await Promise.all([files[`./${id}.json`]?.() ?? {}, glyphFiles[`./glyphs-${id}.json`]?.() ?? {}]);
  use(id, words, glyphs);
  document.documentElement.lang = id === 'zh' ? 'zh-Hans' : id;
}
/** The language chosen before, or else the first the browser asks for that the game has. */
export function firstLang(): Lang {
  const known = (s: string | null): Lang | undefined => LANG_IDS.find((l) => l === s?.slice(0, 2).toLowerCase());
  let kept: string | null = null;
  try {
    kept = localStorage.getItem(KEY);
  } catch {
    // Not allowed to remember: ask the browser every time.
  }
  return known(kept) ?? navigator.languages.map(known).find((l) => l) ?? 'en';
}
export function keepLang(id: Lang): void {
  try {
    localStorage.setItem(KEY, id);
  } catch (e) {
    console.warn('Could not keep the language', e);
  }
}

/** On to the next one. Its words and letters are fetched first; until then, or if they cannot be, all stays as it was. */
export async function nextLang(): Promise<void> {
  const next = LANG_IDS[(LANG_IDS.indexOf(current) + 1) % LANG_IDS.length]!;
  try {
    await setLang(next);
    keepLang(next);
  } catch (e) {
    console.error(e);
  }
}

/** The text in the language of the game; as it is when there is nothing for it. */
export function tr(text: string): string {
  if (!dict.size || !text) return text;
  const whole = dict.get(text) ?? made.get(text);
  if (whole !== undefined) return whole;
  let out = text;
  for (const { re, to } of patterns) {
    const m = re.exec(text);
    if (!m) continue;
    out = to.replace(/\{(\d)\}/g, (_, n: string) => tr(m[Number(n) + 1]!));
    break;
  }
  if (made.size > 6000) made.clear();
  made.set(text, out);
  return out;
}
/** Names in a row: this one and that one. */
export const list = (names: readonly string[]): string => names.map(tr).reduce((a, b) => tr(AND).replace('{0}', () => a).replace('{1}', () => b));
/** Between two sentences: a space, except where sentences are written without one. */
export const sentences = (...parts: string[]): string => parts.filter(Boolean).map((p) => tr(p.trim())).join(current === 'ja' || current === 'zh' ? '' : ' ');
