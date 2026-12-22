/** A plain player for the tests: dodges what it is warned of, otherwise walks up to the most pressing spirit and strikes. */
import { SPIRITS, type Fight, type FightInput } from './fight';

/** The same player with a quarter of a second between seeing and doing, and no dodging. */
export function slowBot(): (f: Fight) => FightInput {
  const late: FightInput[] = [];
  return (f) => {
    late.push(botInput(f, 0));
    return late.length > 15 ? late.shift()! : { x: 0, y: 0, attack: false, dash: false, burst: false };
  };
}

export function botInput(f: Fight, skill = 1): FightInput {
  const p = f.player;
  const out: FightInput = { x: 0, y: 0, attack: false, dash: false, burst: p.meter >= 100 && f.spirits.filter((s) => Math.hypot(s.x - p.x, s.y - p.y) < f.cfg.stats.burst).length >= 2 };
  const up = f.spirits.filter((s) => s.rise <= 0);
  const goal = (s: (typeof up)[number]): number => Math.hypot(s.x - p.x, s.y - p.y) + (s.kind === 'gnaw' || s.kind === 'lock' ? Math.hypot(s.x - f.lamp.x, s.y - f.lamp.y) * 0.6 : 0);
  const t = [...up].sort((a, b) => goal(a) - goal(b))[0];
  const head = (x: number, y: number): void => {
    const d = Math.hypot(x - p.x, y - p.y) || 1;
    out.x = (x - p.x) / d;
    out.y = (y - p.y) / d;
  };
  const shot = f.shots.find((b) => !b.mine && Math.hypot(b.x - p.x, b.y - p.y + 7) < 24);
  if (shot && p.swingCd <= 0 && p.silent <= 0 && skill > 0.5) return { ...out, attack: true, aim: { x: shot.x, y: shot.y } };
  if (!t) {
    if (Math.hypot(f.lamp.x - p.x, f.lamp.y + 16 - p.y) > 12) head(f.lamp.x, f.lamp.y + 16);
    return out;
  }
  const d = Math.hypot(t.x - p.x, t.y - p.y);
  const reach = f.cfg.stats.reach + SPIRITS[t.kind].r - 4;
  if (d > reach) head(t.x, t.y);
  else {
    // Step back while the arm recovers.
    if (d < SPIRITS[t.kind].r + 12) {
      head(t.x, t.y);
      out.x *= -1;
      out.y *= -1;
    }
    out.attack = p.swingCd <= 0;
    out.aim = { x: t.x, y: t.y };
  }
  if (skill > 0.5 && ((d < SPIRITS[t.kind].r + 8 && p.swingCd > 0.1) || (t.kind === 'throne' && t.mode === 9 && d < 60))) {
    head(t.x, t.y);
    [out.x, out.y] = [-out.y, out.x];
    out.dash = true;
  }
  return out;
}
