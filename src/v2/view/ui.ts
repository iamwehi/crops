/** Everything that is text: the dialogue column, the HUD, the journal, the sheet, the map, the menu. */
import { VERDICTS } from '../../engine/walkaway';
import { getArc } from '../../engine/story';
import { CAST } from '../content/cast';
import { portraitUrl } from '../content/plates';
import { LOCATIONS, LOC_IDS, WALK_PLACES, type LocId } from '../content/stage';
import { DOCTRINES, DOCTRINE_SLOTS } from '../game/doctrines';
import type { Beat, ChoiceView, Game, LogLine } from '../game/game';
import { ATTRS, ATTR_INFO, ATTR_MAX, ATTR_MIN, FAILURE_LEVEL, START_POINTS, VOICES, VOICE_IDS, XP_PER_LEVEL, DIFFICULTY_NAMES, difficultyName, type Attr, type VoiceId } from '../game/skills';
import { timeBand } from '../game/world';
import type { Rig } from './figure';
import { drawPortrait } from './portrait';

/**
 * How much larger than life the interface is drawn: 1 up to 1440 by 900, more on a bigger
 * window, never more than 1.6. The stylesheet reads it as `--ui-scale`.
 */
export function uiScale(): number {
  return Math.max(1, Math.min(1.6, window.innerWidth / 1440, window.innerHeight / 900));
}

type Child = Node | string | null | undefined | false;
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Record<string, string | number | boolean | ((e: Event) => void)> = {}, ...children: Child[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (typeof v === 'function') el.addEventListener(k.replace(/^on/, ''), v as EventListener);
    else if (k === 'class') el.className = String(v);
    else if (k === 'text') el.textContent = String(v);
    else if (v !== false) el.setAttribute(k, v === true ? '' : String(v));
  }
  for (const c of children) if (c) el.append(c);
  return el;
}

export interface UiHandlers {
  /** Resolves when the stage shows the game's current location. */
  ready(): Promise<void>;
  /** A day card is due before the next line. */
  takeCard(): { title: string; sub: string } | null;
  focus(who: string | null): void;
  conversation(open: boolean): void;
  travel(loc: LocId): void;
  visit(place: string): void;
  goHome(): void;
  save(slot: string): void;
  load(slot: string): void;
  saves(): Array<{ slot: string; label: string }>;
  exportSave(): void;
  importSave(json: string): void;
  newGame(attrs: Record<Attr, number>, seed: number | null): void;
  toTitle(): void;
  changed(): void;
}

const BAND_NAMES: Record<string, string> = { night: 'Night', dawn: 'Dawn', morning: 'Morning', midday: 'Midday', afternoon: 'Afternoon', dusk: 'Dusk', evening: 'Evening' };

export class Ui {
  private hud = h('div', { class: 'hud' });
  private column = h('aside', { class: 'column', 'aria-live': 'polite' });
  private log = h('div', { class: 'log' });
  private foot = h('div', { class: 'foot' });
  private portrait = h('div', { class: 'portrait' });
  private nameplate = h('div', { class: 'nameplate' });
  private tip = h('div', { class: 'tip' });
  private toasts = h('div', { class: 'toasts' });
  private panel = h('div', { class: 'panel-host' });
  private card = h('div', { class: 'daycard' });
  private game: Game | null = null;
  private waiting: (() => void) | null = null;
  private choices: ChoiceView[] = [];
  private armed = -1;
  private pumping = false;
  /** Changes whenever the conversation on screen is abandoned (new game, load, title). */
  private token = 0;
  private abortChoice: (() => void) | null = null;
  private speaker: string | null = null;
  private openPanel: string | null = null;
  private blinkTimer = 0;
  private rigs: Record<string, Partial<Rig>>;

  constructor(
    root: HTMLElement,
    private on: UiHandlers,
    private mapUrl: string,
    rigs: Record<string, Partial<Rig>>,
  ) {
    this.rigs = rigs;
    this.column.append(h('header', { class: 'col-head' }, this.portrait, this.nameplate), this.log, this.foot);
    root.append(this.hud, this.column, this.toasts, this.panel, this.card, this.tip);
    window.addEventListener('keydown', (e) => this.key(e));
    const scale = (): void => document.documentElement.style.setProperty('--ui-scale', uiScale().toFixed(3));
    scale();
    window.addEventListener('resize', () => {
      scale();
      this.log.scrollTop = this.log.scrollHeight;
    });
    this.column.addEventListener('click', (e) => {
      if ((e.target as HTMLElement).closest('button, .choice')) return;
      this.advance();
    });
  }

  /** Drop the conversation on screen without finishing it: the game under it is being replaced or left. */
  private cancel(): void {
    this.token++;
    this.pumping = false;
    this.waiting?.();
    this.abortChoice?.();
    this.abortChoice = null;
    this.choices = [];
    this.pickFn = null;
    this.setColumn(false);
  }

  attach(game: Game): void {
    this.cancel();
    this.game = game;
    this.log.replaceChildren();
    for (const l of game.s.log.slice(-40)) this.appendLine(l, false);
    this.closePanel();
    this.refreshHud();
  }

  // ------------------------------------------------------------------ title and creation

