/**
 * One night's fight, as a simulation: no canvas, no sound, no clock of its own. The view reads its
 * fields and drains `events`; the tests drive it with a bot. Distances are in pixels, times in seconds.
 *
 * The Ruler has to keep a lamp burning until every wave is laid to rest. Spirits pass through walls.
 */
import { mulberry32, type Rng } from '../../engine/rng';

export type SpiritKind = 'gnaw' | 'hush' | 'lock' | 'watcher' | 'mourner' | 'throne';
export interface Stats {
  hp: number;
  reach: number;
  damage: number;
  finisher: number;
  dashEvery: number;
  dashHurts: boolean;
  burst: number;
  charge: number;
  lamp: number;
  mirror: number;
  thorns: boolean;
  mend: number;
}
export interface FightInput { x: number; y: number; attack: boolean; dash: boolean; burst: boolean; aim?: { x: number; y: number } | null }

export interface Spirit {
  id: number;
  kind: SpiritKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  hp: number;
  max: number;
  /** Direction it faces: a lock's shield is on this side. */
  fx: number;
  fy: number;
  /** Counts down to the next thing it does. */
  timer: number;
  /** While above zero it is about to act: this is the warning. */
  wind: number;
  hurt: number;
  /** Seconds left of rising out of the ground: harmless and unhittable. */
  rise: number;
  age: number;
  mode: number;
  /** How long it has been touching the Ruler: a graze does not count. */
  touch: number;
}
export interface Shot { x: number; y: number; vx: number; vy: number; mine: boolean; life: number }
export interface Ring { x: number; y: number; r: number; max: number; hit: boolean }
export type FightEvent = { t: 'swing' | 'hit' | 'clang' | 'die' | 'hurt' | 'dash' | 'burst' | 'shot' | 'deflect' | 'hush' | 'lamp' | 'wave' | 'win' | 'lose'; x: number; y: number };

export const SPIRITS: Record<SpiritKind, { hp: number; speed: number; r: number; cost: number }> = {
  gnaw: { hp: 2, speed: 50, r: 6, cost: 1 },
  hush: { hp: 5, speed: 26, r: 9, cost: 2 },
  watcher: { hp: 4, speed: 34, r: 8, cost: 2 },
  lock: { hp: 6, speed: 19, r: 10, cost: 3 },
  mourner: { hp: 8, speed: 23, r: 10, cost: 3 },
  throne: { hp: 90, speed: 22, r: 20, cost: 0 },
};

const SPEED = 82;
const DASH_TIME = 0.2;
const DASH_SPEED = 250;
const GRAZE = 0.16;
const SWING_TIME = 0.16;
const SWING_EVERY = 0.29;

export interface FightConfig {
  seed: number;
  stats: Stats;
  waves: SpiritKind[][];
  start: { x: number; y: number };
  lamp: { x: number; y: number };
  bounds: { w: number; h: number };
  solid: (x: number, y: number) => boolean;
  /** The last night of a reign: the chair cannot be put down, and the lamp does not outlast it. */
  doomed?: boolean;
}
/** Seconds with the chair before the lamp begins to fail, and how much faster it fails with every second after. */
const DOOM = { after: 25, faster: 0.16 };

export class Fight {
  readonly player = { x: 0, y: 0, fx: 0, fy: 1, hp: 0, max: 0, inv: 0, dash: 0, dashCd: 0, swing: 0, swingCd: 0, combo: 0, comboT: 0, silent: 0, meter: 0, moving: false };
  readonly lamp: { x: number; y: number; hp: number; max: number; hurt: number };
  spirits: Spirit[] = [];
  shots: Shot[] = [];
  rings: Ring[] = [];
  events: FightEvent[] = [];
  wave = -1;
  pause = 1.2;
  time = 0;
  slain = 0;
  over: 'won' | 'lost' | null = null;
  /** How often the chair has got up again, and how long it has been there. */
  risen = 0;
  private doom = 0;
  /** Expanding circle of the player's own light. */
  flare: { x: number; y: number; r: number; max: number } | null = null;
  private rng: Rng;
  private nextId = 1;
  private struck = new Set<number>();

