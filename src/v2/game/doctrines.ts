/** Doctrines: things the Ruler comes to believe. They change checks and lines, never v1 state. */
import type { VoiceId } from './skills';

export interface Doctrine {
  id: string;
  name: string;
  /** Shown when it is offered. */
  thought: string;
  /** Shown once it is held. */
  held: string;
  /** In-game minutes to internalise. */
  minutes: number;
  settling: Partial<Record<VoiceId, number>>;
  bonus: Partial<Record<VoiceId, number>>;
}

export const DOCTRINE_SLOTS = 4;

export const DOCTRINES: Doctrine[] = [
  {
    id: 'steady-hand',
    name: 'A Steady Hand',
    thought: 'The city has to open on Monday. Somebody has to be the one who does not flinch.',
    held: 'You sign things without your hand moving. People find it calming, and things that were waiting on you get done. You find it calming too.',
    minutes: 90,
    settling: { soapbox: -1 },
    bonus: { nerve: 1, keyring: 1, commons: -1 },
  },
  {
    id: 'licences',
    name: 'Licenses Are for Printers',
    thought: 'A board is a wall people write on. Since when does a wall need a permit?',
    held: 'When someone says "the rule is clear" you now hear the word "the" very loudly. You hear it less when the rule is one you like.',
    minutes: 75,
    settling: { fineprint: -1 },
    bonus: { spine: 2 },
  },
  {
    id: 'whole-thing',
    name: 'Read the Whole Thing',
    thought: 'Somebody wrote every page of this. Reading it is the least you owe them, and the most anyone has done.',
    held: 'You read to the end now. It is slower. People who hand you paper have started to notice, and one or two things have gone wrong while you were on page nine.',
    minutes: 120,
    settling: { nerve: -1 },
    bonus: { fineprint: 2, threshold: 1 },
  },
  {
    id: 'many-eyes',
    name: 'Many Eyes',
    thought: 'He found it by ear, in a room, alone. How many more would find how many more?',
    held: 'You have stopped asking who is allowed to look and started asking who has not been asked yet. You ask less often who, among all those eyes, answers for what they miss.',
    minutes: 100,
    settling: { keyring: -1 },
    bonus: { commons: 2, schematic: 1, threatmodel: -1 },
  },
  {
    id: 'nobodys-business',
    name: "Nobody's Business",
    thought: 'There are things you could know by tomorrow morning. What would it cost them for you to know?',
    held: 'Some doors you no longer try. You are not sure whether that is respect or squeamishness.',
    minutes: 100,
    settling: { hearsay: -1 },
    bonus: { threshold: 2, tell: -1 },
  },
  {
    id: 'assume-breach',
    name: 'Assume Breach',
    thought: 'The report is on your desk. Whoever sits here next will get the same report.',
    held: 'You read every power you hold as if a stranger were holding it. Sometimes the stranger has your face.',
    minutes: 90,
    settling: { hearth: -1 },
    bonus: { threatmodel: 2 },
  },
  {
    id: 'fewer-doors',
    name: 'Fewer Doors',
    thought: 'Every key is a person who can be bought, tired, or wrong. Count the keys.',
    held: 'You have begun to love the sound of something being taken out.',
    minutes: 90,
    settling: { schematic: -1 },
    bonus: { keyring: 2 },
  },
  {
    id: 'the-room',
    name: 'The Room Is With You',
    thought: 'They cheered. You did not expect to like it this much.',
    held: 'You can feel a room lean. You have started to lean first.',
    minutes: 60,
    settling: { threshold: -1 },
    bonus: { soapbox: 2 },
  },
  {
    id: 'ask-them',
    name: 'Ask Them',
    thought: 'The report had the facts. The street had the reason. They were not the same thing.',
    held: 'Before you decide about someone, you go and stand where they can see you. It costs an evening, and the people you had no evening for have started to count.',
    minutes: 100,
    settling: { threatmodel: -1 },
    bonus: { tell: 1, hearth: 1, soapbox: 1 },
  },
  {
    id: 'outlives',
    name: 'What Outlives You',
    thought: 'The lamp, the desk, the drawer with the keys in it. All of this will be here when you are not.',
    held: 'You have stopped asking what you would do with a thing, and started asking what it does. It is a colder question, and the people in front of you can tell.',
    minutes: 150,
    settling: { nerve: -1, soapbox: -1 },
    bonus: { threatmodel: 1, keyring: 1, fineprint: 1 },
  },
  // The case for the firm hand, made by the people who make it best. Same weight as the others.
  {
    id: 'name-to-knock-on',
    name: 'A Name to Knock On',
    thought: 'Thirty men paid a card with no name on it. A wall that anybody may write on is a wall a swindler may write on.',
    held: 'You look for the name in the corner first and read the words second. A name can be found on Monday and asked what it meant. True things with no name in the corner have to find another wall.',
    minutes: 75,
    settling: { spine: -1 },
    bonus: { hearsay: 2, nerve: 1 },
  },
  {
    id: 'send-the-bill',
    name: 'Someone to Send the Bill To',
    thought: 'When it fails, and it will, there is a firm with an address and a cheque book. A man with a screwdriver has neither.',
    held: 'You ask who pays if it breaks before you ask whether it will. Things you chose this way have broken, and somebody did pay. You look less often at what is inside them.',
    minutes: 90,
    settling: { schematic: -1 },
    bonus: { fineprint: 1, keyring: 1, nerve: 1 },
  },
  {
    id: 'somebody-sees',
    name: 'Somebody Always Sees',
    thought: 'Fifty-seven thefts, and somebody saw every one, and was frightened of a cousin. A lamp is not frightened of anybody\'s cousin.',
    held: 'You count lamps now. Under them people walk home who used to take the long way round. You have caught yourself counting the faces, too.',
    minutes: 100,
    settling: { threshold: -1 },
    bonus: { tell: 2, hearsay: 1 },
  },
  {
    id: 'knew-the-house',
    name: 'He Knew the House',
    thought: 'He knew for a month. The paper came after the boy did.',
    held: 'You have stopped waiting for the paper. Twice it has meant being there in time. You tell yourself you still know which houses.',
    minutes: 90,
    settling: { fineprint: -1 },
    bonus: { nerve: 2, tell: 1 },
  },
];

export const DOCTRINE_BY_ID: ReadonlyMap<string, Doctrine> = new Map(DOCTRINES.map((d) => [d.id, d]));

export type DoctrineState = { status: 'offered' } | { status: 'settling'; until: number } | { status: 'held' };
