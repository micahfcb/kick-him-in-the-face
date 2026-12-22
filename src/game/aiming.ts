import { hotDrag, kickRange, kickSpeed, launchOffset, sideShots } from "./flight.ts";
import { distance } from "./geometry.ts";
import { inGoal } from "./shelters.ts";
import { cupLeader } from "./standings.ts";
import { state } from "./state.ts";
import {
  playerScale,
  type AimGuide,
  type Game,
  type Player,
} from "./types.ts";

type Spot = { x: number; z: number };
type Motion = Spot & { vx: number; vz: number };
const still: Motion = { x: 0, z: 0, vx: 0, vz: 0 };
const motions = new WeakMap<Spot, Motion>();

/** Measure real movement, so aiming works the same for slowed, boosted or frozen targets. */
export function trackMotion(g: Game, dt: number) {
  const follow = Math.min(1, dt * 12);
  for (const list of [g.players, g.cars])
    for (const body of list) {
      const m = motions.get(body);
      if (!m) {
        motions.set(body, { x: body.x, z: body.z, vx: 0, vz: 0 });
        continue;
      }
      const vx = (body.x - m.x) / dt,
        vz = (body.z - m.z) / dt;
      // A warp is not a run.
      const jumped = Math.hypot(vx, vz) > 20;
      m.vx = jumped ? 0 : m.vx + (vx - m.vx) * follow;
      m.vz = jumped ? 0 : m.vz + (vz - m.vz) * follow;
      m.x = body.x;
      m.z = body.z;
    }
}

/** Rivals treat the crown wearer as if this many units closer. */
const LEADER_PULL = 9;

/** Rivals look for the nearest target and lean toward the cup leader. */
export function rivalTarget(g: Game, p: Player): Player | undefined {
  let best: Player | undefined;
  let bestScore = Infinity;
  const leader = g.time < 16 ? null : cupLeader(g);
  // Every kickoff, and the whole first city, gives the child room to learn.
  const room = g.time < 16 ? 16 : g.round <= 1 ? 12 : 0;
  for (const q of g.players) {
    if (!q.alive || q.id === p.id || inGoal(g, q)) continue;
    const score =
      distance(p, q) +
      (q.id === 0 ? room : 0) -
      (q.id === leader ? LEADER_PULL : 0);
    if (score < bestScore) {
      bestScore = score;
      best = q;
    }
  }
  return best;
}

const CONE = 0.65;
const REACH = 26;
const wrap = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));
const bearing = (from: Spot, to: Spot) =>
  Math.atan2(to.x - from.x, -(to.z - from.z));

/** Seconds a kicked ball needs to travel this far, or undefined beyond its range. */
function flightTime(length: number, giant: boolean): number | undefined {
  if (length > kickRange(giant)) return undefined;
  const travel = Math.max(0, length - launchOffset);
  return -Math.log(1 - (travel * hotDrag) / kickSpeed(giant)) / hotDrag;
}

/** Ground point where the ball and a running target meet. */
function meeting(p: Player, body: Spot, giant: boolean): Spot | undefined {
  const { vx, vz } = motions.get(body) ?? still;
  let point: Spot = { x: body.x, z: body.z };
  for (let i = 0; i < 5; i++) {
    // The ball touches the body slightly before it reaches the middle.
    const t = flightTime(Math.max(0, distance(p, point) - 0.65), giant);
    if (t === undefined) return undefined;
    point = { x: body.x + vx * t, z: body.z + vz * t };
  }
  return point;
}

/** How far a kick along this direction passes from a moving body. */
function missBy(p: Player, dir: Spot, body: Spot, giant: boolean): number {
  const { vx, vz } = motions.get(body) ?? still;
  let along = (body.x - p.x) * dir.x + (body.z - p.z) * dir.z;
  for (let i = 0; ; i++) {
    const t =
      along > 0 ? flightTime(Math.max(0, along - 0.65), giant) : undefined;
    if (t === undefined) return Infinity;
    const x = body.x + vx * t - p.x,
      z = body.z + vz * t - p.z;
    if (i === 4) return Math.abs(x * dir.z - z * dir.x);
    along = x * dir.x + z * dir.z;
  }
}

/** A swing this close to a body, now or when the ball arrives, is a warning. */
const LANE = 2.4;
const LANE_LENGTH = 30;

/** Every line the ball of a swinging rival is about to take. */
export function kickLines(p: Player): Spot[] {
  const dir = p.windupDir;
  if (!dir || p.windup <= 0) return [];
  return p.armed === "triple" ? [dir, ...sideShots(dir)] : [dir];
}

/**
 * How far the red lane along one of these lines must reach to warn this body, or 0
 * for no danger. Rivals aim ahead of a runner, so the way the body will run
 * until the ball arrives counts as much as the place where it stands now.
 */
