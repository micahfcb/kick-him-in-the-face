import { ground } from "./field.ts";
import type { Particles } from "./scene/particles.ts";
import { cell } from "./scene/action-kit.ts";

export type Comic = "impact" | "kick" | "pickup";

/** The small comic pictures of everyday play. The great moments are in
 * scene/moments.ts. */
export function comicEffects({ fx, puffs }: Particles) {
  const star = cell("star"),
    swoosh = cell("swoosh"),
    blade = cell("blade"),
    glint = cell("glint");
  return {
    spawn(kind: Comic, x: number, y: number, z: number, color = "#ffd23e") {
      if (kind === "kick") {
        fx.icon(swoosh, x, y + 0.15, z, 1.25, { time: 0.24, vy: 0.1, push: 0.3 });
        fx.wave(x, z, "#ffffff", 0.3, 1.5, { time: 0.28, width: 0.3 });
        fx.flecks(blade, x, y - 0.2, z, "#8fd257", 4, { size: 0.26, width: -1, speed: 3, up: 4, time: 0.5 });
        return;
      }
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
