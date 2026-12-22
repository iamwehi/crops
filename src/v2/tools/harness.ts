/**
 * The screenshot harness. Plays the fixture runs headlessly, picks the smallest set of
 * mornings that between them show every overlay, every place a person can be standing and
 * every kind of weather, and renders all five locations for each, next to the locked plate.
 *
 * Each picture gets a number: the correlation of its brightness pattern with the locked
 * plate (1 = the same picture, 0 = unrelated). Grading and figures lower it a little; a wrong,
 * shifted or black plate lowers it a lot (below 0.5 is flagged; night sits around 0.65).
 */
import { loadStory } from '../../content';
import { CAST } from '../content/cast';
import { DIALOGUE } from '../content/dialogue';
import { RIGS } from '../content/rigs';
import { LOC_IDS, LOCATIONS, SEASONS, type LocId } from '../content/stage';
import { AutoPlayer } from '../game/autoplay';
import fixtures from '../game/fixtures.json';
import { Game } from '../game/game';
import { buildScript } from '../game/scaffold';
import { weatherFor, type Weather } from '../game/world';
import { Stage } from '../view/stage';

interface Shot {
  people: Array<{ who: string; anchor: string; slot?: number; look?: string }>;
  overlays: Array<{ id: string; label: string }>;
}
interface Morning {
  label: string;
  hour: number;
  weather: Weather;
  shots: Record<LocId, Shot>;
  tokens: Set<string>;
  why: string[];
  /** After the walkaway: the Ruler is no longer on any plate. */
  after: boolean;
}

const W = 1104;
const H = 603;
const story = loadStory();
const script = buildScript(story, DIALOGUE);
const $ = <T extends HTMLElement>(sel: string): T => document.querySelector(sel) as T;
const status = $('#status');

function capture(g: Game, label: string, after = false): Morning {
  const weather = weatherFor(g.state, after);
  const shots = {} as Record<LocId, Shot>;
  const tokens = new Set<string>([`weather: ${weather}`]);
  for (const loc of LOC_IDS) {
    const people = g.people(loc).map((p) => ({ who: p.who, anchor: p.anchor, slot: p.slot, look: p.look }));
    const overlays = g.overlays(loc).map((o) => ({ id: o.id, label: o.label }));
    shots[loc] = { people, overlays };
    for (const p of people) tokens.add(`${CAST[p.who]?.name ?? p.who}${p.look && p.look !== p.who ? ` (${p.look})` : ''} at ${LOCATIONS[loc].short} (${p.anchor})`);
    for (const o of overlays) tokens.add(`${o.label} at ${LOCATIONS[loc].short}`);
  }
  return { label, hour: after ? 17 : g.hour, weather, shots, tokens, why: [], after };
}

/** Every morning of every fixture run, and every run's city after the walkaway. */
function mornings(): Morning[] {
  const all: Morning[] = [];
  fixtures.runs.forEach((r, i) => {
    const g = Game.fresh(story, script, r.seed);
    g.forceChecks = 'pass';
    new AutoPlayer(g, {
      explore: false,
      onDay: (game) => {
        const st = game.staging;
        if (st) all.push(capture(game, `Day ${st.day}, ${SEASONS[st.season]?.toLowerCase()}: the morning of "${st.arc}" (run ${i})`));
      },
    }).play(r.choices.split(' '));
    all.push(capture(g, `After the walkaway (run ${i})`, true));
  });
  return all;
}

/** Greedy cover: keep taking the morning that shows the most not yet shown. */
function choose(all: Morning[]): { picked: Morning[]; total: number } {
  const need = new Set<string>();
  for (const m of all) for (const t of m.tokens) need.add(t);
  const total = need.size;
  const picked: Morning[] = [];
  const take = (m: Morning): void => {
    m.why = [...m.tokens].filter((t) => need.has(t));
    for (const t of m.why) need.delete(t);
    picked.push(m);
  };
  if (all[0]) take(all[0]);
  while (need.size) {
    let best: Morning | null = null;
    let gain = 0;
    for (const m of all) {
      let n = 0;
      for (const t of m.tokens) if (need.has(t)) n++;
      if (n > gain) {
        gain = n;
        best = m;
      }
    }
    if (!best) break;
    take(best);
  }
  return { picked, total };
}