  showTitle(hasSave: boolean): void {
    this.cancel();
    const file = h('input', { type: 'file', accept: 'application/json', hidden: true });
    file.addEventListener('change', () => {
      const f = file.files?.[0];
      if (f) void f.text().then((t) => this.on.importSave(t));
    });
    this.panel.replaceChildren(
      h(
        'div',
        { class: 'title-screen' },
        h('div', { class: 'title-block' }, h('h1', { text: 'CROPS' }), h('p', { class: 'tagline', text: 'A city, four seasons, and whoever comes after you.' })),
        h(
          'nav',
          { class: 'title-menu' },
          hasSave ? h('button', { class: 'big', text: 'Continue', onclick: () => this.on.load('auto') }) : null,
          h('button', { class: 'big', text: 'A new rule', onclick: () => this.showCreation() }),
          ...this.on
            .saves()
            .filter((x) => x.slot !== 'auto')
            .map((x) => h('button', { class: 'big small', onclick: () => this.on.load(x.slot) }, `Slot ${x.slot}`, h('span', { class: 'muted', text: ` ${x.label}` }))),
          h('button', { class: 'big', text: 'Load a save file', onclick: () => file.click() }),
          file,
        ),
        h('p', { class: 'fine', text: 'Left click to walk, talk and look. Right-drag to pan, wheel to zoom. J journal · C character · M map · Esc menu.' }),
      ),
    );
    this.openPanel = 'title';
    this.hud.hidden = true;
  }

  showCreation(): void {
    const attrs: Record<Attr, number> = { voice: 2, source: 2, veil: 2, ward: 2 };
    const seedInput = h('input', { type: 'text', class: 'seed', placeholder: 'left to chance', 'aria-label': 'Seed' });
    // Beginning again writes over the game "Continue" opens: say so once before doing it.
    const replaces = this.on.saves().some((x) => x.slot === 'auto');
    let warned = false;
    const begin = (): void => {
      if (replaces && !warned) {
        warned = true;
        render();
        return;
      }
      this.on.newGame({ ...attrs }, seedInput.value.trim() ? hashText(seedInput.value.trim()) : null);
    };
    const render = (): void => {
      const left = START_POINTS - ATTRS.reduce((n, a) => n + attrs[a], 0);
      this.panel.replaceChildren(
        h(
          'div',
          { class: 'sheet creation' },
          h('h2', { text: 'Who is ruling?' }),
          h('p', { class: 'muted', text: 'Nobody remembers choosing you. Spread eight points over the four parts of your head. Each part has three voices; they will speak up when they can, and they are not always right.' }),
          h(
            'div',
            { class: 'attr-grid' },
            ...ATTRS.map((a) =>
              h(
                'section',
                { class: `attr attr-${a}` },
                h('h3', {}, ATTR_INFO[a].name, h('span', { class: 'attr-val', text: String(attrs[a]) })),
                h('p', { class: 'blurb', text: ATTR_INFO[a].blurb }),
                h(
                  'div',
                  { class: 'stepper' },
                  h('button', { text: '−', disabled: attrs[a] <= ATTR_MIN, onclick: () => (attrs[a]--, render()) }),
                  h('button', { text: '+', disabled: attrs[a] >= ATTR_MAX || left <= 0, onclick: () => (attrs[a]++, render()) }),
                ),
                h('ul', { class: 'voices' }, ...VOICE_IDS.filter((v) => VOICES[v].attr === a).map((v) => h('li', {}, h('strong', { text: VOICES[v].name }), h('span', { text: ` ${VOICES[v].gives}` })))),
              ),
            ),
          ),
          h(
            'div',
            { class: 'creation-foot' },
            h('span', { class: 'muted', text: left ? `${left} point${left === 1 ? '' : 's'} left` : 'All points placed.' }),
            h('label', { class: 'muted' }, 'Seed ', seedInput),
            warned ? h('span', { class: 'warn', text: 'This replaces the game that Continue opens. To keep that one, go back, continue it, and save it to a slot from its menu. Or begin anyway.' }) : null,
            warned ? h('button', { class: 'big', text: 'Back', onclick: () => this.on.toTitle() }) : null,
            h('button', { class: 'big', text: warned ? 'Begin anyway' : 'Begin', disabled: left !== 0, onclick: begin }),
          ),
        ),
      );
    };
    render();
    this.openPanel = 'creation';
  }

  // ------------------------------------------------------------------ HUD

  private day: { title: string; sub: string } | null = null;
  /** The day shown in the corner. It changes when a day opens, not when the last one is decided. */
  setDay(t: { title: string; sub: string }): void {
    this.day = t;
    this.refreshHud();
  }

