/**
 * Where and when v1's story happens in v2: the staging table of docs/bible.md, section 5.
 * Nothing here changes what a dilemma is or does; it only says where it is played.
 */
export const LOC_IDS = ['a', 'b', 'c', 'd', 'e'] as const;
export type LocId = (typeof LOC_IDS)[number];

export interface Hotspot {
  id: string;
  label: string;
  /** Dialogue node played when the Ruler looks at it. */
  node: string;
}

export interface Location {
  id: LocId;
  name: string;
  short: string;
  /** Position of the pin on the city map, as fractions of the painting's width and height. */
  pin: [number, number];
  hotspots: Hotspot[];
}

const spots = (loc: LocId, list: Array<[string, string]>): Hotspot[] => list.map(([id, label]) => ({ id, label, node: `look.${loc}.${id}` }));

export const LOCATIONS: Record<LocId, Location> = {
  a: {
    id: 'a',
    name: 'Assembly Square',
    short: 'the Square',
    pin: [0.3, 0.7],
    hotspots: spots('a', [
      ['desk', 'Your desk'],
      ['wall', 'The notice wall'],
      ['fountain', 'The fountain'],
      ['doors', 'The hall doors'],
      ['mast', 'The radio mast'],
      ['arcade', 'The arcade'],
    ]),
  },
  b: {
    id: 'b',
    name: 'Market and Antenna Hill',
    short: 'the Market',
    pin: [0.6, 0.58],
    hotspots: spots('b', [
      ['board', 'The message board'],
      ['bread', 'The bread stall'],
      ['scales', 'The market scales'],
      ['fish', 'The fish stall'],
      ['door', "Noor's door"],
      ['roof', 'The roof with the antennas'],
    ]),
  },
  c: {
    id: 'c',
    name: 'Bank Row',
    short: 'the Bank',
    pin: [0.5, 0.16],
    hotspots: spots('c', [
      ['counter', 'The counter'],
      ['service', 'The service door'],
      ['stair', 'The roof stair'],
      ['grating', 'The basement grating'],
      ['tower', "Castellan's tower"],
    ]),
  },
  d: {
    id: 'd',
    name: 'Harbor Yard and Dock Street',
    short: 'the Yard',
    pin: [0.1, 0.2],
    hotspots: spots('d', [
      ['balcony', "Hollis's balcony"],
      ['signal', 'The signal box'],
      ['tracks', 'The tracks'],
      ['warehouse', 'The warehouse door'],
      ['laundry', 'The laundry'],
      ['platform', 'The platform wall'],
    ]),
  },
  e: {
    id: 'e',
    name: 'The Old Fort',
    short: 'the Fort',
    pin: [0.2, 0.46],
    hotspots: spots('e', [
      ['charge', 'The charge desk'],
      ['cells', 'The cells'],
      ['records', 'The record room'],
      ['iron', 'The iron door'],
      ['board', 'The board by the gate'],
      ['well', 'The well'],
    ]),
  },
};

export interface StagedCast {
  who: string;
  loc?: LocId;
  anchor: string;
  /** Conversation node; falls back to the scene node (presenter) or the ambient node. */
  node?: string;
  /** Condition (dialogue expression) for being there at all. */
  when?: string;
}

export interface Staging {
  arc: string;
  day: number;
  season: 1 | 2 | 3 | 4;
  /** Hour the day opens at, 0–24. Sets the light. */
  hour: number;
  loc: LocId;
  /** Who you talk to to reach the decision. */
  presenter: string;
  cast: StagedCast[];
}

export const SEASONS = ['', 'First season', 'Second season', 'Third season', 'Fourth season'];

