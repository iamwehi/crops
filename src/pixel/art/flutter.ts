/**
 * How a flag hangs at a moment. `phase` runs on at a steady pace and a gust only leans on it a little: multiplying the
 * time by a changing speed would send the flag through a dozen waves at once, more of them the longer the game is open.
 */
export function flutter(t: number, x: number): { phase: number; blow: number } {
  const gust = Math.sin(t * 0.7 + x * 0.02);
  return { phase: t * 5 + gust * 1.6, blow: 0.76 + 0.24 * gust };
}
