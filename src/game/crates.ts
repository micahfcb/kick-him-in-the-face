import { distance } from "./geometry.ts";
import { ringRadius } from "./ring.ts";
import { shelters } from "./shelters.ts";
import { random, state } from "./state.ts";
import { GOAL_RADIUS, type Crate, type Game } from "./types.ts";

/** Seconds: fall, usual gap, shortest gap, and quiet time that counts as dull. */
const DROP = 5.2;
const RHYTHM = 15;
const SOONEST = 9;
const DULL = 4.5;
const NEAR = 25;

/** Remember when something last happened to, or close to, player 0. */
export function noteAction(g: Game, from: number) {
  const me = g.players[0];
  for (let i = from; i < g.events.length; i++) {
    const e = g.events[i];
    const quiet =
      e.kind === "pickup" || e.kind === "crate" || (e.kind === "power" && e.power);
    if (!quiet && (e.player === 0 || distance(e, me) < NEAR))
      state(g).lastAction = g.time;
  }
}

/** Sky crates float down, then turn into three ordinary gifts. */
export function crates(g: Game, dt: number) {
  const s = state(g);
  for (const crate of g.crates) {
    crate.remaining = Math.max(0, crate.remaining - dt);
    if (crate.remaining > 0) continue;
    const turn = Math.atan2(crate.z, crate.x);
    for (const third of [0, 1, 2]) {
      const angle = turn + (third * Math.PI * 2) / 3;
      g.pickups.push({
        x: crate.x + Math.cos(angle) * 2.1,
        z: crate.z + Math.sin(angle) * 2.1,
        kind: "gift",
      });
    }
    announce(g, crate, 1);
  }
  g.crates = g.crates.filter((crate) => crate.remaining > 0);
  if (g.time < s.nextCrate) {
    // A dull stretch brings the next one forward.
    const dull = g.players[0].alive && g.time - s.lastAction > DULL;
    if (!dull || s.lastCrate === null || g.time < s.lastCrate + SOONEST) return;
  }
  const point = landing(g);
  if (!point) {
    s.nextCrate = g.time + 1;
    return;
  }
  const crate = { ...point, remaining: DROP, duration: DROP };
  g.crates.push(crate);
  announce(g, crate);
  s.lastCrate = g.time;
  s.nextCrate = g.time + RHYTHM;
}

function announce(g: Game, crate: Crate, source?: number) {
  g.events.push({
    kind: "crate",
    x: crate.x,
    z: crate.z,
    player: -1,
    text: "",
    source,
  });
}

/** In front of the player and about as far from the nearest rival, so it is a race. */
function landing(g: Game): { x: number; z: number } | undefined {
  // Relocated goals stand 8 units inside the ring. Stay clear of them, and
  // leave the final showdown without presents.
  const limit = ringRadius(g, DROP) - 8 - 2 * GOAL_RADIUS;
  if (limit < 14) return undefined;
  const alive = g.players.filter((p) => p.alive);
  const me = g.players[0].alive
    ? g.players[0]
    : alive[Math.floor(random(g) * alive.length)];
  if (!me) return undefined;
  const yaw = me.id === 0 ? g.yaw : Math.atan2(me.dx, -me.dz);
  let best: { x: number; z: number } | undefined,
    bestScore = Infinity;
  for (const angle of [0, -0.25, 0.25, -0.5, 0.5, -1, 1, -2, 2, Math.PI])
    for (const d of [18, 15, 22, 12]) {
      const point = {
        x: me.x + Math.sin(yaw + angle) * d,
        z: me.z - Math.cos(yaw + angle) * d,
      };
      if (
        Math.hypot(point.x, point.z) > limit ||
        shelters(g).some((goal) => distance(goal, point) < GOAL_RADIUS + 5) ||
        g.pickups.some(
          (item) => item.kind === "trap" && distance(item, point) < 5,
        ) ||
        g.shots.some(
          (shot) =>
            shot.kind === "trap" &&
            distance({ x: shot.tx, z: shot.tz }, point) < 5,
        )
      )
        continue;
      const rival = Math.min(
        ...alive.filter((p) => p !== me).map((p) => distance(p, point)),
      );
      // A rival who is much nearer spoils the race. One farther away only softens it.
      const race =
        rival < d ? (d - rival) * 1.5 : Math.min(12, rival - d) * 0.5;
      const score = race + Math.abs(angle) * 8 + Math.abs(d - 18) * 0.3;
      if (score < bestScore) {
        bestScore = score;
        best = point;
      }
    }
  return best;
}