  refreshHud(): void {
    const g = this.game;
    if (!g) return;
    this.hud.hidden = false;
    const hour = g.hour;
    const hh = Math.floor(hour);
    const mm = Math.floor((hour - hh) * 60);
    const t = this.day ?? g.dayTitle();
    const task = g.s.tasks.filter((x) => !x.done).at(-1);
    const offered = Object.values(g.s.doctrines).filter((d) => d.status === 'offered').length;
    const walking = !!g.walkId && !g.inConversation;
    this.hud.replaceChildren(
      h(
        'div',
        { class: 'hud-top' },
        h('div', { class: 'hud-day' }, h('strong', { text: t.title }), h('span', { text: ` · ${t.sub.split(' · ')[0]}` })),
        h('div', { class: 'hud-where', text: `${LOCATIONS[g.s.loc].name} · ${BAND_NAMES[timeBand(hour)]}, ${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}` }),
        task ? h('div', { class: 'hud-task', text: task.text.split(':')[0] ?? '' }) : null,
      ),
      h(
        'nav',
        { class: 'hud-buttons' },
        h('button', { class: walking ? 'pulse' : '', title: 'City map (M)', onclick: () => this.toggle('map') }, 'Map'),
        h('button', { title: 'Journal (J)', onclick: () => this.toggle('journal') }, 'Journal'),
        h('button', { class: !g.finished && (g.s.unspent || offered) ? 'pulse' : '', title: 'Character (C)', onclick: () => this.toggle('sheet') }, g.s.unspent && !g.finished ? `Character · ${g.s.unspent}` : 'Character'),
        h('button', { title: 'Menu (Esc)', onclick: () => this.toggle('menu') }, 'Menu'),
      ),
    );
  }

  toast(text: string, tone: string): void {
    const el = h('div', { class: `toast toast-${tone}`, text });
    this.toasts.append(el);
    setTimeout(() => el.classList.add('gone'), 2600);
    setTimeout(() => el.remove(), 3300);
  }

  hoverTip(label: string | null, x: number, y: number): void {
    if (!label) {
      this.tip.classList.remove('on');
      return;
    }
    this.tip.replaceChildren(h('span', { text: label }));
    this.tip.className = 'tip on world';
    // Mouse positions are in window pixels; the interface may be drawn larger than that (see uiScale).
    const k = uiScale();
    const w = this.tip.offsetWidth;
    const at = x + 16 + w * k > window.innerWidth - 8 ? x - 12 - w * k : x + 16;
    this.tip.style.left = `${Math.max(4, at) / k}px`;
    this.tip.style.top = `${(y + 18) / k}px`;
  }

  async dayCard(title: string, sub: string, hold = 1700): Promise<void> {
    this.card.replaceChildren(h('div', { class: 'daycard-in' }, h('h2', { text: title }), sub ? h('p', { text: sub }) : null));
    this.card.classList.add('on');
    await new Promise<void>((res) => {
      const done = (): void => {
        this.card.removeEventListener('click', done);
        res();
      };
      this.card.addEventListener('click', done);
      setTimeout(done, hold);
    });
    this.card.classList.remove('on');
    await new Promise((r) => setTimeout(r, 450));
  }

  // ------------------------------------------------------------------ the dialogue column

  get busy(): boolean {
    return this.pumping || this.openPanel !== null;
  }

  /**
   * Show the open conversation, one beat at a time, until it ends. `subject` is who or what
   * the Ruler turned to: a cast id, or the name of a thing looked at.
   */
  async pump(subject?: { who?: string; title?: string }): Promise<void> {
    const g = this.game;
    if (!g || this.pumping) return;
    this.pumping = true;
    const token = this.token;
    this.closePanel();
    if (this.log.childElementCount) this.log.append(h('div', { class: 'rule' }));
    // Nobody in particular (a briefing, a walk, the desk at night): the last person spoken to
    // must not go on heading the column. Whoever speaks first takes it.
    if (subject?.who) this.setSpeaker(subject.who);
    else this.setTitle(subject?.title ?? '');
    try {
      while (g.inConversation && token === this.token) {
        await this.on.ready();
        if (token !== this.token) return;
        const dueCard = this.on.takeCard();
        if (dueCard) {
          this.setColumn(false);
          await this.dayCard(dueCard.title, dueCard.sub);
        }
        this.setColumn(true);
        const b = g.next();
        if (b.kind === 'end') {
          if (g.inConversation) continue; // the story moved on and opened the next conversation
          break;
        }
        await this.show(b);
      }
    } finally {
      if (token !== this.token) return; // abandoned: whoever abandoned it has already tidied up
      this.pumping = false;
      this.setColumn(false);
      this.on.focus(null);
      this.refreshHud();
      this.on.changed();
    }
  }

  private setColumn(open: boolean): void {
    if (this.column.classList.contains('open') === open) return;
    this.column.classList.toggle('open', open);
    this.on.conversation(open);
    this.tip.classList.remove('on');
    if (!open) this.foot.replaceChildren();
  }

  private wait(label = 'Continue'): Promise<void> {
    return new Promise((res) => {
      const btn = h('button', { class: 'continue', onclick: () => this.advance() }, label, h('span', { class: 'kbd', text: 'Space' }));
      this.foot.replaceChildren(btn);
      this.waiting = () => {
        this.waiting = null;
        this.foot.replaceChildren();
        res();
      };
    });
  }
  private advance(): void {
    this.waiting?.();
  }

