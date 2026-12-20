/** Ground movement is an unobstructed XZ plane with a circular arena edge. */
export type Point = { x: number; z: number };
export function settle(
  x: number,
  z: number,
  _padding: number,
  radius = Infinity,
): Point {
  const d = Math.hypot(x, z);
  const scale = Math.min(1, Math.max(0, radius) / Math.max(d, 1e-9));
  return { x: x * scale, z: z * scale };
}