  constructor(readonly cfg: FightConfig) {
    this.rng = mulberry32(cfg.seed);
    Object.assign(this.player, cfg.start, { hp: cfg.stats.hp, max: cfg.stats.hp });
    this.lamp = { ...cfg.lamp, hp: cfg.stats.lamp, max: cfg.stats.lamp, hurt: 0 };
  }

  private say(t: FightEvent['t'], x: number, y: number): void {
    this.events.push({ t, x, y });
  }

  spawn(kind: SpiritKind, x?: number, y?: number, rise = 0.9): Spirit {
    if (x === undefined || y === undefined) {
      const a = this.rng() * Math.PI * 2;
      const d = 135 + this.rng() * 50;
      x = this.lamp.x + Math.cos(a) * d * 1.25;
      y = this.lamp.y + Math.sin(a) * d * 0.8;
    }
    const def = SPIRITS[kind];
    const s: Spirit = {
      id: this.nextId++, kind, x: Math.min(this.cfg.bounds.w - 12, Math.max(12, x)), y: Math.min(this.cfg.bounds.h - 8, Math.max(16, y)),
      vx: 0, vy: 0, hp: def.hp, max: def.hp, fx: 0, fy: 1, timer: 1.4 + this.rng() * 1.6, wind: 0, hurt: 0, rise, age: this.rng() * 9, mode: 0, touch: 0,
    };
    this.spirits.push(s);
    return s;
  }

  update(dt: number, input: FightInput): void {
    if (this.over) return;
    this.time += dt;
    this.waves(dt);
    this.movePlayer(dt, input);
    this.fightPlayer(dt, input);
    for (const s of [...this.spirits]) this.think(s, dt);
    this.moveShots(dt);
    this.moveRings(dt);
    this.lamp.hurt = Math.max(0, this.lamp.hurt - dt);
    if (this.cfg.doomed && this.spirits.some((s) => s.kind === 'throne' && s.rise <= 0)) {
      this.doom += dt;
      this.lamp.hp = Math.max(0, this.lamp.hp - Math.max(0, this.doom - DOOM.after) * DOOM.faster * dt);
    }
    this.spirits = this.spirits.filter((s) => s.hp > 0);
    if (this.player.hp <= 0 || this.lamp.hp <= 0) this.end('lost');
    else if (!this.spirits.length && this.wave >= this.cfg.waves.length - 1 && this.pause <= 0) this.end('won');
  }

  private end(how: 'won' | 'lost'): void {
    this.over = how;
    this.say(how === 'won' ? 'win' : 'lose', this.player.x, this.player.y);
  }

  private waves(dt: number): void {
    if (this.spirits.length || this.wave >= this.cfg.waves.length - 1) {
      if (this.wave >= 0 && !this.spirits.length) this.pause = 0;
      return;
    }
    this.pause -= dt;
    if (this.pause > 0) return;
    this.wave++;
    if (this.wave > 0) this.player.hp = Math.min(this.player.max, this.player.hp + this.cfg.stats.mend);
    for (const k of this.cfg.waves[this.wave]!) this.spawn(k);
    this.pause = 1.4;
    this.say('wave', this.lamp.x, this.lamp.y);
  }

  // ------------------------------------------------------------ the Ruler

  private blocked(x: number, y: number): boolean {
    const { solid } = this.cfg;
    return solid(x - 5, y - 4) || solid(x + 5, y - 4) || solid(x - 5, y) || solid(x + 5, y);
  }