  private async show(b: Beat): Promise<void> {
    const g = this.game as Game;
    switch (b.kind) {
      case 'line':
        this.setSpeaker(b.who);
        this.appendLine(b, true);
        if (b.tone !== 'picked') await this.wait();
        return;
      case 'passive':
        this.appendLine({ who: null, text: b.text, voice: b.voice }, true, { diff: b.diff, heard: b.success });
        await this.wait();
        return;
      case 'roll': {
        const el = h(
          'div',
          { class: `line roll ${b.roll.success ? 'ok' : 'bad'} new` },
          h('span', { class: 'dice' }, h('i', { text: String(b.roll.a) }), h('i', { text: String(b.roll.b) })),
          h('span', { class: 'roll-text', text: `${VOICES[b.check.voice].name} ${signed(b.check.bonus)}: ${b.roll.a + b.roll.b + b.check.bonus} against ${b.check.target}` }),
          h('strong', { text: b.roll.success ? 'Success' : 'Failure' }),
        );
        this.log.append(el);
        this.scroll();
        await this.wait();
        return;
      }
      case 'card':
        this.setColumn(false);
        await this.dayCard(b.title, b.sub, 2200);
        this.log.append(h('div', { class: 'line title', text: b.sub ? `${b.title} · ${b.sub}` : b.title }));
        this.setColumn(true);
        return;
      case 'choices': {
        const token = this.token;
        await this.choose(b.choices);
        if (token === this.token) g.pick(this.picked);
        return;
      }
    }
  }

  private picked = 0;
  private choose(choices: ChoiceView[]): Promise<void> {
    return new Promise((res) => {
      this.choices = choices;
      this.armed = -1;
      this.abortChoice = res;
      const render = (): void => {
        const list = h('ol', { class: 'choices' });
        choices.forEach((c, i) => {
          const li = h('li', { class: `choice${c.disabled ? ' disabled' : ''}${c.stale ? ' stale' : ''}${c.decide ? ' decide' : ''}${c.check ? ` check ${c.check.kind}` : ''}`, tabindex: 0 });
          li.append(h('span', { class: 'num', text: `${i === 9 ? 0 : i + 1}.` }));
          const body = h('span', { class: 'choice-body' });
          if (c.check) body.append(h('span', { class: 'check-tag', text: `${VOICES[c.check.voice].name} · ${Math.round(c.check.odds * 100)}%` }), ' ');
          if (c.decide) body.append(h('span', { class: 'seal', text: 'Decree' }), ' ');
          body.append(c.text);
          if (c.disabled) body.append(h('span', { class: 'why', text: ` ${c.disabled}` }));
          if (c.decide && this.armed === i) body.append(h('span', { class: 'means', text: 'The seal is in your pocket. Once signed, it is done.' }), h('button', { class: 'sign', text: 'Sign it', onclick: (e: Event) => (e.stopPropagation(), go(i, true)) }), h('button', { class: 'unsign', text: 'Not yet', onclick: (e: Event) => (e.stopPropagation(), (this.armed = -1), render()) }));
          li.append(body);
          li.addEventListener('click', () => go(i, false));
          // Tab or the arrows bring a choice into focus; Enter takes it. A decree still wants its button.
          li.addEventListener('keydown', (e) => {
            if (e.target !== li || (e.key !== 'Enter' && e.key !== ' ')) return;
            e.preventDefault();
            e.stopPropagation();
            go(i, false);
            if (this.armed === i) (this.foot.querySelector('button.sign') as HTMLElement | null)?.focus();
          });
          li.addEventListener('mouseenter', (e) => this.checkTip(c, e as MouseEvent));
          li.addEventListener('mouseleave', () => this.tip.classList.remove('on'));
          list.append(li);
        });
        this.foot.replaceChildren(list);
        this.scroll();
      };
      const go = (i: number, confirmed: boolean): void => {
        const c = choices[i];
        if (!c || c.disabled) return;
        if (c.decide && !confirmed) {
          this.armed = i;
          render();
          return;
        }
        this.choices = [];
        this.abortChoice = null;
        this.picked = i;
        this.tip.classList.remove('on');
        this.foot.replaceChildren();
        res();
      };
      this.pickFn = go;
      render();
    });
  }
  private pickFn: ((i: number, confirmed: boolean) => void) | null = null;

  private checkTip(c: ChoiceView, e: MouseEvent): void {
    if (!c.check && !c.decide) return;
    const rows: Child[] = [];
    if (c.check) {
      const k = c.check;
      rows.push(
        h('h4', {}, VOICES[k.voice].name, h('span', { class: `chip ${k.kind}`, text: k.kind === 'white' ? 'can be tried again' : 'one chance' })),
        h('p', { class: 'tip-odds' }, h('strong', { text: `${Math.round(k.odds * 100)}%` }), ` · ${difficultyName(k.target)} (${k.target})`),
        h('ul', {}, h('li', {}, h('b', { text: signed(k.level) }), ` ${VOICES[k.voice].name}`), ...k.mods.map((m) => h('li', {}, h('b', { text: signed(m.value) }), ` ${m.label}`)), h('li', { class: 'muted' }, k.odds >= 1 ? 'Two dice are added. Nothing they can show would lose this.' : 'Two dice are added. Double six never fails.')),
      );
    } else if (c.decide) rows.push(h('h4', { text: 'A decree' }), h('p', { class: 'muted', text: 'Signing it ends the day. Nobody can tell you what it will do.' }));
    this.tip.replaceChildren(...rows.filter((x): x is Node | string => !!x));
    this.tip.className = 'tip on rich';
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const k = uiScale();
    this.tip.style.left = `${Math.max(12, r.left / k - 340)}px`;
    this.tip.style.top = `${Math.min(window.innerHeight / k - 240, Math.max(12, r.top / k - 20))}px`;
  }

