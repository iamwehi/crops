/**
 * The dialogue linter. Everything it reports is something that would otherwise be found by a
 * player: a choice that goes nowhere, a conversation with no way out, a decision v1 offers
 * that v2 forgot, a check that cannot be won, a person standing on an anchor that does not exist.
 */
import type { Story } from '../../engine/story';
import { CAST } from '../content/cast';
import type { PlateData } from '../content/plates';
import { LOCATIONS, LOC_IDS, RESIDENTS, STAGING, WALK_PLACES, WALK_SEEN, homeOf, type LocId } from '../content/stage';
import { DOCTRINES } from './doctrines';
import { exprNames, type Expr } from './expr';
import { SCAFFOLD_FILE } from './scaffold';
import { END, type Check, type Node, type Script } from './script';
import { ATTRS, ATTR_MIN, VOICE_IDS } from './skills';
import { AFTERMATH, EVERY_OVERLAY, OVERLAYS } from './world';

export interface LintReport {
  errors: string[];
  warnings: string[];
  /** Generated nodes nobody has written over yet. */
  scaffold: string[];
  /** v1 options that somebody has to agree to: each is behind a check proven winnable by anyone. */
  consent: string[];
  nodes: number;
  authored: number;
}

const COMMANDS = new Set(['set', 'unset', 'add', 'time', 'xp', 'task', 'done', 'item', 'doctrine', 'card', 'go', 'home', 'light', 'v1', 'look', 'cracks', 'years', 'portrait', 'face', 'fade']);
const V1_TEXTS = new Set(['prompt', 'act', 'clues', 'result', 'status', 'walkintro', 'reports', 'scene', 'death', 'successor', 'legacy', 'catastrophe', 'impact', 'held', 'turned', 'lacked', 'epilogue', 'verdict', 'numbers']);
const BARE_NAMES = new Set(['day', 'act', 'night', 'hour']);
/** The four words the game is about. No voice says them: the player is not told what is being measured. */
const NAMED_VALUES = /\b(censorship resistance|open[- ]source|privacy|fragility)\b/i;

/**
 * How to walk the graph. `allow`: which checks may be assumed won ('all', none, or one in
 * particular). `zero`: variables assumed never set; an edge whose condition cannot hold
 * without them is not taken. Everything else about a condition is unknown, so it is taken.
 */
interface Walk {
  allow?: 'all' | Check;
  zero?: ReadonlySet<string>;
}

/** Three-valued: 1 or 0 when certain, null when it depends on something not assumed. */
function tri(e: Expr, zero: ReadonlySet<string>): number | null {
  switch (e.k) {
    case 'num':
      return e.v;
    case 'name':
      return zero.has(e.v) ? 0 : null;
    case 'not': {
      const a = tri(e.a, zero);
      return a === null ? null : a ? 0 : 1;
    }
    case 'bin': {
      const a = tri(e.a, zero);
      const b = tri(e.b, zero);
      if (e.op === '&') return a === 0 || b === 0 ? 0 : a === null || b === null ? null : 1;
      if (e.op === '|') return (a !== null && a !== 0) || (b !== null && b !== 0) ? 1 : a === null || b === null ? null : 0;
      return null;
    }
  }
}

function successors(n: Node, walk: Walk): string[] {
  const live = (e?: Expr): boolean => !walk.zero || !e || tri(e, walk.zero) !== 0;
  const out: string[] = [];
  for (const op of n.ops) if (op.t === 'jump' && live(op.cond)) out.push(op.to);
  for (const c of n.choices) {
    if (!live(c.cond) || (c.needs && walk.zero?.has(c.needs.name))) continue;
    if (!c.check || walk.allow === 'all' || walk.allow === c.check) out.push(c.to);
    if (c.fail) out.push(c.fail);
  }
  if (n.goto) out.push(n.goto);
  return out;
}

