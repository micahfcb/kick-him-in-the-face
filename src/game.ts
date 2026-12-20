import { approach, edgeAssist, runDemand } from "./motion.ts";
import { settle } from "./navigation.ts";
import { cities, teams } from "./cities.ts";
import { arenaRadius } from "./field.ts";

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
  kind:
    "kick" | "out" | "steal" | "power" | "trap" | "win" | "pickup" | "wreck";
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
export type Game = {
  beams: HandBeam[];
  minis: MiniBall[];
  difficulty: Difficulty;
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
type State = {
  rng: number;
  think: number[];
  immunity: number[];
  ages: number[];
  nextGift: number;
  nextCar: number;
  carSpawns: number;
  nextFlight: number;
  refillAt: number[];
  refillOrigin: ({ x: number; z: number } | null)[];
  observe: number[];
  spend: number[];
  plans: { x: number; z: number }[];
  ringDelayed: boolean;
  drive: number;
};
const states = new WeakMap<Game, State>();
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const distance = (
  a: {
    x: number;
    z: number;
  },
  b: {
    x: number;
    z: number;
  },
) => Math.hypot(a.x - b.x, a.z - b.z);
const direction = (x: number, z: number) => {
  const length = Math.hypot(x, z);
  return length > 0.0001
    ? {
        x: x / length,
        z: z / length,
      }
    : {
        x: 0,
        z: -1,
      };
};

/** The field uses XZ ground projection; terrain height is visual only. */
function contain(
  p: { x: number; z: number },
  padding: number,
  limit: number,
  _dt: number,
) {
  Object.assign(p, settle(p.x, p.z, padding, limit));
}

/** Keep the primary shelter alias compatible with saved games and callers. */
function shelters(g: Game): Goal[] {
  return g.goal ? [g.goal, ...g.goals.slice(1)] : [];
}
/** Protection starts on entry, even before the next simulation tick. */
export function goalAt(g: Game, p: { x: number; z: number }): Goal | undefined {
  return shelters(g).find((goal) => distance(goal, p) <= GOAL_RADIUS);
}
export function inGoal(g: Game, p: Player): boolean {
  return p.alive && goalAt(g, p) !== undefined;
}
function relocateGoal(g: Game, old: Goal): Goal {
  const opposite = direction(-old.x, -old.z);
  let best = opposite,
    clearance = -Infinity;
  for (const angle of [0, -0.65, 0.65, -1.3, 1.3]) {
    const v = {
      x: opposite.x * Math.cos(angle) - opposite.z * Math.sin(angle),
      z: opposite.x * Math.sin(angle) + opposite.z * Math.cos(angle),
    };
    const point = { x: v.x * (g.radius - 8), z: v.z * (g.radius - 8) };
    const gap = Math.min(
      ...g.players.filter((p) => p.alive).map((p) => distance(p, point)),
      ...shelters(g)
        .filter((goal) => goal !== old)
        .map((goal) => distance(goal, point) - 12),
    );
    if (gap > clearance) {
      best = v;
      clearance = gap;
    }
  }
  return {
    x: best.x * (g.radius - 8),
    z: best.z * (g.radius - 8),
    remaining: 0,
  };
}
function activateGoal(g: Game): boolean {
  let activated = false;
  for (const goal of shelters(g)) {
    if (
      goal.remaining > 0 ||
      !g.players.some((p) => p.alive && distance(goal, p) <= GOAL_RADIUS)
    )
      continue;
    goal.remaining = 11;
    const me = g.players[0];
    if (distance(goal, me) <= GOAL_RADIUS)
      emit(g, "power", me, "Safe goal! 11s");
    activated = true;
  }
  return activated;
}
function updateGoal(g: Game, dt: number) {
  const current = shelters(g);
  const next: Goal[] = [];
  for (let index = 0; index < current.length; index++) {
    const goal = current[index];
    const retire =
      g.radius <= 18 ||
      g.time >= 80 ||
      (index > 0 && (g.time >= 65 || g.radius < 36));
    if (goal.remaining > 0) {
      goal.remaining = Math.max(0, goal.remaining - dt);
      if (goal.remaining < 1e-7) {
        if (!retire) next.push(relocateGoal(g, goal));
      } else next.push(goal);
    } else if (!retire) {
      // Honor entrants before moving an unused shelter with the ring.
      if (!g.players.some((p) => p.alive && distance(goal, p) <= GOAL_RADIUS))
        Object.assign(goal, settle(goal.x, goal.z, 0, g.radius - 8));
      next.push(goal);
    }
  }
  g.goals = next;
  g.goal = next[0] ?? null;
  activateGoal(g);
}

function state(g: Game): State {
  let s = states.get(g);
  if (!s) {
    s = {
      rng: (Math.random() * 0xffffffff) >>> 0 || 1,
      think: g.players.map(() => 1),
      immunity: g.players.map(() => 0),
      ages: g.balls.map(() => 0),
      nextGift: 5,
      nextCar: 14,
      carSpawns: 0,
      nextFlight: 8,
      refillAt: g.players.map(() => 0),
      refillOrigin: g.players.map(() => null),
      observe: g.players.map(() => 0),
      spend: g.players.map((p) => 1.5 + p.id * 0.3),
      plans: g.players.map(() => ({ x: 0, z: 0 })),
      ringDelayed: false,
      drive: 0,
    };
    states.set(g, s);
  }
  return s;
}

function random(g: Game): number {
  const s = state(g);
  s.rng ^= s.rng << 13;
  s.rng ^= s.rng >>> 17;
  s.rng ^= s.rng << 5;
  return (s.rng >>> 0) / 4294967296;
}

function emit(
  g: Game,
  kind: GameEvent["kind"],
  p: Player,
  text = "",
  source?: number,
) {
  g.events.push({
    kind,
    x: p.x,
    z: p.z,
    player: p.id,
    text: p.id === 0 || kind === "out" ? text : "",
    source,
  });
}

export function createGame(
  round = 1,
  previous?: Game,
  team = 0,
  difficulty: Difficulty = "easy",
): Game {
  // Two staggered rings leave shooting lanes and room to learn at kickoff.
  const positions = [
    [0, 66],
    ...Array.from({ length: 9 }, (_, i) => {
      const angle = Math.PI / 2 + ((i + 1) * Math.PI * 2) / 10;
      return [Math.cos(angle) * 78, Math.sin(angle) * 78];
    }),
    ...Array.from({ length: 6 }, (_, i) => {
      const angle = (i * Math.PI) / 3;
      return [Math.cos(angle) * 32, Math.sin(angle) * 32];
    }),
  ];
  const carried = round > 1 ? previous : undefined;
  team = Number.isInteger(team) && teams[team] ? team : 0;
  // Sample team identity independently of the three host cities. Favor distinct kits.
  const roster = [team];
  const available = teams.map((_, i) => i).filter((i) => i !== team);
  for (let i = available.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [available[i], available[j]] = [available[j], available[i]];
  }
  const rgb = (color: string) =>
    [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16));
  while (roster.length < positions.length) {
    const ranked = available
      .map((id) => {
        const color = rgb(teams[id].color);
        const contrast = Math.min(
          ...roster.map((other) =>
            Math.hypot(...color.map((v, i) => v - rgb(teams[other].color)[i])),
          ),
        );
        return { id, contrast };
      })
      .sort((a, b) => b.contrast - a.contrast);
    const best =
      ranked[Math.floor(Math.random() * Math.min(5, ranked.length))].id;
    roster.push(best);
    available.splice(available.indexOf(best), 1);
  }
  const players = positions.map(([x, z], id): Player => ({
    id,
    team: carried?.players[id]?.team ?? roster[id],
    name: teams[carried?.players[id]?.team ?? roster[id]].name,
    color: teams[carried?.players[id]?.team ?? roster[id]].color,
    magnet: 0,
    ghost: 0,
    armor: 0,
    grow: 0,
    shrink: 0,
    x,
    z,
    dx: 0,
    dz: id === 0 ? -1 : z > 0 ? -1 : 1,
    moving: false,
    alive: true,
    score: carried?.players[id]?.score ?? 0,
    roundStartScore: carried?.players[id]?.score ?? 0,
    energy: 0,
    ball: id,
    shield: false,
    speed: 0,
    freeze: 0,
    armed: null,
  }));
  const balls = players.map((p): Ball => ({
    x: p.x + p.dx * 0.9,
    z: p.z + p.dz * 0.9,
    vx: 0,
    vz: 0,
    owner: p.id,
    holder: p.id,
    hot: false,
    giant: false,
  }));
  const g: Game = {
    difficulty: carried?.difficulty ?? difficulty,
    goal: { x: 80, z: 58, remaining: 0 },
    goals: [],
    flights: [],
    shots: [],
    beams: [],
    minis: [],
    slow: 0,
    round,
    watch: 0,
    ice: 0,
    route: carried?.route.slice() ?? [],
    radius: arenaRadius,
    yaw: 0,
    time: 0,
    players,
    balls,
    cars: [],
    pickups: [{ x: 1.4, z: 58, kind: "gift" }],
    events: [],
    winner: null,
    cause: "",
  };
  g.goals = [
    g.goal!,
    { x: -83, z: -43, remaining: 0 },
    { x: 30, z: -88, remaining: 0 },
  ];
  // Every rival gets the same nearby opening opportunity as the home player.
  for (const p of players.slice(1)) {
    const inward = direction(-p.x, -p.z);
    g.pickups.push({
      x: p.x + inward.x * 8,
      z: p.z + inward.z * 8,
      kind: "gift",
    });
  }
  const s = state(g);
  for (let x = -88; x <= 88; x += 17)
    for (let z = -88; z <= 88; z += 17) {
      if (
        Math.hypot(x, z) > arenaRadius - 6 ||
        players.some((p) => distance({ x, z }, p) < (p.id === 0 ? 12 : 5))
      )
        continue;
      if (random(g) < 0.25) continue;
      // More gifts reward moving across the field.
      const offset = () => (random(g) < 0.5 ? -1 : 1) * (1.6 + random(g) * 2.2);
      const item: Pickup = { x: x + offset(), z: z + offset(), kind: "gift" };
      if (g.pickups.every((other) => distance(item, other) >= 3.2))
        g.pickups.push(item);
    }
  if (!g.route.length) {
    const indices = cities.map((_, index) => index);
    for (let index = indices.length - 1; index > 0; index--) {
      const other = Math.floor(random(g) * (index + 1));
      [indices[index], indices[other]] = [indices[other], indices[index]];
    }
    g.route = indices.slice(0, 3);
  }
  s.think = players.map((p) =>
    p.id === 0 ? 0 : 4.8 - (clamp(g.round, 1, 3) - 1) * 1.1 + random(g) * 3.6,
  );
  return g;
}

