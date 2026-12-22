import * as T from "three";
import type { makeAthlete } from "../athlete.ts";
import { reactionPose, type Reaction } from "../comedy.ts";
import { advanceGait, gait } from "../gait.ts";
import type { Game, Player } from "../game.ts";
import { swatch } from "./parts.ts";
import {
  AT, blend, ease, glance, hop, KEYS, KICK, KICK_SECONDS, LUNGE, newPose,
  perform, play, reach, run, stand, STUMBLE, TRAP,
} from "./cast-poses.ts";
import type { Eyes, Mouth } from "./cast-faces.ts";

type Rig = ReturnType<typeof makeAthlete>;

/** A damped spring: it lags behind, passes the target a little and settles. */
type Spring = { value: number; speed: number };
const spring = (): Spring => ({ value: 0, speed: 0 });
function pull(s: Spring, target: number, stiffness: number, damping: number, dt: number) {
  s.speed += ((target - s.value) * stiffness - s.speed * damping) * dt;
  s.value += s.speed * dt;
  return s.value;
}

/** What one player's body remembers between frames. */
export function moves(id: number) {
  return {
    pose: gait(id),
    /** Seconds since each short action started. */
    kickTime: 9, trapTime: 9, lungeTime: 9, stumbleTime: 9,
    windupTotal: 0,
    /** Had a ball in the last frame. */
    held: true,
    yaw: NaN,
    /** Where the body looks. It turns fast, but never jumps. */
    facing: 0,
    /** Follows the speed slowly. The difference is the push or the braking. */
    pace: 0,
    reach: 0,
    lean: spring(), bank: spring(), bounce: spring(), nod: spring(),
    drag: { hem: new T.Vector3(), hair: new T.Vector3() },
    clock: id * 1.7,
  };
}
export type Moves = ReturnType<typeof moves>;

const clamp = T.MathUtils.clamp;
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** Start the short actions that this frame's events ask for. */
export function notice(m: Moves, p: Player, game: Game) {
  for (const e of game.events) {
    if (e.player !== p.id) continue;
    if (e.kind === "kick") {
      m.kickTime = 0;
      m.windupTotal = 0;
    } else if (e.kind === "steal") {
      if (p.ball !== null) m.lungeTime = 0;
      else m.stumbleTime = 0;
    }
  }
  // Reach for the ball however it came: off the grass, recalled or caught.
  const held = p.ball !== null;
  if (held && !m.held && m.kickTime > 0.3 && m.lungeTime > 0) m.trapTime = 0;
  m.held = held;
}

/** Move the clocks and springs of a living player, seen or not. */
export function advance(m: Moves, p: Player, dx: number, dz: number, dt: number) {
  advanceGait(m.pose, dx, dz, p.dx, p.dz, dt, p.moving);
  const yaw = Math.atan2(-p.dx, -p.dz);
  if (dt <= 0) {
    if (Number.isNaN(m.yaw)) m.facing = yaw;
    m.yaw = yaw;
    return m.facing;
  }
  const s = Math.min(dt, 0.04);
  m.kickTime += dt;
  m.trapTime += dt;
  m.lungeTime += dt;
  m.stumbleTime += dt;
  m.clock += s;
  if (Number.isNaN(m.yaw)) m.yaw = m.facing = yaw;
  const turned = wrap(yaw - m.yaw);
  m.yaw = yaw;
  // A kick looks at its target at once.
  m.facing = m.kickTime < 0.03 ? yaw : yaw - wrap(yaw - m.facing) * Math.exp(-s * 26);
  const going = m.pose.strength * (m.pose.reverse ? -1 : 1);
  m.pace += (going - m.pace) * (1 - Math.exp(-s * 5.5));
  const push = going - m.pace;
  // An eager start tips forward at once; the springs overshoot and settle.
  pull(m.lean, clamp(-push, -1, 1) * 0.42, 260, 22, s);
  pull(m.bank, clamp(turned / dt, -3, 3) * 0.105 * m.pose.strength, 130, 15, s);
  const step = Math.sin(m.pose.phase * 2) * m.pose.strength;
  pull(m.bounce, step * 0.26 - going * 0.3 + push * 0.5, 190, 9, s);
  pull(m.nod, -m.bank.value * 1.4 + Math.cos(m.pose.phase) * 0.12 * m.pose.strength, 150, 8, s);
  m.drag.hem.set(clamp(m.bounce.value * 0.5, -0.4, 0.3), 0, clamp(m.nod.value * 0.5, -0.3, 0.3));
  m.drag.hair.set(clamp(-m.bounce.value * 0.9, -0.6, 0.6), 0, clamp(m.nod.value, -0.5, 0.5));
  return m.facing;
}

