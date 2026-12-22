import { inGoal, playerScale } from "../game.ts";
import type { Game, Player } from "../game.ts";
import { framing } from "../framing.ts";

/** Up to these distances in meters a rival counts as near, then as halfway. */
const NEAR = 15,
  HALFWAY = 35;

export type Whereabouts = {
  id: number;
  /** Clockwise from straight ahead of the child, in radians from -PI to PI. */
  angle: number;
  distance: number;
  reach: "near" | "halfway" | "far";
  /** The child sees this rival on the pitch behind the menu. */
  inView: boolean;
};

/** Half of what the camera shows from side to side, in radians. */
export const halfView = (width: number, height: number) =>
  Math.atan(Math.tan((framing(width, height).fov * Math.PI) / 360) * (width / Math.max(1, height)));

/** Is this rival inside the picture? Uses the same camera as the scene, on flat
 * ground, and asks for the middle of the body. */
function sees(you: Player, ahead: number, right: number, width: number, height: number) {
  const view = framing(width, height),
    size = playerScale(you),
    close = 0.6 + size * 0.4,
    behind = view.behind * 0.7 * close,
    eye = view.eye * 0.8 * close,
    // The camera looks from (-behind, eye) to (view.ahead, view.target).
    pitch = Math.atan2(eye - view.target * size, behind + view.ahead),
    forward = ahead + behind,
    drop = eye - 1.1,
    depth = forward * Math.cos(pitch) + drop * Math.sin(pitch),
    down = drop * Math.cos(pitch) - forward * Math.sin(pitch);
  return (
    depth > 0.5 &&
    Math.abs(down) < depth * Math.tan((view.fov * Math.PI) / 360) &&
    Math.abs(right - 1.65) < depth * Math.tan(halfView(width, height))
  );
}

/** Where a strike can land: rivals in view first, and the nearest first in both
 * groups. Rivals in a safe goal are left out, because the strike cannot hit them. */
export function whereabouts(game: Game, width: number, height: number): Whereabouts[] {
  const you = game.players[0],
    x = Math.sin(game.yaw),
    z = -Math.cos(game.yaw);
  return game.players
    .filter((p) => p.id !== 0 && p.alive && !inGoal(game, p))
    .map((p): Whereabouts => {
      const dx = p.x - you.x,
        dz = p.z - you.z,
        ahead = dx * x + dz * z,
        right = dz * x - dx * z,
        distance = Math.hypot(dx, dz);
      return {
        id: p.id,
        angle: Math.atan2(right, ahead),
        distance,
        reach: distance <= NEAR ? "near" : distance <= HALFWAY ? "halfway" : "far",
        inView: sees(you, ahead, right, width, height),
      };
    })
    .sort((a, b) => Number(b.inView) - Number(a.inView) || a.distance - b.distance || a.id - b.id);
}

const SIDES = [
  "ahead",
  "ahead on the right",
  "on your right",
  "behind on the right",
  "behind you",
  "behind on the left",
  "on your left",
  "ahead on the left",
];
/** The direction in words, for the voice and for screen readers. */
export const side = (angle: number) => SIDES[(Math.round(angle / (Math.PI / 4)) + 8) % 8]!;
