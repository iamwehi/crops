/**
 * Generates the data tables of docs/v1-inventory.md straight from v1's content
 * and engine, so the inventory cannot drift from the code.
 * Run: bun tools/v1-inventory.ts > docs/v1-inventory.generated.md
 */
import { loadStory } from '../src/content';
import { describeRequirement, requirementFlags } from '../src/engine/conditions';
import type { Effects, Requirement } from '../src/engine/types';

const story = loadStory();
const out: string[] = [];
const p = (s = '') => out.push(s);
const ORDER = ['cr', 'os', 'pr', 'se', 'prosperity', 'stability', 'fragility'] as const;
const fx = (e: Effects | undefined) => ORDER.filter((k) => e?.[k]).map((k) => `${k} ${(e![k] as number) > 0 ? '+' : ''}${e![k]}`).join(', ') || '—';
const req = (r: Requirement | undefined) => (r ? describeRequirement(r) : 'always');
const reqs = (rs: Requirement[] | undefined) => (rs?.length ? rs.map(describeRequirement).join(' AND ') : 'always');
const esc = (s: string) => s.replace(/\|/g, '\\|');

p('## 3. Dilemmas (arcs), in play order');
for (const act of story.acts) {
  p(`\n### Act ${act.number}: ${act.title} (\`${act.id}\`, axis \`${act.axis}\`)\n`);
  p(`> ${act.intro}\n`);
  act.slots.forEach((slot, i) => {
    p(`**Slot ${i + 1}**: ${slot.map((id) => `\`${id}\``).join(' else ')}${slot.length > 1 ? ' (first variant whose `requires` hold when the act begins)' : ''}\n`);
    for (const id of slot) {
      const a = story.arcById.get(id)!;
      p(`#### \`${a.id}\` · ${a.title}`);
      p(`- Characters (first presents): ${a.characters.join(', ')}`);
      p(`- Variant requires: ${reqs(a.requires)}`);
      if (a.skipIf?.length) p(`- **Skipped** (dropped from the act) if, after an earlier decision in the same act: ${reqs(a.skipIf)}`);
      p(`- Prompt: ${a.prompt}\n`);
      p('| Option | Label | Effects | Sets | Clears | Locked unless | Lock reason shown |');
      p('|---|---|---|---|---|---|---|');
      for (const o of a.options) {
        p(`| \`${o.id}\` | ${esc(o.label)} | ${fx(o.effects)} | ${(o.setsFlags ?? []).join(', ') || '—'} | ${(o.clearsFlags ?? []).join(', ') || '—'} | ${o.requires?.length ? reqs(o.requires) : '—'} | ${esc(o.requires?.map((r) => r.reason).join(' / ') ?? '—')} |`);
      }
      p('\nOutcome text per option:');
      for (const o of a.options) p(`- \`${o.id}\`: ${o.description}`);
      p();
    }
  });
}

p('## 4. Evening walks');
for (const w of story.walks) {
  p(`\n### \`${w.id}\` · ${w.title} (after \`${w.after}\`, ${w.visits} visits of ${w.places.length} places)\n`);
  p(`> ${w.intro}\n`);
  if (w.reports?.length) {
    p('Reports on the desk at the start of the walk (all whose condition holds):\n');
    p('| When | From | Text | Clue recalled at |');
    p('|---|---|---|---|');
    for (const r of w.reports) p(`| ${req(r.when)} | ${esc(r.from)} | ${esc(r.text)} | ${r.clue ? r.clue.arcs.join(', ') : '—'} |`);
    p();
  }
  for (const pl of w.places) {
    p(`**\`${pl.id}\`** · ${pl.name} · with: ${pl.characters.join(', ') || 'nobody from the cast'} · map at ${pl.at.join(', ')}\n`);
    p('| # | Plays when (first match) | Scene | Sets | Clue recalled at |');
    p('|---|---|---|---|---|');
    pl.scenes.forEach((s, i) => p(`| ${i} | ${req(s.when)} | ${esc(s.text)} | ${(s.setsFlags ?? []).join(', ') || '—'} | ${s.clue ? s.clue.arcs.join(', ') + ': “' + esc(s.clue.text) + '”' : '—'} |`));
    p();
  }
}

