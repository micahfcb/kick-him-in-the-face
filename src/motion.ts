/** Map thumb travel to running speed without switching modes at a hard sideways threshold. */
export function runDemand(turn: number, throttle: number) {
  const sideways = 0.54 * Math.abs(turn);
  const fade = Math.max(0, 1 - Math.abs(throttle) / (throttle < 0 ? 0.46 : 1));
  return throttle + sideways * fade;
}

/** Turning speed in radians per second at full deflection. */
const FULL_TURN = 1.8;
/** One curve for touch, wheel, tilt and keys. A soft middle keeps small corrections easy. */
export function turnRate(turn: number) {
  const size = Math.abs(turn);
  return turn * (1.25 + (FULL_TURN - 1.25) * size * size);
}

/** Turn toward a ball during a chase: ease in, cap the speed, ease out. */
const CHASE_TURN = 4;
export function chaseSpin(spin: number, delta: number, dt: number) {
  const wanted = Math.max(-CHASE_TURN, Math.min(CHASE_TURN, delta * 6));
  return spin + Math.max(-16 * dt, Math.min(16 * dt, wanted - spin));
}

/** Ease in under a tenth of a second. Braking is deliberately faster. */
export function approach(current: number, target: number, dt: number) {
  const rate =
    current * target < 0 ? 30 : Math.abs(target) < Math.abs(current) ? 18 : 10;
  return current + Math.max(-dt * rate, Math.min(dt * rate, target - current));
}

/** Help a runner who is pressing out into the ring round the touchline.
 * Steer toward the nearer tangent, respecting the player's chosen turn.
 * Chase, standing still, and aiming back onto the field need no assistance.
 */
export function edgeAssist(
  x: number,
  z: number,
  limit: number,
  yaw: number,
  drive: number,
  turn: number,
) {
  const r = Math.hypot(x, z);
  if (Math.abs(drive) < 0.12 || r < 1 || r < limit - 3.8) return 0;
  const dx = Math.sin(yaw) * Math.sign(drive),
    dz = -Math.cos(yaw) * Math.sign(drive);
  const out = (dx * x + dz * z) / r;
  if (out <= 0) return 0;
  const tangent = (x * dz - z * dx) / r;
  const side =
    Math.abs(turn) > 0.08 ? Math.sign(turn) : Math.sign(tangent) || 1;
  const proximity = Math.min(1, (r - limit + 3.8) / 3.8);
  return (
    side *
    Math.max(0, 2.05 * proximity * Math.min(1, out * 3) - turnRate(Math.abs(turn)))
  );
}
