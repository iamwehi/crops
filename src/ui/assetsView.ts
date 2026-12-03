import type { Story } from '../engine/story';
import { assetSlots, findAsset, strayAssets } from '../stage/assets';
import { el } from './dom';

/** Debug: every asset slot, whether a file fills it, and files that fill nothing. */
export function renderAssetChecklist(container: HTMLElement, story: Story): void {
  const slots = assetSlots(story);
  const filled = slots.filter((s) => findAsset(s.path, s.kind)).length;
  const stray = strayAssets(story);

  const groups = new Map<string, typeof slots>();
  for (const s of slots) groups.set(s.group, [...(groups.get(s.group) ?? []), s]);

  const ext = { image: '.webp .png .jpg .avif', model: '.glb', env: '.hdr' } as const;
  const tables = [...groups].map(([group, items]) =>
    el(
      'details',
      { class: 'asset-group' },
      el('summary', {}, el('strong', { text: group }), el('span', { class: 'muted', text: ` ${items.filter((s) => findAsset(s.path, s.kind)).length}/${items.length}` })),
      el(
        'table',
        { class: 'asset-table' },
        el('thead', {}, el('tr', {}, el('th', { text: 'File' }), el('th', { text: 'Status' }), el('th', { text: 'Used for' }))),
        el(
          'tbody',
          {},
          ...items.map((s) => {
            const ok = Boolean(findAsset(s.path, s.kind));
            return el(
              'tr',
              {},
              el('td', {}, el('code', { text: `src/assets/${s.path}` }), el('span', { class: 'muted', text: ` ${ext[s.kind]}` })),
              el('td', { class: ok ? 'asset-ok' : 'asset-missing', text: ok ? '✓ loaded' : 'placeholder' }),
              el('td', { text: s.use }),
            );
          }),
        ),
      ),
    ),
  );

  container.replaceChildren(
    el('h4', { class: 'designer-h', text: `Assets: ${filled} of ${slots.length} slots filled` }),
    el('p', { class: 'muted small', text: 'Drop files into src/assets/: the dev server picks them up on reload, and bun run build ships them. Sizes and conventions: src/assets/ASSETS.md.' }),
    ...(stray.length
      ? [el('p', { class: 'asset-stray', text: `Files that fill no slot (check the name and folder): ${stray.join(', ')}` })]
      : []),
    ...tables,
  );
}
