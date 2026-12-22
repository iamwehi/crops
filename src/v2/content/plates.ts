/** Plate annotations: where the Ruler can walk, where people stand, what hides what. Edited with annotate.html. */
import type { Link, Pt } from '../game/path';
import { STAND_INS } from './cast';
import type { LocId } from './stage';

export interface Anchor {
  /** Where a person stands (their feet), in plate pixels. */
  at: Pt;
  /** Where the Ruler stands to talk to them. Defaults to a step in front. */
  stand?: Pt;
}

export interface HotspotShape {
  at: Pt;
  r: number;
  stand?: Pt;
}

export interface Occluder {
  /** The part of the plate that is redrawn in front of anyone standing behind `base`. */
  poly: Pt[];
  /** The y of the object's foot: figures above it are hidden by it. */
  base: number;
  /** For bars and railings: only paint brighter than this (0–1) is redrawn; the dark between stays open. Negative: iron bars, keyed by their grey. */
  key?: number;
}

export interface Light {
  at: Pt;
  r: number;
  kind: 'lamp' | 'window';
  color?: string;
}

/**
 * One thing an overlay puts on a plate: a cut-out prop standing at `at`, a piece of the plate
 * repainted (`patch`), a little colour laid over it (`paint`), or nothing but the place to look
 * (`at` alone).
 */
export interface PropPlacement {
  prop?: string;
  /** Where the prop's foot is; for paint, where the look-at mark goes. */
  at: Pt;
  /** Where the Ruler stands to look at it, when the open paving nearest to it is not the place. */
  stand?: Pt;
  scale?: number;
  flip?: boolean;
  /** Painted on a wall or the ground: never hides a figure. */
  flat?: boolean;
  /**
   * A piece of the plate repainted (tools/patches.py): drawn pixel for pixel where it was cut,
   * `at` being the middle of its bottom edge. Never scaled, never hides a figure.
   */
  patch?: boolean;
  /** Polygons filled with `color` at `alpha`, for small things only: a pale rectangle, an iron bracket, torn paper. */
  paint?: Pt[][];
  color?: string;
  alpha?: number;
  /** For paint or a patch on something that is itself an occluder: the y it is drawn at, as if it stood there. */
  over?: number;
}

export interface PlateData {
  id: LocId;
  size: [number, number];
  /** Height of a standing adult in plate pixels. */
  figure: number;
  /**
   * For a plate painted with perspective: an adult's height at a near point and at a far one.
   * Between and beyond them it runs in a straight line (see `figureAt`); without it, `figure` holds everywhere.
   */
  depth?: { near: [x: number, y: number, figure: number]; far: [x: number, y: number, figure: number] };
  /**
   * Where the painting's own shadows fall, read off a lamp post: for each unit of a post's
   * height, how far its shadow runs sideways (+ is right) and how far up the plate. People's
   * shadows are laid the same way, so they belong to the same afternoon as the paving.
   */
  sun?: [lean: number, rise: number];
  walk: Pt[][];
  holes?: Pt[][];
  links?: Link[];
  anchors: Record<string, Anchor>;
  hotspots: Record<string, HotspotShape>;
  occluders: Occluder[];
  lights: Light[];
  /** Windows and doors that an evening scene indoors can light (see WALK_SEEN). */
  windows?: Record<string, { at: Pt; r?: number; color?: string }>;
  /** Overlay id → the props drawn for it on this plate. */
  props: Record<string, PropPlacement[]>;
}

/** Height of a standing adult whose feet are at `p`. */
export function figureAt(d: Pick<PlateData, 'figure' | 'depth'>, p: Pt): number {
  if (!d.depth) return d.figure;
  const [nx, ny, nf] = d.depth.near;
  const [fx, fy, ff] = d.depth.far;
  const vx = fx - nx;
  const vy = fy - ny;
  const t = Math.max(-0.15, Math.min(1.15, ((p[0] - nx) * vx + (p[1] - ny) * vy) / (vx * vx + vy * vy)));
  return nf + (ff - nf) * t;
}

const data = import.meta.glob('./plates/*.json', { import: 'default' }) as Record<string, () => Promise<PlateData>>;
const images = import.meta.glob('../assets/plates/*.webp', { query: '?url', import: 'default' }) as Record<string, () => Promise<string>>;

export async function loadPlate(id: LocId): Promise<{ data: PlateData; url: string }> {
  const d = data[`./plates/${id}.json`];
  const u = images[`../assets/plates/${id}.webp`];
  if (!d || !u) throw new Error(`No plate "${id}"`);
  return { data: await d(), url: await u() };
}

const figures = import.meta.glob('../../assets/figures/*.webp', { query: '?url', import: 'default' }) as Record<string, () => Promise<string>>;
const portraits = import.meta.glob('../../assets/characters/*.webp', { query: '?url', import: 'default' }) as Record<string, () => Promise<string>>;
const props = import.meta.glob('../assets/props/*.webp', { query: '?url', import: 'default' }) as Record<string, () => Promise<string>>;

export function figureUrl(id: string): Promise<string> | null {
  return figures[`../../assets/figures/${id}.webp`]?.() ?? (STAND_INS[id] ? propUrl(STAND_INS[id] as string) : null);
}
export function portraitUrl(id: string): Promise<string> | null {
  return portraits[`../../assets/characters/${id}.webp`]?.() ?? null;
}
export function propUrl(id: string): Promise<string> | null {
  return props[`../assets/props/${id}.webp`]?.() ?? null;
}
