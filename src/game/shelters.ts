import { settle } from "../navigation.ts";
import { direction, distance } from "./geometry.ts";
import { closing, emit } from "./state.ts";
import { GOAL_RADIUS, type Game, type Goal, type Player } from "./types.ts";

/** Keep the primary shelter alias compatible with saved games and callers. */
export function shelters(g: Game): Goal[] {
  return g.goal ? [g.goal, ...g.goals.slice(1)] : [];
}

/** Protection starts on entry, even before the next simulation tick. */
export function goalAt(g: Game, p: { x: number; z: number }): Goal | undefined {
  return shelters(g).find((goal) => distance(goal, p) <= GOAL_RADIUS);
}

export function inGoal(g: Game, p: Player): boolean {
  return p.alive && goalAt(g, p) !== undefined;
}

function relocateGoal(g: Game, old: Goal): Goal {
  const opposite = direction(-old.x, -old.z);
  let best = opposite,
    clearance = -Infinity;
  for (const angle of [0, -0.65, 0.65, -1.3, 1.3]) {
    const v = {
      x: opposite.x * Math.cos(angle) - opposite.z * Math.sin(angle),
      z: opposite.x * Math.sin(angle) + opposite.z * Math.cos(angle),
    };
    const point = { x: v.x * (g.radius - 8), z: v.z * (g.radius - 8) };
    const gap = Math.min(
      ...g.players.filter((p) => p.alive).map((p) => distance(p, point)),
      ...shelters(g)
        .filter((goal) => goal !== old)
        .map((goal) => distance(goal, point) - 12),
    );
    if (gap > clearance) {
      best = v;
      clearance = gap;
    }
  }
  return {
    x: best.x * (g.radius - 8),
    z: best.z * (g.radius - 8),
    remaining: 0,
  };
}

export function activateGoal(g: Game): boolean {
  let activated = false;
  for (const goal of shelters(g)) {
    if (
      goal.remaining > 0 ||
      !g.players.some((p) => p.alive && distance(goal, p) <= GOAL_RADIUS)
    )
      continue;
    goal.remaining = 11;
    const me = g.players[0];
    if (distance(goal, me) <= GOAL_RADIUS)
      emit(g, "power", me, "Safe goal! 11s");
    activated = true;
  }
  return activated;
}

export function updateGoal(g: Game, dt: number) {
  const current = shelters(g);
  const next: Goal[] = [];
  for (let index = 0; index < current.length; index++) {
    const goal = current[index];
    const retire =
      g.radius <= 18 ||
      closing(g) >= 80 ||
      (index > 0 && (closing(g) >= 65 || g.radius < 36));
    if (goal.remaining > 0) {
      goal.remaining = Math.max(0, goal.remaining - dt);
      if (goal.remaining < 1e-7) {
        if (!retire) next.push(relocateGoal(g, goal));
      } else next.push(goal);
    } else if (!retire) {
      // Honor entrants before moving an unused shelter with the ring.
      if (!g.players.some((p) => p.alive && distance(goal, p) <= GOAL_RADIUS))
        Object.assign(goal, settle(goal.x, goal.z, 0, g.radius - 8));
      next.push(goal);
    }
  }
  g.goals = next;
  g.goal = next[0] ?? null;
  activateGoal(g);
}