export const STAGING: Staging[] = [
  {
    arc: 'papers-please',
    day: 1,
    season: 1,
    hour: 9,
    loc: 'b',
    presenter: 'dace',
    cast: [
      { who: 'dace', anchor: 'stall-side' },
      { who: 'noor', anchor: 'stall', node: 'pp.noor' },
      { who: 'dunya', anchor: 'upper', node: 'pp.dunya' },
      { who: 'stallholders', anchor: 'street', node: 'pp.street' },
      { who: 'onlookers', anchor: 'onlookers', node: 'pp.onlookers' },
    ],
  },
  {
    arc: 'bank-account',
    day: 2,
    season: 1,
    hour: 12,
    loc: 'c',
    presenter: 'ruth',
    cast: [
      { who: 'ruth', anchor: 'counter' },
      { who: 'noor', anchor: 'arcade', node: 'ba.noor' },
    ],
  },
  {
    arc: 'teo-bill',
    day: 3,
    season: 1,
    hour: 15,
    loc: 'a',
    presenter: 'teo',
    cast: [
      { who: 'teo', anchor: 'guest' },
      { who: 'dace', anchor: 'arcade', node: 'tb.dace' },
    ],
  },
  {
    arc: 'brandt-elections',
    day: 4,
    season: 1,
    hour: 12,
    loc: 'a',
    presenter: 'brandt',
    cast: [
      { who: 'brandt', anchor: 'rally' },
      { who: 'dace', anchor: 'watch', node: 'be.dace' },
      // "The crowd behind him is large, and growing": four cut-outs, one conversation.
      { who: 'supporters', anchor: 'crowd', node: 'be.crowd' },
      { who: 'crowdmid', anchor: 'crowd3', node: 'be.crowd' },
      { who: 'crowdback', anchor: 'crowd4', node: 'be.crowd' },
      { who: 'crowdedge', anchor: 'crowd5', node: 'be.crowd' },
      { who: 'townsfolk', anchor: 'crowd2', node: 'be.townsfolk' },
    ],
  },
  {
    arc: 'railway-audit',
    day: 5,
    season: 2,
    hour: 9,
    loc: 'd',
    presenter: 'hollis',
    cast: [
      { who: 'hollis', anchor: 'signal' },
      { who: 'vale', anchor: 'platform', node: 'ra.vale' },
    ],
  },
  {
    arc: 'noor-castellan',
    day: 6,
    season: 2,
    hour: 19,
    loc: 'a',
    presenter: 'noor',
    cast: [
      { who: 'noor', anchor: 'guest' },
      { who: 'vale', anchor: 'arcade', node: 'nc.vale' },
    ],
  },
  {
    arc: 'castellan-favor',
    day: 6,
    season: 2,
    hour: 9,
    loc: 'a',
    presenter: 'vale',
    cast: [
      { who: 'vale', anchor: 'guest' },
      { who: 'dace', anchor: 'arcade', node: 'cf.dace' },
    ],
  },
  {
    arc: 'brandt-law',
    day: 7,
    season: 2,
    hour: 15,
    loc: 'a',
    presenter: 'brandt',
    cast: [
      { who: 'brandt', anchor: 'guest' },
      { who: 'ruth', anchor: 'arcade', node: 'bl.ruth' },
      { who: 'teo', anchor: 'steps', node: 'bl.teo', when: '!flag.teo_questioned' },
    ],
  },
  {
    arc: 'teo-parents',
    day: 8,
    season: 3,
    hour: 18.5,
    loc: 'a',
    presenter: 'ines',
    cast: [
      { who: 'ines', anchor: 'guest' },
      { who: 'pau', anchor: 'guest2', node: 'tp.pau' },
      { who: 'dace', anchor: 'arcade', node: 'tp.dace' },
    ],
  },
  {
    arc: 'camera-grid',
    day: 9,
    season: 3,
    hour: 9,
    loc: 'd',
    presenter: 'hollis',
    cast: [
      { who: 'hollis', anchor: 'balcony' },
      { who: 'dace', anchor: 'crossing', node: 'cg.dace' },
      { who: 'teo', anchor: 'yard', node: 'cg.teo', when: '!flag.teo_questioned & !flag.teo_followed & !flag.teo_betrayed' },
      { who: 'dunya', anchor: 'yard', node: 'cg.dunya', when: 'flag.teo_questioned | flag.teo_followed | flag.teo_betrayed' },
    ],
  },
  {
    arc: 'teo-truth',
    day: 10,
    season: 4,
    hour: 23.5,
    loc: 'a',
    presenter: 'teo',
    cast: [
      { who: 'teo', anchor: 'guest' },
      { who: 'dace', anchor: 'arcade', node: 'tt.dace' },
      { who: 'brandt', anchor: 'steps', node: 'tt.brandt' },
    ],
  },
  {
    arc: 'teo-caught',
    day: 10,
    season: 4,
    hour: 3,
    loc: 'e',
    presenter: 'dace',
    cast: [
      { who: 'dace', anchor: 'charge' },
      { who: 'teo', anchor: 'cell2', node: 'tc.teo' },
      { who: 'brandt', anchor: 'well', node: 'tc.brandt' },
      { who: 'wren', anchor: 'gate', node: 'tc.wren' },
    ],
  },
  {
    arc: 'police-powers',
    day: 11,
    season: 4,
    hour: 9,
    loc: 'e',
    presenter: 'dace',
    cast: [
      { who: 'dace', anchor: 'charge' },
      { who: 'hollis', anchor: 'gate', node: 'ppw.hollis', when: '!flag.hollis_arrested' },
      { who: 'wren', anchor: 'well', node: 'ppw.wren' },
    ],
  },
  {
    arc: 'bank-suspicion',
    day: 12,
    season: 4,
    hour: 18.5,
    loc: 'c',
    presenter: 'ruth',
    cast: [
      { who: 'ruth', anchor: 'counter' },
      { who: 'dace', anchor: 'street', node: 'bs.dace' },
      { who: 'hollis', anchor: 'stairfoot', node: 'bs.hollis', when: '!flag.hollis_angry | flag.hollis_heard' },
    ],
  },
];

