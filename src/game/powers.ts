import { boomerangs } from "./balls.ts";
import { contact, direction, distance } from "./geometry.ts";
import { hit } from "./knockouts.ts";
import { activateGoal, inGoal, shelters } from "./shelters.ts";
import { emit, state } from "./state.ts";
import {
  GOAL_RADIUS,
  MINI_LIFETIME,
  playerScale,
  powers,
  type Ball,
  type Game,
  type MiniBall,
  type Pickup,
  type Player,
  type Power,
} from "./types.ts";
import { settle } from "../navigation.ts";

const rushGifts = new WeakMap<Pickup, number>();

// A clear path must exist before energy is spent. Cover can still break
// the lock if either player moves behind a goal during the charge.
function clearShot(g: Game, source: Player, target: Player, range: number) {
  return (
    target.alive &&
    target !== source &&
    distance(source, target) <= range &&
    !shelters(g).some(
      (goal) => contact(source, target, goal, GOAL_RADIUS) !== undefined,
    )
  );
}

function nearestHandTarget(g: Game, source: Player, range: number) {
  let nearest: Player | undefined;
  for (const q of g.players) {
    if (
      clearShot(g, source, q, range) &&
      (!nearest || distance(source, q) < distance(source, nearest))
    )
      nearest = q;
  }
  return nearest;
}

/** Shared by button readiness and purchase validation. Empty means ready. */
export function powerBlock(g: Game, id: Power, actor = 0): string {
  const p = g.players[actor],
    spec = powers.find((v) => v.id === id);
  if (!spec) return "Unknown power";
  if (
    actor !== 0 &&
    (id === "lightning" ||
      id === "pulse" ||
      id === "slow" ||
      id === "laser" ||
      id === "mini")
  )
    return "Player-only power";
  if (!p?.alive) return "You are out";
  if (g.winner !== null) return "Round finished";
  if (p.energy < spec.cost) return `Need ${spec.cost} energy`;
  if (
    (id === "lightning" || id === "pulse" || id === "laser" || id === "mini") &&
    inGoal(g, p)
  )
    return "Leave the goal to attack";
  if (
    id === "lightning" &&
    !g.players.some((q) => q.alive && q.id !== p.id && !inGoal(g, q))
  )
    return "No exposed rivals";
  if (id === "boomerang" && g.balls.some((b) => boomerangs.get(b)?.owner === actor))
    return "Boomerang is flying";
  if (id === "recall" && p.ball !== null) return "You have a ball";
  if ((id === "triple" || id === "thunder" || id === "boomerang") && p.ball === null)
    return "Get a ball first";
  if ((id === "triple" || id === "thunder" || id === "boomerang") && p.armed !== null)
    return "Kick your powered ball first";
  if (
    (id === "laser" || id === "mini") &&
    (g.beams.some((beam) => beam.source === actor) ||
      g.minis.some((mini) => mini.source === actor))
  )
    return "Hand power is active";
  if (id === "laser" && !nearestHandTarget(g, p, 32))
    return "Get closer to a rival in the open";
  if (id === "grow" && p.grow > 0) return "Giant is active";
  if (id === "shrink" && p.shrink > 0) return "Tiny is active";
  if (id === "shield" && p.shield) return "Shield is active";
  if (id === "speed" && p.speed > 0) return "Speed is active";
  if (id === "magnet" && p.magnet > 0) return "Magnet is active";
  if (id === "ghost" && p.ghost > 0) return "Ghost is active";
  if (id === "ice" && g.ice > 0) return "Cars are frozen";
  if (id === "armor" && p.armor > 0) return "Force field is active";
  if (id === "slow" && g.slow > 0) return "Slow motion is active";
  if (
    id === "clear" &&
    !g.pickups.some((item) => item.kind === "trap") &&
    !g.shots.some((shot) => shot.kind === "trap")
  )
    return "No traps to sweep";
  if (
    id === "warp" &&
    !shelters(g).some(
      (goal) =>
        goal.remaining <= 0 &&
        !g.players.some((q) => q.alive && distance(q, goal) <= GOAL_RADIUS),
    )
  )
    return "No fresh safe goal";
  if (id === "magnet" && g.pickups.some((item) => rushGifts.get(item) === p.id))
    return "Collect your rush gifts first";
  if (id === "refill") {
    if (p.magnet > 0) return "Wait for magnet to finish";
    if (g.radius < 30) return "Field too small for Gift Rush";
    if (g.time < state(g).refillAt[p.id]) return "Gift Rush is recharging";
    const origin = state(g).refillOrigin[p.id];
    if (origin && distance(p, origin) < 14)
      return "Move 14m before another rush";
  }
  if (
    id === "pulse" &&
    !g.players.some(
      (q) => q.alive && q.id !== p.id && !inGoal(g, q) && distance(p, q) <= 24,
    )
  )
    return "No rivals within 24m";
  return "";
}

