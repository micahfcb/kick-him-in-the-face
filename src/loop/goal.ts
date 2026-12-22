import { powers } from "../game.ts";
import type { Game, Power } from "../game.ts";

const costOf = (id: Power) => powers.find((p) => p.id === id)!.cost;

/** Any power that costs more than the player has can be saved for. */
export const costsTooMuch = (g: Game, id: Power) =>
  costOf(id) > g.players[0].energy;

/** Tapping the goal again clears it. Another power replaces it. */
export function chooseGoal(current: Power | null, id: Power) {
  return current === id ? null : id;
}

/** How far the player's energy is toward the goal. */
export function goalProgress(energy: number, id: Power) {
  const cost = costOf(id);
  return { cost, fill: Math.min(1, energy / cost), ready: energy >= cost };
}
