import { ground } from "./field.ts";
import type { Particles } from "./scene/particles.ts";
import { cell } from "./scene/action-kit.ts";

/** A vehicle bursts like a toy: a hot star, a wave through the grass, round
 * smoke, stars and torn paper. Nothing stays on the pitch. */
export function wreckVisuals({ fx, puffs, burst }: Particles) {
  const star = cell("star"),
    streak = cell("streak"),
    paper = cell("paper");
  return {
    spawn(x: number, z: number) {
      const y = ground(x, z) + 1.2;
      fx.spike(x, y, z, 7.5, "#ff7a2e", { time: 0.5, push: -1.2 });
      fx.spike(x, y, z, 5.2, "#ffd23e", { time: 0.45, push: -1, turn: 0.4 });
      fx.spike(x, y, z, 2.8, "#ffffff", { time: 0.32, push: -0.8, turn: 0.9 });
      fx.glow(x, y, z, 10, "#ffb04a", { time: 0.4 });
      fx.wave(x, z, "#ffd98a", 1, 8.5, { time: 0.55, width: 1.2 });
      puffs(x, z, "#5d6575", 9, 1.5, 7, 0.8);
      puffs(x, z, "#f4efe2", 7, 1.1, 10, 1.2);
      burst(x, z, "#26323f", 9, 1);
      fx.flecks(paper, x, y, z, "#ffb52b", 6, { size: 0.5, width: -1, speed: 8, up: 9, time: 1.1 });
      fx.flecks(star, x, y, z, "#ffd84f", 6, { size: 0.75, speed: 7, up: 9, time: 0.95 });
      fx.rays(streak, x, y, z, "#fff2c0", 9, 2.6, 8, 0.95);
    },
  };
}
