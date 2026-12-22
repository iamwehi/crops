/** Every English text the pixel game can show, for the test that no translation is missing one. Not part of the game itself. */
import type { Story } from '../../engine/story';
import { VERDICTS } from '../../engine/walkaway';
import { CAST } from '../../v2/content/cast';
import { LOCATIONS, SEASONS } from '../../v2/content/stage';
import { DOCTRINES } from '../../v2/game/doctrines';
import type { Script } from '../../v2/game/script';
import { ATTR_INFO, VOICES } from '../../v2/game/skills';
import { OVERLAYS } from '../../v2/game/world';
import { PLACES } from '../art/citymap';
import { BOONS, SPIRIT_INFO } from '../night/muster';
import { OUTCOME, VERDICT } from '../scenes/ending';
import { CARDS } from '../scenes/gallery';
import { UI } from './ui';

/** The ending of the written story is read out unseen (story/rest.ts), so its words are never shown. */
const UNSEEN = /^walkaway\./;

export function strings(story: Story, script: Script): Record<string, string[]> {
  const talk: string[] = [];
  for (const n of script.nodes.values()) {
    if (UNSEEN.test(n.id) || n.file === 'ending.dlg') continue;
    for (const op of n.ops) {
      if (op.t === 'say' || op.t === 'voice') talk.push(op.text);
      else if (op.t === 'cmd' && op.name === 'item') talk.push(op.args.slice(1).join(' '));
    }
    for (const c of n.choices) talk.push(c.text, c.needs?.reason ?? '');
  }
  const days: string[] = [];
  for (const a of story.acts) days.push(a.intro);
  for (const a of story.arcs) {
    days.push(a.title, a.prompt);
    for (const o of a.options) days.push(o.label, o.description, ...(o.requires ?? []).map((r) => r.reason ?? ''));
  }
  const evenings: string[] = [];
  for (const w of story.walks) {
    evenings.push(w.title, w.intro);
    for (const r of w.reports ?? []) evenings.push(r.from, r.text);
    for (const p of w.places) evenings.push(p.name, ...p.scenes.map((s) => s.text));
  }
  const after: string[] = [];
  for (const s of story.successors) after.push(s.title, s.summary, ...s.people.flatMap((p) => [p.name, p.text]));
  for (const c of story.catastrophes) after.push(c.title, ...[...c.impact.shields, ...c.impact.amplifiers].map((f) => f.label.replace(/ [+-]\d or (more|less)$/, '')));
  for (const e of story.epilogues) after.push(e.text);
  for (const v of Object.values(VERDICTS)) after.push(v.title, v.text);
  const people: string[] = [];
  for (const m of Object.values(CAST)) people.push(m.name, m.role);
  for (const c of story.characters) people.push(c.name, c.role, ...c.status.map((s) => s.text));
  const things: string[] = [...SEASONS];
  for (const l of Object.values(LOCATIONS)) things.push(l.name, l.short, ...l.hotspots.map((h) => h.label));
  for (const p of Object.values(PLACES)) things.push(p.name);
  for (const o of OVERLAYS) things.push(o.label, o.look, ...Object.values(o.here ?? {}));
  for (const v of Object.values(VOICES)) things.push(v.name, v.gives);
  for (const a of Object.values(ATTR_INFO)) things.push(a.name, a.blurb);
  for (const d of DOCTRINES) things.push(d.name, d.thought, d.held);
  for (const b of BOONS) things.push(b.name, b.text);
  for (const s of Object.values(SPIRIT_INFO)) things.push(s.name, s.hint, s.sign);
  for (const c of CARDS) things.push(c.name, c.hint);
  for (const v of Object.values(VERDICT)) things.push(v.word, v.word.toLowerCase(), v.line);
  for (const o of Object.values(OUTCOME)) things.push(...Object.values(o));
  // The story says long texts a paragraph at a time.
  const seen = new Set<string>();
  const once = (list: readonly string[]): string[] => list.flatMap((s) => s.split(/\n+/)).map((s) => s.trim()).filter((s) => s && !seen.has(s) && !!seen.add(s));
  return { ui: once(UI), things: once(things), people: once(people), talk: once(talk), days: once(days), evenings: once(evenings), after: once(after) };
}
