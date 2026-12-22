import * as T from "three";
import { ground } from "../field.ts";
import {
  aimGuide,
  freeBall,
  inGoal,
  kickRange,
  playerScale,
  type AimGuide,
  type Ball,
  type Game,
  type Player,
  kickLines,
  kickThreat,
} from "../game.ts";
import { actionKit, cell } from "./action-kit.ts";
import type { Frame } from "./frame.ts";
import { gold, swatch, white } from "./parts.ts";
import { clearOfBack } from "./sight.ts";
import { ballTrail } from "./trail.ts";

/** How long a rival pulls the leg back. The lane fills in this time. */
const WINDUP = 0.45;
const NOW = "#ffd02e",
  RED = "#ff3426";
/** The lanes of a triple kick fan out. Before this distance their arrows would
 * lie on each other, so only the first lane has arrows there. */
const FORK = 6.2;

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

  const trail = ballTrail();
  /** A straight way, for the shot. */
  const straight = (from: { x: number; z: number }, dx: number, dz: number) => {
    const turn = Math.atan2(-dx, -dz);
    return (at: number) => ({ x: from.x + dx * at, z: from.z + dz * at, turn });
  };

  function dashes(
    way: (at: number) => { x: number; z: number; turn: number },
    first: number,
    end: number,
    color: T.Color,
    width: number,
    flow: number,
  ) {
    const gap = 1.4;
    for (let j = 0; j < 16; j++) {
      const at = first + (j + flow) * gap;
      if (at >= end) break;
      const { x, z, turn } = way(at);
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
    dashes(straight(you, guide.x, guide.z), 1.7, length - 1.1, color, now ? 0.82 : 0.68, flow);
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

  function showBall({ game, dt, elapsed, reduce }: Frame, you: Player, ball: Ball) {
    const color = swatch(gold),
      beat = reduce ? 0.5 : 0.5 + 0.5 * Math.sin(elapsed * 5);
    const length = Math.hypot(ball.x - you.x, ball.z - you.z),
      y = ground(ball.x, ball.z);
    kit.hoops.ring(ball.x, ball.z, 1 + beat * 0.14, 0.24, color, 1);
    // Around the dangers, like Chase. It stops where Chase would wait.
    trail.update(game, you, ball, dt);
    dashes(trail.at, 1.5, trail.length - (trail.whole ? 1.1 : 0), color, 0.68, reduce ? 0 : (elapsed * 1.4) % 1);
    // A big arrow hops above the ball.
    const size = T.MathUtils.clamp(length * 0.055, 0.9, 2);
    const up = y + 0.75 + size * 0.6 + beat * 0.35;
    kit.cards.face(arrow, ball.x, up, ball.z, size * clearOfBack(ball.x, up, ball.z, size), color, 1, Math.PI, 0.3);
  }

  /** A rival swings the leg back and the kick may reach the player. */
  function showThreat(p: Player, hero: Player) {
    const share = 1 - p.windup / WINDUP;
    let lanes = 0;
    for (const d of kickLines(p)) {
      const along = kickThreat(p, hero, d);
      if (along) showLane(p, hero, d, along + 1.6, share, lanes++ ? FORK : 1.6);
    }
    if (lanes) kit.hoops.ring(p.x, p.z, 1.5, 0.3, swatch(RED), 1, share, Math.atan2(-p.windupDir!.x, -p.windupDir!.z));
  }
  function showLane(p: Player, hero: Player, d: { x: number; z: number }, reach: number, share: number, first: number) {
    const turn = Math.atan2(-d.x, -d.z),
      lit = 1.2 + (reach - 1.2) * share;
    // A filled lane first: it reads from the corner of the eye.
    for (const [to, show] of [[reach, 0.42], [lit, 0.5]] as const) {
      if (to <= 1.2) continue;
      const middle = (1.2 + to) / 2;
      kit.cards.lie(lane, p.x + d.x * middle, ground(p.x + d.x * middle, p.z + d.z * middle) + 0.06, p.z + d.z * middle, 2.2, to - 1.2, turn, swatch(RED), show);
    }
    for (let at = first; at < reach; at += 2.3) {
      const x = p.x + d.x * at,
        z = p.z + d.z * at;
      // The boots and the ring of the player stay free.
      if (Math.hypot(x - hero.x, z - hero.z) < 1.5) continue;
      kit.cards.lie(chevron, x, ground(x, z) + 0.075, z, 1.9, 1.7, turn, swatch(at < lit + 0.8 ? RED : "#ff6a5a"), at < lit + 0.8 ? 1 : 0.85);
    }
  }

  return {
    draw(frame: Frame) {
      const { game, hero, elapsed, reduce, show } = frame;
      if (show || game.winner !== null) return;
      const you = game.players[0];
      if (you?.alive) {
        const ball = you.ball === null ? freeBall(game, you) : undefined;
        if (ball) showBall(frame, you, ball);
        else trail.drop();
        if (you.ball !== null) showShot(game, you, elapsed, reduce);
      }
      if (hero.alive) for (const p of game.players) if (p.id !== hero.id && p.alive) showThreat(p, hero);
    },
  };
}