function image(url: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

/** Brightness of an image on a small grid. */
function luma(img: CanvasImageSource): Float32Array {
  const c = document.createElement('canvas');
  c.width = 96;
  c.height = 54;
  const ctx = c.getContext('2d', { willReadFrequently: true }) as CanvasRenderingContext2D;
  ctx.drawImage(img, 0, 0, c.width, c.height);
  const d = ctx.getImageData(0, 0, c.width, c.height).data;
  const out = new Float32Array(c.width * c.height);
  for (let i = 0; i < out.length; i++) out[i] = 0.299 * (d[i * 4] as number) + 0.587 * (d[i * 4 + 1] as number) + 0.114 * (d[i * 4 + 2] as number);
  return out;
}

function correlation(a: Float32Array, b: Float32Array): number {
  let ma = 0;
  let mb = 0;
  for (let i = 0; i < a.length; i++) {
    ma += a[i] as number;
    mb += b[i] as number;
  }
  ma /= a.length;
  mb /= b.length;
  let sab = 0;
  let saa = 0;
  let sbb = 0;
  for (let i = 0; i < a.length; i++) {
    const x = (a[i] as number) - ma;
    const y = (b[i] as number) - mb;
    sab += x * y;
    saa += x * x;
    sbb += y * y;
  }
  return saa && sbb ? sab / Math.sqrt(saa * sbb) : 0;
}

async function main(): Promise<void> {
  status.textContent = 'Playing every fixture run…';
  await new Promise((r) => setTimeout(r, 30));
  const all = mornings();
  const { picked, total } = choose(all);
  // The same first morning at four hours: one plate has to serve them all.
  const first = all[0] as Morning;
  const hours: Morning[] = [6, 12, 18.5, 23].map((hour) => ({ ...first, hour, label: `Day 1 at ${hour}h`, why: ['one plate, four hours'] }));
  const rows = [...hours, ...picked];

  const canvas = $<HTMLCanvasElement>('#stage');
  canvas.style.width = `${W}px`;
  canvas.style.height = `${H}px`;
  const stage = new Stage(canvas, { talk: () => {}, look: () => {}, hover: () => {} }, RIGS);

  const table = $('#sheet');
  const head = document.createElement('tr');
  head.append(document.createElement('th'));
  const refs = {} as Record<LocId, Float32Array | null>;
  for (const loc of LOC_IDS) {
    const th = document.createElement('th');
    const ref = await image(`/refs/locked/plate-${loc}.png`);
    refs[loc] = ref ? luma(ref) : null;
    th.append(LOCATIONS[loc].name);
    if (ref) {
      ref.className = 'ref';
      th.append(ref);
    } else th.append(' (no locked plate found: run from the dev server)');
    head.append(th);
  }
  table.append(head);

  const cells = rows.map((m) => {
    const tr = document.createElement('tr');
    const th = document.createElement('th');
    th.className = 'row';
    th.innerHTML = `<b></b><small></small>`;
    (th.firstChild as HTMLElement).textContent = m.label;
    (th.lastChild as HTMLElement).textContent = `${m.weather}. Shown here first: ${m.why.join('; ') || 'nothing new'}`;
    tr.append(th);
    const tds = {} as Record<LocId, HTMLTableCellElement>;
    for (const loc of LOC_IDS) tr.append((tds[loc] = document.createElement('td')));
    table.append(tr);
    return tds;
  });

  let low = 0;
  let done = 0;
  const results: Array<{ row: string; loc: LocId; r: number | null }> = [];
  for (const loc of LOC_IDS) {
    await stage.setLocation(loc, 'entry');
    for (let i = 0; i < rows.length; i++) {
      const m = rows[i] as Morning;
      const shot = m.shots[loc];
      await stage.setPeople(shot.people.map((p) => ({ who: p.who, anchor: p.anchor, slot: p.slot, look: p.look, active: false, label: CAST[p.who]?.name ?? p.who })));
      await stage.setSpots(shot.overlays.map((o) => ({ id: o.id, label: o.label, kind: 'overlay' as const })));
      stage.setRulerShown(!m.after);
      stage.setHour(m.hour);
      stage.setWeather(m.weather);
      stage.overview();
      stage.frame(0.4);
      const url = stage.snapshot();
      const img = (await image(url)) as HTMLImageElement;
      const ref = refs[loc];
      const r = ref ? correlation(luma(img), ref) : null;
      results.push({ row: m.label, loc, r });
      const td = (cells[i] as Record<LocId, HTMLTableCellElement>)[loc];
      img.addEventListener('click', () => {
        $<HTMLImageElement>('#big img').src = url;
        $('#big').hidden = false;
      });
      const cap = document.createElement('small');
      cap.textContent = [shot.people.map((p) => `${CAST[p.who]?.name ?? p.who}${p.look && p.look !== p.who ? ` (${p.look.replace(`${p.who}-`, '')})` : ''}`).join(', ') || 'nobody', shot.overlays.map((o) => o.label).join(', ') || 'no overlays'].join(' · ');
      const score = document.createElement('i');
      if (r !== null) {
        score.textContent = r.toFixed(2);
        if (r < 0.5) {
          score.className = 'low';
          low++;
        }
      }
      td.append(img, score, cap);
      status.textContent = `Rendering ${++done} of ${rows.length * LOC_IDS.length}…`;
    }
  }
  status.textContent = `${rows.length} rows × ${LOC_IDS.length} locations. ${picked.length} mornings cover all ${total} distinct sights (overlays, people's places, weather) found in ${fixtures.runs.length} runs. ${low ? `${low} pictures correlate badly with their locked plate.` : 'Every picture matches its locked plate.'}`;
  canvas.hidden = true;
  (window as unknown as { harness: unknown }).harness = { rows: rows.length, sights: total, low, results };
}

$('#big').addEventListener('click', () => ($('#big').hidden = true));
main().catch((e) => {
  status.textContent = `Failed: ${(e as Error).message}`;
  console.error(e);
});