export function usePower(
  g: Game,
  power: Power,
  targets: number[] = [],
): boolean {
  return usePowerFor(g, 0, power, targets);
}

/** Shared purchase path: every actor pays energy and receives identical effects. */
export function usePowerFor(
  g: Game,
  actor: number,
  power: Power,
  targets: number[] = [],
): boolean {
  if (powerBlock(g, power, actor)) return false;
  const p = g.players[actor],
    spec = powers.find((v) => v.id === power)!;
  if (power === "lightning") {
    const unique = [...new Set(targets)];
    if (
      !unique.length ||
      unique.length > 2 ||
      unique.some(
        (id) =>
          id === p.id || !g.players[id]?.alive || inGoal(g, g.players[id]),
      )
    )
      return false;
    p.energy -= spec.cost;
    emit(g, "power", p, "Lightning!", p.id);
    const strike = g.events[g.events.length - 1];
    strike.power = power;
    strike.targets = unique.map((id) => {
      const q = g.players[id],
        shield = q.shield,
        giant = q.grow > 0;
      if (hit(g, q, p.id, `${p.name} struck with lightning`))
        return { id, result: "out" };
      const used = (shield && !q.shield) || (giant && q.grow <= 0);
      return { id, result: used ? "saved" : "blocked" };
    });
    return true;
  }
  p.energy -= spec.cost;
  let message = "Next kick powered!";
  if (power === "grow") {
    p.grow = 8;
    p.shrink = 0;
    message = "Giant · Blocks one hit";
  } else if (power === "shrink") {
    p.shrink = 8;
    p.grow = 0;
    message = "Tiny · Speed boost";
  } else if (power === "laser") {
    const target = nearestHandTarget(g, p, 32)!;
    faceHandTarget(g, p, target);
    g.beams.push({
      source: p.id,
      target: target.id,
      remaining: 0.55,
      duration: 0.55,
    });
    message = "Hand laser locked!";
  } else if (power === "mini") {
    const target = nearestHandTarget(g, p, 24);
    const v = target
      ? direction(target.x - p.x, target.z - p.z)
      : { x: p.dx, z: p.dz };
    if (target) faceHandTarget(g, p, target);
    const touched = new Set<number>();
    for (const angle of [-0.36, -0.18, 0, 0.18, 0.36]) {
      const dx = v.x * Math.cos(angle) - v.z * Math.sin(angle),
        dz = v.x * Math.sin(angle) + v.z * Math.cos(angle);
      const mini: MiniBall = {
        source: p.id,
        x: p.x + dx * 1.05,
        z: p.z + dz * 1.05,
        vx: dx * 18,
        vz: dz * 18,
        remaining: MINI_LIFETIME,
      };
      miniBursts.set(mini, touched);
      g.minis.push(mini);
    }
    message = "Five mini balls!";
  } else if (power === "clear") {
    g.pickups = g.pickups.filter((item) => item.kind !== "trap");
    g.shots = g.shots.filter((shot) => shot.kind !== "trap");
    message = "Traps swept away!";
  } else if (power === "armor") {
    p.armor = 8;
    message = "Force field! 8s";
  } else if (power === "slow") {
    g.slow = 7;
    message = "Slow motion! 7s";
  } else if (power === "warp") {
    const goal = shelters(g)
      .filter(
        (goal) =>
          goal.remaining <= 0 &&
          !g.players.some((q) => q.alive && distance(q, goal) <= GOAL_RADIUS),
      )
      .sort((a, b) => distance(p, a) - distance(p, b))[0];
    p.x = goal.x;
    p.z = goal.z;
    activateGoal(g);
    message = "Safe warp! 11s";
  } else if (power === "refill") {
    // Two gifts yield a small reward only after a real trip; never at the player's feet.
    const inward = Math.atan2(-p.z, -p.x);
    for (const offset of [-0.22, 0.22]) {
      const point = settle(
        p.x + Math.cos(inward + offset) * 22,
        p.z + Math.sin(inward + offset) * 22,
        1,
        g.radius - 3,
      );
      const item: Pickup = { ...point, kind: "gift", life: 24 };
      rushGifts.set(item, p.id);
      g.pickups.push(item);
    }
    state(g).refillAt[p.id] = g.time + 18;
    state(g).refillOrigin[p.id] = { x: p.x, z: p.z };
    message = "Two gifts ahead! Go get them";
  } else if (power === "speed") {
    p.speed = 7;
    message = "Super speed! 7s";
  } else if (power === "shield") {
    p.shield = true;
    message = "Shield ready!";
  } else if (power === "magnet") {
    p.magnet = 10;
    message = "Gift magnet! 10s";
  } else if (power === "ghost") {
    p.ghost = 10;
    message = "Cars cannot touch you! 10s";
  } else if (power === "ice") {
    g.ice = 7;
    message = "All cars frozen! 7s";
  } else if (power === "pulse") {
    for (const q of g.players)
      if (q.alive && q.id !== p.id && !inGoal(g, q) && distance(p, q) <= 24)
        q.freeze = Math.max(q.freeze, 4);
    message = "Nearby rivals stunned! 4s";
  } else if (power === "recall") {
    const ball: Ball = {
      x: p.x,
      z: p.z,
      vx: 0,
      vz: 0,
      owner: p.id,
      holder: p.id,
      hot: false,
      giant: false,
    };
    // Reclaim your last loose ball; never take one held by a rival.
    let slot = g.balls.findIndex((b) => b.holder === null && b.owner === p.id);
    if (slot < 0)
      slot = g.balls.findIndex(
        (b) => b.holder === null && !b.hot && b.owner === null,
      );
    if (slot < 0) slot = g.balls.length;
    g.balls[slot] = ball;
    state(g).ages[slot] = 0;
    p.ball = slot;
    message = "Ball recalled!";
  } else {
    p.armed = power;
    if (power === "boomerang") message = "Next kick comes back!";
  }
  emit(g, "power", p, message, p.id);
  g.events[g.events.length - 1].power = power;
  return true;
}

