import {
  coolSpeed,
  hotDrag,
  hotTime,
  kickSpeed,
  launchOffset,
  sideShots,
} from "./flight.ts";
import { contact, contain, distance } from "./geometry.ts";
import { hit } from "./knockouts.ts";
import { inGoal } from "./shelters.ts";
import { emit, state } from "./state.ts";
import {
  playerScale,
  type Ball,
  type Car,
  type Game,
  type Player,
} from "./types.ts";

const tripleShots = new WeakSet<Ball>();

export function kick(
  g: Game,
  p: Player,
  dir: {
    x: number;
    z: number;
  },
) {
  if (p.ball === null || p.freeze > 0 || !p.alive || inGoal(g, p)) return;
  const index = p.ball,
    b = g.balls[index];
  if (!b || b.holder !== p.id) return;
  const giant = p.armed === "thunder",
    triple = p.armed === "triple",
    boomerang = p.armed === "boomerang";
  p.ball = null;
  p.armed = null;
  const speed = kickSpeed(giant);
  const launch = (
    ball: Ball,
    d: {
      x: number;
      z: number;
    },
    i: number,
  ) => {
    Object.assign(ball, {
      x: p.x + d.x * launchOffset,
      z: p.z + d.z * launchOffset,
      vx: d.x * speed,
      vz: d.z * speed,
      owner: p.id,
      holder: null,
      hot: true,
      giant,
    });
    boomerangs.delete(ball);
    if (triple) tripleShots.add(ball);
    else tripleShots.delete(ball);
    state(g).ages[i] = 0;
  };
  launch(b, dir, index);
  if (boomerang) boomerangs.set(b, { owner: p.id, elapsed: 0, returning: false });
  if (triple)
    for (const d of sideShots(dir)) {
      const extra: Ball = {
        ...b,
      };
      // Recycle a dormant loose ball before growing the array.
      let slot = g.balls.findIndex(
        (v, i) =>
          i !== index &&
          v.holder === null &&
          !v.hot &&
          !boomerangs.has(v) &&
          state(g).ages[i] > 10,
      );
      if (slot < 0) slot = g.balls.length;
      g.balls[slot] = extra;
      launch(extra, d, slot);
    }
  emit(
    g, "kick", p,
    giant ? "Thunder kick!" : triple ? "Triple kick!" : boomerang ? "Boomerang kick!" : "",
  );
}

/** Loose, slow and up for grabs. */
export const isFree = (b: Ball) =>
  b.holder === null && !b.hot && !boomerangs.has(b) && Math.hypot(b.vx, b.vz) < 5;

/** The nearest loose ball. Rivals run to it. */
export function nearestBall(g: Game, p: Player): Ball | undefined {
  let nearest: Ball | undefined,
    best = Infinity;
  for (const b of g.balls)
    if (isFree(b)) {
      const d = distance(p, b);
      if (d < best) {
        nearest = b;
        best = d;
      }
    }
  return nearest;
}

function wreck(g: Game, car: Car, b: Ball) {
  const index = g.cars.indexOf(car);
  if (index < 0) return;
  g.cars.splice(index, 1);
  const shooter = g.players[b.owner ?? -1];
  if (shooter) {
    shooter.score++;
    shooter.energy++;
  }
  g.events.push({
    kind: "wreck",
    x: car.x,
    z: car.z,
    player: b.owner ?? -1,
    source: b.owner ?? -1,
    text:
      b.owner === 0
        ? "Vehicle smashed! +1 point! +1 energy"
        : `${shooter?.name ?? "A ball"} smashed a vehicle!`,
  });
}

// Keep return state on the ball itself, so recall/recycling and a new round
// cannot leave callbacks that reclaim a different ball in the same array slot.
export const boomerangs = new WeakMap<
  Ball, { owner: number; elapsed: number; returning: boolean }
>();

function returnBall(g: Game, b: Ball, index: number, dt: number): boolean {
  const flight = boomerangs.get(b);
  if (!flight) return false;
  const p = g.players[flight.owner];
  flight.elapsed += dt;
  if (!p?.alive || p.ball !== null || b.holder !== null || flight.elapsed > 5) {
    boomerangs.delete(b);
    // Never alter another player's held ball, even if possession changed.
    if (b.holder === null) {
      b.hot = false;
      b.giant = false;
      b.vx = b.vz = 0;
    }
    return false;
  }
  if (!flight.returning && flight.elapsed < 1.05 && b.hot) return false;
  if (!flight.returning) {
    flight.returning = true;
    emit(g, "power", p, "Boomerang coming back!");
    g.events[g.events.length - 1].power = "boomerang";
  }
  b.hot = false;
  b.giant = false;
  const dx = p.x - b.x, dz = p.z - b.z;
  const length = Math.hypot(dx, dz), travel = 32 * dt;
  if (length <= Math.max(1, travel)) {
    boomerangs.delete(b);
    b.owner = p.id;
    b.holder = p.id;
    b.vx = b.vz = 0;
    p.ball = index;
    state(g).ages[index] = 0;
    emit(g, "pickup", p, "Boomerang caught!");
  } else {
    b.vx = dx / length * 32;
    b.vz = dz / length * 32;
    b.x += b.vx * dt;
    b.z += b.vz * dt;
  }
  return true;
}

