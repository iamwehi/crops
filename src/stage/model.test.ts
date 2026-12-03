import { describe, expect, it } from 'vitest';
import { loadStory } from '../content';
import { playChoices, samplePaths, startRun } from '../engine/tree';
import { CATASTROPHE_FX, PRESENCE_FLAGS, stageView } from './model';

const story = loadStory();
const CROPS_PATH = ['release', 'open-payments', 'sign', 'elections', 'audit', 'publish', 'comment', 'talk', 'sensors', 'trial', 'simplify', 'ask'];
const CONTROL_PATH = ['detain', 'back-ruth', 'question', 'rigged', 'certificate', 'deport', 'pass', 'messages', 'build', 'punish', 'grant', 'arrest'];

describe('stage view', () => {
  it('every catastrophe has a look', () => {
    for (const c of story.catastrophes) expect(CATASTROPHE_FX[c.id], c.id).toBeDefined();
  });

  it('presence flags exist in flags.json and name real characters', () => {
    for (const [id, rules] of Object.entries(PRESENCE_FLAGS)) {
      expect(story.characterById.has(id), id).toBe(true);
      for (const [flag] of rules) expect(story.flags[flag], flag).toBeDefined();
    }
  });

  it('time of day advances with every decision, and the walkaway is at night', () => {
    const times = CROPS_PATH.map((_, i) => stageView(playChoices(1, story, CROPS_PATH.slice(0, i))).timeOfDay);
    for (let i = 1; i < times.length; i++) expect(times[i]).toBeGreaterThan(times[i - 1] as number);
    const done = stageView(playChoices(1, story, CROPS_PATH));
    expect(done.finished).toBe(true);
    expect(done.timeOfDay).toBeGreaterThan(times[times.length - 1] as number);
  });

  it('keeps fragility hidden until the end', () => {
    for (const run of samplePaths(3, story, 50)) {
      expect(stageView(run).fragility).toBeGreaterThanOrEqual(0);
      run.current = run.root; // pretend unfinished
      run.walkaway = null;
      expect(stageView(run).fragility).toBe(0);
    }
  });

  it('spotlights the people in the current arc', () => {
    const v = stageView(startRun(1, story));
    const arc = story.arcById.get(story.acts[0]?.slots[0]?.[0] ?? '');
    expect(v.characters.filter((c) => c.involved).map((c) => c.id).sort()).toEqual([...(arc?.characters ?? [])].sort());
  });

  it('a control run holds more tools than a CROPS run, and shows the consequences', () => {
    const crops = stageView(playChoices(1, story, CROPS_PATH));
    const control = stageView(playChoices(1, story, CONTROL_PATH));
    expect(control.control).toBeGreaterThan(crops.control);
    expect(control.crops).toBeLessThan(crops.crops);
    expect(control.characters.find((c) => c.id === 'noor')?.presence).toBe('gone');
    expect(crops.characters.every((c) => c.presence === 'here')).toBe(true);
    expect(control.catastrophe).not.toBeNull();
    expect(control.description.length).toBeGreaterThan(0);
  });

  it('every value is in range', () => {
    for (const run of samplePaths(7, story, 200)) {
      const v = stageView(run);
      for (const k of ['timeOfDay', 'prosperity', 'stability', 'control', 'fragility'] as const) {
        expect(v[k]).toBeGreaterThanOrEqual(0);
        expect(v[k]).toBeLessThanOrEqual(1);
      }
      expect(Math.abs(v.crops)).toBeLessThanOrEqual(1);
      if (v.catastrophe) expect(v.catastrophe.intensity).toBeLessThanOrEqual(1);
    }
  });
});
