import { describeRequirement, lockReason } from '../engine/conditions';
import { cropsAverage } from '../engine/state';
import { getArc } from '../engine/story';
import { finalState, type Run } from '../engine/tree';
import { AXES, AXIS_NAMES, type Arc, type Effects, type GameState, type ImpactResult, type Option, type Stat } from '../engine/types';
import { VERDICTS } from '../engine/walkaway';
import { el, signed } from './dom';
import { banner, portrait } from './portrait';
import { clueBox } from './walkView';

const EFFECT_ORDER: Stat[] = ['cr', 'os', 'pr', 'se', 'prosperity', 'stability', 'fragility'];

const STAT_NAMES: Record<Stat, string> = {
  cr: 'censorship resistance',
  os: 'open source',
  pr: 'privacy',
  se: 'security',
  prosperity: 'prosperity',
  stability: 'stability',
  fragility: 'fragility',
};

function effectsText(effects: Effects): string {
  return EFFECT_ORDER.filter((k) => effects[k]).map((k) => `${k} ${signed(effects[k] ?? 0)}`).join(' · ');
}

function debugText(o: Option): string {
  const parts = [effectsText(o.effects) || 'no effects'];
  if (o.setsFlags?.length) parts.push(`sets ${o.setsFlags.join(', ')}`);
  if (o.clearsFlags?.length) parts.push(`clears ${o.clearsFlags.join(', ')}`);
  for (const r of o.requires ?? []) parts.push(`requires ${describeRequirement(r)}`);
  return parts.join('\n');
}

const pct = (m: number) => `${Math.round(m * 100)}%`;

function damageLine(e: Effects): string {
  return EFFECT_ORDER.filter((k) => e[k]).map((k) => `${STAT_NAMES[k]} ${signed(e[k] ?? 0)}`).join(' · ') || 'nothing';
}

function names(run: Run, arc: Arc): string {
  return arc.characters.map((id) => run.story.characterById.get(id)?.name ?? id).join(' · ');
}

// ---------------------------------------------------------------------------
// Act strip
// ---------------------------------------------------------------------------

/** Acts 1–5 as a progress strip. Act 5 is always the walkaway test. */
export function renderActStrip(container: HTMLElement, run: Run): void {
  const currentAct = run.current ? run.current.act : run.story.acts.length;
  const items = [
    ...run.story.acts.map((a, i) => ({ n: a.number, title: a.title, axis: AXIS_NAMES[a.axis], i })),
    { n: run.story.acts.length + 1, title: 'The walkaway test', axis: 'you die', i: run.story.acts.length },
  ];
  container.replaceChildren(
    el(
      'ol',
      { class: 'act-strip' },
      ...items.map((it) => {
        const status = it.i < currentAct ? 'done' : it.i === currentAct ? 'current' : 'todo';
        return el(
          'li',
          { class: `act-step ${status}`, 'aria-current': status === 'current' ? 'step' : undefined },
          el('span', { class: 'act-num', text: status === 'done' ? '✓' : String(it.n) }),
          el('span', { class: 'act-name' }, el('strong', { text: it.title }), el('span', { class: 'muted', text: it.i < run.story.acts.length ? `Act ${it.n}` : `Act ${it.n} · ${it.axis}` })),
        );
      }),
    ),
  );
}

// ---------------------------------------------------------------------------
// The current act: every arc visible, only the current one decidable.
// ---------------------------------------------------------------------------

export interface ActHandlers {
  onChoose(optionId: string): void;
}

function optionButton(o: Option, i: number, state: GameState, debug: boolean, onChoose?: (id: string) => void): HTMLElement {
  const locked = lockReason(state, o);
  const body = el('span', { class: 'option-body' }, el('strong', { text: o.label }));
  if (locked) body.append(el('span', { class: 'option-lock', text: locked }));
  else body.append(el('span', { class: 'option-desc', text: o.description }));
  if (debug) body.append(el('code', { class: 'effects', text: debugText(o) }));
  const key = el('span', { class: 'option-key', text: locked ? '✕' : String(i + 1), 'aria-hidden': 'true' });

  if (!onChoose) {
    // Preview: same look, not interactive.
    return el('div', { class: locked ? 'option preview locked' : 'option preview' }, key, body);
  }
  const btn = el('button', { class: locked ? 'option locked' : 'option', type: 'button', 'data-key': String(i + 1) }, key, body);
  if (locked) {
    btn.disabled = true;
    btn.setAttribute('aria-label', `${o.label}. Impossible: ${locked}`);
  } else {
    btn.addEventListener('click', () => onChoose(o.id));
  }
  return btn;
}

