/**
 * The resolver: v1 state → what the city shows. Every entry is a pure function of v1's
 * `GameState` (docs/bible.md, section 6). No v2 variable is read here.
 */
import type { GameState } from '../../engine/types';
import type { LocId } from '../content/stage';

export interface OverlayDef {
  id: string;
  /** Short name when the Ruler looks at it. */
  label: string;
  locs: LocId[];
  when(s: GameState): boolean;
  /** What the Ruler sees. No numbers, no verdicts, and nothing the plate does not draw. */
  look: string;
  /** Where a plate draws it differently: what the Ruler sees there instead. */
  here?: Partial<Record<LocId, string>>;
  /** Only comes about with the last decree or after it: shown in the walkaway, never looked at on foot. */
  late?: boolean;
  /** Part of one of v1's catastrophes: there only after it has struck. */
  after?: string;
}

export interface OverlayInstance {
  id: string;
  label: string;
  look: string;
}

const flag =
  (f: string) =>
  (s: GameState): boolean =>
    s.flags.includes(f);
const ALL: LocId[] = ['a', 'b', 'c', 'd', 'e'];

export const PROSPERITY_LOW = 40;
export const PROSPERITY_HIGH = 52;
export const STABILITY_LOW = 42;
export const STABILITY_HIGH = 60;
export const AXIS_BAND = 3;

