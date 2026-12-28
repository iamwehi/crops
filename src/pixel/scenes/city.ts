/** The city by day: walk about, talk, look, and sign things. Runs the written story through v2's Game. */
import { characterStatus } from '../../engine/story';
import { VERDICTS } from '../../engine/walkaway';
import { CAST } from '../../v2/content/cast';
import { LOCATIONS, LOC_IDS, STAGING_BY_ARC, WALK_PLACES, type LocId } from '../../v2/content/stage';
import { DOCTRINES, DOCTRINE_SLOTS } from '../../v2/game/doctrines';
import { Game, type GameEvent } from '../../v2/game/game';
import { ATTRS, ATTR_INFO, VOICES, VOICE_IDS } from '../../v2/game/skills';
import { STABILITY_LOW } from '../../v2/game/world';
import { PLACES, cityMap, sailboat } from '../art/citymap';
import { drawPerson, type Dir } from '../art/people';
import { blob, px } from '../art/paint';
import { SIGHT_PEOPLE } from '../art/props';
import { drawText, measure } from '../engine/font';
import { slack, touching } from '../engine/touch';
import { airAt, gloomy } from '../engine/gpu';
import { H, W, type Ctx } from '../engine/screen';
import { record, settle } from '../endings';
import { BOON_BY_ID, SPIRIT_INFO, muster, offerBoons, statsFor } from '../night/muster';
import { GLOOM_MAX, endNight, nightDue, save, type Nights } from '../save';
import { MH, MW, TILE } from '../world/maps';
import { TALK_REACH, REACH, choose } from '../world/reach';
import { skyOn, type Sky } from '../world/sky';
import { EXITS, arriving, leaving, towards, type Exit } from '../world/roads';
import { Rest, cutShort, endDay, lastDecree, readOut } from '../story/rest';
import { nextStep, stepLine } from '../story/script';
import { lang, list, sentences, tr } from '../i18n';
import { ATTR_COLOR, C, List, drawRelic, panel, para, plaque, type App, type Item, type Scene } from './app';
import { HELP_LINE, forHands, placeLine } from './lines';
import type { Pad } from './thumbs';
import { DiedScene } from './died';
import { EndingScene } from './ending';
import { NightScene, type NightPlan } from './night';
import { WHEEL_ROOM } from './settings';
import { nightSights, sightThing, sightsAt } from './sights';
import { PeopleScene } from './people';
import { TELLS, phases, visitsLeft, visitsLine, type Phase } from './phases';
import { Talk } from './talk';
import { TitleScene } from './title';
import { World, castOf, dirOf, peopleThings, shadow, type Light, type Thing } from './world';

interface Who { id: string; look: string; x: number; y: number; talk: boolean }
interface Target { label: string; x: number; y: number; act: () => void; mark: boolean; person?: boolean }

const ORD = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth', 'eleventh', 'twelfth', 'thirteenth'];

export class CityScene implements Scene {
  private world: World;
  private me = { x: 0, y: 0, dir: 'down' as Dir, step: 0, moving: false };
  /** A dash by day, as at night: a short burst, then a breath. `trail` is where it has just been. */
  private dash = { left: 0, wait: 0, x: 0, y: 0, trail: [] as Array<{ x: number; y: number }> };
  private people: Who[] = [];
  private targets: Target[] = [];
  private talk: Talk | null = null;
  private card: { title: string; sub: string; t: number; color?: string; phase?: Phase } | null = null;
  private lastCard = '';
  private overlay: Overlay | null = null;
  private goal: { x: number; y: number; then: Target | null } | null = null;
  private dark = 0;
  private darkTo = 0;
  private briefed = 0;
  private listening = true;
  private sky: { when: string; is: Sky } | null = null;
  /** The day's decree is signed, and the Ruler has not gone in yet. */
  private rest: Rest | null = null;

  constructor(readonly app: App, readonly game: Game, readonly nights: Nights) {
    this.world = new World(game.s.loc);
    game.on((e) => this.listening && this.on(e));
    if (game.s.stage === 'create') game.begin();
    this.arrive();
    this.sync();
    app.audio.music('day');
    this.story();
  }

  /** The journal and the map are written once, when they open: the language stays while they are there. */
  get wheel(): boolean {
    return !this.overlay;
  }

  get pad(): Pad {
    if (this.overlay) return { hands: this.overlay instanceof DayDone ? 'menu' : 'leave' };
    if (this.talk || this.card) return { hands: 'menu' };
    return { hands: 'street', glow: this.near() ? 'ok' : undefined };
  }

  private on(e: GameEvent): void {
    switch (e.type) {
      case 'travel':
        this.arrive();
        this.sync();
        this.app.dip();
        return;
      case 'toast':
        this.app.toast(e.text, e.tone === 'level' ? C.green : C.gold);
        return;
      case 'checkpoint':
        save(this.game, this.nights, true);
        return;
      case 'stage':
        if (e.cmd !== 'fade') return;
        if (e.args[0] === 'out') this.darkTo = 1;
        else if (e.args[0] === 'in') this.darkTo = 0;
        else this.app.dip();
        return;
    }
  }

  private arrive(): void {
    const { loc, at } = this.game.s;
    if (this.world.loc !== loc) this.world = new World(loc);
    const p = this.world.map.anchors[at] ?? this.world.map.anchors.entry!;
    Object.assign(this.me, { x: p.x * TILE, y: p.y * TILE, dir: at === 'entry' ? 'up' : 'down', moving: false });
    this.goal = null;
    this.world.look(this.me.x, this.me.y);
  }

  /** Who and what is in the street now. */
  private sync(): void {
    const g = this.game;
    const { map } = this.world;
    this.people = g.people().map((p) => {
      const a = map.anchors[p.anchor] ?? map.anchors.entry!;
      return { id: p.who, look: p.look ?? p.who, x: a.x * TILE + (p.slot !== undefined ? 24 + p.slot * 20 : 0), y: a.y * TILE, talk: !!p.node };
    });
    const t: Target[] = [];
    // Only what comes next is marked, so that there is always one thing to do.
    const next = (nextStep(g)?.at ?? []).filter((l) => l.loc === g.s.loc);
    for (const p of this.people) if (p.talk) t.push({ label: CAST[p.id]?.name ?? p.id, x: p.x, y: p.y, person: true, mark: next.some((l) => !l.door && l.who === p.id), act: () => this.start(() => (this.rest ? this.rest.talk(p.id) : g.talk(p.id))) });
    for (const h of g.hotspots()) {
      const s = map.spots[h.id];
      if (s) t.push({ label: h.label, x: s.x * TILE, y: s.y * TILE, mark: next.some((l) => l.door === h.id), act: () => this.start(() => (this.rest ? this.rest.look(h.id) : g.look(h.id))) });
    }
    for (const s of sightsAt(g)) if (g.script.nodes.has(`ov.${s.id}`)) t.push({ label: s.label, x: s.x, y: s.y + 6, mark: false, act: () => this.start(() => (this.rest ? this.rest.look(s.id) : g.look(s.id))) });
    const sign = map.objects.find((o) => o.kind === 'sign');
    if (sign) t.push({ label: 'The way to the rest of the city', x: (sign.x + 0.5) * TILE, y: (sign.y + 1) * TILE, mark: false, act: () => this.openMap() });
    this.targets = t;
  }

