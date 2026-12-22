/** Loads v2's content from disk for the command-line tools (the game itself uses Vite's globs). */
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { loadStory } from '../src/content';
import type { PlateData } from '../src/v2/content/plates';
import { LOC_IDS, type LocId } from '../src/v2/content/stage';
import { buildScript } from '../src/v2/game/scaffold';

const root = join(import.meta.dir, '..', 'src', 'v2');

export function loadAll() {
  const dir = join(root, 'content', 'dialogue');
  const authored = Object.fromEntries(
    readdirSync(dir)
      .filter((f) => f.endsWith('.dlg'))
      .map((f) => [f, readFileSync(join(dir, f), 'utf8')]),
  );
  const story = loadStory();
  const script = buildScript(story, authored);
  const plates = Object.fromEntries(LOC_IDS.map((id) => [id, JSON.parse(readFileSync(join(root, 'content', 'plates', `${id}.json`), 'utf8')) as PlateData])) as Record<LocId, PlateData>;
  const fixtures = JSON.parse(readFileSync(join(root, 'game', 'fixtures.json'), 'utf8')) as { runs: Array<{ seed: number; choices: string }> };
  const props = readdirSync(join(root, 'assets', 'props')).filter((f) => f.endsWith('.webp')).map((f) => f.slice(0, -5));
  return { story, script, plates, fixtures, authored, props };
}
