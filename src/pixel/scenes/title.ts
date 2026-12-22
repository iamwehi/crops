import { ATTRS, ATTR_INFO, ATTR_MIN, type Attr } from '../../v2/game/skills';
import { Game, newState } from '../../v2/game/game';
import type { Button } from '../engine/input';
import { rngFor } from '../../engine/rng';
import { R, type Ramp } from '../art/palette';
import { drawPerson } from '../art/people';
import { blob, px } from '../art/paint';
import { GLOW, spiritIcon } from '../art/spirits';
import { drawText, measure } from '../engine/font';
import { BASE_H, BASE_W, H, W, makeCanvas, type Ctx } from '../engine/screen';
import { begin, best, freshNights, hasSave, load, reignIsOver } from '../save';
import { ATTR_COLOR, C, List, emboss, paintOnce, panel, plaque, type App, type Scene } from './app';
import { CityScene } from './city';
import { GalleryScene } from './gallery';
import { PackScene } from './pack';
import { endings, record } from '../endings';
import { cutShort } from '../story/rest';
import { LANGS, LANG_IDS, keepLang, lang, setLang } from '../i18n';
import { KEYS_LINE, bestLine } from './lines';

export class TitleScene implements Scene {
  private list: List;
  private acts: Array<() => void> = [];
  /** The board in the corner is chosen, not the list. */
  private corner = false;
  constructor(private app: App) {
    app.audio.music('day');
    this.catchUp();
    const rows: Array<[string, () => void]> = [];
    if (hasSave())
      rows.push([reignIsOver() ? 'How it ended' : 'Continue', () => {
        const s = load(app.story, app.script);
        if (!s) return app.toast('That save cannot be read', C.red);
        app.go(() => new CityScene(app, s.game, s.nights));
      }]);
    rows.push(['A new rule', () => app.go(() => new CreateScene(app))], ['The endless night', () => app.go(() => new PackScene(app))], ['Endings', () => app.go(() => new GalleryScene(app))], [`Sound: ${app.audio.muted ? 'off' : 'on'}`, () => {
      app.audio.toggle();
      this.list.items.at(-1)!.text = `Sound: ${app.audio.muted ? 'off' : 'on'}`;
    }]);
    this.list = new List(rows.map(([text]) => ({ text })));
    this.acts = rows.map((r) => r[1]);
  }
  /** The next language. Its words and letters are fetched first; until then everything stays as it was. */
  private async speak(): Promise<void> {
    const next = LANG_IDS[(LANG_IDS.indexOf(lang()) + 1) % LANG_IDS.length]!;
    try {
      await setLang(next);
    } catch (e) {
      console.error(e);
      return;
    }
    keepLang(next);
  }
  /** A reign that ended before endings were kept. */
  private catchUp(): void {
    if (endings().last || !reignIsOver()) return;
    const s = load(this.app.story, this.app.script);
    if (!s) return;
    if (s.nights.fell) cutShort(s.game);
    if (s.game.run.walkaway) record(s.game.run.walkaway);
  }
  /** The language, in the top right corner. */
  private get board(): { text: string; x: number; y: number; w: number; h: number } {
    const text = `Language: ${LANGS[lang()]}`;
    const w = measure(text) + 16;
    return { text, x: W - w - 8, y: 8, w, h: 17 };
  }
  /** By the mouse, or by going right from the list and left or down back to it. */
  update(): void {
    const { input, audio } = this.app;
    const { mouse } = input;
    const b = this.board;
    const over = mouse.x >= b.x && mouse.x < b.x + b.w && mouse.y >= b.y && mouse.y < b.y + b.h;
    const was = this.corner;
    if (mouse.moved || mouse.click) this.corner = over;
    if (input.pressed('right') || input.pressed('east')) this.corner = true;
    else if (['left', 'west', 'down', 'up'].some((k) => input.pressed(k as Button))) this.corner = false;
    if (this.corner !== was) audio.play('move');
    if (this.corner) {
      if (!input.pressed('ok') && !(mouse.click && over)) return;
      audio.play('ok');
      return void this.speak();
    }
    // The key that leaves the corner does not also move along the list.
    if (was && !mouse.click) return;
    const i = this.list.update(this.app);
    if (i !== null) this.acts[i]!();
  }
  draw(c: Ctx): void {
    const t = this.app.time;
    dusk(this.app.screen.low, t);
    this.app.screen.show();
    // The words sit a little above the middle of whatever height there is.
    const y = Math.round((H - BASE_H) * 0.4);
    const x = Math.round((W - BASE_W) / 4);
    logo(c, 38 + x, 34 + y, t);
    drawText(c, 'By day you rule. By night it comes up to see you.', 42 + x, 104 + y, C.text, { shadow: '#1c0e3c' });
    const h = this.list.height(130);
    panel(c, 40 + x, 124 + y, 142, h + 12);
    this.list.draw(c, 46 + x, 131 + y, 130, h);
    const b = this.board;
    plaque(c, b.x, b.y, b.w, b.h);
    if (this.corner) frame(c, b.x - 2, b.y - 2, b.w + 4, b.h + 4, Math.floor(t * 4) % 2 ? C.gold : '#fff6d0');
    drawText(c, b.text, b.x + 8, b.y + 5, this.corner ? C.gold : C.text, { shadow: '#24081c' });
    // Small boards nailed to the roof, so that the writing can be read against the tiles.
    const board = (text: string, x: number, y: number): void => {
      plaque(c, x - 6, y - 4, measure(text) + 12, 15);
      drawText(c, text, x, y, '#dcc8c8', { shadow: '#24081c' });
    };
    // On one line, at either end: together they fit the narrowest screen.
    if (best()) board(bestLine(best()), 14, H - 14);
    board(KEYS_LINE, W - 8 - measure(KEYS_LINE), H - 14);
  }
}

/** What a trait is for, in the words a player needs: by day in talk, by night in the fight. */
const TRAIT: Record<Attr, { day: string; night: string }> = {
  voice: { day: 'Win people over', night: 'Longer reach' },
  source: { day: 'Know machines', night: 'Bigger light' },
  veil: { day: 'Read people', night: 'More dashes' },
  ward: { day: 'Spot the danger', night: 'More hearts' },
};
const PICKED = 3;
const CW = 108;
const CH = 146;
const CY = 58;
const cardX = (i: number): number => 15 + i * (CW + 6);

