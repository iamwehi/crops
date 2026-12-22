/** What has ever been taken off the paving, in any reign, and what of it is carried into the endless night. */
import { BOON_BY_ID } from './night/muster';

const KEY = 'crops.pixel.relics';
/** As many as the pockets hold. */
export const POCKETS = 3;
export interface Relics { found: string[]; worn: string[] }

const known = (ids: unknown): string[] => (Array.isArray(ids) ? [...new Set(ids.filter((x): x is string => typeof x === 'string' && BOON_BY_ID.has(x)))] : []);
export function relics(): Relics {
  let s: Partial<Relics> | null = null;
  try {
    s = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<Relics> | null;
  } catch {
    // Unreadable: begin again, the reign in hand still knows its own.
  }
  const found = known(s?.found);
  return { found, worn: known(s?.worn).filter((id) => found.includes(id)).slice(0, POCKETS) };
}
function write(r: Relics): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(r));
  } catch (e) {
    console.warn('Could not keep what was found', e);
  }
}
/** Adds to the collection. What is once found stays found, whatever becomes of the reign. */
export function keep(ids: readonly string[]): void {
  const r = relics();
  const found = known([...r.found, ...ids]);
  if (found.length !== r.found.length) write({ ...r, found });
}
/** Puts one in a pocket, or takes it out. False when it has not been found or the pockets are full. */
export function wear(id: string): boolean {
  const r = relics();
  if (!r.found.includes(id)) return false;
  if (r.worn.includes(id)) write({ ...r, worn: r.worn.filter((x) => x !== id) });
  else if (r.worn.length >= POCKETS) return false;
  else write({ ...r, worn: [...r.worn, id] });
  return true;
}
