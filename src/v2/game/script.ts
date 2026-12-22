/**
 * The dialogue format: plain text compiled to a graph of nodes. See docs/dialogue-format.md.
 *
 *   === b.dace.hub                      a node
 *   DACE: Sir.                          a spoken line (YOU: is the Ruler)
 *   He does not look at her.            narration
 *   TELL 8: His thumb finds the key.    passive check: shown if Tell (+ modifiers) >= 8
 *   SPINE: You are being handled.       a voice that simply speaks
 *   [flag.noor_free] NOOR: ...          any line can carry a condition
 *   @set heard_dace                     a command
 *   [seen.b.noor.board] -> b.dace.more  a conditional jump
 *   * {once} "Who complained?" -> b.dace.who
 *   * {white soapbox 10 dace_bends} Lean on him. -> b.dace.ok | b.dace.no
 *       + 1 [heard_noor] She told you what the board is
 *   * {decide papers-please/release} -> b.pp.release
 *   -> b.dace.hub                       where the node goes when it has no choices
 */
import { parseExpr, type Expr } from './expr';
import { VOICE_BY_LABEL, VOICE_IDS, type VoiceId } from './skills';

export const END = 'END';

export type Op =
  | { t: 'say'; who: string | null; text: string; cond?: Expr }
  | { t: 'voice'; voice: VoiceId; diff: number; onFail: boolean; text: string; cond?: Expr }
  | { t: 'cmd'; name: string; args: string[]; cond?: Expr }
  | { t: 'jump'; to: string; cond: Expr };

export interface Modifier {
  value: number;
  cond?: Expr;
  label: string;
}

export interface Check {
  kind: 'white' | 'red';
  voice: VoiceId;
  target: number;
  id: string;
  mods: Modifier[];
  /** v1 clues recalled for this arc each count +1. */
  arc?: string;
}

export interface Choice {
  text: string;
  cond?: Expr;
  once: boolean;
  to: string;
  /** Where a failed check goes. */
  fail?: string;
  check?: Check;
  decide?: { arc: string; option: string };
  needs?: { name: string; reason: string };
  line: number;
}

export interface Node {
  id: string;
  file: string;
  line: number;
  ops: Op[];
  choices: Choice[];
  /** Target when there are no choices (or none is visible). */
  goto: string | null;
}

export interface Script {
  nodes: Map<string, Node>;
}

export class ScriptError extends Error {}

const SPEAKER = /^([A-Z][A-Z' ]{0,22}?)(?: (\d+))?( fail)?: (.+)$/;
const COND = /^\[([^\]]+)\]\s*/;
const TAG = /^\{([^}]+)\}\s*/;

function voiceId(word: string): VoiceId | null {
  const lower = word.toLowerCase().replace(/[\s_-]/g, '');
  return (VOICE_IDS as readonly string[]).includes(lower) ? (lower as VoiceId) : null;
}

