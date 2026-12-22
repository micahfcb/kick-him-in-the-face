import { sound } from "../audio.ts";
import type { GameEvent } from "../game.ts";
import type { Match } from "./match.ts";

/** Events the player should hear: their own, the win, and what they watch. */
function concernsPlayer(event: GameEvent, alive: boolean) {
  return (
    event.player === 0 ||
    event.kind === "win" ||
    (event.kind === "out" && (event.source === 0 || !alive))
  );
}

/** Turns simulation events into sounds and one short message. */
export function createFeedback(match: Match, play: typeof sound = sound) {
  let until = 0;
  return (now: number) => {
    const me = match.game.players[0];
    for (const event of match.game.events) {
      match.tally.add(event, match.game);
      if (!concernsPlayer(event, me.alive)) continue;
      const scored = event.kind === "out" && event.source === 0;
      // The victory sound waits for the results screen.
      if (event.kind !== "win")
        play(
          scored ? "hit" : (event.power ?? event.kind),
          event.kind === "out" && event.player === 0 ? me.outBy : undefined,
        );
      if (event.text) {
        match.message = event.text;
        until = now + (event.kind === "out" ? 3600 : 2200);
      }
    }
    if (now > until) match.message = "";
  };
}
