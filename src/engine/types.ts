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
  /**
   * The arc is dropped from the act if all of these hold after an earlier
   * decision in the same act (variants are fixed when the act begins, so they
   * cannot react to that). E.g. nobody asks for Noor's bank account while she
   * is in a cell.
   */
  skipIf?: Requirement[];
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
  people: Array<{
    when?: Requirement;
    name: string;
    text: string;
    /** Story flags that hold once this person rules (e.g. Brandt in the chair cannot rebel against it). */
    setsFlags?: string[];
  }>;
}

export interface Epilogue {
  character: string;
  /** Only under these successors. */
  successor?: SuccessorId[];
  when?: Requirement;
  text: string;
}

// ---------------------------------------------------------------------------
// Evening walks: between acts, the ruler visits a few places unannounced.
// ---------------------------------------------------------------------------

/** Something the ruler learned, shown again when a later arc comes up. */
export interface Clue {
  /** Arc ids where it is recalled (variants of one slot can share a clue). */
  arcs: string[];
  text: string;
}

/** What happens at a place. The first scene whose `when` holds plays. */
export interface Scene {
  when?: Requirement;
  text: string;
  /** Story flags the visit sets (trust earned, things learned). Never stats. */
  setsFlags?: string[];
  clue?: Clue;
}

export interface Place {
  /** Unique within the walk; never "home". */
  id: string;
  name: string;
  /** Who you find there. */
  characters: string[];
  /** Position of the hotspot on the city painting, as fractions [x, y] of its width and height. */
  at: [number, number];
  /** The last scene must have no `when`, so a visit always plays something. */
  scenes: Scene[];
}

/**
 * A report that reaches the ruler's desk without a walk, because a tool of
 * control collected it. It gives facts without context, and costs trust.
 */
export interface Report {
  when: Requirement;
  /** Who sent it, e.g. "Sergeant Dace's file on Teo". */
  from: string;
  text: string;
  clue?: Clue;
}

export interface Walk {
  id: string;
  /** The act this walk follows. Never the last act: the walkaway test follows that one. */
  after: string;
  title: string;
  intro: string;
  /** How many places can be visited before the ruler has to go home. */
  visits: number;
  places: Place[];
  reports?: Report[];
}

/** Where a walk node is: which walk, and the places already visited, in order. */
export interface WalkPosition {
  id: string;
  visited: readonly string[];
}

/** The choice id that ends a walk. */
export const HOME = 'home';

export type Stats = Record<Stat, number>;

/** Stats plus the sorted list of flags currently set. */
export type GameState = Stats & { flags: readonly string[] };

export interface TreeNode {
  /** Path-based id, e.g. "root/1/0" (option indices from the root; "w2" a walk visit, "h" going home). */
  id: string;
  /** The arc decided here. Empty for walk nodes. */
  arcId: string;
  /** Set on walk nodes: the player picks a place to visit, or goes home. */
  walk: WalkPosition | null;
  /** Number of decisions made before this one. */
  depth: number;
  /** Index into story.acts. */
  act: number;
  /** The arcs this act resolved to when it began (all previewable). */
  actArcs: readonly string[];
  /** Position of this arc within actArcs (actArcs.length on walk nodes: the act is over). */
  slot: number;
  /** State when this node is reached, before its choice. Decides which options are open. */
  state: GameState;
  /** optionId -> next node, created lazily. */
  children: Map<string, TreeNode>;
  chosenOptionId?: string;
  parent: TreeNode | null;
}
