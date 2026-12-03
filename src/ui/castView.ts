import { characterStatus } from '../engine/story';
import { involvedCharacters, type Run } from '../engine/tree';
import type { GameState } from '../engine/types';
import { el } from './dom';
import { portrait } from './portrait';

/** The six citizens, what they're doing now, and who is in the arc being decided. */
export function renderCast(container: HTMLElement, run: Run, state: GameState): void {
  const involved = new Set(involvedCharacters(run));
  const tag = run.current?.walk ? 'with you' : 'in this arc';
  container.replaceChildren(
    el(
      'ul',
      { class: 'cast' },
      ...run.story.characters.map((ch) =>
        el(
          'li',
          { class: involved.has(ch.id) ? 'person involved' : 'person', title: ch.bio },
          portrait(`characters/${ch.id}`, ch.name, 'md'),
          el('span', { class: 'person-name' }, el('strong', { text: ch.name }), involved.has(ch.id) ? el('span', { class: 'in-arc', text: tag }) : ''),
          el('span', { class: 'person-role', text: ch.role }),
          el('span', { class: 'person-status', text: characterStatus(ch, state) }),
        ),
      ),
    ),
  );
}
