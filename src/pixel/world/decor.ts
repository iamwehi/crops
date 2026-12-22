/**
 * What fills the streets and gardens: growth and clutter, as data. Coordinates are in tiles; (x, y) is where its foot stands.
 * Each place has a garden plan, drawn a character to a tile, and a list of things set down by hand on top of it.
 * maps.ts lays the ground from the same plan, so a rose always has its lawn and a cabbage its soil.
 */
import { pick, rngFor } from '../../engine/rng';
import type { LocId } from '../../v2/content/stage';
import type { FloraKind } from '../art/flora';
import type { Clutter } from '../art/props';
import type { Ground } from './maps';

export type DecorKind = FloraKind | Clutter;
export interface Decor {
  kind: DecorKind;
  x: number;
  y: number;
  variant?: number;
  /** Blocks the tiles its foot is on. Only for what is bulky; small growth is walked through. */
  solid?: boolean;
  /** Lies on the ground: drawn under everybody. */
  flat?: boolean;
}

/** Full-grown trees: a crown hides what stands up to five tiles behind the trunk. */
export const TREES = new Set<DecorKind>(['oak', 'maple', 'pine', 'blossom', 'willow']);
const SOLID = new Set<DecorKind>(['oak', 'maple', 'pine', 'blossom', 'willow', 'sapling', 'bush', 'bush-berry', 'bush-flower', 'hedge', 'stump', 'log', 'boulder', 'barrel', 'barrel-open', 'pot', 'pot-flower', 'planter', 'fence', 'fence-post', 'handcart', 'barrow', 'sacks', 'bin', 'mailbox', 'woodpile', 'bicycle', 'cafe-table', 'parasol', 'beehive', 'statue', 'hay', 'rowboat', 'signboard', 'trough', 'scarecrow', 'brazier', 'cabbage-crate', 'apple-crate', 'fish-crate', 'cable-reel', 'pallet', 'oil-drum', 'gravestone', 'cannon', 'cannonballs', 'weapon-rack', 'target', 'tent', 'anchor', 'tools', 'cellar-door']);
const FLAT = new Set<DecorKind>(['pebbles', 'leaves', 'clover', 'lilypad', 'rug', 'puddle', 'manhole', 'newspapers']);
/** Clutter is drawn from half a tile left of its foot; the long pieces run on to the right over this many tiles. */
const LONG: Partial<Record<DecorKind, number>> = { handcart: 2, barrow: 2, woodpile: 2, bicycle: 2, rowboat: 3, trough: 2, 'cable-reel': 2, pallet: 2, cannon: 2, 'weapon-rack': 2, tent: 3, 'cellar-door': 2, 'apple-crate': 2, 'fish-crate': 2 };
/** The tiles a piece blocks, or none. */
export function footprint(d: Decor): Array<[number, number]> {
  if (!d.solid) return [];
  return Array.from({ length: LONG[d.kind] ?? 1 }, (_, i) => [Math.floor(d.x) + i, Math.floor(d.y - 0.01)]);
}

type At = [x: number, y: number, variant?: number];
function put(kind: DecorKind, ...at: At[]): Decor[] {
  return at.map(([x, y, variant]) => ({ kind, x, y, ...(variant === undefined ? {} : { variant }), ...(SOLID.has(kind) ? { solid: true } : FLAT.has(kind) ? { flat: true } : {}) }));
}
/** A line of the same thing, left to right. */
const row = (kind: DecorKind, x0: number, x1: number, y: number, step = 1): Decor[] => put(kind, ...Array.from({ length: Math.floor((x1 - x0) / step + 1.001) }, (_, i): At => [x0 + i * step, y]));
/** A few of several kinds, thrown over an area but never on top of one another. */
function scatter(name: string, kinds: DecorKind[], n: number, [x, y, w, h]: [number, number, number, number], gap = 1.2): Decor[] {
  const r = rngFor('scatter', name);
  const out: Decor[] = [];
  for (let i = 0; i < n * 12 && out.length < n; i++) {
    const p: At = [x + r() * w, y + r() * h];
    if (out.every((o) => Math.hypot(o.x - p[0], o.y - p[1]) > gap)) out.push(...put(pick(r, kinds), p));
  }
  return out;
}