  private start(open: () => void): void {
    if (this.game.inConversation) return;
    open();
    if (this.game.inConversation) this.talk = new Talk(this.app, this.game);
  }

  /** Whatever comes next: a night, a card, a conversation, or the player's own feet. */
  private story(): void {
    const g = this.game;
    if (this.nights.fell) {
      this.listening = false;
      cutShort(g);
      settle(g, this.nights.avoid);
      return this.app.go(() => new EndScene(this.app, g, this.nights));
    }
    if (nightDue(g, this.nights)) return this.night();
    // Kept by an older game after a last night that could still be won: there is only one way out of that night now.
    if (g.s.stage === 'walkaway') return this.night();
    const { toll } = this.nights;
    if (toll) {
      delete this.nights.toll;
      const a = toll.attr;
      this.card = { title: a ? `You lost some ${ATTR_INFO[a].name}` : 'The night won', sub: `${a ? `${ATTR_INFO[a].name} ${toll.from} to ${toll.from - 1}. ` : ''}The city wakes darker.`, t: 0, color: C.red };
      return;
    }
    const t = g.dayTitle();
    if (g.s.stage !== 'over' && `${t.title}|${t.sub}` !== this.lastCard) {
      this.lastCard = `${t.title}|${t.sub}`;
      this.card = { title: t.title, sub: t.card ?? t.sub, t: 0, phase: g.walkId && !g.s.aftermath ? 'evening' : 'day' };
      return;
    }
    if (g.inConversation) {
      this.talk = new Talk(this.app, g);
      return;
    }
    this.darkTo = 0;
    this.sync();
    save(g, this.nights);
    if (g.finished) {
      settle(g, this.nights.avoid);
      return this.app.go(() => new EndScene(this.app, g, this.nights));
    }
    if (this.rest) return;
    if (g.walkId) {
      if (g.s.stage === 'desk') this.openMap();
      else this.app.toast(forHands('M: where else tonight, or home', 'Map: where else tonight, or home'));
    } else if (g.s.stage === 'open' && this.briefed !== g.s.day) {
      this.briefed = g.s.day;
      if (g.staging && g.staging.loc !== g.s.loc) this.openMap();
    }
  }

  /** The decree is signed. Going on is the player's to say. */
  private askNight(): void {
    this.overlay = new DayDone(this.app, this.goesTo(), (go) => {
      this.overlay = null;
      if (go) {
        endDay(this.game);
        return this.story();
      }
      this.rest = new Rest(this.game);
      this.story();
    });
  }
  private goesTo(): 'night' | 'evening' {
    return this.game.walkId ? 'evening' : 'night';
  }
  private get button(): { x: number; y: number; w: number; h: number; text: string } {
    const text = this.goesTo() === 'night' ? 'Go into the night' : 'Go into the evening';
    const w = measure(text) + 44;
    return { x: W - w - 8 - WHEEL_ROOM, y: 25, w, h: 26, text };
  }
  private leaveDay(): void {
    const { rest } = this;
    this.rest = null;
    rest!.end();
    this.story();
  }
  private drawButton(c: Ctx): void {
    const { x, y, w, h, text } = this.button;
    const { mouse } = this.app.input;
    const over = mouse.active && mouse.x >= x && mouse.x < x + w && mouse.y >= y && mouse.y < y + h;
    const beat = Math.floor(this.app.time * 2) % 2;
    px(c, over || beat ? C.gold : '#c88838', x - 2, y - 2, w + 4, h + 4);
    plaque(c, x, y, w, h);
    // A small moon.
    blob(c, '#fff0b0', x + 14, y + 13, 7, 7);
    blob(c, '#54242c', x + 17, y + 11, 6, 6);
    drawText(c, text, x + 27, y + 9, over ? '#ffffff' : C.gold, { shadow: '#24081c' });
    if (!touching()) drawText(c, 'N', x + w - 11, y + 9, C.dim, { shadow: '#24081c' });
  }

  private night(): void {
    const { app, game: g, nights } = this;
    const n = g.s.decided.length;
    const last = g.s.stage === 'walkaway';
    const m = muster(g.state, n, g.s.seed, last);
    const mortal = lastDecree(g);
    const loc = nightPlace(g);
    this.listening = false; // the city is built anew in the morning
    save(g, nights);
    if (last) return app.go(() => new NightScene(app, lastNight(g, nights, () => this.die())));
    app.go(() => new NightScene(app, {
      loc,
      sights: nightSights(g, loc),
      title: mortal ? 'The night before the last' : `The ${ORD[n] ?? 'next'} night`,
      sign: n === 0 ? 'The seal changed hands this evening. Nobody told you that things come up out of the paving to look at whoever holds it. The night watch left a lamp in the square, and did not stay.' : `${SPIRIT_INFO[m.chief].sign} You take the seal, because it is the heaviest thing in the house, and go down to the lamp.${mortal ? ' If you fall tonight, you stay down.' : ''}`,
      mortal,
      waves: m.waves,
      stats: statsFor(g.s.attrs, nights.boons, g.state),
      seed: g.s.seed + n * 1000,
      teach: n === 0,
      boons: offerBoons(g.s.seed, n, nights.boons),
      done: (won, boon) => {
        if (mortal && !won) return this.fall();
        endNight(g, nights, won, boon);
        save(g, nights);
        app.go(() => new CityScene(app, g, nights));
      },
    }));
  }

  /** The reign is over. What the city makes of it is worked out unseen, and can be looked up from the title. */
  private die(): void {
    const { app, game: g, nights } = this;
    this.listening = false;
    nights.done = g.s.decided.length + 1;
    // Before it is read out: what the story says depends on what happened.
    settle(g, nights.avoid);
    readOut(g);
    record(g.run.walkaway!);
    save(g, nights);
    app.go(() => afterDeath(app, g));
  }