/** Four cards, pick two: those start at 3, the others at 1. */
class CreateScene implements Scene {
  private picks: Attr[] = [];
  /** 0 to 3 are the cards, 4 takes the seal, 5 goes back. */
  private sel = 0;
  constructor(private app: App) {}
  private toggle(a: Attr): void {
    if (this.picks.includes(a)) this.picks = this.picks.filter((x) => x !== a);
    else this.picks = [...this.picks, a].slice(-2);
    this.app.audio.play('ok');
    if (this.picks.length === 2) this.sel = 4;
  }
  private start(): void {
    if (this.picks.length < 2) return;
    const attrs = Object.fromEntries(ATTRS.map((a) => [a, this.picks.includes(a) ? PICKED : ATTR_MIN])) as Record<Attr, number>;
    const g = new Game(this.app.story, this.app.script, newState((Math.random() * 2 ** 32) >>> 0, attrs));
    begin(g);
    this.app.audio.play('ok');
    this.app.go(() => new CityScene(this.app, g, { ...freshNights(), avoid: endings().last }));
  }
  /** The cards are laid out on 480x270, in the middle of the screen. */
  private get ox(): number {
    return Math.round((W - BASE_W) / 2);
  }
  private get oy(): number {
    return Math.round((H - BASE_H) / 2);
  }
  private back(): void {
    this.app.go(() => new TitleScene(this.app));
  }
  private at(mx: number, my: number): number {
    const [x, y] = [mx - this.ox, my - this.oy];
    if (y >= CY && y < CY + CH) return ATTRS.findIndex((_, i) => x >= cardX(i) && x < cardX(i) + CW);
    if (y >= 212 && y < 234 && x >= 150 && x < 330) return 4;
    return y >= 240 && y < 258 && x >= 200 && x < 280 ? 5 : -1;
  }
  update(): void {
    const { input, audio } = this.app;
    if (input.pressed('menu')) return this.back();
    const was = this.sel;
    const up = input.pressed('up') || input.pressed('prev');
    const down = input.pressed('down') || input.pressed('next');
    if (this.sel < 4) {
      if (input.pressed('left') || input.pressed('west')) this.sel = (this.sel + 3) % 4;
      if (input.pressed('right') || input.pressed('east')) this.sel = (this.sel + 1) % 4;
      if (down) this.sel = this.picks.length === 2 ? 4 : 5;
    } else if (up) this.sel = this.sel === 5 && this.picks.length === 2 ? 4 : 0;
    else if (down) this.sel = 5;
    const over = this.at(input.mouse.x, input.mouse.y);
    if (over >= 0 && (input.mouse.moved || input.mouse.click)) this.sel = over;
    if (this.sel !== was) audio.play('move');
    if (!input.pressed('ok') && !(input.mouse.click && over >= 0)) return;
    if (this.sel < 4) this.toggle(ATTRS[this.sel]!);
    else if (this.sel === 4) this.start();
    else this.back();
  }
  draw(c: Ctx): void {
    const t = this.app.time;
    dusk(this.app.screen.low, t);
    this.app.screen.show();
    c.fillStyle = 'rgba(16,10,48,0.6)';
    c.fillRect(0, 0, W, H);
    c.save();
    c.translate(this.ox, this.oy);
    drawText(c, 'Pick your two best traits', BASE_W / 2, 14, C.gold, { align: 'center', scale: 2, shadow: '#1c0e3c' });
    drawText(c, 'They start at 3, the other two at 1. Lose a night, and one of them can slip.', BASE_W / 2, 38, C.text, { align: 'center', shadow: '#1c0e3c' });
    ATTRS.forEach((a, i) => this.card(c, a, i, t));
    const ready = this.picks.length === 2;
    plaque(c, 150, 212, 180, 22, !ready);
    if (ready && this.sel === 4) frame(c, 148, 210, 184, 26, Math.floor(t * 4) % 2 ? C.gold : '#fff6d0');
    drawText(c, ready ? 'Take the seal' : `Pick ${2 - this.picks.length} more`, BASE_W / 2, 219, ready ? C.gold : C.dim, { align: 'center', shadow: '#24081c' });
    drawText(c, 'Back', BASE_W / 2, 245, this.sel === 5 ? C.gold : C.dim, { align: 'center', shadow: '#1c0e3c' });
    if (hasSave()) drawText(c, 'Replaces your kept reign.', BASE_W - 10, 256, C.dim, { align: 'right', shadow: '#1c0e3c' });
    c.restore();
  }
  private card(c: Ctx, a: Attr, i: number, t: number): void {
    const picked = this.picks.includes(a);
    const here = this.sel === i;
    const x = cardX(i);
    const y = CY - (picked ? 4 : 0);
    const col = ATTR_COLOR[a];
    const mid = x + CW / 2;
    panel(c, x, y, CW, CH, 1, 'night', false);
    if (picked) {
      c.globalAlpha = 0.16;
      px(c, col, x + 5, y + 5, CW - 10, CH - 10);
      c.globalAlpha = 1;
    }
    if (here || picked) frame(c, x - 3, y - 3, CW + 6, CH + 6, here && Math.floor(t * 4) % 2 ? '#fff6d0' : picked ? col : C.gold);
    traitIcon(c, a, mid, y + 27);
    drawText(c, ATTR_INFO[a].name, mid, y + 48, col, { align: 'center', scale: 2, shadow: '#0c0828' });
    // Its points: full for what it starts with, hollow for what it could have been.
    const n = picked ? PICKED : ATTR_MIN;
    for (let k = 0; k < PICKED; k++) {
      px(c, '#0c0828', mid - 21 + k * 15, y + 68, 12, 8);
      px(c, k < n ? col : '#3a3064', mid - 20 + k * 15, y + 69, 10, 6);
      if (k < n) px(c, '#fff6d0', mid - 19 + k * 15, y + 70, 4, 1);
    }
    drawText(c, 'By day', mid, y + 79, C.dim, { align: 'center' });
    para2(c, TRAIT[a].day, mid, y + 92);
    drawText(c, 'By night', mid, y + 105, C.dim, { align: 'center' });
    para2(c, TRAIT[a].night, mid, y + 118);
    drawText(c, picked ? 'PICKED' : here ? 'Pick' : '', mid, y + 131, picked ? C.green : C.gold, { align: 'center' });
  }
}
const para2 = (c: Ctx, text: string, x: number, y: number): void => drawText(c, text, x, y, C.text, { align: 'center', shadow: '#0c0828' });
export function frame(c: Ctx, x: number, y: number, w: number, h: number, col: string): void {
  px(c, col, x, y, w, 2);
  px(c, col, x, y + h - 2, w, 2);
  px(c, col, x, y, 2, h);
  px(c, col, x + w - 2, y, 2, h);
}
/** A horn, an open book, a masked eye, a shield: each about 26 wide, centred. */
function traitIcon(c: Ctx, a: Attr, x: number, y: number): void {
  const d = '#0c0828';
  if (a === 'voice') {
    for (let k = 0; k < 16; k++) {
      const h = 3 + Math.round(k * 0.62);
      px(c, d, x - 11 + k, y - h - 1, 1, h * 2 + 2);
      px(c, R.gold[k > 12 ? 4 : 3], x - 11 + k, y - h, 1, h);
      px(c, R.gold[2], x - 11 + k, y, 1, h);
    }
    px(c, R.gold[1], x - 14, y - 3, 3, 6);
    for (const [k, h] of [[8, 5], [11, 9]] as const) px(c, '#ffe0b0', x + k, y - h, 1, h * 2);
  } else if (a === 'source') {
    px(c, d, x - 15, y - 10, 30, 20);
    px(c, R.wood[3], x - 14, y - 9, 28, 18);
    px(c, '#fff4d6', x - 12, y - 9, 11, 15);
    px(c, '#e8d8b0', x + 1, y - 9, 11, 15);
    for (let k = 0; k < 4; k++) {
      px(c, '#3c9c78', x - 10, y - 6 + k * 3, 7 - (k % 2) * 2, 1);
      px(c, '#2c7c60', x + 3, y - 6 + k * 3, 5 + (k % 2) * 2, 1);
    }
  } else if (a === 'veil') {
    blob(c, d, x, y, 15, 10);
    blob(c, '#7c5cd0', x, y, 14, 9);
    blob(c, '#a48cf8', x - 2, y - 2, 10, 5);
    blob(c, '#fff4f0', x, y, 9, 5);
    blob(c, '#4c2ca0', x, y, 4, 4);
    px(c, '#ffffff', x - 2, y - 3, 2, 2);
    px(c, d, x - 10, y - 6, 20, 2);
  } else {
    for (let k = 0; k < 24; k++) {
      const w = k < 12 ? 11 : Math.max(1, Math.round(11 * Math.sqrt(1 - ((k - 12) / 12.5) ** 2)));
      px(c, d, x - w - 1, y - 12 + k, w * 2 + 2, 1);
      px(c, R.red[k < 3 ? 4 : 3], x - w, y - 12 + k, w, 1);
      px(c, R.red[2], x, y - 12 + k, w, 1);
    }
    px(c, R.gold[4], x - 1, y - 9, 3, 16);
    px(c, R.gold[4], x - 6, y - 4, 13, 3);
  }
}

// ------------------------------------------------------------ the city at dusk

