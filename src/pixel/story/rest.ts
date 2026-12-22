/**
 * The rest of the day. When a decree is signed the story would go straight on to the next morning; here it is
 * held at the last word, so that the Ruler can still walk about and say good night, and go when they are ready.
 * The story itself knows nothing of it: what is held is put back exactly as it was.
 */
import { finalState, getOrCreateChild, nodeOptions } from '../../engine/tree';
import { walkaway } from '../../engine/walkaway';
import type { Game } from '../../v2/game/game';
import { END } from '../../v2/game/script';

/** True when the decree has been read out and all that is left is to let the day end. */
export const dayIsDone = (g: Game): boolean => !!g.s.aftermath && g.s.stage === 'open' && g['afterDecision'];

export class Rest {
  private conv: Game['conv'];
  private readonly aftermath: string;
  constructor(private g: Game) {
    if (!dayIsDone(g) || !g.inConversation) throw new Error('The day is not done');
    this.aftermath = g.s.aftermath!;
    this.conv = g['conv'];
    this.hold();
  }
  /** After every word spoken in between: a talk that ends would otherwise take the day with it. */
  hold(): void {
    this.g['conv'] = null;
    this.g['afterDecision'] = false;
    this.g.s.aftermath = this.aftermath;
  }
  /** What somebody says now that it is over. */
  talk(who: string): void {
    const id = `rest.${who}`;
    this.g.start(this.g.script.nodes.has(id) ? id : 'rest.crowd');
  }
  look(id: string): void {
    // The only thing in the streets that would answer with somebody's story for tomorrow is a door.
    if (id === 'door') this.g.start('rest.door');
    else this.g.look(id);
  }
  end(): void {
    this.hold();
    this.g['conv'] = this.conv;
    this.g['afterDecision'] = true;
    endDay(this.g);
  }
}
/** Lets the day go: the next beat of the story begins, and before it, as a rule, a night. */
export function endDay(g: Game): void {
  const b = g.next();
  if (b.kind !== 'choices' || b.choices[0]!.to !== END) throw new Error('Something is still being said');
  g.pick(b.choices[0]!.index);
  while (g.next().kind !== 'end');
}
/** True on the last day: whatever is signed now is the last decree, and the night before it is the last but one. */
export function lastDecree(g: Game): boolean {
  const node = g.run.current;
  if (!node || node.walk) return false;
  return nodeOptions(node, g.story).every((o) => getOrCreateChild(node, o.id, g.story) === null);
}
/** The Ruler died with a decree still unsigned: the city is judged as it was left that night. */
export function cutShort(g: Game): void {
  g.run.walkaway ??= walkaway(finalState(g.run), g.story, g.s.seed);
}
/** Runs the ending through unseen, to where the reign is over and what became of the city is known. */
export function readOut(g: Game): void {
  // A story picked up again at this point has nobody speaking yet.
  if (!g.finished && !g.inConversation) g.start('walkaway.start');
  for (let n = 0; !g.finished || g.inConversation; n++) {
    if (n > 2000) throw new Error('The ending does not end');
    const b = g.next();
    if (b.kind === 'choices') g.pick(b.choices[0]!.index);
  }
}
