/**
 * The plate annotator: everything in src/v2/content/plates/<id>.json, drawn over the plate and
 * edited with the mouse. Walk polygons and holes, links, anchors, hotspots, occluders, lights
 * and the props each overlay puts on the plate. Nothing is written to disk from here (the game
 * is static files): "Download" gives the JSON to put back into the repository, and a draft is
 * kept in localStorage so a reload loses nothing.
 */
import { figureAt, figureUrl, loadPlate, propUrl, type PlateData, type PropPlacement } from '../content/plates';
import { LOCATIONS, LOC_IDS, type LocId } from '../content/stage';
import { WalkGrid, type Leg, type Pt } from '../game/path';

type Layer = 'walk' | 'holes' | 'links' | 'anchors' | 'hotspots' | 'occluders' | 'lights' | 'props';
const LAYERS: Layer[] = ['walk', 'holes', 'links', 'anchors', 'hotspots', 'occluders', 'lights', 'props'];
const COLORS: Record<Layer, string> = { walk: '#5fd38a', holes: '#e0564a', links: '#f0c04a', anchors: '#6fb7ff', hotspots: '#ffd36b', occluders: '#d77bff', lights: '#ffb060', props: '#7fe3e0' };
const HELP: Record<Layer, string> = {
  walk: 'Where the Ruler can walk. Drag a corner; double-click an edge to add one; Alt-click a corner to remove it.',
  holes: 'Cut out of the walkable ground: a fountain, a stall.',
  links: 'A door between two walkable areas (a stair to a roof). Drag either end.',
  anchors: 'Where a person stands (round) and where the Ruler stands to talk to them (square).',
  hotspots: 'A thing to look at: its centre, its radius (drag the ring), where the Ruler stands.',
  occluders: 'A piece of the plate drawn in front of anyone standing above its base line. Drag the line to move the base.',
  lights: 'Lamps and windows that come on at dusk. Drag the ring for the radius.',
  props: 'What a world-state overlay puts here: a cut-out (drag its foot), a painted polygon, or a bare mark.',
};
const DRAFT = 'crops2.annotate.';

/** A thing on the canvas that can be grabbed. `ref` is the item it belongs to. */
interface Handle {
  layer: Layer;
  key: string;
  p: Pt;
  kind: 'vertex' | 'point' | 'stand' | 'radius' | 'base';
  set: (x: number, y: number) => void;
  remove?: () => void;
}

const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;
const canvas = $<HTMLCanvasElement>('view');
const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
const round = (n: number): number => Math.round(n);

let id: LocId = 'a';
let data: PlateData;
let original = '';
let plate = new Image();
let figure: HTMLImageElement | null = null;
const propImages = new Map<string, HTMLImageElement>();
let layer: Layer = 'walk';
const shown = new Set<Layer>(LAYERS);
let selected: string | null = null; // "<layer>:<name or index>"
let view = { x: 0, y: 0, k: 0.4 };
let grid: WalkGrid | null = null;
let gridStale = true;
let route: Leg[] | null = null;
let routeFrom: Pt | null = null;
let mode: 'edit' | 'draw' | 'walk' = 'edit';
let drawing: Pt[] = [];
let mouse: Pt = [0, 0];
const undo: string[] = [];

function image(url: string): Promise<HTMLImageElement> {
  return new Promise((res, rej) => {
    const im = new Image();
    im.onload = () => res(im);
    im.onerror = rej;
    im.src = url;
  });
}

async function open(next: LocId): Promise<void> {
  id = next;
  const loaded = await loadPlate(id);
  original = JSON.stringify(loaded.data);
  const draft = localStorage.getItem(DRAFT + id);
  data = JSON.parse(draft ?? original) as PlateData;
  plate = await image(loaded.url);
  const f = figureUrl('ruler');
  figure = f ? await image(await f) : null;
  await loadProps();
  undo.length = 0;
  selected = null;
  route = null;
  gridStale = true;
  fit();
  renderSide();
  draw();
}

async function loadProps(): Promise<void> {
  const names = new Set<string>();
  for (const list of Object.values(data.props)) for (const p of list) if (p.prop) names.add(p.prop);
  await Promise.all(
    [...names].map(async (n) => {
      if (propImages.has(n)) return;
      const u = propUrl(n);
      if (u) propImages.set(n, await image(await u));
    }),
  );
}