function reach(script: Script, from: string[], how: boolean | Walk = true): Set<string> {
  const walk: Walk = typeof how === 'boolean' ? (how ? { allow: 'all' } : {}) : how;
  const seen = new Set<string>();
  const stack = from.filter((id) => script.nodes.has(id));
  for (const id of stack) seen.add(id);
  while (stack.length) {
    const n = script.nodes.get(stack.pop() as string) as Node;
    for (const s of successors(n, walk))
      if (s !== END && script.nodes.has(s) && !seen.has(s)) {
        seen.add(s);
        stack.push(s);
      }
  }
  return seen;
}

/**
 * Variables that are only ever set where a check has just been won: what they guard is
 * "by consent", wherever in the conversation the guarded choice happens to stand.
 */
function wonVariables(script: Script): Map<string, Set<string>> {
  const targets = new Set<string>();
  for (const n of script.nodes.values()) for (const c of n.choices) if (c.check) targets.add(c.to);
  const setters = new Map<string, string[]>();
  for (const n of script.nodes.values()) for (const op of n.ops) if (op.t === 'cmd' && op.name === 'set' && op.args[0]) setters.set(op.args[0], [...(setters.get(op.args[0]) ?? []), n.id]);
  const out = new Map<string, Set<string>>();
  for (const [name, nodes] of setters) if (nodes.every((id) => targets.has(id))) for (const id of nodes) out.set(id, (out.get(id) ?? new Set()).add(name));
  return out;
}

/** Every node a conversation can start at. */
export function entryNodes(story: Story, script: Script): string[] {
  const out = new Set<string>();
  for (const arc of story.arcs) {
    out.add(`day.${arc.id}.brief`);
    out.add(`arc.${arc.id}.scene`);
  }
  for (const st of STAGING) for (const c of st.cast) if (c.who !== st.presenter) out.add(c.node && script.nodes.has(c.node) ? c.node : `amb.${c.who}`);
  for (const who of RESIDENTS) out.add(`amb.${who}`);
  for (const w of story.walks) {
    out.add(`walk.${w.id}.desk`);
    for (const p of w.places) out.add(`walk.${w.id}.${p.id}`);
  }
  for (const o of OVERLAYS) if (!o.late) out.add(`ov.${o.id}`);
  for (const loc of LOC_IDS) for (const h of LOCATIONS[loc].hotspots) out.add(h.node);
  out.add('walkaway.start');
  return [...out];
}

