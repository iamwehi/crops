/**
 * Coverage: play many whole games with the auto-player, reading everything, and report which
 * dialogue nodes no run ever reached.
 */
import type { Story } from '../../engine/story';
import { AutoPlayer } from './autoplay';
import { Game, type ForceChecks } from './game';
import type { Script } from './script';

export interface CoverageRun {
  seed: number;
  choices: string;
}

export interface CoverageReport {
  runs: number;
  nodes: number;
  reached: number;
  missing: string[];
  /** Runs that did not reach an ending, with the reason. */
  failures: string[];
  /** v1 options decided and endings reached, for the summary line. */
  options: number;
  endings: number;
}

export function coverage(story: Story, script: Script, runs: readonly CoverageRun[], explore = true): CoverageReport {
  const seen = new Set<string>();
  const failures: string[] = [];
  const options = new Set<string>();
  const endings = new Set<string>();
  runs.forEach((r, i) => {
    const game = Game.fresh(story, script, r.seed);
    const mode: ForceChecks = i % 2 ? 'fail-first' : 'pass';
    game.forceChecks = mode;
    try {
      new AutoPlayer(game, { explore, reverse: (i >> 1) % 2 === 1, spin: i % 6 === 4 ? 1 : undefined }).play(r.choices.split(' '));
      if (!game.finished) throw new Error('did not reach the walkaway');
      const w = game.run.walkaway;
      if (w) endings.add(`${w.successor.id}/${w.catastrophe.id}/${w.verdict}`);
    } catch (e) {
      failures.push(`run ${i} (seed ${r.seed}, checks ${mode}): ${(e as Error).message}`);
    }
    for (const id of Object.keys(game.s.seen)) seen.add(id);
    for (const d of game.s.decided) options.add(`${d.arc}/${d.option}`);
  });
  const missing = [...script.nodes.keys()].filter((id) => !seen.has(id)).sort();
  return { runs: runs.length, nodes: script.nodes.size, reached: script.nodes.size - missing.length, missing, failures, options: options.size, endings: endings.size };
}
