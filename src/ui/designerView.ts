import { scaleLinear, scaleSqrt } from 'd3-scale';
import { cropsAverage } from '../engine/state';
import { getArc, type Story } from '../engine/story';
import { countPaths, lockStats, samplePaths, type Run } from '../engine/tree';
import type { SuccessorId } from '../engine/types';
import { MAX_MULTIPLIER } from '../engine/catastrophe';
import { FAIL_MIN_MULTIPLIER, PASS_MAX_MULTIPLIER, VERDICTS, type VerdictId } from '../engine/walkaway';
import { el, signed, svg, svgText } from './dom';
import { hideTooltip, showTooltip } from './tooltip';

/** Random playthroughs per simulation. */
export const SAMPLE_SIZE = 3000;

/** CROPS-average bands used by the tables. */
const CROPS_LEANING = 1.5;
const CONTROL_LEANING = -0.5;

const SUCCESSOR_ORDER: SuccessorId[] = ['steward', 'opportunist', 'big-brother', 'ministry-of-truth', 'vendor-king', 'strongman'];
const VERDICT_ORDER: VerdictId[] = ['passed', 'shaken', 'failed'];

interface Row {
  run: Run;
  avg: number;
  multiplier: number;
}

function hover(target: Element, title: string, rows: () => Array<{ label: string; value?: string }>): void {
  target.addEventListener('pointermove', (e) => {
    const pe = e as PointerEvent;
    showTooltip(pe.clientX, pe.clientY, title, rows());
  });
  target.addEventListener('pointerleave', hideTooltip);
}

const share = (n: number, d: number) => (d ? `${((n / d) * 100).toFixed(0)}%` : '—');

/** Horizontal bars: one row per category, 4px rounded data end. */
function bars(items: Array<{ label: string; n: number }>, total: number, W: number, aria: string): SVGSVGElement {
  const rowH = 28;
  const M = { top: 4, right: 78, left: 150 };
  const H = M.top + items.length * rowH;
  const x = scaleLinear().domain([0, Math.max(1, ...items.map((c) => c.n))]).range([M.left, W - M.right]);
  const root = svg('svg', { viewBox: `0 0 ${W} ${H}`, class: 'chart', role: 'img', 'aria-label': aria });
  svg('line', { x1: M.left, x2: M.left, y1: M.top, y2: H, class: 'axis' }, root);
  items.forEach(({ label, n }, i) => {
    const cy = M.top + i * rowH + rowH / 2;
    svgText(root, label, { x: M.left - 8, y: cy + 4, 'text-anchor': 'end', class: 'bar-label' });
    const w = x(n) - M.left;
    if (w > 0) {
      const t = 16;
      const r = Math.min(4, w);
      const d = `M${M.left},${cy - t / 2}H${M.left + w - r}Q${M.left + w},${cy - t / 2} ${M.left + w},${cy - t / 2 + r}V${cy + t / 2 - r}Q${M.left + w},${cy + t / 2} ${M.left + w - r},${cy + t / 2}H${M.left}Z`;
      const bar = svg('path', { d, class: 'bar' }, root);
      hover(bar, label, () => [{ label: 'Runs', value: `${n} (${share(n, total)})` }]);
    }
    svgText(root, `${n} · ${share(n, total)}`, { x: x(n) + 6, y: cy + 4, class: 'bar-value' });
  });
  return root;
}