/** `props`: the names of the prop images that exist, when the caller can list them. */
export function lint(story: Story, script: Script, plates: Record<LocId, PlateData>, props?: string[]): LintReport {
  const errors: string[] = [];
  const warnings: string[] = [];
  const at = (n: Node, line?: number): string => `${n.file}:${line ?? n.line} (${n.id})`;

  // ---- what exists
  const vars = new Set<string>();
  const items = new Set<string>();
  const tasks = new Set<string>();
  const checkIds = new Map<string, Node>();
  for (const n of script.nodes.values()) {
    for (const op of n.ops) {
      if (op.t !== 'cmd') continue;
      if (op.name === 'set' || op.name === 'add') vars.add(op.args[0] ?? '');
      if (op.name === 'item') items.add(op.args[0] ?? '');
      if (op.name === 'task') tasks.add(op.args[0] ?? '');
      if (op.name === 'light') vars.add('light.hour');
    }
    for (const c of n.choices)
      if (c.check) {
        const other = checkIds.get(c.check.id);
        if (other && other !== n) errors.push(`${at(n, c.line)}: check id "${c.check.id}" is also used in ${other.id}`);
        checkIds.set(c.check.id, n);
      }
  }
  const flags = new Set(Object.keys(story.flags));
  const arcs = new Map(story.arcs.map((a) => [a.id, a]));
  const places = new Set(story.walks.flatMap((w) => w.places.flatMap((p) => [p.id, `${w.id}/${p.id}`])));
  const walks = new Set(story.walks.map((w) => w.id));
  const doctrines = new Set(DOCTRINES.map((d) => d.id));
  const stats = new Set(['prosperity', 'stability', 'fragility', 'cr', 'os', 'pr', 'se']);

  const checkName = (n: Node, line: number, name: string): void => {
    const dot = name.indexOf('.');
    const head = dot < 0 ? name : name.slice(0, dot);
    const rest = dot < 0 ? '' : name.slice(dot + 1);
    const bad = (what: string): void => void errors.push(`${at(n, line)}: condition names ${what} "${rest}", which does not exist`);
    switch (head) {
      case 'flag':
        if (!flags.has(rest)) bad('the v1 flag');
        return;
      case 'opt':
      case 'locked': {
        const [a, o] = rest.split('/');
        if (!arcs.get(a ?? '')?.options.some((x) => x.id === o)) bad('the v1 option');
        return;
      }
      case 'arc':
      case 'done':
      case 'clues':
        if (!arcs.has(rest)) bad('the v1 dilemma');
        return;
      case 'walk':
        if (!walks.has(rest)) bad('the v1 walk');
        return;
      case 'visited':
        if (!places.has(rest)) bad('the v1 place');
        return;
      case 'seen':
        if (!script.nodes.has(rest)) bad('the node');
        return;
      case 'voice':
        if (!(VOICE_IDS as readonly string[]).includes(rest)) bad('the voice');
        return;
      case 'attr':
        if (!(ATTRS as readonly string[]).includes(rest)) bad('the attribute');
        return;
      case 'doctrine':
        if (!doctrines.has(rest)) bad('the doctrine');
        return;
      case 'stat':
        if (!stats.has(rest)) bad('the v1 number');
        return;
      case 'has':
        if (!items.has(rest)) bad('the item');
        return;
      case 'cat':
        if (!story.catastrophes.some((c) => c.id === rest)) bad('the v1 catastrophe');
        return;
      case 'successor':
        if (!CAST[rest]) bad('the person');
        return;
    }
    if (BARE_NAMES.has(name)) return;
    if (!vars.has(name)) errors.push(`${at(n, line)}: condition reads "${name}", which nothing ever sets`);
  };
  const checkExpr = (n: Node, line: number, e: Expr | undefined): void => {
    if (e) for (const name of exprNames(e)) checkName(n, line, name);
  };
  const target = (n: Node, line: number, id: string | undefined | null): void => {
    if (id && id !== END && !script.nodes.has(id)) errors.push(`${at(n, line)}: goes to "${id}", which does not exist`);
  };

  // ---- every node on its own
  for (const n of script.nodes.values()) {
    for (const op of n.ops) {
      checkExpr(n, n.line, op.cond);
      if (op.t === 'jump') target(n, n.line, op.to);
      if (op.t === 'say') {
        if (op.who && !CAST[op.who]) errors.push(`${at(n)}: unknown speaker "${op.who}"`);
        if (!op.text.trim()) errors.push(`${at(n)}: an empty line`);
      }
      if (op.t === 'voice' && NAMED_VALUES.test(op.text)) warnings.push(`${at(n)}: a voice names one of the four values: "${op.text.slice(0, 60)}…"`);
      if (op.t !== 'cmd') continue;
      const a0 = op.args[0] ?? '';
      if (!COMMANDS.has(op.name)) errors.push(`${at(n)}: unknown command "@${op.name}"`);
      if (op.name === 'v1' && !V1_TEXTS.has(a0)) errors.push(`${at(n)}: unknown "@v1 ${a0}"`);
      if (op.name === 'v1' && (a0 === 'status' || a0 === 'epilogue') && !story.characters.some((c) => c.id === op.args[1])) errors.push(`${at(n)}: "@v1 ${a0}" needs one of v1's six, not "${op.args[1]}"`);
      if (op.name === 'doctrine' && !doctrines.has(a0)) errors.push(`${at(n)}: unknown doctrine "${a0}"`);
      if (op.name === 'done' && !tasks.has(a0) && !arcs.has(a0.replace(/^arc\./, ''))) errors.push(`${at(n)}: "@done ${a0}" closes a task that is never opened`);
      if (op.name === 'go') {
        const plate = plates[a0 as LocId];
        if (!plate) errors.push(`${at(n)}: "@go ${a0}" is not a location`);
        else if (!plate.anchors[op.args[1] ?? 'entry']) errors.push(`${at(n)}: "@go ${a0} ${op.args[1]}" names an anchor the plate does not have`);
      }
      if (op.name === 'home') {
        const plate = plates[op.args[1] as LocId];
        if (!RESIDENTS.includes(a0)) errors.push(`${at(n)}: "@home ${a0}" is nobody with a home`);
        if (!plate) errors.push(`${at(n)}: "@home ${a0} ${op.args[1]}" needs a location to fall back on`);
        else if (!plate.anchors[op.args[2] ?? 'entry']) errors.push(`${at(n)}: "@home ${a0} ${op.args[1]} ${op.args[2]}" names an anchor the plate does not have`);
      }
      if ((op.name === 'time' || op.name === 'xp' || op.name === 'light') && !Number.isFinite(Number(a0))) errors.push(`${at(n)}: "@${op.name}" needs a number`);
    }
    for (const c of n.choices) {
      checkExpr(n, c.line, c.cond);
      target(n, c.line, c.to);
      target(n, c.line, c.fail);
      if (c.check && !c.fail) errors.push(`${at(n, c.line)}: a check with nowhere to go when it fails`);
      if (!c.check && c.fail) errors.push(`${at(n, c.line)}: a failure target without a check`);
      if (!c.decide && !c.text.trim()) errors.push(`${at(n, c.line)}: a choice with no text`);
      if (c.needs && !vars.has(c.needs.name) && !c.needs.name.includes('.')) errors.push(`${at(n, c.line)}: needs "${c.needs.name}", which nothing ever sets`);
      for (const m of c.check?.mods ?? []) checkExpr(n, c.line, m.cond);
      if (c.check?.arc && !arcs.has(c.check.arc)) errors.push(`${at(n, c.line)}: check counts clues for "${c.check.arc}", which is not a v1 dilemma`);
      if (c.decide) {
        const arc = arcs.get(c.decide.arc);
        if (!arc?.options.some((o) => o.id === c.decide?.option)) errors.push(`${at(n, c.line)}: decides "${c.decide.arc}/${c.decide.option}", which v1 does not have`);
        if (c.check) errors.push(`${at(n, c.line)}: a decision cannot itself be a check; put the check on the way to it`);
      }
    }
    target(n, n.line, n.goto);
    if (!n.choices.length && !n.goto) warnings.push(`${at(n)}: ends without "-> END"`);
    // When every choice can be hidden and there is no fall-through, the conversation ends silently mid-scene.
    const steady = n.choices.filter((c) => !c.once && !c.check && !c.decide);
    const paired = steady.some((x) => steady.some((y) => x.cond && y.cond && JSON.stringify(y.cond) === JSON.stringify({ k: 'not', a: x.cond })));
    if (n.choices.length && !n.goto && !paired && n.choices.every((c) => c.cond || c.once || c.check || c.decide)) warnings.push(`${at(n)}: every choice can disappear and there is no fall-through; the conversation would just stop`);
  }

  // ---- ways out
  const entries = entryNodes(story, script);
  for (const id of entries) if (!script.nodes.has(id)) errors.push(`missing node "${id}"`);
  const live = reach(script, entries);
  const canEnd = new Set<string>();
  // Backwards from nodes that can end, ignoring conditions: a necessary test, not a sufficient one (the auto-player does the rest).
  const preds = new Map<string, string[]>();
  for (const n of script.nodes.values()) {
    const succ = successors(n, { allow: 'all' });
    if (succ.includes(END) || (!n.goto && !n.choices.length)) canEnd.add(n.id);
    for (const s of succ) if (s !== END) preds.set(s, [...(preds.get(s) ?? []), n.id]);
  }
  const stack = [...canEnd];
  while (stack.length) for (const p of preds.get(stack.pop() as string) ?? []) if (!canEnd.has(p)) (canEnd.add(p), stack.push(p));
  for (const id of live) if (!canEnd.has(id)) errors.push(`${at(script.nodes.get(id) as Node)}: no way out of this conversation`);
  for (const n of script.nodes.values()) if (n.file !== SCAFFOLD_FILE && !live.has(n.id)) warnings.push(`${at(n)}: nothing leads here`);

  // ---- v1's decisions
  const wonAt = wonVariables(script);
  const wonAll = new Set([...wonAt.values()].flatMap((v) => [...v]));
  const consent: string[] = [];
  for (const arc of story.arcs) {
    const scene = `arc.${arc.id}.scene`;
    const all = reach(script, [scene]);
    const byRight = reach(script, [scene], { zero: wonAll });
    // A node offers an option when one of its choices signs it and that choice is not itself closed under `zero`.
    const offered = (set: Set<string>, option: string, zero?: ReadonlySet<string>): Node[] =>
      [...set]
        .map((id) => script.nodes.get(id) as Node)
        .filter((n) => n.choices.some((c) => c.decide?.arc === arc.id && c.decide.option === option && !(zero && ((c.cond && tri(c.cond, zero) === 0) || (c.needs && zero.has(c.needs.name))))));
    let rights = 0;
    for (const o of arc.options) {
      if (!offered(all, o.id).length) {
        errors.push(`"${arc.id}/${o.id}" cannot be decided: nothing reachable from ${scene} offers it`);
        continue;
      }
      if (offered(byRight, o.id, wonAll).length) {
        rights++;
        continue;
      }
      // By consent: some one check, once won, must open the option, and that check must be winnable by anyone.
      const problems: string[] = [];
      let open = false;
      let gates = 0;
      for (const id of byRight)
        for (const c of (script.nodes.get(id) as Node).choices) {
          if (!c.check) continue;
          const mine = wonAt.get(c.to) ?? new Set<string>();
          const zero = new Set([...wonAll].filter((v) => !mine.has(v)));
          if (!offered(reach(script, [scene], { allow: c.check, zero }), o.id, zero).length) continue;
          gates++;
          const check = c.check;
          const where = `${at(script.nodes.get(id) as Node)}: check "${check.id}" stands before ${arc.id}/${o.id}`;
          const mine2: string[] = [];
          if (check.kind !== 'white') mine2.push(`${where} and is red: one failure would close a v1 option`);
          const plus = check.mods.filter((m) => m.value > 0);
          const best = ATTR_MIN + plus.reduce((s, m) => s + m.value, 0) + (check.arc ? 1 : 0);
          if (plus.length < 3) mine2.push(`${where} and has ${plus.length} findable modifiers; a consent check needs at least three`);
          // 3 is the lowest roll that is not a double one.
          if (best + 3 < check.target) mine2.push(`${where} and cannot be made certain: ${best} + 3 < ${check.target}`);
          if (mine2.length) problems.push(...mine2);
          else open = true;
        }
      if (!gates) errors.push(`"${arc.id}/${o.id}" is behind a check the linter cannot find`);
      else if (!open) errors.push(...problems);
      else consent.push(`${arc.id}/${o.id}`);
    }
    if (!rights) errors.push(`"${arc.id}": no option can simply be ordered; v1 never leaves the Ruler without one`);
    if (!script.nodes.has(`day.${arc.id}.brief`)) errors.push(`"${arc.id}" has no briefing`);
  }

  // ---- staging against the plates
  const anchor = (what: string, loc: LocId, name: string): void => {
    if (!plates[loc]?.anchors[name]) errors.push(`${what}: plate ${loc} has no anchor "${name}"`);
  };
  for (const st of STAGING) {
    if (!arcs.has(st.arc)) errors.push(`staging for "${st.arc}", which is not a v1 dilemma`);
    if (!st.cast.some((c) => c.who === st.presenter && (c.loc ?? st.loc) === st.loc)) errors.push(`${st.arc}: the presenter ${st.presenter} is not staged at ${st.loc}`);
    for (const c of st.cast) {
      anchor(`${st.arc}: ${c.who}`, c.loc ?? st.loc, c.anchor);
      if (!CAST[c.who]) errors.push(`${st.arc}: unknown person "${c.who}"`);
      if (c.node && !script.nodes.has(c.node)) warnings.push(`${st.arc}: ${c.who} has no conversation "${c.node}" yet (falls back to amb.${c.who})`);
    }
  }
  for (const arc of story.arcs) if (!STAGING.some((s) => s.arc === arc.id)) errors.push(`"${arc.id}" is not staged anywhere`);
  for (const [place, where] of Object.entries(WALK_PLACES)) anchor(`walk place ${place}`, where.loc, where.anchor);
  for (const w of story.walks) for (const p of w.places) if (!WALK_PLACES[p.id]) errors.push(`v1 walk place "${p.id}" is on no plate`);
  for (const w of story.walks) for (const p of w.places) if (!WALK_SEEN[w.id]?.[p.id]) errors.push(`WALK_SEEN: ${w.id}/${p.id} is not staged`);
  for (const [walkId, places] of Object.entries(WALK_SEEN)) {
    const walk = story.walks.find((w) => w.id === walkId);
    if (!walk) errors.push(`WALK_SEEN: v1 has no walk "${walkId}"`);
    for (const [placeId, scenes] of Object.entries(places)) {
      const place = walk?.places.find((p) => p.id === placeId);
      const where = WALK_PLACES[placeId];
      if (!place || !where) {
        errors.push(`WALK_SEEN: ${walkId} has no place "${placeId}"`);
        continue;
      }
      if (scenes.length !== place.scenes.length) errors.push(`WALK_SEEN: ${walkId}/${placeId} lists ${scenes.length} scenes, v1 has ${place.scenes.length}`);
      for (const scene of scenes) {
        const at = scene.at ?? where;
        if (scene.at) anchor(`WALK_SEEN ${walkId}/${placeId}`, at.loc, at.anchor);
        if (scene.lit && !plates[at.loc]?.windows?.[scene.lit]) errors.push(`WALK_SEEN: ${walkId}/${placeId}: plate ${at.loc} has no window "${scene.lit}"`);
        if (scene.inside && !scene.lit) errors.push(`WALK_SEEN: ${walkId}/${placeId}: the Ruler goes in, and nothing is lit to show where`);
        for (const [who, a] of scene.cast ?? []) {
          if (!CAST[who]) errors.push(`WALK_SEEN: ${walkId}/${placeId}: unknown person "${who}"`);
          anchor(`WALK_SEEN ${walkId}/${placeId}: ${who}`, at.loc, a);
        }
      }
    }
  }
  const allFlags = [...flags];
  for (const who of RESIDENTS)
    for (let act = 0; act <= story.acts.length; act++)
      for (const f of [null, ...allFlags]) {
        const home = homeOf(who, new Set(f ? [f] : []), act);
        if (home && !plates[home.loc]?.anchors[home.anchor]) errors.push(`home of ${who}: plate ${home.loc} has no anchor "${home.anchor}"`);
      }
  for (const loc of LOC_IDS) {
    const plate = plates[loc];
    if (!plate) {
      errors.push(`plate ${loc} has no annotations`);
      continue;
    }
    if (!plate.anchors.entry) errors.push(`plate ${loc} has no "entry" anchor`);
    for (const h of LOCATIONS[loc].hotspots) if (!plate.hotspots[h.id]) errors.push(`plate ${loc} has no hotspot "${h.id}"`);
    for (const id of Object.keys(plate.props)) if (!EVERY_OVERLAY.some((o) => o.id === id)) errors.push(`plate ${loc} places props for "${id}", which is not an overlay`);
    // An overlay with nothing placed cannot be seen or looked at there.
    for (const o of [...OVERLAYS, ...AFTERMATH]) if (o.locs.includes(loc) && !plate.props[o.id]?.length) errors.push(`plate ${loc} shows nothing for the overlay "${o.id}"`);
    if (props) for (const [id, list] of Object.entries(plate.props)) for (const pl of list) if (pl.prop && !props.includes(pl.prop)) errors.push(`plate ${loc}, overlay "${id}": no prop image "${pl.prop}"`);
  }

  const generated = [...script.nodes.values()].filter((n) => n.file === SCAFFOLD_FILE);
  return { errors: [...new Set(errors)], warnings: [...new Set(warnings)], scaffold: generated.map((n) => n.id), consent, nodes: script.nodes.size, authored: script.nodes.size - generated.length };
}
