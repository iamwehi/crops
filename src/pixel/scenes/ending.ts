/** After the Ruler: who sits down at the desk, what comes to the city, and whether the city can take it. All of it is the reign's own result, moving. */
import { PASS_MAX_MULTIPLIER, FAIL_MIN_MULTIPLIER, type VerdictId } from '../../engine/walkaway';
import type { Ended } from '../endings';
import { cityMap } from '../art/citymap';
import { drawPerson } from '../art/people';
import { blob, px } from '../art/paint';
import type { Sfx } from '../engine/audio';
import { drawText, measure } from '../engine/font';
import { airAt } from '../engine/gpu';
import { H, W, type Ctx } from '../engine/screen';
import { TILE } from '../world/maps';
import { C, plaque, type App, type Scene } from './app';
import { DISASTERS, chance, type Disaster, type Shot } from './disasters';
import { World, castOf, shadow, type Thing } from './world';

const LOOK: Record<string, string> = { Teo: 'teo', 'Councillor Brandt': 'brandt', 'Sergeant Dace': 'dace', Hollis: 'hollis', 'Castellan Systems': 'vale' };
const clamp = (v: number, a = 0, b = 1): number => Math.max(a, Math.min(b, v));

/** The blow as it is worked out, one thing at a time: the same sum as engine/catastrophe.ts, so the last figure is the true one. */
export interface Step { label: string; good: boolean; blow: number }
export function sum(held: Ended['impact']['held'], turned: Ended['impact']['turned'], end: number): Step[] {
  let raw = 1;
  const steps = [...held.map((f) => ({ f, good: true })), ...turned.map((f) => ({ f, good: false }))].map(({ f, good }) => ({ label: f.label.replace(/ [+-]\d or (more|less)$/, ''), good, blow: clamp((raw += good ? -f.strength : f.strength), 0.1, 2) }));
  if (steps.length) steps.at(-1)!.blow = end;
  return steps;
}
export const VERDICT = {
  passed: { word: 'PASSED', color: '#9ce070', line: 'The city walked on without you.' },
  shaken: { word: 'SHAKEN', color: '#ffd05c', line: 'It stood, but only just.' },
  failed: { word: 'FAILED', color: '#ff5a4c', line: 'What you left behind was used against it.' },
} as const;
/** What became of the city, for each thing that can come to it. A test is also failed when the blow was light but a tyrant ruled, so those lines blame neither. */
export const OUTCOME: Record<string, Record<VerdictId, string>> = {
  rebellion: {
    passed: "Brandt's people came out at night. By breakfast they had gone home.",
    shaken: "The rebels were beaten, street by street. Some streets still don't speak.",
    failed: 'By morning, one half of the city was hunting the other.',
  },
  war: {
    passed: "The empire's ships turned back. The bakers had never stopped baking.",
    shaken: 'The empire went home in the end. Half the harbor had burned.',
    failed: 'The city learned to salute. After a while nobody asked whose flag it was.',
  },
  'great-breach': {
    passed: 'The holes were closed in a day, by people nobody had to ask.',
    shaken: 'The lights came back after a week. Some of the ledgers never did.',
    failed: "Everyone's secrets were for sale by noon. Nobody ever got them back.",
  },
  'red-river': {
    passed: 'The tannery paid, the river cleared, and the children got well.',
    shaken: 'The river cleared in the end. Some of the children still cough.',
    failed: 'The river was declared clean. The poor quarter went on burying its children.',
  },
  'bank-run': {
    passed: 'The queues went home by supper. Every coin was where it should be.',
    shaken: 'The banks opened again after a month. Not everyone got everything back.',
    failed: 'The bank doors stayed shut. People sold their wedding rings for bread.',
  },
  'iron-ward': {
    passed: 'They gave orders until the next vote. Then the city sent them home.',
    shaken: 'They lost the next vote by a hair, and took a year to leave.',
    failed: 'There was no next vote. Citizens are called inputs now.',
  },
};
const INTRO = 4;
/** The black bar below covers this much, so the camera may go that far past the edge of the map. */
const LOW = 40;