function targetFor(g: Game, p: Player, autoAim = false): Player | undefined {
  let best: Player | undefined;
  let bestScore = Infinity;
  for (const q of g.players) {
    if (!q.alive || q.id === p.id || inGoal(g, q)) continue;
    const d = distance(p, q);
    const dir = direction(q.x - p.x, q.z - p.z);
    const dot = dir.x * p.dx + dir.z * p.dz;
    if (autoAim && (dot < Math.cos(0.65) || d > 26)) continue;
    // Every kickoff gives the child room to learn before later-city pursuit.
    const level = clamp(g.round, 1, 3);
    const playerBias = g.time < 16 ? 16 : [12, -1.25, -2][level - 1];
    const bias = autoAim ? (1 - dot) * 6 : q.id === 0 ? playerBias : 0;
    const score = d + bias;
    if (score < bestScore) {
      bestScore = score;
      best = q;
    }
  }
  return best;
}

export function aim(g: Game): {
  x: number;
  z: number;
} {
  const p = g.players[0];
  if (!p)
    return {
      x: 0,
      z: -1,
    };
  const q = targetFor(g, p, true);
  let target: { x: number; z: number } | undefined = q;
  const facing = { x: Math.sin(g.yaw), z: -Math.cos(g.yaw) };
  const angleTo = (point: { x: number; z: number }) => {
    const v = direction(point.x - p.x, point.z - p.z);
    return Math.acos(clamp(v.x * facing.x + v.z * facing.z, -1, 1));
  };
  const playerAngle = q ? angleTo(q) : Infinity;
  let score = q ? distance(p, q) + (1 - Math.cos(playerAngle)) * 6 : Infinity;
  for (const car of g.cars) {
    const angle = angleTo(car),
      d = distance(p, car);
    // Keep a clean player shot when a nearer car sits off to the side.
    if (angle > 0.65 || d > 26 || angle > playerAngle + 0.08) continue;
    const candidate = d + (1 - Math.cos(angle)) * 6;
    if (candidate < score) {
      score = candidate;
      target = car;
    }
  }
  return target ? direction(target.x - p.x, target.z - p.z) : facing;
}

