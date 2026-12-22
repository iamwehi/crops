/**
 * Exhaustive enumeration of v1: every distinct final state, and which
 * successors, persons, catastrophes, verdicts and epilogue lines are reachable.
 * Run: bun tools/v1-enumerate.ts   (writes docs/v1-enumeration.json)
 */
import { writeFileSync } from 'node:fs';
import { loadStory } from '../src/content';
import { meets, meetsAll } from '../src/engine/conditions';
import { resolveImpact } from '../src/engine/catastrophe';
import { createRoot, getOrCreateChild, nodeChoices } from '../src/engine/tree';
import type { GameState, TreeNode } from '../src/engine/types';
import { selectSuccessor, toolsOf, verdictFor } from '../src/engine/walkaway';

const story = loadStory();
const key = (s: GameState) => [s.cr, s.os, s.pr, s.se, s.prosperity, s.stability, s.fragility, s.flags.join(',')].join('|');

// Memoised DFS over (position, state): final states with one example path each.
const finals = new Map<string, { state: GameState; path: string[] }>();
const seen = new Set<string>();
const arcSeen = new Map<string, number>();
const optSeen = new Map<string, { open: number; locked: number }>();
const sceneSeen = new Map<string, Set<number>>();
const reportSeen = new Map<string, number>();
let leaves = 0;

function visit(node: TreeNode, path: string[]): void {
  const posKey = `${node.act}/${node.slot}/${node.actArcs.join(',')}/${node.walk ? node.walk.id + ':' + [...node.walk.visited].sort().join('+') : ''}/${key(node.state)}`;
  if (seen.has(posKey)) return;
  seen.add(posKey);
  if (node.walk) {
    const walk = story.walkById.get(node.walk.id)!;
    if (node.walk.visited.length === 0) for (const r of walk.reports ?? []) if (meetsAll(node.state, [r.when])) reportSeen.set(`${walk.id}/${r.from}`, (reportSeen.get(`${walk.id}/${r.from}`) ?? 0) + 1);
    for (const p of walk.places) {
      const i = p.scenes.findIndex((s) => !s.when || meets(node.state, s.when));
      const k = `${walk.id}/${p.id}`;
      if (!sceneSeen.has(k)) sceneSeen.set(k, new Set());
      sceneSeen.get(k)!.add(i);
    }
  } else {
    arcSeen.set(node.arcId, (arcSeen.get(node.arcId) ?? 0) + 1);
    const arc = story.arcById.get(node.arcId)!;
    for (const o of arc.options) {
      const k = `${arc.id}/${o.id}`;
      const e = optSeen.get(k) ?? { open: 0, locked: 0 };
      if (meetsAll(node.state, o.requires)) e.open++;
      else e.locked++;
      optSeen.set(k, e);
    }
  }
  for (const id of nodeChoices(node, story)) {
    const child = getOrCreateChild(node, id, story);
    if (!child) {
      leaves++;
      const arc = story.arcById.get(node.arcId)!;
      const o = arc.options.find((x) => x.id === id)!;
      // applyOption inline via a throwaway: reuse engine
      const { applyOption } = require('../src/engine/state');
      const st: GameState = applyOption(node.state, o);
      if (!finals.has(key(st))) finals.set(key(st), { state: st, path: [...path, id] });
    } else {
      visit(child, [...path, id]);
      node.children.delete(id);
    }
  }
}
visit(createRoot(story), []);

