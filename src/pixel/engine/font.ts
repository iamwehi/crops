/**
 * Two sizes of pixel writing. What is painted in the world (signs on houses, hearts) is small: `drawBits`.
 * Everything there is to read is set in the larger letters of letters.ts: `drawText`. It is given in English, and
 * `measure`, `wrap` and `drawText` put it into the language of the game (i18n) before anything else.
 */
import { onLang, tr, type Glyphs } from '../i18n';
import { LETTERS } from './letters';
import { makeCanvas } from './screen';

/** A proportional 5x7 bitmap font. Each glyph is five column bytes, lowest bit at the top. */
const HEX =
  '0000000000 00005F0000 0007000700 147F147F14 242A7F2A12 2313086462 3649562050 0000070000 001C224100 0041221C00 2A1C7F1C2A 08083E0808 0080603000 0808080800 0000606000 2010080402 ' +
  '3E5149453E 00427F4000 7249494946 2141494D33 1814127F10 2745454539 3C4A494931 4121110907 3649494936 464949291E 0000140000 0040340000 0008142241 1414141414 0041221408 0201590906 ' +
  '3E415D594E 7C1211127C 7F49494936 3E41414122 7F4141413E 7F49494941 7F09090901 3E41415173 7F0808087F 00417F4100 2040413F01 7F08142241 7F40404040 7F021C027F 7F0408107F 3E4141413E ' +
  '7F09090906 3E4151215E 7F09192946 2649494932 03017F0103 3F4040403F 1F2040201F 3F4038403F 6314081463 0304780403 6159494D43 007F414100 0204081020 0041417F00 0402010204 4040404040 ' +
  '0003070800 2054547840 7F28444438 3844444428 384444287F 3854545418 00087E0902 18A4A49C78 7F08040478 00447D4000 0040803D00 7F10284400 00417F4000 7C04780478 7C08040478 3844444438 ' +
  'FC18242418 18242418FC 7C08040408 4854545424 04043F4424 3C4040207C 1C2040201C 3C4030403C 4428102844 4C9090907C 4464544C44 0008364100 0000770000 0041360800 0201020402';

const GLYPHS = new Map<string, number[]>();
const trim = (cols: number[]): number[] => {
  let a = 0;
  let b = cols.length;
  while (a < b && !cols[a]) a++;
  while (b > a && !cols[b - 1]) b--;
  return cols.slice(a, b);
};
HEX.split(' ').forEach((g, i) => {
  const cols = [0, 2, 4, 6, 8].map((k) => parseInt(g.slice(k, k + 2), 16));
  GLYPHS.set(String.fromCharCode(32 + i), i ? trim(cols) : [0, 0]);
});
const extra: Record<string, number[]> = {
  '·': [8],
  '–': [8, 8, 8, 8, 8],
  '—': [8, 8, 8, 8, 8, 8, 8],
  '−': [8, 8, 8, 8, 8],
  '×': [0x22, 0x14, 8, 0x14, 0x22],
  '…': [0x40, 0, 0x40, 0, 0x40],
  '→': [8, 8, 8, 0x2a, 0x1c, 8],
  '♥': [0x0e, 0x1f, 0x3e, 0x7c, 0x3e, 0x1f, 0x0e],
};
for (const [k, v] of Object.entries(extra)) GLYPHS.set(k, v);
for (const [a, b] of [['‘', "'"], ['’', "'"], ['“', '"'], ['”', '"']] as const) GLYPHS.set(a, GLYPHS.get(b)!);

const glyph = (ch: string): number[] => GLYPHS.get(ch) ?? GLYPHS.get('?')!;

export function measureBits(text: string): number {
  let w = 0;
  for (const ch of text) w += glyph(ch).length + 1;
  return Math.max(0, w - 1);
}

