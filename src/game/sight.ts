import type { Game } from "./types.ts";

/** Inside the narrow part of the camera view, which starts well behind the child. */
export function onScreen(g: Game, spot: { x: number; z: number }) {
  const me = g.players[0],
    x = Math.sin(g.yaw),
    z = -Math.cos(g.yaw);
  const dx = spot.x - me.x + x * 14,
    dz = spot.z - me.z + z * 14;
  const depth = dx * x + dz * z;
  return depth > 10 && Math.abs(dx * z - dz * x) < depth * 0.55;
}