  private appendLine(l: LogLine, fresh: boolean, check?: { diff: number; heard: boolean }): void {
    const el = h('div', { class: `line${fresh ? ' new' : ''}` });
    if (l.voice) {
      el.classList.add('voice', `attr-${VOICES[l.voice].attr}`);
      const head = h('div', { class: 'who', text: VOICES[l.voice].name });
      if (check) {
        // How faint the thing was, and whether you caught it or only its edge.
        const rank = DIFFICULTY_RANK(check.diff);
        const pips = h('span', { class: `pips${check.heard ? '' : ' missed'}`, title: `${difficultyName(check.diff)} to notice · ${check.heard ? 'noticed' : 'half noticed'}` });
        for (let i = 0; i < 5; i++) pips.append(h('i', { class: i < rank ? 'on' : '' }));
        head.append(pips);
      }
      el.append(head, h('div', { class: 'said', text: l.text }));
    } else if (l.who === 'you') {
      el.classList.add('you');
      if (l.tone === 'picked') el.classList.add('picked');
      el.append(h('span', { class: 'who', text: 'You' }), h('span', { class: 'dash', text: ' — ' }), h('span', { class: 'said', text: l.text }));
    } else if (l.who) {
      const m = CAST[l.who];
      const who = h('span', { class: 'who', text: m?.name ?? l.who });
      if (m) who.style.color = m.color;
      el.append(who, h('span', { class: 'dash', text: ' — ' }), h('span', { class: 'said', text: l.text }));
    } else if (l.tone === 'decree') {
      el.classList.add('decree');
      el.append(h('span', { class: 'seal', text: 'Decree' }), ' ', l.text);
    } else {
      el.classList.add(l.tone ?? 'narration');
      el.textContent = l.text;
    }
    this.log.append(el);
    while (this.log.childElementCount > 160) this.log.firstElementChild?.remove();
    if (fresh) this.scroll();
    else this.log.scrollTop = this.log.scrollHeight;
  }
  private scroll(): void {
    requestAnimationFrame(() => this.log.scrollTo({ top: this.log.scrollHeight, behavior: 'smooth' }));
  }

  /** The head of the column when the Ruler is looking at a thing, not a person. */
  private setTitle(title: string): void {
    this.speaker = null;
    this.on.focus(null);
    this.nameplate.replaceChildren(h('strong', { text: title }));
    this.nameplate.style.removeProperty('--who');
    this.portrait.classList.add('empty');
    for (const cv of this.portrait.querySelectorAll('canvas')) cv.remove();
  }

  /** A script turns the column to somebody, or to nobody (`@portrait who`, `@portrait none`). */
  subject(who: string): void {
    if (CAST[who]) this.setSpeaker(who);
    else this.setTitle('');
  }

  private setSpeaker(who: string | null): void {
    if (!who || who === 'you' || who === this.speaker) return;
    const m = CAST[who];
    if (!m) return;
    this.speaker = who;
    this.on.focus(who);
    this.nameplate.replaceChildren(h('strong', { text: m.name }), h('span', { text: m.role }));
    this.nameplate.style.setProperty('--who', m.color);
    const look = this.game?.lookOf(who) ?? who;
    const url = m.drawn ? (portraitUrl(look) ?? portraitUrl(who)) : null;
    const old = this.portrait.querySelector('canvas');
    this.portrait.classList.toggle('empty', !url);
    if (!url) {
      old?.remove();
      return;
    }
    void url.then((src) => {
      const img = new Image();
      img.onload = () => {
        if (this.speaker !== who) return;
        const cv = h('canvas', { width: 384, height: 384, class: 'in' });
        for (const stray of this.portrait.querySelectorAll('canvas')) if (stray !== old) stray.remove();
        const ctx = cv.getContext('2d');
        if (!ctx) return;
        const draw = (blink: number): void => drawPortrait(ctx, img, (this.rigs[look] ?? this.rigs[who])?.eyes, blink);
        draw(0);
        this.portrait.append(cv);
        requestAnimationFrame(() => cv.classList.remove('in'));
        old?.classList.add('out');
        setTimeout(() => old?.remove(), 500);
        clearInterval(this.blinkTimer);
        this.blinkTimer = window.setInterval(
          () => {
            if (!cv.isConnected) return clearInterval(this.blinkTimer);
            draw(1);
            setTimeout(() => draw(0.5), 70);
            setTimeout(() => draw(0), 130);
          },
          3200 + Math.random() * 2200,
        );
      };
      img.src = src;
    });
  }

  // ------------------------------------------------------------------ panels

