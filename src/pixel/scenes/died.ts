/** The end of a reign. Two words. */
import { drawText } from '../engine/font';
import { H, W, type Ctx } from '../engine/screen';
import { C, type App, type Scene } from './app';
import { forHands } from './lines';
import { TitleScene } from './title';

export class DiedScene implements Scene {
  private t = 0;
  constructor(private app: App, private next: () => Scene = () => new TitleScene(app)) {
    app.audio.music(null);
    app.audio.play('lose');
    app.hush();
  }
  update(dt: number): void {
    this.t += dt;
    const { input } = this.app;
    // Not by the blow that was still being struck.
    if (this.t > 1.6 && (input.pressed('ok') || input.pressed('menu') || input.mouse.click)) this.app.go(this.next);
  }
  draw(c: Ctx): void {
    c.fillStyle = '#050308';
    c.fillRect(0, 0, W, H);
    // It comes up in steps, like everything else that fades here.
    const k = Math.min(1, Math.floor(this.t * 6) / 9);
    const mid = Math.round(H / 2);
    c.globalAlpha = k * 0.5;
    c.fillStyle = '#1c040c';
    c.fillRect(0, mid - 40, W, 80);
    c.globalAlpha = k;
    drawText(c, 'YOU DIED', W / 2, mid - 24, '#c01c30', { align: 'center', scale: 6 });
    c.globalAlpha = 1;
    if (this.t > 3 && Math.floor(this.t * 1.4) % 2) drawText(c, forHands('Enter', 'Tap'), W / 2, H - 24, C.dim, { align: 'center' });
  }
}