  private movePlayer(dt: number, i: FightInput): void {
    const p = this.player;
    p.moving = !!(i.x || i.y);
    p.inv = Math.max(0, p.inv - dt);
    p.dashCd = Math.max(0, p.dashCd - dt);
    p.silent = Math.max(0, p.silent - dt);
    if (p.dash <= 0 && p.moving && p.swing <= 0) {
      p.fx = i.x;
      p.fy = i.y;
    }
    if (i.dash && p.dash <= 0 && p.dashCd <= 0) {
      if (p.moving) {
        p.fx = i.x;
        p.fy = i.y;
      }
      p.dash = DASH_TIME;
      p.dashCd = this.cfg.stats.dashEvery;
      p.inv = Math.max(p.inv, DASH_TIME + 0.06);
      this.struck.clear();
      this.say('dash', p.x, p.y);
    }
    let vx = i.x * SPEED;
    let vy = i.y * SPEED;
    if (p.dash > 0) {
      p.dash -= dt;
      const n = Math.hypot(p.fx, p.fy) || 1;
      vx = (p.fx / n) * DASH_SPEED;
      vy = (p.fy / n) * DASH_SPEED;
      if (this.cfg.stats.dashHurts)
        for (const s of this.spirits) if (s.rise <= 0 && !this.struck.has(s.id) && Math.hypot(s.x - p.x, s.y - p.y) < SPIRITS[s.kind].r + 9) this.wound(s, 1, p.fx, p.fy, true);
    } else if (p.swing > 0) {
      vx *= 0.45;
      vy *= 0.45;
    }
    if (!this.blocked(p.x + vx * dt, p.y)) p.x += vx * dt;
    if (!this.blocked(p.x, p.y + vy * dt)) p.y += vy * dt;
  }

  private fightPlayer(dt: number, i: FightInput): void {
    const p = this.player;
    const st = this.cfg.stats;
    p.swingCd = Math.max(0, p.swingCd - dt);
    p.comboT = Math.max(0, p.comboT - dt);
    if (!p.comboT) p.combo = 0;
    if (i.attack && p.swingCd <= 0 && p.dash <= 0) {
      if (p.silent > 0) this.say('lamp', p.x, p.y);
      else {
        if (i.aim) {
          const n = Math.hypot(i.aim.x - p.x, i.aim.y - p.y) || 1;
          p.fx = (i.aim.x - p.x) / n;
          p.fy = (i.aim.y - p.y) / n;
        }
        p.combo = (p.combo % 3) + 1;
        p.comboT = 0.6;
        p.swing = SWING_TIME;
        p.swingCd = p.combo === 3 ? SWING_EVERY * 1.5 : SWING_EVERY;
        this.struck.clear();
        this.say('swing', p.x, p.y);
      }
    }
    if (p.swing > 0) {
      p.swing -= dt;
      const finisher = p.combo === 3;
      const n = Math.hypot(p.fx, p.fy) || 1;
      const cover = (x: number, y: number, r: number): boolean => {
        const dx = x - p.x;
        const dy = y - (p.y - 6);
        const d = Math.hypot(dx, dy);
        return d < st.reach + r && (d < 12 || finisher || (dx * p.fx + dy * p.fy) / (d * n) > 0.15);
      };
      for (const s of this.spirits) {
        if (s.rise > 0 || this.struck.has(s.id) || !cover(s.x, s.y - 6, SPIRITS[s.kind].r)) continue;
        this.wound(s, finisher ? st.damage + st.finisher : st.damage, p.fx, p.fy, finisher);
      }
      for (const b of this.shots) {
        if (b.mine || !cover(b.x, b.y, 5)) continue;
        // Sent back at whatever is nearest.
        const to = this.nearest(b.x, b.y);
        const v = 230;
        const d = to ? Math.hypot(to.x - b.x, to.y - 6 - b.y) || 1 : 1;
        Object.assign(b, { mine: true, life: 1.6, vx: to ? ((to.x - b.x) / d) * v : p.fx * v, vy: to ? ((to.y - 6 - b.y) / d) * v : p.fy * v });
        this.say('deflect', b.x, b.y);
        p.meter = Math.min(100, p.meter + 6 * st.charge);
      }
    }
    if (i.burst && p.meter >= 100 && !this.flare) {
      p.meter = 0;
      p.inv = Math.max(p.inv, 0.5);
      this.flare = { x: p.x, y: p.y - 6, r: 0, max: st.burst };
      this.lamp.hp = Math.min(this.lamp.max, this.lamp.hp + 12);
      this.struck.clear();
      this.say('burst', p.x, p.y);
    }
    if (this.flare) {
      const f = this.flare;
      f.r += dt * 320;
      for (const s of this.spirits) if (s.rise <= 0 && !this.struck.has(s.id) && Math.hypot(s.x - f.x, s.y - 6 - f.y) < f.r) this.wound(s, 4, s.x - f.x, s.y - f.y, true, true);
      this.shots = this.shots.filter((b) => b.mine || Math.hypot(b.x - f.x, b.y - f.y) > f.r);
      if (f.r >= f.max) this.flare = null;
    }
  }

