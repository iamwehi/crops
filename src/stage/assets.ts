import type { Story } from '../engine/story';

/**
 * Asset slots. Drop a file into src/assets/ at a slot's path and it is used;
 * leave it out and a procedural placeholder stands in. Discovery happens at
 * build time (import.meta.glob), so missing files never cause 404s and shipped
 * files get hashed names in dist/.
 *
 * Slot path = folder/name without extension, e.g. "characters/teo".
 * See src/assets/ASSETS.md for sizes, orientation and conventions.
 */

export type AssetKind = 'image' | 'model' | 'env';

export const EXTENSIONS: Record<AssetKind, readonly string[]> = {
  image: ['webp', 'avif', 'png', 'jpg', 'jpeg'],
  model: ['glb'],
  env: ['hdr'],
};

const FILES = import.meta.glob<string>('../assets/**/*.{webp,avif,png,jpg,jpeg,glb,hdr}', {
  eager: true,
  query: '?url',
  import: 'default',
});

/** "characters/teo" -> { png: url, glb: url } */
const BY_SLOT = new Map<string, Map<string, string>>();
for (const [file, url] of Object.entries(FILES)) {
  const m = /^\.\.\/assets\/(.+)\.([a-z0-9]+)$/i.exec(file);
  if (!m) continue;
  const slot = (m[1] as string).toLowerCase();
  const ext = (m[2] as string).toLowerCase();
  if (!BY_SLOT.has(slot)) BY_SLOT.set(slot, new Map());
  BY_SLOT.get(slot)?.set(ext, url);
}

/** URL of the file filling this slot, or undefined (use the placeholder). */
export function findAsset(slot: string, kind: AssetKind): string | undefined {
  const exts = BY_SLOT.get(slot.toLowerCase());
  if (!exts) return undefined;
  for (const ext of EXTENSIONS[kind]) {
    const url = exts.get(ext);
    if (url) return url;
  }
  return undefined;
}

export interface AssetSlot {
  path: string;
  kind: AssetKind;
  group: string;
  /** Where it shows up. */
  use: string;
}

/** Fixed buildings around the square (not tied to a flag). */
export const LANDMARKS: ReadonlyArray<{ id: string; label: string }> = [
  { id: 'bank', label: "Ruth's bank" },
  { id: 'hall', label: 'Council hall' },
  { id: 'tower', label: 'Radio tower' },
  { id: 'castellan', label: 'Castellan Systems HQ' },
  { id: 'station', label: 'Railway station' },
];

/** Every slot the game knows about, derived from the story so new content gets slots automatically. */
export function assetSlots(story: Story): AssetSlot[] {
  const slots: AssetSlot[] = [];
  const add = (group: string, path: string, kind: AssetKind, use: string) => slots.push({ group, path, kind, use });

  for (const ch of story.characters) {
    add('Characters', `characters/${ch.id}`, 'image', `${ch.name}: portrait in the cast panel, arc cards and the floating card in the scene`);
    add('Characters', `figures/${ch.id}`, 'image', `${ch.name}: full-body cutout that steps onto the stage when their arc comes up`);
    add('Characters', `characters/${ch.id}`, 'model', `${ch.name}: figure standing in the square`);
  }
  for (const s of story.successors) add('Successors', `successors/${s.id}`, 'image', `${s.title}: portrait on the walkaway screen`);
  for (const c of story.catastrophes) add('Catastrophes', `catastrophes/${c.id}`, 'image', `${c.title}: banner on the walkaway screen`);

  add('City', 'backdrop/city', 'image', 'Painted city behind the stage; replaces the procedural city (see ASSETS.md)');
  add('City', 'city/city', 'model', 'Whole city diorama; replaces the procedural blocks (see anchors in ASSETS.md)');
  for (const l of LANDMARKS) add('City', `landmarks/${l.id}`, 'model', l.label);
  add('City', 'textures/ground', 'image', 'Tileable ground texture for the procedural city');

  for (const [flag, def] of Object.entries(story.flags)) {
    if (def.kind === 'story') continue;
    add(def.kind === 'tool' ? 'Props: tools of control' : 'Props: safeguards', `props/${flag}`, 'model', `${def.label}: appears in the square once built`);
  }

  add('Lighting', 'env/default', 'env', 'Image-based lighting for every act without its own map');
  for (const a of story.acts) add('Lighting', `env/${a.id}`, 'env', `Image-based lighting for act ${a.number}: ${a.title}`);
  add('Lighting', 'env/walkaway', 'env', 'Image-based lighting for the walkaway test');
  return slots;
}

/** Files under src/assets/ that fill no slot: usually a typo in the name or folder. */
export function strayAssets(story: Story): string[] {
  const known = new Set(assetSlots(story).map((s) => s.path));
  const stray: string[] = [];
  for (const [slot, exts] of BY_SLOT) if (!known.has(slot)) for (const ext of exts.keys()) stray.push(`${slot}.${ext}`);
  return stray.sort();
}
