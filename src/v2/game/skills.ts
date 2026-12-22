/** The skill layer: four attributes, twelve inner voices, checks. See docs/skills.md. */

export const ATTRS = ['voice', 'source', 'veil', 'ward'] as const;
export type Attr = (typeof ATTRS)[number];

export const ATTR_INFO: Record<Attr, { name: string; blurb: string }> = {
  voice: { name: 'Voice', blurb: 'The part of you that speaks, listens and refuses.' },
  source: { name: 'Source', blurb: 'The part of you that wants to see how the thing is made.' },
  veil: { name: 'Veil', blurb: 'The part of you that knows what is not yours to know.' },
  ward: { name: 'Ward', blurb: 'The part of you that asks how this breaks, and who breaks it.' },
};

export const VOICE_IDS = [
  'soapbox',
  'hearsay',
  'spine',
  'schematic',
  'fineprint',
  'commons',
  'threshold',
  'tell',
  'hearth',
  'threatmodel',
  'keyring',
  'nerve',
] as const;
export type VoiceId = (typeof VOICE_IDS)[number];

export interface VoiceInfo {
  name: string;
  attr: Attr;
  gives: string;
  /** What it becomes at FAILURE_LEVEL and above. */
  failure: string;
}

export const VOICES: Record<VoiceId, VoiceInfo> = {
  soapbox: { name: 'Soapbox', attr: 'voice', gives: 'Persuading a crowd or a councillor; knowing what a room will bear.', failure: 'The demagogue: it wants the applause more than the outcome.' },
  hearsay: { name: 'Hearsay', attr: 'voice', gives: 'What is being said where you are not; whose name is in whose mouth.', failure: 'The rumor mill: every whisper is a fact, and it supplies the missing half itself.' },
  spine: { name: 'Spine', attr: 'voice', gives: 'Saying no to pressure; noticing when you are being handled.', failure: 'The contrarian: it refuses because it was asked.' },
  schematic: { name: 'Schematic', attr: 'source', gives: 'How a system, a relay or a ledger actually works.', failure: 'The engineer of souls: people become components.' },
  fineprint: { name: 'Fine Print', attr: 'source', gives: 'What a contract, a statute or a form really permits.', failure: 'The loophole: legal becomes the same as right.' },
  commons: { name: 'Commons', attr: 'source', gives: 'Who would help if they were allowed to look; what many eyes catch.', failure: 'The innocent: somebody will surely fix it, so nobody needs to.' },
  threshold: { name: 'Threshold', attr: 'veil', gives: 'What someone is choosing not to say, and that it is theirs not to.', failure: 'The averted gaze: it looks away from what you needed to see.' },
  tell: { name: 'Tell', attr: 'veil', gives: 'Faces, hands, the thing that changed when a name was spoken.', failure: 'The voyeur: it reads people because it can.' },
  hearth: { name: 'Hearth', attr: 'veil', gives: 'What a decision does to a household.', failure: 'The sentimentalist: one crying child outweighs the city.' },
  threatmodel: { name: 'Threat Model', attr: 'ward', gives: 'How a tool could be turned, by whom, after you.', failure: 'The paranoiac: everyone is the adversary, including the person helping.' },
  keyring: { name: 'Keyring', attr: 'ward', gives: 'Who holds which key; what is simple enough to guard.', failure: 'The hoarder: the only safe key is one in your own pocket.' },
  nerve: { name: 'Nerve', attr: 'ward', gives: 'Acting under threat; what force costs and buys.', failure: 'The hard man: it reaches for force first because force is quick.' },
};

/** Lookup from the upper-case name used in dialogue files ("FINE PRINT") to the id. */
export const VOICE_BY_LABEL: ReadonlyMap<string, VoiceId> = new Map(VOICE_IDS.map((id) => [VOICES[id].name.toUpperCase(), id]));

export const START_POINTS = 8;
export const ATTR_MIN = 1;
export const ATTR_MAX = 4;
export const VOICE_CAP = 4;
export const FAILURE_LEVEL = 6;
/** A passive check is the voice's level plus this against the difficulty: an average roll, taken silently. */
export const PASSIVE_BASE = 6;
// A day read to the bottom is worth about 170; fourteen points over twelve days (docs/skills.md).
export const XP_PER_LEVEL = 150;
export const XP_NODE = 2;
export const XP_LOOK = 4;
export const XP_DECISION = 30;

export const DIFFICULTY_NAMES: Array<[number, string]> = [
  [7, 'plain'],
  [9, 'fair'],
  [11, 'steep'],
  [13, 'severe'],
  [99, 'all but closed'],
];
export function difficultyName(target: number): string {
  return (DIFFICULTY_NAMES.find(([max]) => target <= max) as [number, string])[1];
}

/**
 * Chance that 2d6 + bonus >= target. Double 1 always fails, double 6 always succeeds.
 */
/**
 * A check that only a double 1 could lose is not rolled against the player: once everything
 * there is to find has been found, the dice cannot take a v1 option away.
 */
export function certain(bonus: number, target: number): boolean {
  return bonus + 3 >= target;
}

export function odds(bonus: number, target: number): number {
  if (certain(bonus, target)) return 1;
  let wins = 0;
  for (let a = 1; a <= 6; a++)
    for (let b = 1; b <= 6; b++) {
      if (a === 1 && b === 1) continue;
      if ((a === 6 && b === 6) || a + b + bonus >= target) wins++;
    }
  return wins / 36;
}

export interface Roll {
  a: number;
  b: number;
  bonus: number;
  target: number;
  success: boolean;
}

export function rollCheck(rand: () => number, bonus: number, target: number): Roll {
  const a = 1 + Math.floor(rand() * 6);
  const b = 1 + Math.floor(rand() * 6);
  const success = certain(bonus, target) ? true : a === 1 && b === 1 ? false : a === 6 && b === 6 ? true : a + b + bonus >= target;
  return { a, b, bonus, target, success };
}