  /** Dead a day early: the same end, for the city as it stood. */
  private fall(): void {
    const { app, game: g, nights } = this;
    nights.fell = true;
    nights.lost++;
    nights.done = g.s.decided.length + 1;
    cutShort(g);
    settle(g, nights.avoid);
    record(g.run.walkaway!);
    save(g, nights);
    app.go(() => afterDeath(app, g));
  }

  private openMap(): void {
    if (!this.game.canTravel() && !this.game.canGoHome()) return;
    this.overlay = new MapView(this.app, this.game, this.nights.gloom, (go) => {
      this.overlay = null;
      if (!go) return;
      go();
      this.story();
    });
  }

  update(dt: number): void {
    const { input } = this.app;
    this.dark += (this.darkTo - this.dark) * Math.min(1, dt * 6);
    if (this.overlay) {
      // The street settles back from under the dialogue box that was there a moment ago.
      this.world.look(this.me.x, this.me.y - 10, 1 - Math.exp(-7 * dt));
      return this.overlay.update();
    }
    if (this.card) {
      this.card.t += dt;
      if (this.card.t > 0.4 && (input.pressed('ok') || input.mouse.click || this.card.t > (this.card.phase ? 6 : 3.5))) {
        this.card = null;
        this.story();
      }
      return;
    }
    if (this.talk) {
      // The street moves up out from under the dialogue box.
      this.world.look(this.me.x, this.me.y - 10, 1 - Math.exp(-7 * dt), 56);
      this.talk.update(dt);
      if (this.talk.done) {
        const { dayDone } = this.talk;
        this.talk = null;
        if (dayDone) return this.askNight();
        this.rest?.hold();
        this.story();
      }
      return;
    }
    if (this.rest) {
      const b = this.button;
      const on = input.mouse.click && input.mouse.x >= b.x && input.mouse.x < b.x + b.w && input.mouse.y >= b.y && input.mouse.y < b.y + b.h;
      if (on || input.pressed('night')) {
        this.app.audio.play('ok');
        return this.leaveDay();
      }
    }
    if (input.pressed('map')) return this.openMap();
    if (input.pressed('menu')) {
      this.overlay = new Journal(this.app, this.game, this.nights, (quit) => {
        this.overlay = null;
        save(this.game, this.nights);
        if (quit) this.app.go(() => new TitleScene(this.app));
      });
      return;
    }
    // Space does both: it dashes on the move, and talks when standing in front of somebody.
    const quick = input.pressed('dash') || input.mouse.right;
    if (quick && (this.me.moving || !input.pressed('ok') || !this.near())) this.startDash();
    else if (input.pressed('ok')) {
      const near = this.near();
      if (near) return near.act();
    }
    this.move(dt);
    this.world.look(this.me.x, this.me.y - 10, 1 - Math.exp(-7 * dt));
  }

  private near(): Target | null {
    return choose(this.targets, this.me.x, this.me.y);
  }

