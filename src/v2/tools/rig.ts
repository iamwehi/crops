/**
 * The rig tool: for each cut-out, where the hips are, where the legs part, where the feet
 * stand, what sways (hair, a coat tail, a scarf) and, on the portrait, where the eyes are so
 * they can blink. The preview is the game's own Figure and the game's own portrait drawing,
 * so what moves here is what moves there. Writes nothing: "Download" gives rigs.json for
 * src/v2/content/, and a draft is kept in localStorage.
 */
import * as THREE from 'three';
import { CAST, RULER_FIGURE } from '../content/cast';
import { figureUrl, portraitUrl } from '../content/plates';
import { RIGS } from '../content/rigs';
import { DEFAULT_RIG, Figure, type Rig } from '../view/figure';
import { drawPortrait, type Eye } from '../view/portrait';

const DRAFT = 'crops2.rigs';
const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;
const round = (n: number, d = 3): number => Number(n.toFixed(d));

const original = JSON.stringify(RIGS);
let rigs = JSON.parse(localStorage.getItem(DRAFT) ?? original) as Record<string, Partial<Rig>>;
/** Change-state drawings (docs/shotlist.md section 4): a rig of their own is optional, the plain one is the fallback. */
const VARIANTS: Record<string, string> = { 'noor-plain': 'Noor, no basket', 'brandt-sash': 'Brandt, sash' };
const EXTRA: Record<string, string> = { [RULER_FIGURE]: 'The Ruler', ...VARIANTS };
const nameOf = (id: string): string => EXTRA[id] ?? CAST[id]?.name ?? id;
const ids = [...new Set([RULER_FIGURE, ...Object.keys(CAST).filter((id) => CAST[id]?.drawn), ...Object.keys(VARIANTS)])].filter((id) => figureUrl(id) && portraitUrl(id));
let who = new URLSearchParams(location.search).get('who') ?? ids[0] ?? 'ruler';
if (!ids.includes(who)) who = ids[0] as string;

let figureImg: HTMLImageElement | null = null;
let portraitImg: HTMLImageElement | null = null;
let selectedSway = -1;

const rig = (): Rig => {
  const r: Rig = { ...DEFAULT_RIG, ...(rigs[who] ?? {}), sway: (rigs[who]?.sway ?? []).map((s) => [...s] as [number, number, number, number]) };
  if (rigs[who]?.eyes) r.eyes = (rigs[who]?.eyes ?? []).map((e) => [...e] as Eye);
  return r;
};
function put(next: Partial<Rig>): void {
  const merged = { ...rig(), ...next };
  const out: Partial<Rig> = { hip: round(merged.hip), split: round(merged.split), foot: round(merged.foot), sway: merged.sway.map((s) => s.map((v) => round(v, 4)) as [number, number, number, number]) };
  if (merged.eyes?.length) out.eyes = merged.eyes.map((e) => (e[4] ? [round(e[0], 4), round(e[1], 4), round(e[2], 4), round(e[3], 4), Math.round(e[4])] : [round(e[0], 4), round(e[1], 4), round(e[2], 4), round(e[3], 4)]) as Eye);
  rigs[who] = out;
  localStorage.setItem(DRAFT, JSON.stringify(rigs));
  rebuild();
  renderSide();
  drawSheet();
  drawFace(0);
}

function image(url: string): Promise<HTMLImageElement> {
  return new Promise((res, rej) => {
    const im = new Image();
    im.onload = () => res(im);
    im.onerror = rej;
    im.src = url;
  });
}

// ---------------------------------------------------------------- the drawing, with its lines

const sheet = $<HTMLCanvasElement>('sheet');
const sctx = sheet.getContext('2d') as CanvasRenderingContext2D;
/** The drawing's box on the sheet canvas, in CSS pixels. */
let box = { x: 0, y: 0, w: 1, h: 1 };

