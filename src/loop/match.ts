import { createGame, goalAt, nextSkill, usePower } from "../game.ts";
import type { Difficulty, Game, Power } from "../game.ts";
import { createCoach } from "./coach.ts";
import { chooseGoal } from "./goal.ts";
import { createMatchInput } from "./input.ts";
import { createTally } from "./tally.ts";

/**
 * One cup being played: the game, the player's input and what the HUD shows.
 * The loop changes it every frame. React reads it through subscribe/version,
 * which change about ten times a second and never on every frame.
 */
export function createMatch(team: number, difficulty: Difficulty) {
  const listeners = new Set<() => void>();
  let version = 0;
  let lightningPicks: number[] = [];
  const lightningTargets = () => lightningPicks.filter((id) => match.game.players[id]?.alive);
  const match = {
    game: createGame(1, undefined, team, difficulty) as Game,
    input: createMatchInput(),
    /** False while a menu is open, after an error and on the results screen. */
    running: false,
    /** Fast forward while watching the other players. */
    fast: false,
    /** The steering wheel runs while it is held, so its hint differs. */
    wheel: false,
    /** The short text under the score. */
    message: "",
    /** The pictures of what knocked the player out are on screen. */
    showCause: false,
    /** The power the player saves for. It lasts for the cup. */
    goal: null as Power | null,
    /** Which hints this cup still needs. */
    coach: createCoach(),
    tally: createTally(),
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    version: () => version,
    changed() {
      version++;
      listeners.forEach((listener) => listener());
    },
    nextRound() {
      const { round, difficulty } = match.game;
      start(createGame(round + 1, match.game, team, difficulty));
    },
    /** Plays again at once with the same team and level, and rivals to suit. */
    newCup() {
      match.goal = null;
      match.coach = createCoach();
      match.tally = createTally();
      const skill = nextSkill(match.game);
      start(createGame(1, undefined, team, difficulty, skill));
    },
    toggleGoal(power: Power) {
      match.goal = chooseGoal(match.goal, power);
      match.changed();
    },
    lightningTargets,
    clearLightningTargets() {
      lightningPicks = [];
    },
    toggleLightningTarget(id: number) {
      if (id === 0 || !match.game.players[id]?.alive) return;
      const targets = lightningTargets();
      lightningPicks = targets.includes(id)
        ? targets.filter((other) => other !== id)
        : [...targets.slice(-1), id];
      match.changed();
    },
    zap() {
      return match.buy("lightning", lightningTargets());
    },
    /** Buys a power. The game's own event supplies the message and the sound. */
    buy(power: Power, targets?: number[]) {
      const bought = usePower(match.game, power, targets);
      if (bought) {
        if (power === "lightning") match.clearLightningTargets();
        if (match.goal === power) match.goal = null;
        match.changed();
      }
      return bought;
    },
    /** Follows the next living rival after a knockout. */
    watchNext() {
      const { players, watch } = match.game;
      const live = players.filter((p) => p.alive && p.id !== 0);
      const next = (live.findIndex((p) => p.id === watch) + 1) % live.length;
      match.game.watch = live[next]?.id ?? 0;
      match.showCause = false;
      match.changed();
    },
    toggleFast() {
      match.fast = !match.fast;
      if (match.fast) {
        match.coach.did("watch");
        match.showCause = false;
      }
      match.changed();
    },
  };
  function start(game: Game) {
    match.game = game;
    match.fast = match.showCause = false;
    match.message = "";
    match.tally.startRound();
    match.clearLightningTargets();
    match.coach.resetChase();
    match.input.reset();
    match.changed();
  }
  return match;
}
export type Match = ReturnType<typeof createMatch>;

/** Whatever changes the controls themselves. The HUD shows these at once. */
export function controlState({ game, message, coach }: Match) {
  const me = game.players[0];
  return [
    me.alive,
    me.ball !== null,
    goalAt(game, me) !== undefined,
    game.watch,
    game.winner,
    message,
    coach.hint,
    me.energy,
  ].join("|");
}
