/** What stands in the way of a power, as a picture. */
export type Obstacle = {
  picture: "ball" | "goal" | "rival" | "trap" | "move" | "clock";
  /** Crossed out: this is missing. Otherwise: this comes first. */
  missing?: true;
};

const no = (picture: Obstacle["picture"]): Obstacle => ({ picture, missing: true });
const first = (picture: Obstacle["picture"]): Obstacle => ({ picture });

/** By the reason that powerBlock() gives. An unknown one shows the clock. */
export const obstacles: Record<string, Obstacle> = {
  "Get a ball first": no("ball"),
  "You have a ball": first("ball"),
  "Kick your powered ball first": first("ball"),
  "Leave the goal to attack": first("goal"),
  "No fresh safe goal": no("goal"),
  "No exposed rivals": no("rival"),
  "Get closer to a rival in the open": no("rival"),
  "No rivals within 24m": no("rival"),
  "No traps to sweep": no("trap"),
  "Move 14m before another rush": first("move"),
};
export const obstacle = (reason: string): Obstacle => obstacles[reason] ?? first("clock");
