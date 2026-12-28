/** The night: shows a Fight and gives it the player's hands. */
import type { LocId } from '../../v2/content/stage';
import { drawPerson } from '../art/people';
import { INK, blob, px, sprite } from '../art/paint';
import { R } from '../art/palette';
import { GLOW, drawSpirit, drawSpiritLights, spiritIcon, spiritSprite } from '../art/spirits';
import { LINE, drawBits, drawText, measure, wrap } from '../engine/font';
import { FIGHT, gpu } from '../engine/gpu';
import { touching } from '../engine/touch';
import type { Button } from '../engine/input';
import { H, W, type Ctx } from '../engine/screen';
import { Fight, SPIRITS, type Spirit, type SpiritKind, type Stats } from '../night/fight';
import { SPIRIT_INFO, type Boon } from '../night/muster';
import { MH, MW, TILE } from '../world/maps';
import { C, List, drawRelic, panel, para, type App, type Scene } from './app';
import { forHands } from './lines';
import type { Pad } from './thumbs';
import { sightThing, type Sight } from './sights';
import { World, castOf, dirOf, shadow, type Light, type Thing } from './world';

export interface NightPlan {
  loc: LocId;
  /** What the decrees have left standing there. It is walked through, as by day. */
  sights?: Sight[];
  title: string;
  sign: string;
  waves: SpiritKind[][];
  stats: Stats;
  seed: number;
  teach?: boolean;
  endless?: boolean;
  /** The last night of a reign. It cannot be won, and there is no trying again. */
  fatal?: boolean;
  /** It can be won, but whoever loses it is dead: no trying again either. */
  mortal?: boolean;
  boons: Boon[];
  /** Told of every fight as it ends, also when it is then fought again. */
  record?: (fight: Fight) => void;
  /** `won` false means the Ruler let the dawn come. */
  done: (won: boolean, boon: string | undefined, fight: Fight) => void;
}
interface Bit { x: number; y: number; vx: number; vy: number; left: number; color: string; size: number }

/** How far down to stand each spirit so that its face shows in the little window. */
const ICON: Record<SpiritKind, number> = { gnaw: 22, hush: 30, lock: 36, watcher: 32, mourner: 32, throne: 46 };

/** Shots: edge, body, heart. */
const SHOT = { mine: ['#1f7a78', '#58d8c0', '#d4fff0'], theirs: ['#9c1c34', '#ff5a3c', '#ffd080'] } as const;
let lampPic: HTMLCanvasElement | null = null;
/** The lamp the night watch left: a brass cage on a stone foot, standing on (20, 60). */
function bigLamp(): HTMLCanvasElement {
  return (lampPic ??= sprite(40, 64, (c) => {
    const [S, G, I] = [R.stone, R.gold, R.iron];
    // Two steps of worn stone.
    px(c, S[1], 7, 56, 26, 5); px(c, S[3], 7, 54, 26, 4); px(c, S[4], 7, 54, 25, 1); px(c, S[5], 8, 54, 9, 1); px(c, S[2], 16, 55, 1, 5); px(c, S[2], 26, 56, 1, 5); px(c, S[2], 28, 55, 5, 5); px(c, R.leaf[3], 7, 58, 4, 2); px(c, R.leaf[4], 8, 57, 2, 1);
    px(c, S[2], 11, 50, 18, 4); px(c, S[4], 11, 49, 18, 3); px(c, S[5], 12, 49, 10, 1); px(c, S[2], 24, 50, 5, 4);
    // The stem swells and narrows like a turned table leg.
    for (const [y, w] of [[48, 5], [47, 4], [46, 3], [45, 3], [44, 2], [43, 2], [42, 2], [41, 3], [40, 4], [39, 2], [38, 2], [37, 3], [36, 3], [35, 5], [34, 7]] as const) { px(c, G[2], 20 - w, y, w * 2, 1); px(c, G[4], 20 - w, y, Math.max(1, w - 1), 1); px(c, G[1], 20 + w - Math.max(1, w >> 1), y, Math.max(1, w >> 1), 1); }
    // The cage. Its glass is only a place for the flame.
    px(c, G[1], 11, 30, 18, 4); px(c, G[3], 11, 30, 17, 2); px(c, G[5], 12, 30, 7, 1);
    px(c, '#4a2438', 13, 15, 14, 15); px(c, '#6e3a3c', 14, 16, 12, 13);
    for (const [x, w] of [[11, 3], [26, 3]] as const) { px(c, G[2], x, 14, w, 17); px(c, G[4], x, 14, 1, 16); }
    // Hood, crown and ring.
    for (const [y, w] of [[14, 11], [13, 11], [12, 9], [11, 8], [10, 6], [9, 5], [8, 3]] as const) { px(c, G[2], 20 - w, y, w * 2, 1); px(c, G[4], 20 - w, y, w, 1); px(c, G[1], 20 + w - 3, y, 3, 1); }
    px(c, G[5], 12, 13, 6, 1); px(c, G[5], 16, 10, 2, 1);
    px(c, G[3], 18, 5, 4, 3); px(c, G[5], 18, 5, 2, 1); px(c, I[3], 17, 1, 6, 1); px(c, I[3], 16, 2, 1, 3); px(c, I[2], 23, 2, 1, 3);
    for (const x of [10, 28]) { px(c, G[3], x, 11, 2, 3); px(c, G[5], x, 11, 1, 1); }
  }));
}
let sealPic: HTMLCanvasElement | null = null;
function sealHead(): HTMLCanvasElement {
  return (sealPic ??= sprite(15, 15, (c) => {
    const k = R.red;
    px(c, k[2], 2, 2, 11, 11); px(c, k[3], 2, 2, 10, 9); px(c, k[5], 2, 2, 8, 1); px(c, k[4], 2, 3, 1, 7); px(c, k[1], 3, 12, 10, 1); px(c, k[1], 12, 4, 1, 9);
    px(c, R.gold[2], 4, 4, 7, 7); px(c, R.gold[4], 4, 4, 6, 6); px(c, R.gold[5], 4, 4, 4, 1); px(c, k[2], 6, 6, 3, 3); px(c, k[4], 6, 6, 1, 1);
  }));
}
type Seen = Pick<Fight, 'player' | 'shots' | 'rings' | 'flare'> & { spirits: Array<Spirit & { at: number }> };

