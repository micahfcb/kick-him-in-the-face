import { stanceAt, STRIDE } from "../gait.ts";
import type { Eyes, Mouth } from "./cast-faces.ts";

/** Poses as plain numbers. Feet are places on the ground, and the rig bends
 * the legs to reach them, so a planted foot stays planted in every blend. */
export type Pose = Float32Array;
/** Where each part of a pose starts. Angles are in radians; for arms and legs
 * a positive x swings forward, and positive y and z turn away from the body. */
export const AT = {
  hip: 0, tilt: 3, waist: 6, chest: 9, head: 12,
  left: 15, right: 20, footL: 25, footR: 30, squash: 35,
} as const;
const ARMS = [AT.left, AT.right] as const;
const POSE_SIZE = 36;
export const newPose = (): Pose => new Float32Array(POSE_SIZE);

type Key = {
  /** Move of the pelvis from standing: right, up, back. */
  hip?: number[];
  tilt?: number[]; waist?: number[]; chest?: number[]; head?: number[];
  /** Shoulder x, y, z, then elbow and wrist. `arms` sets both sides. */
  arms?: number[]; left?: number[]; right?: number[];
  /** Outward, height, back, pitch (heel up is negative), turned out. */
  feet?: number[]; footL?: number[]; footR?: number[];
  squash?: number;
};
const ARM = [0.04, 0, 0.17, 0.3, 0], FOOT = [0.02, 0, 0, 0, 0.16];
function key(k: Key): Pose {
  const p = newPose();
  for (const part of ["hip", "tilt", "waist", "chest", "head"] as const)
    if (k[part]) p.set(k[part], AT[part]);
  p.set(k.left ?? k.arms ?? ARM, AT.left);
  p.set(k.right ?? k.arms ?? ARM, AT.right);
  p.set(k.footL ?? k.feet ?? FOOT, AT.footL);
  p.set(k.footR ?? k.feet ?? FOOT, AT.footR);
  p[AT.squash] = k.squash ?? 0;
  return p;
}

