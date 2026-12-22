import { ground } from "../field.ts";
import type { GameEvent, Power } from "../game.ts";
import { cell } from "./action-kit.ts";
import type { Frame } from "./frame.ts";
import type { Particles } from "./particles.ts";

/** One color for each power. It is the main color of its picture. */
export const POWER_COLOR: Record<Power, string> = {
  grow: "#ffdb34",
  shrink: "#8ff0cd",
  laser: "#ff5a8c",
  mini: "#ffdb34",
  recall: "#72b8f0",
  magnet: "#ff5a8c",
  ice: "#8fe4ff",
  pulse: "#b79bff",
  ghost: "#a5f3d9",
  speed: "#ff9f4f",
  shield: "#6ab8ff",
  triple: "#ffaf71",
  thunder: "#ffd52e",
  lightning: "#ffdb34",
  clear: "#19cfd6",
  armor: "#b7a2ff",
  warp: "#b7a2ff",
  refill: "#ffc02e",
  slow: "#a9dcff",
  boomerang: "#ffdb34",
};

/** Pictures stand to the left of the head: free of the 7, of the rival straight
 * ahead, and of a shield. */
export const BESIDE = { side: -2.15, y: 2.2 };

/** What a power looks like at the moment somebody uses it. Every one has its
 * picture over the player, its color, and one movement: out, in, up or down. */
export function powerMoments({ fx, puffs }: Particles) {
  const star = cell("star"),
    streak = cell("streak"),
    flake = cell("flake"),
    arrow = cell("arrow"),
    chevron = cell("chevron"),
    glint = cell("glint"),
    ball = cell("ball");
  /** Where the player stood in the frame before, for the start of a warp. */
  const before = { x: 0, z: 0 };

  function use(e: GameEvent, { game, hero }: Frame) {
    const id = e.power!,
      color = POWER_COLOR[id],
      { x, z } = e,
      y = ground(x, z);
    if (e.player !== hero.id) {
      // A rival shows only its color. The bolt above it tells the rest.
      if (Math.hypot(x - hero.x, z - hero.z) < 38) fx.wave(x, z, color, 0.5, 3, { time: 0.45, width: 0.45 });
      return;
    }
    fx.icon(cell(`power-${id}`), x, BESIDE.y, z, 1.9, { home: hero.id, time: 1, vy: 0.4, side: BESIDE.side });
    const out = (to: number, time = 0.5, width = 0.7, delay = 0) => fx.wave(x, z, color, 0.6, to, { time, width, delay });
    const inward = (from: number) => {
      fx.wave(x, z, color, from, 0.7, { time: 0.4, width: 0.6 });
      fx.wave(x, z, "#ffffff", from * 0.7, 0.5, { time: 0.4, width: 0.4, delay: 0.1 });
    };
    switch (id) {
      case "grow":
        out(6, 0.55, 1.1);
        fx.column(x, z, 12, 4, color, { time: 0.7, opacity: 0.5 });
        fx.flecks(arrow, x, y + 0.5, z, color, 7, { size: 0.75, speed: 3.4, up: 8, fall: 6, time: 0.9 });
        puffs(x, z, "#fff2d0", 9, 0.65, 8, 0.9);
        break;
      case "shrink":
        inward(5);
        fx.flecks(star, x, y + 2, z, color, 6, { size: 0.4, speed: 3, up: 2, time: 0.6 });
        break;
      case "speed":
        out(4, 0.4);
        fx.rays(streak, x, y + 0.9, z, color, 9, 0.8, 5, 0.6);
        puffs(x - hero.dx, z - hero.dz, "#fff2d8", 7, 0.55, 7);
        break;
      case "shield":
        out(3.4, 0.45);
        fx.glow(x, y + 1.2, z, 5, color, { time: 0.4, opacity: 0.5 });
        fx.flecks(glint, x, y + 1.4, z, "#ffffff", 5, { size: 0.7, speed: 3, up: 3, fall: 3 });
        break;
      case "armor":
        out(5, 0.5, 0.9);
        fx.column(x, z, 9, 3.4, color, { time: 0.6 });
        break;
      case "ghost":
        puffs(x, z, color, 9, 0.65, 6, 0.9);
        out(3.6, 0.6, 0.5);
        break;
      case "magnet":
        inward(9);
        break;
      case "recall":
        inward(4.5);
        fx.icon(ball, x, y + 1, z, 1.1, { time: 0.45, vy: 1.4 });
        break;
      case "ice":
        out(46, 0.9, 2.6);
        fx.wave(x, z, "#ffffff", 0.6, 40, { time: 0.9, width: 1.4, delay: 0.08 });
        fx.flecks(flake, x, y + 1.4, z, "#ffffff", 10, { size: 0.55, speed: 13, up: 5, fall: 5, time: 1.1, from: 2.4 });
        break;
      case "pulse":
        // One dark-edged pair of rings. More of them, or a glow, would flicker.
        out(24, 0.75, 2);
        fx.wave(x, z, "#cbb8ff", 0.6, 20, { time: 0.75, width: 1, delay: 0.14 });
        for (const q of game.players)
          if (q.alive && q.freeze > 0 && q.id !== hero.id)
            fx.spike(q.x, ground(q.x, q.z) + 1.4, q.z, 2, color, { time: 0.35, push: -0.6, delay: Math.hypot(q.x - x, q.z - z) * 0.022 });
        break;
      case "slow":
        out(30, 1.4, 1.6);
        fx.wave(x, z, "#ffffff", 0.6, 20, { time: 1.4, width: 0.8, delay: 0.25 });
        break;
      case "clear":
        out(44, 0.8, 3);
        fx.rays(chevron, x, y + 0.4, z, color, 8, 1.5, 7, 1.1, { time: 0.45 });
        break;
      case "warp":
        for (const at of [before, e]) {
          fx.column(at.x, at.z, 14, 3.4, color, { time: 0.8 });
          fx.wave(at.x, at.z, color, at === e ? 0.5 : 4, at === e ? 5 : 0.5, { time: 0.55, width: 0.8 });
          fx.flecks(star, at.x, ground(at.x, at.z) + 1, at.z, "#e8dcff", 6, { size: 0.45, speed: 2, up: 8, fall: 4, time: 0.9 });
        }
        break;
      case "refill":
        out(8, 0.6, 0.8);
        fx.flecks(star, x, y + 1.5, z, color, 8, { size: 0.5, speed: 6, up: 7 });
        break;
      case "thunder":
        out(4.5, 0.5, 0.9);
        fx.glow(x + hero.dx, y + 0.6, z + hero.dz, 4, "#8a5cff", { time: 0.5, opacity: 0.7 });
        break;
      case "triple":
      case "boomerang":
      case "mini":
        out(3.6, 0.45);
        fx.flecks(star, x, y + 1, z, color, 5, { size: 0.42, speed: 4, up: 5 });
        break;
    }
  }
  return {
    use,
    /** Call at the end of each frame. */
    remember({ hero }: Frame) {
      before.x = hero.x;
      before.z = hero.z;
    },
  };
}
