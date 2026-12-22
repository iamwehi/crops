/** bun run v2:lint — checks every dialogue file, the staging table and the plates against each other and against v1. */
import { lint } from '../src/v2/game/lint';
import { loadAll } from './v2-load';

const { story, script, plates, props } = loadAll();
const r = lint(story, script, plates, props);
for (const w of r.warnings) console.log(`warning  ${w}`);
for (const e of r.errors) console.log(`ERROR    ${e}`);
console.log(`\n${r.nodes} nodes: ${r.authored} written, ${r.scaffold.length} still generated from v1's text.`);
if (r.consent.length) console.log(`By consent (each behind a check anyone can make certain): ${r.consent.join(', ')}.`);
if (process.argv.includes('--scaffold')) console.log(r.scaffold.join('\n'));
console.log(`${r.errors.length} errors, ${r.warnings.length} warnings.`);
process.exit(r.errors.length ? 1 : 0);
