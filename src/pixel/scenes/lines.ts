import { touching } from '../engine/touch';

/** What names a key, and what is said to somebody who has none. */
export const forHands = (keys: string, fingers: string): string => (touching() ? fingers : keys);
/** Writing that shares a row with other writing, kept here so that a test can hold both to the narrowest screen. */
export const KEYS_LINE = 'Arrows or WASD · Enter · mouse · gamepad';
export const bestLine = (n: number): string => `Endless best: ${n}`;
export const HELP_LINE = 'E talk   M map   Tab journal';
export const placeLine = (title: string, name: string): string => `${title} · ${name}`;