export function drawBits(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, color = '#f2e9d0', opts: { shadow?: string; align?: 'left' | 'center' | 'right'; scale?: number } = {}): void {
  const s = opts.scale ?? 1;
  const w = measureBits(text) * s;
  const x0 = Math.round(opts.align === 'center' ? x - w / 2 : opts.align === 'right' ? x - w : x);
  const y0 = Math.round(y);
  const pass = (dx: number, dy: number, c: string): void => {
    ctx.fillStyle = c;
    let cx = x0 + dx;
    for (const ch of text) {
      const g = glyph(ch);
      for (let i = 0; i < g.length; i++) {
        const col = g[i]!;
        // Runs of set bits are drawn as one rectangle: long dialogue stays cheap.
        for (let b = 0; b < 8; b++) {
          if (!(col & (1 << b))) continue;
          let e = b + 1;
          while (e < 8 && col & (1 << e)) e++;
          ctx.fillRect(cx + i * s, y0 + dy + b * s, s, (e - b) * s);
          b = e;
        }
      }
      cx += (g.length + 1) * s;
    }
  };
  if (opts.shadow) pass(s, s, opts.shadow);
  pass(0, 0, color);
}

/** From one line to the next: in menus, and in what people say. */
export const LINE = 13;
export const SAY_LINE = 15;
const GAP = 1;
const SPACE = 4;

