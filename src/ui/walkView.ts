import { getWalk } from '../engine/story';
import { cluesFor, openPlaces, type Run } from '../engine/tree';
import { HOME, type Place } from '../engine/types';
import { findAsset } from '../stage/assets';
import { el } from './dom';
import { portrait } from './portrait';

export interface WalkHandlers {
  onChoose(choiceId: string): void;
}

function faces(run: Run, ids: readonly string[]): HTMLElement {
  return el(
    'span',
    { class: 'arc-faces', 'aria-hidden': 'true' },
    ...ids.map((id) => portrait(`characters/${id}`, run.story.characterById.get(id)?.name ?? id, 'sm')),
  );
}

function people(run: Run, ids: readonly string[]): string {
  return ids.map((id) => run.story.characterById.get(id)?.name ?? id).join(' · ') || 'Nobody you know';
}

/**
 * The evening walk after an act: reports your tools collected, a map of the
 * city with the places you can visit, what you found at each, and going home.
 */
export function renderWalk(container: HTMLElement, run: Run, debug: boolean, handlers: WalkHandlers): void {
  const node = run.current;
  if (!node?.walk) return;
  const walk = getWalk(run.story, node.walk.id);
  const act = run.story.acts[node.act];
  const nextAct = run.story.acts[node.act + 1];
  const visited = node.walk.visited;
  const open = new Set(openPlaces(node, run.story).map((p) => p.id));
  const left = walk.visits - visited.length;
  const thisWalk = run.visits.filter((v) => v.walk.id === walk.id);
  const reports = run.reports.filter((r) => r.walk.id === walk.id);

  const key = (p: Place) => String(walk.places.indexOf(p) + 1);

  // The map: the city painting with a pin per place.
  const backdrop = findAsset('backdrop/city', 'image');
  const map = el(
    'div',
    { class: backdrop ? 'walk-map' : 'walk-map no-image' },
    ...(backdrop ? [el('img', { src: backdrop, alt: '', decoding: 'async' })] : []),
    ...walk.places.map((p) => {
      const isVisited = visited.includes(p.id);
      const pin = el(
        'button',
        {
          type: 'button',
          // Labels near the sides of the painting hang inwards so they aren't cut off.
          class: `walk-pin${isVisited ? ' visited' : ''}${p.at[0] < 0.2 ? ' edge-left' : p.at[0] > 0.8 ? ' edge-right' : ''}`,
          style: `left:${p.at[0] * 100}%;top:${p.at[1] * 100}%`,
          title: p.name,
          'aria-label': `${p.name}${isVisited ? ', visited' : ''}`,
        },
        el('span', { class: 'walk-pin-dot', text: isVisited ? '✓' : key(p) }),
        el('span', { class: 'walk-pin-label', text: p.name }),
      );
      if (open.has(p.id)) pin.addEventListener('click', () => handlers.onChoose(p.id));
      else pin.disabled = true;
      return pin;
    }),
  );

  const reportCards = reports.map(({ report }) =>
    el(
      'article',
      { class: 'walk-report' },
      el('p', { class: 'walk-report-from', text: report.from }),
      el('p', { text: report.text }),
      ...(debug ? [el('code', { class: 'effects', text: `report: ${JSON.stringify(report.when)}` })] : []),
    ),
  );

  const scenes = thisWalk.map((v, i) =>
    el(
      'article',
      { class: i === thisWalk.length - 1 ? 'walk-scene latest' : 'walk-scene' },
      el('span', { class: 'arc-head' }, faces(run, v.place.characters), el('span', { class: 'arc-title' }, el('strong', { text: v.place.name }), el('span', { class: 'arc-people', text: people(run, v.place.characters) }))),
      el('p', { class: 'walk-scene-text', text: v.scene.text }),
      ...(v.scene.clue ? [el('p', { class: 'walk-remember', text: "You'll remember this." })] : []),
      ...(debug && v.scene.setsFlags?.length ? [el('code', { class: 'effects', text: `sets ${v.scene.setsFlags.join(', ')}` })] : []),
    ),
  );

  const choices = walk.places
    .filter((p) => !visited.includes(p.id))
    .map((p) => {
      const btn = el(
        'button',
        { type: 'button', class: 'option', 'data-key': key(p) },
        el('span', { class: 'option-key', text: key(p), 'aria-hidden': 'true' }),
        faces(run, p.characters),
        el('span', { class: 'option-body' }, el('strong', { text: p.name }), el('span', { class: 'option-desc', text: people(run, p.characters) })),
      );
      if (open.has(p.id)) btn.addEventListener('click', () => handlers.onChoose(p.id));
      else btn.disabled = true;
      return btn;
    });

  const home = el('button', {
    type: 'button',
    class: left === 0 ? 'primary walk-home' : 'walk-home',
    text: `${left === 0 ? 'Go home' : 'Go home early'}${nextAct ? `: act ${nextAct.number} begins` : ''}`,
  });
  home.addEventListener('click', () => handlers.onChoose(HOME));

  const leftText =
    left === 0
      ? 'The lamps are going out. Time to go home.'
      : `${left} visit${left === 1 ? '' : 's'} left tonight. Each place shows you what your choices did to someone.`;

  container.replaceChildren(
    el('p', { class: 'eyebrow', text: `Evening · after act ${act?.number ?? ''}` }),
    el('h2', { text: walk.title }),
    el('p', { class: 'act-intro', text: walk.intro }),
    ...(reportCards.length
      ? [
          el('h3', { class: 'section-title', text: 'On your desk' }),
          el('p', { class: 'muted small', text: 'Your tools gathered this without you. Nobody had to talk to you, and nobody did.' }),
          ...reportCards,
        ]
      : []),
    map,
    ...scenes,
    el('p', { class: 'walk-left', text: leftText }),
    el('div', { class: 'options walk-choices' }, ...(left > 0 ? choices : []), home),
  );
}

/** "You remember": clues from walks and reports, shown with the arc they bear on. */
export function clueBox(run: Run, arcId: string): HTMLElement | null {
  const clues = cluesFor(run, arcId);
  if (!clues.length) return null;
  return el(
    'aside',
    { class: 'clues', 'aria-label': 'What you remember' },
    el('p', { class: 'clues-title', text: 'You remember' }),
    el('ul', {}, ...clues.map((c) => el('li', {}, c.text, el('span', { class: 'clue-from', text: ` ${c.from}` })))),
  );
}
