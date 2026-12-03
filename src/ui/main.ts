import { loadStory } from '../content';
import { parseSeed } from '../engine/rng';
import { choose, finalState, isFinished, plannedLength, startRun, type Run } from '../engine/tree';
import type { GameState } from '../engine/types';
import { stageView } from '../stage/model';
import type { StageHandle } from '../stage/stage';
import { renderAct, renderActStrip, renderWalkaway } from './actView';
import { renderAssetChecklist } from './assetsView';
import { renderCast } from './castView';
import { renderDesigner } from './designerView';
import { el } from './dom';
import { renderInstitutionList } from './institutionsView';
import { renderRadar } from './radarChart';
import { renderTimeline, type Series, type TimelineOptions } from './timelineChart';
import { hideTooltip } from './tooltip';
import { renderTree } from './treeView';
import { renderWalk } from './walkView';
import './style.css';

const story = loadStory();
/** x axis: 0 = start, 1..12 = after each decision, 13 = after the walkaway catastrophe. */
const MAX_STEP = plannedLength(story) + 1;

const CROPS_SERIES: Series[] = [
  { key: 'cr', label: 'Censorship resistance', short: 'CR', colorVar: '--series-1' },
  { key: 'os', label: 'Open source', short: 'OS', colorVar: '--series-2' },
  { key: 'pr', label: 'Privacy', short: 'PR', colorVar: '--series-3' },
  { key: 'se', label: 'Security', short: 'SE', colorVar: '--series-4' },
];
const STAT_SERIES: Series[] = [
  { key: 'prosperity', label: 'Prosperity', colorVar: '--series-7' },
  { key: 'stability', label: 'Stability', colorVar: '--series-6' },
];
const FRAGILITY_SERIES: Series[] = [{ key: 'fragility', label: 'Fragility', colorVar: '--series-8' }];

function $(id: string): HTMLElement {
  const node = document.getElementById(id);
  if (!node) throw new Error(`#${id} missing from index.html`);
  return node;
}

function randomSeed(): string {
  return String(crypto.getRandomValues(new Uint32Array(1))[0] ?? 1);
}

function urlWith(changes: Record<string, string | null>): string {
  const params = new URLSearchParams(location.search);
  for (const [k, v] of Object.entries(changes)) {
    if (v === null) params.delete(k);
    else params.set(k, v);
  }
  return `${location.pathname}?${params.toString()}${location.hash}`;
}

let debug = false;
let seedRaw = '';
let run: Run;

/** Read seed + debug from the URL; write a fresh seed back if none is given. */
function loadFromUrl(): void {
  const params = new URLSearchParams(location.search);
  debug = params.get('debug') === '1';
  const raw = params.get('seed');
  if (raw && raw.trim()) {
    seedRaw = raw.trim();
  } else {
    seedRaw = randomSeed();
    history.replaceState(null, '', urlWith({ seed: seedRaw }));
  }
  run = startRun(parseSeed(seedRaw), story);
}

/** States to chart: one per decision, plus the city after the catastrophe once you're dead. */
function chartStates(r: Run): GameState[] {
  return r.walkaway ? [...r.states, r.walkaway.after] : r.states;
}

/** Act boundaries are fixed by the story, so they show from the start. */
function actMarkers(): NonNullable<TimelineOptions['markers']> {
  const markers: NonNullable<TimelineOptions['markers']> = [];
  let step = 0;
  for (const act of story.acts) {
    if (step > 0) markers.push({ step, label: `A${act.number}`, kind: 'act' });
    step += act.slots.length;
  }
  markers.push({ step, label: `A${story.acts.length + 1} ☠`, kind: 'act' });
  return markers;
}

function stepLabels(r: Run): string[] {
  const labels = ['Start', ...r.steps.map((s, i) => `${i + 1}. ${s.arc.title}: ${s.option.label}`)];
  if (r.walkaway) labels.push(`Years later: ${r.walkaway.catastrophe.title} (${Math.round(r.walkaway.impact.multiplier * 100)}% of the blow)`);
  return labels;
}

function renderHeader(): void {
  const seedLink = el('a', { href: urlWith({}), class: 'seed', title: 'Link to this seed', text: `seed ${seedRaw}` });
  const newSeed = el('a', { href: '#', text: 'New seed' });
  newSeed.addEventListener('click', (e) => {
    e.preventDefault();
    newRun();
  });
  const debugLink = el('a', {
    href: urlWith({ debug: debug ? null : '1' }),
    text: debug ? 'Debug on' : 'Debug off',
    class: debug ? 'debug-on' : '',
  });
  $('meta').replaceChildren(seedLink, newSeed, debugLink);
}

