import {
  approach,
  chaseSpin,
  edgeAssist,
  runDemand,
  turnRate,
} from "../motion.ts";
import { aim } from "./aiming.ts";
import { freeBall, kick } from "./balls.ts";
import { clamp, distance } from "./geometry.ts";
import { inGoal } from "./shelters.ts";
import { state } from "./state.ts";
import type { Game, Input, Player } from "./types.ts";

export function move(p: Player, dx: number, dz: number, dt: number, speed: number) {
  const length = Math.hypot(dx, dz);
  p.moving = length > 0.12 && p.freeze <= 0;
  if (!p.moving) return;
  const scale = 1 / Math.max(1, length);
  p.dx = dx / length;
  p.dz = dz / length;
  const pace = p.shrink > 0 ? 1.25 : 1;
  p.x += dx * scale * dt * speed * pace;
  p.z += dz * scale * dt * speed * pace;
}

/** Turn the player's thumb, wheel, tilt or keys into steering, running and kicks. */
export function controlPlayer(g: Game, p: Player, input: Input, dt: number) {
  const s = state(g);
  const steer = clamp(Number.isFinite(input.x) ? input.x : 0, -1, 1);
  const automaticStop = input.auto && inGoal(g, p) && Math.abs(steer) < 0.15;
  const throttle = automaticStop
    ? 0
    : -clamp(Number.isFinite(input.z) ? input.z : 0, -1, 1);
  let drive = automaticStop ? 0 : runDemand(steer, throttle);
  let spin = 0;
  if (p.freeze <= 0) {
    const assist = inGoal(g, p)
      ? 0
      : edgeAssist(p.x, p.z, g.radius - 0.85, g.yaw, drive, steer);
    g.yaw += (turnRate(steer) + assist) * dt;
    if (
      input.chase &&
      p.ball === null &&
      Math.hypot(steer, throttle) < 0.15
    ) {
      const b = freeBall(g, p);
      if (b && distance(b, p) > 0.65) {
        const route = b;
        const desired = Math.atan2(route.x - p.x, -(route.z - p.z));
        const delta = Math.atan2(
          Math.sin(desired - g.yaw),
          Math.cos(desired - g.yaw),
        );
        spin = chaseSpin(s.spin, delta, dt);
        g.yaw += spin * dt;
        drive = 0.2 + 0.8 * Math.max(0, Math.cos(delta));
      }
    }
  }
  s.spin = spin;
  g.yaw = Math.atan2(Math.sin(g.yaw), Math.cos(g.yaw));
  const forward = { x: Math.sin(g.yaw), z: -Math.cos(g.yaw) };
  s.drive = p.freeze > 0 || automaticStop ? 0 : approach(s.drive, drive, dt);
  move(
    p,
    forward.x * s.drive,
    forward.z * s.drive,
    dt,
    p.speed > 0 ? 8.5 : 5.78,
  );
  // Backing up keeps the body, camera and next kick facing forwards.
  p.dx = forward.x;
  p.dz = forward.z;
  if (input.kick) kick(g, p, aim(g));
}
