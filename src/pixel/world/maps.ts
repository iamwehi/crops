/**
 * The five places of the city as tile maps. Pure data: no canvas here, so the tests can walk them.
 * Anchor and hotspot names are the ones the story already uses (src/v2/content/stage.ts).
 * Coordinates are in tiles; a point at (x, y) is where someone's feet are.
 */
import type { LocId } from '../../v2/content/stage';
import { DECOR, TREES, footprint, planned } from './decor';

export const TILE = 16;
export const MW = 44;
export const MH = 26;

export type Ground = 'cobble' | 'pave' | 'grass' | 'plank' | 'water' | 'rail' | 'terrace' | 'stair' | 'dirt' | 'soil';
export type BuildStyle = 'marble' | 'brick' | 'plaster' | 'glass' | 'fort' | 'wood';
export interface Pt { x: number; y: number }
export interface Building { x: number; y: number; w: number; h: number; style: BuildStyle; doors: number[]; /** A landmark with its own drawing (art/houses.ts); without one it is a row of houses. */ role?: string; /** Pixels it stands above its own footprint. */ up: number }
export type ObjKind =
  | 'desk' | 'fountain' | 'column' | 'notice' | 'mast' | 'lamp' | 'tree' | 'stall-bread' | 'stall-fish' | 'stall-veg' | 'scales' | 'antenna'
  | 'counter' | 'grating' | 'crates' | 'signal' | 'bars' | 'well' | 'sign' | 'laundry' | 'bench';
export interface Obj { kind: ObjKind; x: number; y: number; w: number; h: number; solid: boolean }

export interface TileMap {
  id: LocId;
  ground: Ground[];
  solid: Uint8Array;
  /** Height of the ground in pixels, by tile. Only what is seen depends on it: walking and fighting are flat. */
  height: Uint8Array;
  /** Low walls: the edge of a raised floor. */
  walls: Pt[];
  buildings: Building[];
  objects: Obj[];
  anchors: Record<string, Pt>;
  spots: Record<string, Pt>;
  /** Windows and doors that light up on an evening visit. */
  lit: Record<string, Pt>;
  /** Where the big lamp stands at night. */
  lamp: Pt;
  /** Free places against a wall, for what the Ruler's decrees put in the street. */
  sights: Pt[];
}

const SIZE: Partial<Record<ObjKind, [number, number]>> = {
  desk: [3, 1], fountain: [4, 2], 'stall-bread': [3, 1], 'stall-fish': [3, 1], 'stall-veg': [3, 1], counter: [4, 1], crates: [2, 1], well: [2, 1], signal: [1, 1], bench: [2, 1], laundry: [3, 1],
};
const FLAT = new Set<ObjKind>(['grating', 'laundry']);
const FIXED = new Set<Ground>(['water', 'rail', 'stair']);