  private key(e: KeyboardEvent): void {
    if ((e.target as HTMLElement).tagName === 'INPUT') return;
    // With the journal or the sheet open over a conversation, the keys belong to the page on top.
    const covered = !!this.openPanel && this.pumping;
    if (this.waiting && !covered && (e.key === ' ' || e.key === 'Enter')) {
      e.preventDefault();
      this.advance();
      return;
    }
    if (this.choices.length && !covered && /^[0-9]$/.test(e.key)) {
      // 1 to 9, and 0 for a tenth.
      const i = (Number(e.key) + 9) % 10;
      this.pickFn?.(i, this.armed === i);
      return;
    }
    if (this.choices.length && !covered && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      const open = [...this.foot.querySelectorAll<HTMLElement>('li.choice:not(.disabled)')];
      if (!open.length) return;
      e.preventDefault();
      const at = open.indexOf(document.activeElement as HTMLElement);
      const to = e.key === 'ArrowDown' ? (at + 1) % open.length : (at <= 0 ? open.length : at) - 1;
      open[to]?.focus();
      return;
    }
    if (this.openPanel === 'title' || this.openPanel === 'creation') return;
    if (e.key === 'Escape') return this.openPanel ? this.closePanel() : this.toggle('menu');
    const k = e.key.toLowerCase();
    if (k === 'j') this.toggle('journal');
    else if (k === 'c') this.toggle('sheet');
    else if (k === 'm') this.toggle('map');
  }

  closePanel(): void {
    this.panel.replaceChildren();
    this.openPanel = null;
  }
  toggle(name: string): void {
    if (this.openPanel === name) return this.closePanel();
    // The journal and the sheet can be read in the middle of a conversation; the map cannot take you out of one.
    if (this.pumping && name === 'map') return this.toast('The map can wait until this conversation is over.', 'task');
    this.openPanel = name;
    if (name === 'map') this.renderMap();
    else if (name === 'journal') this.renderJournal('tasks');
    else if (name === 'sheet') this.renderSheet();
    else if (this.game?.finished) this.renderEnd();
    else this.renderMenu();
  }
  showMap(): void {
    if (this.openPanel !== 'map') this.toggle('map');
  }

  /** The last page: what v1 made of the run, and what was signed, in the order it was signed. */
  showEnd(): void {
    if (!this.game?.finished || this.pumping) return;
    this.openPanel = 'menu';
    this.renderEnd();
  }

  private renderEnd(): void {
    const g = this.game as Game;
    const w = g.run.walkaway;
    if (!w) return this.renderMenu();
    const decrees = g.s.decided.map((d) => {
      const arc = getArc(g.story, d.arc);
      return h('li', {}, h('span', { class: 'muted', text: arc.title }), h('strong', { text: arc.options.find((o) => o.id === d.option)?.label ?? d.option }));
    });
    this.panel.replaceChildren(
      h(
        'div',
        { class: 'title-screen end-screen' },
        h('p', { class: 'eyebrow', text: 'The ledger is closed' }),
        h('div', { class: 'title-block' }, h('h1', { text: VERDICTS[w.verdict].title })),
        h('p', { class: 'tagline', text: `${w.elected ? 'Elected after you' : 'After you, unelected'}: ${w.successorName} (${w.successor.title}). Years later: ${w.catastrophe.title}.` }),
        h('p', { class: 'fine', text: w.successor.summary }),
        h('ol', { class: 'end-decrees' }, ...decrees),
        h(
          'nav',
          { class: 'title-menu row' },
          h('button', { class: 'big', text: 'Look at the city', onclick: () => this.closePanel() }),
          h('button', { class: 'big', text: 'Keep this ledger', title: 'Download the finished game as a file', onclick: () => this.on.exportSave() }),
          h('button', { class: 'big', text: 'A new rule', onclick: () => this.showCreation() }),
          h('button', { class: 'big', text: 'Title', onclick: () => this.on.toTitle() }),
        ),
        h('p', { class: 'fine', text: 'There were other ledgers. Esc brings this page back.' }),
      ),
    );
  }

  private frame(title: string, ...body: Child[]): HTMLElement {
    return h('div', { class: 'sheet' }, h('header', { class: 'sheet-head' }, h('h2', { text: title }), h('button', { class: 'close', text: 'Close', onclick: () => this.closePanel() })), ...body);
  }

  private renderMap(): void {
    const g = this.game as Game;
    const places = g.walkPlaces();
    const walking = !!g.walkId;
    const pins: Child[] = [];
    if (walking) {
      // Every place keeps its own slot under its location's pin, whichever evening it is and
      // whatever has been visited already: a pin that moves is a pin clicked by mistake.
      const ids = Object.keys(WALK_PLACES);
      for (const p of places) {
        const where = WALK_PLACES[p.id];
        if (!where) continue;
        const n = ids.filter((id) => WALK_PLACES[id]?.loc === where.loc).indexOf(p.id);
        const [x, y] = LOCATIONS[where.loc].pin;
        pins.push(h('button', { class: 'pin walk', style: `left:${x * 100}%;top:${(y + n * 0.075) * 100}%`, onclick: () => (this.closePanel(), this.on.visit(p.id)) }, h('i'), h('span', { text: p.name })));
      }
    } else {
      for (const loc of LOC_IDS) {
        const [x, y] = LOCATIONS[loc].pin;
        const here = g.s.loc === loc;
        const due = g.staging?.loc === loc;
        pins.push(h('button', { class: `pin${here ? ' here' : ''}${due ? ' due' : ''}`, style: `left:${x * 100}%;top:${y * 100}%`, disabled: !g.canTravel() || here, onclick: () => (this.closePanel(), this.on.travel(loc)) }, h('i'), h('span', { text: LOCATIONS[loc].name })));
      }
    }
    const note = walking ? (places.length ? 'Evening. Nobody expects you. You have time for a visit or two before you must go home.' : 'It is late. Time to go home.') : g.canTravel() ? 'Where to?' : 'Finish what you are doing first.';
    this.panel.replaceChildren(
      this.frame(
        'The city',
        h('p', { class: 'muted', text: note }),
        h('div', { class: g.hour >= 19.5 || g.hour < 6 ? 'map night' : 'map' }, h('img', { src: this.mapUrl, alt: 'The city from above', draggable: false }), ...pins),
        walking ? h('div', { class: 'map-foot' }, h('button', { class: 'big', text: 'Go home', disabled: !g.canGoHome(), onclick: () => (this.closePanel(), this.on.goHome()) })) : null,
      ),
    );
  }