const SKY = ['#120e34', '#1a1444', '#251a56', '#332266', '#472a76', '#613484', '#80408c', '#a24e8e', '#c4608a', '#e07884', '#f2947c', '#fcb27c', '#fed08a', '#fee6a4'];
const CLOUD: Ramp = ['#4a2e7c', '#6e3c8a', '#9c5094', '#d0709a', '#f49c98', '#ffd0a4'];
const MOON: Ramp = ['#d8948c', '#f0b890', '#fad8a0', '#fff0c0', '#fffbe2', '#ffffff'];
const TILES: Ramp = ['#28103e', '#46184a', '#6e2650', '#9c3c50', '#cc6050', '#f49860'];
const SLATE: Ramp = ['#1a1446', '#28205e', '#3c347c', '#584e9c', '#8070b8', '#b89ccc'];
const LEAVES = [R.autumn, R.autumn, R.red, R.gold];
const MX = 356;
const MY = 82;

/** Soft noise in uneven patches, longer than they are high. */
function clouding(name: string, sx: number, sy: number): (x: number, y: number) => number {
  const r = rngFor('dusk', name);
  const g = Array.from({ length: 4096 }, () => r() * 2 - 1);
  return (x, y) => {
    const [u, v] = [x / sx, y / sy];
    const [i, j] = [Math.floor(u), Math.floor(v)];
    const [a, b] = [u - i, v - j];
    const k = (p: number, q: number): number => g[((q & 63) << 6) | (p & 63)]!;
    return (k(i, j) * (1 - a) + k(i + 1, j) * a) * (1 - b) + (k(i, j + 1) * (1 - a) + k(i + 1, j + 1) * a) * b;
  };
}
/** Fill a box from a function that names a colour for each pixel, a run at a time. */
function field(c: Ctx, x0: number, y0: number, w: number, h: number, at: (x: number, y: number) => string | null): void {
  for (let y = y0; y < y0 + h; y++) {
    let from = x0;
    let col = at(x0, y);
    for (let x = x0 + 1; x <= x0 + w; x++) {
      const n = x < x0 + w ? at(x, y) : null;
      if (n === col && x < x0 + w) continue;
      if (col) px(c, col, from, y, x - from);
      from = x;
      col = n;
    }
  }
}
const tone = (r: Ramp, t: number): string => r[Math.max(0, Math.min(5, Math.floor(t)))]!;

function paintSky(c: Ctx): void {
  const big = clouding('sky', 46, 5);
  const small = clouding('sky2', 13, 2.2);
  const wide = clouding('halo', 9, 6);
  field(c, 0, 0, W, 210, (x, y) => {
    // The sun has gone down over on the right, under the moon.
    const low = y / 186 - Math.abs(x - 380) / 1900;
    const d = Math.hypot(x - MX, (y - MY) * 1.06) + wide(x, y) * 4;
    const halo = d < 54 ? 2 : d < 68 ? 1.2 : d < 90 ? 0.6 : 0;
    const k = Math.max(0, low) ** 1.45 * 13 + big(x, y) * 0.8 + small(x, y) * 0.45 + halo;
    return SKY[Math.max(0, Math.min(13, Math.floor(k)))]!;
  });
  // Moon: seas and craters, each with a lit lip.
  const seas = clouding('moon', 11, 9);
  const pits = [[-14, -12, 6], [10, -18, 4], [18, 4, 7], [-4, 8, 5], [-22, 10, 4], [4, 24, 5], [-10, -26, 3], [24, -12, 3], [-15, 24, 3]] as const;
  field(c, MX - 42, MY - 42, 84, 84, (x, y) => {
    const [u, v] = [x + 0.5 - MX, y + 0.5 - MY];
    const r = Math.hypot(u, v);
    if (r > 40) return null;
    let t = 3.6 - (u * 0.5 + v * 0.75) / 40 * 1.5 + (seas(x, y) > 0.15 ? -0.9 : 0.2) + seas(x * 2.3, y * 2.3) * 0.5 - (r > 37 && u + v > 0 ? 0.8 : 0);
    for (const [a, b, n] of pits) {
      const [p, q] = [u - a, v - b];
      const e = Math.hypot(p, q * 1.15);
      if (e < n) t += e > n - 1.8 ? (p + q < 0 ? -1.3 : 1.2) : -0.6;
    }
    return tone(MOON, t);
  });
}
/** A bank of cloud, lit from under by the last of the sun and from above by the moon. */
function cloud(name: string, w: number, h: number): HTMLCanvasElement {
  const r = rngFor('cloud', name);
  const n = clouding(name, 7, 3);
  const puffs = Array.from({ length: Math.round(w / 8) }, (_, i, all = Math.round(w / 8)) => {
    const u = (i + 0.5) / all;
    const s = Math.sin(u * Math.PI) ** 0.6;
    return { x: 8 + u * (w - 16), y: h - 6 - r() * 7 * s - s * h * 0.22, rx: 7 + r() * 9 * s, ry: 3 + s * (h * 0.24) * (0.6 + r() * 0.6) };
  });
  return paintOnce(w, h, (ctx) => field(ctx, 0, 0, w, h, (x, y) => {
    let best: string | null = null;
    let z = 0;
    for (const p of puffs) {
      const u = (x - p.x) / p.rx;
      const v = (y - p.y) / p.ry;
      const q = u * u + v * v + n(x, y) * 0.22;
      if (q > 1 || y > h - 3 + n(x, 0) * 2) continue;
      const nz = Math.sqrt(1 - Math.max(0, q));
      if (nz + v * 0.4 < z) continue;
      z = nz + v * 0.4;
      best = tone(CLOUD, 2.3 - v * 2.1 - u * 0.7 + (y > h - 6 ? 1.4 : 0) + n(x + 40, y) * 0.7);
    }
    return best;
  }));
}

function paintFar(c: Ctx): void {
  // Two ranks of roofs going into the haze, with the towers of the city over them.
  const ranks = [{ y: 163, wall: '#a0548e', lit: '#c4688c', dark: '#844890', win: '#fed08a', n: 'f1', h: 9 }, { y: 178, wall: '#6a3a86', lit: '#a4528c', dark: '#4c2c76', win: '#ffc470', n: 'f2', h: 15 }];
  const spire = (x: number, y: number, w: number, h: number, k: (typeof ranks)[number]): void => {
    px(c, k.wall, x - w / 2, y - h, w, h + 30);
    px(c, k.lit, x - w / 2, y - h, 1, h + 30);
    px(c, k.dark, x + w / 2 - 2, y - h, 2, h + 30);
    px(c, k.dark, x - w / 2 - 1, y - h, w + 2, 2);
    px(c, k.win, x - 1, y - h + 5, 2, 4);
    for (let i = 0; i < w * 2.4; i++) { const n = Math.max(1, Math.round((1 - i / (w * 2.4)) * w * 0.55)); px(c, k.dark, x - n, y - h - 1 - i, n * 2); px(c, k.lit, x - n, y - h - 1 - i, 1); }
    px(c, k.lit, x - 0.5, y - h - w * 2.4 - 4, 1, 5);
  };
  for (const k of ranks) {
    const r = rngFor('far', k.n);
    if (k.n === 'f1') { spire(214, 166, 9, 30, k); spire(300, 166, 7, 17, k); spire(468, 166, 10, 24, k); } else {
      // The dome of the hall.
      spire(276, 178, 8, 38, k);
      const [x, y] = [418, 150];
      px(c, k.wall, x - 17, y, 34, 40); px(c, k.lit, x - 17, y, 2, 40); px(c, k.dark, x + 12, y, 5, 40); px(c, k.dark, x - 19, y, 38, 2);
      for (let i = -14; i < 15; i += 5) { px(c, k.dark, x + i, y + 4, 2, 9); px(c, i % 2 ? k.win : k.dark, x + i, y + 6, 1, 6); }
      for (let i = 0; i < 17; i++) { const n = Math.round(16 * Math.sqrt(1 - (i / 17) ** 2)); px(c, k.dark, x - n, y - 1 - i, n * 2); px(c, k.wall, x - n + 1, y - 1 - i, n * 1.2); px(c, k.lit, x - n, y - 1 - i, Math.max(1, n * 0.28)); if (i < 15) for (const q of [-0.4, 0.1, 0.55]) px(c, '#3c2468', x + n * q, y - 1 - i); }
      px(c, k.wall, x - 3, y - 24, 6, 7); px(c, k.win, x - 1, y - 22, 2, 4); px(c, k.lit, x - 4, y - 25, 8, 1); px(c, k.dark, x - 1, y - 31, 2, 6);
    }
    for (let x = -8; x < W; ) {
      const w = 12 + Math.floor(r() * 15);
      const y = k.y + Math.round((r() - 0.5) * k.h);
      const g = Math.round(w * (0.34 + r() * 0.16));
      px(c, k.wall, x, y, w, 60);
      px(c, k.dark, x + w - 3, y, 3, 60);
      for (let i = 0; i <= g; i++) { const n = Math.round((1 - i / g) * (w / 2 + 1)); px(c, k.dark, x + w / 2 - n, y - i, n * 2); if (n > 1) px(c, k.lit, x + w / 2 - n, y - i, 1 + (i % 3 ? 0 : 1)); }
      if (r() < 0.5) { px(c, k.dark, x + w * 0.7, y - g, 3, g); px(c, k.lit, x + w * 0.7, y - g, 3, 1); }
      for (let a = x + 3; a < x + w - 4; a += 5) for (let b = y + 3; b < y + 22; b += 7) px(c, r() < 0.42 ? k.win : k.dark, a, b, 2, 3);
      x += w - 1;
    }
  }
  // Evening mist in the streets, torn at the top.
  const m = clouding('mist', 22, 3);
  field(c, 0, 176, W, 40, (x, y) => (y > 188 + m(x, y) * 9 ? '#7c3e8a' : null));
}