/** How close player 0 must come to a loose ball. Rivals need 1.04. */
export const REACH = 1.9;

export function balls(g: Game, dt: number, hazardDt = dt) {
  const s = state(g);
  for (let index = 0; index < g.balls.length; index++) {
    const b = g.balls[index];
    const ballDt = b.owner === 0 ? dt : hazardDt;
    s.ages[index] = (s.ages[index] ?? 0) + ballDt;
    if (returnBall(g, b, index, ballDt)) continue;
    if (b.holder !== null) {
      const p = g.players[b.holder];
      b.x = p.x + p.dx * 0.9 * playerScale(p);
      b.z = p.z + p.dz * 0.9 * playerScale(p);

      const radial = Math.hypot(b.x, b.z);
      if (radial > g.radius - 0.43) {
        b.x *= (g.radius - 0.43) / radial;
        b.z *= (g.radius - 0.43) / radial;
      }

      continue;
    }
    const start = { x: b.x, z: b.z };
    b.x += b.vx * ballDt;
    b.z += b.vz * ballDt;
    const drag = Math.exp(-ballDt * (b.hot ? hotDrag : 3.8));
    b.vx *= drag;
    b.vz *= drag;
    const edge = g.radius - 0.43;
    const radial = Math.hypot(b.x, b.z);
    if (radial > edge) {
      const nx = b.x / radial,
        nz = b.z / radial;
      b.x = nx * edge;
      b.z = nz * edge;
      const outward = b.vx * nx + b.vz * nz;
      if (outward > 0) {
        b.vx -= 1.5 * outward * nx;
        b.vz -= 1.5 * outward * nz;
      }
      b.hot = false;
    }
    if (!b.hot) contain(b, 0.43, g.radius - 0.43, dt);
    if (s.ages[index] > hotTime(b.giant) || Math.hypot(b.vx, b.vz) < coolSpeed)
      b.hot = false;
    if (!b.hot) b.giant = false;
    if (b.hot) {
      const contacts: { t: number; car?: Car; player?: Player }[] = [];
      for (const car of g.cars) {
        const t = contact(start, b, car, b.giant ? 2.35 : 1.85);
        if (t !== undefined) contacts.push({ t, car });
      }
      for (const p of g.players) {
        if (!p.alive || b.owner === p.id) continue;
        const t = contact(
          start,
          b,
          p,
          (b.giant ? 0.85 : 0.34) + 0.65 * playerScale(p),
        );
        if (t !== undefined) contacts.push({ t, player: p });
      }
      // A nearer player or vehicle always receives the hit first.
      contacts.sort((a, b) => a.t - b.t);
      for (const collision of contacts) {
        if (!b.hot) break;
        let stopped = !b.giant;
        if (collision.car) wreck(g, collision.car, b);
        else if (collision.player) {
          const p = collision.player;
          stopped ||= p.shield || p.grow > 0 || p.armor > 0 || inGoal(g, p);
          const power = b.giant ? "thunder"
            : tripleShots.has(b) ? "triple"
            : boomerangs.has(b) ? "boomerang"
            : undefined;
          const name = power === "thunder" ? "a thunderball"
            : power === "triple" ? "a triple kick"
            : power === "boomerang" ? "a boomerang shot"
            : "a kicked ball";
          const firstEvent = g.events.length;
          if (hit(
            g,
            p,
            b.owner,
            `${g.players[b.owner ?? -1]?.name ?? "A rival"} hit ${p.id === 0 ? "you" : p.name} with ${name}`,
          ) && power) {
            // A winning hit can emit a win after the out event.
            const out = g.events.slice(firstEvent).find((event) => event.kind === "out");
            if (out) out.shotPower = power;
          }
        }
        if (stopped) {
          b.x = start.x + (b.x - start.x) * collision.t;
          b.z = start.z + (b.z - start.z) * collision.t;
          b.hot = false;
          b.giant = false;
          b.vx *= 0.16;
          b.vz *= 0.16;
        }
        if (g.winner !== null) return;
      }
    }
    for (const p of g.players) {
      const d = distance(b, p);
      if (!p.alive) continue;
      if (
        !b.hot &&
        !boomerangs.has(b) &&
        p.ball === null &&
        p.freeze <= 0 &&
        d < (p.id === 0 ? REACH : 1.04) * Math.max(1, playerScale(p)) &&
        Math.hypot(b.vx, b.vz) < 5
      ) {
        if (b.owner !== null && b.owner !== p.id) {
          const previous = g.players[b.owner];
          emit(g, "steal", previous, "Ball stolen! Get another ball");
          emit(g, "steal", p, "You got the ball!");
        } else emit(g, "pickup", p, "Ball ready!");
        b.owner = p.id;
        b.holder = p.id;
        b.vx = 0;
        b.vz = 0;
        p.ball = index;
        break;
      }
    }
  }
}
