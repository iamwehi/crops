/**
 * Buttons for thumbs, over the picture or on the deck under it. They are elements of the page, not part of the picture:
 * a finger is as large on a small screen as on a big one, and several can be down at once. Keys and mouse never see them.
 */
import type { Button, Input } from '../engine/input';
import type { Screen } from '../engine/screen';
import { onTouching, touching } from '../engine/touch';
import { R, type Ramp } from '../art/palette';
import { px } from '../art/paint';
import { emboss, panel } from './app';

/** What the hands can do now. `menu` is everything that is read or picked from. */
export type Hands = 'menu' | 'leave' | 'street' | 'night' | 'endless';
export interface Pad { hands: Hands; /** A button that would do something just now. */ glow?: Button }

type Icon = 'ok' | 'talk' | 'seal' | 'dash' | 'light' | 'map' | 'book' | 'leave';
const ICONS: Record<Icon, string[]> = {
  ok: ['..........##', '.........###', '........###.', '##.....###..', '###...###...', '.###.###....', '..#####.....', '...###......', '....#.......'],
  talk: ['.##########.', '############', '##.##.##.###', '############', '############', '.##########.', '...###......', '..##........', '.#..........'],
  seal: ['....####....', '....####....', '.....##.....', '.....##.....', '....####....', '..########..', '.##########.', '.##########.', '............', '############'],
  dash: ['##...##.....', '.##...##....', '..##...##...', '...##...##..', '....##...##.', '...##...##..', '..##...##...', '.##...##....', '##...##.....'],
  light: ['.....#......', '....##......', '....###.....', '..#.####....', '.##.####.#..', '.#######.##.', '.####.#####.', '.###...####.', '..##...###..', '...#...##...'],
  map: ['###......###', '######.#####', '#.####.##.##', '##.###.#.###', '###.##.##.##', '##.###.###.#', '#.####.#####', '######.#####', '###......###'],
  book: ['.####..####.', '#....##....#', '#.##.##.##.#', '#....##....#', '#.##.##.##.#', '#....##....#', '#.##.##.##.#', '#....##....#', '.####..####.', '.....##.....'],
  leave: ['##.....##', '###...###', '.###.###.', '..#####..', '...###...', '..#####..', '.###.###.', '###...###', '##.....##'],
};
/** Where on the hand it lies: under the thumb, then round it; `far` is out of the way of the others. */
type Place = 'main' | 'left' | 'mid' | 'top' | 'far' | 'corner';
interface Def { button: Button; icon: Icon; name: string; place: Place; ramp: Ramp; /** Only on the deck: elsewhere it would lie on the words. */ deck?: boolean }
const ok: Def = { button: 'ok', icon: 'ok', name: 'OK', place: 'main', ramp: R.red, deck: true };
const fight: Def[] = [
  { button: 'attack', icon: 'seal', name: 'Strike', place: 'main', ramp: R.red },
  { button: 'dash', icon: 'dash', name: 'Dash', place: 'left', ramp: R.blue },
  { button: 'burst', icon: 'light', name: 'Light', place: 'mid', ramp: R.gold },
];
const leave = (place: Place): Def => ({ button: 'menu', icon: 'leave', name: 'Leave', place, ramp: R.wood });
const SETS: Record<Hands, Def[]> = {
  menu: [ok],
  leave: [ok, leave('corner')],
  street: [
    { button: 'ok', icon: 'talk', name: 'Talk', place: 'main', ramp: R.red },
    { button: 'dash', icon: 'dash', name: 'Dash', place: 'left', ramp: R.blue },
    { button: 'map', icon: 'map', name: 'Map', place: 'mid', ramp: R.wood },
    { button: 'menu', icon: 'book', name: 'Journal', place: 'top', ramp: R.wood },
  ],
  night: fight,
  endless: [...fight, leave('far')],
};
/** Page pixels to a dot of a button. */
const DOT = 2;