export const OVERLAYS: OverlayDef[] = [
  { id: 'speech_licensing', label: 'Speech licenses', locs: ['b', 'a'], when: flag('speech_licensing'), look: 'A stand with the licensing rules pinned to it: who may speak, where, and until what hour. Under the rules, a list of numbers. The list is short, and there is room left on it.', here: { b: 'The message board has planks across it, nailed at both ends. Somebody has pencilled a price list on the lower plank.' } },
  { id: 'free_press_law', label: 'Handbills', locs: ['a', 'b'], when: flag('free_press_law'), look: 'A column papered a thumb deep. Recipes, accusations, a lost goat, a poem about the harbor master. Near the bottom somebody has copied out a law, all six clauses of it, carefully, in a schoolboy hand.' },
  { id: 'censor_office', label: 'Loudspeakers', locs: ['a', 'b', 'd'], when: flag('censor_office'), look: 'A gray horn on a short stand, with a cable running back toward the hall. It clears its throat on the hour. The stand has been painted the same gray, and the paint is still tacky.' },
  { id: 'elections', label: 'Ballot box', locs: ['a', 'd'], when: flag('elections'), look: 'A ballot box on a trestle, on a cloth that has been out long enough to fade. Nobody guards it. The lid is worn pale where people touch it as they pass, the way they touch a railing.' },
  { id: 'brandt_posters', label: "Brandt's posters", locs: ['a', 'd'], when: (s) => s.flags.includes('elections') && !s.flags.includes('censor_office') && !s.flags.includes('brandt_arrested') && !s.flags.includes('brandt_exposed'), look: 'A beard, a smile like a door held open, and a red band underneath where the name goes. Somebody has drawn spectacles on one of them. Nobody has taken it down.' },
  { id: 'decree_power', label: 'Decrees', locs: ['a'], when: flag('decree_power'), look: 'A board beside the hall doors with sheets nailed to it, each one beginning with the same three words and ending with your seal. The older ones curl. Nobody reads the older ones.' },
  { id: 'informant_files', label: 'Filing cabinets', locs: ['e', 'b'], when: flag('informant_files'), look: 'More cabinets than there were, and newer. Each drawer has a letter of the alphabet. Some letters hang lower on their runners than others.', here: { b: 'A filing cabinet on the landing of the hill stair, as if it were waiting for a cart. Each drawer has a letter of the alphabet. It is locked. The nearest stall has moved a yard further off.' } },
  { id: 'migrant_registry', label: 'The registry', locs: ['e', 'b'], when: flag('migrant_registry'), look: 'A desk in the yard with a ledger and an ink pad on it. The ledger is ruled in columns: name, door, since when. The ink pad is worn dry at one end.', here: { b: 'A gray van at the corner. It has been there since morning. The stallholders have stopped looking at it, which takes some effort.' } },
  { id: 'vendor_lockin', label: 'Castellan banners', locs: ['c', 'd', 'a'], when: flag('vendor_lockin'), look: 'A teal banner and a teal kiosk. The kiosk is sealed with a sticker that says who may open it. It is not you.', here: { d: 'A teal banner on the post at the end of the platform, the same teal as the kiosks on Bank Row. The railway\'s own sign has been moved along to make room for it.', a: 'A teal banner on a post at the corner of the square, the same teal as the kiosks on Bank Row. It went up overnight. The people who hung it brought their own ladder.' } },
  { id: 'secret_code', label: 'A padlocked door', locs: ['d'], when: flag('secret_code'), look: 'A low door under the platform with a new padlock on it and a line of light along the bottom. Somebody is working in there, quietly, with the door shut.' },
  { id: 'opaque_laws', label: 'The chained law', locs: ['a'], when: flag('opaque_laws'), look: 'Four hundred pages on a lectern, chained by the spine. The chain is long enough to turn the pages. The corners of the first twenty are gray with thumbs; after that they are clean.' },
  { id: 'plain_laws', label: 'The twelve pages', locs: ['a'], when: flag('plain_laws'), look: 'Twelve pages pinned at eye level, side by side. Page seven has a finger-smudge down its margin. Beside a clause on page three somebody has written "no", and somebody else has written "yes" under it.' },
  { id: 'message_access', label: 'An ash bucket', locs: ['d', 'b'], when: flag('message_access'), look: 'A bucket of fine gray ash against the wall, with a corner of circuit board in it. Nobody you can see is holding a phone.' },
  { id: 'camera_grid', label: 'Camera mast', locs: ALL, when: flag('camera_grid'), look: 'An iron mast with a glass eye and a small red lamp. It turns a little when you move. It does not turn back.' },
  { id: 'privacy_sensors', label: 'Sensor box', locs: ALL, when: flag('privacy_sensors'), look: 'A small gray box on a short post of its own. A card wired to it says, in plain words, what it counts and what it cannot see. Somebody has ticked each line in pencil.' },
  { id: 'cameras_refused', label: 'An empty bracket', locs: ['d'], when: flag('cameras_refused'), look: 'An iron bracket bolted to the balcony post with nothing on it. The bolt holes are fresh.' },
  { id: 'police_powers', label: 'Barriers', locs: ['b', 'c', 'e'], when: flag('police_powers'), look: 'Striped barriers that were not here last season, set so that one person and one bag can pass at a time. The stripes are unscuffed. Nobody has leaned on them yet.' },
  { id: 'audited_police', label: 'The public log', locs: ['e'], when: flag('audited_police'), look: 'A board outside the gate with the week\'s searches chalked on it, a stroke for each. Under the strokes, smaller: when, where, why, what was found. Most lines end in "nothing".' },
  { id: 'minimal_systems', label: 'Pale rectangles', locs: ['a', 'c', 'd'], when: flag('minimal_systems'), look: 'A pale rectangle on the wall where the terminal was, with four screw holes. Somebody has pencilled a note beside it: the name of the clerk who does that job now, and her hours.' },
  { id: 'open_payments', label: 'A payment lantern', locs: ['b', 'c'], when: flag('open_payments'), look: 'A small blue lantern on a hook among the stalls. It blinks when someone is paid, and it has been blinking all morning.', here: { c: 'A small blue lantern on a stand outside the bank, where the whole street can see it. It blinks when someone is paid. The bank\'s own door has a notice about new hours.' } },
  { id: 'audited_railway', label: 'The projected sheet', locs: ['d'], when: flag('audited_railway'), look: 'A bedsheet on a frame by the platform, and a projector on a crate in front of it. After dark it shows four faults in the signal code, numbered. Somebody has chalked a 5 on the crate, with a question mark.' },
  { id: 'open_gov_software', label: 'Reading terminal', locs: ['a'], when: flag('open_gov_software'), look: 'A terminal on a wooden lectern, out in the open, anyone\'s to use. It shows the code the city offices run on. The lectern has been cut down a hand, to a child\'s height.' },
  { id: 'rule_of_law', label: 'Court benches', locs: ['a'], when: flag('rule_of_law'), look: 'Benches set out in the square for the days the court sits in public. A list of hearings is chalked on the nearest. Your name is not on it as judge; it is not on it at all.' },
  { id: 'bug_bounty', label: 'The bounty notice', locs: ['c'], late: true, when: flag('bug_bounty'), look: 'A notice on a stand at the bank\'s door, in Ruth\'s handwriting, offering money to anyone who can show how to get in. Underneath, in another hand: "paid, thank you".' },
  { id: 'bank_guard', label: 'Guards at the bank', locs: ['c'], late: true, when: (s) => s.flags.includes('vault_hole') && !s.flags.includes('hollis_arrested') && !s.flags.includes('bug_bounty') && !s.flags.includes('bank_fixed'), look: 'Two uniforms at the door of the bank. They watch the street. Nobody is watching the basement grating, which is behind them.' },
  { id: 'prosperity_low', label: 'Empty stalls', locs: ['b', 'd'], when: (s) => s.prosperity <= PROSPERITY_LOW, look: 'A bare stall frame with its awning still up and its crates empty. The stalls that are open have laid their goods out wide, to look like more.' },
  { id: 'prosperity_high', label: 'A crowd', locs: ['b', 'd'], when: (s) => s.prosperity >= PROSPERITY_HIGH, look: 'People with full baskets, arguing cheerfully about prices. A child is being told no, for the third time, without much conviction.' },
  { id: 'stability_low', label: 'Boards and torn paper', locs: ALL, when: (s) => s.stability <= STABILITY_LOW, look: 'A kiosk boarded up, the boards nailed on in a hurry. Torn paper in the gutter. The street goes quiet a moment before you reach it.', here: { e: 'Torn paper on the flagstones of the yard, and nobody sent to sweep it. Some of it is printed. Some of it is the Fort\'s own forms.' } },
  { id: 'stability_high', label: 'A patrol', locs: ALL, when: (s) => s.stability >= STABILITY_HIGH, look: 'Two constables on their round, buttoned to the collar and in no hurry. The paving behind them has been swept. People step round them without looking up, as they would round a lamp post.' },
  { id: 'cr_low', label: 'A scraped board', locs: ['a', 'b'], when: (s) => s.cr <= -AXIS_BAND, look: 'The long board has been scraped back to the wood. You can see where the paper was by the paler squares, and a few corners are left under their tacks.', here: { b: 'The message board has been scraped back to the cork. A few corners of paper are left under the tack heads.' } },
  { id: 'cr_high', label: 'Layers of paper', locs: ['a', 'b'], when: (s) => s.cr >= AXIS_BAND, look: 'The paper on the board is a thumb thick. Somebody has cut a window through it to an older notice and written "still true" beside it.', here: { b: 'A column of handbills a thumb thick. Somebody has cut a window through them to an older notice and written "still true" beside it.' } },
  { id: 'os_low', label: 'Padlocked cases', locs: ['c', 'd'], when: (s) => s.os <= -AXIS_BAND, look: 'Gray cases with a padlock on each. One hums. There is no way to tell from outside what it is doing.' },
  { id: 'os_high', label: 'An open cabinet', locs: ['c', 'd'], when: (s) => s.os >= AXIS_BAND, look: 'The cabinet door stands open. A wiring diagram is pasted inside it, with corrections in three different inks.' },
  { id: 'pr_low', label: 'Closed shutters', locs: ['b'], when: (s) => s.pr <= -AXIS_BAND, look: 'Shutters pulled to all along the hill. Washing is hung indoors now; you can see it through one gap, gray shapes on a line.' },
  { id: 'pr_high', label: 'Open doors', locs: ['b'], when: (s) => s.pr >= AXIS_BAND, look: 'Laundry strung out across the hill where anybody can count the shirts. A radio is playing in three kitchens at once, not quite in time.' },
  { id: 'se_low', label: 'A patched door', locs: ['c', 'e'], when: (s) => s.se <= -AXIS_BAND, look: 'The door under the steps has a plank nailed across it and another across the bottom. Three locks from three different decades. The hinges are on the outside.', here: { e: 'The records-room door has a plank nailed across it where the lock used to be, and a second lower down. It still does not quite shut. The hinges are on the outside.' } },
  { id: 'se_high', label: 'A plain door', locs: ['c', 'e'], when: (s) => s.se >= AXIS_BAND, look: 'One plain heavy door under the steps, one lock. Somebody has written the date the lock was last changed on the frame.', here: { e: 'The records room stands open because it can afford to. One heavy door, one lock, and a sheet pinned to it that says who holds the key this week and who held it last.' } },
];