function fit(): void {
  const k = Math.min(canvas.clientWidth / data.size[0], canvas.clientHeight / data.size[1]) * 0.98;
  view = { k, x: (canvas.clientWidth - data.size[0] * k) / 2, y: (canvas.clientHeight - data.size[1] * k) / 2 };
}

function changed(): void {
  gridStale = true;
  route = null;
  localStorage.setItem(DRAFT + id, JSON.stringify(data));
  $('dirty').textContent = JSON.stringify(data) === original ? 'matches the file' : 'draft differs from the file';
  draw();
}
function remember(): void {
  undo.push(JSON.stringify(data));
  if (undo.length > 80) undo.shift();
}

// ---------------------------------------------------------------- handles

function polyHandles(layerName: Layer, key: string, poly: Pt[], list: Pt[][] | null, index: number): Handle[] {
  return poly.map((p, i) => ({
    layer: layerName,
    key,
    p,
    kind: 'vertex' as const,
    set: (x: number, y: number) => {
      poly[i] = [round(x), round(y)];
    },
    remove: () => {
      if (poly.length > 3) poly.splice(i, 1);
      else if (list) list.splice(index, 1);
    },
  }));
}

function handles(): Handle[] {
  const out: Handle[] = [];
  const point = (l: Layer, key: string, p: Pt, kind: Handle['kind'], set: (x: number, y: number) => void, remove?: () => void): void => {
    out.push({ layer: l, key, p, kind, set, remove });
  };
  data.walk.forEach((poly, i) => out.push(...polyHandles('walk', `walk:${i}`, poly, data.walk, i)));
  (data.holes ?? []).forEach((poly, i) => out.push(...polyHandles('holes', `holes:${i}`, poly, data.holes as Pt[][], i)));
  (data.links ?? []).forEach((ln, i) => {
    point('links', `links:${i}`, ln.a, 'point', (x, y) => (ln.a = [round(x), round(y)]));
    point('links', `links:${i}`, ln.b, 'stand', (x, y) => (ln.b = [round(x), round(y)]));
  });
  for (const [name, a] of Object.entries(data.anchors)) {
    point('anchors', `anchors:${name}`, a.at, 'point', (x, y) => (a.at = [round(x), round(y)]));
    if (a.stand) point('anchors', `anchors:${name}`, a.stand, 'stand', (x, y) => (a.stand = [round(x), round(y)]));
  }
  for (const [name, h] of Object.entries(data.hotspots)) {
    point('hotspots', `hotspots:${name}`, h.at, 'point', (x, y) => (h.at = [round(x), round(y)]));
    point('hotspots', `hotspots:${name}`, [h.at[0] + h.r, h.at[1]], 'radius', (x, y) => (h.r = Math.max(20, round(Math.hypot(x - h.at[0], y - h.at[1])))));
    if (h.stand) point('hotspots', `hotspots:${name}`, h.stand, 'stand', (x, y) => (h.stand = [round(x), round(y)]));
  }
  data.occluders.forEach((o, i) => {
    out.push(...polyHandles('occluders', `occluders:${i}`, o.poly, null, i));
    const xs = o.poly.map((p) => p[0]);
    point('occluders', `occluders:${i}`, [(Math.min(...xs) + Math.max(...xs)) / 2, o.base], 'base', (_x, y) => (o.base = round(y)));
  });
  data.lights.forEach((l, i) => {
    point('lights', `lights:${i}`, l.at, 'point', (x, y) => (l.at = [round(x), round(y)]));
    point('lights', `lights:${i}`, [l.at[0] + l.r, l.at[1]], 'radius', (x, y) => (l.r = Math.max(20, round(Math.hypot(x - l.at[0], y - l.at[1])))));
  });
  for (const [ov, list] of Object.entries(data.props))
    list.forEach((pl, i) => {
      const key = `props:${ov}:${i}`;
      point('props', key, pl.at, 'point', (x, y) => {
        const dx = round(x) - pl.at[0];
        const dy = round(y) - pl.at[1];
        // Paint moves with its mark, so a patch can be dragged as one thing.
        for (const poly of pl.paint ?? []) for (const q of poly) (q[0] += dx), (q[1] += dy);
        pl.at = [round(x), round(y)];
      });
      (pl.paint ?? []).forEach((poly, j) => out.push(...polyHandles('props', key, poly, pl.paint as Pt[][], j)));
    });
  return out;
}