/** Overlapping tiles, each lit by itself. `edge` gives the left and right end of a row. */
function tiles(c: Ctx, ramp: Ramp, y0: number, y1: number, edge: (y: number) => [number, number], name: string, w = 6, h = 4, base = 2.2): void {
  const r = rngFor('tiles', name);
  const n = clouding(name, 19, 11);
  for (let y = y0, row = 0; y < y1; y += h, row++) {
    const [a, b] = edge(y);
    for (let x = Math.floor(a / w) * w - (row % 2) * (w >> 1); x < b; x += w) {
      const t = base + n(x, y) * 1.15 + (r() < 0.16 ? (r() < 0.5 ? 1 : -1) : 0);
      for (let j = 0; j < h && y + j < y1; j++) {
        const [p, q] = edge(y + j);
        const from = Math.max(p, x);
        const to = Math.min(q, x + w);
        if (to <= from) continue;
        px(c, tone(ramp, t + (j === 0 ? -1.2 : 0)), from, y + j, to - from);
        if (j === 1 && x >= p) px(c, tone(ramp, t + 1.1), x + 1, y + j, Math.min(w - 3, q - x - 1));
        if (x >= p && x < q) px(c, tone(ramp, t - 1.7), x, y + j);
        if (j === h - 1) { if (x + 1 >= p && x + 1 < q) px(c, tone(ramp, t - 1.7), x + 1, y + j); if (x + w - 1 >= p && x + w - 1 < q) px(c, tone(ramp, t - 1.7), x + w - 1, y + j); }
      }
    }
  }
}
const lights: Array<{ x: number; y: number; w: number; h: number }> = [];
function window(c: Ctx, x: number, y: number, w: number, h: number, on: boolean, shutter: Ramp): void {
  px(c, '#24103c', x - 1, y - 1, w + 2, h + 3);
  px(c, on ? '#e07838' : '#2c2468', x, y, w, h);
  if (on) { px(c, '#ffb84c', x, y + 1, w, h - 2); px(c, '#ffe88c', x + 1, y + 1, w - 3, h - 4); lights.push({ x, y, w, h }); } else { px(c, '#4c4494', x, y, w - 2, 2); px(c, '#8070b8', x + 1, y + 1, 1, 2); }
  px(c, '#4c2040', x + (w >> 1), y, 1, h); px(c, '#4c2040', x, y + (h >> 1), w, 1);
  px(c, '#d08890', x - 2, y + h, w + 4, 1); px(c, '#5a2c60', x - 2, y + h + 1, w + 4, 1);
  for (const a of [x - 5, x + w + 1]) { px(c, '#24103c', a, y - 1, 4, h + 2); px(c, shutter[2]!, a, y, 3, h); for (let i = 0; i < h; i += 2) px(c, shutter[3]!, a, y + i, 2, 1); }
}
const WALLS: Ramp[] = [['#3a1c5c', '#5a2a6c', '#80407c', '#a85a84', '#cc7c88', '#f0a890'], ['#241c5c', '#342c78', '#4c4494', '#6c60ac', '#9484c0', '#c8b0d0'], ['#46204c', '#6c3054', '#944a58', '#bc6c5c', '#dc9468', '#f8c480'], ['#1c2c60', '#24447c', '#346494', '#5088a4', '#80b0b4', '#b8d8c8']];
/** A tall house front with a stepped or a plain gable, or its long side with the eaves to the street. */
function townhouse(c: Ctx, x: number, w: number, eaves: number, kind: number, name: string): void {
  const r = rngFor('town', name);
  const wall = WALLS[kind % 4]!;
  const roof = kind % 3 ? TILES : SLATE;
  const gable = kind % 2 === 0;
  const g = gable ? Math.round(w * 0.62) : 24;
  const n = clouding(name, 6, 3);
  field(c, x, eaves, w, 70, (a, b) => (a === x ? '#1c0c34' : tone(wall, 2.4 - ((a - x) / w) * 1.7 + n(a, b) * 0.55 - (b - eaves < 3 ? 1.4 : 0) - (b - eaves > 34 ? 0.7 : 0))));
  if (gable) {
    field(c, x, eaves - g, w, g, (a, b) => (Math.abs(a + 0.5 - x - w / 2) < ((b - eaves + g) / g) * (w / 2) ? tone(wall, 2.7 - ((a - x) / w) * 1.7 + n(a, b) * 0.55) : null));
    // Timber: brown beams on plaster.
    if (kind % 4 === 2) for (let i = 0; i < w; i += 9) { px(c, '#3c1838', x + i, eaves + 2, 2, 60); for (let j = 0; j < 7; j++) if (i + j + 2 < w) px(c, '#3c1838', x + i + 2 + j, eaves + 16 + (i % 2 ? j : 7 - j)); }
    px(c, '#3c1838', x, eaves + 1, w, 2); px(c, '#3c1838', x, eaves + 24, w, 2); px(c, wall[4]!, x + 1, eaves + 3, w * 0.6, 1);
    // Bargeboards with the moon along them.
    for (let i = 0; i <= g; i++) {
      const s = ((g - i) / g) * (w / 2 + 3);
      const y = eaves - i + 1;
      px(c, roof[1]!, x + w / 2 - s - 1, y, 5, 2); px(c, roof[4]!, x + w / 2 - s - 1, y - 1, 3); px(c, '#1c0c34', x + w / 2 - s - 2, y - 1);
      px(c, roof[0]!, x + w / 2 + s - 4, y, 5, 2); px(c, roof[3]!, x + w / 2 + s - 2, y - 1, 3); px(c, '#1c0c34', x + w / 2 + s + 1, y - 1);
    }
    window(c, Math.round(x + w / 2 - 3), eaves - Math.round(g * 0.5), 6, 8, r() < 0.8, R.leafCool);
  } else {
    const slope = (y: number): [number, number] => [Math.round(x + 5 - ((y - eaves + g) / g) * 7), Math.round(x + w - 4 + ((y - eaves + g) / g) * 6)];
    tiles(c, roof, eaves - g, eaves + 2, slope, name, 5, 3, 2.6);
    for (let y = eaves - g; y < eaves + 2; y++) { const [a, b] = slope(y); px(c, '#1c0c34', a - 1, y); px(c, roof[4]!, a, y); px(c, '#1c0c34', b, y); }
    const [a, b] = slope(eaves - g);
    px(c, '#1c0c34', a, eaves - g - 2, b - a, 1);
    for (let i = a; i < b; i += 4) { px(c, roof[5]!, i, eaves - g - 1, 3); px(c, roof[2]!, i, eaves - g, 3); px(c, roof[0]!, i + 3, eaves - g - 1, 1, 2); }
    px(c, '#1c0c34', x - 2, eaves + 2, w + 4, 2);
    // A dormer looking out of it.
    const d = Math.round(x + w * (0.3 + r() * 0.3));
    px(c, wall[2]!, d - 5, eaves - 14, 11, 12); window(c, d - 3, eaves - 12, 6, 7, r() < 0.7, roof);
    for (let i = 0; i < 7; i++) { px(c, roof[i < 2 ? 4 : 1]!, d - 7 + i, eaves - 14 - i, 2, 2); px(c, roof[0]!, d + 6 - i, eaves - 14 - i, 2, 2); px(c, roof[2]!, d - 5 + i, eaves - 14 - i, Math.max(0, 11 - i * 2), 1); }
  }
  // Chimney.
  const cx = Math.round(x + w * (gable ? 0.78 : 0.82));
  const cy = eaves - g + (gable ? 4 : -9);
  px(c, '#1c0c34', cx - 1, cy - 1, 9, gable ? 17 : 14); px(c, TILES[2]!, cx, cy, 7, gable ? 15 : 12); px(c, TILES[4]!, cx, cy, 2, gable ? 15 : 12); px(c, TILES[1]!, cx + 5, cy, 2, gable ? 15 : 12);
  for (let i = 3; i < 13; i += 3) px(c, TILES[0]!, cx + (i % 2) * 2, cy + i, 4, 1);
  px(c, TILES[5]!, cx - 1, cy - 1, 9, 1); px(c, TILES[3]!, cx - 1, cy, 9, 1);
  smokes.push([cx + 3, cy - 2]);
  for (let b = eaves + 7, j = 0; b < 214; b += 21, j++) for (let i = 0, k = Math.max(1, Math.floor(w / 19)); i < k; i++) window(c, Math.round(x + (w / k) * (i + 0.5) - 3), b, 7, 10, r() < 0.55, (['leafCool', 'red', 'blue', 'leaf'] as const).map((q) => R[q])[(kind + j) % 4]!);
}
const smokes: Array<[number, number]> = [];