/** The named key poses. */
export const KEYS = {
  /** At ease but ready: weight on one leg, soft knees, arms off the body. */
  stand: key({
    hip: [-0.025, -0.028, 0.005], tilt: [-0.02, 0.05, 0.035], waist: [-0.02, 0, -0.02], chest: [0.02, -0.04, -0.03],
    head: [0.03, 0, 0.02], left: [-0.06, 0.1, 0.27, 0.36, 0.1], right: [0, 0.1, 0.3, 0.3, 0.1],
    footL: [0.035, 0, 0.05, 0, 0.24], footR: [0.065, 0, -0.07, 0, 0.3],
  }),
  // Kick: cocked, contact, follow-through.
  cock: key({
    hip: [-0.05, -0.05, 0.03], tilt: [-0.12, -0.35, 0.06], waist: [0.06, -0.12, 0], chest: [0.12, -0.3, 0],
    head: [-0.05, 0.6, 0], left: [0.9, 0.2, 0.75, 0.5, 0], right: [-0.9, 0, 0.6, 0.7, 0],
    footL: [-0.03, 0, -0.04, 0, 0.25], footR: [0.04, 0.42, 0.62, -1.15, 0],
  }),
  strike: key({
    hip: [-0.05, -0.02, -0.06], tilt: [0.16, 0.38, 0.05], waist: [0.1, 0.1, 0], chest: [0.08, 0.1, 0],
    head: [-0.22, -0.4, 0], left: [-0.75, 0, 0.75, 0.45, 0], right: [0.35, 0, 1.0, 0.4, 0],
    footL: [-0.03, 0, 0.0, 0, 0.3], footR: [-0.05, 0.56, -0.88, -0.3, 0], squash: -0.05,
  }),
  follow: key({
    hip: [-0.04, 0.0, -0.1], tilt: [0.34, 0.5, 0.05], waist: [0.1, 0.12, 0], chest: [-0.08, 0.16, 0],
    head: [-0.36, -0.6, 0], left: [-0.85, 0, 1.0, 0.35, 0], right: [0.5, 0, 1.25, 0.35, 0],
    footL: [-0.03, 0, 0.0, -0.42, 0.3], footR: [-0.1, 0.98, -0.84, 0.1, 0], squash: -0.06,
  }),
  // The rival's warning: one leg far behind, arms wide, body wound up.
  windup: key({
    hip: [-0.13, -0.06, -0.02], tilt: [-0.4, -0.62, 0.3], waist: [0.04, -0.12, -0.04], chest: [0.1, -0.24, -0.1],
    head: [0.24, 0.86, -0.12], left: [1.5, 0.1, 1.05, 0.15, 0], right: [-0.7, 0, 1.75, 0.2, 0],
    footL: [-0.1, 0, -0.03, 0, 0.3], footR: [0.42, 0.92, 0.62, -1.7, 0.2],
  }),
  /** Braking: heels dug in, body behind the feet. */
  brake: key({
    hip: [0, -0.055, 0.1], tilt: [0.24, 0.12, 0], waist: [0.04, 0, 0], chest: [-0.1, 0.1, 0], head: [-0.18, -0.2, 0],
    left: [0.65, 0, 0.95, 0.5, 0], right: [-0.25, 0, 1.0, 0.6, 0],
    footL: [0.05, 0, -0.36, 0.34, 0.12], footR: [0.07, 0, 0.12, -0.2, 0.3],
  }),
  /** Trapping a ball with a soft foot. */
  trap: key({
    hip: [-0.05, -0.07, 0.03], tilt: [0.05, 0.1, 0.06], chest: [-0.16, 0, 0], head: [-0.24, 0, 0],
    left: [0.3, 0, 0.95, 0.5, 0], right: [0.1, 0, 0.9, 0.6, 0],
    footL: [0.0, 0, 0.05, 0, 0.3], footR: [0.02, 0.2, -0.4, 0.4, 0], squash: 0.04,
  }),
  /** Stealing it with a long, low step. */
  lunge: key({
    hip: [0.02, -0.25, -0.1], tilt: [-0.2, 0.3, -0.08], chest: [-0.12, 0.15, 0], head: [0.24, -0.3, 0],
    left: [-0.6, 0, 0.9, 0.5, 0], right: [0.7, 0, 0.8, 0.6, 0],
    footL: [0.03, 0, 0.42, -0.6, 0.2], footR: [0.03, 0.05, -0.55, 0.12, 0],
  }),
  /** Robbed: a surprised wobble. */
  stumble: key({
    hip: [0.04, -0.06, 0.08], tilt: [0.2, -0.25, 0.1], chest: [0.12, -0.2, 0.08], head: [0.1, 0.3, 0],
    left: [1.6, 0, 1.2, 0.5, 0], right: [0.9, 0, 1.6, 0.6, 0],
    footL: [0.05, 0.1, -0.24, 0.3, 0.1], footR: [0.06, 0, 0.12, 0, 0.3],
  }),
  // Knockouts. In the air the feet are places relative to the body.
  star: key({
    hip: [0, 0.02, 0], chest: [0.12, 0, 0], head: [0.1, 0, 0], arms: [0.1, 0, 1.95, 0.25, 0],
    feet: [0.42, 0.16, 0, -0.5, 0.3],
  }),
  slip: key({
    hip: [0, -0.05, 0], tilt: [0.1, 0, 0], chest: [-0.35, 0, 0], head: [-0.4, 0, 0],
    left: [1.5, 0, 1.0, 0.4, 0], right: [2.0, 0, 0.9, 0.3, 0],
    footL: [0.08, 0.42, -0.6, 0.6, 0.2], footR: [0.1, 0.72, -0.5, 0.8, 0.2],
  }),
  tuck: key({
    hip: [0, 0.02, 0], tilt: [-0.2, 0, 0], waist: [-0.35, 0, 0], chest: [-0.4, 0, 0], head: [-0.3, 0, 0],
    arms: [1.1, 0.3, 0.2, 1.2, 0], feet: [0.03, 0.56, -0.24, 0.1, 0.1],
  }),
  climb: key({
    hip: [0, 0, 0], tilt: [0.05, 0, 0], chest: [0.16, 0, 0], head: [0.35, 0, 0],
    arms: [2.5, 0, 0.6, 0.6, 0], feet: [0.08, 0.3, -0.1, -0.5, 0.2],
  }),
  /** Sitting on the grass, seeing stars. */
  sit: key({
    hip: [0, -0.79, 0.12], tilt: [0.18, 0, 0], waist: [-0.12, 0, 0], chest: [-0.14, 0, 0], head: [-0.12, 0, 0],
    left: [-0.5, 0, 0.42, 0.12, -0.3], right: [-0.5, 0, 0.42, 0.12, -0.3],
    feet: [0.13, 0.02, -0.58, 0.35, 0.35],
  }),
  // Celebrations.
  cheer: key({
    hip: [0, -0.03, 0], tilt: [0.03, 0, 0], waist: [0.06, 0, 0], chest: [0.12, 0, 0], head: [0.2, 0, 0],
    arms: [0.15, 0, 2.62, 0.3, 0], feet: [0.07, 0, 0, 0, 0.3],
  }),
  crouch: key({
    hip: [0, -0.24, 0.04], tilt: [-0.3, 0, 0], waist: [-0.1, 0, 0], chest: [-0.1, 0, 0], head: [0.35, 0, 0],
    arms: [-0.7, 0, 0.35, 0.5, 0], feet: [0.07, 0, 0, 0, 0.3], squash: 0.08,
  }),
  wave: key({
    hip: [-0.03, -0.02, 0], tilt: [0, 0, 0.04], chest: [0.04, 0, 0.05], head: [0.05, 0, -0.08],
    left: [-0.25, 0, 0.42, 1.2, 0], right: [0.1, 0, 2.35, 0.35, 0],
    footL: [0.05, 0, 0.02, 0, 0.3], footR: [0.07, 0, -0.03, 0, 0.3],
  }),
  clap: key({
    hip: [0, -0.02, 0], tilt: [-0.03, 0, 0], chest: [0.02, 0, 0], head: [0.04, 0, 0],
    arms: [0.63, 0.56, 0.27, 1.58, 0], feet: [0.05, 0, 0, 0, 0.25],
  }),
  trophy: key({
    hip: [0, 0, 0], tilt: [0.04, 0, 0], waist: [0.06, 0, 0], chest: [0.1, 0, 0], head: [0.32, 0, 0],
    arms: [2.8, 0, -0.2, 0.28, 0.2], feet: [0.08, 0, 0, 0, 0.3],
  }),
  hug: key({
    hip: [0, -0.02, 0], tilt: [0.02, 0, 0], chest: [-0.04, 0, 0], head: [-0.16, 0, 0.16],
    arms: [0.5, 0.75, 0.45, 1.53, 0], feet: [0.04, 0, 0, 0, 0.2],
  }),
  sad: key({
    hip: [0, -0.05, 0.02], tilt: [-0.04, 0, 0], waist: [-0.12, 0, 0], chest: [-0.2, 0, 0], head: [-0.36, 0, 0],
    arms: [0.12, 0, 0.06, 0.12, 0], feet: [0.01, 0, 0, 0, 0.05],
  }),
};