  private startDash(): void {
    const d = this.dash;
    if (d.left > 0 || d.wait > 0) return;
    const { x, y } = this.app.input.axis();
    const goal = this.goal && Math.hypot(this.goal.x - this.me.x, this.goal.y - this.me.y) > 1 ? this.goal : null;
    const [gx, gy] = goal ? [goal.x - this.me.x, goal.y - this.me.y] : [0, 0];
    const g = Math.hypot(gx, gy) || 1;
    // The way they are going; standing still, the way they face.
    [d.x, d.y] = x || y ? [x, y] : goal ? [gx / g, gy / g] : ({ up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] } as const)[this.me.dir];
    d.left = DASH.time;
    d.wait = DASH.every;
    d.trail = [];
    this.app.audio.play('dash');
  }

  private move(dt: number): void {
    const { input } = this.app;
    const m = this.me;
    const { dash } = this;
    dash.wait = Math.max(0, dash.wait - dt);
    if (dash.left > 0) {
      dash.left -= dt;
      dash.trail = [{ x: m.x, y: m.y }, ...dash.trail].slice(0, 9);
      m.moving = true;
      m.dir = dirOf(dash.x, dash.y);
      m.step += dt * 16;
      const v = DASH.speed * dt;
      // Not past where they were sent.
      const far = this.goal ? Math.min(v, Math.hypot(this.goal.x - m.x, this.goal.y - m.y)) : v;
      this.go(dash.x * far, dash.y * far);
      const out = leaving(this.game.s.loc, m.x, m.y, dash.x, dash.y);
      if (out) this.walkOut(out);
      return;
    }
    if (dash.trail.length) dash.trail.pop();
    let { x, y } = input.axis();
    if (x || y) this.goal = null;
    else if (input.mouse.click) {
      const { x: wx, y: wy } = this.world.under(input.mouse.x, input.mouse.y);
      const hit = this.targets.find((t) => Math.abs(t.x - wx) < 13 && wy > t.y - 38 && wy < t.y + 6) ?? null;
      this.goal = { x: hit?.x ?? wx, y: hit ? hit.y + 12 : wy, then: hit };
      // A click on the edge of the map, or on the board that hangs there, means: go that way.
      const edge = hit ? undefined : EXITS[this.game.s.loc].find((e) => (e.side === 'left' ? wx < 24 : e.side === 'right' ? wx > MW * TILE - 24 : wy > MH * TILE - 24));
      if (edge) this.goal = { x: edge.side === 'left' ? -40 : edge.side === 'right' ? MW * TILE + 40 : wx, y: edge.side === 'bottom' ? MH * TILE + 40 : wy, then: null };
    }
    if (this.goal) {
      const { then } = this.goal;
      if (then && Math.hypot(then.x - m.x, then.y - m.y) < (then.person ? TALK_REACH - 16 : REACH - 8)) {
        this.goal = null;
        m.moving = false;
        return then.act();
      }
      const d = Math.hypot(this.goal.x - m.x, this.goal.y - m.y);
      if (d < 3) this.goal = null;
      else [x, y] = [(this.goal.x - m.x) / d, (this.goal.y - m.y) / d];
    }
    m.moving = !!(x || y);
    if (!m.moving) return;
    m.dir = dirOf(x, y);
    m.step += dt * 8;
    const v = 96 * dt;
    const [ox, oy] = [m.x, m.y];
    this.go(x * v, y * v);
    const out = leaving(this.game.s.loc, m.x, m.y, x, y);
    if (out) return this.walkOut(out);
    if (this.goal && Math.hypot(m.x - ox, m.y - oy) < v * 0.2) this.goal = null;
  }
  /** A step, as far as the walls allow, sliding along them. */
  private go(x: number, y: number): void {
    const m = this.me;
    if (!this.world.blocked(m.x + x, m.y)) m.x += x;
    if (!this.world.blocked(m.x, m.y + y)) m.y += y;
  }
  /** Off the edge of one place and in at the edge of the next. */
  private walkOut(e: Exit): void {
    const g = this.game;
    this.goal = null;
    if (!g.canTravel()) {
      if (g.walkId) this.app.toast(forHands('M: where else tonight, or home', 'Map: where else tonight, or home'));
      return;
    }
    const p = arriving(g.s.loc, e.to);
    Object.assign(this.dash, { left: 0, trail: [] });
    g.travel(e.to);
    Object.assign(this.me, p, { moving: false });
    this.world.look(p.x, p.y - 10);
    this.story();
  }
  /** Boards at the edges say where each road goes. The way to what comes next is in gold. */
  private signs(c: Ctx, step: ReturnType<typeof nextStep>): void {
    const { loc } = this.game.s;
    const { cam } = this.world;
    const next = new Set(step?.at.some((q) => q.loc === loc) ? [] : (step?.at ?? []).map((q) => towards(loc, q.loc)));
    for (const e of EXITS[loc]) {
      const { name } = PLACES[e.to];
      const w = measure(name) + 24;
      const [ex, ey] = e.side === 'bottom' ? [e.at * TILE, MH * TILE] : [e.side === 'left' ? 0 : MW * TILE, e.at * TILE];
      const [sx, sy] = [ex - cam.x, ey - cam.y - (e.side === 'bottom' ? 0 : this.world.lift(Math.max(1, Math.min(ex, MW * TILE - 1)), ey))];
      let x = Math.round(e.side === 'left' ? sx + 4 : e.side === 'right' ? sx - w - 4 : sx - w / 2);
      let y = Math.round(e.side === 'bottom' ? sy - 20 : sy - 34);
      // The one to follow stays in sight, at the edge of the screen it lies beyond.
      // Thumbs lie over the lower corners when there is no deck for them.
      const under = touching() && !this.app.screen.deck && e.side !== 'bottom' ? (e.side === 'right' ? 124 : 104) : 20;
      if (next.has(e.to)) [x, y] = [Math.max(4, Math.min(W - w - 4, x)), Math.max(42, Math.min(H - under, y))];
      if (x + w < 0 || x > W || y < 36 || y > H) continue;
      const col = next.has(e.to) ? C.gold : C.text;
      plaque(c, x, y, w, 16);
      const push = Math.floor(this.app.time * 3) % 2;
      drawText(c, name, x + (e.side === 'left' ? 17 : 7), y + 4, col, { shadow: '#24081c' });
      for (let k = 0; k < 4; k++) {
        if (e.side === 'left') px(c, col, x + 6 + k - push, y + 7 - k, 1, 1 + k * 2);
        else if (e.side === 'right') px(c, col, x + w - 7 - k + push, y + 7 - k, 1, 1 + k * 2);
        else px(c, col, x + w - 13 + k, y + 5 + k + push, 7 - k * 2, 1);
      }
    }
  }

  draw(c: Ctx): void {
    const g = this.game;
    const t = this.app.time;
    const things: Thing[] = [];
    for (const s of sightsAt(g)) {
      const crowd = SIGHT_PEOPLE[s.id];
      if (crowd) things.push(...peopleThings(crowd, s.x, s.y + 6, 'down', t, this.world.lift(s.x, s.y)));
      else things.push(sightThing(s, this.world));
    }
    for (const p of this.people) {
      const close = Math.hypot(this.me.x - p.x, this.me.y - p.y) < 60;
      things.push(...peopleThings(p.look, p.x, p.y, close ? dirOf(this.me.x - p.x, this.me.y - p.y) : 'down', t, this.world.lift(p.x, p.y)));
    }
    const inside = g.rulerInside || !!g.s.vars.ruler_gone;
    const my = this.me.y - this.world.lift(this.me.x, this.me.y);
    const frame = this.me.moving ? (((Math.floor(this.me.step) % 2) + 1) as 1 | 2) : 0;
    if (!inside) things.push({ y: this.me.y + 0.5, cast: castOf('ruler', this.me.dir, frame, this.me.x, my), draw: (k) => {
      shadow(k, this.me.x, my);
      const { trail } = this.dash;
      for (const n of [6, 3]) {
        const p = trail[n];
        if (!p) continue;
        k.globalAlpha = n === 6 ? 0.2 : 0.38;
        drawPerson(k, 'ruler', this.me.dir, 1, p.x, p.y - this.world.lift(p.x, p.y));
        k.globalAlpha = 1;
      }
      drawPerson(k, 'ruler', this.me.dir, frame, this.me.x, my);
    } });
    this.world.watch = inside ? [] : [this.me];
    const h = g.hour;
    const sky = this.skyNow();
    const wet = sky === 'rain';
    // Everything here is painted with the light from the upper left, so that is where the sun stays; its shadows are short at noon and long at both ends of the day. At night there is a moon.
    const low = Math.min(1, Math.abs(h - 12.5) / 6);
    this.world.sun = { x: 0.34 + 0.7 * low ** 1.4, y: 0.34 - 0.1 * low, alpha: wet ? 0.14 : g.night ? 0.4 : 0.6 };
    this.world.dusk = g.night || h >= 18;
    this.world.air = gloomy(airAt(h, wet, sky === 'mist'), this.nights.gloom);
    const lo = this.app.screen.low;
    this.world.begin(lo, things);
    this.weather(lo, wet);
    const near = this.talk || this.card || this.overlay ? null : this.near();
    lo.translate(-Math.round(this.world.cam.x), -Math.round(this.world.cam.y));
    if (!this.talk && !this.card)
      for (const p of this.targets.filter((x) => x.mark)) {
        const y = p.y - this.world.lift(p.x, p.y) - 48 + Math.round(Math.sin(t * 4) * 2);
        // A paper bubble with a red mark: gold alone is lost on the sunny ground.
        const x = Math.round(p.x);
        px(lo, '#2a1420', x - 6, y - 5, 12, 15);
        px(lo, '#2a1420', x - 7, y - 4, 14, 13);
        px(lo, '#fff4d6', x - 6, y - 4, 12, 13);
        px(lo, '#e8cf9c', x - 6, y + 7, 12, 2);
        px(lo, '#2a1420', x - 3, y + 10, 6, 2);
        px(lo, '#fff4d6', x - 2, y + 9, 4, 2);
        px(lo, '#d8323c', x - 1, y - 2, 3, 6);
        px(lo, '#d8323c', x - 1, y + 5, 3, 2);
      }
    this.app.screen.show();
    if (this.dark > 0.01) {
      c.fillStyle = `rgba(10,7,18,${this.dark})`;
      c.fillRect(0, 0, W, H);
    }
    if (near) {
      const text = near.label;
      const w = measure(text) + 14;
      const x = Math.max(4, Math.min(W - w - 4, near.x - this.world.cam.x - w / 2));
      const y = Math.max(24, Math.min(H - 20, near.y - this.world.lift(near.x, near.y) - this.world.cam.y - 62));
      panel(c, Math.round(x), Math.round(y), w, 17);
      drawText(c, text, x + 7, y + 5, near.mark ? C.gold : C.text);
    }
    if (!this.talk && !this.card && !this.overlay) {
      const d = g.dayTitle();
      // The roofs come up behind these, so they get a backing.
      const where = placeLine(d.title, LOCATIONS[g.s.loc].name);
      px(c, 'rgba(13,10,20,0.66)', 4, 4, measure(where) + 8, 16);
      if (!touching()) px(c, 'rgba(13,10,20,0.66)', W - 12 - measure(HELP_LINE), 4, measure(HELP_LINE) + 8, 16);
      drawText(c, where, 8, 8, C.text, { shadow: '#17131f' });
      if (!touching()) drawText(c, HELP_LINE, W - 8, 8, C.text, { align: 'right', shadow: '#17131f' });
      const step = nextStep(g);
      if (g.canTravel()) this.signs(c, step);
      if (this.rest) this.drawButton(c);
      const visits = visitsLeft(g);
      if (step || this.rest || visits !== null) {
        const text = step ? stepLine(step, g.s.loc) : this.rest ? 'The day is done.' : visitsLine(visits!);
        px(c, 'rgba(13,10,20,0.66)', 4, 21, measure(text) + 8, 15);
        drawText(c, text, 8, 24, C.gold, { shadow: '#17131f' });
      }
      if (g.s.unspent && touching()) px(c, 'rgba(13,10,20,0.66)', W - 12 - measure('A voice can be raised'), 4, measure('A voice can be raised') + 8, 16);
      if (g.s.unspent) drawText(c, 'A voice can be raised', W - 8, touching() ? 8 : H - 14, C.green, { align: 'right', shadow: '#17131f' });
    }
    this.talk?.draw(c);
    if (this.card) this.drawCard(c, this.card);
    this.overlay?.draw(c);
  }

  /** Settled when the day or the evening begins: signing a decree does not bring on a shower. */
  private skyNow(): Sky {
    const { s, walkId, worldState } = this.game;
    if (s.stage === 'walkaway' || s.stage === 'over') return 'mist';
    const evening = !!walkId && !s.aftermath;
    const when = `${s.day}${evening}`;
    if (this.sky?.when !== when) this.sky = { when, is: skyOn(s.seed, s.day, evening, worldState.stability <= STABILITY_LOW) };
    return this.sky.is;
  }
  private weather(c: Ctx, wet: boolean): void {
    const { game: g, world: w, me } = this;
    const lights: Light[] = [];
    if (g.night || g.hour >= 16.5) {
      lights.push(...w.lamps);
      if (g.night && !g.rulerInside) lights.push({ x: me.x, y: me.y - w.lift(me.x, me.y) - 12, r: 64, color: '#ffb868', k: 0.8, glare: 0.1 });
      const lit = g.night ? g.litWindow() : undefined;
      const at = lit ? w.map.lit[lit] : undefined;
      if (at) lights.push({ x: at.x * TILE, y: at.y * TILE - w.lift(at.x * TILE, at.y * TILE), r: 62, color: '#ffc060', k: 1.1, glare: 0.7 });
    } else if (wet || this.nights.gloom) lights.push(...w.lamps);
    w.light(c, lights);
    if (wet) w.rain(c);
  }

  private drawCard(c: Ctx, k: { title: string; sub: string; t: number; color?: string; phase?: Phase }): void {
    c.fillStyle = 'rgba(10,7,18,0.82)';
    c.fillRect(0, 0, W, H);
    const w = Math.min(1, k.t * 3) * 150;
    const y = Math.round(H / 2) - 27;
    px(c, C.gold, W / 2 - w, y, w * 2, 1);
    px(c, C.gold, W / 2 - w, y + 54, w * 2, 1);
    drawText(c, k.title, W / 2, y + 10, k.color ?? C.text, { align: 'center', scale: 3 });
    drawText(c, k.sub, W / 2, y + 43, C.gold, { align: 'center' });
    if (!k.phase) return;
    phases(c, W / 2, y + 68, k.phase, k.phase === 'evening');
    drawText(c, TELLS[k.phase], W / 2, y + 88, C.text, { align: 'center' });
  }
}

