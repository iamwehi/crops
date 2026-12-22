/** Keyboard, mouse and gamepad, reduced to named buttons. In a menu H, J, K and L go left, down, up and right; in a fight they strike and dash. `pressed` is true for one tick. */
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

  constructor(target: HTMLCanvasElement, toScreen: (x: number, y: number) => { x: number; y: number }, onGesture: () => void) {
    addEventListener('keydown', (e) => {
      const b = KEYS[e.code];
      if (!b || e.metaKey || e.ctrlKey || e.altKey) return;
      e.preventDefault();
      onGesture();
      if (e.repeat && !['up', 'down'].includes(b[0]!)) return;
      this.held.add(e.code);
      this.mouse.active = false;
      for (const x of b) this.queue.add(x);
    });
    addEventListener('keyup', (e) => this.held.delete(e.code));
    addEventListener('blur', () => this.held.clear());
    target.addEventListener('pointermove', (e) => {
      Object.assign(this.mouse, toScreen(e.clientX, e.clientY), { active: true });
      this.m.moved = true;
    });
    target.addEventListener('pointerdown', (e) => {
      onGesture();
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

  /** Once per animation frame, before any ticks. */
  poll(): void {
    const pad = navigator.getGamepads?.().find((p) => p);
    const is = new Set<Button>();
    this.padAxes = { x: 0, y: 0 };
    if (pad) {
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
    return this.padWas.has(b);
  }
  axis(): { x: number; y: number } {
    if (this.padAxes.x || this.padAxes.y) return this.padAxes;
    const x = Number(this.down('right')) - Number(this.down('left'));
    const y = Number(this.down('down')) - Number(this.down('up'));
    const n = Math.hypot(x, y) || 1;
    return { x: x / n, y: y / n };
  }
}