function drawSheet(): void {
  const dpr = window.devicePixelRatio || 1;
  const W = sheet.clientWidth;
  const H = sheet.clientHeight;
  sheet.width = W * dpr;
  sheet.height = H * dpr;
  sctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  sctx.fillStyle = '#2b2622';
  sctx.fillRect(0, 0, W, H);
  if (!figureImg) return;
  const k = Math.min((W - 40) / figureImg.width, (H - 40) / figureImg.height);
  box = { w: figureImg.width * k, h: figureImg.height * k, x: (W - figureImg.width * k) / 2, y: (H - figureImg.height * k) / 2 };
  sctx.drawImage(figureImg, box.x, box.y, box.w, box.h);
  const r = rig();
  const yOf = (v: number): number => box.y + box.h * (1 - v);
  const xOf = (u: number): number => box.x + box.w * u;
  const line = (x0: number, y0: number, x1: number, y1: number, color: string, text: string): void => {
    sctx.strokeStyle = color;
    sctx.lineWidth = 2;
    sctx.setLineDash([8, 5]);
    sctx.beginPath();
    sctx.moveTo(x0, y0);
    sctx.lineTo(x1, y1);
    sctx.stroke();
    sctx.setLineDash([]);
    sctx.fillStyle = color;
    sctx.font = '12px system-ui, sans-serif';
    sctx.fillText(text, x0 + 4, y0 - 5);
  };
  line(box.x - 14, yOf(r.hip), box.x + box.w + 14, yOf(r.hip), '#6fb7ff', 'hips');
  line(box.x - 14, yOf(r.foot), box.x + box.w + 14, yOf(r.foot), '#5fd38a', 'feet');
  line(xOf(r.split), yOf(r.hip), xOf(r.split), box.y + box.h + 8, '#f0c04a', 'legs part');
  r.sway.forEach((s, i) => {
    sctx.strokeStyle = i === selectedSway ? '#fff' : '#d77bff';
    sctx.lineWidth = i === selectedSway ? 3 : 2;
    sctx.beginPath();
    // The shader measures distance in drawing fractions, so the circle is an ellipse on a tall drawing.
    sctx.ellipse(xOf(s[0]), yOf(s[1]), s[2] * box.w, s[2] * box.h, 0, 0, Math.PI * 2);
    sctx.stroke();
    sctx.fillStyle = '#d77bff';
    sctx.beginPath();
    sctx.arc(xOf(s[0]), yOf(s[1]), 5, 0, Math.PI * 2);
    sctx.fill();
    sctx.fillText(`sway ${i + 1}`, xOf(s[0]) + 8, yOf(s[1]) - 8);
  });
}

type Grab = { kind: 'hip' | 'foot' | 'split' } | { kind: 'sway' | 'radius'; i: number };
let grab: Grab | null = null;

function grabAt(x: number, y: number): Grab | null {
  const r = rig();
  const yOf = (v: number): number => box.y + box.h * (1 - v);
  const xOf = (u: number): number => box.x + box.w * u;
  for (let i = 0; i < r.sway.length; i++) {
    const s = r.sway[i] as [number, number, number, number];
    if (Math.hypot(x - xOf(s[0]), y - yOf(s[1])) < 10) return { kind: 'sway', i };
  }
  for (let i = 0; i < r.sway.length; i++) {
    const s = r.sway[i] as [number, number, number, number];
    const d = Math.hypot((x - xOf(s[0])) / (s[2] * box.w), (y - yOf(s[1])) / (s[2] * box.h));
    if (Math.abs(d - 1) < 0.12) return { kind: 'radius', i };
  }
  if (Math.abs(y - yOf(r.hip)) < 7) return { kind: 'hip' };
  if (Math.abs(y - yOf(r.foot)) < 7) return { kind: 'foot' };
  if (Math.abs(x - xOf(r.split)) < 7 && y > yOf(r.hip)) return { kind: 'split' };
  return null;
}