const succ = new Map<string, { n: number; path: string[] }>();
const combos = new Map<string, { n: number; path: string[]; seedHint: string }>();
const epi = new Map<string, number>();
const ranges: Record<string, [number, number]> = {};
const flagSeen = new Map<string, number>();
const mult: Record<string, [number, number]> = {};
let stewardPunished = 0;
const oddities: Record<string, string[]> = {};
for (const { state, path } of finals.values()) {
  for (const k of ['cr', 'os', 'pr', 'se', 'prosperity', 'stability', 'fragility'] as const) {
    const r = (ranges[k] ??= [Infinity, -Infinity]);
    r[0] = Math.min(r[0], state[k]);
    r[1] = Math.max(r[1], state[k]);
  }
  for (const f of state.flags) flagSeen.set(f, (flagSeen.get(f) ?? 0) + 1);
  const sid = selectSuccessor(state, story);
  const s = story.successorById.get(sid)!;
  const person = s.people.find((p) => !p.when || meets(state, p.when))!;
  const sk = `${sid} / ${person.name}`;
  if (!succ.has(sk)) succ.set(sk, { n: 0, path });
  succ.get(sk)!.n++;
  if (sid === 'steward' && person.name === 'Teo' && state.flags.includes('teo_punished')) { stewardPunished++; (oddities['steward Teo but teo_punished'] ??= []).length < 1 && oddities['steward Teo but teo_punished'].push(path.join(' ')); }
  if (sid === 'steward' && person.name === 'Teo' && state.flags.includes('teo_betrayed')) (oddities['steward Teo but teo_betrayed'] ??= []).length < 1 && oddities['steward Teo but teo_betrayed'].push(path.join(' '));
  if (person.name === 'Councillor Brandt' && state.flags.includes('brandt_deal')) (oddities['Brandt successor with deal'] ??= []).length < 1 && oddities['Brandt successor with deal'].push(path.join(' '));
  if (toolsOf(state, story).length && sid === 'steward') (oddities['steward with tools'] ??= []).length < 1 && oddities['steward with tools'].push(path.join(' ') + ' :: ' + toolsOf(state, story).join(','));
  const ruled: GameState = person.setsFlags?.length ? { ...state, flags: [...new Set([...state.flags, ...person.setsFlags])].sort() } : state;
  const eligible = story.catastrophes.filter((c) => meetsAll(ruled, c.requires));
  const certain = eligible.find((c) => c.certainIf?.length && meetsAll(ruled, c.certainIf));
  for (const c of certain ? [certain] : eligible) {
    const imp = resolveImpact(ruled, c);
    const v = verdictFor(sid, imp);
    const ck = `${v} | ${sk} | ${c.id}`;
    if (!combos.has(ck)) combos.set(ck, { n: 0, path, seedHint: certain ? 'certain' : 'draw' });
    combos.get(ck)!.n++;
    const m = (mult[c.id] ??= [Infinity, -Infinity]);
    m[0] = Math.min(m[0], imp.multiplier);
    m[1] = Math.max(m[1], imp.multiplier);
  }
  for (const ch of story.characters) {
    const i = story.epilogues.findIndex((x) => x.character === ch.id && (!x.successor || x.successor.includes(sid)) && (!x.when || meets(state, x.when)));
    epi.set(`${ch.id}#${i}`, (epi.get(`${ch.id}#${i}`) ?? 0) + 1);
  }
}
const unreachedEpilogues = story.epilogues.map((e, i) => ({ i, e })).filter(({ i, e }) => !epi.has(`${e.character}#${i}`)).map(({ i, e }) => `${e.character}#${i}: ${e.text.slice(0, 70)}`);
const unreachedScenes: string[] = [];
for (const w of story.walks) for (const p of w.places) p.scenes.forEach((s, i) => { if (!sceneSeen.get(`${w.id}/${p.id}`)?.has(i)) unreachedScenes.push(`${w.id}/${p.id}#${i}: ${s.text.slice(0, 60)}`); });
const unreachedStatus: string[] = [];
for (const ch of story.characters) ch.status.forEach((line, i) => {
  // reachable at end only (approximation)
  let hit = false;
  for (const { state } of finals.values()) { if (ch.status.findIndex((s) => !s.when || meets(state, s.when)) === i) { hit = true; break; } }
  if (!hit) unreachedStatus.push(`${ch.id}#${i}: ${line.text} (never the FINAL status; may show mid-run)`);
});
const out = {
  leaves_memoised: leaves,
  distinctFinalStates: finals.size,
  ranges,
  successors: Object.fromEntries([...succ].sort().map(([k, v]) => [k, { finalStates: v.n, example: v.path.join(' ') }])),
  verdictSuccessorCatastrophe: Object.fromEntries([...combos].sort().map(([k, v]) => [k, { finalStates: v.n, example: v.path.join(' ') }])),
  multiplierRange: mult,
  flagsNeverSetAtEnd: Object.keys(story.flags).filter((f) => !flagSeen.has(f)),
  arcsReached: Object.fromEntries(arcSeen),
  optionsNeverOpen: [...optSeen].filter(([, v]) => v.open === 0).map(([k]) => k),
  optionLocks: Object.fromEntries([...optSeen].filter(([, v]) => v.locked > 0)),
  reportsReached: Object.fromEntries(reportSeen),
  unreachedEpilogues,
  unreachedScenes,
  unreachedStatus,
  oddities,
};
writeFileSync('docs/v1-enumeration.json', JSON.stringify(out, null, 1));
console.log(JSON.stringify({ ...out, verdictSuccessorCatastrophe: Object.keys(out.verdictSuccessorCatastrophe).length + ' combos', optionLocks: out.optionLocks }, null, 1));