  private renderJournal(tab: string): void {
    const g = this.game as Game;
    const tabs: Array<[string, string]> = [
      ['tasks', 'Matters'],
      ['decrees', 'Decrees'],
      ['memory', 'What you remember'],
      ['people', 'People'],
      ['things', 'Pockets'],
      ['log', 'What was said'],
    ];
    let body: Child[];
    if (tab === 'tasks') {
      const open = g.s.tasks.filter((t) => !t.done);
      const done = g.s.tasks.filter((t) => t.done);
      body = [
        open.length ? h('ul', { class: 'tasks' }, ...open.map((t) => h('li', {}, h('strong', { text: `${t.text.split(':')[0]}` }), h('p', { text: t.text.split(':').slice(1).join(':').trim() })))) : h('p', { class: 'muted', text: 'Nothing is waiting on you.' }),
        done.length ? h('h4', { text: 'Settled' }) : null,
        h('ul', { class: 'tasks done' }, ...done.map((t) => h('li', { text: t.text.split(':')[0] ?? '' }))),
      ];
    } else if (tab === 'decrees') {
      body = [
        g.s.decided.length
          ? h(
              'ol',
              { class: 'decrees' },
              ...g.s.decided.map((d) => {
                const arc = getArc(g.story, d.arc);
                const opt = arc.options.find((o) => o.id === d.option);
                return h('li', {}, h('span', { class: 'muted', text: `Day ${d.day} · ${arc.title}` }), h('strong', { text: opt?.label ?? d.option }));
              }),
            )
          : h('p', { class: 'muted', text: 'You have decided nothing yet.' }),
      ];
    } else if (tab === 'memory') {
      const notes: Child[] = [];
      // v1 words a clue as it is recalled on the day it matters; until that day the journal holds what was seen.
      const come = new Set([...g.s.decided.map((d) => d.arc), g.arcId ?? '']);
      const recalled = (c?: { arcs: string[]; text: string }): string | undefined => (c && c.arcs.some((a) => come.has(a)) ? c.text : undefined);
      for (const { walk, report } of g.run.reports) notes.push(h('li', {}, h('span', { class: 'muted', text: `${walk.title} · ${report.from}` }), h('p', { text: recalled(report.clue) ?? report.text })));
      for (const v of g.run.visits) notes.push(h('li', {}, h('span', { class: 'muted', text: `${v.walk.title} · ${v.place.name}` }), h('p', { text: recalled(v.scene.clue) ?? v.scene.text })));
      body = [notes.length ? h('ul', { class: 'notes' }, ...notes) : h('p', { class: 'muted', text: 'You have not walked the city yet. There will be evenings.' })];
    } else if (tab === 'people') {
      const known = g.knownPeople();
      body = known.length ? [h('ul', { class: 'people' }, ...known.map((c) => h('li', {}, h('strong', { text: c.name }), h('span', { class: 'muted', text: ` ${c.role}` }), c.status ? h('p', { text: c.status }) : null)))] : [h('p', { class: 'muted', text: 'Nobody yet.' })];
    } else if (tab === 'log') {
      // The conversation column's own lines, so they can be read back when nobody is talking.
      const said = this.log.cloneNode(true) as HTMLElement;
      said.className = 'log said';
      body = [this.log.childElementCount ? said : h('p', { class: 'muted', text: 'Nothing has been said since you sat down.' })];
    } else {
      body = [g.s.items.length ? h('ul', { class: 'notes' }, ...g.s.items.map((i) => h('li', { text: i.name }))) : h('p', { class: 'muted', text: 'Nothing in your pockets but the seal.' })];
    }
    this.panel.replaceChildren(this.frame('Journal', h('nav', { class: 'tabs' }, ...tabs.map(([id, label]) => h('button', { class: id === tab ? 'on' : '', text: label, onclick: () => this.renderJournal(id) }))), h('div', { class: 'sheet-body' }, ...body)));
  }

