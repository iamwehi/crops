/**
 * What comes up at night. A pure function of the city's state and the seed: each kind of spirit
 * answers to one of the four values, and is drawn by its neglect. Nothing here writes to the state,
 * and nothing shown to the player names a number.
 */
import { rngFor, pickWeighted } from '../../engine/rng';
import type { GameState } from '../../engine/types';
import { defaultAttrs } from '../../v2/game/game';
import type { Attr } from '../../v2/game/skills';
import { SPIRITS, type SpiritKind, type Stats } from './fight';

export const SPIRIT_INFO: Record<SpiritKind, { name: string; hint: string; sign: string }> = {
  gnaw: { name: 'Gnaws', hint: 'Quick and many. They want the lamp, not you.', sign: 'Something small is working at the hinges of every door.' },
  hush: { name: 'Hush', hint: 'In its ring you cannot strike. Dash through it.', sign: 'The dogs have stopped barking, all of them, in the middle of a bark.' },
  lock: { name: 'Lockjaw', hint: 'Armoured in front. Get behind it, or land the third blow.', sign: 'There is a sound of keys, and nobody holding them.' },
  watcher: { name: 'Watcher', hint: 'Strike its shot to send it back.', sign: 'Every dark window has the feeling of someone just behind it.' },
  mourner: { name: 'Mourner', hint: 'What is left of it does not lie down.', sign: 'Somebody is crying in a house you know is empty.' },
  throne: { name: 'The Empty Chair', hint: 'It has been waiting for you to stand up.', sign: 'Your chair has been moved. Nobody admits to moving it.' },
};

/** Flags that mean somebody paid for a decree with their own life or liberty. */
export const HARMS = ['noor_detained', 'noor_deported', 'teo_punished', 'teo_betrayed', 'hollis_arrested', 'brandt_arrested', 'noor_unbanked'];

/** Where every reign begins, in stability and in prosperity alike. */
const CALM = 50;

export interface Muster { waves: SpiritKind[][]; chief: SpiritKind }

export function weights(s: GameState): Record<Exclude<SpiritKind, 'throne'>, number> {
  const neglect = (v: number): number => Math.max(0.25, 1 - v * 0.32);
  return { hush: neglect(s.cr), lock: neglect(s.os), watcher: neglect(s.pr), gnaw: 0.8 + neglect(s.se), mourner: HARMS.filter((f) => s.flags.includes(f)).length * 0.8 };
}

export function muster(s: GameState, night: number, seed: number, last = false): Muster {
  if (night === 0) return { waves: [['gnaw', 'gnaw', 'gnaw'], ['gnaw', 'gnaw', 'hush'], ['gnaw', 'watcher', 'gnaw']], chief: 'gnaw' };
  // Nobody should fall to a stray gnaw on the way to the chair.
  if (last) return { waves: [['gnaw', 'gnaw', 'gnaw'], ['throne']], chief: 'throne' };
  const w = weights(s);
  const kinds = Object.keys(w) as Array<keyof typeof w>;
  const chief = [...kinds].sort((a, b) => w[b] - (b === 'gnaw' ? 0.8 : 0) - (w[a] - (a === 'gnaw' ? 0.8 : 0)))[0]!;
  const rng = rngFor(seed, 'night', night);
  // An unquiet city sleeps badly now; what was built to be turned against it only tells with time. Neither is ever said on screen.
  const unrest = Math.max(-4, Math.min(8, (CALM - s.stability) * 0.35));
  const total = 11 + night * 2.5 + Math.min(9, s.fragility * 0.3) + unrest;
  const count = 3 + Math.floor(night / 5);
  const waves: SpiritKind[][] = [];
  for (let i = 0; i < count; i++) {
    let left = (total / count) * (0.75 + (0.5 * i) / Math.max(1, count - 1));
    const wave: SpiritKind[] = i === count - 1 ? [chief] : [];
    left -= wave.length ? SPIRITS[chief].cost : 0;
    while (left >= 1 && wave.length < 14) {
      const k = pickWeighted(rng, kinds.filter((x) => SPIRITS[x].cost <= left), (x) => w[x]);
      wave.push(k);
      left -= SPIRITS[k].cost;
    }
    waves.push(wave);
  }
  return { waves, chief };
}

