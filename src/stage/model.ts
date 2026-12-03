import { characterStatus } from '../engine/story';
import { clamp, cropsAverage } from '../engine/state';
import { finalState, involvedCharacters, type Run } from '../engine/tree';

/**
 * What the 3D stage should show, derived from a run. Pure and DOM-free, so it
 * is testable; stage.ts turns it into lights, shaders and meshes.
 *
 * Hidden information stays hidden: fragility is 0 until the run is finished.
 */

export type Rgb = readonly [number, number, number];
export type Presence = 'here' | 'held' | 'gone';

export interface StageCharacter {
  id: string;
  name: string;
  role: string;
  status: string;
  presence: Presence;
  /** In the arc being decided: gets a spotlight and a rim light on their card. */
  involved: boolean;
}

export interface StageInstitution {
  flag: string;
  kind: 'tool' | 'safeguard';
  label: string;
}

/** How a catastrophe looks. Every value is 0..1 and is scaled by intensity. */
export interface CatastropheFx {
  /** Fires on rooftops (particles + flickering lights). */
  fire: number;
  /** Datamosh, scanlines and chromatic aberration in the grade pass. */
  glitch: number;
  /** Smoke and haze (fog density, storm in the sky). */
  smoke: number;
  /** Pulls colour out of the frame. */
  desaturate: number;
  /** Sweeping searchlight beams. */
  searchlights: number;
  /** City windows go dark. */
  windowsOut: number;
  /** Colour grade tint for the whole frame. */
  tint: Rgb;
  /** River colour override, or null to keep the water. */
  river: Rgb | null;
}

export interface StageView {
  /** Index into story.acts; equals acts.length during the walkaway test. */
  act: number;
  /** Id of the act (for per-act environment maps), or "walkaway". */
  actId: string;
  finished: boolean;
  /** 0 = dawn, 0.35 = midday, 0.75 = dusk, 0.92 = night. Advances with every decision. */
  timeOfDay: number;
  /** 0..1 */
  prosperity: number;
  /** 0..1 */
  stability: number;
  /** CROPS average mapped to -1..1. */
  crops: number;
  /** Share of tools of control the city holds, 0..1. */
  control: number;
  institutions: StageInstitution[];
  characters: StageCharacter[];
  catastrophe: { id: string; title: string; intensity: number; fx: CatastropheFx } | null;
  /** 0..1, revealed only once the run is finished. */
  fragility: number;
  /** Plain-language summary for screen readers (the canvas is role="img"). */
  description: string;
}

/**
 * A character's presence follows story flags: first matching flag wins.
 * Flags here are checked against flags.json by the tests.
 */
export const PRESENCE_FLAGS: Record<string, ReadonlyArray<readonly [flag: string, presence: Presence]>> = {
  // noor_detained is past: the story has her "released from your cells" straight after.
  noor: [['noor_deported', 'gone']],
  teo: [['teo_punished', 'held']],
  hollis: [['hollis_arrested', 'held']],
  brandt: [['brandt_arrested', 'held']],
};

const NO_FX: CatastropheFx = {
  fire: 0,
  glitch: 0,
  smoke: 0,
  desaturate: 0,
  searchlights: 0,
  windowsOut: 0,
  tint: [1, 1, 1],
  river: null,
};

/** Look of each catastrophe in catastrophes.json. The tests require an entry for every one. */
export const CATASTROPHE_FX: Record<string, CatastropheFx> = {
  war: { ...NO_FX, fire: 1, smoke: 0.9, desaturate: 0.2, searchlights: 0.6, tint: [1, 0.62, 0.38] },
  rebellion: { ...NO_FX, fire: 0.6, smoke: 0.5, searchlights: 1, tint: [1, 0.72, 0.5] },
  'great-breach': { ...NO_FX, glitch: 0.6, windowsOut: 0.6, desaturate: 0.3, tint: [0.55, 0.85, 1] },
  'red-river': { ...NO_FX, smoke: 0.4, desaturate: 0.25, tint: [1, 0.78, 0.72], river: [0.55, 0.04, 0.03] },
  'bank-run': { ...NO_FX, windowsOut: 1, desaturate: 0.6, smoke: 0.2, tint: [0.9, 0.9, 1] },
  'iron-ward': { ...NO_FX, searchlights: 1, desaturate: 0.5, smoke: 0.3, tint: [0.62, 0.72, 0.95] },
};

