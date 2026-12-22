/**
 * Walking sprites, drawn in code after the painted figures in src/assets/figures. Heads are placed pixel by pixel in the
 * small maps below; bodies are built out of lit volumes, so that coats, arms and hems can move.
 */
import { makeCanvas, type Ctx } from '../engine/screen';
import { R, type Ramp } from './palette';

export type Dir = 'down' | 'up' | 'left' | 'right';
type View = 'front' | 'side' | 'back';

export const PW = 28;
export const PH = 38;
/** The lowest row of a shoe sole; the outline takes the one below. */
const FOOT = PH - 2;
const CX = PW / 2;

// ---------------------------------------------------------------- colours

const lo = (r: Ramp): Ramp => r.slice(0, 5);
const hi = (r: Ramp): Ramp => r.slice(1);
const SKIN = {
  pale: ['#a04c58', '#d4847c', '#f0b098', '#fcd2b8', '#ffe8d4'],
  fair: ['#8c3c38', '#c86c50', '#eca47c', '#fccca0', '#ffe8c8'],
  ruddy: ['#84302c', '#c05c44', '#e4906c', '#f8bc90', '#ffdcb4'],
  brown: ['#4c1e28', '#7c3a30', '#a85c3c', '#cc8450', '#e8ac70'],
  dark: ['#38182a', '#5c3030', '#844c38', '#a86c48', '#cc9464'],
} satisfies Record<string, Ramp>;
const HAIR = {
  black: ['#14122c', '#221e40', '#363458', '#565a80', '#8c98b8'],
  ebony: ['#1c1024', '#301c34', '#4a2c40', '#744650', '#a87468'],
  brown: ['#34181c', '#542a20', '#7c442a', '#a86a3c', '#d49c5c'],
  auburn: ['#4c1820', '#7c2c20', '#b04c28', '#dc7c3c', '#f8b468'],
  ash: ['#5c4464', '#8c7088', '#b8a0a4', '#dcccbc', '#fcf4dc'],
  silver: ['#50507c', '#7c80a8', '#acb4cc', '#dce2ea', '#ffffff'],
  white: ['#6c6c9c', '#9ca0c8', '#ccd2e4', '#f0f2f4', '#ffffff'],
  salt: ['#1e1c38', '#34344e', '#54546c', '#848494', '#c4c4c4'],
} satisfies Record<string, Ramp>;
const INKBLUE: Ramp = ['#14122e', '#21224c', '#32386e', '#4c5a98', '#8296cc'];
const NAVY: Ramp = ['#1a1c44', '#283262', '#3a4c88', '#5670ac', '#8ca8d4'];
const POLICE: Ramp = ['#12204a', '#1a3870', '#285898', '#4480bc', '#80b4dc'];
const OLIVE: Ramp = ['#2c3430', '#4a5834', '#74803c', '#a0a850', '#ccd07c'];
const PLUM: Ramp = ['#2c1c44', '#48305e', '#6c4c7c', '#947098', '#c0a0b8'];
const FERN: Ramp = ['#22422e', '#386a34', '#5c943a', '#8cbc4c', '#c4e07c'];
const ORANGE: Ramp = ['#8c2420', '#c8461c', '#f47820', '#fea83c', '#ffd878'];
const HONEY: Ramp = ['#8c401c', '#c86a1c', '#f0a028', '#fec848', '#ffec90'];
const SAGE: Ramp = ['#244854', '#38706c', '#589484', '#88b89c', '#bcdcb8'];
const PEARL: Ramp = ['#3c3c68', '#5c6490', '#8894b8', '#b4c0d4', '#e0e8ee'];
const KHAKI: Ramp = ['#443030', '#6c5038', '#947444', '#bc9c5c', '#dcc488'];
const SLATE: Ramp = ['#1e1c40', '#30345c', '#4a5478', '#6c7c9c', '#9cb0c4'];
const LEATHER: Ramp = ['#241420', '#40242a', '#643c34', '#905c40', '#c49060'];
const BLACK: Ramp = ['#12101e', '#20203a', '#363a58', '#5c6484', '#a4b0c4'];
const STRAW: Ramp = ['#8c5020', '#c48428', '#ecb83c', '#fcdc68', '#fff4b0'];
const CREAM = hi(R.cloth);

/** Letters used in the maps: five tones of a material, dark to light. */
const SLOTS = { skin: '01234', hair: 'abcde', cloth: 'ABCDE', top: 'fghij', legs: 'klmno', shoes: 'pqrst', white: 'uvwxy' } as const;
type Slot = keyof typeof SLOTS;
const FIXED: Record<string, string> = {
  '#': '#2c1434', W: '#f8f8ff', '=': '#a03c44', X: '#8c4c1c', Y: '#e8a82c', Z: '#fff0a0',
  R: '#d83440', r: '#8c1c3c', Q: '#f8705c', M: '#7c84a0', m: '#464a6c', N: '#d8e4ec', G: '#4c9c38', L: '#94d048', '&': '#6cdce4', '@': '#1c80a4',
};

// ---------------------------------------------------------------- heads

type Views = Record<View, string>;
/** Row 0 is the top of the skull; `up` lifts a map above it. */
interface Head { up: number; map: Views; }

const FACE: Views = {
  front: `
.....222222.....
....23333322....
...2333333322...
...3344433332...
...3444433332...
...3333333322...
..133333333321..
..124433333210..
...3443333332...
...2333333321...
....23333321....
.....122221.....`,
  side: `
.....222222.....
....22333332....
...2233333333...
...1223333333...
...1223344433...
...1223333333...
...1122333333...
...11223343333..
...1122344433...
....122333332...
.....1223332....
.....11222......`,
  back: `
.....222222.....
....22333322....
...2233333322...
...2333333322...
...2333333322...
...2333333322...
..122333333221..
..112333333211..
...2233333322...
...1223333221...
....12222211....
.....112211.....`,
};

type Eyes = 'open' | 'lash' | 'smile' | 'tired' | 'cool' | 'stern' | 'old' | 'glow';
const EYES: Record<Eyes, { front: string; side: string }> = {
  // Row 4 on: brow, lid, then the eye.
  open: { front: `
................
.....##..##.....
.....W#..W#.....
.....#*..#*.....`, side: `
................
..........##....
..........W#....
..........#*....` },
  lash: { front: `
................
....###..###....
.....W#..W#.....
.....#*..#*.....`, side: `
................
..........###...
..........W#....
..........#*....` },
  smile: { front: `
................
.....#....#.....
....#.#..#.#....
................`, side: `
................
..........#.....
.........#.#....
................` },
  tired: { front: `
......b..b......
....bb....bb....
.....##..##.....
.....*#..*#.....`, side: `
..........bb....
................
..........##....
..........*#....` },
  cool: { front: `
....bb....bb....
................
....###..###....
.....W*..W*.....`, side: `
..........bbb...
................
..........###...
..........W*....` },
  stern: { front: `
....bb....bb....
.....bb..bb.....
.....W#..#W.....
.....1....1.....`, side: `
.........bb.....
..........bb....
..........W#....
................` },
  old: { front: `
....bbb..bbb....
................
.....##..##.....
....1.1..1.1....`, side: `
.........bbb....
................
..........##....
.........1..1...` },
  glow: { front: `
................
.....YY..YY.....
.....ZZ..ZZ.....
................`, side: `
................
..........YY....
..........ZZ....
................` },
};
type Mouth = 'smile' | 'grin' | 'small' | 'flat' | 'frown' | 'none';
const MOUTH: Record<Mouth, { front: string; side: string }> = {
  smile: { front: `
......=..=......
.......==.......`, side: `
................
...........==...` },
  grin: { front: `
......=WW=......
.......==.......`, side: `
...........W=...
...........=....` },
  small: { front: `
................
.......==.......`, side: `
................
...........=....` },
  flat: { front: `
................
......===.......`, side: `
................
...........==...` },
  frown: { front: `
.......==.......
......1..1......`, side: `
...........=....
..........1.....` },
  none: { front: '.', side: '.' },
};