const { sin, cos, PI, max, min, abs } = Math;
const clamp = (v: number) => max(0, min(1, v));
export const ease = (v: number) => {
  const t = clamp(v);
  return t * t * (3 - 2 * t);
};
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** Move `out` toward a key pose; optionally only the numbers from..to. */
export function blend(out: Pose, to: Pose, weight: number, first = 0, last = POSE_SIZE) {
  const w = clamp(weight);
  if (w > 0) for (let i = first; i < last; i++) out[i]! += (to[i]! - out[i]!) * w;
}

/** Play key poses at given times over the current pose. Weight 0 ends a track. */
export type Track = readonly (readonly [time: number, pose: Pose, weight: number])[];
export function play(out: Pose, track: Track, time: number, weight = 1) {
  let i = 0;
  while (i < track.length - 1 && track[i + 1]![0] <= time) i++;
  const a = track[i]!, b = track[min(i + 1, track.length - 1)]!;
  const f = b === a ? 1 : ease((time - a[0]) / (b[0] - a[0]));
  if (a[1] === b[1]) return blend(out, a[1], mix(a[2], b[2], f) * weight);
  // The first pose fades below the second, so the sum never dips to the base.
  const wa = a[2] * weight, wb = b[2] * weight;
  if (wb > 0) {
    blend(out, a[1], wa);
    blend(out, b[1], f * (wa > 0 ? 1 : wb));
  } else blend(out, a[1], wa * (1 - f));
}

/** The leg is fully back in the frame of the press and hits the ball 60 ms later. */
export const KICK: Track = [
  [0, KEYS.cock, 1], [0.018, KEYS.cock, 1], [0.06, KEYS.strike, 1], [0.14, KEYS.follow, 1],
  [0.24, KEYS.follow, 1], [0.5, KEYS.follow, 0],
];
export const KICK_SECONDS = 0.5;
export const TRAP: Track = [[0, KEYS.trap, 0], [0.07, KEYS.trap, 1], [0.17, KEYS.trap, 0.9], [0.4, KEYS.trap, 0]];
export const LUNGE: Track = [[0, KEYS.lunge, 0], [0.08, KEYS.lunge, 1], [0.2, KEYS.lunge, 0.9], [0.45, KEYS.lunge, 0]];
export const STUMBLE: Track = [[0, KEYS.stumble, 0], [0.09, KEYS.stumble, 1], [0.28, KEYS.stumble, 0.8], [0.6, KEYS.stumble, 0]];