  nearest(x: number, y: number): Spirit | null {
    let best: Spirit | null = null;
    let bd = Infinity;
    for (const s of this.spirits) {
      const d = Math.hypot(s.x - x, s.y - y);
      if (s.hp > 0 && s.rise <= 0 && d < bd) [best, bd] = [s, d];
    }
    return best;
  }

  private wound(s: Spirit, dmg: number, dx: number, dy: number, heavy: boolean, byLight = false): void {
    this.struck.add(s.id);
    const n = Math.hypot(dx, dy) || 1;
    // The shield turns a light blow from the front; a third blow, a blow from behind or light goes through.
    if (s.kind === 'lock' && !heavy && (dx * s.fx + dy * s.fy) / n < -0.2) {
      this.say('clang', s.x + s.fx * 8, s.y - 6);
      return;
    }
    s.hp -= dmg;
    s.hurt = 0.14;
    const push = s.kind === 'throne' ? 12 : heavy ? 190 : 120;
    s.vx += (dx / n) * push;
    s.vy += (dy / n) * push;
    if (s.kind !== 'throne') s.wind = 0;
    if (!byLight) this.player.meter = Math.min(100, this.player.meter + 7 * this.cfg.stats.charge);
    if (s.kind === 'throne' && s.hp <= 0 && this.cfg.doomed) {
      // Beaten, it is simply full again: angrier, and it calls the others anew.
      s.hp = s.max;
      s.fx = 0;
      this.risen++;
      this.rings.push({ x: s.x, y: s.y - 6, r: 10, max: 150, hit: false });
      this.say('wave', s.x, s.y);
    }
    this.say(s.hp > 0 ? 'hit' : 'die', s.x, s.y - 6);
    if (s.hp > 0) return;
    this.slain++;
    if (s.kind === 'mourner') for (const k of [-1, 1]) this.spawn('gnaw', s.x + k * 9, s.y, 0.35);
    if (s.kind === 'throne') for (const o of this.spirits) o.hp = 0;
  }

  hurtPlayer(): void {
    const p = this.player;
    if (p.inv > 0 || this.over) return;
    p.hp--;
    p.inv = 1.2;
    this.say('hurt', p.x, p.y);
  }

  private hurtLamp(n: number): void {
    this.lamp.hp = Math.max(0, this.lamp.hp - n);
    this.lamp.hurt = 0.2;
    this.say('lamp', this.lamp.x, this.lamp.y);
  }

  // ------------------------------------------------------------ the spirits