/** Is a kicked ball of somebody else coming close? */
function threatened(p: Player, game: Game) {
  for (const b of game.balls) {
    if (!b.hot || b.owner === p.id) continue;
    const dx = p.x - b.x, dz = p.z - b.z;
    if (dx * dx + dz * dz < 64 && dx * b.vx + dz * b.vz > 0) return true;
  }
  return false;
}
/** How much to stretch toward a loose ball in front, 0 to 1. */
function grasping(p: Player, game: Game) {
  if (p.ball !== null || !p.moving) return 0;
  let best = 0;
  for (const b of game.balls) {
    if (b.holder !== null || b.hot) continue;
    const dx = b.x - p.x, dz = b.z - p.z, far = Math.hypot(dx, dz);
    if (far < 7 && dx * p.dx + dz * p.dz > far * 0.7) best = Math.max(best, 1 - ease((far - 3) / 4));
  }
  return best;
}

const ICE = "#7fe4ff", GHOST = "#cdb4ff", GIANT = "#ffc23d", FAST = "#6cf3ff", ANGRY = "#ff3b22";

/** Pose and expression of a living player for this frame. */
export function live(rig: Rig, m: Moves, p: Player, game: Game, dt: number, reduce: boolean, near: boolean) {
  const { stance: out } = rig, { pose } = m;
  const strength = reduce ? 0 : pose.strength;
  stand(out, m.clock, p.id, reduce);
  if (strength > 0) {
    idle.set(out);
    run(out, pose.phase, strength, pose.direction);
    blend(out, idle, 1 - ease(strength * 2.4), AT.tilt, AT.footL);
    blend(out, idle, 1 - ease(strength * 5), AT.footL, AT.squash);
  }
  let eyes: Eyes = "open", mouth: Mouth = p.ball === null ? "firm" : "smile";
  if (!reduce) {
    const braking = clamp(m.pace - Math.max(0, pose.strength) - 0.12, 0, 1) * (1 - strength);
    blend(out, KEYS.brake, ease(braking * 2.1));
    out[AT.tilt]! += m.lean.value * 0.6;
    out[AT.chest]! += m.lean.value * 0.4;
    out[AT.head]! -= m.lean.value * 0.7;
    // Lean into a turn over planted feet.
    out[AT.tilt + 2]! += m.bank.value;
    out[AT.hip]! -= Math.sin(m.bank.value) * 0.62;
    out[AT.head + 2]! -= m.bank.value * 0.7;
    out[AT.head + 1]! += clamp(m.bank.value * 1.6, -0.5, 0.5);
    const goal = near ? grasping(p, game) : 0;
    m.reach += (goal - m.reach) * (1 - Math.exp(-dt * 12));
    reach(out, m.reach, m.clock);
    if (p.freeze > 0) {
      // Stunned: limp, and swaying in a slow circle.
      blend(out, KEYS.sad, 0.8);
      out[AT.tilt]! += Math.sin(m.clock * 5) * 0.09;
      out[AT.tilt + 2]! += Math.cos(m.clock * 5) * 0.12;
      out[AT.head + 2]! += Math.cos(m.clock * 5 - 0.8) * 0.3;
    }
    const legs = 1 - strength * 0.85;
    if (m.trapTime < 0.4) {
      play(out, TRAP, m.trapTime, legs);
    }
    if (m.lungeTime < 0.45) play(out, LUNGE, m.lungeTime, 0.35 + 0.65 * legs);
    if (m.stumbleTime < 0.6) play(out, STUMBLE, m.stumbleTime, 0.6 + 0.4 * legs);
    const { windup } = p;
    if (windup > 0) {
      m.windupTotal = Math.max(m.windupTotal, windup);
      // Swing back fast, then hang there and tremble until the kick.
      const age = m.windupTotal - windup;
      blend(out, KEYS.windup, ease((age + 0.02) / 0.16));
      const held = ease((age - 0.12) / 0.1);
      const strain = clamp(age / m.windupTotal, 0, 1);
      out[AT.footR + 1]! += (0.12 * strain + Math.sin(m.clock * 40) * 0.02) * held;
      out[AT.tilt]! -= 0.16 * strain * held;
      out[AT.chest + 1]! -= 0.18 * strain * held;
      out[AT.right + 2]! += 0.3 * strain * held;
      out[AT.squash]! += 0.05 * strain * held;
    } else if (m.kickTime > KICK_SECONDS) m.windupTotal = 0;
    if (m.kickTime < KICK_SECONDS) {
      play(out, KICK, m.kickTime);
      // A small hop on the standing foot lets the power out.
      hop(out, 0.07 * Math.sin(clamp((m.kickTime - 0.07) / 0.2, 0, 1) * Math.PI));
    }
  }
  // The warning is information, so reduced motion shows it as a still pose.
  else if (p.windup > 0) blend(out, KEYS.windup, 1);
  const look = reduce ? 0 : glance(m.clock, p.id);
  if (strength < 0.2 && Math.abs(look) > 0.55) eyes = look > 0 ? "left" : "right";
  if (strength > 0.5) eyes = p.ball === null ? "focus" : "open";
  if (near && threatened(p, game)) (eyes = "shock"), (mouth = "oh");
  if (m.reach > 0.3) (eyes = "focus"), (mouth = "shout");
  if (p.speed > 0 && p.moving) (eyes = "focus"), (mouth = "teeth");
  if (p.grow > 0 && !p.moving) (eyes = "happy"), (mouth = "grin");
  if (m.trapTime < 0.7 || m.lungeTime < 0.9) (eyes = "happy"), (mouth = "grin");
  if (m.stumbleTime < 0.45) (eyes = "shock"), (mouth = "oh");
  else if (m.stumbleTime < 1.4) (eyes = "sad"), (mouth = "frown");
  if (m.kickTime < 0.16) (eyes = "effort"), (mouth = "shout");
  else if (m.kickTime < 0.75) (eyes = "open"), (mouth = "grin");
  if (p.windup > 0) (eyes = "focus"), (mouth = "teeth");
  if (p.freeze > 0) (eyes = "dizzy"), (mouth = "wobble");
  // Blink now and then; the lids need two pictures.
  if (eyes === "open" || eyes === "focus") {
    const blink = (m.clock + p.id * 0.61 + 1) % 3.1;
    if (blink < 0.05 || (blink > 0.11 && blink < 0.16)) eyes = "half";
    else if (blink < 0.11) eyes = "closed";
  }
  rig.face(eyes, mouth);
  if (p.freeze > 0) rig.aura(swatch(ICE), 1, 0.5, 0.7);
  else if (p.windup > 0) rig.aura(swatch(ANGRY), 1, 0.05, 0.4 + 1.2 * (1 - p.windup / Math.max(p.windup, m.windupTotal)));
  else if (p.ghost > 0) rig.aura(swatch(GHOST), 1, 0.72, 1.1);
  else if (p.grow > 0) rig.aura(swatch(GIANT), 1, 0.08, 0.75);
  else if (p.speed > 0) rig.aura(swatch(FAST), 1, 0.06, 0.6);
  else rig.aura(null);
}
const idle = newPose();