/** The item a selection key names, for the side panel. */
function resolve(key: string): { get: () => unknown; put: (v: unknown) => void; remove: () => void; rename?: (to: string) => void } | null {
  const [l, a, b] = key.split(':') as [Layer, string, string | undefined];
  const i = Number(a);
  switch (l) {
    case 'walk':
      return { get: () => data.walk[i], put: (v) => (data.walk[i] = v as Pt[]), remove: () => data.walk.splice(i, 1) };
    case 'holes':
      return { get: () => data.holes?.[i], put: (v) => ((data.holes ??= [])[i] = v as Pt[]), remove: () => data.holes?.splice(i, 1) };
    case 'links':
      return { get: () => data.links?.[i], put: (v) => ((data.links ??= [])[i] = v as never), remove: () => data.links?.splice(i, 1) };
    case 'occluders':
      return { get: () => data.occluders[i], put: (v) => (data.occluders[i] = v as never), remove: () => data.occluders.splice(i, 1) };
    case 'lights':
      return { get: () => data.lights[i], put: (v) => (data.lights[i] = v as never), remove: () => data.lights.splice(i, 1) };
    case 'anchors':
    case 'hotspots': {
      const table = data[l] as Record<string, unknown>;
      return {
        get: () => table[a],
        put: (v) => (table[a] = v),
        remove: () => delete table[a],
        rename: (to) => {
          if (!to || to === a || table[to]) return;
          table[to] = table[a];
          delete table[a];
          selected = `${l}:${to}`;
        },
      };
    }
    case 'props': {
      const list = data.props[a];
      const j = Number(b);
      if (!list) return null;
      return {
        get: () => list[j],
        put: (v) => (list[j] = v as PropPlacement),
        remove: () => {
          list.splice(j, 1);
          if (!list.length) delete data.props[a];
        },
      };
    }
  }
}

// ---------------------------------------------------------------- drawing

const toScreen = (p: Pt): Pt => [p[0] * view.k + view.x, p[1] * view.k + view.y];
const toPlate = (x: number, y: number): Pt => [(x - view.x) / view.k, (y - view.y) / view.k];

function path(poly: readonly Pt[], close = true): void {
  ctx.beginPath();
  poly.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])));
  if (close) ctx.closePath();
}