/** Cup points for surviving to the podium. These never grant round energy. */
export function placementBonus(place: number): number {
  return place === 1 ? 3 : place === 2 ? 2 : place === 3 ? 1 : 0;
}

function checkWinner(g: Game) {
  if (g.winner !== null) return;
  const alive = g.players.filter((p) => p.alive);
  if (alive.length === 1) {
    const p = alive[0];
    g.winner = p.id;
    p.place = 1;
    p.score += placementBonus(1);
    p.moving = false;
    emit(g, "win", p, "Round won! +3");
  }
}

function hit(
  g: Game,
  p: Player,
  shooter: number | null,
  cause: string,
  outBy: NonNullable<Player["outBy"]> = "ball",
): boolean {
  if (
    !p.alive ||
    inGoal(g, p) ||
    p.armor > 0 ||
    g.winner !== null ||
    state(g).immunity[p.id] > 0
  )
    return false;
  if (p.shield) {
    p.shield = false;
    state(g).immunity[p.id] = 1.2;
    emit(g, "power", p, "Shield saved you!");
    return false;
  }
  if (p.grow > 0) {
    p.grow = 0;
    state(g).immunity[p.id] = 1.2;
    emit(g, "power", p, "Giant saved you!");
    return false;
  }
  p.place = g.players.filter((q) => q.alive).length;
  p.score += placementBonus(p.place);
  p.alive = false;
  p.outBy = outBy;
  p.moving = false;
  if (p.ball !== null) {
    const b = g.balls[p.ball];
    if (b) {
      b.owner = null;
      b.holder = null;
      b.hot = false;
      b.x = p.x;
      b.z = p.z;
      b.vx = 0;
      b.vz = 0;
    }
    p.ball = null;
  }
  if (shooter !== null && shooter !== p.id && g.players[shooter]) {
    g.players[shooter].score++;
    g.players[shooter].energy++;
    emit(g, "pickup", g.players[shooter], "+1 point! +1 energy");
  }
  if (p.id === 0) g.cause = cause;
  // This is the last message shown for a hit. Keep the reward and the team together.
  const notice =
    shooter === 0
      ? `${p.name} out! +1 point +1 energy`
      : shooter === null && p.id !== 0
        ? `A ${outBy === "plane" ? "laser" : outBy} caught ${p.name}!`
        : cause;
  emit(g, "out", p, notice, shooter ?? -1);
  checkWinner(g);
  return true;
}

const kickSpeed = (giant: boolean) => (giant ? 16.15 : 19.55);
const hotTime = (giant: boolean) => (giant ? 3 : 1.6);
const launchOffset = 1.12;
const hotDrag = 0.48;
const coolSpeed = 5;

// Integrate the same drag as the ball simulation until the shot cools.
export function kickRange(giant: boolean) {
  const speed = kickSpeed(giant);
  const time = Math.min(hotTime(giant), Math.log(speed / coolSpeed) / hotDrag);
  return launchOffset + (speed * (1 - Math.exp(-hotDrag * time))) / hotDrag;
}

function kick(
  g: Game,
  p: Player,
  dir: {
    x: number;
    z: number;
  },
) {
  if (p.ball === null || p.freeze > 0 || !p.alive || inGoal(g, p)) return;
  const index = p.ball,
    b = g.balls[index];
  if (!b || b.holder !== p.id) return;
  const giant = p.armed === "thunder",
    triple = p.armed === "triple",
    boomerang = p.armed === "boomerang";
  p.ball = null;
  p.armed = null;
  const speed = kickSpeed(giant);
  const launch = (
    ball: Ball,
    d: {
      x: number;
      z: number;
    },
    i: number,
  ) => {
    Object.assign(ball, {
      x: p.x + d.x * launchOffset,
      z: p.z + d.z * launchOffset,
      vx: d.x * speed,
      vz: d.z * speed,
      owner: p.id,
      holder: null,
      hot: true,
      giant,
    });
    boomerangs.delete(ball);
    state(g).ages[i] = 0;
  };
  launch(b, dir, index);
  if (boomerang) boomerangs.set(b, { owner: p.id, elapsed: 0, returning: false });
  if (triple)
    for (const angle of [-0.24, 0.24]) {
      const d = {
        x: dir.x * Math.cos(angle) - dir.z * Math.sin(angle),
        z: dir.x * Math.sin(angle) + dir.z * Math.cos(angle),
      };
      const extra: Ball = {
        ...b,
      };
      // Recycle a dormant loose ball before growing the array.
      let slot = g.balls.findIndex(
        (v, i) =>
          i !== index &&
          v.holder === null &&
          !v.hot &&
          !boomerangs.has(v) &&
          state(g).ages[i] > 10,
      );
      if (slot < 0) slot = g.balls.length;
      g.balls[slot] = extra;
      launch(extra, d, slot);
    }
  emit(
    g, "kick", p,
    giant ? "Thunder kick!" : triple ? "Triple kick!" : boomerang ? "Boomerang kick!" : "",
  );
}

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
    g.events[g.events.length - 1].power = power;
    for (const id of unique)
      hit(g, g.players[id], p.id, `${p.name} struck with lightning`);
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

