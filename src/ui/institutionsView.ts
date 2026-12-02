import type { FlagDefs } from '../engine/types';
import { el } from './dom';

const GROUPS: Record<'play' | 'inherit', Record<'tool' | 'safeguard', { title: string; empty: string }>> = {
  play: {
    tool: { title: 'Levers of power', empty: 'None yet' },
    safeguard: { title: 'Limits on power', empty: 'None yet' },
  },
  inherit: {
    tool: { title: 'Tools left within reach', empty: 'None. There is nothing to turn against the city.' },
    safeguard: { title: 'Safeguards that bind them', empty: 'None. Nothing stops them.' },
  },
};

/** The institutions that exist, split into tools (levers) and safeguards (limits). */
export function renderInstitutionList(flags: readonly string[], defs: FlagDefs, mode: 'play' | 'inherit'): HTMLElement {
  const wrap = el('div', { class: `institutions ${mode}` });
  for (const kind of ['tool', 'safeguard'] as const) {
    const items = flags.filter((f) => defs[f]?.kind === kind);
    const list = el('ul', { class: 'chips' });
    for (const f of items) list.append(el('li', { class: `chip ${kind}`, text: defs[f]?.label ?? f, title: defs[f]?.legacy }));
    if (items.length === 0) list.append(el('li', { class: 'chip-empty', text: GROUPS[mode][kind].empty }));
    wrap.append(el('div', { class: 'institution-group' }, el('span', { class: 'group-title', text: GROUPS[mode][kind].title }), list));
  }
  return wrap;
}