/** Seconds, pixels a second (walking is 96), and seconds from one dash to the next. */
const DASH = { time: 0.16, speed: 330, every: 0.5 };

interface Overlay { update(): void; draw(c: Ctx): void }

/** The city from above: where to go. By the list, or by clicking the place itself. */
class MapView implements Overlay {
  private list: List;
  private go: Array<() => void> = [];
  private locs: Array<LocId | null> = [];
  /** Places where somebody still has something to say, or the day's matter is. */
  private marked = new Set<LocId>();
  private trail: { key: string; line: Array<[number, number]> } = { key: '', line: [] };
  constructor(private app: App, private game: Game, private gloom: number, private close: (go?: () => void) => void) {
    const items: Item[] = [];
    const step = nextStep(game);
    // While the day is being let out, tonight's walk has not begun.
    if (game.walkId && !game.s.aftermath) {
      for (const p of game.walkPlaces()) {
        const { loc } = WALK_PLACES[p.id]!;
        items.push({ text: p.name, note: LOCATIONS[loc].name });
        this.go.push(() => game.visit(p.id));
        this.locs.push(loc);
      }
      items.push({ text: 'Go home, and into the night', color: C.dim, note: 'The evening ends here.' });
      this.go.push(() => game.goHome());
      this.locs.push(null);
    } else
      for (const id of LOC_IDS) {
        const here = id === game.s.loc;
        const st = game.staging;
        const see = step?.at.filter((l) => l.loc === id).map((l) => CAST[l.who]?.name ?? l.who) ?? [];
        if (see.length) this.marked.add(id);
        const who = see.length ? list([...new Set(see)]) : '';
        const note = here && !see.length ? 'You are here.' : see.length ? (step!.kind === 'first' ? `Start with ${who}.` : step!.kind === 'hear' ? `Hear ${who}.` : `Decide with ${who}.`) : step?.kind === 'hear' && st?.loc === id ? `${CAST[st.presenter]?.name} is waiting for your decree.` : '';
        items.push({ text: `${LOCATIONS[id].name}${here ? ' (here)' : ''}`, color: see.length ? C.gold : C.text, disabled: here, note });
        this.go.push(() => game.travel(id));
        this.locs.push(id);
      }
    this.list = new List(items);
    const today = items.findIndex((i) => i.color === C.gold && !i.disabled);
    if (today >= 0) this.list.sel = today;
  }
  private get box(): { x: number; y: number; w: number; h: number } {
    const h = Math.min(H - 12, this.list.height(210) + 41);
    return { x: W - 226, y: H - h - 6, w: 220, h };
  }
  /** The row of the place under the mouse, if it is on the map and not on the list. */
  private under(x: number, y: number): number {
    const b = this.box;
    if (x > b.x - 6 && y > b.y - 6) return -1;
    const { at } = cityMap(W, H);
    return this.locs.findIndex((id, i) => id && !this.list.items[i]!.disabled && Math.abs(x - at[id].x) < PLACES[id].w / 2 + 4 && y > at[id].y - PLACES[id].h - 4 && y < at[id].y + 18);
  }
  update(): void {
    const { input, audio } = this.app;
    const over = this.under(input.mouse.x, input.mouse.y);
    if (over >= 0 && (input.mouse.moved || input.mouse.click)) {
      if (this.locs[over] !== this.locs[this.list.sel]) {
        this.list.sel = over;
        audio.play('move');
      }
      if (input.mouse.click) {
        audio.play('ok');
        return this.close(this.go[this.list.sel]);
      }
    }
    const i = this.list.update(this.app);
    if (i !== null) return this.close(this.go[i]);
    if (input.pressed('map') || input.pressed('menu') || input.mouse.right) this.close();
  }
  draw(c: Ctx): void {
    const m = cityMap(W, H);
    const t = this.app.time;
    const late = !!this.game.walkId && !this.game.s.aftermath;
    const here = this.game.s.loc;
    const goal = this.locs[this.list.sel] ?? null;
    c.drawImage(m.img, 0, 0);
    // Light on the water, and boats that go up and down the coast.
    m.water.forEach(([x, y], i) => {
      const k = Math.sin(t * 1.4 + i * 2.3);
      if (k > 0.5) px(c, k > 0.85 ? '#ffffff' : '#a8ecf4', x, y, 1 + k * 3, 1);
    });
    for (let i = 0; i < 3; i++) {
      const y = ((t * (3 + i) + i * 190) % (H + 40)) - 10;
      c.drawImage(sailboat(i), Math.round(W * 0.012 + i * 2 + Math.sin(t * 0.4 + i * 2) * 2), Math.round(y + Math.sin(t * 2 + i)) - 10);
    }
    this.train(c, m.rail, t);
    for (const [i, [x, y]] of m.smoke.entries())
      for (let k = 0; k < 3; k++) {
        const q = (t * 0.25 + k / 3 + i * 0.17) % 1;
        c.globalAlpha = 0.5 * (1 - q);
        blob(c, '#fff4f4', x + q * 7, y - q * 13, 1 + q * 3, 1 + q * 2);
      }
    c.globalAlpha = 1;
    if (late || this.gloom) {
      c.globalCompositeOperation = 'multiply';
      c.fillStyle = late ? '#5c58b4' : ['#ffffff', '#c4b8d4', '#a498c4', '#8478b0'][this.gloom]!;
      c.fillRect(0, 0, W, H);
      c.globalCompositeOperation = 'source-over';
    }
    if (late) for (const [i, [x, y]] of m.windows.entries()) if (Math.sin(i * 7.3 + Math.floor(t * 0.2 + i * 0.37)) > -0.3) px(c, i % 3 ? '#ffd873' : '#ffb449', x, y, 2, 2);
    // Cloud shadows would hide things; the clouds themselves keep to the edges.
    for (let i = 0; i < 3; i++) {
      const x = ((t * (2.5 + i) + i * 260) % (W + 160)) - 80;
      const y = [6, H - 8, 20][i]!;
      c.globalAlpha = late ? 0.25 : 0.8;
      for (const [dx, dy, r] of [[-20, 3, 11], [-6, -2, 15], [11, 0, 13], [24, 4, 9]] as const) blob(c, dy < 0 ? '#ffffff' : '#eef0fc', x + dx, y + dy, r, r * 0.55);
      c.globalAlpha = 1;
    }
    if (goal && goal !== here) {
      const key = `${here}${goal}${W}x${H}`;
      if (this.trail.key !== key) this.trail = { key, line: m.way(here, goal) };
      const { line } = this.trail;
      const step = Math.floor(t * 9) % 6;
      for (let i = step; i < line.length; i += 6) {
        const [x, y] = line[i]!;
        px(c, '#4c1c3c', x - 2, y - 2, 5, 5);
        px(c, '#ffe88c', x - 1, y - 1, 3, 3);
      }
    }
    if (goal) this.ring(c, m.at[goal].x, m.at[goal].y - 4, PLACES[goal].w / 2 + 6, t);
    for (const id of LOC_IDS) {
      const { x, y } = m.at[id];
      const { name } = PLACES[id];
      const w = measure(name) + 12;
      plaque(c, x - w / 2, y + 3, w, 14);
      drawText(c, name, x, y + 6, id === goal ? C.gold : C.text, { align: 'center', shadow: '#24081c' });
      const top = y - PLACES[id].h - 9 + Math.round(Math.sin(t * 4 + x) * 2);
      if (this.marked.has(id) && id !== here) {
        px(c, '#2a1420', x - 6, top - 7, 12, 15); px(c, '#2a1420', x - 7, top - 6, 14, 13);
        px(c, '#fff4d6', x - 6, top - 6, 12, 13); px(c, '#2a1420', x - 3, top + 8, 6, 2); px(c, '#fff4d6', x - 2, top + 7, 4, 2);
        px(c, '#d8323c', x - 1, top - 4, 3, 6); px(c, '#d8323c', x - 1, top + 3, 3, 2);
      }
    }
    // The Ruler, standing where they are like a piece on a board.
    if (!late) drawPerson(c, 'ruler', 'down', 0, m.at[here].x + PLACES[here].w / 2 - 6, m.at[here].y + 4);
    const b = this.box;
    panel(c, b.x, b.y, b.w, b.h);
    this.list.draw(c, W - 221, b.y + 6, 210, b.h - 41);
    para(c, this.list.items[this.list.sel]?.note ?? '', W - 216, H - 35, 204, C.dim, 2);
  }
  private train(c: Ctx, rail: Array<[number, number]>, t: number): void {
    const n = Math.floor((t * 14) % (rail.length + 160));
    for (let k = 3; k >= 0; k--) {
      const p = rail[n - k * 6];
      if (!p) continue;
      const [x, y] = [Math.round(p[0]), Math.round(p[1])];
      px(c, '#24143c', x - 6, y - 8, 12, 9);
      px(c, k ? ['', '#4c94c8', '#e8b048', '#4c94c8'][k]! : '#c43844', x - 5, y - 7, 10, 6);
      px(c, k ? '#fff4dc' : '#f47c64', x - 5, y - 7, 10, 1);
      px(c, '#ffe88c', x - 3, y - 5, 2, 2);
      px(c, '#ffe88c', x + 1, y - 5, 2, 2);
      if (!k) for (let q = 1; q < 4; q++) blob(c, 'rgba(255,248,248,0.7)', x - q * 5, y - 10 - q * 3, q + 1, q);
    }
  }
  /** A turning ring of light round the place that is chosen. */
  private ring(c: Ctx, x: number, y: number, r: number, t: number): void {
    for (let k = 0; k < 40; k++) {
      const a = (k / 40) * Math.PI * 2 + t * 0.6;
      if (k % 4 === 3) continue;
      px(c, '#4c1c3c', x + Math.cos(a) * r - 1, y + Math.sin(a) * r * 0.36, 3, 3);
      px(c, k % 4 ? C.gold : '#fff6d0', x + Math.cos(a) * r - 1, y + Math.sin(a) * r * 0.36, 2, 2);
    }
  }
}