export function freeBall(g: Game, p: Player): Ball | undefined {
  let nearest: Ball | undefined,
    best = Infinity;
  for (const b of g.balls)
    if (
      b.holder === null && !b.hot && !boomerangs.has(b) &&
      Math.hypot(b.vx, b.vz) < 5
    ) {
      const d = distance(p, b);
      if (d < best) {
        nearest = b;
        best = d;
      }
    }
  return nearest;
}

const rushGifts = new WeakMap<Pickup, number>();

function move(p: Player, dx: number, dz: number, dt: number, speed: number) {
  const length = Math.hypot(dx, dz);
  p.moving = length > 0.12 && p.freeze <= 0;
  if (!p.moving) return;
  const scale = 1 / Math.max(1, length);
  p.dx = dx / length;
  p.dz = dz / length;
  const pace = p.shrink > 0 ? 1.25 : 1;
  p.x += dx * scale * dt * speed * pace;
  p.z += dz * scale * dt * speed * pace;
}

// Decisions are sampled, rather than giving rivals perfect per-frame awareness.
const rivalProfiles = {
  easy: {
    reaction: 0.6,
    cadence: 6.5,
    error: 0.85,
    lead: 0,
    awareness: 3,
    dodge: 0.45,
    speed: 2.65,
    spend: 4.5,
    gifts: 10,
  },
  medium: {
    reaction: 0.45,
    cadence: 5.4,
    error: 0.7,
    lead: 0.2,
    awareness: 4,
    dodge: 0.61,
    speed: 3,
    spend: 3.7,
    gifts: 12,
  },
  hard: {
    reaction: 0.18,
    cadence: 2.7,
    error: 0.34,
    lead: 0.65,
    awareness: 7,
    dodge: 0.95,
    speed: 3.9,
    spend: 2.2,
    gifts: 16,
  },
} as const;