/** Pose and expression in the air and on the grass after a knockout. */
export function tumble(rig: Rig, kind: Reaction, age: number, gag: ReturnType<typeof reactionPose>, reduce: boolean) {
  const { stance: out } = rig;
  rig.aura(null);
  if (reduce) {
    stand(out, 0, 0, true);
    blend(out, KEYS.sad, 0.6);
    rig.face("dizzy", "wobble");
    return rig.apply();
  }
  const flail = Math.sin(age * 24);
  switch (kind) {
    case "ball":
      out.set(KEYS.star);
      out[AT.left]! += flail * 0.3;
      out[AT.right]! -= flail * 0.3;
      break;
    case "trap":
      out.set(KEYS.slip);
      out[AT.left]! += flail * 0.7;
      out[AT.right]! -= flail * 0.7;
      out[AT.footL + 2]! += flail * 0.12;
      break;
    case "car":
      out.set(KEYS.star);
      blend(out, KEYS.tuck, ease((gag.air - 0.08) / 0.2));
      break;
    default:
      // Swim and pedal in the light of the plane.
      out.set(KEYS.climb);
      for (let j = 0; j < 2; j++) {
        const side = j ? -1 : 1, arm = j ? AT.right : AT.left, foot = j ? AT.footR : AT.footL;
        out[arm]! += side * flail * 0.7;
        out[arm + 3]! += side * flail * 0.4;
        out[foot + 1]! += side * Math.cos(age * 20) * 0.2;
        out[foot + 2]! += side * Math.sin(age * 20) * 0.34;
      }
  }
  if (gag.sit > 0) {
    blend(out, KEYS.sit, gag.sit);
    const daze = age * 5.2;
    out[AT.waist + 2]! += Math.sin(daze) * 0.12 * gag.dizzy;
    out[AT.chest]! += Math.cos(daze) * 0.08 * gag.dizzy;
    out[AT.head + 2]! += Math.sin(daze - 0.5) * 0.34 * gag.dizzy;
    out[AT.head]! += Math.cos(daze - 0.5) * 0.14 * gag.dizzy;
  }
  out[AT.squash] = gag.squash;
  if (gag.sit > 0.5) rig.face("dizzy", "wobble");
  else if (kind === "car" && gag.air > 0.3) rig.face("effort", "teeth");
  else rig.face("shock", "shout");
  rig.apply();
}

/** The winner of a round: a big jump, a wave, and more jumps. */
export function rejoice(rig: Rig, m: Moves, age: number, reduce: boolean) {
  const part = age % 3.7;
  if (reduce) return rig.act("cheer", 0, true);
  const jumping = part < 1.84;
  perform(rig.stance, mood, jumping ? "cheer" : "wave", jumping ? part : part - 1.84, 0, false);
  rig.face(mood.eyes, mood.mouth);
  rig.aura(null);
  rig.apply(m.drag);
}
const mood = { eyes: "open" as Eyes, mouth: "smile" as Mouth };
