import { clamp } from "./geometry.ts";
import { state } from "./state.ts";
import type { Difficulty, Game } from "./types.ts";

/** Rivals of every level follow the same rules. Only these habits differ. */
export type Habits = {
  reaction: number;
  cadence: number;
  error: number;
  lead: number;
  /** Seconds a rival waits for a fair shot at the child before kicking anyway. */
  patience: number;
};
// One line from gentle to fierce. No level's stretch reaches the middle of the next.
const line: Habits[] = [
  { reaction: 0.95, cadence: 10.5, error: 1.25, lead: 0, patience: 4 },
  { reaction: 0.6, cadence: 6.5, error: 0.85, lead: 0, patience: 3 },
  { reaction: 0.45, cadence: 5.4, error: 0.7, lead: 0.2, patience: 2.6 },
  { reaction: 0.18, cadence: 2.4, error: 0.3, lead: 0.75, patience: 2 },
  { reaction: 0.08, cadence: 0.3, error: 0.1, lead: 1, patience: 1.5 },
];
const stretch: Record<
  Difficulty,
  [low: number, middle: number, high: number]
> = {
  easy: [0, 0.55, 1.85],
  medium: [1.1, 2, 2.6],
  hard: [2.1, 3, 4],
};
export const START_SKILL = 0.5;

export function habits(difficulty: Difficulty, skill: number): Habits {
  const [low, middle, high] = stretch[difficulty];
  const at =
    skill < 0.5
      ? low + (middle - low) * skill * 2
      : middle + (high - middle) * (skill - 0.5) * 2;
  const i = Math.min(line.length - 2, Math.floor(at)),
    f = at - i;
  const mix = (key: keyof Habits) =>
    line[i][key] + (line[i + 1][key] - line[i][key]) * f;
  return {
    reaction: mix("reaction"),
    cadence: mix("cadence"),
    error: mix("error"),
    lead: mix("lead"),
    patience: mix("patience"),
  };
}

/** Skill for the next city or a replay, judged from the city that just ended. */
export function nextSkill(g: Game): number {
  const me = g.players[0],
    s = state(g);
  if (me.alive && g.winner === null) return g.skill;
  const place = me.place ?? 1,
    alive = s.outAt ?? g.time;
  const result =
    0.5 * (1 - (place - 1) / 15) +
    0.3 * Math.min(1, alive / 60) +
    0.2 * Math.min(1, s.knockouts / 3);
  let change = clamp((result - 0.6) * 0.8, -0.4, 0.4);
  // A clear win raises it at once.
  if (me.alive && s.knockouts >= 2) change = 0.5;
  // After an early knockout the next city is always clearly easier.
  if (!me.alive && alive < 25) change = Math.min(change, -0.35);
  return clamp(g.skill + change, 0, 1);
}
