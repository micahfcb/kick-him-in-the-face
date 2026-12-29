import { trackMotion } from "./aiming.ts";
import { aircraft, projectiles } from "./aircraft.ts";
import { balls } from "./balls.ts";
import { cars, spawnCar } from "./cars.ts";
import { crates, noteAction } from "./crates.ts";
import { contain } from "./geometry.ts";
import { checkWinner } from "./knockouts.ts";
import { controlPlayer } from "./movement.ts";
import { agePickups, collectPickups, dropGift } from "./pickups.ts";
import { handPowers } from "./powers.ts";
import { trackRim } from "./rim.ts";
import { shrinkRing } from "./ring.ts";
import { bot } from "./rivals.ts";
import { activateGoal, inGoal, updateGoal } from "./shelters.ts";
import { closing, state } from "./state.ts";
import type { Game, Input } from "./types.ts";

/** One physics step. The order below is part of the rules. */
function tick(g: Game, input: Input, dt: number) {
  if (g.winner !== null) return;
  g.time += dt;
  const s = state(g),
    seen = g.events.length;
  trackMotion(g, dt);
  trackRim(g, dt);
  shrinkRing(g, dt);
  updateGoal(g, dt);
  g.ice = Math.max(0, g.ice - dt);
  g.slow = Math.max(0, g.slow - dt);
  const hazardDt = dt * (g.slow > 0 ? 0.4 : 1);
  for (const p of g.players) {
    p.armor = Math.max(0, p.armor - dt);
    p.grow = Math.max(0, p.grow - dt);
    p.shrink = Math.max(0, p.shrink - dt);
    p.magnet = Math.max(0, p.magnet - dt);
    p.ghost = Math.max(0, p.ghost - dt);
    p.speed = Math.max(0, p.speed - dt);
    p.freeze = Math.max(0, p.freeze - dt);
    s.immunity[p.id] = Math.max(0, s.immunity[p.id] - dt);
    if (!p.alive) continue;
    if (p.id > 0) {
      bot(g, p, hazardDt);
      continue;
    }
    controlPlayer(g, p, input, dt);
  }
  // Entry is protected during the same tick, before any attack resolves.
  activateGoal(g);
  for (const p of g.players)
    if (p.alive && !inGoal(g, p)) contain(p, 0.7, g.radius - 0.85, dt);
  agePickups(g, dt);
  balls(g, dt, hazardDt);
  if (g.winner !== null) return;
  cars(g, hazardDt);
  aircraft(g, hazardDt);
  projectiles(g, hazardDt);
  handPowers(g, dt);
  if (g.winner !== null) return;
  crates(g, dt);
  collectPickups(g);
  if (closing(g) >= s.nextCar) {
    if (g.cars.length < 7) spawnCar(g);
    s.nextCar += 10;
  }
  if (g.time >= s.nextGift) {
    dropGift(g);
    s.nextGift += 1.5;
  }
  checkWinner(g);
  noteAction(g, seen);
}

/** Advance up to .25 seconds per call. Subdivide frame time for collision checks. */
export function step(g: Game, input: Input, dt: number): void {
  if (!Number.isFinite(dt) || dt <= 0 || g.winner !== null) return;
  const duration = Math.min(dt, 0.25),
    count = Math.ceil(duration / (1 / 90));
  for (let i = 0; i < count && g.winner === null; i++)
    tick(
      g,
      i === 0
        ? input
        : {
            ...input,
            kick: false,
          },
      duration / count,
    );
}
