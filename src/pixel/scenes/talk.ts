/** A conversation: pulls beats from the story and shows them a page at a time. */
import { CAST } from '../../v2/content/cast';
import type { Beat, ChoiceView, Game } from '../../v2/game/game';
import { VOICES } from '../../v2/game/skills';
import { SAY_LINE, drawText, measure, wrap } from '../engine/font';
import { H, W, type Ctx } from '../engine/screen';
import { lang } from '../i18n';
import { px } from '../art/paint';
import { R } from '../art/palette';
import { dayIsDone } from '../story/rest';
import { ATTR_COLOR, C, INKS, List, panel, para, picture, plaque, seal, type App } from './app';

const ROWS = 5;
const BOX = 100;
interface Page { name: string; color: string; ink: string; portrait: HTMLCanvasElement | null; text: string; /** Set for a screen this wide, in this language. */ wide: string; lines: string[]; from: number; /** Said or sealed aloud: on parchment. What is only thought or seen is on blue. */ paper: boolean }

export class Talk {
  private page: Page | null = null;
  private typed = 0;
  private list: List | null = null;
  private choices: ChoiceView[] = [];
  /** Signing cannot be undone, so a decree is asked for twice. */
  private armed = -1;
  done = false;
  /** The decree has been read out, and only the end of the day is left. */
  dayDone = false;

  constructor(private app: App, private game: Game) {
    this.advance();
  }

  private show(name: string, color: string, text: string, ink: string = C.text, portrait: HTMLCanvasElement | null = null, paper = false): void {
    this.page = { name, color, ink, portrait, paper, text, wide: '', lines: [], from: 0 };
    this.set(this.page);
    this.typed = 0;
  }

  /** Breaks the page into lines, again whenever the window or the language has changed. */
  private set(p: Page): void {
    const wide = `${W} ${lang()}`;
    if (p.wide === wide) return;
    p.wide = wide;
    p.lines = wrap(p.text, Math.min(W - (p.portrait ? 106 : 36), 440));
    p.from = Math.min(p.from, Math.floor((p.lines.length - 1) / ROWS) * ROWS);
  }

  private advance(): void {
    this.list = null;
    for (;;) {
      const b: Beat = this.game.next();
      switch (b.kind) {
        case 'line': {
          if (b.tone === 'picked') continue; // the player has just read it on the button
          if (b.tone === 'decree') {
            this.app.audio.play('seal');
            return this.show('Signed and sealed', C.red, b.text, INKS.red, null, true);
          }
          if (b.voice) return this.show(VOICES[b.voice].name, ATTR_COLOR[VOICES[b.voice].attr], b.text, '#ddd0f0');
          // The first the Ruler hears of what the decree has done.
          if (!b.who && !b.tone && this.game.s.aftermath && dayIsDone(this.game)) return this.show('What came of it', C.gold, b.text, INKS.text, null, true);
          if (!b.who) return this.show('', C.dim, b.text, b.tone === 'system' ? C.gold : '#d5cbb8');
          const m = CAST[b.who];
          const look = b.who === 'you' ? 'ruler' : this.game.lookOf(b.who);
          return this.show(m?.name ?? b.who, m?.color ?? C.text, b.text, INKS.text, this.app.assets.portraits.get(look) ?? null, true);
        }
        case 'passive':
          return this.show(VOICES[b.voice].name, ATTR_COLOR[VOICES[b.voice].attr], b.text, '#ddd0f0');
        case 'roll':
          this.app.audio.play(b.roll.success ? 'win' : 'clang');
          return this.show(b.roll.success ? 'Success' : 'Failure', b.roll.success ? C.green : C.red, b.text, C.dim);
        case 'card':
          return this.show(b.title, C.gold, b.sub, C.text);
        case 'choices':
          if (dayIsDone(this.game)) {
            this.done = this.dayDone = true;
            return;
          }
          this.choices = b.choices;
          this.armed = -1;
          this.list = new List(
            b.choices.map((ch) => ({
              text: `${ch.check ? `[${VOICES[ch.check.voice].name} ${Math.round(ch.check.odds * 100)}%${ch.check.kind === 'red' ? ', once' : ''}] ` : ''}${ch.decide && !ch.disabled ? 'SIGN: ' : ''}${ch.text}`,
              why: ch.disabled,
              color: ch.decide ? C.gold : ch.check ? ATTR_COLOR[VOICES[ch.check.voice].attr] : ch.stale ? C.dim : C.text,
              disabled: !!ch.disabled,
            })),
          );
          return;
        case 'end':
          this.done = true;
          return;
      }
    }
  }