export function kickThreat(p: Player, body: Spot, dir: Spot): number {
  const { vx, vz } = motions.get(body) ?? still;
  const giant = p.armed === "thunder";
  const place = (t: number) => {
    const x = body.x + vx * t - p.x,
      z = body.z + vz * t - p.z;
    return { along: x * dir.x + z * dir.z, across: x * dir.z - z * dir.x };
  };
  const now = place(0);
  let then = now;
  for (let i = 0; i < 4; i++)
    then = place(
      p.windup + (flightTime(Math.max(0, then.along - 0.65), giant) ?? 0),
    );
  const reaches = (at: typeof now) => at.along > 0 && at.along <= LANE_LENGTH;
  const near = (at: typeof now) => reaches(at) && Math.abs(at.across) <= LANE;
  // The line may also cut the way between the two places.
  const crossed = now.across * then.across < 0 && reaches(now) && reaches(then);
  if (!near(now) && !near(then) && !crossed) return 0;
  return Math.max(reaches(now) ? now.along : 0, reaches(then) ? then.along : 0);
}

type Choice = Spot & { target: Player | null; ahead: Spot | null };

/**
 * Help a kick without overruling the child. Anywhere between a runner and the
 * meeting point counts as aiming ahead and is left alone. Outside that range
 * the kick bends to its nearest end.
 */
function choose(g: Game): Choice {
  const p = g.players[0];
  const facing = { x: Math.sin(g.yaw), z: -Math.cos(g.yaw) };
  let best: Choice = { ...facing, target: null, ahead: null };
  if (!p) return best;
  const giant = p.armed === "thunder";
  let bestScore = Infinity,
    bestTurn = Infinity;
  const consider = (body: Spot, target: Player | null) => {
    const d = distance(p, body);
    if (d > REACH) return;
    const now = wrap(bearing(p, body) - g.yaw);
    if (Math.abs(now) > CONE) return;
    const ahead = meeting(p, body, giant);
    const lead = ahead ? wrap(bearing(p, ahead) - g.yaw) : now;
    const side = Math.sign(lead - now);
    // Allow a little past the meeting point, well inside the width of the body.
    const past =
      Math.abs(lead - now) > 0.02 ? Math.min(0.12, 0.45 / Math.max(1, d)) : 0;
    const between =
      side !== 0 && now * side <= 0 && (lead + past * side) * side >= 0;
    const turn = between
      ? 0
      : Math.abs(now) < Math.abs(lead)
        ? now
        : lead;
    // Keep a clean player shot when a nearer car sits off to the side.
    if (!target && Math.abs(turn) > bestTurn + 0.08) return;
    const reach = (giant ? 0.85 : 0.34) + (target ? 0.65 * playerScale(target) : 1);
    // A shot that already meets this body beats a nearer one off to the side.
    const lined = missBy(p, facing, body, giant) < reach * 0.5;
    const score = d + (1 - Math.cos(turn)) * 6 - (lined ? 100 : 0);
    if (score >= bestScore) return;
    bestScore = score;
    bestTurn = Math.abs(turn);
    best = {
      x: Math.sin(g.yaw + turn),
      z: -Math.cos(g.yaw + turn),
      target,
      ahead: ahead && distance(ahead, body) > 0.3 ? ahead : null,
    };
  };
  for (const q of g.players)
    if (q.id !== p.id && q.alive && !inGoal(g, q)) consider(q, q);
  for (const car of g.cars) consider(car, null);
  return best;
}

/** Unit direction of player 0's next kick. */
export function aim(g: Game): { x: number; z: number } {
  const { x, z } = choose(g);
  return { x, z };
}

/** Everything the aim marker shows. It never disagrees with the kick itself. */
export function aimGuide(g: Game): AimGuide {
  const { x, z, target, ahead } = choose(g);
  return { x, z, target: target?.id ?? null, ahead, ready: ready(g, { x, z }) };
}

/** Would a kick now very likely knock somebody out? The first body on the line decides. */
function ready(g: Game, dir: Spot): boolean {
  const p = g.players[0];
  if (!p?.alive || p.ball === null || p.freeze > 0 || inGoal(g, p)) return false;
  const giant = p.armed === "thunder";
  let first = Infinity,
    open = false;
  for (const q of g.players) {
    if (!q.alive || q.id === p.id) continue;
    const reach = (giant ? 0.85 : 0.34) + 0.65 * playerScale(q);
    const miss = missBy(p, dir, q, giant),
      d = distance(p, q);
    if (miss > reach || d >= first) continue;
    first = d;
    const guarded =
      q.shield ||
      q.grow > 0 ||
      q.armor > 0 ||
      state(g).immunity[q.id] > 0 ||
      inGoal(g, q);
    open = !guarded && miss < reach * 0.75;
  }
  return open;
}