/** The roof in front, where the Ruler stands. */
const RIDGE = 219;
function paintNear(c: Ctx): void {
  // Beaver-tail tiles: round at the bottom, each with its own lit edge and its own shadow on the row below.
  const f = clouding('moss2', 3, 2);
  const warm = clouding('near', 24, 12);
  const odd = rngFor('near tiles');
  const m = clouding('moss', 21, 9);
  for (let y = BASE_H + 8, row = 0; y > RIDGE; y -= 6, row++) for (let x = -(row % 2) * 5 - 1; x < W; x += 10) {
    // Lamplight on the slope below the Ruler, window light either side of the garret.
    const near = Math.max(0, 1.7 - Math.hypot(x - 262, (y - RIDGE) * 1.5) / 26) + Math.max(0, 1.2 - Math.hypot(x - 312, (y - 262) * 1.4) / 26);
    const t = 2.55 + warm(x, y) * 1.1 + near + (odd() < 0.2 ? (odd() < 0.55 ? 0.9 : -1) : 0);
    for (let j = Math.max(0, RIDGE + 10 - y); j < 11; j++) {
      const cut = j < 7 ? 0 : [1, 1, 2, 3][j - 7]!;
      px(c, tone(TILES, t - 1.7), x + cut, y - 10 + j, 10 - cut * 2);
      if (j < 10) px(c, tone(TILES, t - (j < 6 ? 0.5 : 0)), x + 1 + cut, y - 10 + j, 8 - cut * 2);
      if (j < 9) px(c, tone(TILES, t + 1), x + 1 + cut, y - 10 + j, 2);
      if (j === 8) px(c, tone(TILES, t + 0.9), x + 3, y - 2, 3);
      if (j < 10) px(c, tone(TILES, t - 1), x + 8 - cut, y - 10 + j);
    }
    px(c, '#28103e', x + 2, y + 1, 6);
  }
  // Moss, thick where the rain runs off: it keeps the shape of the tiles under it.
  field(c, 0, RIDGE + 5, W, BASE_H - RIDGE - 5, (x, y) => {
    const k = m(x, y) + f(x, y) * 0.5;
    if (k < 0.5) return null;
    const row = Math.floor((BASE_H + 8 - y) / 6);
    const foot = (BASE_H + 8 - y) % 6;
    const u = (x + 1 + (row % 2) * 5) % 10;
    if (k < 0.6 && (foot > 2 || u < 1 || u > 8)) return null;
    return R.leafCool[Math.max(0, Math.min(4, Math.floor(1.5 + (foot === 0 ? -1.6 : foot === 2 || foot === 3 ? 1 : 0) + (u < 4 ? 0.7 : u > 7 ? -1 : 0) + f(x + 30, y) * 1.3)))]!;
  });
  // Ridge tiles, each a half round with a lit crown.
  for (let x = -5, i = 0; x < W; x += 13, i++) {
    const d = [0, 0, 1, 0, -1, 0, 0, 1][(i * 5) % 8]!;
    for (let j = 0; j < 7; j++) px(c, tone(TILES, [4.9, 5.4, 4.2, 3.3, 2.6, 1.7, 0.6][j]! - ((i * 7) % 5 === 0 ? 0.8 : 0)), x, RIDGE - 4 + j + d, 12);
    px(c, TILES[5]!, x + 2, RIDGE - 3 + d, 5); px(c, TILES[1]!, x + 10, RIDGE - 3 + d, 2, 5); px(c, '#1c0c34', x + 12, RIDGE - 4 + d, 1, 8); px(c, '#1c0c34', x, RIDGE - 5 + d, 12); px(c, '#1c0c34', x, RIDGE + 3 + d, 13);
  }
  // Chimney stacks of odd bricks.
  const r = rngFor('stack');
  for (const [x, w, top] of [[206, 22, 184], [446, 26, 176]] as const) {
    px(c, '#1c0c34', x - 1, top, w + 2, RIDGE + 7 - top);
    for (let y = top, j = 0; y < RIDGE + 5; y += 4, j++) for (let a = x - (j % 2) * 4; a < x + w; a += 8) {
      const t = 2.4 + (r() - 0.5) * 1.8 - ((a - x) / w) * 1.5;
      const [p, q] = [Math.max(x, a), Math.min(x + w, a + 7)];
      if (q <= p) continue;
      px(c, tone(R.brick, t), p, y, q - p, 3); px(c, tone(R.brick, t + 1.2), p, y, q - p); px(c, '#2c1038', p, y + 3, q - p + 1);
    }
    for (const [dy, e] of [[0, 3], [4, 1]] as const) { px(c, '#1c0c34', x - e - 1, top - 6 + dy, w + e * 2 + 2, 6); px(c, tone(R.brick, 4), x - e, top - 5 + dy, w + e * 2, 2); px(c, tone(R.brick, 2), x - e, top - 3 + dy, w + e * 2, 2); px(c, tone(R.brick, 5), x - e, top - 5 + dy, w * 0.6); }
    for (const a of [x + 2, x + w - 10]) { px(c, '#1c0c34', a - 1, top - 15, 10, 10); px(c, TILES[2]!, a, top - 14, 8, 9); px(c, TILES[4]!, a, top - 14, 3, 9); px(c, TILES[1]!, a + 6, top - 14, 2, 9); px(c, TILES[5]!, a - 1, top - 15, 10, 2); px(c, '#1c0c34', a + 1, top - 14, 6, 1); }
    smokes.push([x + 6, top - 16]);
  }
  // Ivy that has climbed one of them.
  for (let i = 0; i < 46; i++) { const y = 186 + Math.floor(r() ** 0.7 * 44); const x = 222 + Math.floor((r() - 0.4) * (4 + (y - 180) * 0.35)); const k = 1 + Math.floor(r() * 4); px(c, R.leafCool[Math.max(0, k - 1)]!, x, y + 1, 3, 2); px(c, R.leafCool[k]!, x, y, 3, 2); px(c, R.leafCool[Math.min(5, k + 1)]!, x, y); }
  // A garret window with somebody awake behind it.
  const d = 312;
  const wall = WALLS[2]!;
  px(c, '#1c0c34', d - 17, 228, 34, 27);
  field(c, d - 16, 228, 32, 26, (x, y) => tone(wall, 2.6 - (x - d) / 20 + f(x, y) * 0.6));
  window(c, d - 7, 232, 14, 15, true, R.leafCool);
  for (let i = 0; i < 19; i++) { const s = 19 - i; const y = 229 - i * 0.72; px(c, '#1c0c34', d - s - 2, y - 2, 2, 4); px(c, '#1c0c34', d + s, y - 2, 2, 4); px(c, TILES[5]!, d - s, y - 2, 3); px(c, TILES[3]!, d - s, y - 1, 3, 3); px(c, TILES[2]!, d + s - 3, y - 2, 3); px(c, TILES[1]!, d + s - 3, y - 1, 3, 3); }
  for (let x = d - 10; x < d + 10; x += 3) { const k = (x * 7) % 4; px(c, R.leaf[2]!, x, 249, 3, 3); px(c, R.leaf[4]!, x, 249); px(c, [R.red[4], R.gold[4], R.blossom[4], R.red[3]][k]!, x + 1, 247 + (k % 2), 2, 2); }
  px(c, '#24103c', d - 12, 252, 24, 4); px(c, R.wood[3], d - 11, 252, 22, 1); px(c, R.wood[1], d - 11, 253, 22, 2);
}
/** An autumn bough hanging in from the corner. */
function paintBough(c: Ctx): void {
  const r = rngFor('bough');
  c.translate(W - BASE_W, 0);
  const arms = [[[480, 6], [452, 12], [424, 10], [398, 18]], [[462, 9], [448, 26], [436, 36]], [[480, 30], [466, 40], [456, 54]]] as const;
  const spots: Array<[number, number]> = [];
  arms.forEach((arm, n) => {
    for (let i = 1; i < arm.length; i++) {
      const [[ax, ay], [bx, by]] = [arm[i - 1]!, arm[i]!];
      const k = Math.hypot(bx - ax, by - ay);
      for (let q = 0; q < k; q++) {
        const [x, y] = [ax + ((bx - ax) * q) / k, ay + ((by - ay) * q) / k];
        const w = Math.max(1, (n ? 3 : 5) - i);
        px(c, '#1c0c34', x, y - 1, 1, w + 2); px(c, R.bark[2], x, y, 1, w); px(c, R.bark[4], x, y);
        if (q % 3 === 0) spots.push([x, y]);
      }
    }
  });
  // The mass of it first, so that the sky does not show between every two leaves.
  const rag = clouding('bough edge', 3, 3);
  for (const [q, col] of [[9, '#38143c'], [7.5, '#5c2038'], [5.5, '#7c2c38']] as const) for (const [x, y] of spots) field(c, Math.round(x) - 10, Math.round(y) - 8, 20, 20, (a, b) => (Math.hypot(a - x, (b - y - 2 + (9 - q)) * 1.25) + rag(a, b) * 3.4 < q ? col : null));
  // Leaves in three layers, dark ones behind, each a small pointed shape with a lit half.
  const shape = ['..#...', '.#34#.', '#4543#', '#34321', '.#321.', '..##..'];
  for (let pass = 0; pass < 3; pass++) for (const [x, y] of spots) for (let i = 0; i < (pass === 2 ? 1 : 2); i++) {
    if (r() < 0.12) continue;
    const a = Math.round(x + (r() - 0.5) * (24 - pass * 5));
    const b = Math.round(y + (r() - 0.4) * (19 - pass * 4));
    const s = r() < 0.2 ? R.red : R.autumn;
    const flip = r() < 0.5;
    const d = [-2, -1, 0][pass]! + (b > y + 4 ? -1 : 0);
    shape.forEach((row, q) => [...row].forEach((ch, p) => { if (ch !== '.') px(c, ch === '#' ? '#4c1838' : s[Math.max(0, Math.min(5, Number(ch) + d))]!, a - 3 + (flip ? 5 - p : p), b - 3 + q); }));
  }
}

