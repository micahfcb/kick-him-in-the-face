/** Presentation only: these poses never change player positions or physics. */
import type { Player } from "./game.ts";

export type Reaction = NonNullable<Player["outBy"]>;
/** The match looks away 1.45 s after the player's own knockout. */
const SECONDS: Record<Reaction, number> = { ball: 1.45, trap: 1.45, car: 1.45, plane: 1.4 };
/** When the fall starts and ends, and how high it goes. */
const FLIGHT: Record<Reaction, [from: number, to: number, height: number]> = {
  ball: [0.06, 0.74, 1.75],
  trap: [0.05, 0.62, 0.85],
  car: [0.06, 0.88, 2.6],
  plane: [0.16, 1.4, 14],
};
const TURN = Math.PI * 2;
const clamp = (v: number) => Math.max(0, Math.min(1, v));
const ease = (v: number) => {
  const t = clamp(v);
  return t * t * (3 - 2 * t);
};

/** Give one of these to reactionPose() on every frame to reuse it. */
export const stillPose = () => ({
  t: 0,
  height: 0,
  roll: 0,
  pitch: 0,
  spin: 0,
  /** Bigger just before the puff, then nothing. */
  scale: 1,
  /** Share of the trick in the air, 0 to 1. */
  air: 0,
  /** 1 while sitting on the grass. */
  sit: 0,
  dizzy: 0,
  /** Positive is flat and wide, negative is tall and thin. */
  squash: 0,
});

/** A knockout in four beats: the hit, one clear trick in the air, a soft
 * landing on the seat of the shorts with stars, and a puff. */
export function reactionPose(age: number, kind: Reaction, reduced = false, pose = stillPose()) {
  const duration = SECONDS[kind], t = clamp(age / duration);
  const pop = clamp((age - duration + 0.2) / 0.2);
  pose.t = t;
  pose.height = pose.roll = pose.pitch = pose.spin = 0;
  pose.air = pose.sit = pose.dizzy = pose.squash = 0;
  pose.scale = t === 1 ? 0 : (1 + 0.5 * pop * (1 - pop)) * (1 - pop * pop);
  if (reduced) {
    pose.height = Math.sin(t * Math.PI) * 0.25;
    pose.scale = 1 - clamp((t - 0.72) / 0.28);
    return pose;
  }
  const flight = FLIGHT[kind], from = flight[0], to = flight[1], height = flight[2];
  const air = (pose.air = clamp((age - from) / (to - from)));
  const landed = age - to;
  // Everybody flattens for a moment when hit, then stretches on the way up.
  const hit = age < from ? Math.sin((age / from) * Math.PI) * 0.24 : 0;
  pose.squash = hit - 0.12 * Math.sin(clamp(air * 2.4) * Math.PI);
  if (kind === "plane") {
    pose.height = air * air * height;
    pose.roll = Math.sin(age * 17) * 0.16 * air ** 0.5;
    pose.pitch = -0.16 * air;
    pose.spin = air * air * 5;
    return pose;
  }
  pose.height = 4 * air * (1 - air) * height;
  if (kind === "ball") {
    // Cartwheel, a little faster at first.
    pose.roll = TURN * (air * 0.6 + ease(air) * 0.4);
    pose.spin = air * 0.9;
  } else if (kind === "car") pose.pitch = TURN * (air * 0.5 + ease(air) * 0.5);
  // The feet shoot forward and the back tips over. One full turn less is the
  // same attitude, and keeps the sign apart from the somersault.
  else pose.pitch = 1.4 * ease(air / 0.55) * (1 - ease((air - 0.6) / 0.4)) - TURN;
  if (landed >= 0) {
    pose.height = 0.2 * Math.max(0, Math.sin(clamp(landed / 0.2) * Math.PI));
    pose.squash = 0.3 * Math.exp(-8 * landed) * Math.cos(landed * 24);
  }
  pose.sit = kind === "car" ? ease((air - 0.72) / 0.28) : ease((air - 0.66) / 0.34);
  pose.dizzy = ease((landed - 0.02) / 0.12) * (1 - pop);
  return pose;
}