/** Asks before the day is let go. */
class DayDone implements Overlay {
  private list: List;
  constructor(private app: App, private to: 'night' | 'evening', private close: (go: boolean) => void) {
    this.list = new List([{ text: to === 'night' ? 'Go into the night' : 'Go into the evening', color: C.gold }, { text: 'Not yet, stay a while' }]);
  }
  update(): void {
    const { input } = this.app;
    const i = this.list.update(this.app);
    if (i !== null) return this.close(i === 0);
    if (input.pressed('menu') || input.mouse.right) this.close(false);
  }
  draw(c: Ctx): void {
    c.fillStyle = 'rgba(10,7,18,0.5)';
    c.fillRect(0, 0, W, H);
    const rows = this.list.height(288);
    const [x, y] = [Math.round(W / 2) - 160, Math.round((H - rows) / 2) - 63];
    panel(c, x, y, 320, rows + 126);
    drawText(c, 'The day is done', W / 2, y + 14, C.gold, { align: 'center', scale: 2 });
    para(c, this.to === 'night' ? 'The decree is signed. Next is the night: a fight to keep your lamp burning. Ready?' : 'The season is over. Next is a quiet evening: two visits in the city. The night and its fight come after it.', x + 18, y + 58, 286, '#d5cbb8', 4);
    phases(c, W / 2, y + 38, 'day', this.to === 'evening');
    this.list.draw(c, x + 16, y + 112, 288, rows + 2);
  }
}