/** Standing: breathe, shift the weight and look around. */
export function stand(out: Pose, time: number, seed: number, calm: boolean) {
  out.set(KEYS.stand);
  if (calm) return;
  const breath = sin(time * 2.1 + seed), sway = sin(time * 0.83 + seed * 2.3);
  out[AT.hip]! += sway * 0.028;
  out[AT.hip + 1]! += breath * 0.007 - abs(sway) * 0.006;
  out[AT.tilt + 2]! += sway * -0.045;
  out[AT.chest]! += breath * 0.028;
  out[AT.chest + 2]! += sway * 0.05;
  for (const arm of ARMS) {
    out[arm + 2]! += breath * 0.03 + 0.02;
    out[arm]! += sin(time * 0.83 + seed * 2.3 + arm) * 0.05;
    out[arm + 3]! += breath * 0.04;
  }
  out[AT.head + 1]! += glance(time, seed) * 0.62;
  out[AT.head]! += 0.03 * sin(time * 0.6 + seed);
}

/** The side of one look; about a quarter of them stay in front. */
function side(k: number, seed: number) {
  const v = sin(k * 91.7 + seed * 13.1);
  return abs(v) < 0.4 ? 0 : v;
}
/** Quick looks to both sides with rests between them, from -1 to 1. */
export function glance(time: number, seed: number) {
  const t = time * 0.42 + seed * 0.77, i = Math.floor(t);
  return mix(side(i, seed), side(i + 1, seed), ease((t - i - 0.86) / 0.14));
}

/** At full speed a boot is on the grass for a quarter of the cycle. It lands
 * just ahead of the hips and leaves far behind them. */
const LANDS = -0.22, LEAVES = LANDS + STRIDE.contact;
/** The free leg: heel up behind, knee high in front, then down and back.
 * Times run from push-off to landing. */
const SWING = [0, 0.27, 0.5, 0.7, 0.87, 1],
  SWING_Z = [LEAVES, 0.55, 0.06, -0.42, -0.46, LANDS],
  SWING_LIFT = [0, 0.44, 0.5, 0.42, 0.17, 0],
  SWING_PITCH = [-0.78, -1.75, -1.15, -0.2, 0.16, 0.12];
/** A smooth line through the values, with a given slope at both ends. */
function curve(values: readonly number[], from: number, to: number, t: number) {
  const n = SWING.length - 1;
  let i = 0;
  while (i < n - 1 && t > SWING[i + 1]!) i++;
  const wide = SWING[i + 1]! - SWING[i]!, k = (t - SWING[i]!) / wide,
    a = values[i]!, b = values[i + 1]!;
  const before = i ? (b - values[i - 1]!) / (SWING[i + 1]! - SWING[i - 1]!) : from;
  const after = i < n - 1 ? (values[i + 2]! - a) / (SWING[i + 2]! - SWING[i]!) : to;
  const k2 = k * k, k3 = k2 * k;
  return a * (2 * k3 - 3 * k2 + 1) + b * (3 * k2 - 2 * k3)
    + wide * (before * (k3 - 2 * k2 + k) + after * (k3 - k2));
}
/** One leg of the run: a place under the body for a point of the cycle. */
function step(out: Pose, foot: number, cycle: number, drive: number, back: number) {
  const stance = stanceAt(drive);
  let z: number, lift = 0, pitch: number;
  if (cycle < stance) {
    // In contact the boot moves back at exactly the speed of the ground.
    const k = cycle / stance;
    z = mix(LANDS, LEAVES, k);
    pitch = 0.12 * (1 - ease(k / 0.3)) - 0.78 * ease((k - 0.42) / 0.58);
  } else {
    const t = (cycle - stance) / (1 - stance);
    // The ends match the speed in contact, so push-off and landing are smooth.
    const speed = (STRIDE.contact * (1 - stance)) / stance;
    z = curve(SWING_Z, speed, speed, t);
    // Backing up, the free foot stays lower.
    lift = max(0, curve(SWING_LIFT, 1.3, -1.2, t)) * (1 - 0.45 * back);
    pitch = curve(SWING_PITCH, -4, 0, t) * (1 - 0.35 * back * sin(t * PI));
  }
  out[foot] = mix(0.02, 0, drive);
  out[foot + 1] = lift * drive;
  out[foot + 2] = z * drive;
  out[foot + 3] = pitch * drive;
  out[foot + 4] = mix(0.16, 0.05, drive);
}

