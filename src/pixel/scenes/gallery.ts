/** Every way a reign can end: the ones that have happened can be watched again, the others are dark. */
import type { VerdictId } from '../../engine/walkaway';
import { px } from '../art/paint';
import { endings, type Endings } from '../endings';
import { drawText } from '../engine/font';
import { BASE_H, BASE_W, H, W, makeCanvas, type Ctx } from '../engine/screen';
import { TILE } from '../world/maps';
import { slack } from '../engine/touch';
import { C, picture, type App, type Scene } from './app';
import { DISASTERS } from './disasters';
import { EndingScene, VERDICT, drawDisaster } from './ending';
import { TitleScene, dusk, frame } from './title';
import { World } from './world';

/** Under each picture, and what to try while it is still dark. */
export const CARDS: Array<{ id: string; name: string; hint: string }> = [
  { id: 'rebellion', name: 'Rebellion', hint: 'Somebody on your council would like your chair.' },
  { id: 'war', name: 'Invasion', hint: 'It can happen to any city.' },
  { id: 'great-breach', name: 'Breach', hint: 'It can happen to any city.' },
  { id: 'red-river', name: 'Red river', hint: 'It can happen to any city.' },
  { id: 'bank-run', name: 'Bank run', hint: 'It can happen to any city.' },
  { id: 'iron-ward', name: 'Iron Ward', hint: 'First, people must be allowed to vote.' },
];
const COLS = 3;
const [PW, PH] = [128, 64];
const [SX, SY] = [150, 94];
const [GX, GY] = [(BASE_W - SX * (COLS - 1) - PW) / 2, 41];
const BACK = CARDS.length;
const pictures = new Map<string, HTMLCanvasElement>();

