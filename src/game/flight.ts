/** How a kicked ball travels. Kicking, aiming and the aim guide share these numbers. */
export const kickSpeed = (giant: boolean) => (giant ? 16.15 : 19.55);
export const hotTime = (giant: boolean) => (giant ? 3 : 1.6);
export const launchOffset = 1.12;
export const hotDrag = 0.48;
export const coolSpeed = 5;

// Integrate the same drag as the ball simulation until the shot cools.
export function kickRange(giant: boolean) {
  const speed = kickSpeed(giant);
  const time = Math.min(hotTime(giant), Math.log(speed / coolSpeed) / hotDrag);
  return launchOffset + (speed * (1 - Math.exp(-hotDrag * time))) / hotDrag;
}