/** After the Ruler's death the plates also show v1's fragility, which is never shown before. */
export const CRACKS: OverlayDef = {
  id: 'cracks',
  late: true,
  label: 'Hairline cracks',
  locs: ALL,
  when: (s) => s.fragility > 0,
  look: 'Hairline cracks in the stone, running from one decision to the next. They were always there.',
};

const always = (): boolean => true;
/**
 * What each of v1's catastrophes looks like in the street, years on. v1 gives a paragraph; the
 * plates show it in two places each, with what is already in the prop sheets. Nothing here
 * says how it ends: v1's shields and amplifiers do that.
 */
export const AFTERMATH: OverlayDef[] = [
  {
    id: 'cat_rebellion', after: 'rebellion', late: true, label: 'The barricade', locs: ['d', 'a'], when: always,
    look: 'The striped barriers have been dragged across the level crossing and turned to face the town. The men behind them wear no uniform. They stand as men stand who have been told where, and by whom.',
    here: { a: 'A crowd on the paving under the hall, and the barriers from the Fort set out in front of it, facing the wrong way. Nobody is making a speech. That was done years ago, in a warehouse.' },
  },
  {
    id: 'cat_war', after: 'war', late: true, label: 'The landing', locs: ['d', 'b'], when: always,
    look: 'Barriers across the yard, and cases stacked behind them as high as they will go. Two constables in greatcoats stand where the porters used to. They are looking down the line, toward the water.',
    here: { b: 'The stalls are laid out as on any morning, and every crate has a chalk number on it that says whose it is already. One frame has been stripped to its awning. The people with baskets have come all the same and stand in front of it, because it is the hour for it.' },
  },
  {
    id: 'cat_breach', after: 'great-breach', late: true, label: 'The morning after', locs: ['c', 'a'], when: always,
    look: 'A crowd in the roadway before the bank, each of them holding the slip that says what they had yesterday. Nobody inside can tell them whether the slip or the ledger is right.',
    here: { a: 'A post by the hall steps with a board on it, chalked in fives. Somebody is keeping the city\'s count by hand until the machines can be believed. A few people stand reading it over twice.' },
  },
  {
    id: 'cat_river', after: 'red-river', late: true, label: 'People from the river quarter', locs: ['b', 'a'], when: always,
    look: 'Women from the river quarter at the foot of the stair, with baskets and with children, and nothing in the baskets that came out of the water. The fish on the stall lies as it was laid out at six. Nobody has asked the price of it.',
    here: { a: 'They have walked up from the river quarter and are standing in the square, in front of the hall. They have not brought banners. Some of them have brought a jar of the water.' },
  },
  {
    id: 'cat_bankrun', after: 'bank-run', late: true, label: 'The queue', locs: ['c', 'b'], when: always,
    look: 'A crowd in the roadway before the bank, pressed up toward the arcade, and more of them coming down past the stair. Nobody is pushing yet. Each of them has decided to be reasonable for one more hour.',
    here: { b: 'A knot of people by the stalls who are not buying. They are telling one another what they heard about the treasury, and each telling is a little worse than the one before.' },
  },
  {
    id: 'cat_ironward', after: 'iron-ward', late: true, label: 'The morning after the count', locs: ['a', 'e'], when: always,
    look: 'A crowd in front of the hall on the morning after the count, and constables in greatcoats at either end of it, facing inward. Nobody has been told to go home, and nobody has gone.',
    here: { e: 'New cabinets in the yard of the Fort, still on the flagstones where the cart left them, and two constables to see them carried in. The drawers are labeled with numbers. There are no names on them.' },
  },
];

