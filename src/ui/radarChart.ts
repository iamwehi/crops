import { scaleLinear } from 'd3-scale';
import { curveLinearClosed, lineRadial } from 'd3-shape';
import { AXES, AXIS_NAMES, type Axis, type GameState } from '../engine/types';
import { signed, svg, svgText } from './dom';
import { hideTooltip, showTooltip } from './tooltip';

const WIDTH = 380;
const HEIGHT = 284;
const R = 96;
const RINGS = [-10, -5, 0, 5, 10];

/** Angle (radians, clockwise from 12 o'clock) of each axis. */
const ANGLE: Record<Axis, number> = { cr: 0, os: Math.PI / 2, pr: Math.PI, se: (3 * Math.PI) / 2 };

/** Radar of the four CROPS axes on a fixed -10..10 scale; the 0 ring is emphasized. */
export function renderRadar(container: HTMLElement, state: GameState): void {
  const r = scaleLinear().domain([-10, 10]).range([0, R]);
  const root = svg('svg', {
    viewBox: `${-WIDTH / 2} ${-HEIGHT / 2} ${WIDTH} ${HEIGHT}`,
    class: 'chart radar',
    role: 'img',
    'aria-label': `CROPS radar: ${AXES.map((a) => `${AXIS_NAMES[a]} ${state[a]}`).join(', ')}`,
  });

  for (const v of RINGS) {
    const ring = svg('circle', { r: r(v), class: v === 0 ? 'zero-ring' : 'grid' }, root);
    if (v === -10) ring.setAttribute('r', '0.5');
  }
  // Ring ticks along the diagonal between the top and right axes, clear of the axis labels.
  const d = Math.SQRT1_2;
  svgText(root, '0', { x: r(0) * d + 3, y: -r(0) * d - 3, class: 'tick zero-label' });
  svgText(root, '+10', { x: r(10) * d + 3, y: -r(10) * d - 3, class: 'tick' });

  for (const a of AXES) {
    const x = Math.sin(ANGLE[a]) * R;
    const y = -Math.cos(ANGLE[a]) * R;
    svg('line', { x1: 0, y1: 0, x2: x, y2: y, class: 'grid' }, root);
    // Label + value, placed outside the outer ring.
    const lx = Math.sin(ANGLE[a]) * (R + 12);
    const top = a === 'cr';
    const bottom = a === 'pr';
    const ly = top ? -R - 28 : bottom ? R + 22 : -3;
    const anchor = top || bottom ? 'middle' : lx > 0 ? 'start' : 'end';
    const label = svgText(root, AXIS_NAMES[a], { x: lx, y: ly, 'text-anchor': anchor, class: 'axis-label' });
    const value = svg('tspan', { x: lx, dy: 14, class: 'axis-value' }, label);
    value.textContent = signed(state[a]);
  }

  const line = lineRadial<Axis>()
    .angle((a) => ANGLE[a])
    .radius((a) => r(state[a]))
    .curve(curveLinearClosed);
  svg('path', { d: line([...AXES]) ?? '', class: 'radar-area' }, root);

  for (const a of AXES) {
    const cx = Math.sin(ANGLE[a]) * r(state[a]);
    const cy = -Math.cos(ANGLE[a]) * r(state[a]);
    svg('circle', { cx, cy, r: 4, class: 'radar-dot' }, root);
    const hit = svg('circle', { cx, cy, r: 12, class: 'hit' }, root);
    hit.addEventListener('pointermove', (e) =>
      showTooltip(e.clientX, e.clientY, AXIS_NAMES[a], [{ label: 'Value', value: `${signed(state[a])} of ±10` }]),
    );
    hit.addEventListener('pointerleave', hideTooltip);
  }

  container.replaceChildren(root);
}