interface Dusk { sky: HTMLCanvasElement; clouds: HTMLCanvasElement[]; far: HTMLCanvasElement; town: HTMLCanvasElement; near: HTMLCanvasElement; bough: HTMLCanvasElement }
let set: Dusk | null = null;
function build(): Dusk {
  smokes.length = 0;
  lights.length = 0;
  const lay = (paint: (c: Ctx) => void): HTMLCanvasElement => paintOnce(W, BASE_H, paint);
  return {
    sky: lay(paintSky),
    clouds: [cloud('a', 150, 34), cloud('b', 110, 24), cloud('c', 190, 30)],
    far: lay(paintFar),
    town: lay((c) => {
      ([[-6, 40, 172, 1], [30, 44, 164, 0], [70, 52, 176, 3], [118, 38, 170, 2], [154, 50, 178, 5], [226, 44, 190, 1], [264, 40, 182, 4], [300, 56, 194, 7], [352, 40, 188, 6], [388, 52, 192, 3], [436, 48, 180, 2]] as const).forEach(([x, w, e, k]) => townhouse(c, x, w, e, k, `t${x}`));
      // More of the street, for a wider screen.
      for (let x = 486, i = 0; x < W; i++) {
        const w = [46, 38, 54, 42][i % 4]!;
        townhouse(c, x, w, [176, 188, 170, 182][i % 4]!, [4, 1, 6, 2][i % 4]!, `t${x}`);
        x += w;
      }
    }),
    near: lay(paintNear),
    bough: lay(paintBough),
  };
}

