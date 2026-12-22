import { arenaRadius } from "../field.ts";
import { clamp, distance } from "./geometry.ts";
import { shelters } from "./shelters.ts";
import { closing, state, watchPace } from "./state.ts";
import { GOAL_RADIUS, type Game } from "./types.ts";

/** Scheduled boundary radius, now or some seconds ahead. */
export function ringRadius(g: Game, ahead = 0) {
  const shrink = clamp((closing(g) + ahead - 20) / 75, 0, 1);
  return arenaRadius - (arenaRadius - 7) * (shrink * shrink * (3 - 2 * shrink));
}

/** Close the boundary on schedule, but never through an occupied shelter. */
export function shrinkRing(g: Game, dt: number) {
  const s = state(g);
  const pace = watchPace(g);
  // The field stands still for its first 20 seconds. Nobody has to watch that.
  if (pace > 1) s.rush = Math.max(s.rush + dt * (pace - 1), 20 - g.time);
  const scheduledRadius = ringRadius(g);
  const previousRadius = g.radius;
  g.radius = scheduledRadius;
  // An occupied shelter holds its full footprint inside the ring until expiry.
  for (const goal of shelters(g)) {
    if (!(
      goal.remaining > 0 ||
      g.players.some((p) => p.alive && distance(p, goal) <= GOAL_RADIUS)
    ))
      continue;
    g.radius = Math.max(g.radius, Math.hypot(goal.x, goal.z) + GOAL_RADIUS + 1);
    if (g.radius > scheduledRadius + 1e-7) s.ringDelayed = true;
  }
  // Catch up smoothly only after shelter delayed the normal schedule.
  if (s.ringDelayed) {
    g.radius = Math.max(g.radius, previousRadius - 4 * pace * dt);
    if (g.radius <= scheduledRadius + 1e-7) s.ringDelayed = false;
  }
}