class Builder {
  ground: Ground[];
  solid = new Uint8Array(MW * MH);
  height = new Uint8Array(MW * MH);
  walls: Pt[] = [];
  buildings: Building[] = [];
  objects: Obj[] = [];
  constructor(base: Ground) {
    this.ground = new Array<Ground>(MW * MH).fill(base);
  }
  private each(x: number, y: number, w: number, h: number, f: (i: number, x: number, y: number) => void): void {
    for (let j = Math.max(0, y); j < Math.min(MH, y + h); j++) for (let i = Math.max(0, x); i < Math.min(MW, x + w); i++) f(j * MW + i, i, j);
  }
  floor(g: Ground, x: number, y: number, w: number, h: number): this {
    this.each(x, y, w, h, (i) => {
      this.ground[i] = g;
      this.solid[i] = g === 'water' ? 1 : 0;
    });
    return this;
  }
  build(style: BuildStyle, x: number, y: number, w: number, h: number, ...doors: number[]): this {
    this.each(x, y, w, h, (i) => (this.solid[i] = 1));
    this.buildings.push({ x, y, w, h, style, doors, up: 30 });
    return this;
  }
  /** Lifts part of the ground, with whatever is built on it. */
  raise(x: number, y: number, w: number, h: number, z: number): this {
    this.each(x, y, w, h, (i) => (this.height[i] = z));
    return this;
  }
  /** Names the building just put down, and says how far it rises. */
  as(role: string, up: number): this {
    Object.assign(this.buildings.at(-1)!, { role, up });
    return this;
  }
  wall(x: number, y: number, w: number, h: number): this {
    this.each(x, y, w, h, (i, tx, ty) => {
      this.solid[i] = 1;
      this.walls.push({ x: tx, y: ty });
    });
    return this;
  }
  /** Steps through a low wall. */
  stair(x: number, y: number, w: number, h: number): this {
    this.floor('stair', x, y, w, h);
    this.walls = this.walls.filter((p) => p.x < x || p.x >= x + w || p.y < y || p.y >= y + h);
    return this;
  }
  put(kind: ObjKind, ...at: Array<[number, number]>): this {
    const [w, h] = SIZE[kind] ?? [1, 1];
    for (const [x, y] of at) {
      const solid = !FLAT.has(kind);
      this.objects.push({ kind, x, y, w, h, solid });
      if (solid) this.each(x, y, w, h, (i) => (this.solid[i] = 1));
    }
    return this;
  }
  done(id: LocId, lamp: [number, number], a: Record<string, [number, number]>, s: Record<string, [number, number]>, l: Record<string, [number, number]> = {}): TileMap {
    const pts = (r: Record<string, [number, number]>): Record<string, Pt> => Object.fromEntries(Object.entries(r).map(([k, [x, y]]) => [k, { x, y }]));
    const anchors = pts(a);
    // The signpost by the way in opens the city map.
    this.put('sign', [Math.floor(anchors.entry!.x) + 2, Math.floor(anchors.entry!.y)]);
    const m: TileMap = { id, ground: this.ground, solid: this.solid, height: this.height, walls: this.walls, buildings: this.buildings, objects: this.objects, anchors, spots: pts(s), lit: pts(l), lamp: { x: lamp[0], y: lamp[1] }, sights: [] };
    // The gardens bite into the paving. Water, rails and steps stay what they are.
    for (let i = 0; i < MW * MH; i++) if (!FIXED.has(this.ground[i]!)) this.ground[i] = planned(id, i % MW, Math.floor(i / MW)) ?? this.ground[i]!;
    // Decrees go up against walls, not hedges: the walls are remembered before bulky decoration blocks its tiles.
    const built = this.solid.slice();
    for (const d of DECOR[id]) for (const [x, y] of footprint(d)) if (x >= 0 && x < MW && y >= 0 && y < MH) this.solid[y * MW + x] = 1;
    m.sights = freeSpots(m, built);
    return m;
  }
}

export function solidAt(m: TileMap, tx: number, ty: number): boolean {
  return tx < 0 || ty < 0 || tx >= MW || ty >= MH || m.solid[Math.floor(ty) * MW + Math.floor(tx)] === 1;
}

/** Height of the ground at a point in pixels. Steps climb evenly from the floor below to the one above. */
export function heightAt(m: TileMap, px: number, py: number): number {
  const x = Math.max(0, Math.min(MW - 1, Math.floor(px / TILE)));
  const y = Math.max(0, Math.min(MH - 1, Math.floor(py / TILE)));
  const i = y * MW + x;
  if (m.ground[i] !== 'stair') return m.height[i]!;
  const above = m.height[i - MW]!;
  const below = m.height[i + MW]!;
  return above + (below - above) * (py / TILE - y);
}

/** Every tile that can be walked to from the way in. */
export function reachable(m: TileMap): Uint8Array {
  const seen = new Uint8Array(MW * MH);
  const stack = [m.anchors.entry!].map((p) => Math.floor(p.y) * MW + Math.floor(p.x));
  while (stack.length) {
    const i = stack.pop()!;
    if (seen[i] || m.solid[i]) continue;
    seen[i] = 1;
    const x = i % MW;
    if (x > 0) stack.push(i - 1);
    if (x < MW - 1) stack.push(i + 1);
    if (i >= MW) stack.push(i - MW);
    if (i < MW * (MH - 1)) stack.push(i + MW);
  }
  return seen;
}

function freeSpots(m: TileMap, built: Uint8Array): Pt[] {
  const open = reachable(m);
  const taken: Pt[] = [...Object.values(m.anchors), ...Object.values(m.spots), m.lamp];
  const bulky = DECOR[m.id].filter((d) => d.solid);
  const out: Pt[] = [];
  for (let y = 1; y < MH; y++)
    for (let x = 0; x < MW; x++) {
      const i = y * MW + x;
      if (!open[i] || !built[i - MW] || m.ground[i] === 'stair' || m.ground[i] === 'rail') continue;
      const p = { x: x + 0.5, y: y + 0.6 };
      if (taken.some((t) => Math.hypot(t.x - p.x, t.y - p.y) < 2)) continue;
      // Nor behind a tub, a cafe table or the crown of a tree.
      if (bulky.some((d) => Math.abs(d.x - p.x) < (TREES.has(d.kind) ? 2 : 1) && d.y > p.y - 0.4 && d.y < p.y + (TREES.has(d.kind) ? 5.4 : 1.6))) continue;
      out.push(p);
      taken.push(p);
    }
  // Mix the order so that neighbours in the list are not neighbours in the street.
  return out.length % 7 ? out.map((_, i) => out[(i * 7) % out.length]!) : out;
}