const LEAF = [['.##', '###', '##.'], ['.#.', '###', '.#.'], ['##.', '###', '..#'], ['...', '###', '...']];
export function dusk(c: Ctx, t: number): void {
  if (set?.sky.width !== W) set = build();
  // The city stands on the lower edge; a taller screen has more sky.
  const up = H - BASE_H;
  px(c, SKY[0]!, 0, 0, W, up);
  c.save();
  c.translate(0, up);
  c.drawImage(set.sky, 0, 0);
  for (let i = 0; i < 60 + up / 3; i++) {
    const [x, y] = [(i * 167.3) % W, ((i * 71.7) % (96 + up)) * (0.5 + ((i * 13) % 7) / 12) - up];
    if (Math.hypot(x - MX, y - MY) < 56) continue;
    const k = Math.sin(t * (0.8 + (i % 5) * 0.4) + i * 2);
    px(c, k > 0.6 ? '#ffffff' : k > -0.3 ? '#c8b0f0' : '#7c64b8', x, y);
    if (i % 9 === 0 && k > 0) { px(c, '#a894e0', x - 1, y, 3); px(c, '#a894e0', x, y - 1, 1, 3); px(c, '#ffffff', x, y); }
  }
  ([[0, 300, 92, 2.6], [1, 60, 116, 3.6], [2, 190, 128, 4.6], [1, 420, 46, 1.8]] as const).forEach(([n, x, y, v]) => {
    const img = set!.clouds[n]!;
    const span = W + img.width;
    c.drawImage(img, Math.round((x + t * v) % span) - img.width, y);
  });
  c.drawImage(set.far, 0, 0);
  // What has come up behind the houses, and the light it makes there.
  const throne = 171 + Math.round(Math.sin(t * 0.7) * 2);
  c.globalCompositeOperation = 'lighter';
  for (const [r, a] of [[52, 0.03], [46, 0.03], [41, 0.04], [36, 0.05], [30, 0.06]] as const) { c.globalAlpha = a; blob(c, GLOW.throne, MX - 22, throne - 14, r, r * 0.9); }
  c.globalAlpha = 1;
  c.globalCompositeOperation = 'source-over';
  spiritIcon(c, 'throne', MX - 22, throne, t);
  spiritIcon(c, 'hush', 211, 178 + Math.sin(t * 0.9 + 1) * 3, t + 1);
  spiritIcon(c, 'mourner', 284, 174 + Math.sin(t * 0.8) * 2, t);
  spiritIcon(c, 'lock', 402, 184 + Math.sin(t * 0.6 + 2) * 1.5, t * 0.5);
  puff(c, smokes, t);
  c.drawImage(set.town, 0, 0);
  // Somebody trims a lamp, somebody goes to bed.
  lights.forEach((w, i) => {
    const k = Math.sin(t * 0.35 + i * 2.4);
    if (k > 0.93) px(c, 'rgba(36,20,76,0.85)', w.x, w.y, w.w, w.h);
    else if (Math.sin(t * 7 + i * 5) > 0.8) px(c, '#fff4b4', w.x + 1, w.y + 1, w.w - 3, w.h - 4);
  });
  lanterns(c, t);
  c.drawImage(set.near, 0, 0);
  spiritIcon(c, 'watcher', 436 + Math.sin(t * 0.6) * 12, 128 + Math.sin(t * 1.3) * 6, t);
  // The Ruler, with a light, and things that keep just out of it.
  c.globalCompositeOperation = 'lighter';
  for (const r of [36, 29, 22, 15]) { c.globalAlpha = 0.11 + 0.012 * Math.sin(t * 8 + r); blob(c, '#ff9c48', 264, RIDGE - 11, r, r * 0.8); }
  c.globalAlpha = 1;
  c.globalCompositeOperation = 'source-over';
  drawPerson(c, 'ruler', 'right', 0, 252, RIDGE - 2);
  px(c, '#24103c', 262, RIDGE - 16, 7, 11); px(c, R.gold[2], 263, RIDGE - 15, 5, 9); px(c, '#ffe88c', 264, RIDGE - 13, 3, 5); px(c, '#ffffff', 265, RIDGE - 12 + (Math.floor(t * 7) % 2), 1, 2); px(c, R.gold[4], 263, RIDGE - 15, 4); px(c, R.gold[3], 264, RIDGE - 18, 3);
  for (const [x, k] of [[366, 0], [412, 1.73]] as const) spiritIcon(c, 'gnaw', x + Math.sin(t * 0.5 + k) * 9, RIDGE - 2, t * 0.9 + k);
  c.translate(0, -up);
  c.drawImage(set.bough, 0, 0, W, 80, Math.round(Math.sin(t * 0.8)), Math.round(Math.sin(t * 0.55) * 0.8), W, 80);
  for (let i = 0; i < 26; i++) {
    const v = 9 + (i % 5) * 3;
    const x = (((i * 83 - t * (12 + (i % 4) * 5) + Math.sin(t * 1.4 + i) * 9) % (W + 20)) + W + 20) % (W + 20) - 10;
    const y = ((i * 47 + t * v) % (H + 20)) - 10;
    const s = LEAF[Math.floor(t * 4 + i) % 4]!;
    const ramp = LEAVES[i % 4]!;
    s.forEach((row, b) => [...row].forEach((ch, a) => { if (ch === '#') px(c, ramp[a + b < 2 ? 5 : a + b < 3 ? 4 : 2]!, Math.floor(x) + a, Math.floor(y) + b); }));
  }
  c.restore();
}
let puffs: HTMLCanvasElement[] | null = null;
function puff(c: Ctx, from: Array<[number, number]>, t: number): void {
  puffs ??= [2, 3, 4, 5, 6, 7].map((r) => paintOnce(18, 16, (k) => { blob(k, '#7c5098', 10, 9, r, r * 0.8); blob(k, '#c088a8', 9, 8, r * 0.8, r * 0.6); }));
  for (const [x, y] of from) for (let i = 0; i < 5; i++) {
    const k = (t * 0.12 + i / 5 + x * 0.017) % 1;
    c.globalAlpha = [0.55, 0.5, 0.42, 0.3, 0.18, 0.08][Math.floor(k * 6)]!;
    c.drawImage(puffs[Math.floor(k * 6)]!, Math.round(x + k * 16 + Math.sin(k * 6 + x) * 2.5) - 9, Math.round(y - k * 25) - 8);
  }
  c.globalAlpha = 1;
}
let paper: Array<{ body: HTMLCanvasElement; glow: HTMLCanvasElement }> | null = null;
const PAPER = [R.red, R.gold, R.leafCool, R.autumn, R.blossom];
/** Paper lanterns on a line between the chimneys, moving with the wind. */
function lanterns(c: Ctx, t: number): void {
  paper ??= PAPER.map((p) => ({
    glow: paintOnce(30, 28, (k) => { k.globalAlpha = 0.3; for (const q of [14, 12, 10, 8]) blob(k, p[q > 10 ? 3 : 4]!, 15, 14, q, q * 0.95); }),
    body: paintOnce(13, 19, (k) => {
      blob(k, '#24103c', 6, 7, 6, 6);
      blob(k, p[2]!, 6, 7, 5, 5); blob(k, p[3]!, 6, 7, 4, 5); blob(k, p[4]!, 5, 7, 2, 4); px(k, '#fff8d0', 4, 5, 3, 5);
      for (const q of [4, 7, 10]) px(k, p[2]!, 2, q, 8);
      px(k, R.gold[1], 3, 1, 6, 2); px(k, R.gold[4], 3, 1, 3); px(k, R.gold[1], 4, 12, 4, 2); px(k, p[3]!, 5, 14, 1, 4); px(k, p[2]!, 7, 14, 1, 3);
    }),
  }));
  for (const [ax, ay, bx, by, n, sag] of [[230, 170, 444, 162, 9, 17], [-8, 190, 204, 180, 8, 11]] as const) {
    const at = (q: number): [number, number] => [ax + (bx - ax) * q + Math.sin(t * 0.9 + q * 4) * 1.5 * Math.sin(q * Math.PI), ay + (by - ay) * q + Math.sin(q * Math.PI) * (sag + Math.sin(t * 0.7) * 1.2)];
    for (let i = 0; i <= 54; i++) { const [x, y] = at(i / 54); px(c, '#24103c', x, y, 4, 1); }
    for (let i = 0; i < n; i++) {
      const [x, y] = at((i + 0.5) / n);
      const s = Math.round(Math.sin(t * 1.6 + i * 1.3) * 1.4);
      const p = paper[i % 5]!;
      const [X, Y] = [Math.round(x) + s, Math.round(y) + 3];
      c.globalCompositeOperation = 'lighter';
      c.globalAlpha = 0.28 + 0.06 * Math.sin(t * 6 + i * 3);
      c.drawImage(p.glow, X - 15, Y - 9);
      c.globalAlpha = 1;
      c.globalCompositeOperation = 'source-over';
      px(c, '#24103c', x, y, 1, 3);
      c.drawImage(p.body, X - 6, Y - 2);
    }
  }
}

// ------------------------------------------------------------ the name

