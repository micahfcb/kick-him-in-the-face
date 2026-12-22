import { arenaRadius } from "../field.ts";
import { settle } from "../navigation.ts";
import { distance } from "./geometry.ts";
import { hit } from "./knockouts.ts";
import { inGoal } from "./shelters.ts";
import { emit, random } from "./state.ts";
import { playerScale, type Game, type Pickup } from "./types.ts";

/** Count down trap arming and lifetimes, and retire items outside the ring. */
export function agePickups(g: Game, dt: number) {
  for (const item of g.pickups) {
    if (item.arm !== undefined) item.arm = Math.max(0, item.arm - dt);
    if (item.life !== undefined) item.life -= dt;
  }
  // Retire pickups outside the shrinking field.
  g.pickups = g.pickups.filter(
    (item) =>
      Math.hypot(item.x, item.z) <= g.radius - 2 &&
      (item.life === undefined || item.life > 0),
  );
}

/** Give each touched gift or trap to the first player in reach. */
export function collectPickups(g: Game) {
  for (let i = g.pickups.length - 1; i >= 0; i--) {
    const item = g.pickups[i];
    for (const p of g.players)
      if (
        p.alive &&
        distance(p, item) <
          (item.kind === "gift"
            ? p.magnet > 0
              ? 12
              : 1.6 * Math.max(1, playerScale(p))
            : 0.45 + 0.65 * playerScale(p)) &&
        (item.kind !== "trap" || ((item.arm ?? 0) <= 0 && !inGoal(g, p)))
      ) {
        if (item.kind === "gift") {
          p.energy += 2;
          emit(g, "pickup", p, "+2 energy!");
        } else {
          emit(g, "trap", p, "Car trap!");
          hit(g, p, null, "Caught by a car trap", "trap");
        }
        g.pickups.splice(i, 1);
        break;
      }
  }
}

/** Try to place one replacement gift, then keep every item inside the ring. */
export function dropGift(g: Game) {
  if (
    g.pickups.length <
    Math.max(3, Math.floor(90 * (g.radius / arenaRadius) ** 2))
  ) {
    // Leave room to pick up one parcel at a time. A random replacement
    // must not hide a trap or stack on top of a Gift Rush reward.
    for (let attempt = 0; attempt < 6; attempt++) {
      const item: Pickup = {
        x: (random(g) * 2 - 1) * (g.radius - 3) * 0.65,
        z: (random(g) * 2 - 1) * (g.radius - 3) * 0.65,
        kind: "gift",
      };
      if (g.pickups.some((other) => distance(item, other) < 3.2)) continue;
      if (g.players.some((p) => p.alive && distance(item, p) < 2)) continue;
      g.pickups.push(item);
      break;
    }
  }
  for (const item of g.pickups)
    Object.assign(item, settle(item.x, item.z, 0.7, g.radius - 2));
}