const HEADS = {
  short: { up: 2, map: { front: `
......cddcb.....
....bcdeddccb...
...bcddedccbba..
..bcdedccbccbba.
..bcddcbccbbbba.
..bccbb.cb.bbba.
..bcb...b...bba.
..bb.........ba.
..a...........a.`, side: `
.....bccdcb.....
...bccddeddcb...
..bccddeddccdc..
..bbccddccdccdb.
.abbccccbccbccb.
.abbbccbbcb..b..
.abbbbcbb.......
.aabbbb.........
..aabb..........
...aab..........`, back: `
.....bcddcb.....
...bcddeddcbb...
..bcddeddccbbb..
..bcddddcccbbba.
.bccddccdccbbba.
.bcdccccccbcbba.
.bccccbccbbbbba.
.bbccbbcbbcbba..
..bbcbbbbbbbba..
...bbabbabbaa...
....aabaabaa....` } },
  /** A quiff and shaved sides. */
  crop: { up: 2, map: { front: `
.....ddcc.......
...cdeeddccc....
..cdeedddcccb...
..cdddccccbbbb..
..bcccbbbbbbba..
..bb........ba..
..ba........aa..
..a..........a..`, side: `
.......cddddc...
....bcdeeedddc..
...bcddedddccd..
..bbcddccccccc..
..bbbccbbbbb....
..abbbbb........
..aabbb.........
...aaab.........
....aa..........`, back: `
.....cddccc.....
...cdeeddccb....
..cdeedddccbbb..
..cdddddcccbbb..
..bcddcccbbbba..
..bbcccbbbbbba..
..abbcbbbbbbaa..
...abbbbbbbaa...
...aababbabaa...
....aaaaaaaa....` } },
  wild: { up: 5, map: { front: `
.....d....d.....
.d..cde..cdd..d.
.cd.cdedcdec.dc.
..ddcdeddedddcb.
.dcdedeeddedcdb.
dcdeddeddddccbcb
.cdedccdccdccbb.
dcddcb.cb.cbccba
.cdcb......bcbb.
cdccb......bbcba
.cbc........bba.
..cb........ba..
.cb..........ab.`, side: `
...d...d..d.....
.d.cd.dec.dd.d..
.cdcdddeddec.dc.
..cddeddeddddc..
dcddeddeddddcdd.
.cdddedddcddcc..
ccddddddccccbc..
.bcdddcdcc.b....
dccddccccb......
.bccdccbb.......
cbbcccbb........
.cbbcbb.........
..cb.bb.........
.b..ab..........`, back: `
.....d....d.....
.d..cde..cdd..d.
.cd.cdedcdec.dc.
..ddcdeddedddcb.
.dcdedeeddedcdb.
dcdeddeddddccbcb
.cdeddeddcdccbb.
dcddeddcddcdccba
.cddcddcdcccbbb.
cdccdccdccbcbcba
.cbccdccbccbbba.
..cbbccbcbbbab..
.cb.bbcbbcba.ab.
....b.bb.ab.....` } },
  bob: { up: 2, map: { front: `
.....ccddcb.....
...ccdeedcccb...
..cdedceddcbcb..
..deddcddeccbba.
.cdedcddecbcbba.
.ceddccdcb.bcba.
.cddccb.....bba.
.cdeb.......bba.
.bcdb.......bba.
.ccdb.......cba.
.cdcb.......bba.
.bccdcb....bcba.
..bccb.....bba..`, side: `
.....ccdddb.....
...bccdeedcdc...
..bccdeedcddec..
.bbccedcddeddc..
.bbcdcdceddccdb.
.bccdcdcddcb.cb.
.bbcdccddcb.....
.abcdcdccb......
.abbcdcdcb......
.bbccdcdcb......
.abcdccdcb......
.aabccdccbb.....
..aabbcccb......`, back: `
.....ccddcb.....
...ccdeecdccb...
..cdeedcddccbb..
.cdeddceddcbcba.
.cdedcddecdcbba.
.cddcdedcdcbbba.
.ccdcddccdcbcba.
.bcdccdcbccbbba.
.bcccdccbcbcbaa.
.ccdcdcbccbcbba.
.bcdccbccbcbbba.
.bbccdcbbcbbaa..
..abbabb.bba....` } },
  /** Down over the shoulders, a lock across the brow. */
  long: { up: 2, map: { front: `
.....ccddcc.....
...bcdeeddccb...
..bcdedcddccbb..
..cdedccccdccba.
.bcddcccc.bccba.
.cddcccb...bcba.
.cdccb......bba.
.bcdc.......cba.
bcdcb.......bbaa
cdccb.......cbba
bcddc......ccbba
.bcdcc....bcdbaa
bcdccb....cdbcba
cddcb......cdcba
.bccc......bcba.
..bcb......cba..`, side: `
.....ccdddc.....
...bccdeeddcb...
..bccdeeeddccb..
.bbcddeedddccc..
.bbccdddddcdccb.
.bccdcddccb.bcb.
.bbcdccdccb.....
.abcdcdccb......
abbccdcdcb......
abcdccdcccb.....
bbcdcdccdcb.....
.abcdccdccb.....
.abbcdcddccb....
.bbcdccdcdcb....
..abccdcccb.....
...abbccdcb.....
....aabcb.......`, back: `
.....ccddcc.....
...bcdeeddccb...
..bcdeeedddccb..
.bcdeeedddcccba.
.bcdeeddddcccba.
.bcddddddccccba.
.bccddcddccbcba.
bbcddccddccbbbaa
bbcddccdcccbbbba
bccdcccdccbcbbba
bccdccddccbcbbaa
.bcddcdccccbbba.
bbccdccdcbccbbaa
abccdccccbcbbba.
.abccbccbbcbbaa.
..abcbbcbbbbaa..
...abb.abb.aa...` } },
  /** Parted, with a knot at the back. */
  bun: { up: 5, map: { front: `
......bccb......
.....bcddcb.....
.....bcccba.....
.....abbbaa.....
...bcdedcdccb...
..bcdeddccddcb..
..cdeddcbcccdba.
..cdddc..bcccba.
..cdc......bcba.
..cc........cba.
..cb........bba.
..b..........a..
..b..........a..`, side: `
................
.bccb...........
bcddcb.ccddc....
bcdccbcdeeddcb..
bccbbcddeeddccb.
.bbabcddedddccc.
...bccdddccccccb
..bbccccccbb.cb.
..bbbccccb......
..abbbccb.......
...abbbb........
....abbb........
.....ab.........`, back: `
................
................
......cccb......
....bcdddccb....
...cddcccbccb...
..cdedbccbacdb..
..cdebcddcbacba.
.bcddbcddcbacba.
.bcddbccccbacba.
.bcccabccbaccba.
.bbcccaaaaccbba.
..bbcccbccbbba..
..abbccbcbbbaa..
...abbcbcbbaa...
....aabbbaa.....` } },
  bald: { up: 0, map: { front: `
................
......44........
.....444........`, side: `
................
.......444......
......444.......
................
................
..bb............
..cbb...........
..cbbb..........
...bbb..........`, back: `
................
......44........
.....444........
................
................
................
..cb........bb..
..ccbccbccbbbb..
..bccbccbbbbba..
...bbbbbbbbba...
....aabbbaa.....` } },
  /** A kerchief knotted under the chin. */
  scarf: { up: 3, map: { front: `
......CCCC......
....CDEDDDCB....
...CDEEDDDCCB...
..CDEDDDCDCCBB..
..CDDEDCDDCCBB..
.CDDDCCCCCCBCBA.
.CDDCbcddcbBCBA.
.CDCbcd..cbaBBA.
.CDCc......bBBA.
.CDCb......aBBA.
.CCCb......aBBA.
.BCDC......BBBA.
..CDDC....CBBA..
...CDDC..CCBA...
....BCDDCCBA....
......BCCA......
.....CDBBCB.....
.....CC..BB.....`, side: `
.....CCDDC......
...CCDEEDDCC....
..CCDEEDDDDCC...
.BCCDEDDDCDDCC..
.BCDDDDCDDDCCC..
.BCCDDDDDCCCCB..
BBCCDCDDDDCbcb..
BBCCDDDCDDCb....
BBCCCDDDDCb.....
ABBCCDCDDCb.....
ABBCCCDDCB......
.ABBCCDDCCB.....
.AABBCCDDCCB....
..AABBCCDDCCB...
....AABBCCDDC...
......AABBCB....
..........CDB...
..........CB....`, back: `
......CCCC......
....CDEDDDCB....
...CDEEDDDCCB...
..CDEDDDCDCCBB..
..CDDEDCDDCCBB..
.CDDDDDDDCCBCBA.
.CDEDCDDDDCCBBA.
.CDDDDDCDCCCBBA.
.CDDCDDDDCBCBBA.
.CCDDDCDDCCCBBA.
.BCDDDDDCCBCBAA.
.BCCDCDDCCCBBA..
..BCCDDCCCBBBA..
...BCCDDCCBBA...
....BBCCCBBA....
......BCBA......
.......BA.......` } },
  /** Cloth wound high over the hair, tied behind. */
  wrap: { up: 5, map: { front: `
......CDDC......
....CDEEDDCB....
...CDEDDCCDCB...
..CDEDDCDDDCCB..
..CDDCDEEDDCCBA.
.CDDCDEEDDCBCCB.
.CDCDEDDCCBCDCBA
.CCDEDDCBCDDCCBA
.BCDDCBBBBCCDCB.
..bBBbccb.bBBBA.
..cb........ab..
..cb.........b..
..b..........a..
..Y..........Y..`, side: `
......CDDDC.....
....CDEEDDDCC...
...CDEEDDCDDCB..
..CDEDDCCDDDDC..
..CDDDCDDEDDCCB.
..CDDCDEEDDDDCB.
.CCDCDEDDDDCCCC.
CDBBCDDDCCCCBBB.
DDCBBCCBBBBBbb..
CDDCBbbcbb......
.CBBbbbbb.......
..DCBbab........
.CDB.ab.........
.CB..Y..........`, back: `
......CDDC......
....CDEEDDCB....
...CDEDDDCCCB...
..CDEDDDDCDCCB..
..CDDDEDDDCCCBA.
.CDDDEDDDCCDCCB.
.CDCDDDDCCDCCBBA
.CCDCDDCCDCCBCBA
.BBCDCCCDCCBCBB.
..BBCCBDCBBCBBA.
..bcBBDEDCBBab..
..bbbCDCDCbbba..
...bCDCBCDCba...
...CDCB..CDCB...
...CCB....BCB...` } },
  /** The seal bearer's hat: a creased crown and a brim wider than the shoulders. */
  widehat: { up: 6, map: { front: `
.........CC..CCB..........
........CDDCBCDCBA........
........CEDDCCCCBA........
........DEDCCCCBBA........
........DDDCCCBBBA........
........YZYYYYYXXA........
......CDrRRQRRRRrACB......
...CDEEDDDDDCCCCCCCCBBA...
.CDEEEDDDDCCCCCCCBBBBBBBA.
CDDDCCCCCCCBBBBBBBBBBAAAAA
.AAAAAAAAAAAAAAAAAAAAAAAA.`, side: `
.........CDCC.............
........CDEDCCCB..........
........CDEDDCCCB.........
........CDDDDCCCB.........
........CDDDCCCBB.........
........XYYZYYYYX.........
.......BrRRRQRRRrCC.......
...BCCDDDDDDDDCCCCCCCBB...
.BCDDEEEEDDDDDDCCCCCCCCBB.
BCCCDDDDDCCCCCCCCBBBBBBBAA
.AAAAAAAAAAAAAAAAAAAAAAAA.`, back: `
.........CCDCCCB..........
........CDEDDCCCBA........
........CEEDDCCCBA........
........DEDDCCCBBA........
........DDDCCCCBBA........
........YZYYYYYXXA........
......CDrRRQRRRRrACB......
...CDEEDDDDDCCCCCCCCBBA...
.CDEEEDDDDCCCCCCCBBBBBBBA.
CDDDCCCCCCCCCBBBBBBBBAAAAA
.BCCCCCBBBBBBBBBBBBAAAAAA.` } },
  /** A peaked service cap with a badge. */
  peaked: { up: 5, map: { front: `
......CDDDCB......
...CDDEEDDDCCBB...
..CDEEEDDDCCCCBBA.
.CDEEDDDYYCCCCCBBA
.CDDDDDYZZYCCCBBBA
..CDDDCXYYXCCBBBA.
...pqqqqXXqqqqqp..
...pqrssrqqqqppp..
..pqrsttsrqqqqppp.
...pppppppppppppp.
..bb..........ba..
..cb..........ba..
...b..........a...`, side: `
....CDDDDCC.......
..CDEEDDDDDCCC....
.CDEEEDDDDDDCCCB..
.CDEDDDDDDDCYYCCB.
.BCDDDDDDCCYZZYCB.
..BCCDDDCCCCXYCB..
...pqqqqqqqqqqqq..
...pqqqqqqqrsssqq.
....bbcbb...qrsttq
...abbbcb.....pppp
...abbbb..........
....abb...........`, back: `
......CDDDCB......
...CDDEEDDDCCBB...
..CDEEEDDDCCCCBBA.
.CDEEDDDDDCCCCCBBA
.CDDDDDDDCCCCCBBBA
..CDDDDCCCCCCBBBA.
...pqqqrrqqqqqpp..
...pqqrrqqqqqqpp..
...bbcccbccbbbaa..
...bccbccbcbbbba..
...bbcbcbbbbbbaa..
....abbbbabbbaa...
.....aabaabaa.....` } },
  /** A flat cap in checked wool. */
  flatcap: { up: 3, map: { front: `
.....CDDDCCB....
...CDEEDCDDCCB..
..CDEDDCDDCDCCB.
.CDDCDDDCDDCCBBA
.CDDDCDDDCCBCCBA
.BCDDCCCDCCCCBBA
..AABBBBBBBBAAA.
..bAAAAAAAAAAba.
..cb........bba.
..cb........bba.
...b.........a..`, side: `
....CDDDCC......
..CDEEDCDDCC....
.CDEDCDDDCDDCC..
.CDDDDCDDDCDDCCC
.BCDCDDDCDDCCCCB
.BBCCDDCDCCBBBBB
..bbccbbbAAAAAA.
..bbccbb........
..abbbcb........
...abbb.........
....abb.........`, back: `
.....CDDDCCB....
...CDEEDCDDCCB..
..CDEDDCDDCDCCB.
.CDDCDDDCDDCCBBA
.CDDDCDDDCCBCCBA
.BCDDCCCDCCCCBBA
.BBCCDCCCCBCBBA.
..bABBBBBBBBAba.
..bccbccbbcbbba.
..bbcbbcbbbbba..
...bbcbbbbbaa...
....aabbabaa....` } },
  /** A straw hat with a ribbon. */
  straw: { up: 6, map: { front: `
......CDDDDCCB......
.....CDEEDEDDCB.....
.....DEEDEDDCCB.....
.....DEDEDDCDCB.....
.....RQQRRRRRrr.....
...CCRQRRRRRrrrCB...
.CDEEDDEDDCDCCCCCBA.
CDEDEEDEDDDCDCCBCBBA
.BCCCDCCDCCCCBCBBBA.
...AAAAABAAAAAAAA...
....bcccbbcbccbba...
....ccd......ccba...
....ccb.......cba...
....cc........bba...
....dcb.......bba...
...cddb.......bcba..
...cdc........ccba..
...bcb.........bb...`, side: `
......CDDDDCC.......
.....CDEEDEDDC......
.....DEEDEDDCDB.....
.....DEDEDDCDCB.....
.....RQQRRRRRrr.....
..CCRRQRRRRRrrrCB...
.CDEEDDEDDCDCCCCCBB.
CDEDEEDEDDDCDCCBCBBB
.BCCCDCCDCCCCBCBBBA.
...AAAAABAAAAAAAA...
....abbccccbb.cb....
....abbccdcb........
....abbbccb.........
....abbbccb.........
.....bbcdcb.........
.....bcdccb.........
......bccb..........`, back: `
......CDDDDCCB......
.....CDEEDEDDCB.....
.....DEEDEDDCCB.....
.....DEDEDDCDCB.....
.....RQQRRRRRrr.....
...CCRQRRRRRrrrCB...
.CDEEDDEDDCDCCCCCBA.
CDEDEEDEDDDCDCCBCBBA
.BCCCDCCDCCCCBCBBBA.
...ABBBBBBBBBAAAA...
....bccdccbcccbba...
....bcddcccdccbba...
....bccdccdcccbba...
.....bccdcccbcba....
.....bbccdccbbba....
......bccdccbb......
......rRRQRrra......
.......bcdcb........
.......bccbb........` } },
  /** Tousled, for small heads. */
  tuft: { up: 2, map: { front: `
......cd..c.....
...cdcdeddcdb...
..cdeddedccdcb..
..cdedcddcccbbb.
.bcddcdccbccbba.
.bcdc.cb.bbcbba.
..cc...b...bba..
..cb........ba..`, side: `
......dc.cd.....
...cdcddeddcd...
..cdeddeddcddc..
.bcdedddcddccdb.
.bccddcdccdccc..
.abccdccccb.cb..
.abbcccbcb......
..abbccb........
..aabbb.........`, back: `
......cd..c.....
...cdcdeddcdb...
..cdeddeddcdcb..
..cdedcddcccbbb.
.bcddcddccdcbba.
.bcddcdcccbcbba.
.bccdccdcccbbba.
.bbccdccbcbbba..
..bbccbbcbbbaa..
...abbabbabaa...` } },
} satisfies Record<string, Head>;

