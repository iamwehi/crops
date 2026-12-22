/**
 * Picks the runs the parity test and the auto-player replay: a small set of (seed, choices)
 * that between them reach every reachable v1 ending combination, successor person, death,
 * epilogue line, arc option, walk scene, report and character status line.
 *
 *   bun tools/v2-fixtures.ts        writes src/v2/game/fixtures.json
 */
import { writeFileSync } from 'node:fs';
import { loadStory } from '../src/content';
import { characterStatus, sceneAt } from '../src/engine/story';
import { playChoices, samplePaths, type Run } from '../src/engine/tree';
import enumeration from '../docs/v1-enumeration.json';

const story = loadStory();

/** Everything a run shows of v1, as a set of keys. */
function shows(run: Run): Set<string> {
  const keys = new Set<string>();
  const w = run.walkaway;
  if (!w) throw new Error('unfinished run');
  keys.add(`combo:${w.verdict}|${w.successor.id}/${w.successorName}|${w.catastrophe.id}`);
  keys.add(`person:${w.successor.id}/${w.successorName}`);
  keys.add(`death:${w.death}`);
  keys.add(`certain:${w.catastrophe.id}:${w.certain}`);
  for (const e of w.epilogues) keys.add(`epilogue:${e.character.id}:${e.text}`);
  for (const f of [...w.impact.held, ...w.impact.turned]) keys.add(`factor:${w.catastrophe.id}:${f.label}`);
  for (const s of run.steps) {
    keys.add(`option:${s.arc.id}/${s.option.id}`);
    for (const c of story.characters) keys.add(`status:${c.id}:${characterStatus(c, s.node.state)}`);
  }
  for (const v of run.visits) keys.add(`scene:${v.walk.id}/${v.place.id}:${v.walk.places.find((p) => p.id === v.place.id)?.scenes.indexOf(sceneAt(v.place, v.node.state))}`);
  for (const r of run.reports) keys.add(`report:${r.walk.id}:${r.report.from}`);
  return keys;
}

interface Candidate {
  seed: number;
  choices: string[];
  keys: Set<string>;
}
const candidates: Candidate[] = [];
const choicesOf = (run: Run): string[] => {
  const ids: string[] = [];
  for (let n = run.root; n.chosenOptionId; ) {
    ids.push(n.chosenOptionId);
    const next = n.children.get(n.chosenOptionId);
    if (!next) break;
    n = next;
  }
  return ids;
};

// The enumeration's example path for every reachable (verdict, successor, catastrophe), with a seed that draws that catastrophe.
const combos = (enumeration as unknown as { verdictSuccessorCatastrophe: Record<string, { example: string }> }).verdictSuccessorCatastrophe;
for (const [key, { example }] of Object.entries(combos)) {
  const want = `combo:${key.replace(' | ', '|').replace(' | ', '|').replace(' / ', '/')}`;
  const choices = example.split(' ');
  let found = false;
  for (let seed = 1; seed <= 4000 && !found; seed++) {
    const run = playChoices(seed, story, choices);
    const keys = shows(run);
    if (keys.has(want)) {
      candidates.push({ seed, choices, keys });
      found = true;
    }
  }
  if (!found) throw new Error(`No seed reaches ${key}`);
}
const mustHave = candidates.length;

// Random runs to cover the rest.
for (const run of samplePaths(20261203, story, 40000)) candidates.push({ seed: run.seed, choices: choicesOf(run), keys: shows(run) });

const all = new Set<string>();
for (const c of candidates) for (const k of c.keys) all.add(k);
const covered = new Set<string>();
const picked: Candidate[] = [];
candidates.slice(0, mustHave).forEach((c) => {
  picked.push(c);
  for (const k of c.keys) covered.add(k);
});
const rest = candidates.slice(mustHave);
while (covered.size < all.size) {
  let best: Candidate | null = null;
  let gain = 0;
  for (const c of rest) {
    let g = 0;
    for (const k of c.keys) if (!covered.has(k)) g++;
    if (g > gain) {
      gain = g;
      best = c;
    }
  }
  if (!best) break;
  picked.push(best);
  for (const k of best.keys) covered.add(k);
}

const count = (prefix: string): number => [...all].filter((k) => k.startsWith(prefix)).length;
const summary = {
  runs: picked.length,
  combos: count('combo:'),
  persons: count('person:'),
  deaths: count('death:'),
  epilogueLines: count('epilogue:'),
  options: count('option:'),
  scenes: count('scene:'),
  reports: count('report:'),
  statusLines: count('status:'),
  factors: count('factor:'),
};
writeFileSync(new URL('../src/v2/game/fixtures.json', import.meta.url), JSON.stringify({ summary, runs: picked.map((c) => ({ seed: c.seed, choices: c.choices.join(' ') })) }, null, 1));
console.log(summary);