export const STAGING_BY_ARC: ReadonlyMap<string, Staging> = new Map(STAGING.map((s) => [s.arc, s]));

/** v1's walk places, placed on the plates. */
export const WALK_PLACES: Record<string, { loc: LocId; anchor: string }> = {
  'teo-roof': { loc: 'b', anchor: 'roof' },
  'noor-street': { loc: 'b', anchor: 'door' },
  bank: { loc: 'c', anchor: 'counter' },
  'bank-roof': { loc: 'c', anchor: 'roof' },
  'castellan-tower': { loc: 'c', anchor: 'tower' },
  'freight-yard': { loc: 'd', anchor: 'yard' },
  'dock-street': { loc: 'd', anchor: 'warehouse' },
  police: { loc: 'e', anchor: 'charge' },
};

/** How one of v1's evening scenes is put on a plate. */
export interface Evening {
  /** Who is drawn, and at which anchor. */
  cast?: Array<[who: string, anchor: string]>;
  /** The window or door (one of the plate's `windows`) with a light behind it: the scene is in there. */
  lit?: string;
  /** The Ruler goes in, and is not drawn until the scene is over. */
  inside?: boolean;
  /** The scene is somewhere other than its v1 place name says (v1's own text says where). */
  at?: { loc: LocId; anchor: string };
}

const seen = (...cast: Array<[string, string]>): Evening => ({ cast });
const within = (lit: string): Evening => ({ lit, inside: true });
const outside = (lit: string): Evening => ({ lit });

/**
 * What the plate shows during an evening visit: by walk, place and v1's scene (in v1's own
 * `when` order). Whoever v1 puts in the open is drawn. Most of v1's evenings are indoors, and
 * the plates are streets: then the window or the door of the room is lit, the camera settles
 * on it, and the Ruler is inside (not drawn) until the scene is over. Where v1 leaves the Ruler
 * on the doorstep the light is there and so is the Ruler. An empty entry is a place v1 itself
 * finds empty.
 */
export const WALK_SEEN: Record<string, Record<string, Evening[]>> = {
  'walk-1': {
    // He shuts the laptop and goes in, and the light under his door goes out; the other nights he stays.
    'teo-roof': [{}, seen(['teo', 'roof']), seen(['teo', 'roof'])],
    // The neighbour's kitchen; a door on the chain; Noor's own kitchen.
    'noor-street': [within('dunya'), outside('noordoor'), within('noor'), within('noor')],
    // Ruth's office on the third floor. The scene ends in the street, at the grating.
    bank: [outside('office'), outside('office')],
    'freight-yard': [seen(['hollis', 'signal'])],
    // Dace at his desk; the first night he shows you the third cell.
    police: [seen(['dace', 'charge'], ['noor', 'cell3']), seen(['dace', 'charge']), seen(['dace', 'charge'])],
    // The meeting is behind the big door, and the Ruler stands at the back of it.
    'dock-street': [within('warehouse'), within('warehouse'), within('warehouse')],
  },
  'walk-2': {
    // Working at the signal box; in a locked room under the station; talking on the platform.
    'freight-yard': [seen(['hollis', 'signal']), within('cellar'), seen(['hollis', 'platform'])],
    // The neighbour sweeping the stair; Noor's desk in the city offices, which is on the Square;
    // reporters and a lawyer's letter in her flat; a door shut in your face; a visit kept to the weather.
    'noor-street': [seen(['dunya', 'upper']), { lit: 'offices', inside: true, at: { loc: 'a', anchor: 'arcade2' } }, within('noor'), outside('noor'), within('noor')],
    // Teo holds the door; the room is behind him.
    'dock-street': [{ cast: [['teo', 'warehouse']], lit: 'warehouse' }, { cast: [['teo', 'warehouse']], lit: 'warehouse' }],
    bank: [within('office')],
    // On the roof; or the roof is empty and his mother answers the door downstairs.
    'teo-roof': [seen(['teo', 'roof']), outside('teo')],
    // Taken up to the operations floor; or kept in the street by a guard.
    'castellan-tower': [within('tower'), outside('tower')],
  },
  'walk-3': {
    'teo-roof': [seen(['teo', 'roof']), seen(['teo', 'roof']), seen(['teo', 'roof']), seen(['teo', 'roof'])],
    'bank-roof': [seen(['hollis', 'roof']), seen(['hollis', 'roof']), seen(['hollis', 'roof'])],
    bank: [within('office'), within('office')],
    // A laundry two streets over; a silent meeting; a crate in an empty warehouse.
    'dock-street': [within('laundry'), within('warehouse'), within('warehouse')],
    // The camera room; the other two nights he is at his desk with the map behind him.
    police: [within('cameras'), seen(['dace', 'charge']), seen(['dace', 'charge'])],
    // Somebody else's light; her back at the window; a packed bag; the chain; homework at the table.
    'noor-street': [outside('noor'), within('noor'), within('noor'), outside('noordoor'), within('noor')],
  },
};