/** Every overlay there is: the city's, the cracks, and the catastrophes'. */
export const EVERY_OVERLAY: OverlayDef[] = [...OVERLAYS, CRACKS, ...AFTERMATH];

/** The description that goes with what this plate draws. */
export function lookAt(def: OverlayDef, loc: LocId): string {
  return def.here?.[loc] ?? def.look;
}

/** `catastrophe`: v1's catastrophe once it has struck (the city years on), which brings its own marks. */
export function overlaysFor(state: GameState, loc: LocId, afterDeath = false, catastrophe?: string): OverlayInstance[] {
  const defs = [...OVERLAYS, ...(afterDeath ? [CRACKS] : []), ...AFTERMATH.filter((o) => catastrophe && o.after === catastrophe)];
  return defs.filter((o) => o.locs.includes(loc) && o.when(state)).map((o) => ({ id: o.id, label: o.label, look: lookAt(o, loc) }));
}

export type TimeBand = 'night' | 'dawn' | 'morning' | 'midday' | 'afternoon' | 'dusk' | 'evening';
export function timeBand(hour: number): TimeBand {
  if (hour < 5.5) return 'night';
  if (hour < 7.5) return 'dawn';
  if (hour < 11) return 'morning';
  if (hour < 14.5) return 'midday';
  if (hour < 17.5) return 'afternoon';
  if (hour < 19.5) return 'dusk';
  if (hour < 21) return 'evening';
  return 'night';
}

export type Weather = 'clear' | 'motes' | 'rain' | 'mist';
/** The sky is the one place v1's stability shows without a number: a shaky city gets rain; the walkaway is in mist. */
export function weatherFor(state: GameState, after: boolean): Weather {
  if (state.stability <= STABILITY_LOW) return 'rain';
  return after ? 'mist' : 'motes';
}