/** CROPS average at death vs share of the blow taken: "only CROPS can fight a catastrophe". */
function scatter(rows: Row[], W: number): SVGSVGElement {
  const H = 260;
  const M = { top: 22, right: 12, bottom: 30, left: 44 };
  const ext = Math.ceil(Math.max(2, ...rows.map((r) => Math.abs(r.avg))));
  const x = scaleLinear().domain([-ext, ext]).range([M.left, W - M.right]);
  const y = scaleLinear().domain([0, MAX_MULTIPLIER]).range([H - M.bottom, M.top]);
  const root = svg('svg', { viewBox: `0 0 ${W} ${H}`, class: 'chart', role: 'img', 'aria-label': 'CROPS average at death against share of the catastrophe taken' });

  for (const t of [0, 0.5, 1, 1.5, 2]) {
    svg('line', { x1: M.left, x2: W - M.right, y1: y(t), y2: y(t), class: t === 0 ? 'axis' : t === 1 ? 'baseline' : 'grid' }, root);
    svgText(root, `${Math.round(t * 100)}%`, { x: M.left - 6, y: y(t) + 3.5, 'text-anchor': 'end', class: 'tick' });
  }
  svgText(root, 'full blow', { x: W - M.right, y: y(1) - 4, 'text-anchor': 'end', class: 'ref-label' });
  for (const [v, label] of [
    [PASS_MAX_MULTIPLIER, 'pass ≤'],
    [FAIL_MIN_MULTIPLIER, 'fail ≥'],
  ] as const) {
    svg('line', { x1: M.left, x2: W - M.right, y1: y(v), y2: y(v), class: 'ref-line' }, root);
    svgText(root, `${label} ${Math.round(v * 100)}%`, { x: M.left + 4, y: y(v) - 4, class: 'ref-label' });
  }
  for (const t of x.ticks(10)) svgText(root, signed(t), { x: x(t), y: H - M.bottom + 14, 'text-anchor': 'middle', class: 'tick' });
  svgText(root, 'CROPS average when you died', { x: (M.left + W - M.right) / 2, y: H - 3, 'text-anchor': 'middle', class: 'axis-title' });

  const groups = new Map<string, { avg: number; m: number; n: number }>();
  for (const r of rows) {
    const key = `${r.avg}|${r.multiplier}`;
    const g = groups.get(key) ?? { avg: r.avg, m: r.multiplier, n: 0 };
    g.n++;
    groups.set(key, g);
  }
  const maxN = Math.max(...[...groups.values()].map((g) => g.n));
  const radius = scaleSqrt().domain([1, Math.max(2, maxN)]).range([3, 9]);
  for (const g of [...groups.values()].sort((a, b) => b.n - a.n)) {
    const dot = svg('circle', { cx: x(g.avg), cy: y(g.m), r: radius(g.n), class: 'scatter-dot' }, root);
    hover(dot, `${g.n} run${g.n === 1 ? '' : 's'}`, () => [
      { label: 'CROPS average', value: signed(g.avg) },
      { label: 'Share of the blow', value: `${Math.round(g.m * 100)}%` },
    ]);
  }
  return root;
}

function bandOf(avg: number): 'crops' | 'mixed' | 'control' {
  return avg >= CROPS_LEANING ? 'crops' : avg <= CONTROL_LEANING ? 'control' : 'mixed';
}

const BANDS: Array<['crops' | 'mixed' | 'control', string]> = [
  ['crops', `CROPS-leaning (avg ≥ ${signed(CROPS_LEANING)})`],
  ['mixed', 'Mixed'],
  ['control', `Control-leaning (avg ≤ ${signed(CONTROL_LEANING)})`],
];

/** Does control pay while you rule, and CROPS pay after you're gone? */
function balanceTable(rows: Row[], midStep: number): HTMLTableElement {
  const mean = (xs: number[]) => (xs.length ? (xs.reduce((a, b) => a + b, 0) / xs.length).toFixed(1) : '—');
  const head = el(
    'tr',
    {},
    ...['Group', 'Runs', `Prosperity after act 2`, `Stability after act 2`, 'P + S at death', 'P + S after catastrophe', 'Share of blow', 'Passed', 'Failed'].map((h) =>
      el('th', { text: h }),
    ),
  );
  const body = BANDS.map(([band, label]) => {
    const g = rows.filter((r) => bandOf(r.avg) === band);
    const w = (r: Row) => r.run.walkaway!;
    return el(
      'tr',
      {},
      el('td', { text: label }),
      el('td', { text: String(g.length) }),
      el('td', { text: mean(g.map((r) => r.run.states[midStep]?.prosperity ?? 0)) }),
      el('td', { text: mean(g.map((r) => r.run.states[midStep]?.stability ?? 0)) }),
      el('td', { text: mean(g.map((r) => w(r).before.prosperity + w(r).before.stability)) }),
      el('td', { text: mean(g.map((r) => w(r).after.prosperity + w(r).after.stability)) }),
      el('td', { text: g.length ? `${Math.round((g.reduce((t, r) => t + r.multiplier, 0) / g.length) * 100)}%` : '—' }),
      el('td', { text: share(g.filter((r) => w(r).verdict === 'passed').length, g.length) }),
      el('td', { text: share(g.filter((r) => w(r).verdict === 'failed').length, g.length) }),
    );
  });
  return el('table', { class: 'data-table' }, el('thead', {}, head), el('tbody', {}, ...body));
}