/** Hair that hangs in front of the face, from row 7 down. */
const BEARDS: Record<string, { front: string; side: string }> = {
  full: { front: `
...cb......bba..
...ccddccddcba..
...cdeddcddcba..
...cdd#==#dcba..
...bcdedddccba..
....cdeddccba...
....bcdddcbba...
.....bccccba....
......bbba......`, side: `
.....bccb.......
.....bccdccddd..
.....bcdddddcdc.
.....bccddd#==..
......bcddddcdc.
......bbcdddddc.
.......bccdddc..
........bccdc...
.........bbb....` },
  tash: { front: `
................
.....cddccc.....
....bccbbccba...`, side: `
................
..........cddc..
.........bccbc..` },
  long: { front: `
................
....cdd..dcb....
...cdedddddcb...
...cdd#==#dcb...
...bcdeddddcb...
....cdededcb....
....bcdddccb....
.....cdddcb.....
.....bcdcb......
......bcb.......`, side: `
................
......bccddcdd..
......bccdddcdc.
......bccdd#==..
.......bccddddc.
.......bbccdddc.
........bccdddb.
.........bccdc..
..........bccb..
...........bc...` },
};

// ---------------------------------------------------------------- the cast

type Wear = 'ruler' | 'suit' | 'uniform' | 'work' | 'hoodie' | 'dress' | 'layers' | 'inventor' | 'office' | 'smock' | 'jumper' | 'kid' | 'waistcoat';
type Carry = 'bread' | 'laptop' | 'board' | 'folder' | 'pot' | 'basket' | 'cane';
interface Look {
  skin: Ramp;
  hair: Ramp;
  top: Ramp;
  legs: Ramp;
  shoes?: Ramp;
  /** Hat, scarf or anything else on the head. */
  cloth?: Ramp;
  /** Apron or shirt. */
  white?: Ramp;
  head: keyof typeof HEADS;
  wear: Wear;
  eyes?: Eyes;
  iris?: string;
  mouth?: Mouth;
  beard?: keyof typeof BEARDS;
  glasses?: string;
  goggles?: boolean;
  carry?: Carry;
  /** Where the skull starts, from the top of the sprite: smaller is taller. */
  y?: number;
  /** Half the width of the chest. */
  half?: number;
  sash?: boolean;
  old?: boolean;
  /** Drawn as a shape without a face. */
  shade?: boolean;
  small?: boolean;
}
const brandt: Look = { skin: SKIN.ruddy, hair: ['#5c2024', '#94402c', '#c87048', '#e8a87c', '#fce0c0'], top: NAVY, legs: NAVY, shoes: BLACK, head: 'bald', beard: 'full', wear: 'suit', eyes: 'smile', mouth: 'none', half: 7, y: 5 };
const noor: Look = { skin: SKIN.brown, hair: HAIR.ebony, top: FERN, legs: FERN, shoes: LEATHER, cloth: ORANGE, white: CREAM, head: 'wrap', wear: 'dress', eyes: 'lash', iris: '#6c3c1c', glasses: '#f0b83c', mouth: 'smile', half: 4 };
const vale: Look = { skin: SKIN.pale, hair: HAIR.silver, top: INKBLUE, legs: INKBLUE, shoes: BLACK, white: hi(R.blue), head: 'crop', wear: 'suit', eyes: 'cool', iris: '#2c64b0', mouth: 'flat', y: 4 };
const LOOKS: Record<string, Look> = {
  ruler: { skin: ['#1a1030', '#2c1a3c', '#4a2c48', '#6c4450', '#946458'], hair: HAIR.black, top: INKBLUE, legs: BLACK, shoes: BLACK, cloth: INKBLUE, head: 'widehat', wear: 'ruler', mouth: 'none', y: 7 },
  brandt,
  'brandt-sash': { ...brandt, sash: true },
  dace: { skin: SKIN.ruddy, hair: HAIR.black, top: POLICE, legs: ['#141c44', '#1e2e60', '#2e4880', '#4a6ca4', '#7ca0c8'], shoes: BLACK, cloth: POLICE, head: 'peaked', beard: 'tash', wear: 'uniform', eyes: 'stern', iris: '#3c2430', mouth: 'none', half: 7, y: 6 },
  dunya: { skin: SKIN.fair, hair: HAIR.silver, top: OLIVE, legs: PLUM, shoes: SLATE, cloth: lo(R.red), head: 'scarf', wear: 'layers', eyes: 'old', mouth: 'smile', carry: 'pot', y: 9, half: 5, old: true },
  hollis: { skin: SKIN.ruddy, hair: HAIR.white, top: ['#40241c', '#6c4424', '#9c6c2c', '#c89840', '#ecc870'], legs: PLUM, shoes: LEATHER, white: CREAM, head: 'wild', wear: 'inventor', eyes: 'open', iris: '#3888a0', mouth: 'grin', goggles: true, y: 8, half: 5, old: true },
  ines: { skin: SKIN.pale, hair: HAIR.brown, top: lo(R.blue), legs: lo(R.blue), shoes: hi(R.wood), cloth: CREAM, white: CREAM, head: 'bun', wear: 'dress', eyes: 'lash', iris: '#6c4428', mouth: 'small', half: 4, y: 6 },
  noor: { ...noor, carry: 'bread' },
  'noor-plain': noor,
  pau: { skin: SKIN.fair, hair: HAIR.salt, top: ['#1a2858', '#24448c', '#3468b4', '#5494d4', '#90c8f0'], legs: SLATE, shoes: BLACK, white: hi(R.iron), head: 'short', wear: 'work', eyes: 'tired', iris: '#4c3440', mouth: 'frown', half: 5, y: 6 },
  ruth: { skin: SKIN.fair, hair: HAIR.ash, top: ['#6c3030', '#a05038', '#cc7c48', '#eca868', '#fcd498'], legs: SAGE, shoes: hi(R.wood), white: CREAM, head: 'bob', wear: 'office', eyes: 'open', iris: '#4c5c50', glasses: '#2c7c94', mouth: 'smile', carry: 'board', half: 4, y: 8, old: true },
  teo: { skin: SKIN.dark, hair: HAIR.black, top: HONEY, legs: KHAKI, shoes: ['#241c30', '#40344c', '#c04838', '#f0dcc0', '#fffaf0'], head: 'short', wear: 'hoodie', eyes: 'open', iris: '#4c2820', glasses: '#c8e8f4', mouth: 'smile', carry: 'laptop', y: 6 },
  vale,
  wren: { skin: SKIN.pale, hair: HAIR.black, top: PEARL, legs: PEARL, shoes: SLATE, white: hi(R.cloth), head: 'bob', wear: 'office', eyes: 'cool', iris: '#3c4878', mouth: 'small', carry: 'folder', half: 4, y: 5 },
  successor: { ...vale, skin: ['#1c1640', '#2a2458', '#3c3674', '#524c90', '#7470b0'], hair: ['#1e1a48', '#302c64', '#464484', '#6464a4', '#9494cc'], top: lo(R.night), legs: lo(R.night), shoes: lo(R.night), white: lo(R.night), shade: true },
  man1: { skin: SKIN.ruddy, hair: HAIR.brown, top: lo(R.brick), legs: SLATE, shoes: LEATHER, white: CREAM, head: 'short', beard: 'tash', wear: 'smock', eyes: 'open', iris: '#5c3424', mouth: 'none', half: 5, y: 7 },
  man2: { skin: SKIN.brown, hair: HAIR.ebony, top: lo(R.roofGreen), legs: KHAKI, shoes: LEATHER, cloth: lo(R.plank), white: CREAM, head: 'flatcap', wear: 'waistcoat', eyes: 'open', iris: '#4c2820', mouth: 'smile', y: 7 },
  man3: { skin: SKIN.fair, hair: HAIR.white, top: ['#4c1c54', '#74307c', '#a04c9c', '#c878b4', '#eca8cc'], legs: KHAKI, shoes: LEATHER, white: CREAM, head: 'bald', beard: 'long', wear: 'jumper', eyes: 'old', mouth: 'none', carry: 'cane', y: 9, old: true },
  woman1: { skin: SKIN.brown, hair: HAIR.ebony, top: lo(R.red), legs: lo(R.red), shoes: LEATHER, white: CREAM, head: 'long', wear: 'dress', eyes: 'lash', iris: '#5c3020', mouth: 'smile', carry: 'basket', half: 4, y: 7 },
  woman2: { skin: SKIN.fair, hair: HAIR.auburn, top: ['#1c5068', '#287c94', '#3cacb4', '#70d0c8', '#b0f0dc'], legs: ['#1c5068', '#287c94', '#3cacb4', '#70d0c8', '#b0f0dc'], shoes: hi(R.wood), cloth: STRAW, white: CREAM, head: 'straw', wear: 'dress', eyes: 'lash', iris: '#388048', mouth: 'smile', half: 4, y: 7 },
  child: { skin: SKIN.fair, hair: HAIR.auburn, top: HONEY, legs: lo(R.blue), shoes: lo(R.red), white: CREAM, head: 'tuft', wear: 'kid', eyes: 'open', iris: '#3c7848', mouth: 'grin', y: 13, half: 4, small: true },
  constable: { skin: SKIN.fair, hair: HAIR.brown, top: POLICE, legs: SLATE, shoes: BLACK, cloth: POLICE, white: CREAM, head: 'peaked', wear: 'uniform', eyes: 'stern', iris: '#34486c', mouth: 'flat', y: 6 },
};
/** Groups that stand together. */
const GROUPS: Record<string, string[]> = {
  stallholders: ['man1', 'woman1', 'man2'],
  shoppers: ['woman2', 'woman1', 'child'],
  onlookers: ['woman2', 'man3', 'child'],
  townsfolk: ['man2', 'woman2', 'man3'],
  supporters: ['man3', 'man1', 'woman1'],
  crowdmid: ['man2', 'woman1', 'man1'],
  crowdback: ['woman2', 'man3', 'man2'],
  crowdedge: ['man1', 'man3', 'woman2'],
  patrol: ['constable', 'constable'],
};
export const membersOf = (look: string): string[] => GROUPS[look] ?? [LOOKS[look] ? look : 'man1'];

