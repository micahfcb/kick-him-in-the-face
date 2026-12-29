import { cities } from "../cities.ts";
import { powerText } from "../ui/powerText.ts";
import type { Voice } from "../voice.ts";
import { coachCue, type Hint } from "./coach.ts";
import { dangerNear } from "./danger.ts";
import { goalProgress } from "./goal.ts";
import type { Match } from "./match.ts";
import type { Cause } from "./tally.ts";

export const hintLines: Record<Hint, string> = {
  move: "Drag up to run!",
  kick: "Tap to kick!",
  chase: "Hold to get a ball!",
  retap: "Let go, then tap to kick!",
  power: "Pick a power!",
  watch: "Tap to go fast!",
};
const outLines: Record<Cause, string> = {
  ball: "A ball got you!",
  trap: "You hit a trap!",
  car: "A car got you!",
  plane: "The plane zapped you!",
};
const cheers = ["Great shot!", "You got one!", "Bullseye!", "Super kick!"];

/** The same warning is not repeated sooner than this. */
const DANGER_REST = 6000;
/** A line that is still true may start this much late, but never later. */
const PATIENCE = 4000;

/** Decides what the voice says. Call it once for each running frame. */
export function createCommentary(match: Match, voice: Voice) {
  let round: Match["game"] | undefined;
  let danger = "";
  const warned: Record<string, number> = {};
  let hint: Hint | null = null;
  let ready = false;
  let cheer = 0;
  /** One line that waits for silence, for as long as it stays true. */
  let next: { text: string; until: number; valid: () => boolean } | null = null;
  const want = (
    text: string,
    now: number,
    valid: () => boolean = () => true,
  ) => {
    next = { text, until: now + PATIENCE, valid };
  };

  return (now: number) => {
    const { game, coach, tally } = match;
    if (game !== round) {
      round = game;
      next = null;
      danger = "";
      const city = cities[game.route[game.round - 1]].name;
      want(`Welcome to ${city}!`, now);
    }
    for (const event of game.events) {
      if (event.kind !== "out") continue;
      if (event.player === 0 && tally.out)
        want(outLines[tally.out.cause], now);
      else if (event.source === 0 && game.players[0].alive)
        want(cheers[cheer++ % cheers.length], now);
    }

    const threat = dangerNear(game, 14)?.kind ?? "";
    if (threat !== danger) {
      danger = threat;
      if (
        (threat === "car" || threat === "laser") &&
        !(now - warned[threat] < DANGER_REST)
      ) {
        warned[threat] = now;
        voice.say(threat === "car" ? "Watch out! Car!" : "Laser! Run!", "danger");
      }
    }
    const shown = coachCue(coach.hint, match.input.held());
    if (shown !== hint) {
      hint = shown;
      if (shown)
        want(
          shown === "move" && match.wheel ? "Hold to run!" : hintLines[shown],
          now,
          () => coachCue(coach.hint, match.input.held()) === shown,
        );
    }
    const { goal } = match;
    const isReady =
      goal !== null && goalProgress(game.players[0].energy, goal).ready;
    if (isReady && !ready && goal)
      want(`${powerText[goal].label} is ready!`, now, () => match.goal === goal);
    ready = isReady;

    if (!next) return;
    if (now > next.until || !next.valid() || voice.say(next.text)) next = null;
  };
}