function resilienceTable(rows: Row[], story: Story): HTMLTableElement {
  type Acc = { sum: number; n: number };
  const byCat = new Map<string, Record<'crops' | 'mixed' | 'control', Acc>>();
  for (const r of rows) {
    const id = r.run.walkaway!.catastrophe.id;
    const acc = byCat.get(id) ?? { crops: { sum: 0, n: 0 }, mixed: { sum: 0, n: 0 }, control: { sum: 0, n: 0 } };
    acc[bandOf(r.avg)].sum += r.multiplier;
    acc[bandOf(r.avg)].n++;
    byCat.set(id, acc);
  }
  const cell = (acc: Acc) => {
    if (!acc.n) return el('td', { class: 'muted', text: '—' });
    const m = acc.sum / acc.n;
    return el('td', {}, el('span', { class: 'lock-bar blow', style: `width:${Math.round((m / 2) * 60)}px` }), `${Math.round(m * 100)}%`, el('span', { class: 'muted', text: ` (${acc.n})` }));
  };
  const head = el('tr', {}, ...['Catastrophe', ...BANDS.map((b) => b[1])].map((h) => el('th', { text: h })));
  const body = story.catastrophes
    .filter((c) => byCat.has(c.id))
    .map((c) => {
      const acc = byCat.get(c.id)!;
      return el('tr', {}, el('td', { text: c.title }), cell(acc.crops), cell(acc.mixed), cell(acc.control));
    });
  return el('table', { class: 'data-table' }, el('thead', {}, head), el('tbody', {}, ...body));
}

function lockTable(runs: Run[], story: Story): HTMLTableElement {
  const stats = lockStats(runs).sort((a, b) => b.locked / b.shown - a.locked / a.shown);
  const head = el('tr', {}, ...['Option', 'Times offered', 'Locked', 'Most common reason'].map((h) => el('th', { text: h })));
  const body = stats.map((s) => {
    const arc = getArc(story, s.arcId);
    const o = arc.options.find((x) => x.id === s.optionId);
    const part = s.locked / s.shown;
    const top = [...s.reasons.entries()].sort((a, b) => b[1] - a[1])[0];
    return el(
      'tr',
      {},
      el('td', {}, el('span', { class: 'muted', text: `${arc.title} · ` }), o?.label ?? s.optionId),
      el('td', { text: String(s.shown) }),
      el('td', {}, el('span', { class: 'lock-bar', style: `width:${Math.round(part * 60)}px` }), `${(part * 100).toFixed(0)}%`),
      el('td', { class: 'reason-cell', text: top ? top[0] : '—' }),
    );
  });
  return el('table', { class: 'data-table lock-table' }, el('thead', {}, head), el('tbody', {}, ...body));
}

/** Debug-only designer tool: sample random playthroughs and chart how the walkaway test goes. */
export function renderDesigner(container: HTMLElement, seed: number, story: Story): void {
  const t0 = performance.now();
  const runs = samplePaths(seed, story, SAMPLE_SIZE);
  const total = countPaths(story);
  const ms = performance.now() - t0;
  const rows: Row[] = runs.map((run) => ({ run, avg: cropsAverage(run.walkaway!.before), multiplier: run.walkaway!.impact.multiplier }));
  // State index after the last decision of act 2.
  const midStep = (story.acts[0]?.slots.length ?? 0) + (story.acts[1]?.slots.length ?? 0);

  const successorHost = el('div');
  const verdictHost = el('div');
  const scatterHost = el('div');
  container.replaceChildren(
    el('p', {
      class: 'muted',
      text: `${SAMPLE_SIZE} random playthroughs (each open option equally likely), seeded by ${seed}. The story has ${total.toLocaleString('en')} distinct paths in all. ${ms.toFixed(0)} ms.`,
    }),
    el(
      'div',
      { class: 'designer-grid' },
      el('figure', {}, el('figcaption', { text: 'Who inherits the city (runs per successor)' }), successorHost),
      el('figure', {}, el('figcaption', { text: 'Walkaway verdicts (runs)' }), verdictHost),
      el('figure', { class: 'wide' }, el('figcaption', { text: 'Only CROPS softens the catastrophe: CROPS average at death vs share of the full blow taken' }), scatterHost),
      el('figure', { class: 'wide' }, el('figcaption', { text: 'Balance check: control should pay while you rule, CROPS after you are gone' }), balanceTable(rows, midStep)),
      el('figure', { class: 'wide' }, el('figcaption', { text: 'Catastrophe resilience: average share of the full blow, by CROPS average at death (runs)' }), resilienceTable(rows, story)),
      el('figure', { class: 'wide' }, el('figcaption', { text: 'Locked options: how often each gated option is impossible when it comes up' }), lockTable(runs, story)),
    ),
  );

  const width = (host: HTMLElement) => Math.max(300, Math.floor(host.clientWidth));
  successorHost.append(
    bars(
      SUCCESSOR_ORDER.map((id) => ({ label: story.successorById.get(id)?.title ?? id, n: runs.filter((r) => r.walkaway!.successor.id === id).length })),
      runs.length,
      width(successorHost),
      'Runs per successor',
    ),
  );
  verdictHost.append(
    bars(
      VERDICT_ORDER.map((id) => ({ label: VERDICTS[id].title.replace('Walkaway test: ', ''), n: runs.filter((r) => r.walkaway!.verdict === id).length })),
      runs.length,
      width(verdictHost),
      'Runs per verdict',
    ),
  );
  scatterHost.append(scatter(rows, width(scatterHost)));
}