export class NightScene implements Scene {
  readonly wheel = true;
  private world: World;
  private fight!: Fight;
  private phase: 'intro' | 'fight' | 'won' | 'lost' = 'intro';
  private bits: Bit[] = [];
  private freeze = 0;
  private shake = 0;
  private walk = 0;
  private wait = 0;
  private list = new List([]);
  private kinds: SpiritKind[];
  private tries = 0;
  private streetLamps: Light[];

  constructor(private app: App, private plan: NightPlan) {
    this.world = new World(plan.loc);
    this.world.dusk = true;
    this.world.air = FIGHT;
    this.streetLamps = this.world.lamps.map((l) => ({ ...l, r: 52, k: 0.7, glare: 0.4 }));
    this.kinds = [...new Set(plan.waves.slice(0, plan.endless ? 12 : 99).flat())];
    this.reset();
    app.audio.music('night');
    app.hush();
  }
  private reset(): void {
    const { map } = this.world;
    const lamp = { x: map.lamp.x * TILE, y: map.lamp.y * TILE };
    this.fight = new Fight({ seed: this.plan.seed + this.tries++, stats: this.plan.stats, waves: this.plan.waves, start: { x: lamp.x, y: lamp.y + 20 }, lamp, bounds: { w: MW * TILE, h: MH * TILE }, solid: this.world.solid, doomed: this.plan.fatal });
    this.bits = [];
    this.world.look(lamp.x, lamp.y);
  }

  get pad(): Pad {
    if (this.phase !== 'fight') return { hands: 'menu' };
    return { hands: this.plan.endless ? 'endless' : 'night', glow: this.fight.player.meter >= 100 ? 'burst' : undefined };
  }
  /** A thumb has no pointer to aim with: it strikes at whatever is nearest, if a blow would reach it, and else the way it faces. */
  private nearest(): { x: number; y: number } | null {
    const { player: p, spirits, cfg } = this.fight;
    let best: Spirit | null = null;
    let least = Infinity;
    for (const s of spirits) {
      if (s.rise > 0) continue;
      const d = Math.hypot(s.x - p.x, s.y - p.y) - SPIRITS[s.kind].r;
      if (d < least) [best, least] = [s, d];
    }
    return best && least < cfg.stats.reach + 8 ? { x: best.x, y: best.y } : null;
  }