const ACT_START = 0.04;
const ACT_END = 0.76;
const NIGHT = 0.92;
/** Evening walks happen at dusk, whatever act they follow. */
const WALK_EVENING = 0.8;
/** Fragility at which the "cracks" are fully visible. */
const FRAGILITY_FULL = 20;

function presenceOf(id: string, flags: ReadonlySet<string>): Presence {
  for (const [flag, presence] of PRESENCE_FLAGS[id] ?? []) if (flags.has(flag)) return presence;
  return 'here';
}

export function stageView(run: Run): StageView {
  const story = run.story;
  const node = run.current;
  const finished = node === null;
  const state = run.walkaway ? run.walkaway.after : finalState(run);
  const flags = new Set(finalState(run).flags);

  const actCount = story.acts.length;
  const act = node ? node.act : actCount;
  let timeOfDay = NIGHT;
  if (node?.walk) {
    timeOfDay = WALK_EVENING;
  } else if (node) {
    const within = node.actArcs.length ? node.slot / node.actArcs.length : 0;
    timeOfDay = ACT_START + ((node.act + within) / actCount) * (ACT_END - ACT_START);
  }

  const involved = new Set(involvedCharacters(run));
  const characters: StageCharacter[] = story.characters.map((ch) => ({
    id: ch.id,
    name: ch.name,
    role: ch.role,
    status: characterStatus(ch, finalState(run)),
    presence: presenceOf(ch.id, flags),
    involved: involved.has(ch.id),
  }));

  const institutions: StageInstitution[] = [];
  let toolTotal = 0;
  for (const [flag, def] of Object.entries(story.flags)) {
    if (def.kind === 'story') continue;
    if (def.kind === 'tool') toolTotal++;
    if (flags.has(flag)) institutions.push({ flag, kind: def.kind, label: def.label });
  }
  const tools = institutions.filter((i) => i.kind === 'tool').length;

  let catastrophe: StageView['catastrophe'] = null;
  if (run.walkaway) {
    const c = run.walkaway.catastrophe;
    // Multiplier runs 0.1..2; a full blow (1) reads as strong but not maximal.
    const intensity = clamp(run.walkaway.impact.multiplier / 1.5, 0.1, 1);
    catastrophe = { id: c.id, title: c.title, intensity, fx: CATASTROPHE_FX[c.id] ?? NO_FX };
  }

  const view: StageView = {
    act,
    actId: story.acts[act]?.id ?? 'walkaway',
    finished,
    timeOfDay,
    prosperity: clamp(state.prosperity / 100, 0, 1),
    stability: clamp(state.stability / 100, 0, 1),
    crops: clamp(cropsAverage(state) / 10, -1, 1),
    control: toolTotal ? tools / toolTotal : 0,
    institutions,
    characters,
    catastrophe,
    fragility: finished ? clamp(state.fragility / FRAGILITY_FULL, 0, 1) : 0,
    description: '',
  };
  view.description = describe(view, story.acts[act]?.title);
  return view;
}

function timeWord(t: number): string {
  if (t < 0.15) return 'at dawn';
  if (t < 0.5) return 'in daylight';
  if (t < 0.82) return 'at dusk';
  return 'at night';
}

function describe(v: StageView, actTitle: string | undefined): string {
  const parts: string[] = [];
  parts.push(
    v.catastrophe
      ? `The city ${timeWord(v.timeOfDay)}, years after your death, during ${v.catastrophe.title}.`
      : `The city ${timeWord(v.timeOfDay)}, act ${v.act + 1}${actTitle ? `: ${actTitle}` : ''}.`,
  );
  parts.push(`Prosperity ${Math.round(v.prosperity * 100)}, stability ${Math.round(v.stability * 100)}.`);
  if (v.institutions.length) parts.push(`Standing in the square: ${v.institutions.map((i) => i.label).join(', ')}.`);
  const away = v.characters.filter((c) => c.presence !== 'here');
  if (away.length) parts.push(away.map((c) => `${c.name} is ${c.presence === 'held' ? 'in custody' : 'gone'}`).join('; ') + '.');
  const lit = v.characters.filter((c) => c.involved);
  if (lit.length) parts.push(`In the spotlight: ${lit.map((c) => c.name).join(', ')}.`);
  return parts.join(' ');
}
