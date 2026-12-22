/** The game in a page: one Game, one Stage, one Ui, and the wires between them. */
import { dropSeed } from '../../ui/url';
import './style.css';
import mapUrl from '../../assets/backdrop/city.webp?url';
import { loadStory } from '../../content';
import { CAST } from '../content/cast';
import { DIALOGUE } from '../content/dialogue';
import { RIGS } from '../content/rigs';
import { LOCATIONS } from '../content/stage';
import { Game, newState, type GameEvent } from '../game/game';
import { buildScript } from '../game/scaffold';
import { weatherFor } from '../game/world';
import { Stage } from './stage';
import { Ui, uiScale } from './ui';

const KEY = 'crops2.save.';
const story = loadStory();
const script = buildScript(story, DIALOGUE);
const rigs = RIGS;

const canvas = document.getElementById('stage') as HTMLCanvasElement;
const uiRoot = document.getElementById('ui') as HTMLElement;

let game: Game | null = null;
let sync: Promise<void> = Promise.resolve();
let card: { title: string; sub: string } | null = null;
let lastCard = '';
/** The day whose briefing has been heard: the map opens itself once, when it ends. */
let briefed = 0;
/** The last page has been shown: after it the city can be looked at without the page coming back. */
let ended = false;
/** The evening's hint about the map has been given for this many visits: it is not repeated after every look. */
let hinted = '';

const stage = new Stage(
  canvas,
  {
    talk: (who) => {
      if (!game || game.inConversation || ui.busy) return;
      game.talk(who);
      void ui.pump({ who });
    },
    look: (id) => {
      if (!game || game.inConversation || ui.busy) return;
      const title = [...game.hotspots(), ...game.overlays()].find((x) => x.id === id)?.label ?? '';
      game.look(id);
      void ui.pump({ title });
    },
    hover: (h, x, y) => ui.hoverTip(h && h.kind !== 'ground' ? h.label : null, x, y),
  },
  rigs,
);

function label(who: string): string {
  return CAST[who]?.name ?? who;
}

/** Bring the stage in line with the game: the plate, who is on it, what the state put there. */
function syncStage(full: boolean): Promise<void> {
  const g = game;
  if (!g) return sync;
  sync = sync
    .then(async () => {
      if (game !== g) return;
      stage.setRulerShown(!g.s.vars.ruler_gone && !g.rulerInside);
      if (full || stage.loc !== g.s.loc) await stage.setLocation(g.s.loc, g.s.at);
      stage.setBeacon(g.litWindow());
      // People stay where they are until the conversation about them is over.
      if (full || !g.inConversation) await stage.setPeople(g.people().map((p) => ({ who: p.who, anchor: p.anchor, slot: p.slot, look: p.look, active: !!p.node, label: label(p.who) })));
      await stage.setSpots([...g.hotspots().map((s) => ({ id: s.id, label: s.label, kind: 'spot' as const })), ...g.overlays().map((o) => ({ id: o.id, label: o.label, kind: 'overlay' as const }))]);
      stage.setHour(g.hour);
      stage.setWeather(weatherFor(g.worldState, g.s.stage === 'walkaway' || g.s.stage === 'over'));
    })
    .catch((e) => console.error(e));
  return sync;
}

function onEvent(e: GameEvent): void {
  const g = game;
  if (!g) return;
  switch (e.type) {
    case 'beat': {
      const t = g.dayTitle();
      const key = `${t.title}|${t.sub}`;
      if (key !== lastCard) {
        lastCard = key;
        card = { title: t.title, sub: t.card ?? t.sub };
      }
      ui.setDay(t);
      // A new day or evening opens on nobody's face: yesterday's speaker does not preside over it.
      ui.subject('none');
      void syncStage(true);
      return;
    }
    case 'travel':
      void syncStage(true).then(() => {
        ui.refreshHud();
        // Arrive looking at whoever the day is about, not at your own feet.
        const st = g.staging;
        if (st && g.s.stage === 'open' && !g.inConversation && g.people().some((p) => p.who === st.presenter)) stage.focus(st.presenter);
      });
      return;
    case 'world':
      void syncStage(false);
      return;
    case 'time':
      stage.setHour(g.hour);
      ui.refreshHud();
      return;
    case 'toast':
      ui.toast(e.text, e.tone);
      return;
    case 'checkpoint':
      // A decree is signed: it is kept even if the page is closed before the aftermath is read.
      try {
        localStorage.setItem(`${KEY}auto`, g.serialize());
        localStorage.setItem(`${KEY}auto.label`, saveLabel(g));
      } catch (err) {
        console.warn('Could not save', err);
      }
      return;
    case 'stage':
      if (e.cmd === 'fade') {
        if (e.args[0] === 'out') stage.fadeOut();
        else if (e.args[0] === 'in') stage.fadeIn();
        else stage.dip();
        stage.setRulerShown(!g.s.vars.ruler_gone && !g.rulerInside);
      } else if (e.cmd === 'portrait') ui.subject(e.args[0] ?? 'none');
      return;
  }
}

function saveLabel(g: Game): string {
  return `${g.dayTitle().title} · ${LOCATIONS[g.s.loc].short} · ${new Date().toLocaleString()}`;
}