  update(dt: number): void {
    const { input, audio } = this.app;
    const f = this.fight;
    // Out of the endless night there is a way back; in any other, this only stops it for a while.
    if (input.pressed('menu') && !this.plan.endless) return this.app.openSettings();
    if (this.phase === 'intro') {
      if (input.pressed('ok') || input.pressed('attack') || input.mouse.click) {
        this.phase = 'fight';
        input.clear();
      }
      return;
    }
    if (this.phase === 'fight') {
      if (input.pressed('menu') && this.plan.endless) {
        this.plan.record?.(f);
        return this.plan.done(false, undefined, f);
      }
      this.freeze -= dt;
      if (this.freeze <= 0) {
        const a = input.axis();
        const aim = input.mouse.click ? this.world.under(input.mouse.x, input.mouse.y) : touching() ? this.nearest() : null;
        f.update(dt, { ...a, attack: input.down('attack') || input.pressed('attack') || input.mouse.click, dash: input.pressed('dash') || input.mouse.right, burst: input.pressed('burst'), aim });
        this.walk = f.player.moving ? this.walk + dt * 9 : 0;
      }
      if (f.wave >= 0 && f.cfg.waves[f.wave]?.includes('throne')) audio.music('boss');
      this.react();
      if (f.over) {
        this.wait += dt;
        if (this.wait > 1.1) this.finish();
      }
    } else if (this.phase === 'won') {
      const i = this.plan.boons.length ? this.pickRelic() : this.list.update(this.app);
      if (i !== null) this.plan.done(true, this.plan.boons[i]?.id, f);
    } else {
      const i = this.list.update(this.app);
      if (i === 0) {
        this.reset();
        this.phase = 'fight';
        audio.music('night');
      } else if (i === 1) this.plan.done(false, undefined, f);
    }
    for (const b of this.bits) {
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.vx *= 0.94;
      b.vy = b.vy * 0.94 - 22 * dt;
      b.left -= dt;
    }
    this.bits = this.bits.filter((b) => b.left > 0);
    this.shake = Math.max(0, this.shake - dt * 14);
    this.world.look(f.player.x, f.player.y - 8, 1 - Math.exp(-6 * dt));
  }

  // ---- what was left on the paving

  private get shelf(): { x: number; y: number } {
    return { x: Math.round(W / 2) - (this.plan.boons.length * 80 - 18) / 2, y: Math.round(H / 2) - 32 };
  }
  private pickRelic(): number | null {
    const { input, audio } = this.app;
    const { boons } = this.plan;
    const { x, y } = this.shelf;
    const n = boons.length;
    const was = this.list.sel;
    if (['left', 'west', 'up', 'prev'].some((b) => input.pressed(b as Button))) this.list.sel = (was + n - 1) % n;
    if (['right', 'east', 'down', 'next'].some((b) => input.pressed(b as Button))) this.list.sel = (was + 1) % n;
    const over = boons.findIndex((_, i) => input.mouse.x >= x + i * 80 && input.mouse.x < x + i * 80 + 62 && input.mouse.y >= y && input.mouse.y < y + 62);
    if (over >= 0 && (input.mouse.moved || input.mouse.click)) this.list.sel = over;
    if (this.list.sel !== was) audio.play('move');
    // A finger cannot hover: its first tap shows what the thing does, the second takes it.
    if (!input.pressed('ok') && !(input.mouse.click && over >= 0 && !(touching() && over !== was))) return null;
    audio.play('ok');
    return this.list.sel;
  }
  private drawShelf(c: Ctx): void {
    const { boons } = this.plan;
    const { x, y } = this.shelf;
    const top = Math.round(H / 2) - 92;
    panel(c, 64, top, W - 128, 184);
    drawText(c, 'The street is quiet', W / 2, top + 12, C.gold, { align: 'center', scale: 2 });
    drawText(c, 'Something was left on the paving. Take one.', W / 2, top + 38, '#d5cbb8', { align: 'center' });
    boons.forEach((b, i) => {
      drawRelic(c, b.id, x + i * 80, y, 2);
      if (i !== this.list.sel) return;
      const col = Math.floor(this.app.time * 4) % 2 ? '#fff6d0' : C.gold;
      for (const [a, d, w, h] of [[-4, -4, 70, 2], [-4, 64, 70, 2], [-4, -4, 2, 70], [64, -4, 2, 70]] as const) px(c, col, x + i * 80 + a, y + d, w, h);
    });
    const b = boons[this.list.sel];
    if (!b) return;
    drawText(c, b.name, W / 2, y + 76, C.gold, { align: 'center', shadow: '#0c0828' });
    drawText(c, b.text, W / 2, y + 92, C.text, { align: 'center', shadow: '#0c0828' });
  }

