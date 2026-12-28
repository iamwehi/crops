/** How much room each piece of writing has on the narrowest screen, 480 by 270. For the test, and for whoever translates. */
import type { Story } from '../../engine/story';
import { VERDICTS } from '../../engine/walkaway';
import { CAST } from '../../v2/content/cast';
import { LOCATIONS, LOC_IDS, SEASONS, STAGING, STAGING_BY_ARC } from '../../v2/content/stage';
import { DOCTRINES } from '../../v2/game/doctrines';
import { ATTR_INFO, VOICES } from '../../v2/game/skills';
import { OVERLAYS } from '../../v2/game/world';
import { PLACES } from '../art/citymap';
import { LINE, measure, wrap } from '../engine/font';
import { BASE_W } from '../engine/screen';
import { BOONS, SPIRIT_INFO } from '../night/muster';
import { OUTCOME, VERDICT } from '../scenes/ending';
import { CARDS } from '../scenes/gallery';
import { HELP_LINE, KEYS_LINE, bestLine, placeLine } from '../scenes/lines';
import { ROWS, TEXT_W } from '../scenes/people';
import { TELLS, visitsLine } from '../scenes/phases';
import { LEADS, stepLine } from '../story/script';
import { list, sentences } from './index';

/** What does not fit, each with by how much. Empty when all is well. */
export function tooLong(story: Story): string[] {
  const out: string[] = [];
  const one = (max: number, ...texts: string[]): void => texts.forEach((t) => { const w = measure(t); if (w > max) out.push(`${w} of ${max} px: ${t}`); });
  const lines = (n: number, w: number, ...texts: string[]): void => texts.forEach((t) => { const k = wrap(t, w).length; if (k > n) out.push(`${k} of ${n} lines (${w} px each): ${t}`); });
  // Title
  one(430, 'By day you rule. By night it comes up to see you.');
  one(116, 'How it ended', 'Continue', 'A new rule', 'The endless night', 'Endings', 'Sound: on', 'Sound: off');
  if (14 + measure(bestLine(99999)) + 20 + measure(KEYS_LINE) + 8 > BASE_W) out.push(`together over ${BASE_W - 42} px: ${bestLine(99999)} + ${KEYS_LINE}`);
  one(176, 'Settings', 'Music: on', 'Music: off', 'Go on');
  one(176, 'Full screen: on', 'Full screen: off');
  one(100, 'Settings');
  // Traits
  one(232, 'Pick your two best traits', 'What will you carry?', 'Endings: 6 of 6', 'What became of them', 'The walkaway test', ...story.catastrophes.map((c) => c.title));
  one(470, 'They start at 3, the other two at 1. Lose a night, and one of them can slip.');
  one(170, 'Take the seal', 'Pick 2 more', 'Go out');
  one(74, 'Back');
  one(195, 'Replaces your kept reign.');
  one(49, ...Object.values(ATTR_INFO).map((a) => a.name));
  one(100, 'By day', 'By night', 'PICKED', 'Pick', 'Win people over', 'Longer reach', 'Know machines', 'Bigger light', 'Read people', 'More dashes', 'Spot the danger', 'More hearts');
  // The things to carry, and what is left on the paving
  one(470, 'Won in the main story. 3 pockets.', 'Win nights in the main story to find things.', 'Your pockets are full. Take something out first.', 'Win nights in the main story.', 'Nothing in your pockets.', 'Not found yet', ...BOONS.map((b) => `${b.text} (carried)`));
  const names = BOONS.map((b) => measure(b.name)).sort((a, b) => b - a);
  if (names[0]! + names[1]! + names[2]! + 2 * measure(', ') + 8 > BASE_W) out.push(`the three longest names of things together: over ${BASE_W} px`);
  one(340, 'Something was left on the paving. Take one.', ...BOONS.flatMap((b) => [b.name, b.text]));
  // Endings seen
  one(95, ...CARDS.map((c) => c.name));
  const heirs = story.successors.flatMap((s) => s.people.map((p) => ({ name: p.name, title: s.title })));
  one(470, ...CARDS.map((c) => c.hint), 'Not seen yet', ...heirs.flatMap((h) => ['passed', 'shaken', 'failed'].map((v) => `${h.name} had your chair. Test ${v}.`)));
  // The street
  for (const id of LOC_IDS) if (20 + measure(placeLine('Day 12', LOCATIONS[id].name)) + measure(HELP_LINE) + 12 > BASE_W || 20 + measure(placeLine('Evening', LOCATIONS[id].name)) + measure(HELP_LINE) + 12 > BASE_W) out.push(`together over ${BASE_W - 32} px: ${placeLine('Day 12', LOCATIONS[id].name)} + ${HELP_LINE}`);
  // On a touch screen that corner has the voice in it, not the keys.
  for (const id of LOC_IDS) for (const day of ['Day 12', 'Evening']) if (20 + measure(placeLine(day, LOCATIONS[id].name)) + measure('A voice can be raised') + 12 > BASE_W) out.push(`together over ${BASE_W - 32} px: ${placeLine(day, LOCATIONS[id].name)} + A voice can be raised`);
  one(464, 'Visits left tonight: 2  (map)', 'No visits left. Open the map to go home.', ...Object.values(TELLS), visitsLine(0), visitsLine(2));
  for (const st of STAGING) for (const kind of ['first', 'hear', 'decide'] as const) {
    const at = kind === 'hear' ? (LEADS[st.arc] ?? []).filter((l) => l.who !== 'dunya' || st.arc !== 'camera-grid') : [{ who: st.presenter, loc: st.loc }];
    for (const here of LOC_IDS) one(464, stepLine({ kind, at }, here));
  }
  one(230, 'Go into the night', 'Go into the evening', 'A voice can be raised');
  one(400, 'The way to the rest of the city', 'M: where else tonight, or home', 'Map: where else tonight, or home', 'Journal updated', 'A point to spend on a voice', "Taken: The students' proposal", ...DOCTRINES.map((d) => `A thought: ${d.name}`), ...OVERLAYS.map((o) => o.label), ...Object.values(LOCATIONS).flatMap((l) => l.hotspots.map((h) => h.label)));
  one(100, ...Object.values(PLACES).map((p) => p.name));
  // Cards between days
  one(156, 'Day 12', 'Evening', 'The night won', ...Object.values(ATTR_INFO).map((a) => `You lost some ${a.name}`));
  one(470, ...story.arcs.map((a) => `${SEASONS[STAGING_BY_ARC.get(a.id)?.season ?? 1]} · ${a.title}`), ...story.walks.map((w) => w.title), ...Object.values(ATTR_INFO).map((a) => `${a.name} 3 to 2. The city wakes darker.`));
  one(150, 'The day is done');
  lines(4, 286, 'The decree is signed. Next is the night: a fight to keep your lamp burning. Ready?', 'The season is over. Next is a quiet evening: two visits in the city. The night and its fight come after it.');
  one(274, 'Not yet, stay a while');
  // The map
  one(196, ...Object.values(LOCATIONS).map((l) => l.name));
  lines(2, 204, 'The evening ends here.', 'You are here.', ...STAGING.flatMap((st) => { const who = CAST[st.presenter]!.name; const both = list((LEADS[st.arc] ?? []).map((l) => CAST[l.who]!.name)); return [`Start with ${who}.`, `Hear ${both}.`, `Decide with ${who}.`, `${who} is waiting for your decree.`]; }));
  // Talk
  one(400, 'This cannot be taken back. Once more to seal it.');
  one(330, 'Signed and sealed', 'What came of it', ...Object.values(CAST).map((c) => c.name));
  lines(2, 400, ...story.arcs.flatMap((a) => a.options.map((o) => o.label)));
  // Journal
  one(65, 'Matters', 'People', 'Voices', 'Doctrines', 'Nights', 'Menu');
  lines(5, 392, ...story.arcs.map((a) => a.prompt), ...DOCTRINES.flatMap((d) => [d.thought, d.held]), ...Object.values(VOICES).map((v) => v.gives), ...Object.values(ATTR_INFO).map((a) => a.blurb), 'A night given up darkens the city and takes a point of a trait. A night kept brings back the light.');
  // Night
  one(196, 'The endless night', 'The night before the last', 'The last night', 'The thirteenth night', 'The seventh night', 'The eleventh night');
  lines(4, 372, 'No decree, no morning. Only the lamp, and how long you can keep it.', 'The seal changed hands this evening. Nobody told you that things come up out of the paving to look at whoever holds it. The night watch left a lamp in the square, and did not stay.',
    'The chair is not outside your door. It has gone down ahead of you, and it is waiting by the lamp. The last ruler never got out of it. You take the seal, and go down.',
    ...Object.values(SPIRIT_INFO).map((s) => `${s.sign} You take the seal, because it is the heaviest thing in the house, and go down to the lamp. If you fall tonight, you stay down.`));
  one(344, ...Object.values(SPIRIT_INFO).map((s) => s.hint));
  one(392, 'WASD move · J or click strike · Space dash · Q light, when full', 'Keep the lamp burning until the street is quiet.', 'Enter to go out');
  one(392, 'Drag to move · buttons: strike, dash, light when full', 'Tap to go out');
  one(110, 'light ready');
  one(60, 'lamp', 'light');
  one(110, 'light ready: Q');
  one(280, 'Wave 60  Laid to rest 999', 'The Empty Chair does not die');
  one(170, 'The street is quiet', 'The lamp is out', 'You are down');
  lines(2, 316, 'If you give up, what came up keeps the street. The city wakes darker, and a trait goes with it.', '999 laid to rest, in 60 waves.');
  one(300, 'Go in', 'Light the lamp again', 'Back to the title', 'Try again', 'Give up the night', 'Costs nothing.', 'A darker city, and one random trait goes down.');
  one(78, 'YOU DIED');
  // After
  one(470, 'Years later', 'You are gone. Can the city stand without you?', 'Nothing held it, and nothing helped it.', 'The wrong person sat down in your chair.', ...Object.values(VERDICT).map((v) => v.line), ...Object.values(OUTCOME).flatMap((o) => Object.values(o)), ...heirs.flatMap((h) => [`${h.name} rules the city.`, `In your chair: ${h.name}, ${h.title}`]));
  one(225, ...story.catastrophes.flatMap((c) => [...c.impact.shields, ...c.impact.amplifiers].map((f) => f.label.replace(/ [+-]\d or (more|less)$/, ''))));
  one(53, ...Object.values(VERDICT).map((v) => v.word));
  one(250, 'The blow: 200%');
  one(290, ...heirs.map((h) => `In your chair: ${h.name}`));
  one(190, ...Object.values(VERDICTS).map((v) => v.title));
  one(176, 'Watch the ending', 'Face the last night again');
  const most = (l: string[]): number => Math.max(...l.map((t) => wrap(t, 364).length));
  const total = most(Object.values(VERDICTS).map((v) => v.text)) + most(story.successors.flatMap((s) => s.people.flatMap((p) => story.catastrophes.map((c) => `After you, unelected: ${p.name} (${s.title}). Years later: ${c.title}.`)))) + most(story.successors.map((s) => s.summary)) + 1;
  if (total * LINE + 24 > 128) out.push(`${total} of 8 lines (364 px each) for the last page: verdict, who came after, what they were`);
  const bank = " It was Brandt's people who came down the wire every night at three, looking for money for weapons. They went away with nothing.";
  lines(ROWS + 1, TEXT_W, ...story.successors.flatMap((s) => s.people.map((p) => p.text)), ...story.epilogues.filter((e) => e.character !== 'ruth' || /Brandt's people/.test(e.text)).map((e) => e.text));
  for (const e of story.epilogues) if (e.character === 'ruth' && !/Brandt's people/.test(e.text)) { const k = wrap(bankText(e.text, bank), TEXT_W).length; if (k > ROWS + 1) out.push(`${k} of ${ROWS + 1} lines (${TEXT_W} px each), with the two sentences on Brandt's people after it: ${e.text}`); }
  return out;
}
const bankText = (text: string, bank: string): string => sentences(text, ...bank.trim().split(/(?<=weapons\.) /));
