import { ringRadius } from "./ring.ts";
import { LASER_RADIUS, type Game, type Player, type Shot } from "./types.ts";

type Run = {
  x: number;
  z: number;
  seconds: number;
  side: number;
  angular: number;
  radial: number;
  dt: number;
};

export const LASER_STRIKE_TAIL = 0.45;
const MAX_SPEED = 15;
const runs = new WeakMap<Game, WeakMap<Player, Run>>();

/** A plane can lead a steady runner along the rim. Turns and jumps break the run. */
export function trackRim(g: Game, dt: number) {
  let players = runs.get(g);
  if (!players) {
    players = new WeakMap();
    runs.set(g, players);
  }
  for (const p of g.players) {
    if (!p.alive || p.freeze > 0) {
      players.delete(p);
      continue;
    }
    const run = players.get(p);
    if (!run) {
      players.set(p, { x: p.x, z: p.z, seconds: 0, side: 0, angular: 0, radial: 0, dt });
      continue;
    }
    const radius = Math.hypot(p.x, p.z);
    const dx = (p.x - run.x) / dt,
      dz = (p.z - run.z) / dt;
    const across = radius > 1 ? (p.x * dz - p.z * dx) / radius : 0;
    if (radius < g.radius - 4.2 || Math.abs(across) < 2.8 || Math.hypot(dx, dz) > MAX_SPEED) {
      run.seconds = 0;
      run.side = 0;
    } else {
      const side = Math.sign(across);
      const fresh = run.side !== side || run.seconds === 0;
      const follow = Math.min(1, dt * 8);
      const angular = across / radius;
      const radial = (radius - Math.hypot(run.x, run.z)) / dt;
      run.seconds = fresh ? dt : run.seconds + dt;
      run.side = side;
      run.angular = fresh ? angular : run.angular + (angular - run.angular) * follow;
      run.radial = fresh ? radial : run.radial + (radial - run.radial) * follow;
    }
    run.x = p.x;
    run.z = p.z;
    run.dt = dt;
  }
}

export function predictRim(g: Game, p: Player, seconds: number) {
  const run = runs.get(g)?.get(p);
  if (!run || run.seconds < 2 || !p.alive || p.freeze > 0) return;
  // A power can move the player before the next motion sample.
  if (Math.hypot(p.x - run.x, p.z - run.z) > MAX_SPEED * run.dt) return;
  const radius = Math.hypot(p.x, p.z);
  const next = Math.max(
    5.8,
    Math.min(
      g.radius - 0.85,
      radius + Math.min(0, run.radial) * seconds,
      radius + ringRadius(g, seconds) - ringRadius(g),
    ),
  );
  const angle = Math.atan2(p.z, p.x) + (run.angular * seconds * radius) / ((radius + next) / 2);
  return { x: next * Math.cos(angle), z: next * Math.sin(angle) };
}

/** The circle is already a warning if the current rim path reaches it before contact starts. */
export function laserOnRimPath(g: Game, p: Player, shot: Shot) {
  const time = shot.remaining - LASER_STRIKE_TAIL;
  const end = time > 0 ? predictRim(g, p, time) : undefined;
  if (!end) return false;
  const enters = (seconds: number) => {
    const point = predictRim(g, p, seconds);
    return point && Math.hypot(point.x - shot.tx, point.z - shot.tz) <= LASER_RADIUS;
  };
  if (Math.hypot(end.x - shot.tx, end.z - shot.tz) <= LASER_RADIUS) return true;
  for (let t = 0.25; t < time; t += 0.25)
    if (enters(t)) return true;
  return false;
}