function face(d: Def, down: boolean): HTMLCanvasElement {
  const n = d.place === 'main' ? 34 : 26;
  const c = (n - 1) / 2;
  const img = emboss(n - 2, n - 2, (x, y) => Math.hypot(x + 1 - c, y + 1 - c) < n / 2 - 1.2, d.ramp, 3, down ? () => -1 : undefined);
  const g = img.getContext('2d')!;
  const rows = ICONS[d.icon];
  const [x0, y0] = [Math.round((n - rows[0]!.length) / 2), Math.round((n - rows.length) / 2) + (down ? 1 : 0)];
  for (const [color, by] of [['#2c0e2c', 1], ['#fff6d0', 0]] as const) rows.forEach((r, j) => { for (const m of r.matchAll(/#+/g)) px(g, color, x0 + m.index + by, y0 + j + by, m[0].length, 1); });
  return img;
}

export class Thumbs {
  private readonly root = document.createElement('div');
  private readonly stick = document.createElement('div');
  private readonly wood = document.createElement('canvas');
  private readonly sets = new Map<Hands, HTMLElement>();
  private hands: Hands | null = null;
  private glow: Button | undefined;

  constructor(private input: Input, private screen: Screen) {
    this.root.id = 'thumbs';
    this.wood.className = 'wood';
    this.stick.className = 'stick';
    this.stick.append(document.createElement('i'));
    this.root.append(this.wood, this.stick);
    document.body.append(this.root);
    screen.onFit = () => this.fit();
    onTouching(() => this.fit());
    this.fit();
  }
  /** The deck is one framed board, cut to what the picture leaves. */
  private fit(): void {
    this.root.hidden = !touching();
    const { deck } = this.screen;
    this.root.style.setProperty('--deck', `${deck}px`);
    // In the middle of a tall deck, not at the foot of it.
    this.root.style.setProperty('--lift', `${deck ? Math.max(12, Math.round((deck - 172) / 2)) : 12}px`);
    if (!deck || !touching()) return;
    const [w, h] = [Math.ceil(innerWidth / DOT), Math.ceil(deck / DOT)];
    if (this.wood.width === w && this.wood.height === h) return;
    this.wood.width = w;
    this.wood.height = h;
    const c = this.wood.getContext('2d')!;
    c.imageSmoothingEnabled = false;
    panel(c, 3, 3, w - 6, h - 6, 1, 'night', false);
  }
  private build(h: Hands): HTMLElement {
    const box = document.createElement('div');
    for (const d of SETS[h]) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `${d.place}${d.deck ? ' deck' : ''}`;
      b.dataset.button = d.button;
      b.setAttribute('aria-label', d.name);
      const [up, down] = [face(d, false), face(d, true)];
      up.className = 'up';
      down.className = 'down';
      b.append(up, down);
      b.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        b.classList.add('held');
        this.input.thumb(e.pointerId, d.button);
      });
      for (const t of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) b.addEventListener(t, () => b.classList.remove('held'));
      box.append(b);
    }
    box.hidden = true;
    this.root.append(box);
    return box;
  }
  /** Every frame. Nothing while the picture is black. */
  show(pad: Pad | null): void {
    const hands = pad?.hands ?? null;
    if (hands !== this.hands) {
      if (this.hands) this.sets.get(this.hands)!.hidden = true;
      this.hands = hands;
      this.glow = undefined;
      const steers = hands === 'street' || hands === 'night' || hands === 'endless';
      this.input.letGo();
      this.input.steer(steers);
      this.stick.hidden = !steers;
      if (hands) {
        if (!this.sets.has(hands)) this.sets.set(hands, this.build(hands));
        const box = this.sets.get(hands)!;
        box.hidden = false;
        for (const b of box.children) b.classList.remove('held', 'glow');
      }
    }
    if (hands && pad!.glow !== this.glow) {
      this.glow = pad!.glow;
      for (const b of this.sets.get(hands)!.children as HTMLCollectionOf<HTMLElement>) b.classList.toggle('glow', b.dataset.button === this.glow);
    }
    // The stick stands where the thumb came down, and otherwise shows where a thumb could.
    const { stick } = this.input;
    this.stick.classList.toggle('held', !!stick);
    const knob = this.stick.firstElementChild as HTMLElement;
    knob.style.transform = stick ? `translate(${Math.round(stick.x * 30)}px, ${Math.round(stick.y * 30)}px)` : '';
    this.stick.style.left = stick ? `${stick.ox - 48}px` : '';
    this.stick.style.top = stick ? `${stick.oy - 48}px` : '';
    this.stick.style.bottom = stick ? 'auto' : '';
  }
}