  private renderSheet(): void {
    const g = this.game as Game;
    const s = g.s;
    const voice = (v: VoiceId): HTMLElement => {
      const lvl = g.level(v);
      return h(
        'li',
        { class: lvl >= FAILURE_LEVEL ? 'over' : '' },
        h('div', { class: 'v-head' }, h('strong', { text: VOICES[v].name }), h('span', { class: 'lvl', text: String(lvl) }), g.canRaise(v) ? h('button', { class: 'raise', text: '+', title: 'Spend a point', onclick: () => (g.raise(v), this.renderSheet(), this.refreshHud(), this.on.changed()) }) : null),
        h('p', { text: VOICES[v].gives }),
        lvl >= FAILURE_LEVEL ? h('p', { class: 'warn', text: VOICES[v].failure }) : null,
      );
    };
    const held = g.heldDoctrines();
    const doctrines = DOCTRINES.filter((d) => s.doctrines[d.id]).map((d) => {
      const st = s.doctrines[d.id];
      const status = st?.status ?? 'offered';
      const effects = Object.entries(status === 'held' ? d.bonus : status === 'settling' ? d.settling : d.bonus)
        .map(([v, n]) => `${signed(n as number)} ${VOICES[v as VoiceId].name}`)
        .join(', ');
      return h(
        'li',
        { class: `doctrine ${status}` },
        h('strong', { text: d.name }),
        h('span', { class: 'chip', text: status === 'offered' ? 'a thought' : status === 'settling' ? 'settling' : 'held' }),
        h('p', { text: status === 'held' ? d.held : d.thought }),
        h('p', { class: 'muted', text: status === 'settling' && st?.status === 'settling' ? `While it settles: ${effects}. About ${Math.max(1, Math.ceil((st.until - s.clock) / 60))} more hours.` : `${status === 'held' ? 'Now' : 'Once it settles'}: ${effects}.` }),
        status === 'offered' ? h('button', { text: 'Take it up', disabled: held >= DOCTRINE_SLOTS, onclick: () => (g.adoptDoctrine(d.id), this.renderSheet(), this.on.changed()) }) : h('button', { text: 'Let it go', onclick: () => (g.dropDoctrine(d.id), this.renderSheet(), this.on.changed()) }),
      );
    });
    this.panel.replaceChildren(
      this.frame(
        'The Ruler',
        h('p', { class: 'muted', text: `${s.unspent ? `${s.unspent} point${s.unspent === 1 ? '' : 's'} to spend. ` : ''}Experience ${s.xp} of ${XP_PER_LEVEL}. The higher a voice, the more often it speaks up. At ${FAILURE_LEVEL} it speaks up whether or not it is right, and this sheet says what it has turned into.` }),
        h('div', { class: 'attr-grid' }, ...ATTRS.map((a) => h('section', { class: `attr attr-${a}` }, h('h3', {}, ATTR_INFO[a].name, h('span', { class: 'attr-val', text: String(s.attrs[a]) })), h('p', { class: 'blurb', text: ATTR_INFO[a].blurb }), h('ul', { class: 'voices full' }, ...VOICE_IDS.filter((v) => VOICES[v].attr === a).map(voice))))),
        h('h3', { class: 'sub', text: `Doctrines · ${held} of ${DOCTRINE_SLOTS}` }),
        doctrines.length ? h('ul', { class: 'doctrines' }, ...doctrines) : h('p', { class: 'muted', text: 'Nothing has taken root yet. Thoughts arrive from the world.' }),
      ),
    );
  }

  private renderMenu(): void {
    const g = this.game;
    const file = h('input', { type: 'file', accept: 'application/json', hidden: true });
    file.addEventListener('change', () => {
      const f = file.files?.[0];
      if (f) void f.text().then((t) => this.on.importSave(t));
    });
    const can = !!g?.canSave() && !this.pumping;
    const saves = this.on.saves();
    this.panel.replaceChildren(
      this.frame(
        'Menu',
        h('p', { class: 'muted', text: can ? 'The game also saves itself whenever a conversation ends.' : 'Saving waits until the conversation is over.' }),
        h(
          'div',
          { class: 'slots' },
          ...['1', '2', '3'].map((slot) => {
            const s = saves.find((x) => x.slot === slot);
            return h('div', { class: 'slot' }, h('strong', { text: `Slot ${slot}` }), h('span', { class: 'muted', text: s?.label ?? 'empty' }), h('button', { text: 'Save', disabled: !can, onclick: () => (this.on.save(slot), this.toast(`Saved in slot ${slot}`, 'task'), this.renderMenu()) }), h('button', { text: 'Load', disabled: !s, onclick: () => this.on.load(slot) }));
          }),
        ),
        h(
          'div',
          { class: 'menu-row' },
          h('button', { text: 'Export save as a file', disabled: !can, onclick: () => this.on.exportSave() }),
          h('button', { text: 'Import a save file', onclick: () => file.click() }),
          file,
          h('button', { text: 'Back to the title', onclick: () => this.on.toTitle() }),
        ),
        g ? h('p', { class: 'fine', text: `Seed ${g.s.seed}. The same seed and the same choices tell the same story.` }) : null,
      ),
    );
  }
}

/** 1 to 5: how many pips a difficulty shows. */
function DIFFICULTY_RANK(target: number): number {
  return DIFFICULTY_NAMES.findIndex(([max]) => target <= max) + 1;
}

function signed(n: number): string {
  return n >= 0 ? `+${n}` : `−${Math.abs(n)}`;
}
function hashText(s: string): number {
  if (/^\d+$/.test(s)) return Number(s) >>> 0;
  let x = 2166136261;
  for (let i = 0; i < s.length; i++) x = Math.imul(x ^ s.charCodeAt(i), 16777619);
  return x >>> 0;
}
