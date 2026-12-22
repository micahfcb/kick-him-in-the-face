import { chaseRoute, type Ball, type Game, type Player } from "../game.ts";

/** Pieces of the drawn line. */
const PIECES = 28;
/** How fast the line follows a new way, per second. */
const RATE = 9;

/** The line from the player to a loose ball, along the way that Chase takes. It
 * hangs between the player and the ball without delay. Only its bend is eased,
 * so it never trembles, and it sweeps over when another way gets better. */
export function ballTrail() {
  const memory = { side: new WeakMap<object, number>(), exit: null as number | null };
  /** Distance of each point from the straight line, now and wanted. */
  const bend = new Float64Array((PIECES + 1) * 2),
    points = new Float64Array((PIECES + 1) * 2),
    sums = new Float64Array(PIECES + 1);
  const spot = { x: 0, z: 0, turn: 0 };
  let target: Ball | null = null,
    /** False while the way ends before the ball, because Chase would wait. */
    whole = true;

  return {
    /** Length of the line, after update(). */
    get length() {
      return sums[PIECES]!;
    },
    get whole() {
      return whole;
    },
    update(game: Game, you: Player, ball: Ball, dt: number) {
      const route = chaseRoute(game, you, ball, memory),
        end = route[route.length - 1]!,
        ease = ball === target ? 1 - Math.exp(-Math.max(0, dt) * RATE) : 1;
      target = ball;
      whole = end.x === ball.x && end.z === ball.z;
      let total = 0;
      for (let i = 1; i < route.length; i++) total += Math.hypot(route[i]!.x - route[i - 1]!.x, route[i]!.z - route[i - 1]!.z);
      let corner = 1,
        before = 0;
      for (let i = 0; i <= PIECES; i++) {
        const share = i / PIECES,
          at = total * share;
        let x = end.x,
          z = end.z;
        for (; corner < route.length; corner++) {
          const a = route[corner - 1]!,
            b = route[corner]!,
            step = Math.hypot(b.x - a.x, b.z - a.z);
          if (before + step >= at && step > 0) {
            const k = (at - before) / step;
            x = a.x + (b.x - a.x) * k;
            z = a.z + (b.z - a.z) * k;
            break;
          }
          before += step;
        }
        const sx = you.x + (end.x - you.x) * share,
          sz = you.z + (end.z - you.z) * share;
        bend[i * 2]! += (x - sx - bend[i * 2]!) * ease;
        bend[i * 2 + 1]! += (z - sz - bend[i * 2 + 1]!) * ease;
        points[i * 2] = sx + bend[i * 2]!;
        points[i * 2 + 1] = sz + bend[i * 2 + 1]!;
        if (i) sums[i] = sums[i - 1]! + Math.hypot(points[i * 2]! - points[i * 2 - 2]!, points[i * 2 + 1]! - points[i * 2 - 1]!);
      }
    },
    /** The player has a ball, or there is none. */
    drop() {
      target = null;
      memory.exit = null;
    },
    /** Place and direction this far along the line. One object is reused. */
    at(length: number) {
      let i = 1;
      while (i < PIECES && sums[i]! < length) i++;
      const from = sums[i - 1]!,
        step = sums[i]! - from || 1,
        k = (length - from) / step,
        ax = points[i * 2 - 2]!,
        az = points[i * 2 - 1]!,
        dx = points[i * 2]! - ax,
        dz = points[i * 2 + 1]! - az;
      spot.x = ax + dx * k;
      spot.z = az + dz * k;
      spot.turn = Math.atan2(-dx, -dz);
      return spot;
    },
  };
}
