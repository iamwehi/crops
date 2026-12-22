/** Goes round everybody the day still has something to hear from, as a player would. For tests; `reply` picks between the two answers. */
import type { Game } from '../../v2/game/game';
import { leadsNow } from './script';

export function hearEveryone(g: Game, reply = 0): string[] {
  const heard: string[] = [];
  if (g.inConversation) return heard;
  for (const l of leadsNow(g)) {
    if (g.s.vars[l.knows]) continue;
    if (g.s.loc !== l.loc) g.travel(l.loc);
    // A door can be shut in the Ruler's face once; then they knock again and begin better.
    for (let k = 0; k < 2 && !g.s.vars[l.knows]; k++) {
      if (l.door) g.look(l.door);
      else g.talk(l.who);
      for (let n = 0; n < 40; n++) {
        const b = g.next();
        if (b.kind === 'end') break;
        if (b.kind === 'choices') g.pick((b.choices[(reply + k) % b.choices.length] ?? b.choices[0]!).index);
      }
    }
    if (!g.s.vars[l.knows]) throw new Error(`${l.who} did not tell what they know (${l.knows})`);
    heard.push(l.knows);
  }
  return heard;
}