function square(): TileMap {
  const b = new Builder('cobble')
    .floor('grass', 0, 20, 7, 6).floor('grass', 37, 20, 7, 6)
    .build('marble', 9, 0, 26, 5, 16, 28).as('hall', 72)
    .build('plaster', 0, 0, 9, 12, 5).build('plaster', 35, 0, 9, 12, 39)
    .raise(9, 0, 26, 11, 16).floor('terrace', 9, 5, 26, 5).wall(9, 10, 26, 1).stair(20, 10, 4, 1)
    .floor('pave', 18, 11, 8, 15)
    .put('desk', [21, 7]).put('mast', [32, 6]).put('fountain', [20, 17])
    .put('column', [2, 13], [6, 13], [10, 13], [33, 13], [37, 13], [41, 13])
    .put('notice', [14, 11]).put('lamp', [18, 11], [25, 11], [13, 21], [30, 21], [11, 6])
    .put('tree', [2, 21], [5, 23], [38, 23], [41, 21]).put('bench', [9, 21], [33, 21]);
  return b.done('a', [22, 13.4],
    { desk: [22.5, 6.7], entry: [22, 23.5], guest: [22, 9.4], guest2: [24.2, 9.4], wren: [26, 7.7], arcade: [8.5, 14.4], arcade2: [4.5, 14.4], rally: [22, 13.2], watch: [30.5, 14.6], steps: [19, 13], steps2: [26.5, 12.8], crowd: [19, 15.5], crowd2: [13, 18], crowd3: [25.5, 15.5], crowd4: [18.5, 20.4], crowd5: [27, 18.5] },
    { desk: [21.2, 8.4], wall: [14.5, 12.5], fountain: [22, 19.7], doors: [16.5, 5.6], mast: [32.5, 7.5], arcade: [10.5, 14.6] },
    { offices: [5.5, 11] });
}
function market(): TileMap {
  const b = new Builder('cobble')
    .build('plaster', 0, 0, 12, 8, 8).build('brick', 12, 0, 12, 8, 18).build('brick', 24, 0, 20, 2)
    .raise(0, 0, 44, 12, 16).raise(24, 0, 20, 8, 34).floor('plank', 24, 2, 20, 5).wall(24, 7, 20, 1).stair(30, 7, 2, 1)
    .floor('pave', 0, 8, 44, 3).wall(0, 11, 44, 1).stair(20, 11, 4, 1)
    .floor('dirt', 4, 14, 36, 8)
    .put('antenna', [27, 3], [35, 3], [39, 4], [42, 3])
    .put('stall-bread', [14, 15]).put('stall-fish', [28, 15]).put('stall-veg', [8, 18], [34, 18], [36, 13], [3, 14])
    .put('scales', [25, 13]).put('notice', [18, 12]).put('lamp', [12, 12], [31, 12], [5, 23], [38, 23], [16, 9])
    .put('crates', [2, 22], [40, 21]).put('tree', [41, 9]);
  return b.done('b', [22, 18],
    { entry: [22, 23.5], stall: [15.5, 17], 'stall-side': [18.6, 17.2], upper: [13, 9.8], street: [26, 17.3], onlookers: [20.5, 20.6], roof: [32.5, 4.8], door: [8.5, 9], market: [30, 19.8], veg: [10, 21] },
    { board: [18.5, 13.5], bread: [13.6, 16.6], scales: [25.5, 14.5], fish: [29.5, 16.6], door: [7.6, 8.6], roof: [35.5, 4.7] },
    { dunya: [14, 5], noor: [5, 5], noordoor: [8.5, 7], teo: [34, 1] });
}
function bank(): TileMap {
  const b = new Builder('pave')
    .build('marble', 2, 0, 22, 8, 20).as('bank', 36).build('glass', 37, 0, 7, 10, 40).as('tower', 74).build('brick', 24, 0, 13, 2)
    .build('brick', 0, 17, 9, 6, 4).build('plaster', 34, 17, 10, 6, 38)
    .raise(24, 0, 13, 8, 20).floor('plank', 25, 2, 12, 5).wall(24, 7, 13, 1).stair(28, 7, 2, 1).wall(24, 2, 1, 5)
    .floor('cobble', 0, 13, 44, 4)
    .put('counter', [9, 10]).put('grating', [5, 11]).put('column', [3, 9], [7, 9], [14, 9], [18, 9], [22, 9])
    .put('lamp', [13, 13], [30, 13], [12, 20], [31, 20], [35, 11]).put('bench', [16, 20], [25, 20]).put('crates', [0, 11]).put('tree', [29, 3]);
  return b.done('c', [22, 17],
    { entry: [22, 23.5], counter: [11, 9.6], arcade: [16.4, 10.6], street: [25, 15], stairfoot: [26.5, 9.8], roof: [32, 5], tower: [40.5, 11.8] },
    { counter: [11, 11.6], service: [20.5, 8.7], stair: [29, 8.7], grating: [5.5, 11.7], tower: [38.6, 10.8] },
    { office: [12, 3], tower: [40.5, 4] });
}
function yard(): TileMap {
  const b = new Builder('dirt')
    .build('brick', 0, 0, 14, 2).build('brick', 14, 0, 11, 6, 20).as('signals', 26).build('plaster', 25, 0, 19, 4, 33).as('station', 30)
    .raise(0, 0, 14, 7, 20).floor('plank', 0, 2, 13, 4).wall(0, 6, 14, 1).wall(13, 2, 1, 4).stair(8, 6, 2, 1)
    .floor('pave', 25, 4, 19, 4).floor('rail', 0, 9, 44, 1).floor('rail', 0, 11, 44, 1)
    .build('wood', 27, 13, 13, 4, 33).as('warehouse', 34).build('plaster', 3, 13, 11, 4, 8).as('laundry', 34)
    .floor('cobble', 0, 17, 44, 5).floor('water', 0, 22, 44, 4).floor('plank', 18, 21, 9, 4)
    .put('signal', [18, 7]).put('crates', [15, 14], [24, 14], [41, 18], [37, 6]).put('lamp', [16, 17], [25, 17], [1, 18], [29, 5], [41, 5], [2, 7])
    .put('laundry', [3, 18]).put('bench', [34, 4]);
  return b.done('d', [21.5, 18.8],
    { entry: [21, 22.8], signal: [20.4, 8.4], platform: [31.5, 6.6], balcony: [6, 4.6], crossing: [22, 12.7], yard: [12, 8.4], warehouse: [33.5, 18] },
    { balcony: [3, 4], signal: [18.5, 8.6], tracks: [27, 10.6], warehouse: [32, 17.6], laundry: [8.5, 17.6], platform: [39.5, 5] },
    { warehouse: [33.5, 16], cellar: [20.5, 5], laundry: [6, 15] });
}
function fort(): TileMap {
  const b = new Builder('cobble')
    .build('fort', 0, 0, 23, 8, 5, 17).as('fort', 40).build('fort', 23, 0, 21, 3).as('cells', 22)
    .floor('dirt', 24, 3, 19, 3).wall(23, 3, 1, 4).wall(30, 3, 1, 3).wall(36, 3, 1, 3).wall(43, 3, 1, 4)
    .wall(0, 8, 1, 18).wall(43, 8, 1, 18).wall(1, 24, 18, 2).wall(26, 24, 17, 2)
    .floor('pave', 2, 9, 18, 5)
    .put('bars', ...Array.from({ length: 19 }, (_, i) => [24 + i, 6] as [number, number]))
    .put('counter', [8, 11]).put('well', [27, 14]).put('notice', [16, 21])
    .put('lamp', [2, 9], [21, 9], [40, 9], [4, 21], [38, 21], [18, 22]).put('crates', [40, 17], [2, 17]).put('column', [13, 10], [6, 10]);
  return b.done('e', [22, 17],
    { entry: [22, 22.5], charge: [10, 10.6], well: [25.5, 16], gate: [24.4, 20.8], cell1: [27, 5.6], cell2: [32.6, 5.6], cell2b: [34.4, 5.6], cell3: [39.5, 5.6] },
    { charge: [10, 12.6], cells: [30.5, 7.6], records: [17.5, 8.7], iron: [4.6, 8.7], board: [16.5, 22.5], well: [28, 15.6] },
    { cameras: [5.5, 7] });
}

export const MAPS: Record<LocId, TileMap> = { a: square(), b: market(), c: bank(), d: yard(), e: fort() };