// ---------------------------------------------------------------- bodies

const parsed = new Map<string, string[]>();
const rowsOf = (map: string): string[] => {
  let r = parsed.get(map);
  if (!r) parsed.set(map, (r = map.trim().split(/\s+/)));
  return r;
};
/** Folds: how far the light reaches across a volume wanders from row to row, so that no edge of tone runs straight. */
const FOLD = [0, 1, 1, 0, -1, 0, 0, 1, -1, -1, 0];

/** Paints one figure into a grid of colours, so that nothing has to be read back from a canvas. */
function draw(grid: string[], name: string, L: Look, view: View, frame: number): void {
  const front = view === 'front';
  const side = view === 'side';
  const pal: Record<string, string> = { ...FIXED, '*': L.iris ?? '#4c2c34', '%': L.skin === SKIN.dark || L.skin === SKIN.brown ? '#c8603c' : '#f08c78' };
  for (const [slot, letters] of Object.entries(SLOTS) as [Slot, string][]) {
    const ramp = L[slot] ?? CREAM;
    for (let i = 0; i < 5; i++) pal[letters[i]!] = ramp[i]!;
  }
  if (L.shade) for (const k of '#W=*%XYZRrQMmN') pal[k] = L.skin[k === '#' ? 0 : 2]!;
  const each = (x: number, y: number, w: number, h: number, f: (i: number) => void): void => {
    const [x0, y0, x1, y1] = [Math.round(x), Math.round(y), Math.round(x) + Math.round(w), Math.round(y) + Math.round(h)];
    for (let j = Math.max(0, y0); j < Math.min(PH, y1); j++) for (let i = Math.max(0, x0); i < Math.min(PW, x1); i++) f(j * PW + i);
  };
  const p = (ch: string, x: number, y: number, w = 1, h = 1): void => each(x, y, w, h, (i) => { grid[i] = pal[ch]!; });
  /** The same, but only on what is already there: patterns stop where the cloth stops. */
  const on = (ch: string, x: number, y: number, w = 1, h = 1): void => each(x, y, w, h, (i) => { if (grid[i]) grid[i] = pal[ch]!; });
  const darker = new Map<string, string>();
  for (const letters of Object.values(SLOTS)) for (let i = 4; i > 0; i--) darker.set(pal[letters[i]!]!, pal[letters[i - 1]!]!);
  /** A shadow falling on whatever is there: one tone down its own ramp. */
  const dim = (x: number, y: number, w: number, h = 1): void => each(x, y, w, h, (i) => { grid[i] = darker.get(grid[i]!) ?? grid[i]!; });
  const stamp = (map: string, x: number, y: number): void => {
    rowsOf(map).forEach((r, j) => {
      for (let i = 0; i < r.length; i++) if (r[i] !== '.') p(r[i]!, x + i, y + j);
    });
  };
  /** A rounded volume, lit from the left: one [x, width] for every row. */
  const vol = (m: string, y: number, spans: [number, number][], seed = 0): void => {
    spans.forEach(([x, w], j) => {
      const k = w > 5 ? FOLD[(j * 3 + seed) % FOLD.length]! : 0;
      const a = Math.max(1, Math.round(w * 0.4) + k);
      const b = Math.max(a + 1, Math.round(w * 0.72) + k);
      p(m[2]!, x, y + j, w);
      p(m[3]!, x, y + j, a);
      if (w > b) p(m[1]!, x + b, y + j, w - b);
      if (w > 9) p(m[0]!, x + w - 1, y + j);
    });
  };
  const box = (x: number, w: number, h: number): [number, number][] => Array.from({ length: h }, () => [x, w]);

  const bob = frame ? 1 : 0;
  /** Which way the step throws the cloth: -1, 0 or 1. */
  const s = frame === 1 ? -1 : frame === 2 ? 1 : 0;
  const skull = (L.y ?? 7) + bob;
  const by = skull + 11;
  const hw = L.half ?? 5;
  const room = FOOT + 1 - by + bob;
  const wy = by + Math.round(room * 0.54);
  const [T, B, U, S, K] = [SLOTS.top, SLOTS.legs, SLOTS.white, SLOTS.shoes, SLOTS.skin];
  const heavy = hw > 6;

  // ---- parts

  const shoe = (x: number, y: number, w: number, far = false): void => {
    p(S[far ? 1 : 2]!, x, y - 1, w);
    p(S[far ? 0 : 1]!, x, y, w);
    if (!far) p(S[3]!, x + (side ? w - 3 : 1), y - 1, side ? 2 : 1);
  };
  /** Trousers, or bare legs, from a row down to the shoes. */
  const legs = (m: string, y0: number, w = 4): void => {
    const n = FOOT - 1 - y0;
    if (side) {
      const one = (dir: number, far: boolean): void => {
        const lift = dir < 0 ? 1 : 0;
        for (let j = 0; j < n - lift; j++) {
          const x = CX - 2 + Math.round((dir * 4 * j) / n);
          p(m[far ? 1 : 2]!, x, y0 + j, w);
          p(m[far ? 0 : 1]!, x + w - 1, y0 + j);
          if (!far) p(m[3]!, x, y0 + j, 1);
        }
        shoe(CX - 2 + dir * 4, FOOT - lift, w + 1, far);
      };
      one(-s, true);
      one(s, false);
      return;
    }
    for (const i of [-1, 1]) {
      const lift = s === i ? 2 : 0;
      const x = i < 0 ? CX - w : CX;
      vol(m, y0, box(x, w, n - lift), i);
      if (lift) p(m[1]!, x, y0 + n - lift - 2, w, 2);
      else p(m[1]!, x + 1, y0 + n - 1, w - 1);
      shoe(i < 0 ? x - 1 : x, FOOT - lift, w + 1);
    }
    p(m[0]!, CX - (s > 0 ? 1 : 0), y0 + 1, 1, n - 2);
  };
  /** Cloth that hangs and swings: a skirt, or the tails of a coat. */
  const skirt = (m: string, y0: number, y1: number, w0: number, w1: number, folds = [-0.5, 0.05, 0.55]): void => {
    const n = y1 - y0;
    const at = (j: number): [number, number] => {
      const t = Math.min(1, (j / n) * 1.15);
      const h = w0 + (w1 - w0) * Math.sqrt(t);
      const drift = side ? (frame ? -2 : 0) * t : s * t;
      return [Math.round(CX - h + drift - (side ? t : 0)), Math.round(h * 2)];
    };
    vol(m, y0, Array.from({ length: n + 1 }, (_, j) => at(j)), 3);
    folds.forEach((f, i) => {
      for (let j = 1 + ((i * 2) % 3); j <= n; j++) {
        const [x, w] = at(j);
        const q = Math.round(x + w / 2 + (f * w) / 2 + (j > n * 0.6 ? s * 0.6 : 0));
        p(m[f > 0.3 ? 0 : 1]!, q, y0 + j);
        if (j > 2) p(m[f < 0.3 ? 4 : 2]!, q - 1, y0 + j);
      }
    });
    const [x, w] = at(n);
    p(m[1]!, x, y1, w);
    p(m[2]!, x + 1, y1, Math.round(w * 0.3));
  };
  const chest = (m: string, y0: number, y1: number, h0 = hw, waist = h0): void => {
    const n = y1 - y0;
    const d = side ? 1 : 0;
    const spans: [number, number][] = [];
    for (let j = 0; j <= n; j++) {
      const h = (j === 0 ? h0 - 1 : h0 + ((waist - h0) * j) / n) - d;
      spans.push([Math.round(CX - h), Math.round(h * 2)]);
    }
    vol(m, y0, spans, 1);
    p(m[4]!, spans[1]![0] + 1, y0 + 1, 2);
    p(m[0]!, spans[n]![0] + 1, y1, spans[n]![1] - 1);
  };
  type Arm = { len?: number; bare?: number; cuff?: string; glove?: string; w?: number };
  /** One sleeve and a hand. `i` is -1 for the arm on the left of the picture; from the side it is the near one. */
  const arm = (m: string, i: number, o: Arm = {}): void => {
    const { len = wy - by + 1, bare = 0, cuff, glove, w = 3 } = o;
    const hand = glove ?? '321';
    if (side) {
      const far = i < 0;
      const dir = far ? s : -s;
      for (let j = 0; j < len; j++) {
        const x = CX - 2 + Math.round((dir * 4 * j) / len);
        const r = j >= len - bare ? K : m;
        if (far) p(r[1]!, x, by + 1 + j, w);
        else {
          p(r[2]!, x, by + 1 + j, w);
          p(r[j < 3 ? 4 : 3]!, x, by + 1 + j);
          p(r[0]!, x + w - 1, by + 1 + j);
        }
      }
      const x = CX - 2 + dir * 4;
      if (cuff) p(cuff, x, by + len, w);
      p(hand[far ? 2 : 0]!, x + (dir > 0 ? 1 : 0), by + 1 + len, 2, 2);
      if (!far) p(hand[1]!, x + 1 + (dir > 0 ? 1 : 0), by + 2 + len, 1);
      return;
    }
    const swing = s === 0 ? 0 : s === i ? 1 : -1;
    const x0 = i < 0 ? CX - hw - w + 1 : CX + hw - 1;
    const n = len + (swing < 0 ? -1 : 0);
    for (let j = 0; j < n; j++) {
      const x = x0 + (j === 0 ? -i : 0) + (swing > 0 && j > n / 2 ? -i : 0);
      const r = j >= n - bare ? K : m;
      p(r[i < 0 ? 3 : 2]!, x, by + 1 + j, w);
      p(r[i < 0 ? 1 : 0]!, x + w - 1, by + 1 + j);
      if (i < 0 && j > 0 && j < 4) p(r[4]!, x, by + 1 + j);
      if (i > 0) p(r[1]!, x, by + 1 + j);
    }
    const x = x0 + (i < 0 ? 0 : 1) + (swing > 0 ? -i : 0);
    if (cuff) p(cuff, x0 + (swing > 0 ? -i : 0), by + n, w);
    p(hand[1]!, x, by + 1 + n, 2, 2);
    p(hand[0]!, x, by + 1 + n);
  };
  const arms = (m: string, o: Arm = {}): void => {
    if (side) return;
    arm(m, -1, o);
    arm(m, 1, o);
  };
  /** From the side the far arm goes behind everything and the near one in front. */
  const wrapSide = (m: string, body: () => void, o: Arm = {}, holding = false): void => {
    if (side && !holding) arm(m, -1, o);
    body();
    if (!holding) {
      if (side) arm(m, 1, o);
      else arms(m, o);
    }
  };
  /** Both forearms brought forward to hold something. */
  const hold = (m: string, y: number, reach = 4): void => {
    if (side) {
      for (let j = 0; j < y - by; j++) {
        p(m[j < 3 ? 4 : 3]!, CX - 2, by + 1 + j);
        p(m[2]!, CX - 1, by + 1 + j);
        p(m[0]!, CX, by + 1 + j);
      }
      p(m[3]!, CX - 1, y - 1, reach + 1);
      p(m[2]!, CX - 1, y, reach + 1);
      p(m[0]!, CX - 1, y + 1, reach);
      p('3', CX + reach, y - 1, 2);
      p('2', CX + reach, y, 2);
      return;
    }
    for (const i of [-1, 1]) {
      const x0 = i < 0 ? CX - hw - 2 : CX + hw - 1;
      for (let j = 0; j <= y - by; j++) {
        const x = x0 + (j === 0 ? -i : 0);
        p(m[i < 0 ? 3 : 2]!, x, by + 1 + j, 3);
        p(m[i < 0 ? 1 : 0]!, x + 2, by + 1 + j);
        if (i < 0 && j > 0 && j < 4) p(m[4]!, x, by + 1 + j);
      }
      if (!front) continue;
      const inner = i < 0 ? x0 + 1 : x0 - 1;
      p(m[i < 0 ? 3 : 2]!, inner, y, 3, 2);
      p(m[0]!, inner, y + 2, 3);
      p('3', i < 0 ? inner + 3 : inner - 2, y, 2);
      p('2', i < 0 ? inner + 3 : inner - 2, y + 1, 2);
    }
  };

  // ---- clothes

  const wear: Record<Wear, () => void> = {
    ruler() {
      const hem = FOOT - 2 + bob;
      legs(B, hem - 2);
      if (side) arm(T, -1, { glove: 'rqp', len: 9 });
      const wide = side ? 7 : 9.5;
      skirt(T, by + 4, hem, 5, wide, front ? [-0.62, 0.7] : side ? [-0.45, 0.25] : [-0.6, -0.15, 0.5]);
      const n = hem - by - 4;
      if (front) {
        // The coat falls open from the waist and shows what it is lined with.
        for (let y = wy - 1; y <= hem; y++) {
          const t = (y - wy + 1) / (hem - wy + 1);
          const a = Math.round(CX - 0.5 - t * 2.4 + s * t);
          const b = Math.round(CX + 0.5 + t * 2.6 + s * t);
          p('r', a, y, b - a);
          p('R', a, y, Math.max(1, Math.round((b - a) * 0.5)));
          if (t > 0.45) p('Q', a, y);
          p('Y', a - 1, y);
          p('f', b, y);
          p('i', b + 1, y);
        }
        p('f', CX, by + 5, 1, wy - by - 6);
        p('Y', CX - 1, wy - 2);
      } else if (!side) {
        for (let y = wy + 1; y <= hem; y++) {
          const t = (y - wy) / (hem - wy);
          p('r', CX + Math.round(s * t), y, t > 0.5 ? 2 : 1);
          if (t > 0.5) p('R', CX + Math.round(s * t), y);
          p('f', CX - 1 + Math.round(s * t), y);
        }
        p('Y', CX - 3, wy - 1, 2);
        p('X', CX + 2, wy - 1, 2);
      }
      // Lining and stitching along the hem.
      const half = (t: number): number => 5 + (wide - 5) * Math.sqrt(Math.min(1, t * 1.15));
      const drift = side ? (frame ? -3 : -1) : s;
      const left = Math.round(CX - half(1) + drift);
      for (let x = left + 1; x < left + wide * 2 - 1; x++) {
        if (front && Math.abs(x - CX - s) < 4) continue;
        p(x < CX ? 'R' : 'r', x, hem);
      }
      if (side) for (let j = 5; j <= n; j++) {
        // The tails turn over behind and catch the light.
        const x = Math.round(CX - half(j / n) + drift * Math.min(1, (j / n) * 1.15));
        p('R', x, by + 4 + j);
        if (frame) p('r', x + 1, by + 4 + j);
      }
      if (side) arm(T, 1, { glove: 'srq', len: 9, cuff: 'Y' });
      else arms(T, { glove: 'srq', len: 9, cuff: 'Y' });
      // A cape to the elbows. It opens in front and comes to a point behind.
      const reach = side ? [4, 5, 5.5, 6, 6.5, 6.5, 6] : [4, 6, 7, 7.5, 8, 8.5, 8.5];
      const back = side && frame ? 1 : 0;
      const cape = reach.map((h, j): [number, number] => [Math.round(CX - h) - (j > 3 ? back : 0), Math.round(h * 2)]);
      if (!side) for (const x of [CX - 7, CX + 4]) p('r', x, by + 7, 4);
      else p('r', CX - 5 - back, by + 7, 9);
      vol(T, by, cape, 2);
      const last = cape[6]!;
      p('Y', last[0], by + 6, 4);
      p('X', last[0] + 4, by + 6, last[1] - 4);
      p('Z', last[0] + 2, by + 6);
      for (const [f, y0] of [[0.24, 3], [0.6, 2], [0.82, 3]] as const) for (let j = y0; j < 6; j++) {
        const [x, w] = cape[j]!;
        p(f < 0.5 ? 'g' : 'f', x + Math.round(w * f), by + j);
        p(f < 0.5 ? 'j' : 'h', x + Math.round(w * f) - 1, by + j);
      }
      p('j', cape[1]![0] + 1, by + 1, 3);
      p('j', cape[2]![0] + 1, by + 2, 1);
      if (front) {
        p('f', CX, by + 1, 1, 6);
        // The seal, on its chain.
        stamp('Y......X .Y....X. ..Xffff. ..fYYXf. .fYZYYXf .fYYRYXf ..fXXXf.', CX - 4, by);
      } else if (!side) {
        stamp('Y YY fY', CX - 1, by + 5);
        p('f', CX, by + 2, 1, 4);
        p('i', CX - 1, by + 2, 1, 3);
      } else stamp('.YX YZX .X.', CX + 3, by + 3);
    },
    suit() {
      const hem = wy + 1;
      wrapSide(T, () => {
        legs(B, wy, heavy ? 6 : 4);
        chest(T, by, hem, hw, hw + (heavy ? 1 : 0));
        if (front) {
          // Shirt, tie, lapels.
          stamp(heavy
            ? `i.wxxv.g
               ji.xv.gg
               hji..ggf
               .hjMMgf.
               .fMMmmf.
               .fMMmmf.
               ..fMmmf.
               ..fMmf..
               ...ff...`
            : `jwxggwvh
               ijxhgvhg
               .ijhgvg.
               ..ihggf.
               ...jgf..
               ...hf...
               ...Yf...
               ..hhf...
               ...hf...`, CX - 4, by + 1);
          p('w', CX + hw - 4, by + 3, 2);
          p('y', CX + hw - 4, by + 2, 1);
          if (heavy) {
            stamp('Y.....Y .Y...X. ..YZX..', CX - 4, by + 6);
            p('f', CX - 6, wy - 1, 3);
            p('f', CX + 3, wy - 1, 3);
          } else {
            p('f', CX - 4, wy - 2, 2);
            p('f', CX + 2, wy - 2, 2);
          }
          if (L.sash) for (let j = 0; j < hem - by; j++) {
            const x = CX + hw - 4 - Math.round(j * 1.1);
            p('R', x, by + 1 + j, 4);
            p('Q', x, by + 1 + j);
            p('r', x + 3, by + 1 + j);
            if (j % 2) p('Y', x + 1, by + 1 + j);
          }
        } else if (side) {
          if (heavy) {
            // The waistcoat goes before him.
            vol(T, by + 3, [4, 5, 5, 6, 6, 6, 5].map((w) => [CX + 2, w]));
            stamp('Y... .Y.X ..Z.', CX + 3, by + 5);
          }
          p('x', CX + 2, by, 2, 2);
          p('j', CX + 2, by + 2, 1, 3);
          p('f', CX + 3, by + 5, 1, wy - by - 4);
          if (L.sash) for (let j = 0; j < 4; j++) p(j % 3 ? 'R' : 'Q', CX + 4 - j, by + 3 + j, 3);
        } else {
          p('f', CX, by + 6, 1, hem - by - 5);
          p('i', CX - 1, by + 6, 1, hem - by - 6);
          if (L.sash) for (let j = 0; j < hem - by - 1; j++) p(j % 4 ? 'R' : 'Q', CX - hw + 2 + j, by + 1 + j, Math.min(4, hw * 2 - 2 - j));
        }
      }, { cuff: 'x', w: heavy ? 4 : 3 });
    },
    uniform() {
      const coat = name === 'constable';
      wrapSide(T, () => {
        legs(B, wy, heavy ? 6 : 4);
        if (coat) skirt(T, wy - 1, FOOT - 4 + bob, side ? 4 : 5, side ? 5 : 7, side ? [-0.2, 0.4] : front ? [0] : [-0.5, 0, 0.5]);
        chest(T, by, wy, side && heavy ? hw - 1 : hw, side && heavy ? hw - 1 : hw + (heavy ? 1 : 0));
        const w = side ? hw : hw + (heavy ? 1 : 0);
        p(coat ? 'w' : 'k', CX - w + 1, wy - 1, w * 2 - 2, 2);
        p(coat ? 'x' : 'l', CX - w + 1, wy - 1, w);
        if (front) {
          p('Z', CX - 1, wy - 1);
          p('Y', CX, wy - 1);
          p('Y', CX - 1, wy, 2);
          stamp('jh..hg .jggh.', CX - 3, by);
          if (coat) {
            for (let y = by + 2; y < wy - 1; y += 2) {
              p('Y', CX - 3, y);
              p('Y', CX + 2, y);
            }
            for (let j = 0; j < wy - by - 1; j++) p(j < 4 ? 'x' : 'w', CX - 5 + j, by + 1 + j, 1);
          } else {
            p('f', CX, by + 2, 1, wy - by - 3);
            p('i', CX - 1, by + 2, 1, wy - by - 3);
            for (const x of [CX - 6, CX + 2]) {
              p('j', x, by + 4, 4);
              p('g', x, by + 5, 4, 2);
              p('f', x, by + 7, 4);
              p('Y', x + 1, by + 5);
            }
            // Keys, torch and stick on the belt.
            p('N', CX - 6, wy + 1, 1, 2);
            p('Y', CX - 5, wy + 1);
            p('#', CX + 5, wy, 2, 3);
            p('m', CX + 5, wy);
          }
          stamp('YZ. ZYX .X.', CX + (coat ? 0 : 2) + (coat ? 1 : 1), by + 2);
        } else if (side) {
          p('Y', CX + 2, by + 3, 2);
          if (!coat) p('#', CX - 4, wy + 1, 2, 5);
        } else {
          p('g', CX - hw + 2, by + 3, hw * 2 - 4);
          p('f', CX, by + 4, 1, wy - by - 5);
          p('j', CX - hw + 2, by + 2, hw);
          if (!coat) {
            p('#', CX + 5, wy, 2, 5);
            stamp('YX #m ##', CX - 5, wy - 1);
          } else stamp('Y..X Y..X', CX - 2, wy - 1);
        }
        if (!side) {
          p('Y', CX - hw, by + 1, 3);
          p('X', CX + hw - 3, by + 1, 3);
        }
      }, coat ? { cuff: 'w', glove: 'yxw' } : { bare: 4, w: heavy ? 4 : 3 });
      if (!coat && front) stamp('Y.Y .Y. Y.Y .Y.', CX + hw, by + 3);
    },
    work() {
      wrapSide(T, () => {
        legs(B, wy, 4);
        for (const x of side ? [] : [CX - 5, CX]) p('n', x + 1, wy + 4, 2);
        chest(T, by, wy + 1, side ? 5 : hw, side ? 5 : hw + 1);
        if (front) {
          stamp('ji.ww.ih .jiwvih. ..jivh..', CX - 4, by);
          p('f', CX, by + 3, 1, wy - by - 1);
          p('j', CX - 1, by + 3, 1, wy - by - 1);
          for (let y = by + 4; y <= wy; y += 2) p('Y', CX + 1, y);
          for (const x of [CX - 5, CX + 2]) {
            p('j', x, by + 5, 3);
            p('f', x, by + 6, 3);
            p('f', x, wy - 1, 3);
          }
        } else if (side) p('f', CX + 1, by + 6, 3);
        else {
          p('j', CX - 4, by + 3, 5);
          p('f', CX - 4, by + 4, 9);
          p('g', CX, by + 5, 1, wy - by - 4);
        }
      }, { cuff: 'j', len: wy - by });
      // His cap, in his hand.
      if (front && !frame) stamp('.ijih. ijihhg #####f', CX - 3, wy);
    },
    hoodie() {
      const f = (): void => {
        legs(B, wy, 5);
        if (!side) for (const x of [CX - 5, CX + 2]) {
          p('n', x, wy + 3, 3);
          p('k', x, wy + 5, 3);
        }
        chest(T, by, wy + 1, side ? 6 : hw + 1, side ? 6 : hw + 1);
        p('h', CX - 5, wy + 1, 10);
        for (let x = CX - 5; x < CX + 5; x += 2) p('g', x, wy + 1);
        if (front) {
          stamp('ij......hg gijj..ihhf .gghhggf. ..W..W... ..W..W...', CX - 5, by);
          p('g', CX - 4, wy - 3, 8);
          p('f', CX - 5, wy - 2, 1, 2);
          p('f', CX + 4, wy - 2, 1, 2);
        } else if (!side) stamp('.ijjjiihg. gijjiihhgf .gijihhgf. ..gghggf.. ...gffg...', CX - 5, by);
        else stamp('.ijjih gijihg .ggfg.', CX - 6, by);
      };
      if (L.carry && !(!front && !side)) f();
      else wrapSide(T, f, { cuff: 'g' });
    },
    dress() {
      const hem = FOOT - 1 + bob - (name === 'woman1' || name === 'woman2' ? 2 : 0);
      const bib = name === 'ines' || name.startsWith('noor');
      wrapSide(T, () => {
        legs(bib ? K : 'uuvwx', hem - 1, 3);
        skirt(B, wy - 2, hem, 4, side ? 6 : 8, front ? [-0.72, 0.68] : [-0.55, 0, 0.5]);
        chest(T, by, wy - 1, side ? 5 : hw + 0.5, 4);
        // Apron: over the skirt, and for the bakers up to the neck.
        if (front) {
          for (let y = wy - 1; y < hem - 1; y++) {
            const t = (y - wy + 1) / (hem - wy);
            const h = Math.round(3 + t * 2.4);
            const x = CX - h + Math.round(s * t);
            const w = h * 2;
            p('w', x, y, w);
            p('x', x, y, Math.round(w * 0.6));
            p('v', x + w - 1, y);
            if (t > 0.2) p('v', x + Math.round(w * 0.66), y);
            if (t > 0.35) p('y', x + 2, y);
            if (t > 0.5) p('v', x + 1, y);
          }
          p(bib ? 'v' : 'R', CX - 5 + s, hem - 2, 10);
          if (!bib) for (let x = CX - 5; x < CX + 5; x += 2) p('Y', x + s, hem - 2);
          if (bib) {
            p('w', CX - 3, by + 3, 6, wy - by - 3);
            p('x', CX - 3, by + 3, 4, wy - by - 3);
            p('y', CX - 3, by + 3, 3);
            p('x', CX - 3, by, 1, 3);
            p('w', CX + 2, by, 1, 3);
            p('v', CX - 3, wy - 1, 6);
            stamp('uuuu xxvw .vv.', CX - 1, wy + 3);
          } else {
            stamp(name === 'woman1' ? 'x.33.w .x32w. ..xw..' : 'yx33wv yxRrwv ..Rr..', CX - 3, by);
            p(name === 'woman1' ? 'Y' : 'R', CX - 4, wy - 2, 8);
          }
        } else if (side) {
          for (let y = bib ? by + 3 : wy - 1; y < hem - 1; y++) {
            const t = Math.max(0, (y - wy) / (hem - wy));
            const x = CX + 1 + Math.round(t);
            p('x', x, y, 3 + Math.round(t * 1.4) - (frame ? Math.round(t) : 0));
            p('v', x, y);
          }
          p('w', CX - 4, wy - 1, 8);
          stamp('wx. xvw .w. x.v', CX - 6, wy - 1);
        } else {
          p('w', CX - 4, wy - 1, 8);
          stamp('xw..xw .xvvw. wx..xv .w..v. .x..w.', CX - 3, wy - 2);
          if (bib) {
            stamp('x....w .x..w. ..xw..', CX - 3, by + 1);
          }
        }
        if (name === 'woman1') {
          // Dots, sewn on where the cloth is, not in rows.
          const dots = front ? [[-5, 2], [5, 2], [-6, 5], [6, 5]] : [[-4, 3], [-1, 5], [3, 3], [-6, 7], [2, 8], [5, 6]];
          if (!side) for (const [x, y] of dots as [number, number][]) on('x', CX + x + (y > 5 ? s : 0), wy - 1 + y);
        }
        if (name === 'woman2') for (let x = 0; x < PW; x += 2) on('o', x, hem);
      }, bib ? { bare: 4, len: wy - by, cuff: undefined } : { cuff: 'x', bare: name === 'woman2' ? 4 : 0, len: wy - by }, !!L.carry && (front || side));
    },
    layers() {
      const hem = FOOT - 2 + bob;
      wrapSide(T, () => {
        legs('uuvwx', hem - 1, 4);
        skirt(B, wy - 1, hem, 5, side ? 6 : 7, [-0.45, 0, 0.5]);
        p('o', CX - 6 + s, hem - 1, 4);
        chest('klmno', by, wy, 4);
        if (side) {
          skirt(T, wy - 1, hem - 3, 5, 6, [-0.3]);
          chest(T, by, wy, 6, 6);
        } else if (front) {
          for (let y = by; y < hem - 3; y++) {
            const g = 2 + (y > wy ? Math.round((y - wy) / 3) : 0);
            const h = y < by + 1 ? 4 : y > wy ? 7 : 6;
            p('i', CX - h, y, h - g);
            p('h', CX - g - 2, y, 2);
            p('j', CX - g - 1, y);
            p('g', CX + g, y, h - g);
            p('h', CX + g, y, 1);
          }
          p('f', CX - 6, hem - 4, 4);
          p('f', CX + 3, hem - 4, 4);
          stamp('jjj fhg hhg', CX - 6, wy + 1);
          stamp('hhg ffg ggf', CX + 3, wy + 1);
        } else {
          skirt(T, wy - 1, hem - 3, 6, 7, [-0.4, 0.3]);
          chest(T, by, wy, 6, 6);
          stamp('noX mnn', CX + 1, wy - 3);
        }
      }, { cuff: 'j' }, front || side);
    },
    inventor() {
      const hem = FOOT - 3 + bob;
      wrapSide(T, () => {
        if (!front) legs(B, wy + 1, 4);
        if (front) {
          skirt(T, wy - 1, hem, 6, 9, [-0.85, 0.8]);
          for (let y = wy; y <= hem; y++) p('f', CX - 5, y, 10);
          legs(B, wy, 4);
          p('o', CX - 4, wy + 3, 2, 2);
          chest(U, by, wy, 4);
          // Waistcoat, then the open coat over it.
          stamp('R.xv.r RRxvrr RRRrrr QRYrrr RRRrrr RRYrrr RRRrrr RRrrrr', CX - 3, by + 1);
          for (let y = by + 1; y <= wy; y++) {
            p('i', CX - 6, y, 3);
            p('j', CX - 4, y);
            p('h', CX + 3, y, 3);
            p('g', CX + 5, y);
          }
          stamp('jjih .jih', CX - 6, by);
          stamp('ihgg ihg.', CX + 2, by);
          // A belt with everything in it.
          p('k', CX - 5, wy, 10);
          stamp('XY.YZ..XYX gN.XYQ.GgR fM....XL.r', CX - 5, wy - 1);
          stamp('jh hg', CX - 7, hem - 5);
        } else if (side) {
          skirt(T, wy - 1, hem, 5, 7, [-0.4, 0.3]);
          chest(T, by, wy, 6, 6);
          p('x', CX + 3, by + 1, 1, 3);
          p('X', CX - 5, wy - 1, 10);
          stamp('YZ XY', CX + 2, wy - 1);
          stamp('no mn', CX - 6, wy + 2);
        } else {
          skirt(T, wy - 1, hem, 6, 9, [-0.6, 0, 0.55]);
          chest(T, by, wy, 6, 6);
          stamp('jiiiihg .hiihg.', CX - 3, by + 1);
          p('X', CX - 5, wy - 1, 10);
          p('Y', CX - 1, wy - 1, 2);
          stamp('oon mol nnm', CX + 1, wy + 3);
        }
      }, { cuff: 'j' });
    },
    office() {
      const cardigan = name === 'ruth';
      const hem = cardigan ? FOOT - 3 + bob : FOOT - 4 + bob;
      wrapSide(T, () => {
        legs('01233', hem - 1, 3);
        skirt(B, wy - 1, hem, 4, side ? 4.5 : 5.5, side ? [0.1] : [-0.3, 0.4]);
        const jh = wy + (cardigan ? 2 : 1);
        chest(T, by, jh, side ? 5 : 4.5, side ? 5 : cardigan ? 6 : 5.5);
        if (front) {
          stamp(cardigan
            ? `i.xyv.g
               hjxwwhg
               .jxyvh.
               .jxwvh.
               .jxyvh.
               .hjwhf.
               ..Xjf..
               ..hif..
               ..Xhf..
               ..hif..
               ..Xhf..`
            : `.xyyxv.
               jixxvhg
               hjiwhhf
               .hjihf.
               ..hjf..
               ..hNf..
               ..hif..
               .hhfhg.
               .hf.fg.`, CX - 4, by);
          if (cardigan) for (let y = by + 2; y < jh; y += 2) {
            p('h', CX - 4, y);
            p('g', CX + 3, y);
          }
        } else if (side) {
          p('y', CX + 1, by, 2);
          if (cardigan) for (let y = by + 2; y < jh; y += 2) p('g', CX - 3, y, 6);
          else p('f', CX + 2, by + 4, 1, 5);
        } else if (cardigan) for (let y = by + 3; y < jh; y += 2) for (let x = CX - 4; x < CX + 4; x += 2) p('g', x + ((y >> 1) % 2), y);
        else {
          p('f', CX, by + 3, 1, jh - by - 3);
          p('i', CX - 1, by + 3, 1, jh - by - 3);
        }
      }, { cuff: cardigan ? 'g' : 'x' }, !!L.carry && (front || side));
    },
    smock() {
      wrapSide(U, () => {
        legs(B, wy, 4);
        chest(T, by, wy, side ? 5 : hw, side ? 5 : hw + 1);
        const hem = FOOT - 4 + bob;
        const stripe = (x: number, y: number, w: number): void => {
          for (let i = 0; i < w; i++) p((i & 3) === 1 ? (i > w * 0.6 ? 'r' : 'R') : i > w * 0.6 ? 'w' : 'x', x + i, y);
        };
        if (front) {
          for (let y = by + 3; y <= hem; y++) stripe(y < wy - 1 ? CX - 3 : CX - 5 + (y > wy + 2 ? s : 0), y, y < wy - 1 ? 6 : 10);
          stamp('j....h .y..w. .x..w.', CX - 3, by);
          p('v', CX - 5, wy - 1, 10);
          p('v', CX - 5 + s, hem, 10);
          stamp('vvvv w..v wwwv', CX - 2, wy + 1);
        } else if (side) {
          for (let y = by + 3; y <= hem; y++) stripe(CX + 1, y, y < wy - 1 ? 3 : 4);
          p('w', CX - 4, wy - 1, 9);
          stamp('xw wv x.', CX - 5, wy - 1);
        } else {
          stamp('x....w .x..w. ..xw..', CX - 3, by + 1);
          p('w', CX - 5, wy - 1, 10);
          stamp('xw.xw .xvw. xw.wv x...w', CX - 3, wy - 2);
        }
      }, { bare: 5 });
      // His sleeves are the shirt's.
      if (!side) for (const [x, a, b] of [[CX - hw - 2, 'i', 'g'], [CX + hw - 1, 'h', 'f']] as const) {
        p(a, x, by + 2, 3, 3);
        p(b, x + 2, by + 2, 1, 3);
        p('g', x, by + 5, 3);
        p(a, x + (x < CX ? 1 : 0), by + 1, 2);
      }
    },
    waistcoat() {
      wrapSide(U, () => {
        legs(B, wy, 4);
        chest(U, by, wy, side ? 5 : hw);
        const h = side ? 4 : hw - 1;
        vol(T, by + 1, Array.from({ length: wy - by }, () => [CX - h, h * 2] as [number, number]), 2);
        p('j', CX - h + 1, by + 2, 2);
        if (front) {
          stamp('.yRrw. .xRrw. ..xw.. ..xw..', CX - 3, by);
          p('f', CX, by + 4, 1, wy - by - 4);
          for (let y = by + 5; y < wy; y += 2) p('Y', CX - 1, y);
          p('f', CX - 4, wy - 2, 2);
          p('f', CX + 2, wy - 2, 2);
          stamp('Y..X .YX.', CX - 4, wy - 3);
        } else if (!side) {
          p('f', CX, by + 3, 1, wy - by - 2);
          stamp('gYYg', CX - 2, wy - 2);
        }
        p('X', CX - h, wy, h * 2);
        p('Y', CX - 1, wy, front ? 2 : 0);
      }, { bare: 4 });
    },
    jumper() {
      wrapSide(T, () => {
        legs(B, wy, 4);
        chest(T, by, wy + 1, side ? 5 : hw, side ? 5 : hw + 1);
        const h = side ? 4 : hw;
        // Knitted bands.
        for (let x = CX - h; x < CX + h; x++) {
          p((x & 1) === 0 ? 'x' : 'h', x, by + 4);
          p((x & 1) === 0 ? 'h' : 'Y', x, by + 5);
          p((x & 1) === 0 ? 'x' : 'h', x, by + 6);
          p((x & 1) === 0 ? 'g' : 'h', x, wy + 1);
        }
        if (front) stamp('.x..w. ..xw..', CX - 3, by);
      }, { cuff: 'j' });
    },
    kid() {
      wrapSide(T, () => {
        legs(K, wy, 3);
        // Socks.
        if (!side) {
          p('w', CX - 3, FOOT - 2 - (s < 0 ? 2 : 0), 3);
          p('v', CX, FOOT - 2 - (s > 0 ? 2 : 0), 3);
        }
        chest(T, by, wy, side ? 4 : 4);
        for (let y = by + 1; y < wy; y += 2) p('x', CX - (side ? 3 : 4), y, side ? 6 : 8);
        for (let y = by + 1; y < wy; y += 2) p('v', CX + 2, y, side ? 1 : 2);
        // Dungarees.
        vol(B, wy - 2, [[CX - 4, 8], [CX - 4, 8], [CX - 4, 8], [CX - 4, 8]].map(([x, w]) => [x! + (side ? 1 : 0), w! - (side ? 2 : 0)]), 1);
        if (front) {
          stamp('n..m Y..Y nonm nnml nRml', CX - 2, by);
          p('k', CX, wy + 1);
        } else if (side) stamp('nm', CX, by + 1);
        else {
          stamp('n..m .nm. .nm.', CX - 2, by);
          stamp('lll', CX - 3, wy);
          p('k', CX, wy + 1);
        }
      }, { bare: 3, len: wy - by });
    },
  };
  wear[L.wear]();

  // The chin, a beard or a brim shades the chest.
  const wideHead = L.wear === 'ruler' || L.beard === 'full' || L.head === 'long' || L.head === 'scarf';
  dim(CX - (wideHead ? 6 : 4), by, wideHead ? 12 : 9, 1);
  dim(CX - 3, by + 1, wideHead ? 9 : 7, 1);

  // ---- the head

  const hx = CX - 8;
  const from = (map: string, y: number): void => stamp(map, hx, skull + y);
  stamp(FACE[view], hx, skull);
  if (view !== 'back' && !L.shade) {
    const e = L.eyes ?? 'open';
    const m = L.mouth ?? 'small';
    // Shadow the hair throws on the brow, blush, nose.
    if (L.wear !== 'ruler') {
      if (front) stamp('.%%......%%. .%........%.', hx + 2, skull + 7);
      else p('%', hx + 10, skull + 8, 2);
      if (front) p('2', hx + 8, skull + 7);
      if (front) p('1', hx + 7, skull + 8, 2);
      from(MOUTH[m][view], 8);
    }
    if (L.old) from(front ? '................ ...1........1... ....1......1....' : '................ ........1....... .........1......', 6);
    from(EYES[e][view], e === 'tired' ? 3 : 4);
    if (e === 'tired') from(front ? '.....W*..W*.....' : '..........W*....', 7);
    if (L.beard) from(BEARDS[L.beard]![view], 7);
  }
  const head: Head = HEADS[L.head];
  const map = head.map[view];
  stamp(map, CX - rowsOf(map)[0]!.length / 2, skull - head.up);
  if (view !== 'back') {
    if (L.wear === 'ruler') {
      // The high collar, up to the eyes.
      if (front) stamp('jir....rhg jiir..rhgf jiihhhhggf .iihhggff. .jihhfggf. ..ihhggf..', CX - 5, skull + 6);
      else stamp('jh......... jiih....hjj iihhiiihhii .iihhhhhhg. .ihhhhhhgf. ..hhhhggf..', CX - 5, skull + 6);
      from(EYES.glow[view], 4);
    }
    if (L.glasses) {
      pal['$'] = L.glasses;
      if (front) stamp('.$......$. .$......$. ..$$..$$..', hx + 3, skull + 6);
      else stamp('$$$$..$ ...$..$ ....$$.', hx + 6, skull + 6);
    }
    if (L.goggles) {
      if (front) stamp('XXYYYXXYYYXX rY&NYYN&YYr .Y&@YY&@YX. ..YYX..YYX..', hx + 2, skull);
      else stamp('XXXXXYYY. XXXXY&NYY rrrrY@&YX .....YYX.', hx + 4, skull);
    }
  } else if (L.wear === 'ruler') stamp('.jiihhhggf. jjiihhhggff jiiihhhgggf jiihhhhgggf .iihhhgggf. .iihhhggff.', CX - 5, skull + 5);
  if (name === 'teo') {
    // Headphones round the neck.
    if (front) stamp('mM......Mm mR......Rm .mM....Mm.', CX - 5, by - 1);
    else if (side) stamp('.MMm mRQm .mm.', CX - 3, by - 1);
    else stamp('Mm......Mm .MMMMMMmm.', CX - 5, by);
  }
  if (name === 'ines') {
    // A small kerchief over the hair.
    if (front) stamp('...yyxxw.. .yyxxxxwv. yxx.....wv', CX - 5, skull - 3);
    else if (side) stamp('..yyxx. .yxxxwx .xxwww. xxww...', CX - 6, skull - 3);
    else stamp('...yyxw... .yyxxxwwv. yyxxxxwwwv .xxxwwwwv. ..xwwwvv..', CX - 5, skull - 3);
  }

  // ---- what they carry, in front

  if (L.carry && view !== 'back') {
    if (L.carry === 'bread') {
      hold(T, wy - 2, 3);
      stamp(side
        ? `...BD....
           ..BDEC...
           .BDEDC.DE
           .CDDCADED
           YZYYXYYXX
           XYXYXYXYX
           .YXYXYXX.
           .XYXYXXX.`
        : `...BD....BD...
           ..BDEB..BDED..
           BDCDDCBDCDDCB.
           BDECDCBEDCCADE
           .CDDCACDDCACDC
           XYZYYYYYYYXYXX
           YXYXYXYXYXYXXX
           XYXYXYXYXYXYXX
           .XYXYXYXYXXXX.
           ..XXXXXXXXXX..`, side ? CX : CX - 7, side ? wy - 7 : wy - 7);
    } else if (L.carry === 'basket') {
      hold(T, wy - 2, 3);
      stamp(side
        ? `..XYX..
           .X.L.X.
           RQGLGQR
           YZYYXYX
           XYXYXXX
           .XYXXX.`
        : `....XYYX....
           ..XY.L.XX...
           .RQGLGRQG...
           .RrLGLRrLG..
           YZYYYYYXYXX.
           XYXYXYXYXXX.
           .XYXYXYXXX..`, side ? CX + 1 : CX - 6, side ? wy - 5 : wy - 5);
    } else if (L.carry === 'laptop') {
      hold(T, wy - 3, 4);
      stamp(side ? '.NN .MN mMM mM. mmm' : 'NNNNNNNNN NMMMMMMMm NMMMLMMMm NMMMMMMMm mmmmmmmmm', side ? CX + 4 : CX - 5, wy - 5);
    } else if (L.carry === 'board') {
      hold(T, wy - 2, 3);
      stamp(side ? '.Y XW XW XW XX' : '..YY.. XWWWWX XWMMWX XWWWWX XWMWWX XXXXXX', side ? CX + 4 : CX - 2, wy - 6);
    } else if (L.carry === 'folder') {
      hold(T, wy - 2, 3);
      stamp(side ? 'WQ XR XR XR XX' : 'QWWWWX QRRRRr QRYYRr QRRRRr QRRRRr rrrrrr', side ? CX + 4 : CX - 2, wy - 6);
    } else if (L.carry === 'pot') {
      hold(T, wy - 2, 3);
      stamp(side
        ? `...ZY...
           .NNMMMm.
           NNMMMMMm
           ########
           NWMMMmmY
           NNMMMmm.
           .MMMmm..`
        : `.....ZY.....
           ..NNNMMMMm..
           .NWNMMMMMMm.
           .##########.
           YNWNMMMMmmmY
           YNNMMMMMmmmY
           .NNMMMMMmmm.
           ..MMMMmmmm..`, side ? CX + 1 : CX - 6, wy - 5);
    }
  }
  if (L.carry === 'cane') {
    const x = side ? CX + 6 : CX - 9;
    stamp('YZ. ..Y', x, by + 7);
    p('X', x + (side ? 1 : 0), by + 8, 1, FOOT - by - 7);
    if (!side) p('Y', x, by + 7, 2);
    p('3', x, by + 8, 2, 2);
  }
}

