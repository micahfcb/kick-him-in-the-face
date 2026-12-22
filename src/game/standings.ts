import type { Game } from "./types.ts";

/** The only living player with the highest cup score, from the second city on. */
export function cupLeader(g: Game): number | null {
  if (g.round < 2) return null;
  let best = 0,
    leader: number | null = null;
  for (const p of g.players) {
    if (!p.alive || p.score <= 0 || p.score < best) continue;
    leader = p.score > best ? p.id : null;
    best = p.score;
  }
  return leader;
}