/** A matter is kept as its title and what it is about, in one. */
const matter = (text: string): string => {
  const at = text.indexOf(': ');
  return `${tr(text.slice(0, at))}: ${tr(text.slice(at + 2))}`;
};

/** What the Ruler knows: matters, people, voices, doctrines, nights. */
class Journal implements Overlay {
  private tab = 0;
  private list = new List([], true);
  private acts: Array<(() => void) | null> = [];
  private tabs = ['Matters', 'People', 'Voices', 'Doctrines', 'Nights', 'Menu'];
  constructor(private app: App, private game: Game, private nights: Nights, private close: (quit?: boolean) => void) {
    this.fill();
  }
  private fill(): void {
    const g = this.game;
    const rows: Array<[Item, (() => void) | null]> = [];
    if (this.tab === 0) for (const t of [...g.s.tasks].reverse()) rows.push([{ text: t.text.split(': ')[0]!, note: matter(t.text), color: t.done ? C.dim : C.text }, null]);
    else if (this.tab === 1)
      for (const p of g.knownPeople()) {
        const v1 = g.story.characters.find((x) => x.id === p.id);
        rows.push([{ text: p.name, note: sentences(`${tr(p.role)}${lang() === 'ja' || lang() === 'zh' ? '。' : '.'}`, p.status || (v1 ? characterStatus(v1, g.state) : '')), color: CAST[p.id]?.color }, null]);
      }
    else if (this.tab === 2) for (const v of VOICE_IDS) rows.push([{ text: `${tr(VOICES[v].name)}  ${'·'.repeat(g.level(v))} ${g.level(v)}${g.canRaise(v) ? `   ${tr('(raise)')}` : ''}`, note: VOICES[v].gives, color: ATTR_COLOR[VOICES[v].attr] }, g.canRaise(v) ? () => g.raise(v) : null]);
    else if (this.tab === 3)
      for (const d of DOCTRINES) {
        const s = g.s.doctrines[d.id];
        if (!s) continue;
        const room = g.heldDoctrines() < DOCTRINE_SLOTS;
        rows.push([{ text: `${d.name}  (${s.status === 'offered' ? (room ? 'take it up' : 'no room') : s.status === 'held' ? 'held; let it go' : 'settling; let it go'})`, note: s.status === 'held' ? d.held : d.thought, color: s.status === 'offered' ? C.text : C.gold }, s.status === 'offered' ? (room ? () => g.adoptDoctrine(d.id) : null) : () => g.dropDoctrine(d.id)]);
      }
    else if (this.tab === 4) {
      rows.push([{ text: `Nights kept ${this.nights.kept}, given up ${this.nights.lost}`, note: 'A night given up darkens the city and takes a point of a trait. A night kept brings back the light.', color: C.gold }, null]);
      rows.push([{ text: `The city: ${['in full light', 'dimmer', 'dark', 'darkest'][this.nights.gloom]}  (${this.nights.gloom} of ${GLOOM_MAX})` }, null]);
      for (const a of ATTRS) rows.push([{ text: `${tr(ATTR_INFO[a].name)} ${g.s.attrs[a]}`, color: ATTR_COLOR[a], note: ATTR_INFO[a].blurb }, null]);
      for (const id of this.nights.boons) rows.push([{ text: BOON_BY_ID.get(id)?.name ?? id, note: BOON_BY_ID.get(id)?.text, icon: id }, null]);
    } else
      rows.push([{ text: 'Go on' }, () => this.close()], [{ text: 'Settings' }, () => { this.close(); this.app.openSettings(); }], [{ text: 'Leave for the title', note: 'The reign is kept.' }, () => this.close(true)]);
    if (!rows.length) rows.push([{ text: 'Nothing yet.', disabled: true }, null]);
    this.list.set(rows.map((r) => r[0]));
    this.acts = rows.map((r) => r[1]);
  }
  private turn(d: number): void {
    this.tab = (this.tab + d + this.tabs.length) % this.tabs.length;
    this.list = new List([], true);
    this.app.audio.play('move');
    this.fill();
  }
  update(): void {
    const { input } = this.app;
    if (input.pressed('menu') || input.mouse.right) return this.close();
    if (input.pressed('left') || input.pressed('west')) return this.turn(-1);
    if (input.pressed('right') || input.pressed('east')) return this.turn(1);
    if (input.mouse.click && input.mouse.y > 22 - slack() && input.mouse.y < 40 + slack() / 2) {
      const i = Math.floor((input.mouse.x - 36) / 68);
      if (i >= 0 && i < this.tabs.length) return this.turn(i - this.tab);
    }
    const i = this.list.update(this.app);
    if (i === null || !this.acts[i]) return;
    this.acts[i]!();
    this.fill();
  }
  draw(c: Ctx): void {
    c.fillStyle = 'rgba(10,7,18,0.6)';
    c.fillRect(0, 0, W, H);
    panel(c, 30, 18, W - 60, H - 36);
    this.tabs.forEach((t, i) => {
      if (i === this.tab) px(c, C.lit, 36 + i * 68, 23, 66, 15);
      drawText(c, t, 69 + i * 68, 27, i === this.tab ? C.gold : C.dim, { align: 'center' });
    });
    px(c, C.edge, 36, 39, W - 72, 1);
    this.list.draw(c, 38, 46, W - 76, H - 146);
    px(c, C.edge, 36, H - 94, W - 72, 1);
    const it = this.list.items[this.list.sel];
    if (it?.icon) drawRelic(c, it.icon, 42, H - 88, 1);
    para(c, it?.note ?? '', it?.icon ? 86 : 44, H - 87, W - (it?.icon ? 130 : 88), '#d5cbb8', 5);
  }
}

