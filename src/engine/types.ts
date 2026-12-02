export type Axis = 'cr' | 'os' | 'pr' | 'se';
export type Stat = Axis | 'prosperity' | 'stability' | 'fragility';
export type Effects = Partial<Record<Stat, number>>;

export const AXES: readonly Axis[] = ['cr', 'os', 'pr', 'se'];
export const STATS: readonly Stat[] = [...AXES, 'prosperity', 'stability', 'fragility'];

export const AXIS_NAMES: Record<Axis, string> = {
  cr: 'Censorship resistance',
  os: 'Open source',
  pr: 'Privacy',
  se: 'Security',
};

/**
 * A condition on the current state. Every key present must hold.
 * Flags record institutions and story facts created by earlier choices.
 */
export interface Requirement {
  /** This flag must be set. */
  flag?: string;
  /** This flag must not be set. */
  noFlag?: string;
  /** At least one of these flags must be set. */
  anyFlag?: string[];
  /** None of these flags may be set. */
  noneOf?: string[];
  /** All of these flags must be set. */
  allOf?: string[];
  /** Each listed stat must be >= the value. */
  min?: Effects;
  /** Each listed stat must be <= the value. */
  max?: Effects;
  /** Shown to the player when this requirement fails (required on options). */
  reason?: string;
}

export interface Option {
  id: string;
  /** Short button text. */
  label: string;
  /** One or two sentences on consequences. */
  description: string;
  effects: Effects;
  /** All must hold for the option to be choosable; otherwise it is shown locked. */
  requires?: Requirement[];
  /** Flags this choice creates. */
  setsFlags?: string[];
  /** Flags this choice removes. */
  clearsFlags?: string[];
}

/** One character's situation in one act: a decision the player must make. */
export interface Arc {
  id: string;
  title: string;
  /** Character ids featured in this arc (first = the one presenting it). */
  characters: string[];
  /** The situation, 2–4 sentences. */
  prompt: string;
  /** 2 to 4 options; at least one must have no requirements. */
  options: Option[];
  /** For arc variants: this version is used only when all of these hold. */
  requires?: Requirement[];
}

/**
 * An act groups arcs around one CROPS value. Each slot lists arc variants;
 * the first variant whose requirements hold when the act begins is played.
 */
export interface Act {
  id: string;
  number: number;
  title: string;
  axis: Axis;
  intro: string;
  slots: string[][];
}

export interface StatusLine {
  when?: Requirement;
  text: string;
}

export interface Character {
  id: string;
  name: string;
  role: string;
  bio: string;
  /** First matching line is shown in the cast panel. */
  status: StatusLine[];
}

export type FlagKind = 'tool' | 'safeguard' | 'story';

export interface FlagDef {
  label: string;
  /**
   * "tool": a lever a successor could abuse. "safeguard": a limit on whoever rules.
   * "story": a fact about a character, not shown as an institution.
   */
  kind: FlagKind;
  /** Tools: what the successor does with it. Safeguards: how it binds the successor. */
  legacy?: string;
}

export type FlagDefs = Record<string, FlagDef>;

/**
 * Something about the city that changes how hard a catastrophe hits.
 * Shields (CROPS institutions and values) subtract `strength` from the damage
 * multiplier; amplifiers (tools of control) add it, and may add extra `effects`.
 */
export interface ImpactFactor {
  when: Requirement;
  label: string;
  /** One sentence: what this did during the catastrophe. */
  text: string;
  strength: number;
  effects?: Effects;
}

export interface Impact {
  /** The full blow, before any shield or amplifier. */
  base: Effects;
  shields: ImpactFactor[];
  amplifiers: ImpactFactor[];
}

export interface Catastrophe {
  id: string;
  title: string;
  /** Short category: "War", "Cyberattack"… */
  category: string;
  prompt: string;
  /** It can only strike while these hold (e.g. the anti-human vote needs elections). */
  requires?: Requirement[];
  /** Relative chance among eligible catastrophes (default 1). */
  weight?: number;
  /** When these hold too, it is no longer a chance: this catastrophe strikes (e.g. a rebellion nobody stopped). */
  certainIf?: Requirement[];
  impact: Impact;
}

/** How a catastrophe actually landed on a given city. */
export interface ImpactResult {
  catastropheId: string;
  /** 1 = full blow; lower is better. */
  multiplier: number;
  /** Shields the city had. */
  held: ImpactFactor[];
  /** Shields the city lacked. */
  lacked: ImpactFactor[];
  /** Amplifiers (tools) the city had, which were turned against it. */
  turned: ImpactFactor[];
  fullBlow: Effects;
  /** What the city actually lost: base × multiplier plus amplifier effects. */
  damage: Effects;
}

export type SuccessorId = 'big-brother' | 'ministry-of-truth' | 'vendor-king' | 'strongman' | 'steward' | 'opportunist';

export interface Successor {
  id: SuccessorId;
  title: string;
  /** The CROPS axis whose neglect produces this successor (tyrants only). */
  axis?: Axis;
  summary: string;
  /** Who it is and what they do; first matching entry wins (last should have no `when`). */
  people: Array<{ when?: Requirement; name: string; text: string }>;
}

export interface Epilogue {
  character: string;
  /** Only under these successors. */
  successor?: SuccessorId[];
  when?: Requirement;
  text: string;
}

export type Stats = Record<Stat, number>;

/** Stats plus the sorted list of flags currently set. */
export type GameState = Stats & { flags: readonly string[] };

export interface TreeNode {
  /** Path-based id, e.g. "root/1/0" (option indices from the root). */
  id: string;
  arcId: string;
  /** Number of decisions made before this one. */
  depth: number;
  /** Index into story.acts. */
  act: number;
  /** The arcs this act resolved to when it began (all previewable). */
  actArcs: readonly string[];
  /** Position of this arc within actArcs. */
  slot: number;
  /** State when this node is reached, before its choice. Decides which options are open. */
  state: GameState;
  /** optionId -> next node, created lazily. */
  children: Map<string, TreeNode>;
  chosenOptionId?: string;
  parent: TreeNode | null;
}
