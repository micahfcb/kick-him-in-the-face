/** Shortest signed drag arc, including crossing the top of the wheel. */
export function wheelArc(previous: number, next: number) {
  return Math.atan2(Math.sin(next - previous), Math.cos(next - previous));
}

/** Hold upright to run; a half turn reverses. Positive rotation steers right. */
export function wheelInput(angle: number) {
  const x = Math.sin(angle);
  const z = -Math.cos(angle);
  return { x: Math.abs(x) < 0.001 ? 0 : x, z: Math.abs(z) < 0.001 ? 0 : z };
}
