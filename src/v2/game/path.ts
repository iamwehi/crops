/**
 * Click-to-move pathfinding on a plate: walkable polygons are rasterised to a grid, A* runs
 * on the grid, and the result is pulled straight with line-of-sight checks. Separate walkable
 * areas (a square and a terrace above it) are joined by links, which the Ruler takes like a door.
 */
export type Pt = [number, number];

export interface Link {
  a: Pt;
  b: Pt;
  label?: string;
}

export interface WalkData {
  size: [number, number];
  walk: Pt[][];
  holes?: Pt[][];
  links?: Link[];
}

/** One stretch of walking; `jump` is set when it ends by going through a link. */
export interface Leg {
  points: Pt[];
  jump?: Pt;
}

function inPoly(x: number, y: number, poly: readonly Pt[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i] as Pt;
    const [xj, yj] = poly[j] as Pt;
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

export class WalkGrid {
  readonly cell: number;
  readonly cols: number;
  readonly rows: number;
  private open: Uint8Array;
  private region: Int16Array;
  private links: Link[];

  constructor(data: WalkData, cell = 12) {
    this.cell = cell;
    this.cols = Math.ceil(data.size[0] / cell);
    this.rows = Math.ceil(data.size[1] / cell);
    this.open = new Uint8Array(this.cols * this.rows);
    for (let r = 0; r < this.rows; r++)
      for (let c = 0; c < this.cols; c++) {
        const x = (c + 0.5) * cell;
        const y = (r + 0.5) * cell;
        if (data.walk.some((p) => inPoly(x, y, p)) && !(data.holes ?? []).some((p) => inPoly(x, y, p))) this.open[r * this.cols + c] = 1;
      }
    // Label connected areas.
    this.region = new Int16Array(this.cols * this.rows).fill(-1);
    let label = 0;
    for (let i = 0; i < this.open.length; i++) {
      if (!this.open[i] || this.region[i] !== -1) continue;
      const stack = [i];
      this.region[i] = label;
      while (stack.length) {
        const k = stack.pop() as number;
        const c = k % this.cols;
        const r = (k - c) / this.cols;
        for (const [dc, dr] of [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ] as const) {
          const nc = c + dc;
          const nr = r + dr;
          if (nc < 0 || nr < 0 || nc >= this.cols || nr >= this.rows) continue;
          const n = nr * this.cols + nc;
          if (this.open[n] && this.region[n] === -1) {
            this.region[n] = label;
            stack.push(n);
          }
        }
      }
      label++;
    }
    this.links = data.links ?? [];
  }

  private idx(p: Pt): number {
    const c = Math.min(this.cols - 1, Math.max(0, Math.floor(p[0] / this.cell)));
    const r = Math.min(this.rows - 1, Math.max(0, Math.floor(p[1] / this.cell)));
    return r * this.cols + c;
  }
  private centre(i: number): Pt {
    const c = i % this.cols;
    return [(c + 0.5) * this.cell, ((i - c) / this.cols + 0.5) * this.cell];
  }

  walkable(p: Pt): boolean {
    return p[0] >= 0 && p[1] >= 0 && p[0] < this.cols * this.cell && p[1] < this.rows * this.cell && this.open[this.idx(p)] === 1;
  }
  regionOf(p: Pt): number {
    return this.region[this.idx(this.nearest(p))] as number;
  }

  /** The closest walkable point to `p` (itself if walkable). */
  nearest(p: Pt, maxCells = 60): Pt {
    if (this.walkable(p)) return p;
    const c0 = Math.floor(p[0] / this.cell);
    const r0 = Math.floor(p[1] / this.cell);
    let best: Pt | null = null;
    let bestD = Infinity;
    for (let ring = 1; ring <= maxCells && !best; ring++) {
      for (let dr = -ring; dr <= ring; dr++)
        for (let dc = -ring; dc <= ring; dc++) {
          if (Math.max(Math.abs(dr), Math.abs(dc)) !== ring) continue;
          const c = c0 + dc;
          const r = r0 + dr;
          if (c < 0 || r < 0 || c >= this.cols || r >= this.rows || !this.open[r * this.cols + c]) continue;
          const q = this.centre(r * this.cols + c);
          const d = (q[0] - p[0]) ** 2 + (q[1] - p[1]) ** 2;
          if (d < bestD) {
            bestD = d;
            best = q;
          }
        }
    }
    return best ?? p;
  }

  /** True when the straight segment a→b stays on walkable ground. */
  clear(a: Pt, b: Pt): boolean {
    const d = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const n = Math.max(1, Math.ceil(d / (this.cell * 0.5)));
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      if (!this.walkable([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t])) return false;
    }
    return true;
  }

  private astar(from: Pt, to: Pt): Pt[] | null {
    const start = this.idx(from);
    const goal = this.idx(to);
    if (!this.open[start] || !this.open[goal]) return null;
    if (start === goal) return [from, to];
    const n = this.open.length;
    const g = new Float32Array(n).fill(Infinity);
    const came = new Int32Array(n).fill(-1);
    const closed = new Uint8Array(n);
    const gc = goal % this.cols;
    const gr = (goal - gc) / this.cols;
    const h = (i: number): number => {
      const c = i % this.cols;
      const dx = Math.abs(c - gc);
      const dy = Math.abs((i - c) / this.cols - gr);
      return Math.max(dx, dy) + 0.4142 * Math.min(dx, dy);
    };
    // A small binary heap of [f, index].
    const heap: Array<[number, number]> = [];
    const push = (f: number, i: number): void => {
      heap.push([f, i]);
      let k = heap.length - 1;
      while (k > 0) {
        const p = (k - 1) >> 1;
        if ((heap[p] as [number, number])[0] <= f) break;
        [heap[p], heap[k]] = [heap[k] as [number, number], heap[p] as [number, number]];
        k = p;
      }
    };
    const pop = (): [number, number] => {
      const top = heap[0] as [number, number];
      const last = heap.pop() as [number, number];
      if (heap.length) {
        heap[0] = last;
        let k = 0;
        for (;;) {
          const l = 2 * k + 1;
          const r = l + 1;
          let m = k;
          if (l < heap.length && (heap[l] as [number, number])[0] < (heap[m] as [number, number])[0]) m = l;
          if (r < heap.length && (heap[r] as [number, number])[0] < (heap[m] as [number, number])[0]) m = r;
          if (m === k) break;
          [heap[m], heap[k]] = [heap[k] as [number, number], heap[m] as [number, number]];
          k = m;
        }
      }
      return top;
    };
    g[start] = 0;
    push(h(start), start);
    while (heap.length) {
      const [, cur] = pop();
      if (cur === goal) break;
      if (closed[cur]) continue;
      closed[cur] = 1;
      const c = cur % this.cols;
      const r = (cur - c) / this.cols;
      for (let dr = -1; dr <= 1; dr++)
        for (let dc = -1; dc <= 1; dc++) {
          if (!dr && !dc) continue;
          const nc = c + dc;
          const nr = r + dr;
          if (nc < 0 || nr < 0 || nc >= this.cols || nr >= this.rows) continue;
          const ni = nr * this.cols + nc;
          if (!this.open[ni] || closed[ni]) continue;
          // No cutting corners between two blocked cells.
          if (dr && dc && (!this.open[r * this.cols + nc] || !this.open[nr * this.cols + c])) continue;
          const cost = (g[cur] as number) + (dr && dc ? 1.4142 : 1);
          if (cost < (g[ni] as number)) {
            g[ni] = cost;
            came[ni] = cur;
            push(cost + h(ni), ni);
          }
        }
    }
    if (came[goal] === -1) return null;
    const cells: number[] = [];
    for (let i = goal; i !== -1; i = came[i] as number) cells.push(i);
    cells.reverse();
    const pts: Pt[] = [from, ...cells.slice(1, -1).map((i) => this.centre(i)), to];
    // Pull the string tight.
    const out: Pt[] = [pts[0] as Pt];
    let i = 0;
    while (i < pts.length - 1) {
      let j = pts.length - 1;
      while (j > i + 1 && !this.clear(pts[i] as Pt, pts[j] as Pt)) j--;
      out.push(pts[j] as Pt);
      i = j;
    }
    return out;
  }

  /** A route from `from` to (the walkable point nearest) `to`, possibly through one link. Null if there is none. */
  route(from: Pt, to: Pt): Leg[] | null {
    const a = this.nearest(from);
    const b = this.nearest(to);
    const ra = this.region[this.idx(a)];
    const rb = this.region[this.idx(b)];
    if (ra === rb) {
      const p = this.astar(a, b);
      return p ? [{ points: p }] : null;
    }
    for (const l of this.links) {
      for (const [inn, out] of [
        [l.a, l.b],
        [l.b, l.a],
      ] as const) {
        const i = this.nearest(inn);
        const o = this.nearest(out);
        if (this.region[this.idx(i)] !== ra || this.region[this.idx(o)] !== rb) continue;
        const first = this.astar(a, i);
        const second = this.astar(o, b);
        if (first && second) return [{ points: first, jump: o }, { points: second }];
      }
    }
    return null;
  }

  /** For the annotator: the grid as a list of open cell rectangles. */
  cells(): Array<[number, number, number]> {
    const out: Array<[number, number, number]> = [];
    for (let i = 0; i < this.open.length; i++) if (this.open[i]) out.push([...this.centre(i), this.region[i] as number]);
    return out;
  }
}
