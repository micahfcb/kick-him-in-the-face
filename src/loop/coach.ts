import { aim, freeBall, goalAt, inGoal, kickRange, powerBlock, powers } from "../game.ts";
import type { Game } from "../game.ts";

/** What a new player must learn, most basic first. */
const order = ["move", "kick", "chase", "power", "watch"] as const;
type RegularHint = (typeof order)[number];
export type Hint = RegularHint | "retap";

/** Once the thumb lifts, show the ordinary tap cue until the kick lands. */
export function coachCue(hint: Hint | null, held: boolean): Hint | null {
  return hint === "retap" && !held ? "kick" : hint;
}
/** Seconds a player may wait before the picture appears. */
const patience: Record<RegularHint, number> = {
  move: 2.5,
  kick: 3,
  chase: 3,
  power: 6,
  watch: 0.7,
};
/** Fast forward is an offer, not a lesson. Point at it once, this long. */
const WATCH_SHOWN = 6;
/** Rivals run in and out of the line. Forgive a gap this long. */
const GAP = 0.4;
/** A short tap on Chase does not show that the player knows how to hold it. */
const CHASE_HOLD = 0.5;

export type CoachFacts = {
  hasBall: boolean;
  /** A kick right now would fly at a rival within range. */
  linedUp: boolean;
  looseBall: boolean;
  canBuy: boolean;
  /** Playing in the open: alive and outside a safe goal. */
  active: boolean;
  /** Out of the round, and the camera follows somebody else. */
  watching: boolean;
};

/**
 * Shows one hint at a time, and only for something the player has not done in
 * this cup. A hint leaves for good once the player does it.
 */
export function createCoach() {
  const learned = new Set<Hint>();
  const zero = { move: 0, kick: 0, chase: 0, power: 0, watch: 0 };
  const waited: Record<RegularHint, number> = { ...zero };
  const gap: Record<RegularHint, number> = { ...zero };
  let chased = 0;
  let needsRetap = false;
  const coach = {
    hint: null as Hint | null,
    did(action: Hint) {
      learned.add(action);
      if (coach.hint === action) coach.hint = null;
    },
    /** Call every frame. A long enough hold teaches Chase. */
    chasing(holding: boolean, dt: number) {
      chased = holding ? chased + dt : 0;
      if (chased >= CHASE_HOLD) coach.did("chase");
    },
    resetChase() {
      chased = 0;
      needsRetap = false;
    },
    recoveredWhileHeld() {
      if (chased > 0) needsRetap = true;
    },
    kicked() {
      coach.did("kick");
      if (needsRetap) coach.did("retap");
    },
    update(facts: CoachFacts, dt: number) {
      const wanted: Record<RegularHint, boolean> = {
        move: facts.active,
        kick: facts.active && facts.hasBall && facts.linedUp,
        chase: facts.active && !facts.hasBall && facts.looseBall,
        power: facts.active && facts.canBuy,
        watch: facts.watching,
      };
      for (const hint of order) {
        if (wanted[hint]) {
          waited[hint] += dt;
          gap[hint] = 0;
        } else if ((gap[hint] += dt) > GAP) waited[hint] = 0;
      }
      if (waited.watch > patience.watch + WATCH_SHOWN) coach.did("watch");
      const due = (hint: RegularHint) =>
        !learned.has(hint) && waited[hint] >= patience[hint];
      // Keep the picture that is on screen until it is done or out of date.
      if (needsRetap && !learned.has("retap") && facts.active && facts.hasBall)
        coach.hint = "retap";
      else if (!coach.hint || coach.hint === "retap" || !due(coach.hint))
        coach.hint = order.find(due) ?? null;
      return coach.hint;
    },
  };
  return coach;
}

export function coachFacts(g: Game): CoachFacts {
  const me = g.players[0];
  const active = me.alive && g.winner === null && !goalAt(g, me);
  const direction = aim(g);
  return {
    active,
    watching: !me.alive && g.watch !== 0 && g.winner === null,
    hasBall: me.ball !== null,
    looseBall: freeBall(g, me) !== undefined,
    canBuy: powers.some((p) => p.cost <= me.energy && !powerBlock(g, p.id)),
    linedUp: g.players.some((p) => {
      if (p.id === 0 || !p.alive || inGoal(g, p)) return false;
      const x = p.x - me.x;
      const z = p.z - me.z;
      const range = Math.hypot(x, z);
      return (
        range > 0 &&
        range < kickRange(false) &&
        (x * direction.x + z * direction.z) / range > Math.cos(0.3)
      );
    }),
  };
}
