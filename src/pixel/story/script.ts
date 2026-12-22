/**
 * The pixel game's own short telling of v2's story. Same decrees, same rules, same people; v2's full
 * text is untouched and still plays at /v2.html. What is not written here falls back to v1's own words.
 */
import type { Story } from '../../engine/story';
import { CAST } from '../../v2/content/cast';
import { LOCATIONS, type LocId } from '../../v2/content/stage';
import type { Game } from '../../v2/game/game';
import { buildScript } from '../../v2/game/scaffold';
import { END, type Script } from '../../v2/game/script';
import { tr } from '../i18n';

const files = import.meta.glob('./short/*.dlg', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
export const SHORT: Record<string, string> = Object.fromEntries(Object.entries(files).map(([p, text]) => [p.replace('./short/', ''), text]));
export function shortScript(story: Story): Script {
  const script = buildScript(story, SHORT);
  // A decree's last word waits for the player, instead of going straight on to the next morning (see rest.ts).
  for (const n of script.nodes.values()) if (/^arc\..+\.after\./.test(n.id) && !n.choices.length) n.choices = [{ text: 'End the day.', once: false, to: END, line: n.line }];
  return script;
}

/** Somebody who opens one of the day's decrees: `knows` is the variable their talk sets. `door` is a hotspot to knock at instead. */
export interface Lead { who: string; loc: LocId; knows: string; door?: string }
const at = (loc: LocId, who: string, knows: string, door?: string): Lead => ({ who, loc, knows, door });
export const LEADS: Record<string, Lead[]> = {
  'papers-please': [at('b', 'noor', 'pp_noor'), at('c', 'ruth', 'pp_ruth')],
  'bank-account': [at('c', 'noor', 'ba_noor'), at('a', 'wren', 'ba_wren')],
  'teo-bill': [at('b', 'dunya', 'tb_dunya'), at('a', 'dace', 'tb_dace')],
  'brandt-elections': [at('c', 'ruth', 'be_ruth'), at('a', 'dace', 'be_dace')],
  'railway-audit': [at('d', 'vale', 'ra_vale'), at('e', 'dace', 'ra_dace')],
  'noor-castellan': [at('d', 'hollis', 'nc_hollis'), at('a', 'vale', 'nc_vale')],
  'castellan-favor': [at('a', 'dace', 'cf_dace'), at('b', 'noor', 'cf_noor', 'door')],
  'brandt-law': [at('a', 'ruth', 'bl_ruth'), at('b', 'dunya', 'bl_dunya')],
  'teo-parents': [at('c', 'vale', 'tp_vale'), at('a', 'dace', 'tp_dace')],
  // Teo is down in the yard, or Dunya is there in his place.
  'camera-grid': [at('d', 'teo', 'cg_yard'), at('d', 'dunya', 'cg_yard'), at('d', 'dace', 'cg_dace')],
  'teo-truth': [at('a', 'dace', 'tt_dace'), at('a', 'brandt', 'tt_brandt')],
  'teo-caught': [at('e', 'teo', 'tc_teo'), at('e', 'wren', 'tc_wren'), at('e', 'brandt', 'tc_brandt')],
  'police-powers': [at('e', 'wren', 'ppw_wren'), at('e', 'hollis', 'ppw_hollis')],
  'bank-suspicion': [at('c', 'dace', 'bs_dace'), at('c', 'hollis', 'bs_hollis')],
};
/** Whom it is still worth seeing today: they are where the list says, and have not yet said it. Wren goes ahead only once the Ruler sets out, so elsewhere she is taken at her word. */
export function leadsNow(g: Game): Lead[] {
  if (g.s.stage !== 'open' || !g.arcId || g.s.aftermath) return [];
  return (LEADS[g.arcId] ?? []).filter((l) => !g.s.vars[l.knows] && (l.door || (l.who === 'wren' && l.loc !== g.s.loc) ? true : g.people(l.loc).some((p) => p.who === l.who && p.node)));
}

/** What the day wants next, in order: whoever the matter belongs to, then everybody with something to say about it, then back to decide. */
export interface Step { kind: 'first' | 'hear' | 'decide'; at: Array<{ who: string; loc: LocId; door?: string }> }
export function nextStep(g: Game): Step | null {
  const st = g.staging;
  if (g.s.stage !== 'open' || !st || g.s.aftermath) return null;
  const owner = [{ who: st.presenter, loc: st.loc }];
  if (!g.s.seen[`arc.${st.arc}.scene`]) return { kind: 'first', at: owner };
  const left = leadsNow(g);
  return left.length ? { kind: 'hear', at: left } : { kind: 'decide', at: owner };
}
const SAYS = { first: 'First', hear: 'Next, any order', decide: 'Now decide, with' } as const;
export function stepLine(step: Step, here: LocId): string {
  const names = step.at.map((a) => `${tr(CAST[a.who]?.name ?? a.who)}${a.loc === here ? '' : ` (${tr(LOCATIONS[a.loc].short)})`}`);
  return `${SAYS[step.kind]}: ${[...new Set(names)].join(', ')}`.replace('with:', 'with');
}
