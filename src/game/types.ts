/** Pure, mutable simulation. Coordinates are x right and z down. */
export type Difficulty = "easy" | "medium" | "hard";
export type Power =
  | "speed"
  | "shield"
  | "triple"
  | "thunder"
  | "lightning"
  | "recall"
  | "magnet"
  | "ice"
  | "pulse"
  | "ghost"
  | "clear"
  | "armor"
  | "warp"
  | "refill"
  | "slow"
  | "grow"
  | "shrink"
  | "laser"
  | "mini"
  | "boomerang";
export const powers: { id: Power; cost: number; name: string }[] = [
  { id: "grow", cost: 4, name: "Giant" },
  { id: "shrink", cost: 2, name: "Tiny" },
  { id: "laser", cost: 4, name: "Hand Laser" },
  { id: "mini", cost: 3, name: "Mini Balls" },
  { id: "recall", cost: 1, name: "Ball Recall" },
  { id: "magnet", cost: 2, name: "Gift Magnet" },
  { id: "ice", cost: 3, name: "Freeze Cars" },
  { id: "pulse", cost: 3, name: "Stun Pulse" },
  { id: "ghost", cost: 4, name: "Ghost Run" },
  { id: "speed", cost: 1, name: "Super Speed" },
  { id: "shield", cost: 2, name: "Bubble Shield" },
  { id: "triple", cost: 3, name: "Triple Kick" },
  { id: "thunder", cost: 4, name: "Giant Thunderball" },
  { id: "lightning", cost: 6, name: "Lightning Strike" },
  { id: "clear", cost: 2, name: "Trap Sweep" },
  { id: "armor", cost: 4, name: "Force Field" },
  { id: "warp", cost: 3, name: "Safe Warp" },
  { id: "refill", cost: 2, name: "Gift Rush" },
  { id: "slow", cost: 3, name: "Slow Motion" },
  { id: "boomerang", cost: 3, name: "Boomerang" },
];
export type Player = {
  id: number;
  name: string;
  team: number;
  magnet: number;
  ghost: number;
  armor: number;
  grow: number;
  shrink: number;
  lifted?: boolean;
  outBy?: "ball" | "trap" | "car" | "plane";
  color: string;
  x: number;
  z: number;
  dx: number;
  dz: number;
  moving: boolean;
  alive: boolean;
  score: number;
  roundStartScore: number;
  place?: number;
  energy: number;
  ball: number | null;
  shield: boolean;
  speed: number;
  freeze: number;
  armed: Power | null;
  /** Seconds left of a rival's leg swing before a kick, 0 when none. */
  windup: number;
  /** Direction of that kick, locked when the wind-up starts. */
  windupDir: { x: number; z: number } | null;
};

export type Ball = {
  x: number;
  z: number;
  vx: number;
  vz: number;
  owner: number | null;
  holder: number | null;
  hot: boolean;
  giant: boolean;
};

export type Car = {
  variant?: "sport" | "truck" | "van";
  x: number;
  z: number;
  dx: number;
  dz: number;
  warning: number;
  target: number;
};

export type Pickup = {
  x: number;
  z: number;
  kind: "gift" | "trap";
  arm?: number;
  life?: number;
};

export type GameEvent = {
  source?: number;
  power?: Power;
  /** The power behind an out event, when the shot has one. */
  shotPower?: Power;
  /** What lightning did to each chosen rival, in the order they were chosen.
   * "saved" used up a shield or Giant. "blocked" changed nothing. */
  targets?: { id: number; result: "out" | "saved" | "blocked" }[];
  kind:
    | "kick"
    | "out"
    | "steal"
    | "power"
    | "trap"
    | "win"
    | "pickup"
    | "wreck"
    | "crate";
  x: number;
  z: number;
  text: string;
  player: number;
};

export const GOAL_RADIUS = 5;
export const LASER_RADIUS = 3.8;
export type Flight = {
  x: number;
  z: number;
  y: number;
  dx: number;
  dz: number;
};
export type Shot = {
  x: number;
  z: number;
  y: number;
  tx: number;
  tz: number;
  kind: "trap" | "laser";
  remaining: number;
  duration: number;
};
export type Goal = { x: number; z: number; remaining: number };
export const MINI_LIFETIME = 1.2;
export type HandBeam = {
  source: number;
  target: number;
  remaining: number;
  duration: number;
};
export type MiniBall = {
  source: number;
  x: number;
  z: number;
  vx: number;
  vz: number;
  remaining: number;
};
/** Size affects reach and collision radius, never the field or safe goals. */
export function playerScale(p: Player): number {
  return p.grow > 0 ? 1.65 : p.shrink > 0 ? 0.65 : 1;
}

/** A parcel under a parachute. It lands at (x, z) when remaining reaches 0. */
export type Crate = {
  x: number;
  z: number;
  remaining: number;
  duration: number;
};
/** What Kick would do now, for the aim marker and the button. */
export type AimGuide = {
  x: number;
  z: number;
  target: number | null;
  /** Where a running target will meet the ball. */
  ahead: { x: number; z: number } | null;
  ready: boolean;
};
export type Game = {
  crates: Crate[];
  beams: HandBeam[];
  minis: MiniBall[];
  difficulty: Difficulty;
  /** Hidden, 0 to 1. Rivals follow the child's results inside the chosen level. */
  skill: number;
  goal: Goal | null;
  goals: Goal[];
  flights: Flight[];
  shots: Shot[];
  slow: number;
  watch: number;
  ice: number;
  round: number;
  route: number[];
  radius: number;
  yaw: number;
  time: number;
  players: Player[];
  balls: Ball[];
  cars: Car[];
  pickups: Pickup[];
  events: GameEvent[];
  winner: number | null;
  cause: string;
};

export type Input = {
  auto?: boolean;
  x: number;
  z: number;
  kick: boolean;
  chase: boolean;
};