/** One moment of a catastrophe, on the canvas the world is composed on. */
export function drawDisaster(lo: Ctx, w: World, s: Shot, t: number): void {
  w.air = airAt(s.hour, false, s.fog);
  w.dusk = s.hour >= 18;
  const j = (k: number): number => (s.shake ? (chance(Math.floor(t * 40), k) - 0.5) * s.shake : 0);
  w.begin(lo, s.things, j(1), j(2));
  w.light(lo, s.lights);
  lo.translate(-Math.round(w.cam.x + j(1)), -Math.round(w.cam.y + j(2)));
  s.over(lo);
  lo.setTransform(1, 0, 0, 1, 0, 0);
  if (s.torn) for (let i = 0; i < 9; i++) {
    const k = chance(i, Math.floor(t * 14));
    if (k > s.torn) continue;
    const [yy, h] = [Math.floor(chance(i, Math.floor(t * 14) + 50) * H), 2 + Math.floor(k * 14)];
    lo.drawImage(lo.canvas, 0, yy, W, h, Math.round((chance(i, Math.floor(t * 14) + 90) - 0.5) * 50), yy, W, h);
    if (i % 3 === 0) px(lo, i % 2 ? 'rgba(255,60,140,0.35)' : 'rgba(60,240,224,0.35)', 0, yy, W, h);
  }
}

export class EndingScene implements Scene {
  private part: 'after' | 'disaster' | 'test' = 'after';
  private t = 0;
  private world = new World('a');
  private readonly disaster: Disaster;
  private readonly steps: Step[];
  private readonly every: number;
  constructor(private app: App, private w: Ended, private done: () => void) {
    this.disaster = DISASTERS[w.catastrophe.id]!;
    this.steps = sum(w.impact.held, w.impact.turned, w.impact.multiplier);
    // However many there are, the reckoning takes no more than nine seconds.
    this.every = Math.min(1, 9 / Math.max(1, this.steps.length));
    app.audio.music('night');
    app.hush();
  }
  /** Moments of the test: the wave comes, the sum is done, the heir is named, the word falls. */
  private get beats(): { sum: number; heir: number; word: number; end: number } {
    const heir = 2.6 + this.steps.length * this.every + 0.6;
    return { sum: 2.6, heir, word: heir + 1.8, end: heir + 4.2 };
  }
  private go(part: 'disaster' | 'test'): void {
    this.part = part;
    this.t = 0;
    if (part === 'disaster') {
      this.world = new World(this.disaster.loc);
      const [x, y] = this.disaster.shot(0, 1).at;
      this.world.look(x * TILE, y * TILE, 1, LOW);
      this.app.audio.music('boss');
    } else this.app.audio.music(null);
  }
  private cue(from: number): void {
    const hit = (at: number): boolean => at > from && at <= this.t;
    const play = (s: Sfx): void => this.app.audio.play(s);
    if (this.part === 'disaster') for (const [at, s] of this.disaster.sounds) if (hit(at)) play(s);
    if (this.part !== 'test') return;
    const b = this.beats;
    this.steps.forEach((s, i) => hit(b.sum + i * this.every) && play(s.good ? 'deflect' : 'clang'));
    if (hit(b.heir)) play('hush');
    if (hit(b.word)) play('seal');
    if (hit(b.word + 0.35)) play(this.w.verdict === 'passed' ? 'win' : 'lose');
    if (this.w.verdict === 'passed') for (const k of [0.9, 1.4, 2]) if (hit(b.word + k)) play('burst');
  }
  update(dt: number): void {
    const { input } = this.app;
    const from = this.t;
    this.t += dt;
    this.cue(from);
    const next = this.t > 0.5 && (input.pressed('ok') || input.pressed('next') || input.mouse.click);
    if (this.part === 'after') {
      if (next || this.t > INTRO) this.go('disaster');
    } else if (this.part === 'disaster') {
      if (next || this.t > this.disaster.length) this.go('test');
    } else if (next) {
      // The first press brings the verdict, the next one ends it.
      if (this.t < this.beats.word) this.t = this.beats.word;
      else if (this.t > this.beats.word + 1.8) this.done();
    }
  }
  draw(c: Ctx): void {
    if (this.part === 'test') return this.drawTest(c);
    const lo = this.app.screen.low;
    const w = this.world;
    if (this.part === 'after') {
      const who = LOOK[this.w.successorName] ?? 'successor';
      const at = (look: string, x: number, y: number): Thing => { const z = y - w.lift(x, y); return { y, cast: castOf(look, 'down', 0, x, z), draw: (k) => { shadow(k, x, z); drawPerson(k, look, 'down', 0, x, z); } }; };
      w.dusk = false;
      w.air = airAt(8);
      w.look(22.5 * TILE, 7 * TILE, 1, 10);
      w.begin(lo, [at(who, 22.5 * TILE, 6.7 * TILE), at('wren', 26 * TILE, 7.7 * TILE)]);
      w.light(lo, []);
      this.app.screen.show();
      this.bars(c, 'Years later', `${this.w.successorName} ${this.w.successorName === 'The Readers' ? 'rule' : 'rules'} the city.`);
      return this.fade(c, this.t, INTRO);
    }
    const s = this.disaster.shot(this.t, this.w.impact.multiplier);
    const [x, y] = s.at;
    w.look(x * TILE, y * TILE, 0.12, LOW);
    drawDisaster(lo, w, s, this.t);
    this.app.screen.show();
    this.bars(c, this.w.catastrophe.title, '');
    this.fade(c, this.t, this.disaster.length);
  }
  /** Black above and below, and what this is. */
  private bars(c: Ctx, title: string, line: string): void {
    px(c, '#050308', 0, 0, W, 20);
    px(c, '#050308', 0, H - 40, W, 40);
    drawText(c, title, W / 2, H - (line ? 34 : 28), C.gold, { align: 'center', scale: line ? 1 : 2 });
    if (line) drawText(c, line, W / 2, H - 18, C.text, { align: 'center' });
  }
  private fade(c: Ctx, t: number, length: number): void {
    const k = Math.max(1 - t * 2, (t - length) * 2 + 1, 0);
    if (k > 0) px(c, `rgba(5,3,8,${Math.ceil(clamp(k) * 6) / 6})`, 0, 0, W, H);
  }

