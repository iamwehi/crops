/** The rigs made in /rig.html, typed. The file itself stays plain JSON so the tool can write it. */
import type { Rig } from '../view/figure';
import raw from './rigs.json';

export const RIGS = raw as unknown as Record<string, Partial<Rig>>;
