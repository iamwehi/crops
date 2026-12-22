/**
 * bun run v2:play — plays every fixture run headlessly to its ending, reading everything on
 * the way, and reports dialogue coverage. Exits 1 on a dead end or below 90%.
 *   --quick   every sixth run        --missing   list the nodes no run reached
 */
import { coverage } from '../src/v2/game/coverage';
import { loadAll } from './v2-load';

const { story, script, fixtures } = loadAll();
const quick = process.argv.includes('--quick');
const runs = quick ? fixtures.runs.filter((_r, i) => i % 6 === 0) : fixtures.runs;
const t0 = performance.now();
const r = coverage(story, script, runs);
const pct = (100 * r.reached) / r.nodes;
for (const f of r.failures) console.log(`FAILED   ${f}`);
if (process.argv.includes('--missing') || pct < 90) for (const id of r.missing) console.log(`unread   ${id}`);
console.log(`\n${r.runs} runs in ${((performance.now() - t0) / 1000).toFixed(1)}s. ${r.endings} distinct endings, ${r.options} v1 options decided.`);
console.log(`Dialogue coverage: ${r.reached} of ${r.nodes} nodes (${pct.toFixed(1)}%). ${r.failures.length} runs failed.`);
process.exit(r.failures.length || pct < 90 ? 1 : 0);
