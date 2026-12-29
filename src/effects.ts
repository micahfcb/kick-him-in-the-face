import * as T from "three";
import { ground } from "./field.ts";
import type { Particles } from "./scene/particles.ts";
import { cell } from "./scene/action-kit.ts";

export type Comic = "impact" | "pickup";

export const KICK_ARC_TIME = 0.16;

/** The small comic pictures of everyday play. The great moments are in
 * scene/moments.ts. */
export function comicEffects({ fx, kit, puffs }: Particles) {
  const star = cell("star"),
    swoosh = cell("swoosh"),
    blade = cell("blade"),
    glint = cell("glint");
  const trail = new T.Matrix4();
  const center = new T.Vector3(), width = new T.Vector3(), length = new T.Vector3();
  const across = new T.Vector3(), back = new T.Vector3(), normal = new T.Vector3();
  return {
    /** The painted crescent runs diagonally across its tile, from the boot
     * at the upper left to the trailing tip at the lower right. */
    kick(boot: T.Vector3, previous: T.Vector3, yaw: number, size: number, age: number, reduce: boolean) {
      back.subVectors(previous, boot);
      if (back.lengthSq() < 0.005 * size * size || reduce)
        back.set(Math.sin(yaw), -0.25, Math.cos(yaw));
      back.normalize();
      across.set(Math.cos(yaw), 0.36, -Math.sin(yaw));
      across.addScaledVector(back, -across.dot(back)).normalize();
      const reach = size * (reduce ? 0.73 : 1.22);
      center.copy(boot).addScaledVector(back, reach * 0.52).addScaledVector(across, -size * 0.06);
      // Rotate the diagonal of the tile onto the boot's direction of travel.
      width.copy(back).multiplyScalar(reach).addScaledVector(across, size).multiplyScalar(Math.SQRT1_2);
      length.copy(back).multiplyScalar(-reach).addScaledVector(across, size).multiplyScalar(Math.SQRT1_2);
      trail.makeBasis(width, length, normal.crossVectors(width, length).normalize()).setPosition(center);
      const opacity = reduce ? 1 : T.MathUtils.smoothstep(KICK_ARC_TIME - age, 0, 0.065);
      kit.cards.oriented(swoosh, trail, opacity);
    },
    kickGrass(boot: T.Vector3, size: number) {
      fx.flecks(blade, boot.x, ground(boot.x, boot.z) + 0.07, boot.z, "#a0c878", 4, {
        size: 0.29 * size, speed: 2.6 * size, up: 2.1 * size, width: -1, fall: 9, time: 0.24,
      });
    },
    spawn(kind: Comic, x: number, y: number, z: number, color = "#ffd23e") {
      if (kind === "pickup") {
        fx.icon(glint, x + 0.5, y + 1.1, z, 0.95, { time: 0.4, vy: 0.5 });
        fx.flecks(star, x, y, z, color, 4, { size: 0.32, speed: 3, up: 4.5, time: 0.6 });
        return;
      }
      // Somebody is out: a small star, a few stars that fly, and dust.
      const base = ground(x, z);
      fx.spike(x, base + 1.3, z, 2.7, color, { time: 0.32, push: -0.8 });
      fx.spike(x, base + 1.3, z, 1.6, "#ffffff", { time: 0.26, push: -0.7, turn: 0.6 });
      fx.flecks(star, x, base + 1.8, z, color, 5, { size: 0.55, speed: 4, up: 7, time: 0.9 });
      puffs(x, z, "#f3efe0", 5, 0.8, 4.5);
    },
    reset() {},
  };
}
