import { launchTrap } from "./aircraft.ts";
import { clamp, contain, direction, distance } from "./geometry.ts";
import { hit } from "./knockouts.ts";
import { closing, emit, random, state } from "./state.ts";
import { playerScale, type Car, type Game } from "./types.ts";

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
export function cars(g: Game, dt: number) {
  for (let i = 0; i < g.cars.length; i++) {
    const c = g.cars[i];
    if (g.ice > 0) continue;
    if (c.warning > 0) {
      c.warning = Math.max(0, c.warning - dt);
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
    const route = p;
    const v = direction(route.x - c.x, route.z - c.z);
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
    const level = clamp(g.round, 1, 3) - 1;
    const speed =
      Math.max(
        distance(c, p) > 22 ? 7 : 0,
        1.8 +
          level * 0.2 +
          Math.min(
            8.4,
            Math.max(0, closing(g) - (48 - level * 2)) * (0.2 + level * 0.025),
          ),
      ) *
      Math.min(1, Math.max(0.2, distance(c, route) / 3)) *
      Math.max(0.2, c.dx * v.x + c.dz * v.z);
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
        distance(c, q) < 0.58 + 0.65 * playerScale(q)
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