sheet.addEventListener('pointerdown', (e) => {
  grab = grabAt(e.offsetX, e.offsetY);
  selectedSway = grab && 'i' in grab ? grab.i : -1;
  renderSide();
  drawSheet();
});
sheet.addEventListener('pointermove', (e) => {
  if (!grab) {
    const g = grabAt(e.offsetX, e.offsetY);
    sheet.style.cursor = !g ? 'default' : g.kind === 'split' ? 'ew-resize' : g.kind === 'hip' || g.kind === 'foot' ? 'ns-resize' : 'grab';
    return;
  }
  const u = Math.max(0, Math.min(1, (e.offsetX - box.x) / box.w));
  const v = Math.max(0, Math.min(1, 1 - (e.offsetY - box.y) / box.h));
  const r = rig();
  const g: Grab = grab;
  if (!('i' in g)) {
    if (g.kind === 'hip') put({ hip: Math.max(0.2, Math.min(0.7, v)) });
    else if (g.kind === 'foot') put({ foot: Math.min(0.15, v) });
    else put({ split: u });
  } else {
    const s = r.sway[g.i] as [number, number, number, number];
    if (g.kind === 'sway') (s[0] = u), (s[1] = v);
    else s[2] = Math.max(0.03, Math.min(0.6, Math.hypot(u - s[0], v - s[1])));
    put({ sway: r.sway });
  }
});
window.addEventListener('pointerup', () => (grab = null));

// ---------------------------------------------------------------- the live figure

const live = $<HTMLCanvasElement>('live');
const renderer = new THREE.WebGLRenderer({ canvas: live, antialias: true, alpha: true });
const scene = new THREE.Scene();
const HALF = 150; // half the width of the floor shown, in the game's units
const camera = new THREE.OrthographicCamera(-HALF, HALF, 330, -30, -10, 10);
let figure: Figure | null = null;
let texture: THREE.Texture | null = null;
const HEIGHT = 330;

function rebuild(): void {
  if (!texture) return;
  const walking = $<HTMLInputElement>('walking').checked;
  const at: [number, number] = figure ? [figure.pos[0], figure.pos[1]] : [0, 0];
  if (figure) {
    scene.remove(figure.group);
    figure.dispose();
  }
  figure = new Figure(who, texture, HEIGHT, rig());
  figure.place(walking ? at : [0, 0]);
  scene.add(figure.group);
  if (walking) stroll();
}
function stroll(): void {
  if (!figure) return;
  const f = figure;
  const to: [number, number] = f.pos[0] > 0 ? [-(HALF - 90), 0] : [HALF - 90, 0];
  f.face(to[0] - f.pos[0]);
  f.follow([{ points: [[f.pos[0], 0], to] }], () => {
    if (figure === f && $<HTMLInputElement>('walking').checked) stroll();
  });
}
$('walking').onchange = () => {
  if (!figure) return;
  if ($<HTMLInputElement>('walking').checked) stroll();
  else {
    figure.stop();
    figure.place([0, 0]);
  }
};

let last = performance.now();
let time = 0;
function frame(now: number): void {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  time += dt;
  const w = live.clientWidth;
  const h = live.clientHeight;
  if (live.width !== w * devicePixelRatio || live.height !== h * devicePixelRatio) renderer.setSize(w, h, false);
  renderer.setPixelRatio(devicePixelRatio);
  // Square units whatever the shape of the column: the floor sits a little above the bottom edge.
  const tall = (2 * HALF * h) / Math.max(1, w);
  const low = Math.min(tall * 0.3, Math.max(40, (tall - HEIGHT) / 2));
  camera.top = tall - low;
  camera.bottom = -low;
  camera.updateProjectionMatrix();
  figure?.update(dt, time);
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}

// ---------------------------------------------------------------- the portrait and its eyes

const face = $<HTMLCanvasElement>('face');
const fctx = face.getContext('2d') as CanvasRenderingContext2D;
const SIZE = 384;
let eyeGrab: { i: number; part: 'move' | 'rx' | 'ry'; dx: number; dy: number } | null = null;
let selectedEye = 0;
let hideBox = false;