function arcHead(run: Run, arc: Arc, n: number, total: number, status: string): HTMLElement {
  return el(
    'span',
    { class: 'arc-head' },
    el('span', { class: 'arc-index', text: `${n}/${total}` }),
    el(
      'span',
      { class: 'arc-faces', 'aria-hidden': 'true' },
      ...arc.characters.map((id) => portrait(`characters/${id}`, run.story.characterById.get(id)?.name ?? id, 'sm')),
    ),
    el('span', { class: 'arc-title' }, el('strong', { text: arc.title }), el('span', { class: 'arc-people', text: names(run, arc) })),
    el('span', { class: `arc-status ${status}`, text: status }),
  );
}

export function renderAct(container: HTMLElement, run: Run, debug: boolean, handlers: ActHandlers): void {
  const node = run.current;
  if (!node) return;
  const act = run.story.acts[node.act];
  if (!act) return;
  const total = node.actArcs.length;

  const cards = node.actArcs.map((arcId, slot) => {
    const arc = getArc(run.story, arcId);
    const n = slot + 1;
    if (slot < node.slot) {
      // Decided earlier in this act.
      const step = run.steps.find((s) => s.node.act === node.act && s.node.slot === slot);
      const details = el(
        'details',
        { class: 'arc done' },
        el('summary', {}, arcHead(run, arc, n, total, 'decided')),
        el('p', { class: 'arc-prompt', text: arc.prompt }),
        ...(step ? [el('p', { class: 'arc-outcome' }, el('strong', { text: `You chose: ${step.option.label}. ` }), step.option.description)] : []),
      );
      return details;
    }
    if (slot === node.slot) {
      const options = el('div', { class: 'options' }, ...arc.options.map((o, i) => optionButton(o, i, node.state, debug, handlers.onChoose)));
      return el(
        'section',
        { class: 'arc current', 'aria-label': `Decide: ${arc.title}` },
        arcHead(run, arc, n, total, 'decide now'),
        el('p', { class: 'prompt', text: arc.prompt }),
        ...[clueBox(run, arc.id)].filter((c): c is HTMLElement => c !== null),
        options,
      );
    }
    // Coming later in this act: previewable, not decidable.
    return el(
      'details',
      { class: 'arc upcoming' },
      el('summary', {}, arcHead(run, arc, n, total, 'preview')),
      el('p', { class: 'arc-prompt', text: arc.prompt }),
      ...[clueBox(run, arc.id)].filter((c): c is HTMLElement => c !== null),
      el('p', { class: 'preview-note', text: 'Decide the arcs above first. Locks are shown as things stand now, and your next decisions can still change them.' }),
      el('div', { class: 'options' }, ...arc.options.map((o, i) => optionButton(o, i, node.state, debug))),
    );
  });

  container.replaceChildren(
    el('p', { class: 'eyebrow', text: `Act ${act.number} of ${run.story.acts.length + 1} · ${AXIS_NAMES[act.axis]}` }),
    el('h2', { text: act.title }),
    el('p', { class: 'act-intro', text: act.intro }),
    el('p', { class: 'muted small', text: `${total} arcs in this act. Open any of them to read ahead; each must be decided before the next one starts.` }),
    el('div', { class: 'arcs' }, ...cards),
  );
}

/** "Evening walk: X, Y" under an act in the decision list, if you walked after it. */
function walkLine(run: Run, actIndex: number): HTMLElement[] {
  const visits = run.visits.filter((v) => v.node.act === actIndex);
  const walk = run.story.walkAfter.get(run.story.acts[actIndex]?.id ?? '');
  if (!walk) return [];
  const where = visits.length ? visits.map((v) => v.place.name).join(', ') : 'you went straight home';
  return [el('p', { class: 'muted small walk-line', text: `${walk.title}: ${where}` })];
}

// ---------------------------------------------------------------------------
// Act 5: the walkaway test.
// ---------------------------------------------------------------------------