export interface Home {
  loc: LocId;
  anchor: string;
}

/**
 * Where someone is when the day's matter does not involve them. A pure function of v1 state
 * (flags, the act number and, where a decision sets no flag of its own, the decision), per docs/bible.md section 3. Null = not in the city's streets.
 */
export function homeOf(who: string, flags: ReadonlySet<string>, act: number, decided: ReadonlySet<string> = new Set()): Home | null {
  const has = (f: string): boolean => flags.has(f);
  switch (who) {
    case 'wren':
      return { loc: 'a', anchor: 'wren' };
    case 'dace':
      return { loc: 'e', anchor: 'charge' };
    case 'ruth':
      return { loc: 'c', anchor: 'counter' };
    case 'vale':
      return act >= 1 ? { loc: 'c', anchor: 'tower' } : null;
    case 'dunya':
      return { loc: 'b', anchor: 'upper' };
    case 'noor':
      if (has('noor_deported')) return null;
      if (has('noor_detained') && act === 0) return { loc: 'e', anchor: 'cell3' };
      if (has('noor_hired')) return { loc: 'a', anchor: 'arcade2' };
      // v1: "back at Castellan, in a new suit with a new badge". Inside the tower, so not on a plate;
      // the market tells it instead (look.b.bread).
      if (decided.has('noor-castellan/pay-castellan')) return null;
      // Behind her own door, on the chain: not on the plate. The door itself answers (look.b.door).
      if (has('noor_detained') || has('migrant_registry')) return null;
      return { loc: 'b', anchor: 'stall' };
    case 'teo':
      if (has('teo_punished')) return null;
      return { loc: 'b', anchor: 'roof' };
    case 'brandt':
      if (has('brandt_arrested') || has('brandt_exposed')) return { loc: 'e', anchor: 'cell1' };
      return { loc: 'a', anchor: 'steps2' };
    case 'hollis':
      if (has('hollis_arrested')) return { loc: 'e', anchor: 'cell2b' };
      return { loc: 'd', anchor: 'balcony' };
    // The Market has people in it on any ordinary day (the game decides which days are ordinary).
    case 'stallholders':
      return { loc: 'b', anchor: 'market' };
    case 'shoppers':
      return { loc: 'b', anchor: 'veg' };
    default:
      return null;
  }
}

/**
 * Which drawing of a person is shown. A pure function of v1 state and of where they stand, per
 * docs/shotlist.md section 4. The view falls back to the plain drawing if a variant is missing.
 */
export function lookOf(who: string, flags: ReadonlySet<string>, at?: { loc: LocId; anchor: string }): string {
  const has = (f: string): boolean => flags.has(f);
  switch (who) {
    case 'noor':
      // The bread basket belongs to the stall. Anywhere else (a cell, a bank, a desk, her door) her hands are empty.
      return at && at.loc === 'b' && at.anchor === 'stall' ? 'noor' : 'noor-plain';
    case 'brandt':
      return has('brandt_deal') ? 'brandt-sash' : 'brandt';
    default:
      return who;
  }
}

/** Everyone with a home, in the order they are resolved. */
export const RESIDENTS = ['wren', 'dace', 'ruth', 'vale', 'dunya', 'noor', 'teo', 'brandt', 'hollis', 'stallholders', 'shoppers'];
