import { findAsset } from '../stage/assets';
import { hash } from '../engine/rng';
import { el } from './dom';

const PLACEHOLDER_VARS = ['--series-1', '--series-2', '--series-3', '--series-4', '--series-6', '--series-7', '--series-8'];

/**
 * A portrait from an asset slot (e.g. "characters/teo"), or an initial on a
 * coloured disc until the image exists. Decorative: the name is always beside it.
 */
export function portrait(slot: string, name: string, size: 'sm' | 'md' | 'lg' = 'md'): HTMLElement {
  const url = findAsset(slot, 'image');
  if (url) return el('img', { class: `portrait ${size}`, src: url, alt: '', loading: 'lazy', decoding: 'async' });
  const initial = name.replace(/^(Councillor|Sergeant|The)\s+/, '').slice(0, 1).toUpperCase();
  const color = PLACEHOLDER_VARS[Math.abs(hash(slot)) % PLACEHOLDER_VARS.length] as string;
  return el('span', { class: `portrait ${size} placeholder`, style: `--portrait-color: var(${color})`, 'aria-hidden': 'true', text: initial });
}

/** A wide banner image from an asset slot, or nothing. */
export function banner(slot: string): HTMLElement | null {
  const url = findAsset(slot, 'image');
  return url ? el('img', { class: 'banner', src: url, alt: '', loading: 'lazy', decoding: 'async' }) : null;
}