export class GalleryScene implements Scene {
  readonly pad = { hands: 'leave' } as const;
  private readonly e: Endings = endings();
  constructor(private app: App, private sel = Math.max(0, CARDS.findIndex((c) => c.id === endings().last))) {
    app.audio.music('day');
    app.hush();
  }
  private spot(i: number): [number, number] {
    return [GX + (i % COLS) * SX, GY + Math.floor(i / COLS) * SY];
  }
  private at(mx: number, my: number): number {
    const [x, y] = [mx - Math.round((W - BASE_W) / 2), my - Math.round((H - BASE_H) / 2)];
    const i = CARDS.findIndex((_, k) => {
      const [a, b] = this.spot(k);
      return x >= a - 5 && x < a + PW + 5 && y >= b - 5 && y < b + PH + 20;
    });
    return i >= 0 ? i : x >= 200 && x < 280 && y >= 252 - slack() / 2 ? BACK : -1;
  }
  private choose(): void {
    const { app, sel } = this;
    if (sel === BACK) return app.go(() => new TitleScene(app));
    const s = this.e.seen[CARDS[sel]!.id];
    if (!s) return app.audio.play('clang');
    app.audio.play('ok');
    app.go(() => new EndingScene(app, s.ended, () => app.go(() => new GalleryScene(app, sel))));
  }
  update(): void {
    const { input, audio } = this.app;
    if (input.pressed('menu')) return this.app.go(() => new TitleScene(this.app));
    const was = this.sel;
    const up = input.pressed('up') || input.pressed('prev');
    const down = input.pressed('down') || input.pressed('next');
    if (this.sel < BACK) {
      if (input.pressed('left') || input.pressed('west')) this.sel = Math.max(0, this.sel - 1);
      if (input.pressed('right') || input.pressed('east')) this.sel = Math.min(BACK - 1, this.sel + 1);
      if (down) this.sel = this.sel + COLS < BACK ? this.sel + COLS : BACK;
      if (up && this.sel >= COLS) this.sel -= COLS;
    } else if (up) this.sel = COLS + 1;
    const over = this.at(input.mouse.x, input.mouse.y);
    if (over >= 0 && (input.mouse.moved || input.mouse.click)) this.sel = over;
    if (this.sel !== was) audio.play('move');
    if (input.pressed('ok') || (input.mouse.click && over >= 0)) this.choose();
  }
  /** One a frame, so that nothing stops while they are made: a piece of the scene itself at its height. */
  private develop(): void {
    const next = CARDS.find(({ id }) => this.e.seen[id] && !pictures.has(id));
    if (!next) return;
    const d = DISASTERS[next.id]!;
    const [t, x, y] = d.face;
    const world = new World(d.loc);
    world.look(x * TILE, y * TILE);
    const { low } = this.app.screen;
    drawDisaster(low, world, d.shot(t, 1.2), t);
    const { canvas, ctx } = makeCanvas(PW, PH);
    const sx = Math.max(0, Math.min(W - PW, Math.round(x * TILE - world.cam.x - PW / 2)));
    const sy = Math.max(0, Math.min(H - PH, Math.round(y * TILE - world.lift(x * TILE, y * TILE) - world.cam.y - PH / 2)));
    ctx.drawImage(low.canvas, sx, sy, PW, PH, 0, 0, PW, PH);
    pictures.set(next.id, canvas);
  }
  private dark(): HTMLCanvasElement {
    let p = pictures.get('?');
    if (!p) {
      const { canvas, ctx } = makeCanvas(PW, PH);
      px(ctx, '#140e30', 0, 0, PW, PH);
      for (let y = 0; y < PH; y += 4) for (let x = (y / 4) % 2 ? 2 : 0; x < PW; x += 4) px(ctx, '#1c1540', x, y, 1, 1);
      drawText(ctx, '?', PW / 2, PH / 2 - 10, '#6a5c94', { align: 'center', scale: 2 });
      pictures.set('?', (p = canvas));
    }
    return p;
  }
  draw(c: Ctx): void {
    this.develop();
    const t = this.app.time;
    dusk(this.app.screen.low, t);
    this.app.screen.show();
    c.fillStyle = 'rgba(16,10,48,0.72)';
    c.fillRect(0, 0, W, H);
    c.save();
    c.translate(Math.round((W - BASE_W) / 2), Math.round((H - BASE_H) / 2));
    const mid = BASE_W / 2;
    const ink = { shadow: '#1c0e3c' } as const;
    drawText(c, `Endings: ${CARDS.filter(({ id }) => this.e.seen[id]).length} of ${CARDS.length}`, mid, 8, C.gold, { ...ink, align: 'center', scale: 2 });
    CARDS.forEach((card, i) => {
      const [x, y] = this.spot(i);
      const s = this.e.seen[card.id];
      picture(c, (s && pictures.get(card.id)) || this.dark(), x, y);
      if (this.sel === i) frame(c, x - 7, y - 7, PW + 14, PH + 14, Math.floor(t * 4) % 2 ? '#fff6d0' : C.gold);
      drawText(c, s ? card.name : '???', x, y + PH + 10, s ? C.text : C.dim, ink);
      // One light for each way the walkaway test can come out.
      (Object.keys(VERDICT) as VerdictId[]).forEach((v, k) => {
        px(c, '#0c0828', x + PW - 27 + k * 10, y + PH + 11, 7, 7);
        px(c, s?.verdicts.includes(v) ? VERDICT[v].color : '#3a3064', x + PW - 26 + k * 10, y + PH + 12, 5, 5);
      });
    });
    const card = CARDS[this.sel];
    if (card) {
      const s = this.e.seen[card.id];
      drawText(c, s ? s.ended.catastrophe.title : 'Not seen yet', mid, 225, s ? C.gold : C.dim, { ...ink, align: 'center' });
      const v = s && VERDICT[s.ended.verdict];
      drawText(c, s ? `${s.ended.successorName} had your chair. Test ${v!.word.toLowerCase()}.` : card.hint, mid, 239, v ? v.color : C.text, { ...ink, align: 'center' });
    }
    drawText(c, 'Back', mid, 255, this.sel === BACK ? C.gold : C.dim, { ...ink, align: 'center' });
    c.restore();
  }
}