  private full(): number {
    return this.page ? this.page.lines.slice(this.page.from, this.page.from + ROWS).join('').length : 0;
  }

  update(dt: number): void {
    const { input, audio } = this.app;
    if (this.list) {
      const i = this.list.update(this.app);
      if (i === null) return;
      const ch = this.choices[i]!;
      if (ch.decide && this.armed !== i) {
        this.armed = i;
        return;
      }
      this.game.pick(ch.index);
      return this.advance();
    }
    const p = this.page;
    if (!p) return;
    const was = Math.floor(this.typed);
    this.typed = Math.min(this.full(), this.typed + dt * 95);
    if (Math.floor(this.typed / 4) !== Math.floor(was / 4) && p.portrait) audio.play('blip');
    if (!input.pressed('ok') && !input.pressed('next') && !input.mouse.click) return;
    if (this.typed < this.full()) this.typed = this.full();
    else if (p.from + ROWS < p.lines.length) {
      p.from += ROWS;
      this.typed = 0;
    } else this.advance();
  }

  draw(c: Ctx): void {
    let bottom = H - 4;
    const hot = this.list ? this.choices[this.list.sel] : undefined;
    if (this.list) {
      const h = Math.min(124, this.list.height(W - 20));
      panel(c, 4, bottom - h - 10, W - 8, h + 10, 1, 'night', false);
      this.list.draw(c, 10, bottom - h - 5, W - 20, h);
      bottom -= h + 12;
    }
    const y = bottom - BOX;
    // What a decree will do is not told beforehand: only that it cannot be undone.
    if (hot?.decide && this.armed === this.list!.sel) {
      panel(c, 4, y + 30, W - 8, BOX - 30, 1, 'paper');
      drawText(c, 'This cannot be taken back. Once more to seal it.', 16, y + 40, INKS.red);
      para(c, hot.text, 16, y + 57, W - 80, INKS.text, 2);
      seal(c, W - 46, y + 52);
      return;
    }
    const p = this.page;
    if (!p) return;
    this.set(p);
    panel(c, 4, y, W - 8, BOX, 1, p.paper ? 'paper' : 'night');
    let x = 16;
    if (p.portrait) {
      picture(c, p.portrait, 12, y + 18);
      x = 86;
    }
    if (p.name) {
      // The name hangs on a board nailed over the top rail.
      plaque(c, x - 6, y + 2, measure(p.name) + 13, 16);
      drawText(c, p.name, x, y + 7, p.color, { shadow: '#24081c' });
    }
    if (p.paper && !p.portrait && p.ink === INKS.red) seal(c, W - 46, y - 5);
    let left = this.list ? 1e9 : Math.floor(this.typed);
    p.lines.slice(p.from, p.from + ROWS).forEach((l, i) => {
      drawText(c, l.slice(0, Math.max(0, left)), x, y + (p.name ? 24 : 14) + i * SAY_LINE, p.ink, { shadow: p.paper ? '#e2c08a' : '#0c0828' });
      left -= l.length;
    });
    if (!this.list && this.typed >= this.full() && Math.floor(this.app.time * 3) % 2) for (let i = 0; i < 4; i++) px(c, p.paper ? R.red[i < 2 ? 2 : 1] : R.gold[i < 2 ? 4 : 2], W - 21 + i, y + BOX - 13 + i, 8 - i * 2, 1);
  }
}