/** A letter as boxes to fill: x, y, width, height. */
interface Type { w: number; boxes: Array<[number, number, number, number]> }
const TYPE = new Map<string, Type>();
for (const [ch, [top, rows]] of Object.entries(LETTERS)) {
  const boxes: Type['boxes'] = [];
  // Runs along a row, joined downwards where the next row has the same one.
  rows.forEach((row, y) => {
    for (const m of row.matchAll(/#+/g)) {
      const above = boxes.find((b) => b[0] === m.index && b[2] === m[0].length && b[1] + b[3] === top + y);
      if (above) above[3]++;
      else boxes.push([m.index, top + y, m[0].length, 1]);
    }
  });
  TYPE.set(ch, { w: Math.max(...rows.map((r) => r.length)), boxes });
}
TYPE.set(' ', { w: SPACE - GAP, boxes: [] });
/**
 * The letters of a language that has too many to draw by hand (tools/glyphs.py). Han needs more than twelve dots to be bold
 * and still open, so these have two dots to a game pixel: 24 by 24, in a square of 12 that starts above the capitals.
 */
const DOTS = 24;
const MORE_TOP = -2;
const MORE: Type = { w: DOTS / 2 - GAP, boxes: [] };
let more: Glyphs = {};
/** Where each stands on the sheet, `ACROSS` to a row. */
let places = new Map<string, number>();
const ACROSS = 40;
/** All of them on one sheet for each ink, made when it is first wanted: far quicker to show than dots one by one. */
const sheets = new Map<string, HTMLCanvasElement>();
const MOST_SHEETS = 24;
function sheet(color: string): HTMLCanvasElement {
  let s = sheets.get(color);
  if (s) return s;
  const made = makeCanvas(ACROSS * DOTS, Math.ceil(places.size / ACROSS) * DOTS);
  s = made.canvas;
  const plain = color === '' ? null : sheet('');
  if (plain) {
    made.ctx.drawImage(plain, 0, 0);
    made.ctx.globalCompositeOperation = 'source-in';
    made.ctx.fillStyle = color;
    made.ctx.fillRect(0, 0, s.width, s.height);
  } else {
    const img = made.ctx.createImageData(s.width, s.height);
    for (const [ch, i] of places) {
      for (let y = 0; y < DOTS; y++) {
        const bits = parseInt(more[ch]!.slice(y * 6, y * 6 + 6), 16);
        const from = (Math.floor(i / ACROSS) * DOTS + y) * s.width + (i % ACROSS) * DOTS;
        for (let x = 0; x < DOTS; x++) if (bits & (0x800000 >> x)) img.data[(from + x) * 4 + 3] = 255;
      }
    }
    made.ctx.putImageData(img, 0, 0);
  }
  if (sheets.size >= MOST_SHEETS) sheets.delete([...sheets.keys()].find((k) => k !== '')!);
  sheets.set(color, s);
  return s;
}
onLang((glyphs: Glyphs) => {
  more = glyphs;
  places = new Map(Object.keys(glyphs).map((ch, i) => [ch, i]));
  sheets.clear();
  widths.clear();
});
const type = (ch: string): Type => TYPE.get(ch) ?? (places.has(ch) ? MORE : undefined) ?? TYPE.get('?')!;
export const hasGlyph = (ch: string): boolean => TYPE.has(ch) || places.has(ch);

const widths = new Map<string, number>();
export const measure = (text: string): number => width(tr(text));
function width(text: string): number {
  let w = widths.get(text);
  if (w === undefined) {
    w = 0;
    for (const ch of text) w += type(ch).w + GAP;
    w = Math.max(0, w - GAP);
    if (widths.size > 6000) widths.clear();
    widths.set(text, w);
  }
  return w;
}

/** Han, kana and their punctuation: a line may be broken between any two of them, except where these may not begin or end one. */
const WIDE = /[\u2e80-\u9fff\uf900-\ufaff\uff00-\uffef]/;
const NOT_FIRST = /^[、。，．：；！？）」』】》〉”’…ー々ぁぃぅぇぉっゃゅょゎァィゥェォッャュョヮ・～!?.,:;)%]/;
const NOT_LAST = /[（「『【《〈“‘([]$/;
/** The pieces a line is made of, each with whether a space comes before it. */
function pieces(para: string): Array<{ text: string; space: boolean }> {
  const out: Array<{ text: string; space: boolean }> = [];
  for (const [i, word] of para.split(' ').entries()) {
    let first = true;
    for (const text of word.match(new RegExp(`${WIDE.source}|(?:(?!${WIDE.source})[^])+`, 'g')) ?? ['']) {
      const last = out.at(-1);
      if (!first && last && (NOT_FIRST.test(text) || NOT_LAST.test(last.text))) last.text += text;
      else out.push({ text, space: first && i > 0 });
      first = false;
    }
  }
  return out;
}

/** Break text into lines no wider than `max` pixels. A word longer than a line is cut. */
export function wrap(text: string, max: number): string[] {
  const out: string[] = [];
  for (const para of tr(text).split('\n')) {
    let line = '';
    for (const { text: piece, space } of pieces(para)) {
      let word = piece;
      const joined = line ? `${line}${space ? ' ' : ''}${word}` : word;
      if (width(joined) <= max) {
        line = joined;
        continue;
      }
      if (line) out.push(line);
      while (width(word) > max) {
        let n = word.length - 1;
        while (n > 1 && width(word.slice(0, n)) > max) n--;
        out.push(word.slice(0, n));
        word = word.slice(n);
      }
      line = word;
    }
    out.push(line);
  }
  return out;
}

/** `y` is the top of the capitals. */
export function drawText(ctx: CanvasRenderingContext2D, english: string, x: number, y: number, color = '#f2e9d0', opts: { shadow?: string; align?: 'left' | 'center' | 'right'; scale?: number } = {}): void {
  const text = tr(english);
  const s = opts.scale ?? 1;
  const w = width(text) * s;
  const x0 = Math.round(opts.align === 'center' ? x - w / 2 : opts.align === 'right' ? x - w : x);
  const y0 = Math.round(y);
  // A window so small that a dot is less than one of its pixels: blend them, or strokes would go missing.
  const smooth = ctx.imageSmoothingEnabled;
  ctx.imageSmoothingEnabled = ctx.getTransform().a * s < 2;
  const pass = (d: number, c: string): void => {
    ctx.fillStyle = c;
    let cx = x0 + d;
    for (const ch of text) {
      const g = type(ch);
      if (g === MORE) {
        const i = places.get(ch)!;
        ctx.drawImage(sheet(c), (i % ACROSS) * DOTS, Math.floor(i / ACROSS) * DOTS, DOTS, DOTS, cx, y0 + d + MORE_TOP * s, (DOTS / 2) * s, (DOTS / 2) * s);
      } else for (const [a, b, bw, bh] of g.boxes) ctx.fillRect(cx + a * s, y0 + d + b * s, bw * s, bh * s);
      cx += (g.w + GAP) * s;
    }
  };
  if (opts.shadow) pass(s, opts.shadow);
  pass(0, color);
  ctx.imageSmoothingEnabled = smooth;
}
