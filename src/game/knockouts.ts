import { inGoal } from "./shelters.ts";
import { emit, state } from "./state.ts";
import type { Game, Player } from "./types.ts";

/** Cup points for surviving to the podium. These never grant round energy. */
export function placementBonus(place: number): number {
  return place === 1 ? 3 : place === 2 ? 2 : place === 3 ? 1 : 0;
}

export function checkWinner(g: Game) {
  if (g.winner !== null) return;
  const alive = g.players.filter((p) => p.alive);
  if (alive.length === 1) {
    const p = alive[0];
    g.winner = p.id;
    p.place = 1;
    p.score += placementBonus(1);
    p.moving = false;
    p.windup = 0;
    p.windupDir = null;
    emit(g, "win", p, "Round won! +3");
  }
}

export function hit(
  g: Game,
  p: Player,
  shooter: number | null,
  cause: string,
  outBy: NonNullable<Player["outBy"]> = "ball",
): boolean {
  if (
    !p.alive ||
    inGoal(g, p) ||
    p.armor > 0 ||
    g.winner !== null ||
    state(g).immunity[p.id] > 0
  )
    return false;
  if (p.shield) {
    p.shield = false;
    state(g).immunity[p.id] = 1.2;
    emit(g, "power", p, "Shield saved you!");
    return false;
  }
  if (p.grow > 0) {
    p.grow = 0;
    state(g).immunity[p.id] = 1.2;
    emit(g, "power", p, "Giant saved you!");
    return false;
  }
  p.place = g.players.filter((q) => q.alive).length;
  p.score += placementBonus(p.place);
  p.alive = false;
  p.outBy = outBy;
  p.moving = false;
  p.windup = 0;
  p.windupDir = null;
  if (p.id === 0) state(g).outAt = g.time;
  else if (shooter === 0) state(g).knockouts++;
  if (p.ball !== null) {
    const b = g.balls[p.ball];
    if (b) {
      b.owner = null;
      b.holder = null;
      b.hot = false;
      b.x = p.x;
      b.z = p.z;
      b.vx = 0;
      b.vz = 0;
    }
    p.ball = null;
  }
  if (shooter !== null && shooter !== p.id && g.players[shooter]) {
    g.players[shooter].score++;
    g.players[shooter].energy++;
    emit(g, "pickup", g.players[shooter], "+1 point! +1 energy");
  }
  if (p.id === 0) g.cause = cause;
  // This is the last message shown for a hit. Keep the reward and the team together.
  const notice =
    shooter === 0
      ? `${p.name} out! +1 point +1 energy`
      : shooter === null && p.id !== 0
        ? `A ${outBy === "plane" ? "laser" : outBy} caught ${p.name}!`
        : cause;
  emit(g, "out", p, notice, shooter ?? -1);
  checkWinner(g);
  return true;
}