/** What each mark on a garden plan means: the ground, and what stands on it. A space leaves the street as it is. */
const MARKS: Record<string, [Ground, ...DecorKind[]]> = {
  '.': ['dirt'], ',': ['grass'], ';': ['grass'], _: ['grass'], s: ['soil'],
  h: ['grass', 'hedge'], B: ['grass', 'bush', 'bush-berry', 'bush-flower'], T: ['grass', 'tallgrass'], F: ['grass', 'fence'],
  r: ['grass', 'flowers-red'], w: ['grass', 'flowers-white'], b: ['grass', 'flowers-blue'], m: ['grass', 'flowers-mix'], R: ['grass', 'rosebush'], l: ['grass', 'lavender'], S: ['grass', 'sunflower'],
  c: ['soil', 'cabbage'], k: ['soil', 'carrot'], t: ['soil', 'tomato'], n: ['soil', 'beans'], y: ['soil', 'corn'], p: ['soil', 'pumpkin'],
};
/** What comes up by itself in a mown lawn (`,`) and in a wild corner (`;`). */
const LAWN: DecorKind[] = ['tuft', 'tuft', 'tuft', 'clover', 'clover', 'flowers-mix', 'pebbles', 'tuft'];
const WILD: DecorKind[] = ['tallgrass', 'tallgrass', 'tallgrass', 'tallgrass', 'fern', 'flowers-white', 'flowers-mix', 'flowers-blue', 'tuft'];