  // ------------------------------------------------------------ the test

  private drawTest(c: Ctx): void {
    const { t, w, steps } = this;
    const m = cityMap(W, H);
    const b = this.beats;
    const over = t - b.word;
    const v = VERDICT[w.verdict];
    // The blow so far, sliding from one figure to the next.
    const done = clamp((t - b.sum) / this.every, 0, steps.length);
    const i = Math.floor(done);
    const at = (k: number): number => (k <= 0 ? 1 : steps[Math.min(k, steps.length) - 1]!.blow);
    const blow = steps.length ? at(i) + (at(i + 1) - at(i)) * clamp((done - i) * 2.5) : 1;
    const come = clamp((t - 0.8) / 1.6);
    const front = come * (0.06 + (blow / 2) * 0.94) * W;
    const edge = (y: number): number => front + Math.sin(y * 0.09 + t * 2) * 7 + Math.sin(y * 0.031 - t * 1.3) * 11;
    const lost = w.verdict === 'failed' ? clamp(over / 1.2) * Math.hypot(W, H) : 0;
    const back = w.verdict === 'passed' && over > 0 ? clamp(1 - over / 1.4) : 1;

    c.drawImage(m.img, 0, 0);
    c.globalCompositeOperation = 'multiply';
    px(c, w.verdict === 'passed' && over > 0.4 ? '#a8a0d8' : '#5c58b4', 0, 0, W, H);
    c.globalCompositeOperation = 'source-over';
    // Every window is somebody at home. Where the blow has gone over them they are dark.
    m.windows.forEach(([x, y], k) => {
      const hit = x < edge(y) * back || Math.hypot(x - m.at.a.x, y - m.at.a.y) < lost;
      const flicker = w.verdict === 'shaken' && over > 0 && Math.sin(t * 9 + k * 5) > 0.7;
      if (!hit && !flicker) px(c, k % 3 ? '#ffd873' : '#ffb449', x, y, 2, 2);
      else if (k % 11 === 0 && over < 0) { blob(c, '#e85a2c', x, y - 1, 2, 3); px(c, '#ffe08a', x - 1, y - 1 - (Math.floor(t * 8 + k) % 2), 1, 2); }
    });
    c.globalAlpha = 0.5;
    for (let y = 0; y < H; y += 3) { const e = edge(y) * back; px(c, '#8c1030', 0, y, e, 3); }
    c.globalAlpha = 1;
    for (let y = 0; y < H; y += 3) { const e = edge(y) * back; if (e > 2) { px(c, '#ff5a4c', e - 2, y, 3, 3); px(c, '#ffc08a', e, y, 1, 3); if (chance(y, Math.floor(t * 10)) > 0.8) px(c, '#ff8a5c', e + chance(y, Math.floor(t * 10) + 7) * 16, y, 2, 2); } }
    if (lost) { c.globalAlpha = 0.62; blob(c, '#1c0614', m.at.a.x, m.at.a.y, lost, lost); c.globalAlpha = 1; }
    // Walls of light, one for each thing that held.
    const held = steps.slice(0, Math.ceil(done)).filter((s) => s.good).length;
    for (let k = 0; k < held && over < 0.2; k++) { const x = front + 7 + k * 4; for (let y = 6 + (k % 2) * 7; y < H; y += 14) { px(c, '#2c4c1c', x, y, 3, 9); px(c, '#9ce070', x, y, 2, 8); px(c, '#eaffc8', x, y, 1, 3); } }
    this.walker(c, m.way('a', 'c'), t);

    // The sum, read out.
    if (over < 0) {
      px(c, 'rgba(8,4,16,0.72)', 0, 0, W, 44);
      drawText(c, 'The walkaway test', W / 2, 8, C.gold, { align: 'center', scale: 2, shadow: '#0c0828' });
      drawText(c, 'You are gone. Can the city stand without you?', W / 2, 31, C.text, { align: 'center', shadow: '#0c0828' });
      const rows = { left: 0, right: 0 };
      steps.forEach((s, k) => {
        const on = t - b.sum - k * this.every;
        if (on < 0) return;
        const side = s.good ? 'left' : 'right';
        const w0 = measure(s.label) + 12;
        const y = 48 + rows[side]++ * 17;
        const slide = Math.round((1 - clamp(on * 5)) * 60);
        const x = s.good ? 6 - slide : W - w0 - 6 + slide;
        plaque(c, x, y, w0, 15);
        px(c, s.good ? '#9ce070' : '#ff5a4c', s.good ? x : x + w0 - 2, y + 2, 2, 11);
        drawText(c, s.label, x + 6, y + 4, s.good ? '#c8f0a0' : '#ffa898', { shadow: '#0c0828' });
      });
      if (!steps.length && t > b.sum) drawText(c, 'Nothing held it, and nothing helped it.', W / 2, 52, C.dim, { align: 'center', shadow: '#0c0828' });
      this.meter(c, blow * come);
      if (t > b.heir) {
        const tyrant = w.successor.id !== 'steward' && w.successor.id !== 'opportunist';
        const text = `In your chair: ${w.successorName}, ${w.successor.title}`;
        const n = measure(text) + 14;
        plaque(c, W / 2 - n / 2, H - 60, n, 16);
        drawText(c, text, W / 2, H - 56, tyrant ? '#ff8a7c' : w.successor.id === 'steward' ? '#9ce070' : C.gold, { align: 'center', shadow: '#0c0828' });
      }
      return this.fade(c, t, 1e9);
    }
    if (w.verdict === 'passed') this.fireworks(c, over);
    // The word comes down like a seal.
    const scale = over < 0.12 ? 9 : over < 0.22 ? 7 : 5;
    const y = Math.round(H / 2) - 34 + (over > 0.22 && over < 0.4 ? Math.round(Math.sin(over * 90) * 3) : 0);
    px(c, 'rgba(8,4,16,0.72)', 0, Math.round(H / 2) - 48, W, 108);
    px(c, v.color, 0, Math.round(H / 2) - 49, W, 1);
    px(c, v.color, 0, Math.round(H / 2) + 60, W, 1);
    drawText(c, v.word, W / 2, y, v.color, { align: 'center', scale, shadow: '#0c0410' });
    if (over > 0.7) drawText(c, w.verdict === 'failed' && w.impact.multiplier < FAIL_MIN_MULTIPLIER ? 'The wrong person sat down in your chair.' : v.line, W / 2, Math.round(H / 2) + 22, C.text, { align: 'center' });
    if (over > 1.5) drawText(c, OUTCOME[w.catastrophe.id]![w.verdict], W / 2, Math.round(H / 2) + 40, v.color, { align: 'center' });
    if (over > 2.4 && Math.floor(t * 1.4) % 2) drawText(c, 'Enter', W / 2, H - 20, C.dim, { align: 'center', shadow: '#0c0828' });
  }
  /** The Ruler, leaving: out of the square, along the road, and off the map. */
  private walker(c: Ctx, way: Array<[number, number]>, t: number): void {
    const { c: last } = cityMap(W, H).at;
    const path = [...way, ...Array.from({ length: Math.ceil((W + 30 - last.x) / 2) }, (_, i) => [last.x + i * 2, last.y + 4] as [number, number])];
    const p = path[Math.floor(clamp(t / this.beats.word) * path.length)];
    if (p) drawPerson(c, 'ruler', 'right', Math.floor(t * 6) % 2 ? 1 : 2, p[0], p[1] + 4);
  }
  /** How hard it lands, with the two lines that decide it. */
  private meter(c: Ctx, blow: number): void {
    const [x, y, w] = [Math.round(W / 2) - 130, H - 32, 260];
    px(c, 'rgba(8,4,16,0.8)', x - 8, y - 6, w + 16, 34);
    px(c, '#0c0828', x - 1, y - 1, w + 2, 11);
    px(c, '#3a3064', x, y, w, 9);
    const color = blow <= PASS_MAX_MULTIPLIER ? '#9ce070' : blow < FAIL_MIN_MULTIPLIER ? '#ffd05c' : '#ff5a4c';
    px(c, color, x, y, (w * blow) / 2, 9);
    for (const k of [PASS_MAX_MULTIPLIER, FAIL_MIN_MULTIPLIER]) px(c, '#fff4d6', x + (w * k) / 2, y - 3, 1, 15);
    drawText(c, `The blow: ${Math.round(blow * 100)}%`, W / 2, y + 15, color, { align: 'center', shadow: '#0c0828' });
  }
  private fireworks(c: Ctx, t: number): void {
    for (let i = 0; i < 9; i++) {
      const a = t - 0.6 - i * 0.42;
      const cycle = a - Math.floor(Math.max(0, a) / 3.8) * 3.8;
      if (a < 0 || cycle > 1.5) continue;
      const [x, y] = [(0.1 + chance(i, 1) * 0.8) * W, (0.08 + chance(i, 2) * 0.24) * H];
      const color = ['#ffd05c', '#ff8a7c', '#9ce070', '#8cc0f0', '#f4bce0'][i % 5]!;
      c.globalAlpha = clamp(1.6 - cycle);
      for (let k = 0; k < 22; k++) { const g = (k / 22) * Math.PI * 2; const d = (k % 2 ? 40 : 27) * (1 - (1 - clamp(cycle * 1.4)) ** 2); px(c, k % 3 ? color : '#ffffff', x + Math.cos(g) * d, y + Math.sin(g) * d + cycle * cycle * 9, 2, 2); }
      c.globalAlpha = 1;
    }
  }
}
