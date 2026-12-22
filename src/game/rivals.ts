import { rivalTarget } from "./aiming.ts";
import { freeBall, kick } from "./balls.ts";
import { kickSpeed } from "./flight.ts";
import { clamp, direction, distance } from "./geometry.ts";
import { move } from "./movement.ts";
import { usePowerFor } from "./powers.ts";
import { goalAt, inGoal } from "./shelters.ts";
import { habits } from "./skill.ts";
import { closing, random, state } from "./state.ts";
import {
  LASER_RADIUS,
  type Game,
  type Pickup,
  type Player,
  type Power,
} from "./types.ts";

// Decisions are sampled, rather than giving rivals perfect per-frame awareness.
const rivalProfiles = {
  easy: {
    awareness: 3,
    dodge: 0.25,
    strafe: 0.2,
    speed: 2.65,
    spend: 5.5,
    gifts: 10,
  },
  medium: {
    awareness: 4,
    dodge: 0.61,
    strafe: 0.35,
    speed: 3,
    spend: 3.7,
    gifts: 12,
  },
  hard: {
    awareness: 7,
    dodge: 0.95,
    strafe: 0.55,
    speed: 4.3,
    spend: 2.2,
    gifts: 16,
  },
} as const;

/** Seconds between pulling the leg back and the kick, at every level. */
const WINDUP = 0.5;

/** No rival aims a kick at the child before this second of a city. */
const FIRST_SHOT = 12;
/** Rivals this close run to a falling crate. */
const CRATE_PULL = 30;
/** Closer than this, a ball arrives before anyone can react to the swing. */
const ELBOW_ROOM = 7.5;

/** Inside the narrow part of the camera view, which starts well behind the child. */
function onScreen(g: Game, p: Player) {
  const me = g.players[0],
    x = Math.sin(g.yaw),
    z = -Math.cos(g.yaw);
  const dx = p.x - me.x + x * 14,
    dz = p.z - me.z + z * 14;
  const depth = dx * x + dz * z;
  return depth > 10 && Math.abs(dx * z - dz * x) < depth * 0.55;
}

/** A swing holds the rival in place with its direction fixed. True while it lasts. */
function swing(g: Game, p: Player, dt: number): boolean {
  const dir = p.windupDir;
  if (!dir) return false;
  if (p.ball === null || p.freeze > 0 || inGoal(g, p)) {
    p.windup = 0;
    p.windupDir = null;
    return false;
  }
  p.windup = Math.max(0, p.windup - dt);
  p.moving = false;
  p.dx = dir.x;
  p.dz = dir.z;
  if (p.windup < 1e-7) {
    p.windup = 0;
    p.windupDir = null;
    kick(g, p, dir);
  }
  return true;
}