const LW = 40;
const LH = 54;
const inOval = (x: number, y: number, cx: number, cy: number, rx: number, ry: number): boolean => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1;
/** Fat slab letters, cut with a knife: heavy stems, thin joins, feet that flare. */
const LETTERS: Record<string, (x: number, y: number) => boolean> = {
  C: (x, y) => {
    const ring = inOval(x, y, 20.5, 27, 19.5, 26) && !inOval(x, y, 24, 27, 10.5, 16);
    return (ring && !(x > 25 && y > 20.5 && y < 35)) || (x > 27 && x < 37 && y > 5 && y < 21 - (x - 27) * 0.1) && !inOval(x, y, 24, 27, 10.5, 16) || (x > 28 && x < 38 && y > 35 + (38 - x) * 0.3 && y < 45 && !inOval(x, y, 24, 27, 10.5, 16));
  },
  R: (x, y) => {
    const stem = (x > 4 && x < 17 && y > 1 && y < 53) || (y > 45 + Math.abs(x - 10.5) * 0.2 && y < 53 && x > 0 && x < 20) || (y > 1 && y < 8 && x > 0 && x < 20);
    const bowl = inOval(x, y, 20, 17, 18, 16) && x > 14 && !inOval(x, y, 20, 17, 7, 6.5);
    const leg = y > 28 && y < 53 && x > 12 + (y - 28) * 0.62 && x < 26 + (y - 28) * 0.56;
    return stem || bowl || leg || (y > 46 && y < 53 && x > 27 && x < 40);
  },
  O: (x, y) => inOval(x, y, 20, 27, 20, 26) && !inOval(x, y, 20, 27, 8.6, 15),
  P: (x, y) => (x > 4 && x < 17 && y > 1 && y < 53) || (y > 45 + Math.abs(x - 10.5) * 0.2 && y < 53 && x > 0 && x < 22) || (y > 1 && y < 8 && x > 0 && x < 20) || (inOval(x, y, 20, 19, 19, 18) && x > 14 && !inOval(x, y, 20.5, 19, 7.5, 8)),
  S: (x, y) => {
    const up = inOval(x, y, 20, 16, 17.5, 15.4) && !inOval(x, y, 22, 16.5, 7.6, 5.4);
    const down = inOval(x, y, 20, 37, 18.6, 16.4) && !inOval(x, y, 18, 36.8, 8, 6);
    return (up && !(x > 19 && y > 16.5 && y < 26 - (x - 19) * 0.35)) || (down && !(x < 21 && y < 36.5 && y > 27 + (21 - x) * 0.35)) || (x > 29 && x < 37 && y > 4 && y < 17) || (x > 2 && x < 10 && y > 36 && y < 50);
  },
};
let sign: { canvas: HTMLCanvasElement; edge: Array<[number, number]> } | null = null;
function carveName(): NonNullable<typeof sign> {
  const r = rngFor('sprigs');
  const edge: Array<[number, number]> = [];
  const canvas = paintOnce(236, 84, (ctx) => {
    [...'CROPS'].forEach((ch, i) => {
      const X = 8 + i * 43;
      const Y = 16 + [2, 0, 3, -1, 2][i]!;
      const shape = (x: number, y: number): boolean => LETTERS[ch]!(x + 0.5, y + 0.5);
      const grain = clouding(`letter${i}`, 13, 1.6);
      const fine = clouding(`grain${i}`, 5, 1.2);
      const knot = [[9, 30], [10, 20], [6, 27], [10, 36], [30, 40]][i]!;
      const face = emboss(LW, LH, shape, R.gold, 2.6, (x, y, d) => {
        if (d < 2.9) return (x * 5 + y * 3) % 23 === 0 ? 1.2 : -0.1;
        // Inside the gilt edge the letter is sunk: first its shadow, then red timber.
        const lip = !shape(x - 3, y - 3) || !shape(x - 4, y - 3) || !shape(x - 2, y - 4);
        const sill = !shape(x + 3, y + 3) || !shape(x + 2, y + 4);
        if (lip) return '#5c1428';
        const k = Math.hypot(x - knot[0]!, (y - knot[1]!) * 1.5);
        const t = 3.1 - (y / LH) * 1.4 + grain(x, y + Math.sin(x * 0.2) * 2) * 1.1 + (fine(x, y) > 0.35 ? -0.9 : 0) + (k < 1.6 ? -2.5 : k < 3.4 ? (Math.floor(k) % 2 ? -1 : 0.6) : 0);
        return sill ? '#f8a058' : (['#6c1830', '#922434', '#b83a34', '#d8583a', '#f07c48', '#ffac64'] as const)[Math.max(0, Math.min(5, Math.floor(t)))]!;
      });
      // The thickness of the wood, going down and to the right.
      const side = makeCanvas(LW + 2, LH + 2);
      side.ctx.drawImage(face, 0, 0);
      side.ctx.globalCompositeOperation = 'source-in';
      for (const [d, col] of [[6, '#1c0a30'], [5, '#3c1430'], [4, '#5c2234'], [3, '#74302e'], [2, '#5c2234'], [1, '#3c1430']] as const) {
        px(side.ctx, col, 0, 0, LW + 2, LH + 2);
        ctx.drawImage(side.canvas, X + Math.ceil(d / 2), Y + d);
      }
      ctx.drawImage(face, X, Y);
      for (let y = 0; y < LH; y++) for (let x = 0; x < LW; x++) if (shape(x, y) && (!shape(x - 1, y) || !shape(x, y - 1))) edge.push([X + 1 + x, Y + 1 + y]);
    });
    // A crown, set crooked on the O.
    const crown = emboss(34, 22, (x, y) => {
      const u = x - 16.5;
      const b = y + u * 0.1;
      if (b > 13 && b < 20 && Math.abs(u) < 14) return true;
      return [[-13, 4], [-6.5, 6], [0, 1.5], [6.5, 6], [13, 4]].some(([p, q]) => (b >= q! + 2 && b < 15 && Math.abs(u - p! * (1 - (b - q!) * 0.012)) < 0.8 + (b - q! - 2) * 0.36) || inOval(u, b, p!, q!, 2.1, 2.1));
    }, R.gold, 2, (x, y) => {
      const u = x - 16.5;
      const b = Math.round(y + u * 0.1);
      if (b === 15) return -1.6;
      if (b > 15 && b < 19) { const g = Math.round(u + 14) % 7; if (g < 3) return (Math.floor((u + 14) / 7) % 2 ? R.water : R.red)[g === 0 && b < 18 ? 5 : g === 1 ? 3 : 2]!; }
      return 0;
    });
    ctx.drawImage(crown, 97, 0);
    // Vines have found it: the name has stood here for a long time.
    const vine = (pts: Array<[number, number]>, bloom: number): void => {
      for (let i = 1; i < pts.length; i++) {
        const [[ax, ay], [bx, by]] = [pts[i - 1]!, pts[i]!];
        const k = Math.ceil(Math.hypot(bx - ax, by - ay));
        for (let q = 0; q < k; q++) {
          const x = Math.round(ax + ((bx - ax) * q) / k + Math.sin((i * k + q) * 0.35) * 1.6);
          const y = Math.round(ay + ((by - ay) * q) / k + Math.cos((i * k + q) * 0.3) * 1.2);
          px(ctx, '#0c2438', x - 1, y, 3, 2); px(ctx, R.leaf[2], x, y); 
          if (q % 5 === 2) sprig(x + (q % 2 ? 3 : -4), y + (q % 10 < 5 ? -3 : 2), r() < 0.5);
        }
        if ((i + bloom) % 2) flower(Math.round(bx), Math.round(by), i);
      }
    };
    const sprig = (x: number, y: number, left: boolean): void => {
      const rows = ['.###..', '#4543.', '#34432', '.#3221', '..###.'];
      const t = r() < 0.4 ? 1 : 0;
      rows.forEach((row, b) => [...row].forEach((ch, a) => { if (ch !== '.') px(ctx, ch === '#' ? '#0c2438' : R.leaf[Math.max(1, Number(ch) - t)]!, x + (left ? 5 - a : a) - 2, y + b - 2); }));
    };
    const flower = (x: number, y: number, k: number): void => {
      const p = [R.blossom, R.red, R.cloth][k % 3]!;
      blob(ctx, '#3c1444', x, y, 5, 5);
      for (const [a, b, t] of [[-2, -2, 5], [1, -2, 4], [-3, 1, 4], [2, 1, 3], [0, 2, 2]] as const) blob(ctx, p[t]!, x + a, y + b, 2, 2);
      px(ctx, R.gold[4], x - 1, y - 1, 2, 2); px(ctx, R.gold[2], x, y);
    };
    vine([[4, 78], [10, 62], [26, 70], [46, 74], [60, 66]], 0);
    vine([[232, 74], [218, 64], [200, 72], [186, 76], [168, 68]], 1);
    vine([[222, 20], [230, 30], [226, 44]], 1);
  });
  return { canvas, edge };
}
function logo(c: Ctx, x: number, y: number, t: number): void {
  sign ??= carveName();
  c.drawImage(sign.canvas, x - 8, y - 16);
  // A gleam runs along the gilding now and then.
  const at = ((t * 90) % 620) - 30;
  for (const [a, b] of sign.edge) { const d = Math.abs(a + b * 0.6 - at); if (d < 4) px(c, d < 2 ? '#ffffff' : '#fff4b4', x - 8 + a, y - 16 + b); }
}
