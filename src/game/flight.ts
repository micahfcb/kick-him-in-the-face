/** How a kicked ball travels. Kicking, aiming and the aim guide share these numbers. */
export const kickSpeed = (giant: boolean) => (giant ? 16.15 : 19.55);
export const hotTime = (giant: boolean) => (giant ? 3 : 1.6);
export const launchOffset = 1.12;
export const hotDrag = 0.48;
export const coolSpeed = 5;

/** A triple kick sends one ball to each side at this angle in radians. */
const tripleSpread = 0.24;
export const sideShots = ({ x, z }: { x: number; z: number }) =>
  [-tripleSpread, tripleSpread].map((a) => ({
    x: x * Math.cos(a) - z * Math.sin(a),
    z: x * Math.sin(a) + z * Math.cos(a),
  }));

// Integrate the same drag as the ball simulation until the shot cools.
export function kickRange(giant: boolean) {
  const speed = kickSpeed(giant);
  const time = Math.min(hotTime(giant), Math.log(speed / coolSpeed) / hotDrag);
  return launchOffset + (speed * (1 - Math.exp(-hotDrag * time))) / hotDrag;
}