function bot(g: Game, p: Player, dt: number) {
  const s = state(g),
    profile = rivalProfiles[g.difficulty];
  s.think[p.id] -= dt;
  s.observe[p.id] -= dt;
  s.spend[p.id] -= dt;
  const plan = s.plans[p.id];
  if (s.observe[p.id] <= 0 && p.freeze <= 0) {
    s.observe[p.id] = profile.reaction * (0.85 + random(g) * 0.3);
    let dx = 0,
      dz = 0;
    const q = targetFor(g, p);
    const b = p.ball === null ? freeBall(g, p) : undefined;
    const route = p.ball !== null ? q : b;
    const routeDistance = route ? distance(p, route) : Infinity;
    if (route) {
      const v = direction(route.x - p.x, route.z - p.z);
      if (p.ball === null || routeDistance > 12) {
        dx = v.x;
        dz = v.z;
      } else {
        dx = v.z * 0.45 * Math.sin(g.time * 0.7 + p.id);
        dz = -v.x * 0.45 * Math.sin(g.time * 0.7 + p.id);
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
    if (gift && (routeDistance > 9 || p.ball === null)) {
      const v = direction(gift.x - p.x, gift.z - p.z);
      dx = v.x;
      dz = v.z;
    }
    let danger = false,
      carDanger = false;
    const evade = g.time < 65; // Pursuit eventually overwhelms evasive play.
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
    if (p.ball !== null && q && s.think[p.id] <= 0 && distance(p, q) < 20) {
      const d = distance(p, q);
      const lead = q.moving
        ? Math.min(0.8, d / kickSpeed(p.armed === "thunder")) *
          profile.lead *
          (q.speed > 0 ? 8.5 : q.id === 0 ? 5.78 : profile.speed)
        : 0;
      const v = direction(q.x + q.dx * lead - p.x, q.z + q.dz * lead - p.z);
      const angle =
        (random(g) - 0.5) *
        Math.max(0.18, profile.error - (clamp(g.round, 1, 3) - 1) * 0.07);
      kick(g, p, {
        x: v.x * Math.cos(angle) - v.z * Math.sin(angle),
        z: v.x * Math.sin(angle) + v.z * Math.cos(angle),
      });
      s.think[p.id] =
        profile.cadence - (clamp(g.round, 1, 3) - 1) * 0.35 + random(g) * 2;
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

function spawnCar(g: Game) {
  const alive = g.players.filter((p) => p.alive);
  if (alive.length < 2) return;
  // Early cars pressure bots first; the user gets a clear warning before pursuit.
  const options =
    g.time < 28 - (clamp(g.round, 1, 3) - 1) * 2
      ? alive.filter((p) => p.id !== 0)
      : alive;
  const uncovered = options.filter(
    (p) => !g.cars.some((c) => c.target === p.id),
  );
  const pool = uncovered.length ? uncovered : options;
  const target = pool[Math.floor(random(g) * pool.length)] ?? alive[0];
  // Enter beyond the ring with a visible warning.
  const axis = random(g) < 0.5;
  const sign = (axis ? target.x : target.z) < 0 ? -1 : 1;
  const x = axis ? sign * (g.radius + 4) : 0;
  const z = axis ? 0 : sign * (g.radius + 4);
  const v = direction(target.x - x, target.z - z);
  g.cars.push({
    variant: (["sport", "truck", "van"] as const)[state(g).carSpawns++ % 3],
    x,
    z,
    dx: v.x,
    dz: v.z,
    warning: 2.3,
    target: target.id,
  });
}

const carWarnings = new WeakMap<Car, Set<number>>();
const trapDrops = new WeakMap<Car, number>();
function cars(g: Game, dt: number) {
  for (let i = 0; i < g.cars.length; i++) {
    const c = g.cars[i];
    if (g.ice > 0) continue;
    if (c.warning > 0) {
      c.warning = Math.max(0, c.warning - dt);
      continue;
    }
    // A distant spawn countdown is easy to miss. Stop and warn again the first
    // time this car approaches each player, before contact can become lethal.
    const warned = carWarnings.get(c) ?? new Set<number>();
    carWarnings.set(c, warned);
    const approaching = g.players.filter(
      (p) => p.alive && !warned.has(p.id) && distance(c, p) < 12,
    );
    if (approaching.length) {
      for (const p of approaching) {
        warned.add(p.id);
        emit(g, "power", p, "Car nearby! Move away before it turns red");
      }
      c.warning = 1.8;
      continue;
    }
    if (!g.players[c.target]?.alive) {
      const alive = g.players.filter((p) => p.alive);
      if (alive.length <= 1) return;
      const target = alive.reduce((a, b) =>
        distance(c, a) < distance(c, b) ? a : b,
      );
      c.target = target.id;
      c.warning = 1.4;
      continue;
    }
    const p = g.players[c.target];
    const route = p;
    const v = direction(route.x - c.x, route.z - c.z);
    // Steering tightens with time; actual contact, never a timer, eliminates players.
    const delta = Math.atan2(c.dx * v.z - c.dz * v.x, c.dx * v.x + c.dz * v.z);
    const turn = clamp(
      delta,
      -dt * (g.time > 65 ? 6 : 1.8),
      dt * (g.time > 65 ? 6 : 1.8),
    );
    const forward = {
      x: c.dx * Math.cos(turn) - c.dz * Math.sin(turn),
      z: c.dx * Math.sin(turn) + c.dz * Math.cos(turn),
    };
    c.dx = forward.x;
    c.dz = forward.z;
    const level = clamp(g.round, 1, 3) - 1;
    const speed =
      Math.max(
        distance(c, p) > 22 ? 7 : 0,
        1.8 +
          level * 0.2 +
          Math.min(
            8.4,
            Math.max(0, g.time - (48 - level * 2)) * (0.2 + level * 0.025),
          ),
      ) *
      Math.min(1, Math.max(0.2, distance(c, route) / 3)) *
      Math.max(0.2, c.dx * v.x + c.dz * v.z);
    c.x += c.dx * speed * dt;
    c.z += c.dz * speed * dt;
    contain(c, 1.25, g.radius + 8, dt);
    const nextDrop = trapDrops.get(c) ?? g.time + 3;
    trapDrops.set(c, nextDrop);
    if (g.time >= nextDrop) {
      const point = { x: c.x + c.dx * 10, z: c.z + c.dz * 10 };
      // The projectile and blinking landing give time to avoid each trap.
      launchTrap(g, c, point, 1.1);
      trapDrops.set(c, g.time + 4 + random(g) * 2);
    }
    for (const q of g.players)
      if (
        q.alive &&
        q.ghost <= 0 &&
        distance(c, q) < 0.58 + 0.65 * playerScale(q)
      ) {
        const guarded = q.shield || q.grow > 0;
        hit(g, q, null, "Caught by a chasing car", "car");
        if (guarded) {
          c.warning = 1.3;
          const away = direction(c.x - q.x, c.z - q.z);
          c.x += away.x * 2;
          c.z += away.z * 2;
        }
        if (g.winner !== null) return;
      }
  }
}

const shotOrigins = new WeakMap<Shot, { x: number; z: number; y: number }>();
const beamFlights = new WeakMap<Shot, Flight>();
const flightStates = new WeakMap<
  Flight,
  { age: number; trap: number; laser: boolean; distance: number }
>();
function safeLanding(g: Game, point: { x: number; z: number }): boolean {
  return (
    Math.hypot(point.x, point.z) < g.radius - 2 &&
    g.players.every((p) => !p.alive || distance(p, point) > 4) &&
    shelters(g).every((goal) => distance(goal, point) > GOAL_RADIUS + 2)
  );
}
function launchTrap(
  g: Game,
  source: { x: number; z: number; y?: number },
  target: { x: number; z: number },
  duration: number,
) {
  if (!safeLanding(g, target)) return;
  const shot: Shot = {
    x: source.x,
    z: source.z,
    y: source.y ?? 1.2,
    tx: target.x,
    tz: target.z,
    kind: "trap",
    remaining: duration,
    duration,
  };
  shotOrigins.set(shot, { x: shot.x, z: shot.z, y: shot.y });
  g.shots.push(shot);
}
function aircraft(g: Game, dt: number) {
  const s = state(g);
  if (g.time >= s.nextFlight && g.time < 78) {
    const me = g.players[0].alive
      ? g.players[0]
      : (g.players.find((p) => p.alive) ?? g.players[0]);
    const side = Math.floor(s.nextFlight / 14) % 2 ? -1 : 1;
    const yaw = me.id === 0 ? g.yaw : Math.atan2(me.dx, -me.dz);
    const forward = { x: Math.sin(yaw), z: -Math.cos(yaw) };
    const right = { x: Math.cos(yaw), z: Math.sin(yaw) };
    // Cross the current view at a readable height. Forward drift keeps the
    // plane above a running player's horizon throughout the central flyby.
    const heading = direction(
      right.x * side + forward.x * 0.3,
      right.z * side + forward.z * 0.3,
    );
    g.flights.push({
      x: me.x + forward.x * 38 - right.x * 48 * side,
      z: me.z + forward.z * 38 - right.z * 48 * side,
      y: 11,
      dx: heading.x,
      dz: heading.z,
    });
    s.nextFlight = g.time + 14;
  }
  for (const plane of g.flights) {
    let f = flightStates.get(plane);
    if (!f) {
      f = { age: 0, trap: 1, laser: false, distance: 0 };
      flightStates.set(plane, f);
    }
    f.age += dt;
    f.distance += 12 * dt;
    plane.x += plane.dx * 12 * dt;
    plane.z += plane.dz * 12 * dt;
    if (f.age >= f.trap) {
      launchTrap(
        g,
        plane,
        { x: plane.x + plane.dx * 11, z: plane.z + plane.dz * 11 },
        1.8,
      );
      f.trap += 2.6;
    }
    if (!f.laser && f.age >= 1.8) {
      f.laser = true;
      const exposed = g.players.filter(
        (p) => p.alive && !inGoal(g, p) && (g.time >= 30 || p.id !== 0),
      );
      // A fixed, generous warning zone can be escaped even without a speed power.
      const target = exposed.sort(
        (a, b) => distance(plane, a) - distance(plane, b),
      )[0];
      if (target) {
        const shot: Shot = {
          x: plane.x,
          z: plane.z,
          y: plane.y,
          tx: target.x,
          tz: target.z,
          kind: "laser",
          remaining: 3.2,
          duration: 3.2,
        };
        beamFlights.set(shot, plane);
        g.shots.push(shot);
        emit(g, "power", target, "Laser warning! Leave the red circle");
      }
    }
  }
  g.flights = g.flights.filter(
    (plane) => (flightStates.get(plane)?.distance ?? 0) < 110,
  );
}
function projectiles(g: Game, dt: number) {
  for (const shot of g.shots) {
    shot.remaining = Math.max(0, shot.remaining - dt);
    if (shot.kind === "laser") {
      const plane = beamFlights.get(shot);
      if (plane) {
        shot.x = plane.x;
        shot.z = plane.z;
        shot.y = plane.y;
      }
      if (shot.remaining <= 0.45) {
        for (const p of g.players) {
          if (
            p.alive &&
            distance(p, { x: shot.tx, z: shot.tz }) <= LASER_RADIUS
          ) {
            if (hit(g, p, null, "Beamed up by an airplane laser", "plane"))
              p.lifted = true;
            if (g.winner !== null) return;
          }
        }
      }
    } else {
      let origin = shotOrigins.get(shot);
      if (!origin) {
        origin = { x: shot.x, z: shot.z, y: shot.y };
        shotOrigins.set(shot, origin);
      }
      const t = clamp(
        1 - shot.remaining / Math.max(0.001, shot.duration),
        0,
        1,
      );
      shot.x = origin.x + (shot.tx - origin.x) * t;
      shot.z = origin.z + (shot.tz - origin.z) * t;
      shot.y = origin.y * (1 - t) + Math.sin(Math.PI * t) * 3;
      if (shot.remaining <= 0 && safeLanding(g, { x: shot.tx, z: shot.tz })) {
        g.pickups.push({
          x: shot.tx,
          z: shot.tz,
          kind: "trap",
          arm: 1.3,
          life: 16,
        });
      }
    }
  }
  g.shots = g.shots.filter((shot) => shot.remaining > 0);
}

function faceHandTarget(g: Game, p: Player, target: Player) {
  const v = direction(target.x - p.x, target.z - p.z);
  p.dx = v.x;
  p.dz = v.z;
  if (p.id === 0) g.yaw = Math.atan2(v.x, -v.z);
}

// A fan can contact at most two distinct rivals; overlapping pellets never strip defenses twice.
const miniBursts = new WeakMap<MiniBall, Set<number>>();
function handPowers(g: Game, dt: number) {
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

/** First contact along a ball's movement, including contacts already overlapping. */
function contact(
  start: { x: number; z: number },
  end: { x: number; z: number },
  target: { x: number; z: number },
  radius: number,
): number | undefined {
  const dx = end.x - start.x,
    dz = end.z - start.z;
  const ox = start.x - target.x,
    oz = start.z - target.z;
  const c = ox * ox + oz * oz - radius * radius;
  if (c <= 0) return 0;
  const a = dx * dx + dz * dz;
  if (a < 1e-12) return undefined;
  const half = ox * dx + oz * dz,
    disc = half * half - a * c;
  if (disc < 0) return undefined;
  const t = (-half - Math.sqrt(disc)) / a;
  return t >= 0 && t <= 1 ? t : undefined;
}
function wreck(g: Game, car: Car, b: Ball) {
  const index = g.cars.indexOf(car);
  if (index < 0) return;
  g.cars.splice(index, 1);
  const shooter = g.players[b.owner ?? -1];
  if (shooter) {
    shooter.score++;
    shooter.energy++;
  }
  g.events.push({
    kind: "wreck",
    x: car.x,
    z: car.z,
    player: b.owner ?? -1,
    source: b.owner ?? -1,
    text:
      b.owner === 0
        ? "Vehicle smashed! +1 point! +1 energy"
        : `${shooter?.name ?? "A ball"} smashed a vehicle!`,
  });
}

// Keep return state on the ball itself, so recall/recycling and a new round
// cannot leave callbacks that reclaim a different ball in the same array slot.
const boomerangs = new WeakMap<
  Ball, { owner: number; elapsed: number; returning: boolean }
>();

function returnBall(g: Game, b: Ball, index: number, dt: number): boolean {
  const flight = boomerangs.get(b);
  if (!flight) return false;
  const p = g.players[flight.owner];
  flight.elapsed += dt;
  if (!p?.alive || p.ball !== null || b.holder !== null || flight.elapsed > 5) {
    boomerangs.delete(b);
    // Never alter another player's held ball, even if possession changed.
    if (b.holder === null) {
      b.hot = false;
      b.giant = false;
      b.vx = b.vz = 0;
    }
    return false;
  }
  if (!flight.returning && flight.elapsed < 1.05 && b.hot) return false;
  if (!flight.returning) {
    flight.returning = true;
    emit(g, "power", p, "Boomerang coming back!");
    g.events[g.events.length - 1].power = "boomerang";
  }
  b.hot = false;
  b.giant = false;
  const dx = p.x - b.x, dz = p.z - b.z;
  const length = Math.hypot(dx, dz), travel = 32 * dt;
  if (length <= Math.max(1, travel)) {
    boomerangs.delete(b);
    b.owner = p.id;
    b.holder = p.id;
    b.vx = b.vz = 0;
    p.ball = index;
    state(g).ages[index] = 0;
    emit(g, "pickup", p, "Boomerang caught!");
  } else {
    b.vx = dx / length * 32;
    b.vz = dz / length * 32;
    b.x += b.vx * dt;
    b.z += b.vz * dt;
  }
  return true;
}

function balls(g: Game, dt: number, hazardDt = dt) {
  const s = state(g);
  for (let index = 0; index < g.balls.length; index++) {
    const b = g.balls[index];
    const ballDt = b.owner === 0 ? dt : hazardDt;
    s.ages[index] = (s.ages[index] ?? 0) + ballDt;
    if (returnBall(g, b, index, ballDt)) continue;
    if (b.holder !== null) {
      const p = g.players[b.holder];
      b.x = p.x + p.dx * 0.9 * playerScale(p);
      b.z = p.z + p.dz * 0.9 * playerScale(p);

      const radial = Math.hypot(b.x, b.z);
      if (radial > g.radius - 0.43) {
        b.x *= (g.radius - 0.43) / radial;
        b.z *= (g.radius - 0.43) / radial;
      }

      continue;
    }
    const start = { x: b.x, z: b.z };
    b.x += b.vx * ballDt;
    b.z += b.vz * ballDt;
    const drag = Math.exp(-ballDt * (b.hot ? hotDrag : 3.8));
    b.vx *= drag;
    b.vz *= drag;
    const edge = g.radius - 0.43;
    const radial = Math.hypot(b.x, b.z);
    if (radial > edge) {
      const nx = b.x / radial,
        nz = b.z / radial;
      b.x = nx * edge;
      b.z = nz * edge;
      const outward = b.vx * nx + b.vz * nz;
      if (outward > 0) {
        b.vx -= 1.5 * outward * nx;
        b.vz -= 1.5 * outward * nz;
      }
      b.hot = false;
    }
    if (!b.hot) contain(b, 0.43, g.radius - 0.43, dt);
    if (s.ages[index] > hotTime(b.giant) || Math.hypot(b.vx, b.vz) < coolSpeed)
      b.hot = false;
    if (!b.hot) b.giant = false;
    if (b.hot) {
      const contacts: { t: number; car?: Car; player?: Player }[] = [];
      for (const car of g.cars) {
        const t = contact(start, b, car, b.giant ? 2.35 : 1.85);
        if (t !== undefined) contacts.push({ t, car });
      }
      for (const p of g.players) {
        if (!p.alive || b.owner === p.id) continue;
        const t = contact(
          start,
          b,
          p,
          (b.giant ? 0.85 : 0.34) + 0.65 * playerScale(p),
        );
        if (t !== undefined) contacts.push({ t, player: p });
      }
      // A nearer player or vehicle always receives the hit first.
      contacts.sort((a, b) => a.t - b.t);
      for (const collision of contacts) {
        if (!b.hot) break;
        let stopped = !b.giant;
        if (collision.car) wreck(g, collision.car, b);
        else if (collision.player) {
          const p = collision.player;
          stopped ||= p.shield || p.grow > 0 || p.armor > 0 || inGoal(g, p);
          hit(
            g,
            p,
            b.owner,
            `${g.players[b.owner ?? -1]?.name ?? "A rival"} hit ${p.id === 0 ? "you" : p.name} with ${b.giant ? "a thunderball" : "a kicked ball"}`,
          );
        }
        if (stopped) {
          b.x = start.x + (b.x - start.x) * collision.t;
          b.z = start.z + (b.z - start.z) * collision.t;
          b.hot = false;
          b.giant = false;
          b.vx *= 0.16;
          b.vz *= 0.16;
        }
        if (g.winner !== null) return;
      }
    }
    for (const p of g.players) {
      const d = distance(b, p);
      if (!p.alive) continue;
      if (
        !b.hot &&
        !boomerangs.has(b) &&
        p.ball === null &&
        p.freeze <= 0 &&
        d < (p.id === 0 ? 1.42 : 1.04) * Math.max(1, playerScale(p)) &&
        Math.hypot(b.vx, b.vz) < 5
      ) {
        if (b.owner !== null && b.owner !== p.id) {
          const previous = g.players[b.owner];
          emit(g, "steal", previous, "Ball stolen! Get another ball");
          emit(g, "steal", p, "You got the ball!");
        } else emit(g, "pickup", p, "Ball ready!");
        b.owner = p.id;
        b.holder = p.id;
        b.vx = 0;
        b.vz = 0;
        p.ball = index;
        break;
      }
    }
  }
}

function tick(g: Game, input: Input, dt: number) {
  if (g.winner !== null) return;
  g.time += dt;
  const s = state(g);
  const shrink = clamp((g.time - 20) / 75, 0, 1);
  const scheduledRadius =
    arenaRadius - (arenaRadius - 7) * (shrink * shrink * (3 - 2 * shrink));
  const previousRadius = g.radius;
  g.radius = scheduledRadius;
  // An occupied shelter holds its full footprint inside the ring until expiry.
  for (const goal of shelters(g)) {
    if (!(
      goal.remaining > 0 ||
      g.players.some((p) => p.alive && distance(p, goal) <= GOAL_RADIUS)
    ))
      continue;
    g.radius = Math.max(g.radius, Math.hypot(goal.x, goal.z) + GOAL_RADIUS + 1);
    if (g.radius > scheduledRadius + 1e-7) s.ringDelayed = true;
  }
  // Catch up smoothly only after shelter delayed the normal schedule.
  if (s.ringDelayed) {
    g.radius = Math.max(g.radius, previousRadius - 4 * dt);
    if (g.radius <= scheduledRadius + 1e-7) s.ringDelayed = false;
  }
  updateGoal(g, dt);
  g.ice = Math.max(0, g.ice - dt);
  g.slow = Math.max(0, g.slow - dt);
  const hazardDt = dt * (g.slow > 0 ? 0.4 : 1);
  for (const p of g.players) {
    p.armor = Math.max(0, p.armor - dt);
    p.grow = Math.max(0, p.grow - dt);
    p.shrink = Math.max(0, p.shrink - dt);
    p.magnet = Math.max(0, p.magnet - dt);
    p.ghost = Math.max(0, p.ghost - dt);
    p.speed = Math.max(0, p.speed - dt);
    p.freeze = Math.max(0, p.freeze - dt);
    s.immunity[p.id] = Math.max(0, s.immunity[p.id] - dt);
    if (!p.alive) continue;
    if (p.id > 0) {
      bot(g, p, hazardDt);
      continue;
    }
    const steer = clamp(Number.isFinite(input.x) ? input.x : 0, -1, 1);
    const automaticStop = input.auto && inGoal(g, p) && Math.abs(steer) < 0.15;
    const throttle = automaticStop
      ? 0
      : -clamp(Number.isFinite(input.z) ? input.z : 0, -1, 1);
    let drive = automaticStop ? 0 : runDemand(steer, throttle);
    if (p.freeze <= 0) {
      const assist = inGoal(g, p)
        ? 0
        : edgeAssist(p.x, p.z, g.radius - 0.85, g.yaw, drive, steer);
      g.yaw += (steer * 1.5 + assist) * dt;
      if (
        input.chase &&
        p.ball === null &&
        Math.hypot(steer, throttle) < 0.15
      ) {
        const b = freeBall(g, p);
        if (b && distance(b, p) > 0.65) {
          const route = b;
          const desired = Math.atan2(route.x - p.x, -(route.z - p.z));
          const delta = Math.atan2(
            Math.sin(desired - g.yaw),
            Math.cos(desired - g.yaw),
          );
          g.yaw += clamp(delta, -2.4 * dt, 2.4 * dt);
          drive = 0.2 + 0.8 * Math.max(0, Math.cos(delta));
        }
      }
    }
    g.yaw = Math.atan2(Math.sin(g.yaw), Math.cos(g.yaw));
    const forward = { x: Math.sin(g.yaw), z: -Math.cos(g.yaw) };
    s.drive = p.freeze > 0 || automaticStop ? 0 : approach(s.drive, drive, dt);
    move(
      p,
      forward.x * s.drive,
      forward.z * s.drive,
      dt,
      p.speed > 0 ? 8.5 : 5.78,
    );
    // Backing up keeps the body, camera and next kick facing forwards.
    p.dx = forward.x;
    p.dz = forward.z;
    if (input.kick) kick(g, p, aim(g));
  }
  // Entry is protected during the same tick, before any attack resolves.
  activateGoal(g);
  for (const p of g.players)
    if (p.alive && !inGoal(g, p)) contain(p, 0.7, g.radius - 0.85, dt);
  for (const item of g.pickups) {
    if (item.arm !== undefined) item.arm = Math.max(0, item.arm - dt);
    if (item.life !== undefined) item.life -= dt;
  }
  // Retire pickups outside the shrinking field.
  g.pickups = g.pickups.filter(
    (item) =>
      Math.hypot(item.x, item.z) <= g.radius - 2 &&
      (item.life === undefined || item.life > 0),
  );
  balls(g, dt, hazardDt);
  if (g.winner !== null) return;
  cars(g, hazardDt);
  aircraft(g, hazardDt);
  projectiles(g, hazardDt);
  handPowers(g, dt);
  if (g.winner !== null) return;
  for (let i = g.pickups.length - 1; i >= 0; i--) {
    const item = g.pickups[i];
    for (const p of g.players)
      if (
        p.alive &&
        distance(p, item) <
          (item.kind === "gift"
            ? p.magnet > 0
              ? 12
              : 1.6 * Math.max(1, playerScale(p))
            : 0.45 + 0.65 * playerScale(p)) &&
        (item.kind !== "trap" || ((item.arm ?? 0) <= 0 && !inGoal(g, p)))
      ) {
        if (item.kind === "gift") {
          p.energy += 2;
          emit(g, "pickup", p, "+2 energy!");
        } else {
          emit(g, "trap", p, "Car trap!");
          hit(g, p, null, "Caught by a car trap", "trap");
        }
        g.pickups.splice(i, 1);
        break;
      }
  }
  if (g.time >= s.nextCar) {
    if (g.cars.length < 7) spawnCar(g);
    s.nextCar += 10;
  }
  if (g.time >= s.nextGift) {
    if (
      g.pickups.length <
      Math.max(3, Math.floor(90 * (g.radius / arenaRadius) ** 2))
    ) {
      // Leave room to pick up one parcel at a time. A random replacement
      // must not hide a trap or stack on top of a Gift Rush reward.
      for (let attempt = 0; attempt < 6; attempt++) {
        const item: Pickup = {
          x: (random(g) * 2 - 1) * (g.radius - 3) * 0.65,
          z: (random(g) * 2 - 1) * (g.radius - 3) * 0.65,
          kind: "gift",
        };
        if (g.pickups.some((other) => distance(item, other) < 3.2)) continue;
        if (g.players.some((p) => p.alive && distance(item, p) < 2)) continue;
        g.pickups.push(item);
        break;
      }
    }
    for (const item of g.pickups)
      Object.assign(item, settle(item.x, item.z, 0.7, g.radius - 2));
    s.nextGift += 1.5;
  }
  checkWinner(g);
}
/** Advance up to .25 seconds per call. Subdivide frame time for collision checks. */
export function step(g: Game, input: Input, dt: number): void {
  if (!Number.isFinite(dt) || dt <= 0 || g.winner !== null) return;
  const duration = Math.min(dt, 0.25),
    count = Math.ceil(duration / (1 / 90));
  for (let i = 0; i < count && g.winner === null; i++)
    tick(
      g,
      i === 0
        ? input
        : {
            ...input,
            kick: false,
          },
      duration / count,
    );
}
