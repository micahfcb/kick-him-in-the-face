import { goalAt, LASER_RADIUS } from "../game.ts";
import type { Game } from "../game.ts";
import { laserOnRimPath } from "../game/rim.ts";

export type Danger =
  | { kind: "laser" }
  | { kind: "car" }
  /** Nearby cars wake up in `wait` seconds. */
  | { kind: "parked"; wait: number }
  | null;

/** The most urgent threat near the player, for the HUD text and the voice. */
export function dangerNear(g: Game, reach = 24): Danger {
  const me = g.players[0];
  if (!me.alive || g.winner !== null || goalAt(g, me)) return null;
  const laser = g.shots.some(
    (s) =>
      s.kind === "laser" &&
      (Math.hypot(s.tx - me.x, s.tz - me.z) < LASER_RADIUS + 5 ||
        laserOnRimPath(g, me, s)),
  );
  if (laser) return { kind: "laser" };
  if (g.ice > 0) return null;
  const cars = g.cars.filter(
    (c) => Math.hypot(c.x - me.x, c.z - me.z) < reach,
  );
  if (cars.some((c) => c.warning <= 0)) return { kind: "car" };
  const wait = Math.min(...cars.map((c) => c.warning));
  return Number.isFinite(wait) ? { kind: "parked", wait } : null;
}
