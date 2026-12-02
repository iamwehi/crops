import { el } from './dom';

export interface TooltipRow {
  label: string;
  value?: string;
  /** CSS color of the key swatch beside the row (identity is never color-alone: the label names it). */
  swatch?: string;
}

let tip: HTMLDivElement | null = null;

function ensure(): HTMLDivElement {
  if (!tip) {
    tip = el('div', { class: 'tooltip', role: 'tooltip' });
    tip.hidden = true;
    document.body.append(tip);
  }
  return tip;
}

/** Show the shared tooltip near a client-space point. */
export function showTooltip(clientX: number, clientY: number, title: string, rows: TooltipRow[] = []): void {
  const t = ensure();
  t.replaceChildren(el('div', { class: 'tooltip-title', text: title }));
  for (const r of rows) {
    const row = el('div', { class: 'tooltip-row' });
    if (r.swatch) row.append(el('span', { class: 'swatch', style: `background:${r.swatch}` }));
    row.append(el('span', { class: 'tooltip-label', text: r.label }));
    if (r.value !== undefined) row.append(el('span', { class: 'tooltip-value', text: r.value }));
    t.append(row);
  }
  t.hidden = false;
  const pad = 14;
  const { width, height } = t.getBoundingClientRect();
  let x = clientX + pad;
  let y = clientY + pad;
  if (x + width > window.innerWidth - 4) x = clientX - width - pad;
  if (y + height > window.innerHeight - 4) y = clientY - height - pad;
  t.style.left = `${Math.max(4, x)}px`;
  t.style.top = `${Math.max(4, y)}px`;
}

export function hideTooltip(): void {
  if (tip) tip.hidden = true;
}
