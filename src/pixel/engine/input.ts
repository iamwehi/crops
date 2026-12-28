/** Keyboard, mouse, gamepad and fingers, reduced to named buttons. In a menu H, J, K and L go left, down, up and right; in a fight they strike and dash. `pressed` is true for one tick. */
import { NOTCH, TAP, lean, setTouching } from './touch';

export type Button = 'up' | 'down' | 'left' | 'right' | 'ok' | 'attack' | 'dash' | 'burst' | 'map' | 'menu' | 'mute' | 'next' | 'prev' | 'west' | 'east' | 'night' | 'settings';

const KEYS: Record<string, Button[]> = {
  ArrowUp: ['up'], KeyW: ['up'], ArrowDown: ['down'], KeyS: ['down'], ArrowLeft: ['left'], KeyA: ['left'], ArrowRight: ['right'], KeyD: ['right'],
  Enter: ['ok'], KeyE: ['ok'], Space: ['ok', 'dash'], KeyJ: ['attack', 'next'], KeyX: ['attack'], KeyK: ['dash', 'prev'], ShiftLeft: ['dash'], KeyL: ['burst', 'east'], KeyH: ['west'], KeyC: ['burst'], KeyQ: ['burst'],
  KeyM: ['map'], KeyN: ['night'], KeyO: ['settings'], Tab: ['menu'], Escape: ['menu'], Digit0: ['mute'],
};
const PAD: Array<[number, Button[]]> = [
  [12, ['up']], [13, ['down']], [14, ['left']], [15, ['right']], [0, ['ok', 'dash']], [2, ['attack']], [1, ['burst']], [3, ['map']], [8, ['night']], [9, ['menu']],
];

export class Input {
  private held = new Set<string>();
  private queue = new Set<Button>();
  private now = new Set<Button>();
  private padWas = new Set<Button>();
  private padAxes = { x: 0, y: 0 };
  /** Mouse in screen pixels; `moved` and `click` last one tick. */
  mouse = { x: 0, y: 0, moved: false, click: false, right: false, active: false, wheel: 0 };
  private m = { moved: false, click: false, right: false, wheel: 0 };
  /** Whether a finger that slides steers the Ruler. If not, it turns a list. */
  private steers = false;
  private fingers = new Map<number, { x: number; y: number; slid: boolean; /** Began before the screen changed: it does nothing more. */ spent: boolean }>();
  /** The finger that steers, where the foot of its stick is on the page, and which way it leans. */
  stick: { id: number; ox: number; oy: number; x: number; y: number } | null = null;
  /** Buttons on the glass, by the finger that holds them. */
  private thumbs = new Map<number, Button>();

