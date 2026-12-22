import { launchTrap } from "./aircraft.ts";
import { clamp, contain, direction, distance } from "./geometry.ts";
import { hit } from "./knockouts.ts";
import { closing, emit, random, state } from "./state.ts";
import type { Car, Game } from "./types.ts";
import { vehicleGap } from "./vehicle-body.ts";

export function spawnCar(g: Game) {
  const alive = g.players.filter((p) => p.alive);
  if (alive.length < 2) return;
  // Early cars pressure bots first; the user gets a clear warning before pursuit.
  const options =
    g.time < 28 - (clamp(g.round, 1, 3) - 1) * 2
      ? alive.filter((p) => p.id !== 0)
      : alive;
  const uncovered = options.filter(
    (p) => !g.cars.some((c) => c.target === p.id),
  );
  const pool = uncovered.length ? uncovered : options;
  const target = pool[Math.floor(random(g) * pool.length)] ?? alive[0];
  // Enter beyond the ring with a visible warning.
  const axis = random(g) < 0.5;
  const sign = (axis ? target.x : target.z) < 0 ? -1 : 1;
  const x = axis ? sign * (g.radius + 4) : 0;
  const z = axis ? 0 : sign * (g.radius + 4);
  const v = direction(target.x - x, target.z - z);
  g.cars.push({
    variant: (["sport", "truck", "van"] as const)[state(g).carSpawns++ % 3],
    x,
    z,
    dx: v.x,
    dz: v.z,
    warning: 2.3,
    target: target.id,
  });
}

const carWarnings = new WeakMap<Car, Set<number>>();
const trapDrops = new WeakMap<Car, number>();
const iced = new WeakSet<Car>();
/** Seconds since a vehicle turned red. It needs PULL_AWAY to reach full speed. */
const redTime = new WeakMap<Car, number>();
const PULL_AWAY = 0.8;

/** Space that an amber vehicle clears before it may turn red. */
const ROOM = 1.2;
/** An amber vehicle rolls back from anybody it touches, and stays amber until
 * it is clear. So nobody is knocked out at the instant it turns red. */
function rollBack(g: Game, c: Car, dt: number): boolean {
  let near = ROOM,
    along = 0;
  for (const p of g.players) {
    const gap = p.alive ? vehicleGap(c, p) : Infinity;
    if (gap >= near) continue;
    near = gap;
    along = (p.x - c.x) * c.dx + (p.z - c.z) * c.dz;
  }
  if (near === ROOM) return false;
  const roll = (along < 0 ? 4 : -4) * dt;
  c.x += c.dx * roll;
  c.z += c.dz * roll;
  contain(c, 1.25, g.radius + 8, dt);
  return true;
}

/** Speed of a red vehicle toward its target. */
export function vehicleSpeed(g: Game, c: Car): number {
  const p = g.players[c.target],
    v = direction(p.x - c.x, p.z - c.z),
    level = clamp(g.round, 1, 3) - 1;
  return (
    Math.max(
      distance(c, p) > 22 ? 7 : 0,
      1.8 +
        level * 0.2 +
        Math.min(
          8.4,
          Math.max(0, closing(g) - (48 - level * 2)) * (0.2 + level * 0.025),
        ),
    ) *
    // The last three units of open space are slower, which leaves time to step aside.
    clamp((vehicleGap(c, p) + 1.25) / 3, 0.2, 1) *
    clamp((redTime.get(c) ?? 0) / PULL_AWAY, 0.15, 1) *
    Math.max(0.2, c.dx * v.x + c.dz * v.z)
  );
}

export function cars(g: Game, dt: number) {
  for (let i = 0; i < g.cars.length; i++) {
    const c = g.cars[i];
    if (g.ice > 0) {
      iced.add(c);
      continue;
    }
    // Someone may lean on a frozen vehicle, so a thaw warns again.
    if (iced.delete(c) && c.warning <= 0 && g.players.some((p) => p.alive && vehicleGap(c, p) < ROOM))
      c.warning = 1.3;
    if (c.warning > 0) {
      const clear = !rollBack(g, c, dt);
      c.warning = Math.max(clear ? 0 : 0.01, c.warning - dt);
      redTime.delete(c);
      continue;
    }
    // A distant spawn countdown is easy to miss. Stop and warn again the first
    // time this car approaches each player, before contact can become lethal.
    const warned = carWarnings.get(c) ?? new Set<number>();
    carWarnings.set(c, warned);
    const approaching = g.players.filter(
      (p) => p.alive && !warned.has(p.id) && distance(c, p) < 12,
    );
    if (approaching.length) {
      for (const p of approaching) {
        warned.add(p.id);
        emit(g, "power", p, "Car nearby! Move away before it turns red");
      }
      c.warning = 1.8;
      continue;
    }
    if (!g.players[c.target]?.alive) {
      const alive = g.players.filter((p) => p.alive);
      if (alive.length <= 1) return;
      const target = alive.reduce((a, b) =>
        distance(c, a) < distance(c, b) ? a : b,
      );
      c.target = target.id;
      c.warning = 1.4;
      continue;
    }
    const p = g.players[c.target];
    const v = direction(p.x - c.x, p.z - c.z);
    // Steering tightens with time; actual contact, never a timer, eliminates players.
    const delta = Math.atan2(c.dx * v.z - c.dz * v.x, c.dx * v.x + c.dz * v.z);
    const turn = clamp(
      delta,
      -dt * (closing(g) > 65 ? 6 : 1.8),
      dt * (closing(g) > 65 ? 6 : 1.8),
    );
    const forward = {
      x: c.dx * Math.cos(turn) - c.dz * Math.sin(turn),
      z: c.dx * Math.sin(turn) + c.dz * Math.cos(turn),
    };
    c.dx = forward.x;
    c.dz = forward.z;
    redTime.set(c, (redTime.get(c) ?? 0) + dt);
    const speed = vehicleSpeed(g, c);
    c.x += c.dx * speed * dt;
    c.z += c.dz * speed * dt;
    contain(c, 1.25, g.radius + 8, dt);
    const nextDrop = trapDrops.get(c) ?? g.time + 3;
    trapDrops.set(c, nextDrop);
    if (g.time >= nextDrop) {
      const point = { x: c.x + c.dx * 10, z: c.z + c.dz * 10 };
      // The projectile and blinking landing give time to avoid each trap.
      launchTrap(g, c, point, 1.1);
      trapDrops.set(c, g.time + 4 + random(g) * 2);
    }
    for (const q of g.players)
      if (
        q.alive &&
        q.ghost <= 0 &&
        vehicleGap(c, q) < 0
      ) {
        const guarded = q.shield || q.grow > 0;
        hit(g, q, null, "Caught by a chasing car", "car");
        if (guarded) {
          c.warning = 1.3;
          const away = direction(c.x - q.x, c.z - q.z);
          c.x += away.x * 2;
          c.z += away.z * 2;
        }
        if (g.winner !== null) return;
      }
  }
}