/** Running, by the phase of the stride: a tall, springy sprint with both feet
 * in the air twice per cycle. `direction` is -1 when backing up. */
export function run(out: Pose, phase: number, drive: number, direction: number) {
  // The arms and shoulders reach their ends in the middle of the flight.
  const c = cos(phase + 0.8), s = sin(phase + 0.75);
  // Lowest just after a boot lands, highest in flight.
  const bounce = -cos(2 * phase - mix(0.76, 0.42, drive) * PI);
  const ahead = max(0, direction), back = max(0, -direction);
  out[AT.hip] = -0.016 * s * drive;
  out[AT.hip + 1] = -0.02 + drive * (0.006 - 0.034 * back + bounce * mix(0.062, 0.038, back));
  out[AT.hip + 2] = drive * (0.04 * back - 0.035 * ahead);
  // Lean as one line from the ankles, with an open chest and the eyes up.
  out[AT.tilt] = -drive * (0.19 * ahead - 0.07 * back);
  out[AT.tilt + 1] = -0.2 * c * drive;
  out[AT.tilt + 2] = -0.045 * s * drive;
  out[AT.waist] = -drive * (0.06 * ahead - 0.02 * back);
  out[AT.waist + 1] = 0.18 * c * drive;
  out[AT.waist + 2] = 0.03 * s * drive;
  out[AT.chest] = -drive * (0.03 * ahead - 0.02 * back + 0.03 * bounce);
  out[AT.chest + 1] = 0.3 * c * drive;
  out[AT.chest + 2] = 0.03 * s * drive;
  out[AT.head] = drive * (0.22 * ahead - 0.08 * back + 0.04 * bounce);
  out[AT.head + 1] = -0.28 * c * drive;
  out[AT.head + 2] = 0;
  for (let j = 0; j < 2; j++) {
    const arm = j ? AT.right : AT.left, swing = j ? -c : c;
    // The elbow closes in front and opens behind, a little after the shoulder.
    const late = cos(phase + 0.8 + (j ? PI : 0) - 0.45);
    out[arm] = 0.04 - drive * (0.02 + swing * mix(0.55, 1.22, ahead));
    out[arm + 1] = 0.34 * max(0, -swing) * drive;
    out[arm + 2] = 0.2 + drive * (0.32 + 0.1 * back);
    out[arm + 3] = 0.3 + drive * (1.22 - late * 0.42);
    out[arm + 4] = 0.1 * late * drive;
    step(out, j ? AT.footR : AT.footL, (((phase / (PI * 2) + j * 0.5) % 1) + 1) % 1, drive, back);
  }
  out[AT.squash] = drive * (0.004 - bounce * 0.026);
}

/** Arms that reach for a loose ball, over the running legs. */
export function reach(out: Pose, amount: number, time: number) {
  const w = clamp(amount);
  if (!w) return;
  for (let j = 0; j < 2; j++) {
    const arm = j ? AT.right : AT.left, grab = sin(time * 17 + j * PI);
    out[arm] = mix(out[arm]!, 1.32 + grab * 0.2, w);
    out[arm + 1] = mix(out[arm + 1]!, -0.12, w);
    out[arm + 2] = mix(out[arm + 2]!, 0.2, w);
    out[arm + 3] = mix(out[arm + 3]!, 0.34 - grab * 0.16, w);
    out[arm + 4] = mix(out[arm + 4]!, 0.3 + grab * 0.35, w);
  }
  // The same sprint, stretched out further.
  out[AT.hip + 1]! += 0.015 * w;
  out[AT.hip + 2]! -= 0.03 * w;
  out[AT.tilt]! -= 0.1 * w;
  out[AT.chest]! -= 0.06 * w;
  out[AT.head]! += 0.13 * w;
  out[AT.squash]! -= 0.025 * w;
}

/** Whole-body jump: feet and pelvis leave the ground together. */
export function hop(out: Pose, height: number) {
  out[AT.hip + 1]! += height;
  out[AT.footL + 1]! += height;
  out[AT.footR + 1]! += height;
}