/** The blow, and why it landed the way it did. */
export function renderImpactCard(impact: ImpactResult, debug: boolean): HTMLElement {
  const m = impact.multiplier;
  const verdict =
    m < 0.75
      ? 'The city absorbed most of it.'
      : m <= 1.05
        ? 'The city took it on the chin. Nothing you built made a difference.'
        : 'The tools you left behind made it worse.';
  const meter = el(
    'div',
    { class: 'blow-meter', role: 'img', 'aria-label': `The city took ${pct(m)} of the full blow` },
    el('div', { class: 'blow-fill', style: `width:${Math.min(100, (m / 2) * 100)}%` }),
    el('div', { class: 'blow-tick', title: 'Full blow' }),
  );

  const factorList = (cls: string, items: ImpactResult['held']) =>
    el(
      'ul',
      { class: `factor-list ${cls}` },
      ...items.map((f) =>
        el(
          'li',
          {},
          el('strong', { text: f.label }),
          debug ? el('code', { class: 'effects', text: ` ${cls === 'held' ? '−' : '+'}${f.strength}` }) : '',
          el('span', { text: ` ${f.text}` }),
        ),
      ),
    );

  const card = el(
    'section',
    { class: 'impact-card', 'aria-label': 'Catastrophe impact' },
    el('div', { class: 'blow-head' }, el('span', { class: 'blow-share', text: pct(m) }), el('span', { class: 'blow-caption', text: `of the full blow landed. ${verdict}` })),
    meter,
    el('div', { class: 'blow-scale' }, el('span', { text: 'nothing' }), el('span', { text: 'full blow' }), el('span', { text: 'double' })),
    el(
      'dl',
      { class: 'blow-numbers' },
      el('dt', { text: 'Full blow' }),
      el('dd', { text: damageLine(impact.fullBlow) }),
      el('dt', { text: 'The city took' }),
      el('dd', { text: damageLine(impact.damage) }),
    ),
  );
  if (impact.held.length) card.append(el('h4', { class: 'factor-title held', text: 'What protected the city' }), factorList('held', impact.held));
  if (impact.turned.length) card.append(el('h4', { class: 'factor-title turned', text: 'What was turned against it' }), factorList('turned', impact.turned));
  if (impact.lacked.length) {
    card.append(
      el('h4', { class: 'factor-title lacked', text: 'Defenses it lacked' }),
      el('p', { class: 'lacked-list', text: impact.lacked.map((f) => f.label).join(' · ') }),
    );
  }
  card.append(
    el('p', {
      class: 'impact-moral',
      text: 'Only CROPS softens a catastrophe: censorship resistance, open source, privacy and simple security. Tools of control are turned against whoever holds them.',
    }),
  );
  return card;
}

export interface WalkawayHandlers {
  onReplay(): void;
  onNewSeed(): void;
}

