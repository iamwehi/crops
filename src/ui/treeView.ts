import { hierarchy, tree, type HierarchyPointNode } from 'd3-hierarchy';
import { linkHorizontal } from 'd3-shape';
import { lockReason } from '../engine/conditions';
import { getArc, getWalk } from '../engine/story';
import type { Run } from '../engine/tree';
import { HOME, type Arc, type Option, type TreeNode } from '../engine/types';
import { svg, svgText } from './dom';
import { hideTooltip, showTooltip } from './tooltip';

/** A drawable node: an arc or a walk step on the played path, or an option stub. */
type VNode =
  | { kind: 'arc'; node: TreeNode; arc: Arc; via?: string; step: number; current: boolean; children: VNode[] }
  | { kind: 'walk'; node: TreeNode; title: string; via?: string; step: number; current: boolean; children: VNode[] }
  | { kind: 'stub'; option: Option; status: 'unchosen' | 'pending' | 'final' | 'locked'; reason?: string; children: VNode[] };

type P = HierarchyPointNode<VNode>;

const ROW = 26;
/** Horizontal room between the end of a column's widest label and the next column. */
const GAP = 34;
const LABEL_DX = 11;
const MARGIN = { top: 30, right: 16, bottom: 22, left: 14 };

function build(run: Run, node: TreeNode, via: string | undefined, step: number): VNode {
  if (node.walk) {
    // Walk steps: only the path taken (places are not decisions about the city).
    const walk = getWalk(run.story, node.walk.id);
    const chosen = node.chosenOptionId;
    const child = chosen ? node.children.get(chosen) : undefined;
    const label = chosen === HOME ? 'Home' : walk.places.find((p) => p.id === chosen)?.name;
    // `step` is already the next arc's number: a visit is not a decision.
    const children = child ? [build(run, child, label, step)] : [];
    return { kind: 'walk', node, title: walk.title, via, step, current: run.current === node, children };
  }
  const arc = getArc(run.story, node.arcId);
  const children: VNode[] = arc.options.map((option) => {
    const child = node.children.get(option.id);
    if (child && node.chosenOptionId === option.id) return build(run, child, option.label, step + 1);
    if (node.chosenOptionId === option.id) return { kind: 'stub', option, status: 'final', children: [] };
    const reason = lockReason(node.state, option);
    if (reason) return { kind: 'stub', option, status: 'locked', reason, children: [] };
    return { kind: 'stub', option, status: node.chosenOptionId ? 'unchosen' : 'pending', children: [] };
  });
  return { kind: 'arc', node, arc, via, step, current: run.current === node, children };
}

function onPath(d: P): boolean {
  return d.data.kind !== 'stub' || d.data.status === 'final';
}

/**
 * Horizontal tree of the current run. d3's tree() arranges rows; columns are
 * sized to the measured labels so option names never overlap the next column.
 * Each option's label sits just right of its node; links leave from the end of
 * the label.
 */
