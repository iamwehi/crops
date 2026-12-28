/** Before the endless night: what to carry out of everything the main story has given. */
import { drawText } from '../engine/font';
import { BASE_H, BASE_W, H, W, type Ctx } from '../engine/screen';
import { BOONS, BOON_BY_ID, endlessStats, endlessWaves } from '../night/muster';
import { POCKETS, keep, relics, wear, type Relics } from '../relics';
import { setBest, wonSoFar } from '../save';
import { tr } from '../i18n';
import { slack } from '../engine/touch';
import { C, drawRelic, panel, plaque, type App, type Scene } from './app';
import { NightScene } from './night';
import { TitleScene, dusk, frame } from './title';

const COLS = 6;
const CELL = 38;
const STEP = 46;
const GX = (BASE_W - STEP * COLS + STEP - CELL) / 2;
const GY = 96;
const GO = BOONS.length;
const BACK = GO + 1;

export class PackScene implements Scene {
  readonly pad = { hands: 'leave' } as const;
  /** Which of the things, then the button, then the way back. */
  private sel = GO;
  private r: Relics;
  /** The last thing chosen did not fit. */
  private full = false;
  constructor(private app: App) {
    keep(wonSoFar());
    this.r = relics();
    // Somebody with things to choose from begins among them.
    if (this.r.found.length && !this.r.worn.length) this.sel = BOONS.findIndex((b) => this.r.found.includes(b.id));
  }
  private cell(i: number): [number, number] {
    return [GX + (i % COLS) * STEP, GY + Math.floor(i / COLS) * STEP];
  }
  private at(mx: number, my: number): number {
    const [x, y] = [mx - Math.round((W - BASE_W) / 2), my - Math.round((H - BASE_H) / 2)];
    const i = BOONS.findIndex((_, k) => {
      const [a, b] = this.cell(k);
      return x >= a && x < a + CELL && y >= b && y < b + CELL;
    });
    if (i >= 0) return i;
    if (x >= 150 && x < 330 && y >= 224 && y < 246) return GO;
    return x >= 200 && x < 280 && y >= 250 - slack() / 4 && y < 266 + slack() ? BACK : -1;
  }
  private choose(): void {
    const { app } = this;
    if (this.sel === BACK) return app.go(() => new TitleScene(app));
    if (this.sel === GO) {
      app.audio.play('ok');
      return this.start();
    }
    const b = BOONS[this.sel]!;
    this.full = false;
    if (wear(b.id)) app.audio.play('ok');
    else {
      app.audio.play('clang');
      this.full = this.r.found.includes(b.id);
    }
    this.r = relics();
  }
  private start(): void {
    const { app } = this;
    const seed = (Math.random() * 2 ** 32) >>> 0;
    app.go(() => new NightScene(app, {
      loc: (['a', 'b', 'c', 'd', 'e'] as const)[seed % 5]!, title: 'The endless night', sign: 'No decree, no morning. Only the lamp, and how long you can keep it.', waves: endlessWaves(seed), stats: endlessStats(this.r.worn), seed, teach: true, endless: true, boons: [],
      record: (f) => setBest(f.slain),
      done: () => app.go(() => new TitleScene(app)),
    }));
  }
  update(): void {
    const { input, audio } = this.app;
    if (input.pressed('menu')) return this.app.go(() => new TitleScene(this.app));
    const was = this.sel;
    const up = input.pressed('up') || input.pressed('prev');
    const down = input.pressed('down') || input.pressed('next');
    if (this.sel < GO) {
      if (input.pressed('left') || input.pressed('west')) this.sel = Math.max(0, this.sel - 1);
      if (input.pressed('right') || input.pressed('east')) this.sel = Math.min(GO - 1, this.sel + 1);
      if (down) this.sel = this.sel + COLS < GO ? this.sel + COLS : GO;
      if (up && this.sel >= COLS) this.sel -= COLS;
    } else if (up) this.sel = this.sel === BACK ? GO : COLS + 2;
    else if (down) this.sel = BACK;
    const over = this.at(input.mouse.x, input.mouse.y);
    if (over >= 0 && (input.mouse.moved || input.mouse.click)) this.sel = over;
    if (this.sel !== was) {
      this.full = false;
      audio.play('move');
    }
    if (input.pressed('ok') || (input.mouse.click && over >= 0)) this.choose();
  }
  draw(c: Ctx): void {
    const t = this.app.time;
    const { found, worn } = this.r;
    dusk(this.app.screen.low, t);
    this.app.screen.show();
    c.fillStyle = 'rgba(16,10,48,0.66)';
    c.fillRect(0, 0, W, H);
    c.save();
    c.translate(Math.round((W - BASE_W) / 2), Math.round((H - BASE_H) / 2));
    const mid = BASE_W / 2;
    drawText(c, 'What will you carry?', mid, 6, C.gold, { align: 'center', scale: 2, shadow: '#1c0e3c' });
    drawText(c, found.length ? `Won in the main story. ${POCKETS} pockets.` : 'Win nights in the main story to find things.', mid, 30, C.text, { align: 'center', shadow: '#1c0e3c' });
    for (let i = 0; i < POCKETS; i++) {
      const x = mid - (POCKETS * STEP - (STEP - CELL)) / 2 + i * STEP;
      this.tile(c, x, 46, worn[i] ?? null, true);
    }
    BOONS.forEach((b, i) => {
      const [x, y] = this.cell(i);
      const has = found.includes(b.id);
      this.tile(c, x, y, has ? b.id : null, has);
      if (!has) drawText(c, '?', x + CELL / 2, y + 15, '#6a5c94', { align: 'center' });
      if (worn.includes(b.id)) frame(c, x - 1, y - 1, CELL + 2, CELL + 2, C.green);
      if (this.sel === i) frame(c, x - 3, y - 3, CELL + 6, CELL + 6, Math.floor(t * 4) % 2 ? '#fff6d0' : C.gold);
    });
    const b = BOONS[this.sel];
    if (b) {
      const has = found.includes(b.id);
      const on = worn.includes(b.id);
      drawText(c, has ? b.name : 'Not found yet', mid, 192, on ? C.green : has ? C.gold : C.dim, { align: 'center', shadow: '#1c0e3c' });
      drawText(c, this.full ? 'Your pockets are full. Take something out first.' : has ? `${b.text} ${on ? '(carried)' : ''}`.trim() : 'Win nights in the main story.', mid, 206, this.full ? C.red : C.text, { align: 'center', shadow: '#1c0e3c' });
    } else drawText(c, worn.length ? worn.map((id) => tr(BOON_BY_ID.get(id)!.name)).join(', ') : 'Nothing in your pockets.', mid, 199, C.dim, { align: 'center', shadow: '#1c0e3c' });
    plaque(c, 150, 224, 180, 22);
    if (this.sel === GO) frame(c, 148, 222, 184, 26, Math.floor(t * 4) % 2 ? C.gold : '#fff6d0');
    drawText(c, 'Go out', mid, 231, C.gold, { align: 'center', shadow: '#24081c' });
    drawText(c, 'Back', mid, 254, this.sel === BACK ? C.gold : C.dim, { align: 'center', shadow: '#1c0e3c' });
    c.restore();
  }
  private tile(c: Ctx, x: number, y: number, id: string | null, open: boolean): void {
    if (id) drawRelic(c, id, x, y, 1);
    else panel(c, x, y, CELL, CELL, open ? 1 : 0.6, 'night', false);
  }
}