export function renderWalkaway(container: HTMLElement, run: Run, debug: boolean, handlers: WalkawayHandlers): void {
  const w = run.walkaway;
  if (!w) return;
  const s = finalState(run);
  const verdict = VERDICTS[w.verdict];
  const fragilitySteps = run.steps.filter((st) => (st.option.effects.fragility ?? 0) > 0).length;
  const lockedSeen = run.steps.reduce((n, st) => n + st.arc.options.filter((o) => lockReason(st.node.state, o)).length, 0);

  const tile = (label: string, value: string, note?: string, extraClass = '') =>
    el(
      'div',
      { class: `tile ${extraClass}` },
      el('span', { class: 'tile-label', text: label }),
      el('span', { class: 'tile-value', text: value }),
      ...(note ? [el('span', { class: 'tile-note', text: note })] : []),
    );

  const replay = el('button', { type: 'button', class: 'primary', text: 'Play this run again' });
  replay.addEventListener('click', handlers.onReplay);
  const fresh = el('button', { type: 'button', text: 'New run' });
  fresh.addEventListener('click', handlers.onNewSeed);

  const tyrant = w.successor.axis !== undefined;
  const takes = w.elected
    ? 'The city holds elections. The winner:'
    : 'There are no elections. Power passes to whoever is closest to it:';

  const legacy = (ids: string[]) =>
    el(
      'ul',
      { class: 'legacy-list' },
      ...ids.map((f) => el('li', {}, el('strong', { text: run.story.flags[f]?.label ?? f }), el('span', { text: ` ${run.story.flags[f]?.legacy ?? ''}` }))),
    );

  const byAct = run.story.acts.map((act) =>
    el(
      'li',
      {},
      el('strong', { text: `Act ${act.number}: ${act.title}` }),
      el(
        'ol',
        {},
        ...run.steps
          .filter((st) => st.node.act === act.number - 1)
          .map((st) => el('li', {}, el('span', { class: 'muted', text: `${st.arc.title} · ` }), st.option.label)),
      ),
      ...walkLine(run, act.number - 1),
    ),
  );

  container.replaceChildren(
    el('p', { class: 'eyebrow', text: `Act ${run.story.acts.length + 1} of ${run.story.acts.length + 1} · The walkaway test` }),
    el('h2', { text: 'You die.' }),
    el('p', { class: 'prompt', text: `${w.death} The city goes on without you, with everything you built and everything you left within reach.` }),

    el(
      'section',
      { class: `successor ${tyrant ? 'tyrant' : w.successor.id}` },
      portrait(`successors/${w.successor.id}`, w.successor.title, 'lg'),
      el('p', { class: 'small muted', text: takes }),
      el('h3', { class: 'successor-title' }, w.successor.title, el('span', { class: 'successor-name', text: ` · ${w.successorName}` })),
      el('p', { class: 'successor-summary', text: w.successor.summary }),
      el('p', { class: 'successor-text', text: w.successorText }),
      ...(debug ? [el('code', { class: 'effects', text: `axes ${AXES.map((a) => `${a} ${signed(w.before[a])}`).join(' · ')} · tools ${w.tools.length}` })] : []),
    ),

    el('h3', { class: 'section-title', text: 'What they inherit' }),
    el(
      'div',
      { class: 'legacy-grid' },
      el('div', {}, el('h4', { class: 'factor-title turned', text: 'Tools left within reach' }), w.tools.length ? legacy(w.tools) : el('p', { class: 'muted small', text: 'None. There is nothing to turn against the city.' })),
      el('div', {}, el('h4', { class: 'factor-title held', text: 'Safeguards that bind them' }), w.safeguards.length ? legacy(w.safeguards) : el('p', { class: 'muted small', text: 'None. Nothing stops them.' })),
    ),

    el('h3', { class: 'section-title', text: `Years later: ${w.catastrophe.title}` }),
    ...[banner(`catastrophes/${w.catastrophe.id}`)].filter((b): b is HTMLElement => b !== null),
    el('p', { class: 'eyebrow catastrophe-eyebrow', text: w.catastrophe.category }),
    el('p', { class: 'prompt', text: w.catastrophe.prompt }),
    ...(w.certain ? [el('p', { class: 'certain-note', text: 'This was not bad luck. You left it unfinished, so it was always coming.' })] : []),
    renderImpactCard(w.impact, debug),

    el('h3', { class: 'section-title', text: 'What became of them' }),
    el(
      'ul',
      { class: 'epilogues' },
      ...w.epilogues.map((e) => el('li', {}, el('strong', { text: e.character.name }), el('span', { class: 'muted', text: `, ${e.character.role}. ` }), e.text)),
    ),

    el('section', { class: `verdict verdict-${w.verdict}` }, el('h3', { text: verdict.title }), el('p', { text: verdict.text })),

    el(
      'div',
      { class: 'tiles' },
      tile('Fragility', String(s.fragility), `revealed · added by ${fragilitySteps} of ${run.steps.length} decisions`, 'reveal'),
      tile('CROPS average', signed(cropsAverage(w.before)), 'when you died, −10 to +10'),
      tile('Prosperity', `${w.before.prosperity} → ${w.after.prosperity}`, 'at your death → after the catastrophe'),
      tile('Stability', `${w.before.stability} → ${w.after.stability}`, 'at your death → after the catastrophe'),
    ),
    el('p', {
      class: 'muted small',
      text:
        lockedSeen === 0
          ? 'No option was ever closed to you during your rule.'
          : `${lockedSeen} option${lockedSeen === 1 ? ' was' : 's were'} impossible during your rule because of what you had built or given away.`,
    }),

    el('h3', { class: 'section-title', text: 'Your decisions' }),
    el('ol', { class: 'path-list by-act' }, ...byAct),
    el('div', { class: 'actions' }, replay, fresh),
  );
}