  private think(s: Spirit, dt: number): void {
    if (s.hp <= 0) return;
    s.age += dt;
    s.hurt = Math.max(0, s.hurt - dt);
    if (s.rise > 0) {
      s.rise -= dt;
      return;
    }
    const p = this.player;
    const def = SPIRITS[s.kind];
    const to = (x: number, y: number): { x: number; y: number; d: number } => {
      const d = Math.hypot(x - s.x, y - s.y) || 1;
      return { x: (x - s.x) / d, y: (y - s.y) / d, d };
    };
    const me = to(p.x, p.y);
    const light = to(this.lamp.x, this.lamp.y);
    let gx = 0;
    let gy = 0;
    s.timer -= dt;

    if (s.kind === 'gnaw') {
      // Runs at the lamp unless the Ruler is right there.
      const t = me.d < 34 ? me : light;
      const wob = Math.sin(s.age * 7) * 0.5;
      gx = t.x - t.y * wob;
      gy = t.y + t.x * wob;
    } else if (s.kind === 'hush') {
      if (s.wind > 0) {
        s.wind -= dt;
        if (s.wind <= 0) {
          this.rings.push({ x: s.x, y: s.y - 4, r: 6, max: 78, hit: false });
          this.say('hush', s.x, s.y);
          s.timer = 3.4;
        }
      } else {
        [gx, gy] = [me.x, me.y];
        if (s.timer <= 0 && me.d < 110) s.wind = 0.7;
      }
    } else if (s.kind === 'lock') {
      const t = me.d < 60 ? me : light;
      // It turns slowly: that is how to get behind it.
      const k = Math.min(1, dt * 1.9);
      s.fx += (t.x - s.fx) * k;
      s.fy += (t.y - s.fy) * k;
      [gx, gy] = [s.fx, s.fy];
    } else if (s.kind === 'watcher') {
      s.fx = me.x;
      s.fy = me.y;
      if (s.wind > 0) {
        s.wind -= dt;
        if (s.wind <= 0) {
          this.shoot(s, me.x, me.y);
          s.timer = 2.2 + this.rng();
        }
      } else {
        const want = me.d > 105 ? 1 : me.d < 75 ? -0.8 : 0;
        gx = me.x * want - me.y * 0.6;
        gy = me.y * want + me.x * 0.6;
        // Over a roof it could not be reached, so it comes back to the street.
        if (this.cfg.solid(s.x, s.y)) [gx, gy] = [light.x, light.y];
        else if (s.timer <= 0 && me.d < 170) s.wind = 0.75;
      }
    } else if (s.kind === 'mourner') {
      [gx, gy] = [me.x, me.y];
    } else this.throne(s, dt, me, (x, y) => ([gx, gy] = [x, y]));

    // They keep a little apart, so a crowd reads as a crowd.
    for (const o of this.spirits) {
      if (o === s || o.rise > 0) continue;
      const d = Math.hypot(s.x - o.x, s.y - o.y);
      const min = (def.r + SPIRITS[o.kind].r) * 0.8;
      if (d < min && d > 0.01) {
        gx += ((s.x - o.x) / d) * 0.8;
        gy += ((s.y - o.y) / d) * 0.8;
      }
    }
    const drag = Math.exp(-7 * dt);
    s.vx *= drag;
    s.vy *= drag;
    const stun = s.hurt > 0 && s.kind !== 'throne' ? 0 : 1;
    s.x = Math.min(this.cfg.bounds.w - 8, Math.max(8, s.x + (gx * def.speed * stun + s.vx) * dt));
    s.y = Math.min(this.cfg.bounds.h - 4, Math.max(14, s.y + (gy * def.speed * stun + s.vy) * dt));

    const touching = Math.hypot(p.x - s.x, p.y - s.y) < def.r + 2 && s.hurt <= 0 && p.inv <= 0;
    s.touch = touching ? s.touch + dt : 0;
    if (s.touch > (s.mode === 9 ? 0 : GRAZE)) {
      this.hurtPlayer();
      s.touch = 0;
      if (s.kind !== 'throne') {
        s.vx -= me.x * 230;
        s.vy -= me.y * 230;
      }
    }
    if (s.kind !== 'watcher' && s.kind !== 'hush' && s.kind !== 'mourner' && Math.hypot(this.lamp.x - s.x, this.lamp.y - s.y) < def.r + 9 && s.mode !== 9 && s.wind <= 0) {
      s.wind -= dt;
      if (s.wind <= -0.8) {
        s.wind = 0;
        this.hurtLamp(s.kind === 'gnaw' ? 4 : 9);
        if (this.cfg.stats.thorns) this.wound(s, 1, s.x - this.lamp.x, s.y - this.lamp.y, true, true);
      }
    }
  }

