import * as T from "three";
import { ground } from "../field.ts";
import {
  aimGuide,
  freeBall,
  inGoal,
  kickRange,
  playerScale,
  type AimGuide,
  type Game,
  type Player,
} from "../game.ts";
import { actionKit, cell } from "./action-kit.ts";
import type { Frame } from "./frame.ts";
import { gold, swatch, white } from "./parts.ts";

/** How long a rival pulls the leg back. The lane fills in this time. */
const WINDUP = 0.45;
const NOW = "#ffd02e",
  RED = "#ff3426";

/** Lines on the turf. White dashes show where the kick goes. They turn gold when
 * a kick now will hit. Gold dashes lead to a loose ball. A red lane shows a kick
 * that is about to come at the player. */
export function guidesView(scene: T.Scene) {
  const kit = actionKit(scene);
  const dash = cell("dash"),
    arrow = cell("arrow"),
    chevron = cell("chevron"),
    glint = cell("glint"),
    lane = cell("lane");

  function dashes(
    from: { x: number; z: number },
    dx: number,
    dz: number,
    first: number,
    end: number,
    color: T.Color,
    width: number,
    flow: number,
  ) {
    const turn = Math.atan2(-dx, -dz),
      gap = 1.4;
    for (let j = 0; j < 16; j++) {
      const at = first + (j + flow) * gap;
      if (at >= end) break;
      const x = from.x + dx * at,
        z = from.z + dz * at;
      // The first dash grows out of the ball and the last one melts into the tip.
      const show = Math.min(1, (at - first) * 1.6 + (flow ? 0 : 1), (end - at) * 1.6);
      kit.cards.lie(dash, x, ground(x, z) + 0.07, z, width * (1 - j * 0.02), 1 * show, turn, color, 0.94);
    }
  }

  /** Follow the launch ray to a rival, a car or the boundary. */
  function shotLength(game: Game, you: Player, d: AimGuide) {
    let length = kickRange(you.armed === "thunder"),
      car: { x: number; z: number } | null = null;
    if (d.ahead) length = Math.min(length, Math.hypot(d.ahead.x - you.x, d.ahead.z - you.z));
    else
      for (const p of game.players) {
        const along = (p.x - you.x) * d.x + (p.z - you.z) * d.z,
          across = Math.abs((p.x - you.x) * d.z - (p.z - you.z) * d.x);
        if (p.id !== 0 && p.alive && along > 1.4 && across < 0.95) length = Math.min(length, along);
      }
    for (const c of game.cars) {
      const along = (c.x - you.x) * d.x + (c.z - you.z) * d.z,
        across = Math.abs((c.x - you.x) * d.z - (c.z - you.z) * d.x);
      if (along > 1.4 && across < 1.45 && along - 0.8 < length) {
        length = along - 0.8;
        car = c;
      }
    }
    const radial = you.x * d.x + you.z * d.z,
      wall = -radial + Math.sqrt(Math.max(0, radial * radial + (game.radius - 0.43) ** 2 - you.x ** 2 - you.z ** 2));
    return { length: Math.min(length, wall), car };
  }

  function showShot(game: Game, you: Player, elapsed: number, reduce: boolean) {
    const guide = aimGuide(game),
      { length, car } = shotLength(game, you, guide);
    // Inside a safe goal nobody can kick.
    if (inGoal(game, you)) return;
    const now = guide.ready || car !== null,
      color = swatch(now ? NOW : white);
    const flow = reduce ? 0 : (elapsed * (now ? 2.6 : 1.1)) % 1,
      beat = reduce ? 0.5 : 0.5 + 0.5 * Math.sin(elapsed * 9);
    dashes(you, guide.x, guide.z, 1.7, length - 1.1, color, now ? 0.82 : 0.68, flow);
    const distance = Math.max(1.9, length - 0.5),
      x = you.x + guide.x * distance,
      z = you.z + guide.z * distance;
    if (length > 1.8)
      kit.cards.lie(arrow, x, ground(x, z) + 0.085, z, now ? 2.1 : 1.7, now ? 2.1 : 1.7, Math.atan2(-guide.x, -guide.z), color);
    const rival = guide.target === null ? undefined : game.players[guide.target];
    if (rival?.alive) {
      const size = playerScale(rival);
      if (guide.ready) {
        kit.hoops.ring(rival.x, rival.z, (1.35 + beat * 0.2) * size, 0.34, color, 1);
        kit.hoops.ring(rival.x, rival.z, (1.95 + beat * 0.3) * size, 0.22, color, 0.95, 1, reduce ? 0 : elapsed * 1.4, 0.08, true);
        const y = ground(rival.x, rival.z) + 2.9 * size;
        if (!reduce) kit.cards.face(glint, rival.x, y, rival.z, 0.7 + beat * 0.3, color, 1, elapsed * 2);
      } else kit.hoops.ring(rival.x, rival.z, 1.2 * size, 0.14, swatch(white), 0.8);
    }
    if (guide.ahead) {
      // Where the running rival will meet the ball.
      const { x: ax, z: az } = guide.ahead;
      kit.hoops.ring(ax, az, 0.95, 0.95, color, 0.5);
      kit.hoops.ring(ax, az, 1, 0.2, color, 1);
    }
    if (car) {
      kit.hoops.ring(car.x, car.z, 3 + beat * 0.2, 0.32, color, 1, 1, reduce ? 0 : elapsed, 0.08, true);
    }
  }

  function showBall(you: Player, ball: { x: number; z: number }, elapsed: number, reduce: boolean) {
    const color = swatch(gold),
      beat = reduce ? 0.5 : 0.5 + 0.5 * Math.sin(elapsed * 5);
    const dx = ball.x - you.x,
      dz = ball.z - you.z,
      length = Math.max(0.001, Math.hypot(dx, dz)),
      y = ground(ball.x, ball.z);
    kit.hoops.ring(ball.x, ball.z, 1 + beat * 0.14, 0.24, color, 1);
    dashes(you, dx / length, dz / length, 1.5, length - 1.1, color, 0.68, reduce ? 0 : (elapsed * 1.4) % 1);
    // A big arrow hops above the ball.
    const size = T.MathUtils.clamp(length * 0.055, 0.9, 2);
    kit.cards.face(arrow, ball.x, y + 0.75 + size * 0.6 + beat * 0.35, ball.z, size, color, 1, Math.PI, 0.3);
  }

  /** A rival swings the leg back and the kick may reach the player. */
  function showThreat(p: Player, hero: Player) {
    const d = p.windupDir;
    if (!d || p.windup <= 0) return;
    const along = (hero.x - p.x) * d.x + (hero.z - p.z) * d.z,
      across = Math.abs((hero.x - p.x) * d.z - (hero.z - p.z) * d.x);
    if (along < 0 || along > 30 || across > 2.4) return;
    const share = 1 - p.windup / WINDUP,
      turn = Math.atan2(-d.x, -d.z),
      reach = along + 2.5;
    // A filled lane first: it reads from the corner of the eye.
    for (const [from, to, show] of [[1.2, reach, 0.3], [1.2, 1.2 + (reach - 1.2) * share, 0.5]] as const) {
      const middle = (from + to) / 2;
      kit.cards.lie(lane, p.x + d.x * middle, ground(p.x + d.x * middle, p.z + d.z * middle) + 0.06, p.z + d.z * middle, 2.2, to - from, turn, swatch(RED), show);
    }
    for (let at = 1.6; at < reach; at += 2.3) {
      const lit = at < 1.6 + reach * share * 1.3,
        x = p.x + d.x * at,
        z = p.z + d.z * at;
      kit.cards.lie(chevron, x, ground(x, z) + 0.075, z, 1.9, 1.7, turn, swatch(lit ? RED : "#ff9c92"), lit ? 1 : 0.7);
    }
    kit.hoops.ring(p.x, p.z, 1.5, 0.3, swatch(RED), 1, share, turn);
  }

  return {
    draw({ game, hero, elapsed, reduce, show }: Frame) {
      if (show || game.winner !== null) return;
      const you = game.players[0];
      if (you?.alive) {
        if (you.ball !== null) showShot(game, you, elapsed, reduce);
        else {
          const ball = freeBall(game, you);
          if (ball) showBall(you, ball, elapsed, reduce);
        }
      }
      if (hero.alive) for (const p of game.players) if (p.id !== hero.id && p.alive) showThreat(p, hero);
    },
  };
}
