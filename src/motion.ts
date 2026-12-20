/** Map thumb travel to running speed without switching modes at a hard sideways threshold. */
export function runDemand(turn: number, throttle: number) {
  const sideways = 0.54 * Math.abs(turn);
  const fade = Math.max(0, 1 - Math.abs(throttle) / (throttle < 0 ? 0.46 : 1));
  return throttle + sideways * fade;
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
    Math.max(0, 2.05 * proximity * Math.min(1, out * 3) - Math.abs(turn) * 1.5)
  );
}

export function gait(initialPhase: number) {
  return {
    phase: initialPhase,
    strength: 0,
    reverse: false,
    direction: 1,
    travel: 0,
    initialized: false,
  };
}

/** Track distance on the grass. Render frames, the simulation and the player
 * may all run at different rates. Teleporting or being frozen is not a stride. */
export function advanceGait(
  pose: ReturnType<typeof gait>,
  dx: number,
  dz: number,
  facingX: number,
  facingZ: number,
  dt: number,
  moving: boolean,
) {
  const distance = Math.hypot(dx, dz);
  const travel =
    pose.initialized && moving && dt > 0 && distance < Math.max(0.8, dt * 12)
      ? distance
      : 0;
  pose.initialized = true;
  pose.travel = travel;
  if (dt <= 0) return;
  const reversing =
    travel > 0.0001 ? dx * facingX + dz * facingZ < 0 : pose.reverse;
  const speed = travel / dt;
  const target = Math.min(1, speed / 5.78);
  pose.reverse = reversing;
  pose.direction += ((reversing ? -1 : 1) - pose.direction) *
    (1 - Math.exp(-dt * 21));
  pose.strength +=
    (target - pose.strength) *
    (1 - Math.exp(-dt * (target > pose.strength ? 21 : 27)));
  if (pose.strength < 0.002) pose.strength = 0;
  // The foot travels .86 units during the planted fraction of a full run.
  const stride = Math.max(0.68, (0.86 * target) / (0.58 - 0.23 * target));
  // Retrace the same foot path when backing up. Reflecting the phase and
  // flipping the boot offset moved lifted feet and twisted the torso at once.
  pose.phase = (pose.phase + (reversing ? -1 : 1) *
    (travel * 2 * Math.PI) / stride) % (2 * Math.PI);
}