/** The night comes where the day's decree was signed. */
function nightPlace(g: Game): LocId {
  const arc = g.s.decided.at(-1)?.arc;
  return (arc && STAGING_BY_ARC.get(arc)?.loc) || 'a';
}
/** The night that ends a reign: nothing to win, and no second try. */
function lastNight(g: Game, nights: Nights, done: () => void): NightPlan {
  const n = g.s.decided.length;
  const m = muster(g.state, n, g.s.seed, true);
  const loc = nightPlace(g);
  return {
    loc,
    sights: nightSights(g, loc),
    title: 'The last night',
    sign: 'The chair is not outside your door. It has gone down ahead of you, and it is waiting by the lamp. The last ruler never got out of it. You take the seal, and go down.',
    waves: m.waves,
    stats: statsFor(g.s.attrs, nights.boons, g.state),
    seed: g.s.seed + n * 1000,
    fatal: true,
    boons: [],
    done,
  };
}

/** What became of the city, and then of the people in it. */
const ending = (app: App, g: Game, then: () => Scene): Scene => new EndingScene(app, g.run.walkaway!, () => app.go(() => new PeopleScene(app, g.run.walkaway!, () => app.go(then))));
/** Two words, and then what became of it all. */
const afterDeath = (app: App, g: Game): Scene => new DiedScene(app, () => ending(app, g, () => new TitleScene(app)));

class EndScene implements Scene {
  private list = new List([{ text: 'Watch the ending' }, { text: 'Face the last night again' }, { text: 'Back to the title' }]);
  constructor(private app: App, private game: Game, private nights: Nights) {
    app.audio.music(null);
    app.hush();
    // Who fell a day early never saw the last night.
    if (nights.fell) this.list.set(this.list.items.filter((_, i) => i !== 1));
  }
  update(): void {
    const { app, game, nights } = this;
    const at = this.list.update(app);
    const i = at === 1 && nights.fell ? 2 : at;
    if (i === 2) app.go(() => new TitleScene(app));
    else if (i === 1) app.go(() => new NightScene(app, lastNight(game, nights, () => app.go(() => afterDeath(app, game)))));
    else if (i === 0) app.go(() => ending(app, game, () => new EndScene(app, game, nights)));
  }
  draw(c: Ctx): void {
    const w = this.game.run.walkaway!;
    c.drawImage(cityMap(W, H).img, 0, 0);
    // Rows for fingers take more room: from the edges, not from the words.
    const up = touching() ? 14 : 0;
    panel(c, 40, 24 - up, W - 80, H - 48 + up * 2);
    drawText(c, VERDICTS[w.verdict].title, W / 2, 38 - up, C.gold, { align: 'center', scale: 2 });
    let y = para(c, VERDICTS[w.verdict].text, 58, 64 - up, W - 116) + 8;
    y = para(c, `${w.elected ? 'Elected after you' : 'After you, unelected'}: ${w.successorName} (${w.successor.title}). Years later: ${w.catastrophe.title}.`, 58, y, W - 116, '#d5cbb8') + 8;
    y = para(c, w.successor.summary, 58, y, W - 116, '#d5cbb8') + 8;
    para(c, `Nights kept: ${this.nights.kept}. Nights given up: ${this.nights.lost}.`, 58, y, W - 116, C.dim);
    this.list.draw(c, W / 2 - 95, H - 78 - Math.round(up * 0.6), 190, Math.max(48, this.list.height(190)));
  }
}
