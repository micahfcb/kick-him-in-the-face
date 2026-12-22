import { chaseSpin } from "../motion.ts";
import { isFree, nearestBall, REACH } from "./balls.ts";
import { clamp, distance } from "./geometry.ts";
import { goalAt, shelters } from "./shelters.ts";
import { onScreen } from "./sight.ts";
import { state } from "./state.ts";
import {
  GOAL_RADIUS,
  LASER_RADIUS,
  playerScale,
  type Ball,
  type Game,
  type Player,
} from "./types.ts";
import { vehicleSpeed } from "./cars.ts";
import { vehicleBar } from "./vehicle-body.ts";

/**
 * Chase runs to a loose ball and steers around what the child can see: armed
 * traps, red vehicles and the red circle of a laser. It never reacts to balls
 * or to a rival's swing, because dodging those is the child's skill.
 */

/** A round or bar-shaped area to keep out of. Only vehicles move. */
type Block = {
  /** The trap, vehicle, laser or goal itself. */
  of: object;
  kind: "trap" | "car" | "laser" | "goal";
  x: number;
  z: number;
  /** Direction and half length of the middle line. Zero for a circle. */
  dx: number;
  dz: number;
  half: number;
  /** Contact, without any margin. */
  r: number;
  speed: number;
  /** Seconds until it strikes. */
  left: number;
};

/** Extra space that Chase keeps on its way past a danger. */
const MARGIN = 0.45;
/** Chase looks this far ahead for a danger. */
const LOOK = 9;
/** Another ball must be this much better, in units of running, to change over. */
const LOYALTY = 2.5;

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const bearing = (from: { x: number; z: number }, to: { x: number; z: number }) =>
  Math.atan2(to.x - from.x, -(to.z - from.z));
const pace = (p: Player) => (p.speed > 0 ? 8.5 : 5.78) * (p.shrink > 0 ? 1.25 : 1);

/** Distance from a point to the edge of a block, t seconds from now. */
function gap(b: Block, x: number, z: number, t = 0) {
  const ox = x - b.x - b.dx * b.speed * t,
    oz = z - b.z - b.dz * b.speed * t;
  const along = clamp(ox * b.dx + oz * b.dz, -b.half, b.half);
  return Math.hypot(ox - b.dx * along, oz - b.dz * along) - b.r;
}

/** Everything the child can see now that Chase must not run into. */
function dangers(g: Game, p: Player): Block[] {
  const list: Block[] = [],
    still = { dx: 0, dz: 0, half: 0, speed: 0, left: Infinity },
    body = 0.65 * playerScale(p);
  if (p.armor <= 0) {
    for (const i of g.pickups)
      if (i.kind === "trap" && onScreen(g, i))
        list.push({ ...still, of: i, kind: "trap", x: i.x, z: i.z, r: 0.45 + body });
    for (const s of g.shots) {
      const spot = { x: s.tx, z: s.tz };
      if (s.kind === "laser" && (onScreen(g, spot) || distance(p, spot) < LASER_RADIUS + 1))
        list.push({ ...still, ...spot, of: s, kind: "laser", r: LASER_RADIUS, left: s.remaining - 0.45 });
    }
    if (g.ice <= 0 && p.ghost <= 0)
      for (const c of g.cars)
        // The last second of the countdown is too late to start a pass.
        if (c.warning < 1 && onScreen(g, c)) {
          const { half, reach } = vehicleBar(c, playerScale(p));
          list.push({
            of: c, kind: "car", x: c.x, z: c.z, dx: c.dx, dz: c.dz, half, r: reach,
            speed: c.warning > 0 ? 0 : vehicleSpeed(g, c) * (g.slow > 0 ? 0.4 : 1),
            left: Infinity,
          });
        }
  }
  return list;
}

/** Chase stops inside a safe goal, so a run to the ball goes around it. */
function detours(g: Game, p: Player): Block[] {
  if (goalAt(g, p)) return [];
  return shelters(g).map((s) => ({
    of: s, kind: "goal", x: s.x, z: s.z, dx: 0, dz: 0, half: 0, r: GOAL_RADIUS - MARGIN + 0.15, speed: 0, left: Infinity,
  }));
}

/** Free running distance along a heading, up to `far`. Someone who already
 * stands in a margin may leave it, but not go deeper. */