export function compileScript(files: Record<string, string>): Script {
  const nodes = new Map<string, Node>();
  const errors: string[] = [];

  for (const [file, src] of Object.entries(files)) {
    let node: Node | null = null;
    let lastCheck: Check | null = null;
    const lines = src.split(/\r?\n/);
    for (let n = 0; n < lines.length; n++) {
      const raw = lines[n] as string;
      const where = `${file}:${n + 1}`;
      const err = (msg: string): void => void errors.push(`${where}: ${msg}`);
      let line = raw.trim();
      if (!line || line.startsWith('#')) continue;

      if (line.startsWith('===')) {
        const id = line.replace(/^=+\s*/, '').replace(/\s*=+$/, '');
        if (!/^[a-z0-9][\w.\-]*$/.test(id)) err(`bad node id "${id}"`);
        if (nodes.has(id)) err(`duplicate node "${id}"`);
        node = { id, file, line: n + 1, ops: [], choices: [], goto: null };
        nodes.set(id, node);
        lastCheck = null;
        continue;
      }
      if (!node) {
        err('text before the first === node');
        continue;
      }

      try {
        // A modifier under a check choice.
        const mod = /^([+-])\s*(\d+)\s+(.*)$/.exec(line);
        if (mod && lastCheck && /^\s/.test(raw)) {
          let rest = mod[3] as string;
          let cond: Expr | undefined;
          const c = COND.exec(rest);
          if (c) {
            cond = parseExpr(c[1] as string);
            rest = rest.slice(c[0].length);
          }
          lastCheck.mods.push({ value: (mod[1] === '-' ? -1 : 1) * Number(mod[2]), cond, label: rest });
          continue;
        }

        if (line.startsWith('*')) {
          line = line.slice(1).trim();
          const choice: Choice = { text: '', once: false, to: '', line: n + 1 };
          const c = COND.exec(line);
          if (c) {
            choice.cond = parseExpr(c[1] as string);
            line = line.slice(c[0].length);
          }
          let arc: string | undefined;
          for (let t = TAG.exec(line); t; t = TAG.exec(line)) {
            line = line.slice(t[0].length);
            const words = (t[1] as string).trim().split(/\s+/);
            const head = words[0] as string;
            if (head === 'once') choice.once = true;
            else if (head === 'white' || head === 'red') {
              const voice = voiceId(words[1] ?? '');
              const target = Number(words[2]);
              if (!voice || !Number.isFinite(target)) throw new ScriptError(`bad check "{${t[1]}}"`);
              choice.check = { kind: head, voice, target, id: words[3] ?? `${node.id}#${node.choices.length}`, mods: [] };
            } else if (head === 'arc') arc = words[1];
            else if (head === 'decide') {
              const [a, o] = (words[1] ?? '').split('/');
              if (!a || !o) throw new ScriptError(`bad decision "{${t[1]}}"`);
              choice.decide = { arc: a, option: o };
            } else if (head === 'needs') {
              const body = (t[1] as string).slice(5).trim();
              const colon = body.indexOf(':');
              choice.needs = colon < 0 ? { name: body, reason: 'Not yet possible.' } : { name: body.slice(0, colon).trim(), reason: body.slice(colon + 1).trim() };
            } else throw new ScriptError(`unknown tag "{${t[1]}}"`);
          }
          if (choice.check && arc) choice.check.arc = arc;
          const arrow = line.lastIndexOf('->');
          if (arrow < 0) throw new ScriptError('choice without "-> target"');
          choice.text = line.slice(0, arrow).trim();
          const targets = line
            .slice(arrow + 2)
            .split('|')
            .map((s) => s.trim());
          choice.to = targets[0] as string;
          if (choice.check) {
            if (!targets[1]) throw new ScriptError('a check needs "-> success | failure"');
            choice.fail = targets[1];
          } else if (targets.length > 1) throw new ScriptError('only checks have two targets');
          if (!choice.text && !choice.decide) throw new ScriptError('choice without text');
          node.choices.push(choice);
          lastCheck = choice.check ?? null;
          continue;
        }
        lastCheck = null;

        let cond: Expr | undefined;
        const c = COND.exec(line);
        if (c) {
          cond = parseExpr(c[1] as string);
          line = line.slice(c[0].length);
        }

        if (line.startsWith('->')) {
          const to = line.slice(2).trim();
          if (!to) throw new ScriptError('"->" without a target');
          if (cond) node.ops.push({ t: 'jump', to, cond });
          else if (node.goto) throw new ScriptError('second unconditional "->" in one node');
          else node.goto = to;
          continue;
        }
        if (node.goto || node.choices.length) throw new ScriptError('text after the node\'s choices or "->"');

        if (line.startsWith('@')) {
          const [name, ...args] = line.slice(1).trim().split(/\s+/);
          node.ops.push({ t: 'cmd', name: name as string, args, cond });
          continue;
        }

        const s = SPEAKER.exec(line);
        if (s) {
          const label = s[1] as string;
          const voice = VOICE_BY_LABEL.get(label);
          if (voice) node.ops.push({ t: 'voice', voice, diff: s[2] ? Number(s[2]) : 0, onFail: !!s[3], text: s[4] as string, cond });
          else {
            if (s[2] || s[3]) throw new ScriptError(`"${label}" is not a voice, so it cannot have a difficulty`);
            node.ops.push({ t: 'say', who: label.toLowerCase(), text: s[4] as string, cond });
          }
          continue;
        }
        node.ops.push({ t: 'say', who: null, text: line, cond });
      } catch (e) {
        err(e instanceof Error ? e.message : String(e));
      }
    }
  }
  if (errors.length) throw new ScriptError(`Dialogue does not compile:\n${errors.join('\n')}`);
  return { nodes };
}