export const PLAN: Record<LocId, string[]> = {
  a: [
    '', '', '', '', '', '', '', '', '', '', '',
    '         mrwm_ lr_        _rlbmrwlmb',
    '          ,,,             ,,,,,,  ,,,',
    '', '',
    ',,,,,   ,,,,,,,,_l        l_,,,,,,  ,,,,,,,,',
    ';,,,,,hhhhhh,,,,,l bmwwmb l,,,hhhhhhh,,,,,,;',
    ';;,,,,hRRRRh___,,l r    r l,,,hRllllRh,,,,;;',
    ',,,,,,hrwbrh___...  w  w  __,,hrwwwwrh,,,,,,',
    ',,,,,.............        ..,,,mrbrm,,,,,...',
    '..................        .,...............,',
    '__,,,,,,,__,,_,,.l        l.,,_,,__,,,,,,_,,',
    ';;,,__,,,,,,,,,,.l        l...,,,,,,,,,,,,;;',
    ';;;,,_,,rwmb,,,,..        ....,,bmwr,,_,,;;;',
    ';;;T,,,rmwwrm,,,,l        l,,,,mrwwbm,,,,T;;',
    'TT;;TTBhhhhhhhBT,l        l,TBhhhhhhhhBTT;TT',
  ],
  b: [
    '', '', '',
    '                        ,',
    '                        ssss           ,,,,,',
    '                        tsnst       ,,,,,,,,',
    '                        scscs      lwlbmlwrl',
    '', '', '', '', '',
    'rwm,,,,l,m  rw,,        ,rwl,   ,mrwl,,,,rmw',
    ',,,,,,,,     ,,       .      ..  ,   ,,,,rwm',
    ',,,   ,.                   ,         .  ,,;;',
    ',,.........                          ..,;,b;',
    ',cscsc.                                 .,mw',
    ',sksks.                               .tsts,',
    ',cscsc.                               .scsc,',
    ',sksks.                              ..csks,',
    ',cscsc.        ,,         ,,         ..scsc,',
    ';,,,,...      ,,,        ,,,,       ...,,_,;',
    ';;__,,,,,,,,,.                 ..,,,,,,,,,,;',
    ';T,,,_,,pspsp,,,.            ..,,ysysys_,,T;',
    'TT;,,,,,spsps,,,,           .,,,,scscsc,,;TT',
    'TTTBTTShhhhhhhSTT,         ,,TShhhhhhhhSBTTT',
  ],
  c: [
    ';,',
    ',;',
    ';;                        ,   ,,, ,,,',
    ',;                       ,  ,,,,, SSS',
    ';;                       tst,,,,   ,l',
    ',,                       scs ,,    lw',
    ';;                       csc       ,m',
    ';,',
    '', '', '', '',
    'lrwrl  wmbmw    rwlwr   rwmwr   lrwrl  wbw',
    ' ,  ,    ,        ,       ,      ,',
    '', '',
    '         ,,  ,                  ,',
    '         ,,,,,,,              ,,,,',
    '         ,hhhhh ,,,     ,,,  ,,hhh',
    '         ,hRwRh,rwbr    mwrw,,,hRR',
    '         ,h_,_,,__,     __,  ,,,_,',
    '         ,rwbwr,             ,rwbr',
    '         ,,,,,,               ,,,,',
    '           ,                    ,',
    ',,,,rw,,,,,,,      rmwr       ,,,,,,wr,,,,,',
    ';TT;hhhhhhhhBT     hhhh  hhhh TBhhhhhhhh;TT;',
  ],
  d: [
    '', '', '',
    '          sns',
    ',         csc',
    'l         scs',
    '',
    ',,   ,      ,;,,    ;,,;',
    'T,;,  ,,T   ,,       ,T;,,,    ,,,;,,   ,,,;',
    '',
    ',T;,..,T,,, ..,;T,  ..,,;_ ..  ,;T,..,,T;,;T',
    '',
    ';T,, .,;,..,;,,   ,.   ,;,,  ,T;, .,,;T,,;;;',
    ';;,           ,,         ,,             ,;;;',
    ';T;           ;           ,             ,;T;',
    ';;,           ,          ,,              ,;;',
    ',T,           ,,         ,,             ,;T;',
    ',,,           ,,                    ,,  ,;,,',
    '              ,',
    ',,',
    ',',
    '', '', '', '', '',
  ],
  e: [
    '', '', '', '', '', '', '', '',
    ' ,                   ,,,',
    ' ;                ,,,,,,       ,,,,,,,,, ,;',
    ' ;                  ,       ,,,,,,,,,,,,,,;',
    ' T                    ,     ,,,,,,,,,,,,,;T',
    ' ;,               ,,,,     ,,,,FFFFFFFF,,;T',
    ' ;,,,           ,,,        ,,,,FtsnsntF,,,;',
    ' ;,,,,      ,,,         ,  __,,FksksksF,;',
    ' ;;,,,,,,,,,,,        ,,      ,FcscscsF,;;',
    ' T;,,,,,,,,,,                .........,,,;T',
    ' ;__,,,,,,,,,,               ,,,,,,,,,,,__;',
    ' ;,,,,,,,,,,,,,            ,,,,,,,,,,,,,,,;',
    ' T;,,,,,,,,,,,   ,        ,,,,,,,,,,,,,,,;T',
    ' ;;,,,,,,,,,,            ,,,,,,,,,,,,,,,,;;',
    ' ;;,,,,,,,,,,        ,    ,,,,,,,,,,,,,,,;;',
    ' T;;,,;rw,,,,,     ,       ,,,,wm;,,,,;,;TT',
    ' TT;;TTBTT;;TT,,           ,TT;TTBTT;;TBTTT',
    '                   ,    ,',
    '',
  ],
};
/** The ground a plan asks for at a tile, if it changes it. */
export function planned(loc: LocId, x: number, y: number): Ground | undefined {
  return MARKS[PLAN[loc][y]?.[x] ?? ' ']?.[0];
}
function garden(loc: LocId): Decor[] {
  const r = rngFor('garden', loc);
  const out: Decor[] = [];
  PLAN[loc].forEach((line, y) => [...line].forEach((ch, x) => {
    const wild = ch === ';';
    if (wild || ch === ',') {
      for (let n = wild ? 1 + r() * 0.6 : r() * 1.5; n >= 1; n--) out.push(...put(pick(r, wild ? WILD : LAWN), [x + 0.15 + r() * 0.7, y + 0.45 + r() * 0.5]));
      return;
    }
    const kinds = MARKS[ch]?.slice(1) as DecorKind[] | undefined;
    if (!kinds?.length) return;
    // What was planted stands in line; what blocks the way fills its tile exactly.
    const loose = SOLID.has(kinds[0]!) || MARKS[ch]![0] === 'soil' ? 0 : 0.24;
    out.push(...put(pick(r, kinds), [x + 0.5 + (r() - 0.5) * loose, y + 0.97 - r() * loose]));
  }));
  return out;
}