function freeRun(list: Block[], p: Player, heading: number, far: number, margin: number) {
  const x = Math.sin(heading),
    z = -Math.cos(heading),
    speed = pace(p);
  const near = list
    .map((b) => ({ b, keep: Math.min(margin, gap(b, p.x, p.z) - 0.02) }))
    .filter(({ b }) => gap(b, p.x, p.z) < far + margin + b.speed * 2);
  if (!near.length) return far;
  for (let s = 0.25; s < far; s += 0.25)
    for (const { b, keep } of near)
      if (gap(b, p.x + x * s, p.z + z * s, s / speed) < keep) return s - 0.25;
  return far;
}

/** Can the ball be picked up without stepping into this area? */
const covered = (b: Block, ball: Ball, reach: number) =>
  b.speed === 0 && gap(b, ball.x, ball.z) < MARGIN - reach + 0.1;

const reachOf = (p: Player) => REACH * Math.max(1, playerScale(p)) - 0.15;

/** How long a run to this ball is, counted in units, with its obstacles. */
function cost(p: Player, ball: Ball, list: Block[]) {
  const d = distance(p, ball),
    reach = reachOf(p);
  let sum = d;
  for (const b of list)
    if (covered(b, ball, reach))
      // A laser is over soon. A goal keeps its ball until it moves away.
      sum += b.kind === "goal" ? 400 : b.kind === "laser" ? 10 + b.left * 4 : 40;
  if (sum === d && d > reach && freeRun(list, p, bearing(p, ball), Math.min(LOOK, d - reach), MARGIN) < Math.min(LOOK, d - reach))
    sum += 3;
  return sum;
}

/** The nearest ball that can be reached safely. The current choice stays until
 * another ball is clearly better. */
function choose(g: Game, p: Player, list: Block[]): Ball | undefined {
  const kept = state(g).chaseBall;
  let best: Ball | undefined,
    low = Infinity;
  for (const b of g.balls) {
    if (!isFree(b)) continue;
    // Skip the detailed check for balls that cannot win.
    if (distance(p, b) - LOYALTY >= low) continue;
    const c = cost(p, b, list) - (b === kept ? LOYALTY : 0);
    if (c < low) {
      low = c;
      best = b;
    }
  }
  return best;
}

/** The loose ball for a player: for the child the one Chase goes to, so the
 * gold path and Chase agree. For a rival it is the nearest one. */
export function freeBall(g: Game, p: Player): Ball | undefined {
  if (p.id !== 0 || !p.alive) return nearestBall(g, p);
  const kept = state(g).chaseBall;
  return kept && isFree(kept) && g.balls.includes(kept)
    ? kept
    : choose(g, p, [...dangers(g, p), ...detours(g, p)]);
}

/** Where to run when standing still would mean a knockout, or null. The heading
 * of the step before, `kept`, stays unless another one is clearly better. */
function escape(g: Game, p: Player, list: Block[], toward: number, kept: number | null): number | null {
  const laser = list.find((b) => b.kind === "laser" && gap(b, p.x, p.z) < 0.2),
    cars = list.filter((b) => b.kind === "car" && b.speed > 0);
  const chased = cars.some((b) => gap(b, p.x, p.z, 0.7) < 0.2 || gap(b, p.x, p.z, 0.35) < 0.2);
  if (!laser && !chased) return null;
  const others = list.filter((b) => b !== laser && b.kind !== "goal"),
    speed = pace(p);
  let best = toward,
    low = Infinity;
  for (let i = 0; i < 32; i++) {
    const heading = (i * Math.PI) / 16,
      turn = Math.abs(wrap(heading - g.yaw));
    let c = turn * 0.25 + Math.abs(wrap(heading - toward)) * 0.15;
    const x = Math.sin(heading),
      z = -Math.cos(heading);
    if (laser) {
      let out = 0;
      while (out < 9 && gap(laser, p.x + x * out, p.z + z * out) < 0.3) out += 0.25;
      const time = turn / 4 + out / speed;
      c += time;
      if (time > laser.left - 0.3) c += 5;
    }
    // Room that is left while running this way for a second.
    let room = 1.5;
    for (const b of others)
      for (let t = 0.1; t <= 1; t += 0.15) {
        const run = Math.max(0, t - turn / 5) * speed;
        room = Math.min(room, gap(b, p.x + x * run, p.z + z * run, t));
      }
    c += (1.5 - room) * (room < 0.1 ? 4 : 1);
    if (Math.hypot(p.x + x * 4, p.z + z * 4) > g.radius) c += 1;
    if (kept !== null && Math.abs(wrap(heading - kept)) < 0.1) c -= 0.4;
    if (c < low) {
      low = c;
      best = heading;
    }
  }
  return best;
}

