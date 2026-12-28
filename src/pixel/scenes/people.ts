/** After the verdict: what became of everybody, a card each. The words are v1's epilogues; only who knocked at the bank is added, where v1 leaves it out. */
import type { WalkawayResult } from '../../engine/walkaway';
import { cityMap } from '../art/citymap';
import { px } from '../art/paint';
import { LINE, SAY_LINE, drawText, wrap } from '../engine/font';
import { H, W, type Ctx } from '../engine/screen';
import { sentences } from '../i18n';
import { forHands } from './lines';
import { C, INKS, panel, picture, plaque, type App, type Scene } from './app';

export interface Card { look: string | null; name: string; text: string }
const HEIR: Record<string, string> = { Teo: 'teo', 'Councillor Brandt': 'brandt-sash', 'Sergeant Dace': 'dace', Hollis: 'hollis', 'Castellan Systems': 'vale' };

/** Everybody has wondered since the first season who tries the vault at three. Nobody is left to wonder. */
function knocking(w: WalkawayResult): string[] {
  if (w.epilogues.some((e) => (e.character.id === 'ruth' || e.character.id === 'hollis') && /Brandt's people/.test(e.text))) return [];
  const shut = w.before.flags.includes('bug_bounty') || w.before.flags.includes('bank_fixed');
  return ["It was Brandt's people who came down the wire every night at three, looking for money for weapons.", shut ? 'They went away with nothing.' : ''];
}
export function cards(w: WalkawayResult): Card[] {
  const flags = new Set(w.before.flags);
  return [
    { look: HEIR[w.successorName] ?? null, name: `In your chair: ${w.successorName}`, text: w.successorText },
    ...w.epilogues.filter((e) => e.text).map(({ character: { id, name }, text }) => ({
      look: id === 'brandt' && flags.has('brandt_deal') ? 'brandt-sash' : id, name, text: id === 'ruth' ? sentences(text, ...knocking(w)) : text,
    })),
  ];
}
/** Room for the words beside a portrait. */
export const TEXT_W = 300;
export const ROWS = 8;

export class PeopleScene implements Scene {
  private i = 0;
  private t = 0;
  private readonly cards: Card[];
  constructor(private app: App, w: WalkawayResult, private done: () => void) {
    this.cards = cards(w);
    app.audio.music('night');
    app.hush();
  }
  update(dt: number): void {
    const { input, audio } = this.app;
    this.t += dt;
    if (input.pressed('menu')) return this.done();
    if (this.t < 0.35) return;
    const back = input.pressed('left') || input.pressed('west');
    if (back && this.i) this.i--;
    else if (input.pressed('ok') || input.pressed('next') || input.pressed('right') || input.pressed('east') || input.mouse.click) {
      if (this.i === this.cards.length - 1) return this.done();
      this.i++;
    } else return;
    this.t = 0;
    audio.play('move');
  }
  draw(c: Ctx): void {
    const card = this.cards[this.i]!;
    c.drawImage(cityMap(W, H).img, 0, 0);
    px(c, 'rgba(12,8,40,0.62)', 0, 0, W, H);
    drawText(c, 'What became of them', W / 2, Math.round(H / 2) - 100, C.gold, { align: 'center', scale: 2, shadow: '#0c0828' });
    const [w, h] = [TEXT_W + 108, 146];
    const [x, y] = [Math.round((W - w) / 2), Math.round(H / 2) - 68];
    panel(c, x, y, w, h, 1, 'paper');
    const face = card.look && this.app.assets.portraits.get(card.look);
    if (face) picture(c, face, x + 16, y + 40);
    else plaque(c, x + 16, y + 40, 64, 64, true);
    plaque(c, x + 90, y + 10, w - 104, 17);
    drawText(c, card.name, x + 97, y + 15, C.gold, { shadow: '#24081c' });
    const lines = wrap(card.text, TEXT_W);
    // One more than there is room for, as some languages need, goes in when they stand closer.
    const step = lines.length > ROWS ? LINE : SAY_LINE;
    lines.slice(0, ROWS + 1).forEach((l, k) => drawText(c, l, x + 92, y + 36 + k * step, INKS.text, { shadow: '#e2c08a' }));
    this.cards.forEach((_, k) => px(c, k === this.i ? C.gold : '#6a5c94', Math.round(W / 2) - this.cards.length * 5 + k * 10, y + h + 12, 5, 5));
    if (Math.floor(this.app.time * 1.4) % 2) drawText(c, forHands('Enter', 'Tap'), W / 2, y + h + 24, C.text, { align: 'center', shadow: '#0c0828' });
  }
}