/** Puts the grid on a canvas with an outline in the colour of what it borders, much darker: the rule of sprite() in paint.ts. */
function ink(grid: string[], mirror: boolean): HTMLCanvasElement {
  const { canvas, ctx } = makeCanvas(PW, PH);
  const at = (x: number, y: number): string => (x < 0 || y < 0 || x >= PW || y >= PH ? '' : grid[y * PW + (mirror ? PW - 1 - x : x)]!);
  const line = (hex: string): string => {
    const n = parseInt(hex.slice(1), 16);
    return `rgb(${Math.round((n >> 16) * 0.34 + 14)},${Math.round(((n >> 8) & 255) * 0.26 + 6)},${Math.round((n & 255) * 0.34 + 20)})`;
  };
  for (let y = 0; y < PH; y++)
    for (let x = 0; x < PW; x++) {
      const next = at(x, y + 1) || at(x + 1, y) || at(x - 1, y) || at(x, y - 1);
      const color = at(x, y) || (next && line(next));
      if (!color) continue;
      ctx.fillStyle = color;
      ctx.fillRect(x, y, 1, 1);
    }
  return canvas;
}

const cache = new Map<string, HTMLCanvasElement>();
export function person(look: string, dir: Dir, frame: 0 | 1 | 2): HTMLCanvasElement {
  const name = LOOKS[look] ? look : 'man1';
  const key = `${name}|${dir}|${frame}`;
  let s = cache.get(key);
  if (!s) {
    const grid = new Array<string>(PW * PH).fill('');
    draw(grid, name, LOOKS[name]!, dir === 'down' ? 'front' : dir === 'up' ? 'back' : 'side', frame);
    s = ink(grid, dir === 'left');
    cache.set(key, s);
  }
  return s;
}
/** Feet at (x, y). */
export function drawPerson(c: Ctx, look: string, dir: Dir, frame: 0 | 1 | 2, x: number, y: number): void {
  c.drawImage(person(look, dir, frame), Math.round(x) - PW / 2, Math.round(y) - PH + 1);
}
export const dirOf = (x: number, y: number): Dir => (Math.abs(x) > Math.abs(y) * 0.9 ? (x < 0 ? 'left' : 'right') : y < 0 ? 'up' : 'down');