function drawFace(blink: number): void {
  if (!portraitImg) return;
  const eyes = rig().eyes;
  drawPortrait(fctx, portraitImg, eyes, blink, SIZE);
  if (!eyes || hideBox) return;
  eyes.forEach((e, i) => {
    fctx.save();
    fctx.translate(e[0] * SIZE, e[1] * SIZE);
    fctx.rotate(((e[4] ?? 0) * Math.PI) / 180);
    fctx.strokeStyle = i === selectedEye ? '#ffd27a' : '#6fb7ff';
    fctx.fillStyle = fctx.strokeStyle;
    fctx.lineWidth = 1.5;
    fctx.beginPath();
    fctx.ellipse(0, 0, e[2] * SIZE, e[3] * SIZE, 0, 0, Math.PI * 2);
    fctx.stroke();
    fctx.fillRect(e[2] * SIZE - 3, -3, 6, 6);
    fctx.fillRect(-3, e[3] * SIZE - 3, 6, 6);
    fctx.restore();
  });
}
function blinkOnce(): void {
  hideBox = true;
  drawFace(1);
  setTimeout(() => drawFace(0.5), 70);
  setTimeout(() => {
    hideBox = false;
    drawFace(0);
  }, 400);
}
const facePos = (e: PointerEvent): [number, number] => [e.offsetX / face.clientWidth, e.offsetY / face.clientHeight];
/** A press, in the eye's own tilted frame, as fractions of the square. */
function inEye(e: Eye, x: number, y: number): [number, number] {
  const a = (-(e[4] ?? 0) * Math.PI) / 180;
  const dx = x - e[0];
  const dy = y - e[1];
  return [dx * Math.cos(a) - dy * Math.sin(a), dx * Math.sin(a) + dy * Math.cos(a)];
}
face.addEventListener('pointerdown', (ev) => {
  const [x, y] = facePos(ev);
  const eyes = rig().eyes ?? [];
  const near = 9 / SIZE;
  for (let i = 0; i < eyes.length; i++) {
    const e = eyes[i] as Eye;
    const [lx, ly] = inEye(e, x, y);
    const part = Math.hypot(lx - e[2], ly) < near ? 'rx' : Math.hypot(lx, ly - e[3]) < near ? 'ry' : (lx / e[2]) ** 2 + (ly / e[3]) ** 2 < 1 ? 'move' : null;
    if (!part) continue;
    eyeGrab = { i, part, dx: x - e[0], dy: y - e[1] };
    selectedEye = i;
    renderSide();
    drawFace(0);
    return;
  }
  if (eyes.length >= 2) return;
  // A press on bare face puts a lid there.
  selectedEye = eyes.length;
  put({ eyes: [...eyes, [x, y, 0.045, 0.022]] });
  eyeGrab = { i: selectedEye, part: 'move', dx: 0, dy: 0 };
});
face.addEventListener('pointermove', (ev) => {
  const eyes = rig().eyes;
  const e = eyeGrab && eyes ? eyes[eyeGrab.i] : undefined;
  if (!eyeGrab || !eyes || !e) return;
  const [x, y] = facePos(ev);
  const [lx, ly] = inEye(e, x, y);
  if (eyeGrab.part === 'rx') e[2] = Math.max(0.01, Math.abs(lx));
  else if (eyeGrab.part === 'ry') e[3] = Math.max(0.006, Math.abs(ly));
  else {
    e[0] = Math.min(1, Math.max(0, x - eyeGrab.dx));
    e[1] = Math.min(1, Math.max(0, y - eyeGrab.dy));
  }
  put({ eyes });
});
window.addEventListener('pointerup', () => (eyeGrab = null));
$('blink').onclick = blinkOnce;
$('noeyes').onclick = () => put({ eyes: [] });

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
  $('cast').replaceChildren(
    ...ids.map((id) => {
      const b = el('button', { class: `${id === who ? 'on' : ''}${rigs[id] ? ' has' : ''}`, textContent: nameOf(id) });
      b.onclick = () => void open(id);
      return b;
    }),
  );
  const r = rig();
  const sways = r.sway.map((s, i) => {
    const amp = el('input', { type: 'range', min: '0', max: '0.02', step: '0.0005', value: String(s[3]) });
    amp.oninput = () => {
      s[3] = Number(amp.value);
      selectedSway = i;
      put({ sway: r.sway });
    };
    const del = el('button', { class: 'danger', textContent: '×', title: 'remove' });
    del.onclick = () => {
      r.sway.splice(i, 1);
      selectedSway = -1;
      put({ sway: r.sway });
    };
    return el('div', { class: `sway${i === selectedSway ? ' on' : ''}` }, el('span', { textContent: `sway ${i + 1}` }), amp, el('span', { class: 'muted', textContent: s[3].toFixed(4) }), del);
  });
  const add = el('button', { textContent: 'Add something that sways', disabled: r.sway.length >= 4 });
  add.onclick = () => {
    r.sway.push([0.5, 0.9, 0.12, 0.004]);
    selectedSway = r.sway.length - 1;
    put({ sway: r.sway });
  };
  $('sways').replaceChildren(...sways, add);
  const eyes = r.eyes ?? [];
  $('eyes').replaceChildren(
    ...eyes.map((e, i) => {
      const tilt = el('input', { type: 'range', min: '-40', max: '40', step: '1', value: String(e[4] ?? 0), title: 'tilt' });
      tilt.oninput = () => {
        e[4] = Number(tilt.value);
        selectedEye = i;
        put({ eyes });
      };
      const del = el('button', { class: 'danger', textContent: '×', title: 'remove' });
      del.onclick = () => {
        eyes.splice(i, 1);
        selectedEye = 0;
        put({ eyes });
      };
      return el('div', { class: `sway${i === selectedEye ? ' on' : ''}` }, el('span', { textContent: `eye ${i + 1}` }), tilt, el('span', { class: 'muted', textContent: `${e[4] ?? 0}°` }), del);
    }),
  );
  $('json').textContent = JSON.stringify(rigs[who] ?? {}, null, 0).replace(/,"/g, ', "');
  $('dirty').textContent = JSON.stringify(rigs) === original ? 'matches the file' : 'draft differs from the file';
}