function faceHandTarget(g: Game, p: Player, target: Player) {
  const v = direction(target.x - p.x, target.z - p.z);
  p.dx = v.x;
  p.dz = v.z;
  if (p.id === 0) g.yaw = Math.atan2(v.x, -v.z);
}

// A fan can contact at most two distinct rivals; overlapping pellets never strip defenses twice.
const miniBursts = new WeakMap<MiniBall, Set<number>>();
export function handPowers(g: Game, dt: number) {
  if (!g.beams.length && !g.minis.length) return;
  for (const beam of g.beams) {
    const source = g.players[beam.source],
      target = g.players[beam.target];
    if (!source?.alive || !target || !clearShot(g, source, target, 32)) {
      beam.remaining = 0;
      continue;
    }
    beam.remaining = Math.max(0, beam.remaining - dt);
    if (beam.remaining === 0)
      hit(g, target, source.id, `${source.name} hit you with a hand laser`);
  }
  g.beams = g.beams.filter((beam) => beam.remaining > 0);
  for (const mini of g.minis) {
    const source = g.players[mini.source];
    const touched = miniBursts.get(mini) ?? new Set<number>();
    miniBursts.set(mini, touched);
    if (!source?.alive || inGoal(g, source) || touched.size >= 2) {
      mini.remaining = 0;
      continue;
    }
    const start = { x: mini.x, z: mini.z };
    mini.x += mini.vx * dt;
    mini.z += mini.vz * dt;
    mini.remaining -= dt;
    const contacts: { t: number; player?: Player }[] = [];
    for (const goal of shelters(g)) {
      const t = contact(start, mini, goal, GOAL_RADIUS);
      if (t !== undefined) contacts.push({ t });
    }
    for (const target of g.players) {
      if (!target.alive || target.id === mini.source || touched.has(target.id))
        continue;
      const t = contact(start, mini, target, 0.18 + 0.65 * playerScale(target));
      if (t !== undefined) contacts.push({ t, player: target });
    }
    contacts.sort((a, b) => a.t - b.t);
    const collision = contacts[0];
    if (collision) {
      mini.remaining = 0;
      if (collision.player) {
        touched.add(collision.player.id);
        hit(
          g,
          collision.player,
          source.id,
          `${source.name} hit you with a mini ball`,
        );
      }
    }
    if (Math.hypot(mini.x, mini.z) > g.radius) mini.remaining = 0;
  }
  g.minis = g.minis.filter(
    (mini) => mini.remaining > 0 && (miniBursts.get(mini)?.size ?? 0) < 2,
  );
}