export function bot(g: Game, p: Player, dt: number) {
  const s = state(g),
    profile = rivalProfiles[g.difficulty],
    habit = habits(g.difficulty, g.skill);
  s.think[p.id] -= dt * (g.players[0].alive ? 1 : 5);
  s.observe[p.id] -= dt;
  s.spend[p.id] -= dt;
  if (swing(g, p, dt)) return;
  const plan = s.plans[p.id];
  if (s.observe[p.id] <= 0 && p.freeze <= 0) {
    s.observe[p.id] = habit.reaction * (0.85 + random(g) * 0.3);
    let dx = 0,
      dz = 0;
    const q = rivalTarget(g, p);
    const b = p.ball === null ? freeBall(g, p) : undefined;
    const route = p.ball !== null ? q : b;
    const routeDistance = route ? distance(p, route) : Infinity;
    if (route) {
      const v = direction(route.x - p.x, route.z - p.z);
      if (p.ball === null || routeDistance > 12) {
        dx = v.x;
        dz = v.z;
      } else {
        dx = v.z * profile.strafe * Math.sin(g.time * 0.7 + p.id);
        dz = -v.x * profile.strafe * Math.sin(g.time * 0.7 + p.id);
      }
    } else {
      dx = Math.sin(g.time * 0.6 + p.id) * 0.55;
      dz = Math.cos(g.time * 0.5 + p.id) * 0.55;
    }

    let gift: Pickup | undefined,
      giftDistance = profile.gifts as number;
    for (const item of g.pickups) {
      if (item.kind !== "gift" || Math.hypot(item.x, item.z) > g.radius - 3)
        continue;
      const d = distance(p, item);
      // Take nearby parcels and short detours, without abandoning an open shot.
      if (
        d < giftDistance &&
        (!route ||
          d + distance(item, route) < routeDistance + profile.gifts * 0.65)
      ) {
        gift = item;
        giftDistance = d;
      }
    }
    // A sky crate is worth a race, unless a fight or a loose ball is closer.
    if (!gift) {
      for (const crate of g.crates) {
        const d = distance(p, crate);
        if (d < CRATE_PULL && d > 3 && d < routeDistance + 8) {
          const v = direction(crate.x - p.x, crate.z - p.z);
          dx = v.x;
          dz = v.z;
        }
      }
    }
    if (gift && (routeDistance > 9 || p.ball === null)) {
      const v = direction(gift.x - p.x, gift.z - p.z);
      dx = v.x;
      dz = v.z;
    }
    let danger = false,
      carDanger = false;
    const evade = closing(g) < 65; // Pursuit eventually overwhelms evasive play.
    for (const c of g.cars)
      if (c.warning <= 0 && distance(p, c) < profile.awareness + 2) {
        danger = carDanger = true;
        if (evade) {
          const v = direction(p.x - c.x, p.z - c.z);
          dx += v.x * profile.dodge;
          dz += v.z * profile.dodge;
        }
      }
    for (const ball of g.balls)
      if (
        ball.hot &&
        ball.owner !== p.id &&
        distance(p, ball) < profile.awareness
      ) {
        danger = true;
        if (
          evade &&
          Math.sin(p.id * 2 + g.time * 2) >
            (g.difficulty === "easy" ? 0.4 : -0.3)
        ) {
          const side =
            (p.x - ball.x) * -ball.vz + (p.z - ball.z) * ball.vx < 0 ? -1 : 1;
          const v = direction(-ball.vz * side, ball.vx * side);
          dx += v.x * profile.dodge;
          dz += v.z * profile.dodge;
        }
      }
    if (g.difficulty !== "easy" && evade) {
      for (const item of g.pickups)
        if (
          item.kind === "trap" &&
          distance(p, item) < profile.awareness * 0.65
        ) {
          const v = direction(p.x - item.x, p.z - item.z);
          dx += v.x;
          dz += v.z;
          danger = true;
        }
      for (const shot of g.shots)
        if (
          shot.kind === "laser" &&
          distance(p, { x: shot.tx, z: shot.tz }) < LASER_RADIUS + 1
        ) {
          const v = direction(p.x - shot.tx, p.z - shot.tz);
          dx += v.x;
          dz += v.z;
          danger = true;
        }
    }
    const ownShotFlying = g.balls.some(
      (ball) => ball.owner === p.id && ball.hot,
    );
    const canRecall =
      p.ball === null && !ownShotFlying && (!b || distance(p, b) > 6);
    const canRush =
      g.time >=
      (g.difficulty === "easy" ? 12 : g.difficulty === "medium" ? 7 : 0);
    if (s.spend[p.id] <= 0 && p.energy > 0) {
      s.spend[p.id] = profile.spend * (0.8 + random(g) * 0.4);
      let power: Power | undefined;
      if (danger && !p.shield && p.armor <= 0)
        power =
          p.energy >= 4 && p.id % 4 === 1 && p.grow <= 0
            ? "grow"
            : p.energy >= 4 && p.id % 3 === 0
              ? "armor"
              : "shield";
      else if (
        canRush &&
        p.shrink <= 0 &&
        p.grow <= 0 &&
        p.energy >= 2 &&
        p.id % 4 === 2 &&
        routeDistance > 10
      )
        power = "shrink";
      else if (carDanger && p.ghost <= 0) power = "ghost";
      else if (canRecall) power = "recall";
      else if (gift && p.magnet <= 0 && p.id % 3 !== 0) power = "magnet";
      else if (
        g.time >= (g.difficulty === "easy" ? 15 : 8) &&
        p.ball !== null &&
        p.armed === null &&
        q &&
        routeDistance < 28 &&
        p.energy >= 3
      )
        power = p.energy >= 4 && p.id % 2 === 0 ? "thunder" : "triple";
      else if (!p.shield && p.id % 3 === 0) power = "shield";
      else if (canRush && p.speed <= 0 && routeDistance > 10) power = "speed";
      let purchased = power ? usePowerFor(g, p.id, power) : false;
      // Try affordable useful alternatives; otherwise bank toward the next shield.
      if (
        !purchased &&
        (danger || p.id % 3 === 0) &&
        !p.shield &&
        p.energy >= 2
      )
        purchased = usePowerFor(g, p.id, "shield");
      if (!purchased && canRecall) purchased = usePowerFor(g, p.id, "recall");
      if (!purchased && canRush && routeDistance > 10 && p.speed <= 0)
        purchased = usePowerFor(g, p.id, "speed");
      if (!purchased) s.spend[p.id] = 0.75;
    }
    const ready = p.ball !== null && q !== undefined && s.think[p.id] <= 0;
    // Only the child looks through a camera. Step into view, or step back,
    // so the swing can be seen. A rival who has waited long enough kicks anyway.
    let hold = false;
    if (ready && q.id === 0 && (g.time < FIRST_SHOT || distance(p, q) >= 20)) {
      hold = true;
      s.think[p.id] = 0; // Waiting for a fair spot starts within range.
    } else if (ready && q.id === 0) {
      const waited = -s.think[p.id];
      const close =
        distance(p, q) < ELBOW_ROOM &&
        g.radius > 16 &&
        waited < habit.patience * 2;
      hold = close || (waited < habit.patience && !onScreen(g, p));
      if (hold) {
        const v = close
          ? direction(p.x - q.x, p.z - q.z)
          : direction(q.x + q.dx * 10 - p.x, q.z + q.dz * 10 - p.z);
        dx = v.x;
        dz = v.z;
      }
    }
    // During the opening, wait until the child has left the line of a kick meant for another.
    if (ready && q.id !== 0 && g.time < 16) {
      const me = g.players[0],
        line = direction(q.x - p.x, q.z - p.z);
      const x = me.x - p.x,
        z = me.z - p.z;
      const along = x * line.x + z * line.z;
      hold =
        me.alive &&
        along > 0 &&
        along < 24 &&
        Math.abs(x * line.z - z * line.x) < 2 + along * 0.25;
    }
    if (ready && !hold && distance(p, q) < 20) {
      const d = distance(p, q);
      const lead = q.moving
        ? Math.min(1.1, WINDUP + d / kickSpeed(p.armed === "thunder")) *
          habit.lead *
          (q.speed > 0 ? 8.5 : q.id === 0 ? 5.78 : profile.speed)
        : 0;
      const v = direction(q.x + q.dx * lead - p.x, q.z + q.dz * lead - p.z);
      const angle =
        (random(g) - 0.5) *
        Math.max(0.1, habit.error - (clamp(g.round, 1, 3) - 1) * 0.07);
      p.windup = WINDUP;
      p.windupDir = {
        x: v.x * Math.cos(angle) - v.z * Math.sin(angle),
        z: v.x * Math.sin(angle) + v.z * Math.cos(angle),
      };
      s.think[p.id] =
        habit.cadence - (clamp(g.round, 1, 3) - 1) * 0.35 + random(g) * 2;
    }
    const shelter = goalAt(g, p);
    if (shelter) {
      const v = direction(
        p.x - shelter.x || Math.sin(p.id),
        p.z - shelter.z || Math.cos(p.id),
      );
      dx = v.x;
      dz = v.z;
    }
    plan.x = dx;
    plan.z = dz;
  }
  const baseSpeed =
    profile.speed + (p.id % 3) * 0.12 + (clamp(g.round, 1, 3) - 1) * 0.12;
  move(p, plan.x, plan.z, dt, baseSpeed * (p.speed > 0 ? 8.5 / 5.78 : 1));
}
