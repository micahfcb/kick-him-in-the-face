import type { GameEvent, Game } from "../game.ts";

/** What knocked the player out, as one picture. */
export type Cause = "ball" | "trap" | "car" | "plane";
export type Knockout = { by: number | null; cause: Cause };

/** Counts knockouts and wrecks, because the game only keeps their points. */
export function createTally() {
  const tally = {
    /** Knockouts by each player since the cup began. */
    cup: new Map<number, number>(),
    /** The player's own knockouts and wrecked vehicles in this round. */
    knockouts: 0,
    wrecks: 0,
    /** How the player went out this round. */
    out: null as Knockout | null,
    startRound() {
      tally.knockouts = tally.wrecks = 0;
      tally.out = null;
    },
    add(event: GameEvent, g: Game) {
      if (event.kind === "wreck" && event.player === 0) tally.wrecks++;
      if (event.kind !== "out") return;
      const by = event.source ?? -1;
      if (by >= 0 && by !== event.player) {
        tally.cup.set(by, (tally.cup.get(by) ?? 0) + 1);
        if (by === 0) tally.knockouts++;
      }
      if (event.player === 0)
        tally.out = { by: by > 0 ? by : null, cause: g.players[0].outBy ?? "ball" };
    },
  };
  return tally;
}
export type Tally = ReturnType<typeof createTally>;