function draw(): void {
  const dpr = window.devicePixelRatio || 1;
  if (canvas.width !== canvas.clientWidth * dpr || canvas.height !== canvas.clientHeight * dpr) {
    canvas.width = canvas.clientWidth * dpr;
    canvas.height = canvas.clientHeight * dpr;
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = '#14110f';
  ctx.fillRect(0, 0, canvas.clientWidth, canvas.clientHeight);
  if (!data) return;
  ctx.setTransform(dpr * view.k, 0, 0, dpr * view.k, dpr * view.x, dpr * view.y);
  ctx.drawImage(plate, 0, 0, data.size[0], data.size[1]);
  const px = 1 / view.k;
  const on = (l: Layer): boolean => shown.has(l);
  const sel = (key: string): boolean => selected === key;
  ctx.lineJoin = 'round';
  ctx.font = `${13 * px}px system-ui, sans-serif`;
  const label = (text: string, p: Pt, color: string): void => {
    ctx.fillStyle = '#000a';
    const w = ctx.measureText(text).width;
    ctx.fillRect(p[0] + 8 * px, p[1] - 16 * px, w + 8 * px, 18 * px);
    ctx.fillStyle = color;
    ctx.fillText(text, p[0] + 12 * px, p[1] - 3 * px);
  };

  if (on('walk') && $<HTMLInputElement>('cells').checked) {
    grid = gridStale || !grid ? new WalkGrid(data) : grid;
    gridStale = false;
    const hues = ['#5fd38a55', '#6fb7ff55', '#f0c04a55', '#d77bff55'];
    for (const [x, y, region] of grid.cells()) {
      ctx.fillStyle = hues[region % hues.length] as string;
      ctx.fillRect(x - grid.cell / 2, y - grid.cell / 2, grid.cell - 1, grid.cell - 1);
    }
  }
  const polys = (l: Layer, list: Pt[][], fill: string): void => {
    if (!on(l)) return;
    list.forEach((poly, i) => {
      path(poly);
      ctx.fillStyle = fill;
      ctx.fill();
      ctx.strokeStyle = COLORS[l];
      ctx.lineWidth = (sel(`${l}:${i}`) ? 3 : 1.5) * px;
      ctx.stroke();
    });
  };
  polys('walk', data.walk, '#5fd38a14');
  polys('holes', data.holes ?? [], '#e0564a40');

  if (on('props'))
    for (const [ov, list] of Object.entries(data.props))
      list.forEach((pl, i) => {
        const key = `props:${ov}:${i}`;
        for (const poly of pl.paint ?? []) {
          path(poly);
          ctx.globalAlpha = pl.alpha ?? 0.85;
          ctx.fillStyle = pl.color ?? '#b9b0a0';
          ctx.fill();
          ctx.globalAlpha = 1;
          ctx.strokeStyle = COLORS.props;
          ctx.lineWidth = (sel(key) ? 3 : 1) * px;
          ctx.stroke();
        }
        const im = pl.prop ? propImages.get(pl.prop) : null;
        if (im) {
          const w = im.width * (pl.scale ?? 1);
          const h = im.height * (pl.scale ?? 1);
          ctx.save();
          ctx.translate(pl.at[0], pl.at[1]);
          if (pl.flip) ctx.scale(-1, 1);
          ctx.globalAlpha = layer === 'props' ? 1 : 0.75;
          ctx.drawImage(im, -w / 2, -h, w, h);
          ctx.restore();
          ctx.globalAlpha = 1;
        }
        if (layer === 'props') label(`${ov}${pl.prop ? ` · ${pl.prop}` : ''}`, pl.at, COLORS.props);
      });

  if (on('occluders'))
    data.occluders.forEach((o, i) => {
      path(o.poly);
      ctx.fillStyle = '#d77bff2b';
      ctx.fill();
      ctx.strokeStyle = COLORS.occluders;
      ctx.lineWidth = (sel(`occluders:${i}`) ? 3 : 1.5) * px;
      ctx.stroke();
      const xs = o.poly.map((p) => p[0]);
      ctx.setLineDash([8 * px, 6 * px]);
      ctx.beginPath();
      ctx.moveTo(Math.min(...xs) - 30, o.base);
      ctx.lineTo(Math.max(...xs) + 30, o.base);
      ctx.stroke();
      ctx.setLineDash([]);
    });

  const ring = (at: Pt, r: number, color: string, bold: boolean): void => {
    ctx.beginPath();
    ctx.arc(at[0], at[1], r, 0, Math.PI * 2);
    ctx.strokeStyle = color;
    ctx.lineWidth = (bold ? 3 : 1.5) * px;
    ctx.stroke();
  };
  if (on('lights'))
    data.lights.forEach((l, i) => {
      ring(l.at, l.r, l.kind === 'lamp' ? COLORS.lights : '#ffe9a8', sel(`lights:${i}`));
      if (layer === 'lights') label(l.kind, l.at, COLORS.lights);
    });
  if (on('hotspots'))
    for (const [name, h] of Object.entries(data.hotspots)) {
      ring(h.at, h.r, COLORS.hotspots, sel(`hotspots:${name}`));
      if (h.stand) {
        ctx.beginPath();
        ctx.moveTo(h.at[0], h.at[1]);
        ctx.lineTo(h.stand[0], h.stand[1]);
        ctx.stroke();
      }
      label(name, h.at, COLORS.hotspots);
    }
  if (on('links'))
    (data.links ?? []).forEach((ln, i) => {
      ctx.beginPath();
      ctx.moveTo(ln.a[0], ln.a[1]);
      ctx.lineTo(ln.b[0], ln.b[1]);
      ctx.strokeStyle = COLORS.links;
      ctx.lineWidth = (sel(`links:${i}`) ? 4 : 2) * px;
      ctx.stroke();
      label(ln.label ?? 'link', ln.a, COLORS.links);
    });
  if (on('anchors'))
    for (const [name, a] of Object.entries(data.anchors)) {
      const here = sel(`anchors:${name}`);
      if (figure && ($<HTMLInputElement>('ghosts').checked || here)) {
        const h = figureAt(data, a.at);
        const w = (h * figure.width) / figure.height;
        ctx.globalAlpha = here ? 0.9 : 0.45;
        ctx.drawImage(figure, a.at[0] - w / 2, a.at[1] - h * 0.97, w, h);
        ctx.globalAlpha = 1;
      }
      if (a.stand) {
        ctx.beginPath();
        ctx.moveTo(a.at[0], a.at[1]);
        ctx.lineTo(a.stand[0], a.stand[1]);
        ctx.strokeStyle = COLORS.anchors;
        ctx.lineWidth = 1.5 * px;
        ctx.stroke();
      }
      label(name, a.at, COLORS.anchors);
    }

  // Handles of the layer being edited.
  for (const h of handles()) {
    if (h.layer !== layer) continue;
    const s = (selected === h.key ? 7 : 5) * px;
    ctx.fillStyle = h.kind === 'radius' || h.kind === 'base' ? '#fff' : COLORS[h.layer];
    ctx.strokeStyle = '#000';
    ctx.lineWidth = px;
    ctx.beginPath();
    if (h.kind === 'stand' || h.kind === 'base') ctx.rect(h.p[0] - s, h.p[1] - s, s * 2, s * 2);
    else ctx.arc(h.p[0], h.p[1], s, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  if (mode === 'draw' && drawing.length) {
    path([...drawing, mouse], false);
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 2 * px;
    ctx.stroke();
  }
  if (route) {
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 4 * px;
    for (const leg of route) {
      path(leg.points, false);
      ctx.stroke();
      if (leg.jump) {
        const last = leg.points.at(-1) as Pt;
        ctx.setLineDash([10 * px, 8 * px]);
        path([last, leg.jump], false);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }
  }
  if (mode === 'walk' && routeFrom) ring(routeFrom, 14 * px, '#fff', true);
  $('pos').textContent = `[${round(mouse[0])}, ${round(mouse[1])}]`;
}

// ---------------------------------------------------------------- the side panel

function el<K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<HTMLElementTagNameMap[K]> & { class?: string } = {}, ...kids: Array<Node | string>): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  const { class: cls, ...rest } = props;
  Object.assign(e, rest);
  if (cls) e.className = cls;
  e.append(...kids);
  return e;
}

function renderSide(): void {
  $('layers').replaceChildren(
    ...LAYERS.map((l) => {
      const box = el('input', { type: 'checkbox', checked: shown.has(l), title: 'show' });
      box.onchange = () => {
        if (box.checked) shown.add(l);
        else shown.delete(l);
        draw();
      };
      const btn = el('button', { class: l === layer ? 'on' : '', textContent: l });
      btn.style.setProperty('--c', COLORS[l]);
      btn.onclick = () => {
        layer = l;
        shown.add(l);
        selected = null;
        mode = 'edit';
        drawing = [];
        renderSide();
        draw();
      };
      return el('div', { class: 'layer' }, box, btn);
    }),
  );
  $('help').textContent = mode === 'draw' ? 'Click each corner in turn. Enter (or a double-click) closes the shape, Esc gives it up.' : mode === 'walk' ? 'Click where the Ruler starts, then where to go. The white line is the route the game would take.' : HELP[layer];
  const add = $('add');
  add.textContent = layer === 'walk' || layer === 'holes' || layer === 'occluders' ? `Draw a new ${layer === 'walk' ? 'walkable area' : layer === 'holes' ? 'hole' : 'occluder'}` : `Add ${{ links: 'a link', anchors: 'an anchor', hotspots: 'a hotspot', lights: 'a light', props: 'a prop' }[layer as string] ?? 'one'}`;
  $('walk').className = mode === 'walk' ? 'on' : '';

  const item = $('item');
  const r = selected ? resolve(selected) : null;
  if (!selected || !r || r.get() === undefined) {
    item.replaceChildren(el('p', { class: 'muted', textContent: 'Nothing selected. Click a handle.' }));
    return;
  }
  const [l, a] = selected.split(':') as [Layer, string];
  const kids: Node[] = [el('h3', { textContent: selected.replace(/:/g, ' · ') })];
  if (r.rename) {
    const name = el('input', { type: 'text', value: a, title: 'name' });
    name.onchange = () => {
      remember();
      r.rename?.(name.value.trim());
      changed();
      renderSide();
    };
    kids.push(el('label', {}, 'name ', name));
  }
  if (l === 'props') {
    const pl = r.get() as PropPlacement;
    const pick = el('select', {}, el('option', { value: '', textContent: '(no cut-out: paint or a bare mark)' }), ...PROP_NAMES.map((n) => el('option', { value: n, textContent: n, selected: pl.prop === n })));
    pick.onchange = () => {
      remember();
      if (pick.value) pl.prop = pick.value;
      else delete pl.prop;
      void loadProps().then(() => (changed(), renderSide()));
    };
    kids.push(el('label', {}, 'cut-out ', pick));
    const paint = el('button', { textContent: 'Draw a painted patch' });
    paint.onclick = () => {
      mode = 'draw';
      drawing = [];
      renderSide();
    };
    kids.push(paint);
  }
  const json = el('textarea', { value: JSON.stringify(r.get(), null, 1).replace(/\[\s+(-?\d+),\s+(-?\d+)\s+\]/g, '[$1, $2]'), spellcheck: false, rows: 12 });
  const err = el('p', { class: 'warn' });
  json.onchange = () => {
    try {
      const v = JSON.parse(json.value) as unknown;
      remember();
      r.put(v);
      err.textContent = '';
      void loadProps().then(() => changed());
    } catch (e) {
      err.textContent = String(e);
    }
  };
  const del = el('button', { class: 'danger', textContent: 'Delete' });
  del.onclick = () => {
    remember();
    r.remove();
    selected = null;
    changed();
    renderSide();
  };
  kids.push(json, err, del);
  item.replaceChildren(...kids);
}

const PROP_NAMES = Object.keys(import.meta.glob('../assets/props/*.webp'))
  .map((p) => p.replace(/^.*\/|\.webp$/g, ''))
  .sort();

// ---------------------------------------------------------------- the mouse

let drag: Handle | null = null;
let pan: { x: number; y: number } | null = null;
let moved = false;

function pick(x: number, y: number): Handle | null {
  let best: Handle | null = null;
  let bestD = 12;
  for (const h of handles()) {
    if (h.layer !== layer) continue;
    const s = toScreen(h.p);
    const d = Math.hypot(s[0] - x, s[1] - y);
    if (d < bestD) {
      best = h;
      bestD = d;
    }
  }
  return best;
}

function finishDrawing(): void {
  if (drawing.length >= 3) {
    remember();
    const poly = drawing.map((p) => [round(p[0]), round(p[1])] as Pt);
    if (layer === 'walk') data.walk.push(poly);
    else if (layer === 'holes') (data.holes ??= []).push(poly);
    else if (layer === 'occluders') data.occluders.push({ poly, base: Math.max(...poly.map((p) => p[1])) });
    else if (layer === 'props' && selected) ((resolve(selected)?.get() as PropPlacement).paint ??= []).push(poly);
    if (layer !== 'props') selected = `${layer}:${(layer === 'walk' ? data.walk : layer === 'holes' ? (data.holes as Pt[][]) : data.occluders).length - 1}`;
  }
  drawing = [];
  mode = 'edit';
  changed();
  renderSide();
}

canvas.addEventListener('contextmenu', (e) => e.preventDefault());
canvas.addEventListener('pointerdown', (e) => {
  try {
    canvas.setPointerCapture(e.pointerId);
  } catch {
    /* a scripted pointer has nothing to capture */
  }
  moved = false;
  const p = toPlate(e.offsetX, e.offsetY);
  if (e.button !== 0 || e.shiftKey) {
    pan = { x: e.offsetX - view.x, y: e.offsetY - view.y };
    return;
  }
  if (mode === 'draw') {
    drawing.push(p);
    draw();
    return;
  }
  if (mode === 'walk') {
    grid = gridStale || !grid ? new WalkGrid(data) : grid;
    gridStale = false;
    if (!routeFrom) {
      routeFrom = grid.nearest(p);
      route = null;
    } else {
      route = grid.route(routeFrom, grid.nearest(p));
      $('help').textContent = route ? `A route in ${route.length} stretch${route.length === 1 ? '' : 'es'}. Click again for another.` : 'No route: the two points are in areas that no link joins.';
      routeFrom = null;
    }
    draw();
    return;
  }
  const h = pick(e.offsetX, e.offsetY);
  if (h && e.altKey && h.remove) {
    remember();
    h.remove();
    changed();
    renderSide();
    return;
  }
  if (h) {
    remember();
    drag = h;
    if (selected !== h.key) {
      selected = h.key;
      renderSide();
    }
  } else {
    pan = { x: e.offsetX - view.x, y: e.offsetY - view.y };
  }
  draw();
});
canvas.addEventListener('pointermove', (e) => {
  mouse = toPlate(e.offsetX, e.offsetY);
  if (pan) {
    view.x = e.offsetX - pan.x;
    view.y = e.offsetY - pan.y;
    moved = true;
  } else if (drag) {
    drag.set(mouse[0], mouse[1]);
    moved = true;
    gridStale = true;
  }
  canvas.style.cursor = drag ? 'grabbing' : mode !== 'edit' ? 'crosshair' : pick(e.offsetX, e.offsetY) ? 'grab' : 'default';
  draw();
});
canvas.addEventListener('pointerup', () => {
  if (drag) {
    if (moved) {
      changed();
      renderSide();
    } else undo.pop();
  } else if (pan && !moved && mode === 'edit' && selected) {
    selected = null;
    renderSide();
    draw();
  }
  drag = null;
  pan = null;
});
canvas.addEventListener('dblclick', (e) => {
  if (mode === 'draw') {
    drawing.pop(); // the second click of the double-click
    finishDrawing();
    return;
  }
  if (mode !== 'edit') return;
  // Add a corner on the nearest edge of a polygon in this layer.
  const p = toPlate(e.offsetX, e.offsetY);
  const lists: Array<[string, Pt[]]> = [];
  if (layer === 'walk') data.walk.forEach((poly, i) => lists.push([`walk:${i}`, poly]));
  else if (layer === 'holes') (data.holes ?? []).forEach((poly, i) => lists.push([`holes:${i}`, poly]));
  else if (layer === 'occluders') data.occluders.forEach((o, i) => lists.push([`occluders:${i}`, o.poly]));
  else if (layer === 'props') for (const [ov, list] of Object.entries(data.props)) list.forEach((pl, i) => (pl.paint ?? []).forEach((poly) => lists.push([`props:${ov}:${i}`, poly])));
  let best: { poly: Pt[]; at: number; d: number; key: string } | null = null;
  for (const [key, poly] of lists)
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i] as Pt;
      const b = poly[(i + 1) % poly.length] as Pt;
      const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / ((b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2 || 1)));
      const d = Math.hypot(a[0] + t * (b[0] - a[0]) - p[0], a[1] + t * (b[1] - a[1]) - p[1]);
      if (!best || d < best.d) best = { poly, at: i + 1, d, key };
    }
  if (best && best.d * view.k < 14) {
    remember();
    best.poly.splice(best.at, 0, [round(p[0]), round(p[1])]);
    selected = best.key;
    changed();
    renderSide();
  }
});
canvas.addEventListener(
  'wheel',
  (e) => {
    e.preventDefault();
    const k = Math.max(0.1, Math.min(4, view.k * Math.exp(-e.deltaY * 0.0015)));
    const p = toPlate(e.offsetX, e.offsetY);
    view.k = k;
    view.x = e.offsetX - p[0] * k;
    view.y = e.offsetY - p[1] * k;
    draw();
  },
  { passive: false },
);

