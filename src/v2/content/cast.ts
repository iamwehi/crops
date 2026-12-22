/** Everyone who can speak in a dialogue file. v1's six keep their v1 ids. */
export interface CastMember {
  id: string;
  name: string;
  /** Name colour in the dialogue column. */
  color: string;
  /** Has a figure and a portrait in src/assets (figures/<id>.webp, characters/<id>.webp). */
  drawn: boolean;
  /** One line under the name in the people page; v1 roles for v1's six. */
  role: string;
}

const c = (id: string, name: string, color: string, role: string, drawn = true): CastMember => ({ id, name, color, drawn, role });

export const CAST: Record<string, CastMember> = Object.fromEntries(
  [
    c('you', 'You', '#e8e2d0', 'the Ruler'),
    c('teo', 'Teo', '#e0b34a', 'a talented teenager'),
    c('noor', 'Noor', '#e58a3c', 'a migrant mother of two'),
    c('brandt', 'Councillor Brandt', '#b9a2d8', 'your political opponent'),
    c('hollis', 'Hollis', '#8fc4c0', 'a brilliant, erratic engineer'),
    c('ruth', 'Ruth', '#c9a0a0', 'a bank manager'),
    c('dace', 'Sergeant Dace', '#7fa3d6', 'a police officer'),
    c('wren', 'Wren', '#b8bcc4', 'your secretary'),
    c('vale', 'Mr Vale', '#7fb7e6', "Castellan's envoy"),
    c('ines', 'Ines', '#9fb4dc', "Teo's mother"),
    c('pau', 'Pau', '#8d9bb8', "Teo's father"),
    c('dunya', 'Dunya', '#d98c6a', "Noor's neighbor"),
    // v1's successors who are an office and not a person ("an ambitious minister", "the Censor General"):
    // a figure against the morning light, and no face.
    c('successor', 'Your successor', '#a8a8a8', '', false),
    // Unnamed in v1 and kept so: no figure, no portrait.
    c('guard', 'Bank guard', '#a8a8a8', '', false),
    c('stallholder', 'Stallholder', '#a8a8a8', '', false),
    c('fishseller', 'The fish seller', '#9fb9b4', '', false),
    c('baker', 'The baker', '#c9b089', '', false),
    c('porter', 'The porter', '#a9a08f', '', false),
    // Groups that stand on a plate: drawn from the prop sheets, no portrait.
    c('stallholders', 'Three stallholders', '#a8a8a8', '', false),
    c('shoppers', 'Two women and a child', '#c2a9a0', '', false),
    c('onlookers', 'Onlookers', '#a8a8a8', '', false),
    c('supporters', "The front of Brandt's crowd", '#a8a8a8', '', false),
    c('townsfolk', 'People at the back of the square', '#a8a8a8', '', false),
    c('crowdmid', "Brandt's crowd", '#a8a8a8', '', false),
    c('crowdback', "Brandt's crowd", '#a8a8a8', '', false),
    c('crowdedge', "Brandt's crowd", '#a8a8a8', '', false),
    c('docker', 'A docker', '#a9a08f', '', false),
    c('woman', 'A woman with a basket', '#c2a9a0', '', false),
    c('officer', 'Officer', '#a8a8a8', '', false),
    c('crowd', 'The crowd', '#a8a8a8', '', false),
    c('clerk', 'Clerk', '#a8a8a8', '', false),
    c('reporter', 'Reporter', '#a8a8a8', '', false),
    c('manager', 'Night manager', '#a8a8a8', '', false),
    c('student', 'Student', '#a8a8a8', '', false),
    c('child', 'Child', '#a8a8a8', '', false),
  ].map((m) => [m.id, m]),
);

/** Groups without a figure of their own stand in a cut-out from the prop sheets. */
export const STAND_INS: Record<string, string> = {
  stallholders: 'crowd-a',
  shoppers: 'crowd-b',
  onlookers: 'crowd-b',
  townsfolk: 'crowd-b',
  // Day 4: a crowd large enough to be worth counting, in four pieces so it can wrap the fountain.
  supporters: 'crowd-d',
  crowdmid: 'crowd-c',
  crowdback: 'crowd-f',
  crowdedge: 'crowd-g',
};

/** The ruler's avatar uses the "ruler" drawing. */
export const RULER_FIGURE = 'ruler';
