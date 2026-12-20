/** Presentation only: these poses never change player positions or physics. */
import type { Player } from "./game.ts";

export type Reaction = NonNullable<Player["outBy"]>;
export function reactionPose(age: number, kind: Reaction, reduced = false) {
  const duration = kind === "plane" ? 1.4 : 1.25;
  const t = Math.max(0, Math.min(1, age / duration));
  const spring = Math.sin(t * Math.PI);
  const fade = 1 - Math.max(0, (t - 0.72) / 0.28);
  const beat = Math.sin(t * Math.PI * 12);
  if (reduced)
    return {
      t,
      height: spring * 0.25,
      roll: 0,
      pitch: 0,
      spin: 0,
      arms: 0.8,
      legs: 0.2,
      scale: fade,
    };
  return {
    t,
    height:
      kind === "plane"
        ? t * t * 14
        : spring * (kind === "car" ? 3.1 : kind === "trap" ? 1.5 : 2.1),
    roll:
      kind === "ball"
        ? t * Math.PI * 2
        : kind === "plane"
          ? beat * 0.13
          : -spring * 0.28,
    pitch:
      kind === "trap"
        ? -t * Math.PI * 1.45
        : kind === "car"
          ? t * Math.PI * 2
          : kind === "plane"
            ? -0.18
            : spring * -0.3,
    spin:
      kind === "ball" ? t * 1.6 : kind === "plane" ? Math.sin(t * 5) * 0.3 : 0,
    arms: kind === "plane" ? 2.1 + beat * 0.5 : 1.2 + spring * 0.6,
    legs:
      kind === "trap"
        ? 1.1
        : kind === "car" || kind === "plane"
          ? beat * 0.9
          : spring * 0.65,
    scale: fade,
  };
}