/** The smallest turn away from the ball to a free heading, or null. It stays on
 * the `kept` side, unless the other one is shorter by more than `loyalty`. */
function opening(open: (offset: number) => boolean, kept: number, loyalty: number): number | null {
  const STEP = 0.14;
  let best: number | null = null,
    low = Infinity;
  for (const side of [-1, 1]) {
    for (let i = 1; i <= 16; i++) {
      if (!open(side * i * STEP)) continue;
      // Find the edge of the opening, so the heading changes smoothly.
      let shut = (i - 1) * STEP,
        clear = i * STEP;
      for (let k = 0; k < 5; k++) {
        const mid = (shut + clear) / 2;
        if (open(side * mid)) clear = mid;
        else shut = mid;
      }
      const c = clear - (side === kept ? loyalty : 0);
      if (c < low) {
        low = c;
        best = side * clear;
      }
      break;
    }
  }
  return best;
}

/** The heading closest to the ball that passes every danger, or null. */
function pass(g: Game, p: Player, list: Block[], toward: number, far: number): number | null {
  const s = state(g);
  if (freeRun(list, p, toward, far, MARGIN) >= far) {
    s.chaseSide = 0;
    return toward;
  }
  const best = opening((offset) => freeRun(list, p, toward + offset, far, MARGIN) >= far, s.chaseSide, 0.7);
  if (best === null) return null;
  s.chaseSide = Math.sign(best);
  return toward + best;
}

/** Choose the ball, also between chases, so the gold path never jumps. */
export function pickBall(g: Game, p: Player) {
  const s = state(g);
  s.chaseBall =
    p.alive && p.ball === null ? (choose(g, p, [...dangers(g, p), ...detours(g, p)]) ?? null) : null;
}

/** Turning speed and running demand for this step, or null without a ball. */
export function steerChase(g: Game, p: Player, dt: number): { spin: number; drive: number } | null {
  const s = state(g),
    ball = freeBall(g, p);
  if (!ball || distance(ball, p) <= 0.65) return null;
  const seen = dangers(g, p),
    toward = bearing(p, ball),
    exit = escape(g, p, seen, toward, s.chaseExit);
  s.chaseExit = exit;
  let heading = toward,
    wait = false;
  if (exit !== null) heading = exit;
  else {
    const all = [...seen, ...detours(g, p)],
      reach = reachOf(p),
      far = clamp(distance(ball, p) - reach, 0.3, LOOK);
    // An area that covers the ball has no way past it. Go to its edge and wait.
    const way = pass(g, p, all.filter((b) => !covered(b, ball, reach)), toward, far);
    wait = way === null;
    heading = way ?? toward;
    // The body may still face a danger while it turns.
    if (freeRun(all, p, g.yaw, 0.8, MARGIN - 0.2) < 0.8) wait = true;
  }
  const delta = wrap(heading - g.yaw);
  return {
    spin: chaseSpin(s.spin, delta, dt),
    drive: wait ? 0 : 0.2 + 0.8 * Math.max(0, Math.cos(delta)),
  };
}

type Spot = { x: number; z: number };
/** Length of one straight piece in a bend. */
const PIECE = 0.7;

/** Does a straight run pass this block? Returns how far away it is on the line,
 * or -1. It is the closed form of freeRun(). `gone` is the way run before. */
