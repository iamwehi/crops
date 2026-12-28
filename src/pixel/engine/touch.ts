/** Whether the game is played with fingers just now. It begins with what the device says of itself and follows whatever is used last. */
let on = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
const listeners: Array<() => void> = [];

export const touching = (): boolean => on;
export const onTouching = (fn: () => void): void => void listeners.push(fn);
export function setTouching(now: boolean): void {
  if (on === now) return;
  on = now;
  for (const fn of listeners) fn();
}
/** Added on every side of a small thing to press, so that a finger can find it. */
export const slack = (least = 0): number => (on ? Math.max(8, least) : least);

/** How far a finger may wander and still have tapped, in page pixels. */
export const TAP = 10;
/** How far the finger drags the stick before the stick follows it. */
export const THROW = 44;
/** A slide of so much turns a list by one row. */
export const NOTCH = 24;

/** Where a stick points after the finger has gone from (ox, oy) to (x, y), and where its foot is then. All or nothing: nobody creeps. */
export function lean(ox: number, oy: number, x: number, y: number): { x: number; y: number; ox: number; oy: number } {
  const [dx, dy] = [x - ox, y - oy];
  const d = Math.hypot(dx, dy);
  if (d < TAP) return { x: 0, y: 0, ox, oy };
  const over = Math.max(0, d - THROW) / d;
  return { x: dx / d, y: dy / d, ox: ox + dx * over, oy: oy + dy * over };
}