// The 3D stage loads after the page (three.js is a separate chunk) and is
// skipped when WebGL isn't available. The game never waits for it.
let stage: StageHandle | null = null;
let stageState: 'idle' | 'loading' | 'ready' | 'off' = 'idle';

function renderStage(): void {
  const host = $('stage');
  const view = stageView(run);
  host.setAttribute('aria-label', view.description);
  if (stageState === 'ready') return stage?.update(view);
  if (stageState !== 'idle') return;
  stageState = 'loading';
  import('../stage/stage')
    .then(({ mountStage }) => {
      stage = mountStage(host, story);
      stageState = stage ? 'ready' : 'off';
      host.classList.toggle('stage-off', !stage);
      stage?.update(stageView(run));
    })
    .catch((err: unknown) => {
      stageState = 'off';
      host.classList.add('stage-off');
      console.warn('[stage] failed to load', err);
    });
}

function render(): void {
  hideTooltip();
  renderStage();
  const done = isFinished(run);
  const states = chartStates(run);
  const state = run.walkaway ? run.walkaway.after : finalState(run);
  document.body.classList.toggle('finished', done);

  renderHeader();
  renderActStrip($('acts'), run);
  const onChoose = (choiceId: string) => {
    const wasWalk = run.current?.walk != null;
    choose(run, choiceId);
    render();
    const act = $('act');
    // A new walk or act starts at the top; within one, keep the newest part in view.
    const target = isFinished(run) || wasWalk !== (run.current?.walk != null) ? act : act.querySelector<HTMLElement>('.arc.current, .walk-scene.latest');
    target?.scrollIntoView({ block: target === act ? 'start' : 'nearest', behavior: 'smooth' });
    act.querySelector<HTMLElement>('.arc.current button:not([disabled]), .walk-choices button:not([disabled]), .actions button')?.focus({ preventScroll: true });
  };
  if (done) {
    renderWalkaway($('act'), run, debug, { onReplay: replay, onNewSeed: newRun });
  } else if (run.current?.walk) {
    renderWalk($('act'), run, debug, { onChoose });
  } else {
    renderAct($('act'), run, debug, { onChoose });
  }

  renderCast($('cast'), run, finalState(run));
  renderRadar($('radar'), state);
  const common = { maxStep: MAX_STEP, stepLabels: stepLabels(run), markers: actMarkers() };
  renderTimeline($('timeline'), states, {
    ...common,
    series: CROPS_SERIES,
    domain: [-10, 10],
    yTicks: [-10, -5, 0, 5, 10],
    baseline: 0,
    signedValues: true,
    ariaLabel: 'CROPS axes over the decisions made',
  });
  renderTimeline($('stats'), states, {
    ...common,
    series: STAT_SERIES,
    domain: [0, 100],
    yTicks: [0, 50, 100],
    height: 130,
    ariaLabel: 'Prosperity and stability over the decisions made',
  });

  const fragHost = $('fragility');
  fragHost.hidden = !done;
  if (done) {
    const maxFrag = Math.max(10, ...states.map((s) => s.fragility));
    renderTimeline($('fragility-chart'), states, {
      ...common,
      series: FRAGILITY_SERIES,
      domain: [0, maxFrag],
      yTicks: [0, Math.round(maxFrag / 2), maxFrag],
      height: 110,
      ariaLabel: 'Fragility over the decisions made, revealed at the end',
    });
  }

  $('institutions').replaceChildren(renderInstitutionList(finalState(run).flags, story.flags, 'play'));
  renderTree($('tree'), run);
}

function replay(): void {
  run = startRun(run.seed, story);
  render();
  window.scrollTo({ top: 0 });
}

function newRun(): void {
  seedRaw = randomSeed();
  history.pushState(null, '', urlWith({ seed: seedRaw }));
  run = startRun(parseSeed(seedRaw), story);
  $('designer-output').replaceChildren();
  render();
  window.scrollTo({ top: 0 });
}

function setupDesigner(): void {
  const section = $('designer');
  section.hidden = !debug;
  if (!debug) return;
  renderAssetChecklist($('asset-checklist'), story);
  $('simulate').addEventListener('click', () => renderDesigner($('designer-output'), run.seed, story));
}

// Number keys pick options of the arc being decided.
document.addEventListener('keydown', (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey || isFinished(run)) return;
  if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
  document.querySelector<HTMLButtonElement>(`#act .arc.current button[data-key="${e.key}"], #act .walk-choices button[data-key="${e.key}"]`)?.click();
});

window.addEventListener('popstate', () => {
  loadFromUrl();
  $('designer-output').replaceChildren();
  setupDesigner();
  render();
});

loadFromUrl();
setupDesigner();
render();