  constructor(private target: HTMLCanvasElement, private toScreen: (x: number, y: number) => { x: number; y: number }, private onGesture: () => void) {
    addEventListener('keydown', (e) => {
      const b = KEYS[e.code];
      if (!b || e.metaKey || e.ctrlKey || e.altKey) return;
      e.preventDefault();
      onGesture();
      setTouching(false);
      if (e.repeat && !['up', 'down'].includes(b[0]!)) return;
      this.held.add(e.code);
      this.mouse.active = false;
      for (const x of b) this.queue.add(x);
    });
    addEventListener('keyup', (e) => this.held.delete(e.code));
    addEventListener('blur', () => {
      this.held.clear();
      this.letGo();
    });
    this.listenToFingers();
    target.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'touch') return;
      Object.assign(this.mouse, toScreen(e.clientX, e.clientY), { active: true });
      this.m.moved = true;
    });
    target.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'touch') return;
      onGesture();
      setTouching(false);
      Object.assign(this.mouse, toScreen(e.clientX, e.clientY), { active: true });
      if (e.button === 2) this.m.right = true;
      else this.m.click = true;
    });
    target.addEventListener('contextmenu', (e) => e.preventDefault());
    target.addEventListener('wheel', (e) => {
      e.preventDefault();
      this.m.wheel += Math.sign(e.deltaY);
    }, { passive: false });
  }

  /** On the whole page: a thumb may rest beside the picture. What a finger does is known when it lifts, or when it slides. */
  private listenToFingers(): void {
    addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'touch') return;
      this.onGesture();
      setTouching(true);
      this.mouse.active = false;
      if (!(e.target as Element).closest?.('button')) this.fingers.set(e.pointerId, { x: e.clientX, y: e.clientY, slid: false, spent: false });
    });
    addEventListener('pointermove', (e) => {
      const f = this.fingers.get(e.pointerId);
      if (!f || f.spent) return;
      if (!f.slid && Math.hypot(e.clientX - f.x, e.clientY - f.y) < TAP) return;
      f.slid = true;
      if (this.steers) {
        if (this.stick && this.stick.id !== e.pointerId) return;
        const { ox, oy } = this.stick ?? { ox: f.x, oy: f.y };
        this.stick = { id: e.pointerId, ...lean(ox, oy, e.clientX, e.clientY) };
        return;
      }
      // The list goes the way the finger does.
      const n = Math.trunc((f.y - e.clientY) / NOTCH);
      if (!n) return;
      f.y -= n * NOTCH;
      this.m.wheel += n;
    });
    const up = (e: PointerEvent): void => {
      this.thumbs.delete(e.pointerId);
      if (this.stick?.id === e.pointerId) this.stick = null;
      const f = this.fingers.get(e.pointerId);
      if (!f) return;
      this.fingers.delete(e.pointerId);
      // Some browsers only let sound start when the finger lifts.
      this.onGesture();
      if (f.slid || f.spent || e.type === 'pointercancel') return;
      const r = this.target.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) return;
      Object.assign(this.mouse, this.toScreen(e.clientX, e.clientY));
      this.m.click = true;
    };
    addEventListener('pointerup', up);
    addEventListener('pointercancel', up);
  }
  /** What sliding a finger does from now on. Whatever is on the glass at that moment has done its work. */
  steer(on: boolean): void {
    if (this.steers !== on) this.letGo();
    this.steers = on;
  }
  letGo(): void {
    for (const f of this.fingers.values()) f.spent = true;
    this.stick = null;
    this.thumbs.clear();
  }
  /** A button on the glass goes down. It comes up with the finger that pressed it. */
  thumb(id: number, b: Button): void {
    this.thumbs.set(id, b);
    this.queue.add(b);
  }

  /** Once per animation frame, before any ticks. */
  poll(): void {
    const pad = navigator.getGamepads?.().find((p) => p);
    const is = new Set<Button>();
    this.padAxes = { x: 0, y: 0 };
    if (pad) {
      if (pad.buttons.some((b) => b.pressed)) setTouching(false);
      for (const [i, bs] of PAD) if (pad.buttons[i]?.pressed) bs.forEach((b) => is.add(b));
      const [x = 0, y = 0] = pad.axes;
      if (Math.hypot(x, y) > 0.3) this.padAxes = { x, y };
      if (y < -0.6) is.add('up');
      if (y > 0.6) is.add('down');
    }
    for (const b of is) if (!this.padWas.has(b)) this.queue.add(b);
    this.padWas = is;
  }
  begin(): void {
    this.now = this.queue;
    this.queue = new Set();
    Object.assign(this.mouse, this.m);
    this.m = { moved: false, click: false, right: false, wheel: 0 };
  }
  /** Forget everything pressed this tick, so a new scene does not read the key that opened it. */
  clear(): void {
    this.now.clear();
    this.mouse.click = this.mouse.right = false;
  }
  pressed(b: Button): boolean {
    return this.now.has(b);
  }
  down(b: Button): boolean {
    for (const k of this.held) if (KEYS[k]?.includes(b)) return true;
    for (const t of this.thumbs.values()) if (t === b) return true;
    return this.padWas.has(b);
  }
  axis(): { x: number; y: number } {
    if (this.stick) return { x: this.stick.x, y: this.stick.y };
    if (this.padAxes.x || this.padAxes.y) return this.padAxes;
    const x = Number(this.down('right')) - Number(this.down('left'));
    const y = Number(this.down('down')) - Number(this.down('up'));
    const n = Math.hypot(x, y) || 1;
    return { x: x / n, y: y / n };
  }
}
