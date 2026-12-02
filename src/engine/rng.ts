/** A PRNG returning floats in [0, 1). */
export type Rng = () => number;

/** mulberry32: small, fast, good enough for game content selection. */
export function mulberry32(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Hash any sequence of parts to a uint32 (FNV-1a over the parts joined by a
 * separator, then a murmur3 finalizer for better avalanche).
 */
export function hash(...parts: Array<string | number>): number {
  const s = parts.map(String).join('\u001f');
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return h >>> 0;
}

/** RNG derived deterministically from a list of parts. */
export function rngFor(...parts: Array<string | number>): Rng {
  return mulberry32(hash(...parts));
}

export function randInt(rng: Rng, n: number): number {
  return Math.floor(rng() * n);
}

export function pick<T>(rng: Rng, items: readonly T[]): T {
  if (items.length === 0) throw new Error('pick() from empty list');
  return items[randInt(rng, items.length)] as T;
}

/** Pick with non-negative weights; deterministic for a given rng state. */
export function pickWeighted<T>(rng: Rng, items: readonly T[], weight: (item: T) => number): T {
  if (items.length === 0) throw new Error('pickWeighted() from empty list');
  const total = items.reduce((sum, it) => sum + Math.max(0, weight(it)), 0);
  if (total <= 0) return pick(rng, items);
  let r = rng() * total;
  for (const it of items) {
    r -= Math.max(0, weight(it));
    if (r < 0) return it;
  }
  return items[items.length - 1] as T;
}

/**
 * Normalize a user-supplied seed string to a uint32. Plain non-negative
 * integers are used as-is (mod 2^32); anything else is hashed, so
 * `?seed=hello` works too.
 */
export function parseSeed(raw: string): number {
  const trimmed = raw.trim();
  if (/^\d+$/.test(trimmed)) return Number(BigInt(trimmed) % 4294967296n);
  return hash('seed-string', trimmed);
}