  private shoot(s: Spirit, x: number, y: number, v = 125): void {
    this.shots.push({ x: s.x, y: s.y - 8, vx: x * v, vy: y * v, mine: false, life: 3 });
    this.say('shot', s.x, s.y);
  }

  /** The Empty Chair: fans of shots, a charge with a warning, and it calls others as it weakens. */
  private throne(s: Spirit, dt: number, me: { x: number; y: number; d: number }, go: (x: number, y: number) => void): void {
    s.timer -= dt * 0.6 * this.risen;
    const hurtBy = 1 - s.hp / s.max;
    const phase = hurtBy > 0.66 ? 2 : hurtBy > 0.33 ? 1 : 0;
    if (phase > s.fx) {
      s.fx = phase; // fx doubles as "highest phase announced": the chair has no shield to face
      this.rings.push({ x: s.x, y: s.y - 6, r: 10, max: 120, hit: false });
      this.say('wave', s.x, s.y);
      for (const k of phase === 1 ? (['gnaw', 'gnaw', 'gnaw', 'watcher'] as const) : (['gnaw', 'gnaw', 'lock', 'hush'] as const)) this.spawn(k);
    }
    if (s.mode === 9) {
      // Charging in a straight line.
      s.wind -= dt;
      s.x += s.vx * dt * 2.2;
      s.y += s.vy * dt * 2.2;
      if (s.wind <= 0) {
        s.mode = 0;
        s.timer = 1.3;
      }
      return;
    }
    if (s.wind > 0) {
      s.wind -= dt;
      if (s.wind > 0) return;
      s.wind = 0;
      if (s.mode === 1) {
        const n = 5 + phase * 2;
        const base = Math.atan2(me.y, me.x);
        for (let i = 0; i < n; i++) {
          const a = base + (i - (n - 1) / 2) * 0.27;
          this.shoot(s, Math.cos(a), Math.sin(a), 105 + Math.min(3, this.risen) * 20);
        }
        s.mode = 0;
        s.timer = 1.9 - phase * 0.3;
      } else {
        s.mode = 9;
        s.wind = 0.55;
        s.vx = me.x * 330;
        s.vy = me.y * 330;
        this.say('dash', s.x, s.y);
      }
      return;
    }
    go(me.x, me.y);
    if (s.timer <= 0) {
      s.mode = this.rng() < 0.55 ? 1 : 2;
      s.wind = s.mode === 1 ? 0.65 : 0.8;
    }
  }

  private moveShots(dt: number): void {
    const p = this.player;
    for (const b of this.shots) {
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.life -= dt;
      if (b.mine) {
        const s = this.spirits.find((o) => o.hp > 0 && o.rise <= 0 && Math.hypot(o.x - b.x, o.y - 6 - b.y) < SPIRITS[o.kind].r + 4);
        if (s) {
          this.wound(s, 2 * this.cfg.stats.mirror, b.vx, b.vy, true);
          b.life = 0;
        }
      } else if (Math.hypot(p.x - b.x, p.y - 7 - b.y) < 8 && p.inv <= 0) {
        this.hurtPlayer();
        b.life = 0;
      }
    }
    this.shots = this.shots.filter((b) => b.life > 0);
  }

  private moveRings(dt: number): void {
    const p = this.player;
    for (const r of this.rings) {
      r.r += dt * 70;
      if (!r.hit && Math.abs(Math.hypot(p.x - r.x, p.y - 4 - r.y) - r.r) < 6 && p.dash <= 0) {
        r.hit = true;
        p.silent = 1.5;
      }
    }
    this.rings = this.rings.filter((r) => r.r < r.max);
  }
}