export const ACTS = ["idle", "cheer", "wave", "clap", "trophy", "hug", "sad"] as const;
export type Act = (typeof ACTS)[number];
export type Face = { eyes: Eyes; mouth: Mouth };

/** A performance for the ceremony. `time` is in seconds and may run forever. */
export function perform(out: Pose, face: Face, act: Act, time: number, seed: number, calm: boolean) {
  const t = calm ? 0 : max(0, time);
  stand(out, t, seed, calm);
  face.eyes = "open";
  face.mouth = "smile";
  if (act === "idle") return;
  const into = calm ? 1 : ease(t / 0.22);
  const beat = calm ? 0 : t;
  switch (act) {
    case "cheer": {
      // Crouch, jump with straight arms, land softly, again.
      const cycle = (beat + (seed % 5) * 0.13) % 0.92, air = clamp((cycle - 0.24) / 0.46);
      const up = calm ? 1 : cycle < 0.24 ? 0 : ease((cycle - 0.2) / 0.14);
      const fly = calm ? 0 : sin(air * PI);
      blend(out, KEYS.crouch, into * (calm ? 0 : 1));
      blend(out, KEYS.cheer, into * up * (cycle > 0.76 && !calm ? 1 - ease((cycle - 0.76) / 0.16) : 1));
      for (const arm of ARMS) out[arm + 2]! += sin(beat * 15 + arm) * 0.13 * fly;
      out[AT.footL + 2]! += 0.2 * fly;
      out[AT.footR + 2]! += 0.26 * fly;
      out[AT.footL + 3]! -= 0.8 * fly;
      out[AT.footR + 3]! -= 0.9 * fly;
      out[AT.squash]! -= 0.05 * fly;
      hop(out, fly * 0.42);
      face.eyes = "happy";
      face.mouth = "cheer";
      break;
    }
    case "wave":
      blend(out, KEYS.wave, into);
      out[AT.right + 2]! += sin(beat * 8.5) * 0.26 * into;
      out[AT.right + 3]! += sin(beat * 8.5 - 0.7) * 0.32 * into;
      out[AT.hip + 1]! += abs(sin(beat * 4.25)) * 0.02;
      face.eyes = beat % 3 > 2.4 ? "wink" : "happy";
      face.mouth = "grin";
      break;
    case "clap": {
      const open = calm ? 0.25 : (0.5 + 0.5 * cos(beat * 15 + seed)) ** 1.6;
      blend(out, KEYS.clap, into);
      for (const arm of ARMS) {
        out[arm]! -= open * 0.21 * into;
        out[arm + 1]! -= open * 0.56 * into;
        out[arm + 2]! += open * 0.27 * into;
      }
      out[AT.hip + 1]! += abs(sin(beat * 3.75 + seed)) * 0.03 - 0.02;
      out[AT.head + 2]! += sin(beat * 3.75 + seed) * 0.07;
      face.eyes = "happy";
      face.mouth = "grin";
      break;
    }
    case "trophy": {
      // Heave it up from the hips, then push it at the sky in time.
      const lift = calm ? 1 : ease((t - 0.35) / 0.4), pump = max(0, sin(beat * 6 - 4)) * lift;
      blend(out, KEYS.crouch, into * (1 - lift));
      if (lift < 1) for (const arm of ARMS) {
        out[arm] = mix(out[arm]!, 0.55, into * (1 - lift));
        out[arm + 2] = mix(out[arm + 2]!, 0.05, into * (1 - lift));
      }
      blend(out, KEYS.trophy, lift);
      for (const arm of ARMS) out[arm + 3]! += 0.42 * (1 - pump) * lift;
      out[AT.footL + 3]! -= 0.34 * pump;
      out[AT.footR + 3]! -= 0.34 * pump;
      out[AT.hip + 1]! += 0.045 * pump;
      face.eyes = lift < 0.6 ? "effort" : "happy";
      face.mouth = lift < 0.6 ? "teeth" : "cheer";
      break;
    }
    case "hug": {
      blend(out, KEYS.hug, into);
      const rock = sin(beat * 2.6);
      out[AT.tilt + 2]! += rock * 0.07;
      out[AT.hip]! += rock * 0.035;
      out[AT.head + 2]! += rock * 0.06;
      face.eyes = "happy";
      face.mouth = "smile";
      break;
    }
    case "sad":
      blend(out, KEYS.sad, into);
      out[AT.head + 1]! += sin(beat * 1.6) * 0.16;
      face.eyes = "sad";
      face.mouth = "frown";
  }
}
