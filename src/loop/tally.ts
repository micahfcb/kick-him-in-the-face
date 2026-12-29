import type { GameEvent, Game, Power } from "../game.ts";

/** What knocked the player out, as one picture. */
export type Cause = "ball" | "trap" | "car" | "plane";
export type Knockout = { by: number | null; cause: Cause; power?: Power };

function handShot(text: string): Power | undefined {
  // Hand powers currently report the shot through the simulation's cause text.
  if (text.endsWith(" with a hand laser")) return "laser";
  if (text.endsWith(" with a mini ball")) return "mini";
  if (text.endsWith(" struck with lightning")) return "lightning";
}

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
      if (event.player === 0) {
        const cause = g.players[0].outBy ?? "ball";
        const power = cause === "ball" ? event.shotPower ?? handShot(event.text) : undefined;
        tally.out = { by: by > 0 ? by : null, cause };
        if (power) tally.out.power = power;
      }
    },
  };
  return tally;
}
export type Tally = ReturnType<typeof createTally>;