p('## 5. Flags\n');
const sets = new Map<string, string[]>();
const clears = new Map<string, string[]>();
const reads = new Map<string, string[]>();
const add = (m: Map<string, string[]>, f: string, who: string) => { if (!m.has(f)) m.set(f, []); if (!m.get(f)!.includes(who)) m.get(f)!.push(who); };
for (const a of story.arcs) {
  for (const r of a.requires ?? []) for (const f of requirementFlags(r)) add(reads, f, `variant ${a.id}`);
  for (const r of a.skipIf ?? []) for (const f of requirementFlags(r)) add(reads, f, `skip ${a.id}`);
  for (const o of a.options) {
    for (const f of o.setsFlags ?? []) add(sets, f, `${a.id}/${o.id}`);
    for (const f of o.clearsFlags ?? []) add(clears, f, `${a.id}/${o.id}`);
    for (const r of o.requires ?? []) for (const f of requirementFlags(r)) add(reads, f, `lock ${a.id}/${o.id}`);
  }
}
for (const w of story.walks) {
  for (const r of w.reports ?? []) for (const f of requirementFlags(r.when)) add(reads, f, `report ${w.id}`);
  for (const pl of w.places) for (const s of pl.scenes) {
    for (const f of s.setsFlags ?? []) add(sets, f, `${w.id}/${pl.id}`);
    if (s.when) for (const f of requirementFlags(s.when)) add(reads, f, `scene ${w.id}/${pl.id}`);
  }
}
for (const c of story.catastrophes) {
  for (const r of [...(c.requires ?? []), ...(c.certainIf ?? [])]) for (const f of requirementFlags(r)) add(reads, f, `catastrophe ${c.id} eligibility`);
  for (const s of c.impact.shields) for (const f of requirementFlags(s.when)) add(reads, f, `shield ${c.id}`);
  for (const s of c.impact.amplifiers) for (const f of requirementFlags(s.when)) add(reads, f, `amplifier ${c.id}`);
}
for (const s of story.successors) for (const pe of s.people) {
  if (pe.when) for (const f of requirementFlags(pe.when)) add(reads, f, `successor person ${s.id}`);
  for (const f of pe.setsFlags ?? []) add(sets, f, `successor ${s.id} · ${pe.name}`);
}
for (const e of story.epilogues) if (e.when) for (const f of requirementFlags(e.when)) add(reads, f, `epilogue ${e.character}`);
for (const ch of story.characters) for (const s of ch.status) if (s.when) for (const f of requirementFlags(s.when)) add(reads, f, `status ${ch.id}`);
for (const kind of ['tool', 'safeguard', 'story'] as const) {
  p(`\n### ${kind === 'tool' ? 'Tools of control' : kind === 'safeguard' ? 'Safeguards' : 'Story facts'} (\`kind: ${kind}\`)\n`);
  p(`| Flag | Label | Set by | Cleared by | Read by |${kind === 'story' ? '' : ' Legacy line (walkaway screen) |'}`);
  p(`|---|---|---|---|---|${kind === 'story' ? '' : '---|'}`);
  for (const [f, d] of Object.entries(story.flags)) {
    if (d.kind !== kind) continue;
    p(`| \`${f}\` | ${d.label} | ${(sets.get(f) ?? ['never']).join('; ')} | ${(clears.get(f) ?? ['—']).join('; ')} | ${(reads.get(f) ?? ['nothing (only counted / listed)']).join('; ')} |${kind === 'story' ? '' : ' ' + esc(d.legacy ?? '') + ' |'}`);
  }
}

p('\n## 6. Characters\n');
for (const ch of story.characters) {
  p(`### \`${ch.id}\` · ${ch.name}, ${ch.role}`);
  p(`- Bio: ${ch.bio}`);
  p(`- Arcs: ${story.arcs.filter((a) => a.characters.includes(ch.id)).map((a) => a.id).join(', ')}`);
  p(`- Walk places: ${story.walks.flatMap((w) => w.places.filter((x) => x.characters.includes(ch.id)).map((x) => `${w.id}/${x.id}`)).join(', ')}`);
  p('- Status line (first match wins):');
  ch.status.forEach((s, i) => p(`  ${i}. ${req(s.when)} → “${s.text}”`));
  p('- Epilogue (first match wins; index is position in epilogues.json):');
  story.epilogues.forEach((e, i) => { if (e.character === ch.id) p(`  - #${i} ${e.successor ? `successor ∈ {${e.successor.join(', ')}}` : 'any successor'}${e.when ? ' AND ' + req(e.when) : ''} → “${e.text}”`); });
  p();
}

p('## 7. Successors (person = first match)\n');
for (const s of story.successors) {
  p(`### \`${s.id}\` · ${s.title}${s.axis ? ` (tyrant of \`${s.axis}\`)` : ''}`);
  p(`> ${s.summary}\n`);
  for (const pe of s.people) p(`- ${req(pe.when)} → **${pe.name}**${pe.setsFlags?.length ? ` (sets ${pe.setsFlags.join(', ')} for everything after the death)` : ''}: ${pe.text}`);
  p();
}

p('## 8. Catastrophes\n');
for (const c of story.catastrophes) {
  p(`### \`${c.id}\` · ${c.title} (${c.category})`);
  p(`- Eligible when: ${reqs(c.requires)} · weight ${c.weight ?? 1} · certain when: ${c.certainIf?.length ? reqs(c.certainIf) : 'never'}`);
  p(`- Full blow: ${fx(c.impact.base)}`);
  p(`- Prompt: ${c.prompt}\n`);
  p('| Kind | When | Label | Strength | Extra effects | Text |');
  p('|---|---|---|---|---|---|');
  for (const s of c.impact.shields) p(`| shield | ${req(s.when)} | ${s.label} | −${s.strength} | ${fx(s.effects)} | ${esc(s.text)} |`);
  for (const s of c.impact.amplifiers) p(`| amplifier | ${req(s.when)} | ${s.label} | +${s.strength} | ${fx(s.effects)} | ${esc(s.text)} |`);
  p();
}
console.log(out.join('\n'));