function blocks(b: Block, at: Spot, x: number, z: number, far: number, gone: number, speed: number) {
  if (b.speed > 0) far = Math.min(far, LOOK - gone);
  if (far <= 0) return -1;
  // Positions seen from the moving block, along and across its middle line.
  const pull = b.speed / speed,
    ox = at.x - b.x - b.dx * pull * gone,
    oz = at.z - b.z - b.dz * pull * gone,
    vx = x - b.dx * pull,
    vz = z - b.dz * pull,
    along = b.half ? ox * b.dx + oz * b.dz : ox,
    across = b.half ? oz * b.dx - ox * b.dz : oz,
    va = b.half ? vx * b.dx + vz * b.dz : vx,
    vc = b.half ? vz * b.dx - vx * b.dz : vz,
    vv = va * va + vc * vc || 1e-9;
  const off = (u: number) => {
    const a = along + va * u;
    return Math.hypot(a - clamp(a, -b.half, b.half), across + vc * u) - b.r;
  };
  const keep = Math.min(MARGIN, off(0) - 0.02),
    /** Where the line comes closest to this point of the middle line. */
    end = (to: number) => clamp(-((along - to) * va + across * vc) / vv, 0, far),
    hit = end(0);
  if (off(hit) < keep) return hit;
  // A bar has two ends, and the line may cut it in between.
  if (b.half)
    for (const u of [far, end(b.half), end(-b.half), vc ? clamp(-across / vc, 0, far) : 0])
      if (off(u) < keep) return u;
  return -1;
}

/**
 * The way that Chase would take to this ball from here, as corners from the
 * player to the ball. It ends early where Chase would wait. It only reads the
 * match, so drawing it changes nothing. The caller keeps `memory` between
 * frames, so that the way stays on the same side of a danger.
 */
export function chaseRoute(
  g: Game,
  p: Player,
  ball: Ball,
  memory: { side: WeakMap<object, number>; exit: number | null },
): Spot[] {
  const s = state(g),
    speed = pace(p),
    reach = reachOf(p),
    seen = dangers(g, p),
    all = [...seen, ...detours(g, p)],
    at = { x: p.x, z: p.z },
    route: Spot[] = [{ ...at }];
  if (!all.length) return [...route, { x: ball.x, z: ball.z }];
  let gone = 0;
  const walk = (heading: number, length: number) => {
    at.x += Math.sin(heading) * length;
    at.z -= Math.cos(heading) * length;
    gone += length;
    route.push({ ...at });
  };
  // First out of the red circle. A quick step aside for a vehicle is not drawn:
  // it comes and goes too fast to read.
  const laser = seen.find((b) => b.kind === "laser" && gap(b, p.x, p.z) < 0.2),
    exit = laser ? escape(g, p, seen, bearing(p, ball), s.chaseExit ?? memory.exit) : null;
  memory.exit = exit;
  if (laser && exit !== null) {
    let out = 0;
    while (out < 9 && gap(laser, p.x + Math.sin(exit) * out, p.z - Math.cos(exit) * out) < MARGIN) out += 0.1;
    walk(exit, out);
  }
  const open = all.filter((b) => !covered(b, ball, reach)),
    shut = seen.filter((b) => covered(b, ball, reach));
  let side = s.chaseSide;
  for (let n = 0; n < 60; n++) {
    const far = distance(at, ball) - reach;
    if (far <= 0) break;
    const toward = bearing(at, ball);
    let first: Block | undefined,
      near = Infinity;
    for (const b of open) {
      const hit = blocks(b, at, Math.sin(toward), -Math.cos(toward), far, gone, speed);
      if (hit >= 0 && hit < near) {
        near = hit;
        first = b;
      }
    }
    if (!first) break;
    const look = Math.min(far, Math.max(LOOK, near + 3)),
      free = (offset: number) => {
        const x = Math.sin(toward + offset),
          z = -Math.cos(toward + offset);
        return open.every((b) => blocks(b, at, x, z, look, gone, speed) < 0);
      };
    const turn = side ? opening(free, side, 0.7) : opening(free, memory.side.get(first.of) ?? 0, 0.25);
    // No way past: Chase waits here.
    if (turn === null) return route;
    side = Math.sign(turn);
    memory.side.set(first.of, side);
    walk(toward + turn, Math.min(PIECE, far));
  }
  // The last piece is straight. It stops before a danger that lies over the ball.
  const last = distance(at, ball),
    toward = bearing(at, ball);
  let to = 0;
  if (shut.length)
    for (; to < last; to += 0.1)
      if (shut.some((b) => gap(b, at.x + Math.sin(toward) * to, at.z - Math.cos(toward) * to) < MARGIN - 0.2)) {
        if (to > 0) walk(toward, to);
        return route;
      }
  route.push({ x: ball.x, z: ball.z });
  return route;
}