export function renderTree(container: HTMLElement, run: Run): void {
  const root = tree<VNode>()
    .nodeSize([ROW, 1])
    .separation((a, b) => (a.parent === b.parent ? 1 : 1.25))(hierarchy(build(run, run.root, undefined, 1), (d) => d.children));
  const nodes = root.descendants();

  const svgRoot = svg('svg', {
    class: 'tree',
    role: 'img',
    'aria-label': `Decision tree: ${run.steps.map((s) => `${s.arc.title}: ${s.option.label}`).join('; ') || 'no choices yet'}`,
  });
  container.replaceChildren(svgRoot); // attach first so labels can be measured
  const g = svg('g', {}, svgRoot);
  const linkLayer = svg('g', {}, g);
  const nodeLayer = svg('g', {}, g);

  // 1. Draw nodes at the origin and measure their labels.
  const groups = new Map<P, SVGGElement>();
  const labelEnd = new Map<P, number>();
  for (const n of nodes) {
    const v = n.data;
    const ng = svg('g', { class: 'tree-node' }, nodeLayer);
    groups.set(n, ng);
    let label: SVGTextElement | null = null;

    if (v.kind === 'arc') {
      const act = run.story.acts[v.node.act];
      svg('circle', { r: 8, class: v.current ? 'node current' : 'node past' }, ng);
      svgText(ng, String(v.step), { y: 3.5, 'text-anchor': 'middle', class: 'node-num' });
      if (v.via) label = svgText(ng, v.via, { x: LABEL_DX, y: 4, class: 'path-label' });
      const chosen = v.node.chosenOptionId ? v.arc.options.find((o) => o.id === v.node.chosenOptionId) : undefined;
      const hit = svg('circle', { r: 14, class: 'hit' }, ng);
      svg('title', {}, ng).textContent = v.arc.title;
      hit.addEventListener('pointermove', (e) =>
        showTooltip(e.clientX, e.clientY, v.arc.title, [
          { label: 'Act', value: act ? `${act.number}. ${act.title}` : '' },
          { label: 'People', value: v.arc.characters.map((id) => run.story.characterById.get(id)?.name ?? id).join(', ') },
          { label: 'Choice', value: chosen ? chosen.label : 'pending' },
        ]),
      );
      hit.addEventListener('pointerleave', hideTooltip);
    } else if (v.kind === 'walk') {
      svg('rect', { x: -5, y: -5, width: 10, height: 10, transform: 'rotate(45)', class: v.current ? 'node walk current' : 'node walk past' }, ng);
      if (v.via) label = svgText(ng, v.via, { x: LABEL_DX, y: 4, class: 'path-label walk-label' });
      svg('title', {}, ng).textContent = `${v.title}: a walk, not a decision`;
    } else {
      if (v.status === 'locked') svgText(ng, '✕', { y: 4, 'text-anchor': 'middle', class: 'stub-x' });
      else svg('circle', { r: 4, class: `stub ${v.status}` }, ng);
      label = svgText(ng, v.option.label, { x: LABEL_DX - 2, y: 4, class: `stub-label ${v.status}` });
      const parent = n.parent?.data;
      const status = { unchosen: 'not chosen', pending: 'available', final: 'chosen', locked: 'impossible' }[v.status];
      const width = (label.getComputedTextLength() || v.option.label.length * 7) + LABEL_DX + 8;
      const hit = svg('rect', { x: -8, y: -11, width, height: 22, class: 'hit' }, ng);
      hit.addEventListener('pointermove', (e) =>
        showTooltip(e.clientX, e.clientY, parent?.kind === 'arc' ? parent.arc.title : '', [
          { label: v.option.label, value: status },
          ...(v.reason ? [{ label: v.reason }] : []),
        ]),
      );
      hit.addEventListener('pointerleave', hideTooltip);
    }
    const textW = label ? label.getComputedTextLength() || (label.textContent ?? '').length * 7 : 0;
    labelEnd.set(n, label ? LABEL_DX + textW : 8);
  }

  // 2. Column offsets from the widest label in each depth.
  const maxDepth = Math.max(...nodes.map((n) => n.depth));
  const colX: number[] = [0];
  for (let d = 0; d < maxDepth; d++) {
    const widest = Math.max(...nodes.filter((n) => n.depth === d).map((n) => labelEnd.get(n) ?? 0));
    colX.push((colX[d] ?? 0) + widest + GAP);
  }
  const px = (n: P) => colX[n.depth] ?? 0;
  for (const [n, ng] of groups) ng.setAttribute('transform', `translate(${px(n)},${n.x})`);

  // 3. Links from the end of the parent's label to the child.
  const link = linkHorizontal<unknown, [number, number]>()
    .x((d) => d[0])
    .y((d) => d[1]);
  const links = root.links().sort((a, b) => Number(onPath(a.target)) - Number(onPath(b.target)));
  for (const l of links) {
    const t = l.target.data;
    const cls = onPath(l.target)
      ? 'link path'
      : t.kind === 'stub' && t.status === 'pending'
        ? 'link pending'
        : t.kind === 'stub' && t.status === 'locked'
          ? 'link locked'
          : 'link stub';
    const sx = px(l.source) + (labelEnd.get(l.source) ?? 0) + 6;
    const tx = px(l.target) - (t.kind === 'arc' ? 9 : t.kind === 'walk' ? 8 : 5);
    svg('path', { d: link({ source: [sx, l.source.x], target: [tx, l.target.x] }) ?? '', class: cls }, linkLayer);
  }

  // 4. Act labels above the column where each act begins.
  const minX = Math.min(...nodes.map((n) => n.x));
  for (const n of nodes) {
    const v = n.data;
    if (v.kind !== 'arc' || v.node.slot !== 0) continue;
    const act = run.story.acts[v.node.act];
    if (!act) continue;
    svgText(g, `Act ${act.number}`, { x: px(n) - 8, y: minX - 16, class: 'tree-act' });
    svg('line', { x1: px(n) - 14, x2: px(n) - 14, y1: minX - 26, y2: Math.max(...nodes.map((m) => m.x)) + 10, class: 'tree-act-line' }, linkLayer);
  }
  if (!run.current && run.walkaway) {
    const last = nodes.filter((n) => onPath(n)).reduce((a, b) => (b.depth > a.depth ? b : a));
    svgText(g, 'Act 5 ☠', { x: px(last) - 8, y: minX - 16, class: 'tree-act' });
  }

  // 5. Size the SVG to its content.
  const maxX = Math.max(...nodes.map((n) => n.x));
  const width = Math.max(...nodes.map((n) => px(n) + (labelEnd.get(n) ?? 0))) + MARGIN.left + MARGIN.right;
  const height = maxX - minX + MARGIN.top + MARGIN.bottom;
  g.setAttribute('transform', `translate(${MARGIN.left},${MARGIN.top - minX})`);
  svgRoot.setAttribute('viewBox', `0 0 ${width} ${height}`);
  svgRoot.setAttribute('width', String(width));
  svgRoot.setAttribute('height', String(height));

  // During play keep the newest part of the path in view; at the end show it from the start.
  container.scrollLeft = run.current ? container.scrollWidth : 0;
}
