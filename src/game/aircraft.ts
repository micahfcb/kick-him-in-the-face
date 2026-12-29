import { clamp, direction, distance } from "./geometry.ts";
import { hit } from "./knockouts.ts";
import { LASER_STRIKE_TAIL, predictRim } from "./rim.ts";
import { inGoal, shelters } from "./shelters.ts";
import { emit, state } from "./state.ts";
import {
  GOAL_RADIUS,
  LASER_RADIUS,
  type Flight,
  type Game,
  type Shot,
} from "./types.ts";

const LASER_WARNING = 3.2;

const shotOrigins = new WeakMap<Shot, { x: number; z: number; y: number }>();
const beamFlights = new WeakMap<Shot, Flight>();

const flightStates = new WeakMap<
  Flight,
  { age: number; trap: number; laser: boolean; distance: number }
>();
function safeLanding(g: Game, point: { x: number; z: number }): boolean {
  return (
    Math.hypot(point.x, point.z) < g.radius - 2 &&
    g.players.every((p) => !p.alive || distance(p, point) > 4) &&
    g.crates.every((crate) => distance(crate, point) > 5) &&
    shelters(g).every((goal) => distance(goal, point) > GOAL_RADIUS + 2)
  );
}

export function launchTrap(
  g: Game,
  source: { x: number; z: number; y?: number },
  target: { x: number; z: number },
  duration: number,
) {
  if (!safeLanding(g, target)) return;
  const shot: Shot = {
    x: source.x,
    z: source.z,
    y: source.y ?? 1.2,
    tx: target.x,
    tz: target.z,
    kind: "trap",
    remaining: duration,
    duration,
  };
  shotOrigins.set(shot, { x: shot.x, z: shot.z, y: shot.y });
  g.shots.push(shot);
}

export function aircraft(g: Game, dt: number) {
  const s = state(g);
  if (g.time >= s.nextFlight && g.time < 78) {
    const me = g.players[0].alive
      ? g.players[0]
      : (g.players.find((p) => p.alive) ?? g.players[0]);
    const side = Math.floor(s.nextFlight / 14) % 2 ? -1 : 1;
    const yaw = me.id === 0 ? g.yaw : Math.atan2(me.dx, -me.dz);
    const forward = { x: Math.sin(yaw), z: -Math.cos(yaw) };
    const right = { x: Math.cos(yaw), z: Math.sin(yaw) };
    // Cross the current view at a readable height. Forward drift keeps the
    // plane above a running player's horizon throughout the central flyby.
    const heading = direction(
      right.x * side + forward.x * 0.3,
      right.z * side + forward.z * 0.3,
    );
    g.flights.push({
      x: me.x + forward.x * 38 - right.x * 48 * side,
      z: me.z + forward.z * 38 - right.z * 48 * side,
      y: 11,
      dx: heading.x,
      dz: heading.z,
    });
    s.nextFlight = g.time + 14;
  }
  for (const plane of g.flights) {
    let f = flightStates.get(plane);
    if (!f) {
      f = { age: 0, trap: 1, laser: false, distance: 0 };
      flightStates.set(plane, f);
    }
    f.age += dt;
    f.distance += 12 * dt;
    plane.x += plane.dx * 12 * dt;
    plane.z += plane.dz * 12 * dt;
    if (f.age >= f.trap) {
      launchTrap(
        g,
        plane,
        { x: plane.x + plane.dx * 11, z: plane.z + plane.dz * 11 },
        1.8,
      );
      f.trap += 2.6;
    }
    if (!f.laser && f.age >= 1.8) {
      f.laser = true;
      const exposed = g.players.filter(
        (p) => p.alive && !inGoal(g, p) && (g.time >= 30 || p.id !== 0),
      );
      // A fixed, generous warning zone can be escaped even without a speed power.
      const target = exposed.sort(
        (a, b) => distance(plane, a) - distance(plane, b),
      )[0];
      if (target) {
        const point = predictRim(g, target, LASER_WARNING - LASER_STRIKE_TAIL) ?? target;
        const shot: Shot = {
          x: plane.x,
          z: plane.z,
          y: plane.y,
          tx: point.x,
          tz: point.z,
          kind: "laser",
          remaining: LASER_WARNING,
          duration: LASER_WARNING,
        };
        beamFlights.set(shot, plane);
        g.shots.push(shot);
        emit(g, "power", target, "Laser warning! Leave the red circle");
      }
    }
  }
  g.flights = g.flights.filter(
    (plane) => (flightStates.get(plane)?.distance ?? 0) < 110,
  );
}

export function projectiles(g: Game, dt: number) {
  for (const shot of g.shots) {
    shot.remaining = Math.max(0, shot.remaining - dt);
    if (shot.kind === "laser") {
      const plane = beamFlights.get(shot);
      if (plane) {
        shot.x = plane.x;
        shot.z = plane.z;
        shot.y = plane.y;
      }
      if (shot.remaining <= LASER_STRIKE_TAIL) {
        for (const p of g.players) {
          if (
            p.alive &&
            distance(p, { x: shot.tx, z: shot.tz }) <= LASER_RADIUS
          ) {
            if (hit(g, p, null, "Beamed up by an airplane laser", "plane"))
              p.lifted = true;
            if (g.winner !== null) return;
          }
        }
      }
    } else {
      let origin = shotOrigins.get(shot);
      if (!origin) {
        origin = { x: shot.x, z: shot.z, y: shot.y };
        shotOrigins.set(shot, origin);
      }
      const t = clamp(
        1 - shot.remaining / Math.max(0.001, shot.duration),
        0,
        1,
      );
      shot.x = origin.x + (shot.tx - origin.x) * t;
      shot.z = origin.z + (shot.tz - origin.z) * t;
      shot.y = origin.y * (1 - t) + Math.sin(Math.PI * t) * 3;
      if (shot.remaining <= 0 && safeLanding(g, { x: shot.tx, z: shot.tz })) {
        g.pickups.push({
          x: shot.tx,
          z: shot.tz,
          kind: "trap",
          arm: 1.3,
          life: 16,
        });
      }
    }
  }
  g.shots = g.shots.filter((shot) => shot.remaining > 0);
}