/** Practice from the title screen: no city, and it does not stop. */
export function endlessWaves(seed: number): SpiritKind[][] {
  const rng = rngFor(seed, 'endless');
  const kinds: SpiritKind[] = ['gnaw', 'hush', 'watcher', 'lock', 'mourner'];
  return Array.from({ length: 60 }, (_, i) => {
    const wave: SpiritKind[] = i % 8 === 7 ? ['throne'] : [];
    let left = 3 + i * 1.3;
    while (left >= 1 && wave.length < 16) {
      const k = pickWeighted(rng, kinds.filter((x) => SPIRITS[x].cost <= left), (x) => (x === 'gnaw' ? 3 : 1 + i * 0.1));
      wave.push(k);
      left -= SPIRITS[k].cost;
    }
    return wave;
  });
}

export interface Boon { id: string; name: string; text: string; apply(s: Stats): void }
export const BOONS: Boon[] = [
  { id: 'long-seal', name: 'A Longer Handle', text: 'The seal reaches further.', apply: (s) => (s.reach += 6) },
  { id: 'heavy-seal', name: 'Lead in the Seal', text: 'The third blow lands harder.', apply: (s) => (s.finisher += 1) },
  { id: 'quick-step', name: 'Soft Shoes', text: 'You can dash again sooner.', apply: (s) => (s.dashEvery *= 0.72) },
  { id: 'coat', name: "The Night Watch's Coat", text: 'You can take one more blow.', apply: (s) => (s.hp += 1) },
  { id: 'oil', name: 'Good Oil', text: 'The lamp burns stronger.', apply: (s) => (s.lamp += 30) },
  { id: 'mirror', name: "Teo's Mirror", text: 'What you send back hits twice as hard.', apply: (s) => (s.mirror *= 2) },
  { id: 'bell', name: 'The Hall Bell', text: 'Your light spreads wider.', apply: (s) => (s.burst += 26) },
  { id: 'embers', name: 'Embers Underfoot', text: 'Dashing through a spirit burns it.', apply: (s) => (s.dashHurts = true) },
  { id: 'tinder', name: "Noor's Tinder", text: 'Your light gathers faster.', apply: (s) => (s.charge *= 1.45) },
  { id: 'bread', name: 'Bread in the Pocket', text: 'You recover a heart between waves.', apply: (s) => (s.mend += 1) },
  { id: 'thorns', name: "Hollis's Wiring", text: 'The lamp stings whatever bites it.', apply: (s) => (s.thorns = true) },
];
export const BOON_BY_ID = new Map(BOONS.map((b) => [b.id, b]));

/** `city` decides how much oil there is for the lamp: a poor one has less. That too is left for the player to feel. */
export function statsFor(attrs: Record<Attr, number>, boons: readonly string[], city?: Pick<GameState, 'prosperity'>): Stats {
  const oil = city ? Math.max(-20, Math.min(10, city.prosperity - CALM)) : 0;
  const s: Stats = { hp: 4 + attrs.ward, reach: 21 + attrs.voice * 2.5, damage: 1, finisher: 1, dashEvery: 0.95 - attrs.veil * 0.1, dashHurts: false, burst: 62 + attrs.source * 10, charge: 0.85 + attrs.source * 0.12, lamp: 90 + oil, mirror: 1, thorns: false, mend: 0 };
  for (const id of boons) BOON_BY_ID.get(id)?.apply(s);
  return s;
}

/** The endless night: an even hand in every trait, a heart back between waves, and what is carried. */
export function endlessStats(worn: readonly string[]): Stats {
  const s = statsFor(defaultAttrs(), worn);
  return { ...s, mend: s.mend + 1 };
}

export function offerBoons(seed: number, night: number, held: readonly string[]): Boon[] {
  const rng = rngFor(seed, 'boons', night);
  const pool = BOONS.filter((b) => !held.includes(b.id));
  const out: Boon[] = [];
  while (out.length < 3 && pool.length) out.push(pool.splice(Math.floor(rng() * pool.length), 1)[0]!);
  return out;
}
