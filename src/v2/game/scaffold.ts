/**
 * Nodes every run needs, generated from v1's own content, so that the whole of v1 is
 * playable in v2 before (and wherever) a scene has been dramatised. An authored node with
 * the same id replaces the generated one. The linter reports which generated nodes are
 * still in use.
 */
import type { Story } from '../../engine/story';
import { LOCATIONS, LOC_IDS, RESIDENTS, STAGING, STAGING_BY_ARC } from '../content/stage';
import { compileScript, type Script } from './script';
import { CRACKS, EVERY_OVERLAY, OVERLAYS } from './world';

export const SCAFFOLD_FILE = '(generated)';

const EPILOGUE_PLACE: Record<string, string> = { teo: 'b roof', noor: 'b door', brandt: 'a steps', hollis: 'd yard', ruth: 'c counter', dace: 'e charge' };

export function scaffoldSource(story: Story): string {
  const out: string[] = [];
  const node = (id: string, ...lines: string[]): void => void out.push(`=== ${id}`, ...lines, '');

  for (const arc of story.arcs) {
    const st = STAGING_BY_ARC.get(arc.id);
    const where = st ? LOCATIONS[st.loc].name : 'the city';
    const opens = story.acts.find((a) => a.slots[0]?.includes(arc.id));
    node(`day.${arc.id}.brief`, ...(opens ? ['@v1 act'] : []), 'Wren puts the day on the desk without sitting down.', '@v1 prompt', `WREN: It is waiting for you at ${where}.`, '-> END');
    node(`arc.${arc.id}.scene`, '@v1 clues', '@v1 prompt', ...arc.options.map((o) => `* {decide ${arc.id}/${o.id}} -> arc.${arc.id}.after.${o.id}`), '* Not yet. -> END');
    for (const o of arc.options) node(`arc.${arc.id}.after.${o.id}`, '@v1 result', '-> END');
  }

  const v1People = new Set(story.characters.map((c) => c.id));
  const everyone = new Set([...RESIDENTS, ...STAGING.flatMap((st) => st.cast.filter((c) => c.who !== st.presenter).map((c) => c.who))]);
  for (const who of everyone) node(`amb.${who}`, v1People.has(who) ? `@v1 status ${who}` : 'They nod, and go on with what they were doing.', '-> END');

  for (const walk of story.walks) {
    node(`walk.${walk.id}.desk`, '@v1 walkintro', '@v1 reports', '-> END');
    for (const place of walk.places) node(`walk.${walk.id}.${place.id}`, '@v1 scene', '-> END');
  }

  // One node for all plates: `@look` says what the plate the Ruler is standing on draws.
  // The late ones are first read out by the walkaway; afterwards the city can still be looked at, and they with it.
  for (const o of EVERY_OVERLAY) node(`ov.${o.id}`, `@look ${o.id}`, '-> END');
  for (const loc of LOC_IDS) for (const h of LOCATIONS[loc].hotspots) node(h.node, `${h.label}.`, '-> END');

  node(
    'walkaway.start',
    '@light 23',
    '@go a desk',
    'Night. The lamp on your desk is the only light in the square.',
    '@v1 death',
    '@fade',
    '@light 8',
    '@card Morning | Someone else is at the desk',
    '@v1 successor',
    '-> walkaway.legacy',
  );
  node('walkaway.legacy', '@card What they inherit |', '@v1 legacy', '-> walkaway.years');
  // What the last decree did to the bank, and v1's fragility, are only ever seen from here.
  const late = [...OVERLAYS, CRACKS].filter((o) => o.late);
  node('walkaway.years', '@fade', '@years', '@cracks', '@light 17', '@go c street', '@card Years later | Bank Row', ...late.filter((o) => o !== CRACKS).map((o) => `@look ${o.id}`), '@v1 catastrophe', '@v1 impact', `@look ${CRACKS.id}`, '-> walkaway.people');
  node(
    'walkaway.people',
    '@card What became of them |',
    ...story.characters.flatMap((c) => [`@go ${EPILOGUE_PLACE[c.id] ?? 'a desk'}`, `@v1 epilogue ${c.id}`]),
    '-> walkaway.verdict',
  );
  node('walkaway.verdict', '@go a desk', '@light 6', '@v1 verdict', '@v1 numbers', '-> END');
  return out.join('\n');
}

/** Authored dialogue plus whatever it does not yet cover. */
export function buildScript(story: Story, authored: Record<string, string>): Script {
  const mine = compileScript(authored);
  const generated = compileScript({ [SCAFFOLD_FILE]: scaffoldSource(story) });
  for (const [id, node] of generated.nodes) if (!mine.nodes.has(id)) mine.nodes.set(id, node);
  // A written scene sends its decisions to its own aftermath; the generated one would be an orphan.
  const targeted = new Set<string>();
  for (const n of mine.nodes.values()) {
    for (const c of n.choices) targeted.add(c.to);
    for (const op of n.ops) if (op.t === 'jump') targeted.add(op.to);
    if (n.goto) targeted.add(n.goto);
  }
  for (const id of generated.nodes.keys()) if (/^arc\..+\.after\./.test(id) && !targeted.has(id) && mine.nodes.get(id) === generated.nodes.get(id)) mine.nodes.delete(id);
  // Likewise the stand-in line for someone whose every appearance has its own written conversation.
  const residents = new Set<string>(RESIDENTS);
  const appearances = new Map<string, boolean>();
  for (const st of STAGING) for (const c of st.cast) if (c.who !== st.presenter) appearances.set(c.who, (appearances.get(c.who) ?? true) && !!c.node && mine.nodes.has(c.node));
  for (const [who, written] of appearances) if (written && !residents.has(who) && mine.nodes.get(`amb.${who}`) === generated.nodes.get(`amb.${who}`)) mine.nodes.delete(`amb.${who}`);
  return mine;
}
