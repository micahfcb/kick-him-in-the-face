/** How far a boot travels on the grass at full speed, in units. */
export const STRIDE = { contact: 0.74 };
/** The part of the cycle that a boot stands, for a speed from 0 to 1. A
 * faster player has shorter contacts and longer flights. */
export const stanceAt = (drive: number) => 0.58 - 0.32 * drive;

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
  // The ground passes one contact length during the planted part of the cycle.
  const stride = Math.max(0.68, (STRIDE.contact * target) / stanceAt(target));
  // Retrace the same foot path when backing up. Reflecting the phase and
  // flipping the boot offset moved lifted feet and twisted the torso at once.
  pose.phase = (pose.phase + (reversing ? -1 : 1) *
    (travel * 2 * Math.PI) / stride) % (2 * Math.PI);
}