function saveTo(slot: string): void {
  if (!game || !game.canSave()) return;
  try {
    localStorage.setItem(KEY + slot, game.serialize());
    localStorage.setItem(`${KEY + slot}.label`, saveLabel(game));
  } catch (err) {
    console.warn('Could not save', err);
  }
}

function attach(g: Game): void {
  game = g;
  card = null;
  lastCard = '';
  briefed = g.s.stage === 'open' ? g.s.day : 0;
  ended = false;
  g.on(onEvent);
  ui.attach(g);
  ui.setDay(g.dayTitle());
  // Used by the screenshot harness and by anyone poking at the console.
  (window as unknown as { crops: unknown }).crops = { game: g, stage, ui };
}

function afterConversation(): void {
  const g = game;
  if (!g) return;
  void syncStage(false);
  ui.refreshHud();
  if (g.canSave()) saveTo('auto');
  // The briefing ends with somewhere to go.
  if (briefed !== g.s.day && g.s.stage === 'open' && g.staging && g.staging.loc !== g.s.loc) ui.showMap();
  if (g.s.stage === 'open') briefed = g.s.day;
  // The evening desk leaves the Ruler with a choice of where to go: the map lies under the lamp.
  // After a visit the Ruler is left standing in the place, to look about; the map button says where next.
  if (!g.inConversation && g.walkId && !g.finished) {
    const key = `${g.walkId}/${g.s.v1.length}`;
    if (g.s.stage === 'desk') ui.showMap();
    else if (hinted !== key) {
      hinted = key;
      if (g.walkPlaces().length) ui.toast('The evening is not over. The map shows where else there is to go, and the way home.', 'task');
      else ui.toast('It is late, and there is nowhere else to call tonight. Look about if you like; the map shows the way home.', 'task');
    }
  }
  if (g.finished && !g.inConversation && !ended) {
    ended = true;
    ui.showEnd();
  }
}

const ui: Ui = new Ui(
  uiRoot,
  {
    ready: () => sync,
    takeCard: () => {
      const c = card;
      card = null;
      return c;
    },
    focus: (who) => stage.focus(who),
    conversation: (open) => {
      stage.locked = open;
      // An evening indoors: the camera goes to the lit window; afterwards, back to the Ruler in the street.
      void sync.then(() => stage.focus(null));
      stage.inset = open ? Math.min(480 * uiScale(), window.innerWidth * 0.4) : 0;
    },
    travel: (loc) => {
      if (!game?.canTravel()) return;
      game.travel(loc);
      ui.refreshHud();
      saveTo('auto');
    },
    visit: (place) => {
      if (!game) return;
      const title = game.walkPlaces().find((p) => p.id === place)?.name;
      game.visit(place);
      void ui.pump(title ? { title } : undefined);
    },
    goHome: () => {
      if (!game?.canGoHome()) return;
      game.goHome();
      void ui.pump();
    },
    save: saveTo,
    load: (slot) => {
      const json = localStorage.getItem(KEY + slot);
      if (json && resume(json) && slot !== 'auto') ui.toast(`Loaded slot ${slot}`, 'task');
    },
    saves: () =>
      ['auto', '1', '2', '3']
        .filter((slot) => localStorage.getItem(KEY + slot))
        .map((slot) => ({ slot, label: localStorage.getItem(`${KEY + slot}.label`) ?? 'saved' })),
    exportSave: () => {
      if (!game) return;
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([game.serialize()], { type: 'application/json' }));
      a.download = `crops-day-${game.s.day}.json`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    },
    importSave: (json) => resume(json),
    newGame: (attrs, seed) => {
      // Not Game.fresh: the listeners must be attached before the first day opens.
      const g = new Game(story, script, newState(seed ?? (Math.random() * 0xffffffff) >>> 0, attrs));
      attach(g);
      g.begin();
      void ui.pump();
    },
    toTitle: () => {
      ui.closePanel();
      showTitle();
    },
    changed: afterConversation,
  },
  mapUrl,
  rigs,
);

/** The title: the square at dusk, seen whole, behind the menu. */
function showTitle(): void {
  ui.showTitle(!!localStorage.getItem(`${KEY}auto`));
  if (game) return; // a game is on the stage already; leave it as the backdrop
  sync = sync
    .then(async () => {
      await stage.setLocation('a', 'desk');
      if (game) return;
      stage.setHour(19.5);
      stage.setWeather('motes');
      stage.overview();
    })
    .catch((e) => console.error(e));
}

function resume(json: string): boolean {
  try {
    const g = Game.load(story, script, json);
    attach(g);
    // A save taken as a decree was signed opens on its aftermath: put the Ruler back in front of whoever it was signed with.
    const st = g.s.aftermath ? g.scene : null;
    const with_ = st?.cast.find((c) => c.who === st.presenter);
    void syncStage(true).then(() => {
      if (with_ && game === g) stage.placeRuler(with_.anchor);
    });
    if (g.inConversation) void ui.pump(with_ ? { who: with_.who } : undefined);
    else if (g.finished) {
      ended = true;
      ui.showEnd();
    }
    else if (g.walkId) ui.showMap();
    return true;
  } catch (err) {
    console.warn(err);
    ui.toast('That is not a save this game can read.', 'task');
    return false;
  }
}

let last = performance.now();
function loop(now: number): void {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  stage.frame(dt);
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);

dropSeed();
const params = new URLSearchParams(location.search);
stage.debug = params.has('debug');
showTitle();
