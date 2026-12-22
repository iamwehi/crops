/** The wheel in the corner while playing, and what it opens: language, music, sound. The game stands still behind it. */
import { px } from '../art/paint';
import { drawText } from '../engine/font';
import { H, W, type Ctx } from '../engine/screen';
import { LANGS, lang, nextLang } from '../i18n';
import { C, List, panel, plaque, type App, type Item } from './app';
import { frame } from './title';

const SIZE = 18;
const WHEEL = ['....##....', '.##.##.##.', '.########.', '..##..##..', '###....###', '###....###', '..##..##..', '.########.', '.##.##.##.', '....##....'];
/** Under the line at the top right, which is there by day and by night. The button to the night stands to the left of it. */
const spot = (): { x: number; y: number } => ({ x: W - SIZE - 5, y: 24 });
export const WHEEL_ROOM = SIZE + 6;

export function overWheel(x: number, y: number): boolean {
  const s = spot();
  return x >= s.x - 2 && x < s.x + SIZE + 2 && y >= s.y - 2 && y < s.y + SIZE + 2;
}
export function drawWheel(c: Ctx, lit: boolean): void {
  const { x, y } = spot();
  plaque(c, x, y, SIZE, SIZE);
  WHEEL.forEach((r, j) => { for (const m of r.matchAll(/#+/g)) { px(c, '#24081c', x + 5 + m.index, y + 5 + j, m[0].length, 1); px(c, lit ? '#fff6d0' : C.gold, x + 4 + m.index, y + 4 + j, m[0].length, 1); } });
  if (lit) frame(c, x - 2, y - 2, SIZE + 4, SIZE + 4, C.gold);
}

export class Settings {
  private list: List;
  constructor(private app: App, private close: () => void) {
    this.list = new List(this.rows());
  }
  private rows(): Item[] {
    const { audio } = this.app;
    return [{ text: `Language: ${LANGS[lang()]}` }, { text: audio.quiet ? 'Music: off' : 'Music: on' }, { text: audio.muted ? 'Sound: off' : 'Sound: on' }, { text: 'Go on', color: C.gold }];
  }
  update(): void {
    const { input, audio } = this.app;
    if (input.pressed('menu') || input.pressed('settings') || input.mouse.right || (input.mouse.click && overWheel(input.mouse.x, input.mouse.y))) return this.close();
    this.list.set(this.rows());
    const i = this.list.update(this.app);
    if (i === 0) void nextLang();
    else if (i === 1) audio.toggleMusic();
    else if (i === 2) audio.toggle();
    else if (i === 3) this.close();
  }
  draw(c: Ctx): void {
    c.fillStyle = 'rgba(10,7,18,0.6)';
    c.fillRect(0, 0, W, H);
    this.list.set(this.rows());
    const [w, h] = [220, this.list.height(190) + 58];
    const [x, y] = [Math.round((W - w) / 2), Math.round((H - h) / 2)];
    panel(c, x, y, w, h);
    drawText(c, 'Settings', W / 2, y + 14, C.gold, { align: 'center', scale: 2, shadow: '#0c0828' });
    this.list.draw(c, x + 15, y + 42, 190, h - 58);
  }
}