window.addEventListener('keydown', (e) => {
  if (e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
  if (e.key === 'Enter' && mode === 'draw') finishDrawing();
  else if (e.key === 'Escape') {
    mode = 'edit';
    drawing = [];
    routeFrom = null;
    route = null;
    renderSide();
    draw();
  } else if (e.key === 'z' && (e.metaKey || e.ctrlKey)) {
    const prev = undo.pop();
    if (!prev) return;
    data = JSON.parse(prev) as PlateData;
    selected = null;
    changed();
    renderSide();
  } else if (e.key === 'f') {
    fit();
    draw();
  } else if (/^[1-8]$/.test(e.key)) {
    layer = LAYERS[Number(e.key) - 1] as Layer;
    shown.add(layer);
    selected = null;
    renderSide();
    draw();
  }
});
window.addEventListener('resize', draw);

// ---------------------------------------------------------------- buttons

$('add').onclick = () => {
  const c = toPlate(canvas.clientWidth / 2, canvas.clientHeight / 2).map(round) as Pt;
  if (layer === 'walk' || layer === 'holes' || layer === 'occluders') {
    mode = 'draw';
    drawing = [];
    renderSide();
    return;
  }
  remember();
  const fresh = (table: Record<string, unknown>, stem: string): string => {
    let n = 1;
    while (table[`${stem}${n}`]) n++;
    return `${stem}${n}`;
  };
  if (layer === 'links') selected = `links:${(data.links ??= []).push({ a: c, b: [c[0] + 150, c[1] - 150], label: 'Through' }) - 1}`;
  else if (layer === 'anchors') {
    const name = fresh(data.anchors, 'place');
    data.anchors[name] = { at: c, stand: [c[0] + round(data.figure * 0.55), c[1] + round(data.figure * 0.3)] };
    selected = `anchors:${name}`;
  } else if (layer === 'hotspots') {
    const name = fresh(data.hotspots, 'thing');
    data.hotspots[name] = { at: c, r: 120, stand: [c[0], c[1] + 160] };
    selected = `hotspots:${name}`;
  } else if (layer === 'lights') selected = `lights:${data.lights.push({ at: c, r: 360, kind: 'lamp' }) - 1}`;
  else {
    const ov = window.prompt('Which overlay (a v1 flag or overlay id, as in src/v2/game/world.ts)?', selected?.startsWith('props:') ? selected.split(':')[1] : '');
    if (!ov) return void undo.pop();
    selected = `props:${ov}:${(data.props[ov] ??= []).push({ at: c }) - 1}`;
  }
  changed();
  renderSide();
};
$('walk').onclick = () => {
  mode = mode === 'walk' ? 'edit' : 'walk';
  routeFrom = null;
  route = null;
  renderSide();
  draw();
};
$('cells').onchange = draw;
$('ghosts').onchange = draw;
$('revert').onclick = () => {
  if (!window.confirm('Throw away the draft and go back to the file in the repository?')) return;
  localStorage.removeItem(DRAFT + id);
  void open(id);
};
const pretty = (): string =>
  `${JSON.stringify(data, null, 2)
    .replace(/\[\s+(-?[\d.]+),\s+(-?[\d.]+)\s+\]/g, '[$1, $2]')
    .replace(/\[\s+((?:\[-?[\d.]+, -?[\d.]+\],?\s*)+)\]/g, (_m, inner: string) => `[${inner.trim().replace(/\s+/g, ' ')}]`)}\n`;
$('download').onclick = () => {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([pretty()], { type: 'application/json' }));
  a.download = `${id}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  $('dirty').textContent = `saved as ${id}.json: put it in src/v2/content/plates/`;
};
$('copy').onclick = () => {
  void navigator.clipboard.writeText(pretty()).then(
    () => ($('dirty').textContent = 'JSON copied'),
    () => ($('dirty').textContent = 'the browser refused the clipboard: use Download'),
  );
};

const plateSelect = $<HTMLSelectElement>('plate');
plateSelect.append(...LOC_IDS.map((l) => el('option', { value: l, textContent: `${l.toUpperCase()} · ${LOCATIONS[l].name}` })));
plateSelect.onchange = () => void open(plateSelect.value as LocId);
const start = new URLSearchParams(location.search).get('plate');
if (start && (LOC_IDS as readonly string[]).includes(start)) plateSelect.value = start;
void open(plateSelect.value as LocId).then(() => changed());

// For anyone poking at the console, and for checking the page from a script.
(window as unknown as { annotate: unknown }).annotate = { data: () => data, json: pretty, handles, select: (k: string) => ((selected = k), renderSide(), draw()), layer: (l: Layer) => ((layer = l), renderSide(), draw()) };