  private finish(): void {
    this.wait = 0;
    this.plan.record?.(this.fight);
    this.app.input.clear();
    if (this.plan.fatal || (this.plan.mortal && this.fight.over === 'lost')) return this.plan.done(false, undefined, this.fight);
    if (this.fight.over === 'won') {
      this.phase = 'won';
      this.list = new List(this.plan.boons.length ? this.plan.boons.map((b) => ({ text: b.name, note: b.text })) : [{ text: 'Go in', note: 'The street is quiet.' }]);
    } else {
      this.phase = 'lost';
      this.list = new List(this.plan.endless ? [{ text: 'Light the lamp again' }, { text: 'Back to the title' }] : [{ text: 'Try again', note: 'Costs nothing.' }, { text: 'Give up the night', color: C.red, note: 'A darker city, and one random trait goes down.' }], true);
    }
  }

  private burst(x: number, y: number, n: number, color: string, v = 90): void {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 7;
      const k = v * (0.3 + Math.random());
      this.bits.push({ x, y, vx: Math.cos(a) * k, vy: Math.sin(a) * k, left: 0.25 + Math.random() * 0.45, color, size: Math.random() < 0.4 ? 2 : 1 });
    }
  }
  private react(): void {
    const { audio } = this.app;
    for (const raw of this.fight.events.splice(0)) {
      const e = { ...raw, y: raw.y - this.world.float(raw.x, raw.y) };
      if (e.t !== 'lamp' || this.fight.lamp.hurt > 0.15) audio.play(e.t);
      if (e.t === 'hit') {
        this.burst(e.x, e.y, 6, '#ffe6a0');
        this.freeze = 0.035;
        this.shake = Math.max(this.shake, 1.5);
      } else if (e.t === 'die') {
        this.burst(e.x, e.y, 22, '#c8b8ff', 120);
        this.burst(e.x, e.y, 10, '#ffffff', 60);
        this.freeze = 0.06;
        this.shake = 3;
      } else if (e.t === 'hurt') {
        this.burst(e.x, e.y - 10, 14, C.red, 110);
        this.freeze = 0.1;
        this.shake = 6;
      } else if (e.t === 'clang') this.burst(e.x, e.y, 8, '#f2c14e', 130);
      else if (e.t === 'dash') this.burst(e.x, e.y - 2, 8, '#8d83a0', 40);
      else if (e.t === 'deflect') this.burst(e.x, e.y, 10, '#a0fff0', 100);
      else if (e.t === 'burst') this.shake = 7;
      else if (e.t === 'lamp' && this.fight.lamp.hurt > 0.15) this.burst(e.x, e.y - 36, 5, '#ff9a3c', 60);
    }
  }

  /** The fight is flat; the street is not. This is the fight as it looks from here. */
  private seen(): Seen {
    const f = this.fight;
    const { lift, float } = this.world;
    const up = <T extends { x: number; y: number }>(o: T): T => ({ ...o, y: o.y - float(o.x, o.y) });
    return {
      player: { ...f.player, y: f.player.y - lift(f.player.x, f.player.y) },
      spirits: f.spirits.map((s) => ({ ...up(s), at: s.y })),
      shots: f.shots.map(up),
      rings: f.rings.map(up),
      flare: f.flare && up(f.flare),
    };
  }

  draw(c: Ctx): void {
    const f = this.fight;
    const v = this.seen();
    const p = v.player;
    const t = this.app.time;
    const things: Thing[] = [];
    things.push({ y: f.lamp.y, draw: (k) => this.drawLamp(k, t) });
    for (const s of this.plan.sights ?? []) things.push(sightThing(s, this.world));
    for (const s of v.spirits) {
      const lift = s.kind === 'watcher' ? Math.sin(s.age * 3) * 3 : 0;
      const h = 50 - (s.kind === 'watcher' ? 6 : 0);
      things.push({ y: s.at, cast: s.rise <= 0 ? { img: spiritSprite(s, p.x), x: s.x, y: s.y, ox: 32, oy: h, k: 0.8 } : undefined, draw: (k) => { if (s.rise <= 0) shadow(k, s.x, s.y, SPIRITS[s.kind].r); drawSpirit(k, lift ? { ...s, y: s.y + lift } : s, p.x); } });
    }
    const gone = f.over === 'lost' && p.hp <= 0;
    const dir = dirOf(p.fx, p.fy);
    const frame = p.moving ? (((Math.floor(this.walk) % 2) + 1) as 1 | 2) : 0;
    things.push({
      y: f.player.y,
      cast: gone ? undefined : castOf('ruler', dir, frame, p.x, p.y),
      draw: (k) => {
        shadow(k, p.x, p.y);
        if (gone) return px(k, '#2b2b3a', p.x - 10, p.y - 5, 20, 5);
        if (p.inv > 0 && p.dash <= 0 && !this.flash() && Math.floor(t * 16) % 2) return;
        if (p.dash > 0) {
          k.globalAlpha = 0.3;
          for (const n of [1, 2]) drawPerson(k, 'ruler', dir, 1, p.x - p.fx * n * 9, p.y - p.fy * n * 9);
          k.globalAlpha = 1;
        }
        drawPerson(k, 'ruler', dir, frame, p.x, p.y);
      },
    });
    const sx = this.shake ? (Math.random() - 0.5) * this.shake : 0;
    const sy = this.shake ? (Math.random() - 0.5) * this.shake : 0;
    this.world.watch = [f.player, ...f.spirits];
    this.world.sun = { lamp: { x: f.lamp.x, y: f.lamp.y - 4 }, alpha: 0.62 };
    this.world.fires = f.lamp.hp > 0 ? [{ x: f.lamp.x, y: f.lamp.y - 52 }] : [];
    const lo = this.app.screen.low;
    this.world.begin(lo, things, sx, sy);
    // Darkness first, then everything that shines on top of it.
    this.world.light(lo, this.lights(v));
    lo.translate(-Math.round(this.world.cam.x + sx), -Math.round(this.world.cam.y + sy));
    if (p.swing > 0) this.drawSwing(lo, v);
    this.drawShining(lo, t, v);
    this.app.screen.show();
    this.hud(c);
    if (this.phase === 'intro') this.intro(c, t);
    else if (this.phase !== 'fight') this.after(c);
  }
  /** Everything that burns or glows, for the shader. The big lamp first: it says how the night is going. */
  private lights({ player: p, spirits, shots, rings, flare }: Seen): Light[] {
    const { lamp } = this.fight;
    const left = lamp.hp / lamp.max;
    const y = lamp.y - 37;
    const out: Light[] = [{ x: lamp.x, y, r: left > 0 ? 70 + 92 * left : 0, color: lamp.hurt > 0 ? '#ff7a4c' : '#ffb054', k: 1.05, glare: 0.6 }];
    if (p.hp > 0) out.push({ x: p.x, y: p.y - 12, r: 66, color: '#ffd8a0', k: 0.85, glare: 0.1 });
    if (flare) out.push({ x: flare.x, y: flare.y, r: Math.max(20, flare.r * 1.3), color: '#ffe0a0', k: 1.5, glare: 0.7, still: true });
    for (const s of spirits) {
      const r = SPIRITS[s.kind].r;
      if (s.rise <= 0) out.push({ x: s.x, y: s.y - (s.kind === 'throne' ? 24 : 16), r: 22 + r * 2.4 + (s.wind > 0 ? 10 : 0), color: GLOW[s.kind], k: s.wind > 0 ? 1.2 : 0.9, glare: s.wind > 0 ? 0.9 : 0.6, still: true });
      else out.push({ x: s.x, y: s.y, r: 30, color: GLOW[s.kind], k: 0.9, glare: 0.8 });
    }
    for (const b of shots) out.push({ x: b.x, y: b.y, r: 30, color: b.mine ? '#58d8c0' : '#ff5a4a', k: 1, glare: 0.9, still: true });
    for (const r of rings) out.push({ x: r.x, y: r.y, r: r.r * 1.25 + 8, color: '#a48cf0', k: 0.8 * (1 - r.r / r.max), glare: 0.3, still: true });
    out.push(...this.streetLamps);
    return out;
  }
  private flash(): boolean {
    return this.fight.flare !== null;
  }

  private drawLamp(c: Ctx, t: number): void {
    const { x, y, hurt, hp } = this.fight.lamp;
    const X = Math.round(x + (hurt > 0 ? Math.sin(t * 60) * 2 : 0));
    const Y = Math.round(y);
    shadow(c, X, Y, 14);
    c.drawImage(bigLamp(), X - 20, Y - 60);
    if (hp <= 0) return;
    // The flame: three tongues that jump at different times, behind the bars of the cage.
    const f = Math.floor(t * 10);
    const k = 0.55 + 0.45 * (hp / this.fight.lamp.max);
    const hot = hurt > 0 ? R.red : R.gold;
    px(c, hot[3], X - 6, Y - 44, 12, 14);
    px(c, hot[4], X - 5, Y - 43, 10, 13);
    for (const [dx, w, h, i] of [[-4, 3, 8, 0], [1, 3, 9, 1], [-2, 4, 12, 2]] as const) {
      const up = Math.round((h + ((f * (i + 2) + i) % 3)) * k);
      px(c, i === 2 ? '#fffbe0' : R.gold[5], X + dx, Y - 31 - up, w, up);
      px(c, '#fffbe0', X + dx + 1, Y - 32 - up, 1, 1);
    }
    px(c, R.autumn[2], X - 4, Y - 32, 8, 2);
    px(c, R.gold[1], X - 1, Y - 45, 1, 5);
    px(c, R.gold[1], X - 1, Y - 32, 1, 3);
  }

  private drawSwing(c: Ctx, { player: p }: Seen): void {
    const { cfg } = this.fight;
    const k = 1 - p.swing / 0.16;
    const a0 = Math.atan2(p.fy, p.fx);
    const turn = p.combo === 2 ? -1 : 1;
    const span = p.combo === 3 ? Math.PI * 2 : 2.5;
    const R0 = cfg.stats.reach;
    for (let i = 0; i < 26; i++) {
      const q = k - i * 0.022;
      if (q < 0) break;
      const a = a0 + turn * (q - 0.5) * span;
      // A blade of light, broad at the seal and thin where it began.
      const w = 11 * (1 - i / 26);
      for (let n = 0; n < w; n++) px(c, n < 2 ? '#fffbe8' : n < 5 ? (p.combo === 3 ? R.gold[4] : '#d8ccff') : p.combo === 3 ? R.gold[2] : '#8f78e8', p.x + Math.cos(a) * (R0 + 2 - n), p.y - 8 + Math.sin(a) * (R0 + 2 - n) * 0.86, 2, 2);
    }
    // The seal itself: a long turned handle, a gold collar and the red stamp.
    const a = a0 + turn * (k - 0.5) * span;
    const [ux, uy] = [Math.cos(a), Math.sin(a) * 0.86];
    for (let r = 6; r < R0 - 3; r++) {
      px(c, INK, p.x + ux * r - 1, p.y - 9 + uy * r, 3, 3);
    }
    for (let r = 6; r < R0 - 3; r++) px(c, r % 7 < 2 ? R.gold[3] : R.wood[r % 7 === 3 ? 5 : 4], p.x + ux * r, p.y - 8 + uy * r, 2, 1);
    c.drawImage(sealHead(), Math.round(p.x + ux * R0) - 7, Math.round(p.y - 8 + uy * R0) - 7);
  }

  private drawShining(c: Ctx, t: number, f: Seen): void {
    const p = f.player;
    for (const s of f.spirits) {
      if (s.rise > 0) continue;
      const k = s.kind;
      if (!gpu()) {
        // A thin light of their own, so none of them is lost in the dark.
        c.globalCompositeOperation = 'lighter';
        c.globalAlpha = 0.13;
        blob(c, GLOW[k], s.x, s.y - (k === 'throne' ? 24 : 16), SPIRITS[k].r * 1.9, SPIRITS[k].r * 1.8);
        c.globalCompositeOperation = 'source-over';
        c.globalAlpha = 1;
      }
      if (s.wind > 0 && (k === 'watcher' || (k === 'throne' && s.mode === 2))) {
        const d = Math.hypot(p.x - s.x, p.y - s.y) || 1;
        const step = Math.floor(t * 24) % 8;
        for (let r = 14 + step; r < Math.min(d, 190); r += 8) this.spot(c, s.x + ((p.x - s.x) / d) * r, s.y - 8 + ((p.y - s.y) / d) * r, '#ff5a4a', '#ffd0b8');
      }
      if (s.wind > 0 && (k === 'hush' || (k === 'throne' && s.mode === 1))) {
        // It is drawing breath: a mark over it, and the ring shows where it will be.
        const y = s.y - (k === 'throne' ? 74 : 58) + Math.round(Math.sin(t * 22));
        px(c, INK, s.x - 3, y - 1, 6, 14);
        px(c, C.gold, s.x - 2, y, 4, 7);
        px(c, '#fff4b4', s.x - 2, y, 2, 6);
        px(c, C.gold, s.x - 2, y + 9, 4, 3);
      }
      drawSpiritLights(c, k === 'watcher' ? { ...s, y: s.y + Math.sin(s.age * 3) * 3 } : s, p.x);
      if (s.hp < s.max && k !== 'throne') {
        px(c, '#17131f', s.x - 8, s.y + 3, 16, 3);
        px(c, GLOW[k], s.x - 7, s.y + 4, Math.max(1, (14 * s.hp) / s.max), 1);
      }
    }
    // Rings hurt where the bright line is; behind it the wave breaks up.
    for (const r of f.rings) {
      const old = r.r / r.max;
      this.circle(c, r.x, r.y, r.r - 9, '#6a50c8', 0.4 * (1 - old), 0.4);
      this.circle(c, r.x, r.y, r.r - 5, '#8f78e8', 0.8 - old * 0.5, 0.7);
      this.circle(c, r.x, r.y, r.r - 2, '#b8a0ff', 1 - old * 0.4);
      this.circle(c, r.x, r.y, r.r, '#f4ecff', 1 - old * 0.35);
    }
    if (f.flare) for (const [k, color] of [[14, R.autumn[2]], [9, R.gold[2]], [4, R.gold[4]], [0, '#fffbe0']] as const) this.circle(c, f.flare.x, f.flare.y, Math.max(1, f.flare.r - k), color, 1, k > 8 ? 0.55 : 1);
    for (const b of f.shots) {
      const hot = b.mine ? SHOT.mine : SHOT.theirs;
      const v = Math.hypot(b.vx, b.vy) || 1;
      for (let i = 5; i > 0; i--) blob(c, hot[i > 3 ? 0 : 1], b.x - (b.vx / v) * i * 3 + Math.sin(t * 30 + i) * 0.7, b.y - (b.vy / v) * i * 3, 4.6 - i * 0.7, 4.6 - i * 0.7);
      blob(c, INK, b.x, b.y, 6, 6);
      blob(c, hot[1], b.x, b.y, 5, 5);
      blob(c, hot[2], b.x - 0.6, b.y - 0.6, 3.6, 3.4);
      px(c, '#ffffff', b.x - 2, b.y - 2, 3, 3);
    }
    for (const b of this.bits) px(c, b.color, b.x, b.y, b.size, b.size);
    if (p.silent > 0) {
      px(c, '#17131f', p.x - 7, p.y - 48, 14, 9);
      px(c, '#b8a0ff', p.x - 6, p.y - 47, 12, 7);
      for (let i = 0; i < 3; i++) px(c, '#17131f', p.x - 4 + i * 3, p.y - 44, 2, 2);
    }
    // Which way the unseen ones are.
    for (const s of f.spirits) {
      const x = s.x - this.world.cam.x;
      const y = s.y - this.world.cam.y;
      if (s.rise > 0 || (x > 0 && x < W && y > 0 && y < H)) continue;
      px(c, GLOW[s.kind], this.world.cam.x + Math.max(3, Math.min(W - 7, x)), this.world.cam.y + Math.max(26, Math.min(H - 7, y)), 4, 4);
    }
  }
  /** A ring as the ground shows it. `whole` below 1 leaves gaps in it. */
  private circle(c: Ctx, x: number, y: number, r: number, color: string, alpha: number, whole = 1): void {
    if (r < 1) return;
    c.globalAlpha = Math.max(0.15, alpha);
    const n = Math.ceil(r * 3.4);
    for (let i = 0; i < n; i++) if (whole === 1 || (i * 0.618) % 1 < whole) px(c, color, x + Math.cos((i / n) * 6.2832) * r, y + Math.sin((i / n) * 6.2832) * r, 2, 2);
    c.globalAlpha = 1;
  }
  private spot(c: Ctx, x: number, y: number, edge: string, mid: string): void {
    px(c, edge, x - 1, y - 1, 4, 3);
    px(c, mid, x, y - 1, 2, 2);
  }

  private hud(c: Ctx): void {
    const f = this.fight;
    const p = f.player;
    const ready = p.meter >= 100;
    const light = ready ? forHands('light ready: Q', 'light ready') : 'light';
    // Lit windows can be behind this: keep it readable.
    px(c, 'rgba(13,10,20,0.72)', 4, 4, Math.max(p.max * 11 + 8, 84 + Math.max(measure('lamp'), measure(light))), 38);
    for (let i = 0; i < p.max; i++) {
      drawBits(c, '♥', 9 + i * 11, 9, '#17131f');
      drawBits(c, '♥', 8 + i * 11, 8, i < p.hp ? C.red : '#4a3c50');
    }
    const bar = (x: number, y: number, w: number, k: number, color: string, label: string): void => {
      px(c, '#0d0a14', x, y, w + 2, 7);
      px(c, '#3a3048', x + 1, y + 1, w, 5);
      px(c, color, x + 1, y + 1, w * Math.max(0, k), 5);
      drawText(c, label, x + w + 6, y, color, { shadow: '#0d0a14' });
    };
    bar(8, 20, 70, f.lamp.hp / f.lamp.max, f.lamp.hp < f.lamp.max * 0.35 && Math.floor(this.app.time * 6) % 2 ? C.red : '#ffb84a', 'lamp');
    bar(8, 32, 70, p.meter / 100, ready && Math.floor(this.app.time * 5) % 2 ? '#ffffff' : '#a48cf0', light);
    const n = f.cfg.waves.length;
    if (this.plan.endless) drawText(c, `Wave ${Math.max(1, f.wave + 1)}  Laid to rest ${f.slain}`, W - 8, 8, C.text, { align: 'right', shadow: '#0d0a14' });
    else for (let i = 0; i < n; i++) {
      px(c, '#0d0a14', W - 8 - (n - i) * 11, 8, 9, 9);
      px(c, i < f.wave || f.over === 'won' ? '#6b5a7a' : i === f.wave ? C.gold : '#d8d0e8', W - 7 - (n - i) * 11, 9, 7, 7);
    }
    const boss = f.spirits.find((s) => s.kind === 'throne');
    if (boss) {
      drawText(c, f.risen ? 'The Empty Chair does not die' : SPIRIT_INFO.throne.name, W / 2, H - 26, C.text, { align: 'center', shadow: '#0d0a14' });
      px(c, '#0d0a14', W / 2 - 101, H - 15, 202, 8);
      px(c, '#c22f4c', W / 2 - 100, H - 14, (200 * boss.hp) / boss.max, 6);
    }
  }

  private intro(c: Ctx, t: number): void {
    c.fillStyle = 'rgba(10,7,18,0.6)';
    c.fillRect(0, 0, W, H);
    // Six kinds at once (the endless night) stand a little closer, so that all of it fits.
    const rows = this.kinds.length;
    const step = rows > 4 ? 23 : 26;
    const lines = Math.min(4, wrap(this.plan.sign, W - 108).length);
    const h = 64 + lines * LINE + rows * step + (this.plan.teach ? 26 : 0);
    const y = Math.max(4, Math.round((H - h) / 2));
    panel(c, 36, y, W - 72, h);
    drawText(c, this.plan.title, W / 2, y + 12, C.gold, { align: 'center', scale: 2 });
    let cy = para(c, this.plan.sign, 54, y + 36, W - 108, '#d5cbb8', 4) + 6;
    for (const k of this.kinds) {
      c.save();
      c.beginPath();
      c.rect(50, cy - 2, 34, step - 1);
      c.clip();
      px(c, '#2a2238', 50, cy - 2, 34, step - 1);
      spiritIcon(c, k, 67, cy + ICON[k], t);
      c.restore();
      drawText(c, SPIRIT_INFO[k].name, 92, cy, GLOW[k]);
      drawText(c, SPIRIT_INFO[k].hint, 92, cy + 12, C.dim);
      cy += step;
    }
    if (this.plan.teach) {
      drawText(c, forHands('WASD move · J or click strike · Space dash · Q light, when full', 'Drag to move · buttons: strike, dash, light when full'), W / 2, cy + 3, C.text, { align: 'center' });
      drawText(c, 'Keep the lamp burning until the street is quiet.', W / 2, cy + 15, C.dim, { align: 'center' });
    }
    if (Math.floor(t * 2) % 2) drawText(c, forHands('Enter to go out', 'Tap to go out'), W / 2, y + h - 16, C.gold, { align: 'center' });
  }

  private after(c: Ctx): void {
    c.fillStyle = 'rgba(10,7,18,0.66)';
    c.fillRect(0, 0, W, H);
    const won = this.phase === 'won';
    if (won && this.plan.boons.length) return this.drawShelf(c);
    const y = Math.round(H / 2) - 69;
    panel(c, 64, y, W - 128, 140);
    drawText(c, won ? 'The street is quiet' : this.fight.lamp.hp <= 0 ? 'The lamp is out' : 'You are down', W / 2, y + 12, won ? C.gold : C.red, { align: 'center', scale: 2 });
    const note = won ? '' : this.plan.endless ? `${this.fight.slain} laid to rest, in ${this.fight.wave + 1} waves.` : 'If you give up, what came up keeps the street. The city wakes darker, and a trait goes with it.';
    para(c, note, 82, y + 36, W - 164, '#d5cbb8');
    this.list.draw(c, 80, y + 66, W - 160, Math.max(44, this.list.height(W - 160)));
    const it = this.list.items[this.list.sel];
    if (it?.note) drawText(c, it.note, W / 2, y + 122, it.color ?? C.green, { align: 'center' });
  }
}