const pretty = (): string => `{\n${ids
  .filter((id) => rigs[id])
  .map((id) => `  ${JSON.stringify(id)}: ${JSON.stringify(rigs[id]).replace(/,"/g, ', "').replace(/":/g, '": ')}`)
  .join(',\n')}\n}\n`;
$('download').onclick = () => {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([pretty()], { type: 'application/json' }));
  a.download = 'rigs.json';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  $('dirty').textContent = 'saved as rigs.json: put it in src/v2/content/';
};
$('copy').onclick = () => {
  void navigator.clipboard.writeText(pretty()).then(
    () => ($('dirty').textContent = 'JSON copied'),
    () => ($('dirty').textContent = 'the browser refused the clipboard: use Download'),
  );
};
$('revert').onclick = () => {
  if (!window.confirm('Throw away the draft and go back to rigs.json in the repository?')) return;
  localStorage.removeItem(DRAFT);
  rigs = JSON.parse(original) as Record<string, Partial<Rig>>;
  put({});
};
$('reset').onclick = () => {
  delete rigs[who];
  localStorage.setItem(DRAFT, JSON.stringify(rigs));
  selectedSway = -1;
  rebuild();
  renderSide();
  drawSheet();
  drawFace(0);
};

async function open(id: string): Promise<void> {
  who = id;
  selectedSway = -1;
  const f = await (figureUrl(id) as Promise<string>);
  const p = await (portraitUrl(id) as Promise<string>);
  [figureImg, portraitImg] = await Promise.all([image(f), image(p)]);
  texture?.dispose();
  texture = await new THREE.TextureLoader().loadAsync(f);
  texture.colorSpace = THREE.SRGBColorSpace;
  if (figure) {
    scene.remove(figure.group);
    figure.dispose();
    figure = null;
  }
  rebuild();
  renderSide();
  drawSheet();
  drawFace(0);
}

window.addEventListener('resize', drawSheet);
void open(who);
requestAnimationFrame(frame);
(window as unknown as { rigTool: unknown }).rigTool = { rigs: () => rigs, json: pretty, open, put, blink: blinkOnce, face: drawFace };