const HAND: Record<LocId, Decor[]> = {
  a: [
    // Under the hall: tubs along the front and the balustrade, and a founder on either side.
    ...put('statue', [13.5, 8.9], [30.5, 8.9]), ...row('planter', 12, 16.8, 9.8, 1.6), ...row('planter', 27.6, 32.4, 9.8, 1.6), ...put('pot-flower', [9.6, 9.7], [34.4, 9.7]),
    ...put('rug', [22, 8.9]), ...put('sapling', [9.7, 7.4], [34.3, 7.4]),
    // Coffee by the houses.
    ...put('parasol', [0.7, 12.8], [8.1, 12.7], [36.1, 12.8], [42.3, 12.9]), ...put('cafe-chair', [1.7, 12.6], [7.2, 12.9], [9.2, 12.8], [35.2, 12.7], [37.1, 12.9], [43.3, 12.8]),
    ...put('signboard', [3.6, 12.6]), ...put('bicycle', [40.7, 12.4]), ...put('pot-flower', [4.4, 12.4], [6.4, 12.4], [38.4, 12.4]),
    ...put('cat', [2.9, 14.2]), ...put('pigeon', [15.2, 15.2], [28.6, 16.2], [19.4, 21.6], [24.2, 14.8], [18.2, 8.6], [28.4, 7.4]), ...put('dog', [36.4, 20.9]), ...put('manhole', [15.5, 14.2]), ...put('newspapers', [10.9, 22.2]),
    ...put('barrow', [13.6, 22.8]), ...put('bucket', [30.6, 22.7]), ...put('leaves', [7, 22.4], [3.4, 24.6], [36.8, 22.6], [41.6, 22.8]),
    // The frame: crowns that stand below the picture.
    ...put('blossom', [15.2, 28.2], [28.6, 28.4]), ...put('oak', [10, 28.6], [34, 28.8]), ...put('maple', [-0.2, 27.6], [44, 27.8]),
  ],
  b: [
    // Every stall has run over onto the ground beside it.
    ...put('barrel', [12.8, 15.9], [32.6, 15.9]), ...put('sacks', [11.6, 15.9], [33.1, 18.9], [40.9, 13.9]), ...put('fish-crate', [32.5, 16.9]),
    ...put('cabbage-crate', [6.6, 18.95], [2.4, 15.7], [37.6, 18.9]), ...put('apple-crate', [11.6, 18.9], [39.6, 14.9], [11.8, 19.8]), ...put('barrel-open', [7, 17.9]), ...put('pallet', [34.6, 14.4]),
    ...put('barrow', [32.6, 13.9]), ...scatter('market', ['pebbles', 'tuft', 'tuft', 'clover'], 12, [14, 16, 17, 6.4], 2),
    // The flower seller.
    ...put('handcart', [8.2, 14.4]), ...put('pot-flower', [7.6, 13.4], [10.8, 13.6], [9.6, 13.2]), ...put('signboard', [6.7, 14.9]),
    ...put('scarecrow', [6.5, 24.2]), ...put('hay', [15.6, 23.9], [31.4, 23.6]), ...put('wagon-wheel', [14.6, 23.2]), ...put('tools', [31.2, 24.4]),
    ...put('chicken', [13.4, 21.2], [33.6, 21.3], [14.9, 21.9]), ...put('pigeon', [19.6, 14.4], [24.2, 20.3], [27.4, 19]), ...put('cat-black', [38.9, 20.6]), ...put('dog', [36.8, 16.9]),
    ...put('newspapers', [19.7, 13]), ...put('leaves', [25.4, 21.4], [17.4, 19.4]), ...put('puddle', [27.6, 22.4]), ...put('manhole', [18.4, 23.4]),
    // The upper street.
    ...put('bunting', [0.8, 8.06], [15.6, 8.06], [19.8, 8.06]),
    ...put('pot-flower', [1.5, 8.7], [11.6, 8.7], [22.6, 8.6]), ...put('barrel', [3.4, 8.8]), ...put('bicycle', [13.8, 8.7]), ...put('signboard', [20.4, 8.7]), ...put('cat', [5.6, 8.9]),
    ...put('planter', [25.4, 8.7], [26.5, 8.7], [33.5, 8.7], [34.6, 8.7]), ...put('ladder', [36.4, 8.5]), ...put('handcart', [37.6, 8.9]), ...put('milk', [28.4, 8.7]), ...put('sacks', [42.9, 9]), ...put('mailbox', [24.4, 8.7]), ...put('leaves', [39.6, 10.4], [42.6, 10.6]),
    // Antenna Hill grows its own.
    ...put('beehive', [37.5, 5.9], [39.6, 6], [41.7, 5.9]), ...put('barrel-open', [24.7, 3.2]), ...put('pot', [25.8, 3.1]), ...put('rug', [32.6, 3.6]), ...put('cafe-chair', [31.6, 3.1]), ...put('tools', [29.4, 3.2]), ...put('planter', [43.2, 5.1]), ...put('pot-flower', [29.3, 6.8], [32.6, 6.8]),
  ],
  c: [
    ...put('oak', [9.8, 18]), ...put('blossom', [33.4, 18]), ...put('pine', [0.8, 7.4], [1, 3.6]),
    ...put('bollard', [6, 13.2], [14.5, 13.2], [30, 13.2], [38, 13.2]), ...put('mailbox', [33.4, 11.7]), ...put('bicycle', [32.4, 8.8], [40.6, 23.6]), ...put('planter', [5.5, 8.7], [16.4, 8.7], [30.6, 8.7], [35.6, 8.8], [24.7, 8.7]),
    ...put('parasol', [1.4, 23.8], [7.4, 23.8], [35.6, 23.8]), ...put('cafe-chair', [0.4, 23.7], [2.4, 23.7], [6.4, 23.8], [8.4, 23.7], [34.6, 23.6], [36.6, 23.7]), ...put('signboard', [3, 23.4]), ...put('pot-flower', [5.6, 23.3], [39.4, 23.3], [37.4, 23.3]),
    ...put('pigeon', [20, 18.6], [27.2, 20.6], [19.4, 15.2]), ...put('manhole', [27.5, 14.8], [8.6, 15.4]), ...put('puddle', [37.6, 15.4]), ...put('dog', [15.2, 22.3]), ...put('cat', [2.8, 11.9]), ...put('leaves', [12.4, 16], [35.2, 15.2], [15, 19.2]),
    ...put('beehive', [35.4, 6]), ...put('parasol', [33.4, 3.2]), ...put('barrel-open', [26.6, 3.1]), ...put('pot-flower', [30.8, 6.8], [27.4, 6.8]),
    ...put('oak', [1.4, 28.2], [41.4, 28.4]), ...put('blossom', [9.8, 28.4]), ...put('maple', [34.4, 28.2]),
  ],
  d: [
    // Gone to seed between the tracks and the sheds.
    ...put('oil-drum', [40.6, 14.6], [41.5, 14.9], [15.4, 19.0], [16.2, 13.2]), ...put('cable-reel', [41.8, 13.4], [9.8, 20.8]), ...put('woodpile', [0.7, 13.9], [40.6, 16.9]), ...put('log', [1, 15.6]), ...put('pallet', [14.8, 16.2], [30.2, 8.6]), ...put('stump', [42.4, 8.6]),
    ...put('wagon-wheel', [25.4, 13.2]), ...put('tools', [14.5, 13.4]), ...put('puddle', [19.6, 14.4]), ...put('leaves', [23, 16]), ...scatter('yard', ['pebbles', 'tuft', 'tuft', 'clover'], 9, [16, 12.4, 9, 4.4], 1.6),
    // The quay.
    ...put('nets', [12, 20.9], [36, 20.9]), ...put('anchor', [15.3, 21.4]), ...put('rope', [28.5, 20.9]), ...put('fish-crate', [30.4, 20.8], [38.4, 20.9]), ...put('barrel', [33.4, 20.9], [34.5, 21.2]), ...put('barrel-open', [8, 21.2]), ...put('sacks', [6.4, 21]), ...put('handcart', [2, 21]), ...put('ladder', [27.2, 17.2]),
    ...row('bollard', 5, 14, 21.8, 4.5), ...row('bollard', 30, 42, 21.8, 4), ...put('cat', [31.8, 21.2]), ...put('cat-black', [11, 17.8]), ...put('pigeon', [19, 20.3], [35.5, 19], [6, 19.6]), ...put('manhole', [17.6, 18.4]), ...put('puddle', [29.6, 18.8]),
    ...put('rope', [25, 23.4]), ...put('barrel', [18.6, 24.8]), ...put('sacks', [25.4, 24.8]), ...put('lantern', [19.8, 24.8]), ...put('rowboat', [3, 24.2], [33, 24.6], [12, 25.6]), ...put('reeds', [0.6, 23.4], [1.4, 23.8], [15.6, 23.5], [16.4, 23.9], [28.6, 23.6], [42.6, 23.4], [43.3, 23.9]), ...put('lilypad', [8, 23.9], [9.3, 24.5], [38, 24.2], [40.3, 24.8], [30.2, 25.4]),
    // Hollis's balcony, and the platform.
    ...put('bunting', [0.8, 2.9], [5, 2.9]), ...put('pot-flower', [1.4, 5.8], [4.2, 5.8]), ...put('rug', [5.4, 3.6]), ...put('cafe-table', [7.6, 3.4]), ...put('cafe-chair', [8.6, 3.4]), ...put('barrel-open', [12.4, 2.9]), ...put('cat', [1, 3.4]),
    ...put('planter', [27.5, 4.9], [31.6, 4.7], [43.2, 4.8]), ...put('milk', [35.5, 6.9]), ...put('handcart', [26, 7.4]), ...put('mailbox', [25.6, 4.9]), ...put('sacks', [43, 6.9]), ...put('newspapers', [33.6, 7.4]), ...put('pigeon', [29.4, 7.2]),
  ],
  e: [
    ...put('tent', [5.6, 17.8], [9.4, 20]), ...put('brazier', [6.6, 20.8]), ...put('cable-reel', [2.4, 19.9]), ...put('weapon-rack', [12.4, 8.9]), ...put('barrel', [18.8, 10.6]), ...put('hay', [16.6, 11.9]), ...put('planter', [14.6, 11.9]), ...put('cannon', [2.2, 13.6], [38, 9.6]), ...put('cannonballs', [4.8, 13.8], [36.9, 9.4]), ...put('target', [41.4, 12], [41.4, 14.2]),
    ...put('scarecrow', [34.9, 14.3]), ...put('barrel-open', [29.4, 14.8]), ...put('bucket', [29.6, 15.8]), ...put('barrow', [35.4, 17.8]), ...put('hay', [30, 8.9], [31.6, 8.8]), ...put('sacks', [34.4, 8.6]),
    ...put('boulder', [32.5, 20.2], [12.4, 15.8], [25.9, 9.2]), ...put('stump', [37.6, 19.8]), ...put('log', [10.6, 22.8], [30.6, 22.6]), ...put('rock', [20.4, 10.8], [14.8, 19.6], [28.4, 18.6]), ...put('gravestone', [40.4, 22.6], [41.8, 22.9]), ...put('mushroom', [36.6, 20.3], [12.6, 23.6]), ...put('chicken', [31.6, 17.6], [34.6, 18.4]), ...put('cat-black', [22.6, 9.4]),
    ...put('ivy', [0.6, 8.05], [3.4, 8.05], [7.6, 8.05], [8.5, 8.05], [11.2, 8.05], [14.9, 8.05], [19.7, 8.05], [20.6, 8.05], [22.4, 8.05]), ...put('wagon-wheel', [22.8, 8.6]),
    ...scatter('fort', ['tuft', 'tuft', 'clover', 'pebbles', 'leaves'], 16, [14, 14.4, 13, 8], 1.8),
    // Trees that have seen the walls go up.
    ...put('oak', [0.2, 27.6], [35.5, 28]), ...put('maple', [12, 28.2]), ...put('blossom', [43.8, 26.6]), ...put('willow', [5, 28.4]), ...put('pine', [28.6, 28]),
  ],
};
export const DECOR = Object.fromEntries((Object.keys(PLAN) as LocId[]).map((l) => [l, [...garden(l), ...HAND[l]]])) as Record<LocId, Decor[]>;
