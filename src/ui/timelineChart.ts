import { scaleLinear } from 'd3-scale';
import { line } from 'd3-shape';
import type { GameState, Stat } from '../engine/types';
import { el, signed, svg, svgText } from './dom';
import { hideTooltip, showTooltip } from './tooltip';

export interface Series {
  key: Stat;
  label: string;
  /** Prefix for the direct end label, e.g. "CR". Omit to print only the value. */
  short?: string;
  /** CSS custom property holding the series color, e.g. "--series-1". */
  colorVar: string;
}

export interface TimelineOptions {
  series: Series[];
  domain: [number, number];
  yTicks: number[];
  /** Last x value (DEPTH). The x axis always spans 0..maxStep, even mid-run. */
  maxStep: number;
  /** Label per step for the tooltip: stepLabels[0] = "Start", etc. */
  stepLabels: string[];
  /** Emphasize this y value as a baseline (e.g. 0 for CROPS axes). */
  baseline?: number;
  /** Vertical markers: act boundaries (label right of the line) or events (label left). */
  markers?: Array<{ step: number; label: string; kind?: 'act' | 'event' }>;
  height?: number;
  signedValues?: boolean;
  ariaLabel: string;
}

const W = 420;
const M = { top: 10, right: 44, bottom: 22, left: 30 };

/** Line chart of stats over choices. Legend above; end labels only where they don't collide. */
export function renderTimeline(container: HTMLElement, states: GameState[], opts: TimelineOptions): void {
  const H = opts.height ?? 190;
  const x = scaleLinear().domain([0, opts.maxStep]).range([M.left, W - M.right]);
  const y = scaleLinear().domain(opts.domain).range([H - M.bottom, M.top]);
  const fmt = (v: number) => (opts.signedValues ? signed(v) : String(v));
  const color = (s: Series) => `var(${s.colorVar})`;

  const legend = el('div', { class: 'legend' });
  for (const s of opts.series) {
    legend.append(el('span', { class: 'legend-item' }, el('span', { class: 'line-key', style: `background:${color(s)}` }), s.label));
  }

  const root = svg('svg', { viewBox: `0 0 ${W} ${H}`, class: 'chart timeline', role: 'img', 'aria-label': opts.ariaLabel });

  for (const t of opts.yTicks) {
    svg('line', { x1: M.left, x2: W - M.right, y1: y(t), y2: y(t), class: t === opts.baseline ? 'baseline' : 'grid' }, root);
    svgText(root, fmt(t), { x: M.left - 6, y: y(t) + 3.5, 'text-anchor': 'end', class: 'tick' });
  }
  for (let i = 0; i <= opts.maxStep; i++) {
    svgText(root, String(i), { x: x(i), y: H - 6, 'text-anchor': 'middle', class: 'tick' });
  }

  const last = states.length - 1;
  for (const s of opts.series) {
    const path = line<GameState>()
      .x((_, i) => x(i))
      .y((d) => y(d[s.key]));
    svg('path', { d: path(states) ?? '', class: 'series-line', style: `stroke:${color(s)}` }, root);
    const end = states[last];
    if (end) svg('circle', { cx: x(last), cy: y(end[s.key]), r: 4, class: 'end-dot', style: `fill:${color(s)}` }, root);
  }

  // Direct end labels, dropped (not stacked) when they would collide; the legend always carries identity.
  const endState = states[last];
  if (endState) {
    const placed: number[] = [];
    const labels = opts.series
      .map((s) => ({ s, py: y(endState[s.key]) }))
      .sort((a, b) => a.py - b.py);
    for (const { s, py } of labels) {
      if (placed.some((p) => Math.abs(p - py) < 12)) continue;
      placed.push(py);
      svgText(root, s.short ? `${s.short} ${fmt(endState[s.key])}` : fmt(endState[s.key]), {
        x: x(last) + 8,
        y: py + 3.5,
        class: 'end-label',
      });
    }
  }

  for (const mk of opts.markers ?? []) {
    const act = mk.kind === 'act';
    svg('line', { x1: x(mk.step), x2: x(mk.step), y1: M.top, y2: H - M.bottom, class: act ? 'act-line' : 'event-line' }, root);
    svgText(root, mk.label, {
      x: x(mk.step) + (act ? 4 : -4),
      y: M.top + 9,
      'text-anchor': act ? 'start' : 'end',
      class: act ? 'act-label' : 'event-label',
    });
  }

  // Crosshair + tooltip.
  const cross = svg('line', { y1: M.top, y2: H - M.bottom, class: 'crosshair', visibility: 'hidden' }, root);
  const overlay = svg('rect', { x: M.left - 10, y: 0, width: W - M.left - M.right + 20, height: H, class: 'hit' }, root);
  overlay.addEventListener('pointermove', (e) => {
    const pt = root.createSVGPoint();
    pt.x = e.clientX;
    pt.y = e.clientY;
    const local = pt.matrixTransform(root.getScreenCTM()?.inverse());
    const i = Math.max(0, Math.min(last, Math.round(x.invert(local.x))));
    const st = states[i];
    if (!st) return;
    cross.setAttribute('x1', String(x(i)));
    cross.setAttribute('x2', String(x(i)));
    cross.setAttribute('visibility', 'visible');
    showTooltip(
      e.clientX,
      e.clientY,
      opts.stepLabels[i] ?? `Step ${i}`,
      opts.series.map((s) => ({ label: s.label, value: fmt(st[s.key]), swatch: color(s) })),
    );
  });
  overlay.addEventListener('pointerleave', () => {
    cross.setAttribute('visibility', 'hidden');
    hideTooltip();
  });

  container.replaceChildren(legend, root);
}
