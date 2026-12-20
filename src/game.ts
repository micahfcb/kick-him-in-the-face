import { settle } from "./navigation.ts";
import { cities, teams } from "./cities.ts";
import { arenaRadius } from "./field.ts";

/** Pure, mutable simulation. Coordinates are x right and z down. */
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
  | "ghost";
export const powers: { id: Power; cost: number; name: string }[] = [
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
];
export type Player = {
  id: number;
  name: string;
  team: number;
  magnet: number;
  ghost: number;
  color: string;
  x: number;
  z: number;
  dx: number;
  dz: number;
  moving: boolean;
  alive: boolean;
  score: number;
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
  kind: "kick" | "out" | "steal" | "power" | "trap" | "win" | "pickup";
  x: number;
  z: number;
  text: string;
  player: number;
};

export const GOAL_RADIUS = 5;
export type Goal = { x: number; z: number; remaining: number };
export type Game = {
  goal: Goal | null;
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
  ringDelayed: boolean;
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

/** Protection starts on entry, even before the next simulation tick. */
export function inGoal(g: Game, p: Player): boolean {
  return p.alive && g.goal !== null && distance(g.goal, p) <= GOAL_RADIUS;
}
function relocateGoal(g: Game) {
  const old = g.goal;
  if (!old || g.radius <= 18 || g.time >= 80) {
    g.goal = null;
    return;
  }
  const opposite = direction(-old.x, -old.z);
  // Rotate away from anyone already waiting at the opposite edge.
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
    );
    if (gap > clearance) {
      best = v;
      clearance = gap;
    }
  }
  g.goal = {
    x: best.x * (g.radius - 8),
    z: best.z * (g.radius - 8),
    remaining: 0,
  };
}
function activateGoal(g: Game): boolean {
  if (!g.goal || g.goal.remaining > 0 || !g.players.some((p) => inGoal(g, p)))
    return false;
  g.goal.remaining = 11;
  const me = g.players[0];
  if (inGoal(g, me)) emit(g, "power", me, "Safe goal! 11s");
  return true;
}
function updateGoal(g: Game, dt: number) {
  const goal = g.goal;
  if (!goal) return;
  if (goal.remaining > 0) {
    goal.remaining = Math.max(0, goal.remaining - dt);
    if (goal.remaining < 1e-7) relocateGoal(g);
    return;
  }
  if (g.radius <= 18 || g.time >= 80) {
    g.goal = null;
    return;
  }
  // Honor an entrant before moving an unoccupied shelter with the ring.
  if (activateGoal(g)) return;
  Object.assign(goal, settle(goal.x, goal.z, 0, g.radius - 8));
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
      nextGift: 9,
      nextCar: 24,
      ringDelayed: false,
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

export function createGame(round = 1, previous?: Game, team = 0): Game {
  const positions = [
    [0, 66],
    [-66, 0],
    [66, 0],
    [-66, -44],
    [66, -44],
    [-22, -66],
    [22, -66],
    [-44, 44],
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
  while (roster.length < 8) {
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
    x,
    z,
    dx: 0,
    dz: id === 0 ? -1 : z > 0 ? -1 : 1,
    moving: false,
    alive: true,
    score: carried?.players[id]?.score ?? 0,
    energy: carried?.players[id]?.energy ?? 0,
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
    goal: { x: 85, z: 46, remaining: 0 },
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
  const s = state(g);
  for (let x = -88; x <= 88; x += 22)
    for (let z = -88; z <= 88; z += 22) {
      if (
        Math.hypot(x, z) > arenaRadius - 6 ||
        players.some((p) => distance({ x, z }, p) < (p.id === 0 ? 12 : 5))
      )
        continue;
      if (random(g) < 0.25) continue;
      // Sparse gifts leave the open field readable.
      const offset = () => (random(g) < 0.5 ? -1 : 1) * (1.6 + random(g) * 2.2);
      g.pickups.push({
        x: x + offset(),
        z: z + offset(),
        kind: "gift",
      });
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
    // The first city lets the child learn. Later cities challenge the user earlier.
    const level = clamp(g.round, 1, 3);
    const playerBias = g.time < 5 - level ? 100 : [12, -1.25, -2][level - 1];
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
  return q
    ? direction(q.x - p.x, q.z - p.z)
    : { x: Math.sin(g.yaw), z: -Math.cos(g.yaw) };
}

function checkWinner(g: Game) {
  if (g.winner !== null) return;
  const alive = g.players.filter((p) => p.alive);
  if (alive.length === 1) {
    const p = alive[0];
    g.winner = p.id;
    p.score += 3;
    p.moving = false;
    emit(g, "win", p, "Round won! +3");
  }
}

function hit(
  g: Game,
  p: Player,
  shooter: number | null,
  cause: string,
): boolean {
  if (
    !p.alive ||
    inGoal(g, p) ||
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
  p.alive = false;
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
        ? `A ${cause.includes("trap") ? "trap" : "car"} caught ${p.name}!`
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
    triple = p.armed === "triple";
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
    state(g).ages[i] = 0;
  };
  launch(b, dir, index);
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
          i !== index && v.holder === null && !v.hot && state(g).ages[i] > 10,
      );
      if (slot < 0) slot = g.balls.length;
      g.balls[slot] = extra;
      launch(extra, d, slot);
    }
  emit(g, "kick", p, giant ? "Thunder kick!" : triple ? "Triple kick!" : "");
}

/** Shared by button readiness and purchase validation. Empty means ready. */
export function powerBlock(g: Game, id: Power): string {
  const p = g.players[0],
    spec = powers.find((v) => v.id === id);
  if (!spec) return "Unknown power";
  if (!p?.alive) return "You are out";
  if (g.winner !== null) return "Round finished";
  if (p.energy < spec.cost) return `Need ${spec.cost} energy`;
  if ((id === "lightning" || id === "pulse") && inGoal(g, p))
    return "Leave the goal to attack";
  if (
    id === "lightning" &&
    !g.players.some((q) => q.alive && q.id !== 0 && !inGoal(g, q))
  )
    return "No exposed rivals";
  if (id === "recall" && p.ball !== null) return "You have a ball";
  if ((id === "triple" || id === "thunder") && p.ball === null)
    return "Get a ball first";
  if ((id === "triple" || id === "thunder") && p.armed !== null)
    return "Kick your powered ball first";
  if (id === "shield" && p.shield) return "Shield is active";
  if (id === "speed" && p.speed > 0) return "Speed is active";
  if (id === "magnet" && p.magnet > 0) return "Magnet is active";
  if (id === "ghost" && p.ghost > 0) return "Ghost is active";
  if (id === "ice" && g.ice > 0) return "Cars are frozen";
  if (
    id === "pulse" &&
    !g.players.some(
      (q) => q.alive && q.id !== 0 && !inGoal(g, q) && distance(p, q) <= 24,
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
  if (powerBlock(g, power)) return false;
  const p = g.players[0],
    spec = powers.find((v) => v.id === power)!;
  if (power === "lightning") {
    const unique = [...new Set(targets)];
    if (
      !unique.length ||
      unique.length > 2 ||
      unique.some(
        (id) => id === 0 || !g.players[id]?.alive || inGoal(g, g.players[id]),
      )
    )
      return false;
    p.energy -= spec.cost;
    emit(g, "power", p, "Lightning!");
    for (const id of unique)
      hit(g, g.players[id], 0, `${p.name} struck with lightning`);
    return true;
  }
  p.energy -= spec.cost;
  let message = "Next kick powered!";
  if (power === "speed") {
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
      if (q.alive && q.id !== 0 && !inGoal(g, q) && distance(p, q) <= 24)
        q.freeze = Math.max(q.freeze, 4);
    message = "Nearby rivals stunned! 4s";
  } else if (power === "recall") {
    const ball: Ball = {
      x: p.x,
      z: p.z,
      vx: 0,
      vz: 0,
      owner: 0,
      holder: 0,
      hot: false,
      giant: false,
    };
    // Reclaim your last loose ball; never take one held by a rival.
    let slot = g.balls.findIndex((b) => b.holder === null && b.owner === 0);
    if (slot < 0)
      slot = g.balls.findIndex(
        (b) => b.holder === null && !b.hot && b.owner === null,
      );
    if (slot < 0) slot = g.balls.length;
    g.balls[slot] = ball;
    state(g).ages[slot] = 0;
    p.ball = slot;
    message = "Ball recalled!";
  } else p.armed = power;
  emit(g, "power", p, message);
  return true;
}

export function freeBall(g: Game, p: Player): Ball | undefined {
  let nearest: Ball | undefined,
    best = Infinity;
  for (const b of g.balls)
    if (b.holder === null && !b.hot && Math.hypot(b.vx, b.vz) < 5) {
      const d = distance(p, b);
      if (d < best) {
        nearest = b;
        best = d;
      }
    }
  return nearest;
}

function move(p: Player, dx: number, dz: number, dt: number, speed: number) {
  const length = Math.hypot(dx, dz);
  p.moving = length > 0.12 && p.freeze <= 0;
  if (!p.moving) return;
  const scale = 1 / Math.max(1, length);
  p.dx = dx / length;
  p.dz = dz / length;
  p.x += dx * scale * dt * speed;
  p.z += dz * scale * dt * speed;
}

function bot(g: Game, p: Player, dt: number) {
  const s = state(g);
  s.think[p.id] -= dt;
  let dx = 0,
    dz = 0;
  if (p.ball !== null) {
    const q = targetFor(g, p);
    if (q) {
      const d = distance(p, q);
      const route = q;
      const v = direction(route.x - p.x, route.z - p.z);
      const visible = true;
      // Slow lateral movement leaves readable targets and avoids perfect pursuit.
      dx =
        d > 12 || !visible ? v.x : v.z * 0.45 * Math.sin(g.time * 0.7 + p.id);
      dz =
        d > 12 || !visible ? v.z : -v.x * 0.45 * Math.sin(g.time * 0.7 + p.id);
      if (s.think[p.id] <= 0 && p.freeze <= 0 && d < 20 && visible) {
        p.dx = v.x;
        p.dz = v.z;
        const angle =
          (random(g) - 0.5) *
          (q.id === 0 ? 0.85 - (clamp(g.round, 1, 3) - 1) * 0.15 : 0.7);
        kick(g, p, {
          x: v.x * Math.cos(angle) - v.z * Math.sin(angle),
          z: v.x * Math.sin(angle) + v.z * Math.cos(angle),
        });
        s.think[p.id] =
          6.5 - (clamp(g.round, 1, 3) - 1) * 0.65 + random(g) * 3.5;
      }
    }
  } else {
    const b = freeBall(g, p);
    if (b) {
      const route = b;
      const v = direction(route.x - p.x, route.z - p.z);
      dx = v.x;
      dz = v.z;
    } else {
      dx = Math.sin(g.time * 0.6 + p.id) * 0.55;
      dz = Math.cos(g.time * 0.5 + p.id) * 0.55;
    }
  }
  // A bot crosses the shelter instead of camping inside it.
  if (inGoal(g, p) && g.goal) {
    const away = direction(
      p.x - g.goal.x || Math.sin(p.id),
      p.z - g.goal.z || Math.cos(p.id),
    );
    dx = away.x;
    dz = away.z;
  }
  // Bots notice cars late and cannot dodge forever as pursuit escalates.
  for (const c of g.cars)
    if (c.warning <= 0 && distance(p, c) < 5 && g.time < 50) {
      const v = direction(p.x - c.x, p.z - c.z);
      dx += v.x * 0.7;
      dz += v.z * 0.7;
    }
  for (const b of g.balls)
    if (
      b.hot &&
      b.owner !== p.id &&
      distance(p, b) < 3 &&
      Math.sin(p.id * 2 + g.time * 2) > 0.4
    ) {
      const v = direction(-b.vz, b.vx);
      dx += v.x * 0.75;
      dz += v.z * 0.75;
    }
  move(
    p,
    dx,
    dz,
    dt,
    (3.1 + (p.id % 3) * 0.15 + (clamp(g.round, 1, 3) - 1) * 0.15) * 0.85,
  );
}

function spawnCar(g: Game) {
  const alive = g.players.filter((p) => p.alive);
  if (alive.length < 2) return;
  // Early cars pressure bots first; the user gets a clear warning before pursuit.
  const options =
    g.time < 16 - (clamp(g.round, 1, 3) - 1) * 4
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
      const point = { x: c.x - c.dx * 3.5, z: c.z - c.dz * 3.5 };
      // Never drop on a player or shelter. Fresh traps blink before turning lethal.
      if (
        Math.hypot(point.x, point.z) < g.radius - 2 &&
        g.players.every((q) => !q.alive || distance(q, point) > 4) &&
        (!g.goal || distance(point, g.goal) > GOAL_RADIUS + 2)
      ) {
        g.pickups.push({ ...point, kind: "trap", arm: 1.3, life: 16 });
      }
      trapDrops.set(c, g.time + 4 + random(g) * 2);
    }
    for (const q of g.players)
      if (q.alive && q.ghost <= 0 && distance(c, q) < 1.23) {
        const shield = q.shield;
        hit(g, q, null, "Caught by a chasing car");
        if (shield) {
          c.warning = 1.3;
          const away = direction(c.x - q.x, c.z - q.z);
          c.x += away.x * 2;
          c.z += away.z * 2;
        }
        if (g.winner !== null) return;
      }
  }
}

function balls(g: Game, dt: number) {
  const s = state(g);
  for (let index = 0; index < g.balls.length; index++) {
    const b = g.balls[index];
    s.ages[index] = (s.ages[index] ?? 0) + dt;
    if (b.holder !== null) {
      const p = g.players[b.holder];
      b.x = p.x + p.dx * 0.9;
      b.z = p.z + p.dz * 0.9;

      const radial = Math.hypot(b.x, b.z);
      if (radial > g.radius - 0.43) {
        b.x *= (g.radius - 0.43) / radial;
        b.z *= (g.radius - 0.43) / radial;
      }

      continue;
    }
    b.x += b.vx * dt;
    b.z += b.vz * dt;
    const drag = Math.exp(-dt * (b.hot ? hotDrag : 3.8));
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
    for (const p of g.players) {
      if (!p.alive) continue;
      const d = distance(b, p);
      if (b.hot && b.owner !== p.id && d < (b.giant ? 1.5 : 0.99)) {
        const shield = p.shield;
        hit(
          g,
          p,
          b.owner,
          `${g.players[b.owner ?? -1]?.name ?? "A rival"} hit ${p.id === 0 ? "you" : p.name} with ${b.giant ? "a thunderball" : "a kicked ball"}`,
        );
        if (!b.giant || shield) {
          b.hot = false;
          b.giant = false;
          b.vx *= 0.16;
          b.vz *= 0.16;
        }
        if (g.winner !== null) return;
      }
      if (!p.alive) continue;
      if (
        !b.hot &&
        p.ball === null &&
        p.freeze <= 0 &&
        d < (p.id === 0 ? 1.42 : 1.04) &&
        Math.hypot(b.vx, b.vz) < 5
      ) {
        if (b.owner !== null && b.owner !== p.id) {
          const previous = g.players[b.owner];
          const lostScore = previous.score > 0;
          const lostEnergy = previous.energy > 0;
          previous.score = Math.max(0, previous.score - 1);
          previous.energy = Math.max(0, previous.energy - 1);
          emit(
            g,
            "steal",
            previous,
            lostScore && lostEnergy
              ? "Ball stolen! −1 point, −1 energy"
              : lostScore
                ? "Ball stolen! −1 point"
                : lostEnergy
                  ? "Ball stolen! −1 energy"
                  : "Ball stolen!",
          );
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
  if (g.goal && (g.goal.remaining > 0 || g.players.some((p) => inGoal(g, p)))) {
    g.radius = Math.max(
      g.radius,
      Math.hypot(g.goal.x, g.goal.z) + GOAL_RADIUS + 1,
    );
    if (g.radius > scheduledRadius + 1e-7) s.ringDelayed = true;
  }
  // Catch up smoothly only after shelter delayed the normal schedule.
  if (s.ringDelayed) {
    g.radius = Math.max(g.radius, previousRadius - 4 * dt);
    if (g.radius <= scheduledRadius + 1e-7) s.ringDelayed = false;
  }
  updateGoal(g, dt);
  g.ice = Math.max(0, g.ice - dt);
  for (const p of g.players) {
    p.magnet = Math.max(0, p.magnet - dt);
    p.ghost = Math.max(0, p.ghost - dt);
    p.speed = Math.max(0, p.speed - dt);
    p.freeze = Math.max(0, p.freeze - dt);
    s.immunity[p.id] = Math.max(0, s.immunity[p.id] - dt);
    if (!p.alive) continue;
    if (p.id > 0) {
      bot(g, p, dt);
      continue;
    }
    const steer = clamp(Number.isFinite(input.x) ? input.x : 0, -1, 1);
    const automaticStop = input.auto && inGoal(g, p) && Math.abs(steer) < 0.15;
    const throttle = automaticStop
      ? 0
      : -clamp(Number.isFinite(input.z) ? input.z : 0, -1, 1);
    let drive = throttle;
    if (p.freeze <= 0) {
      g.yaw += steer * 1.5 * dt;
      if (Math.abs(steer) > 0.15 && Math.abs(throttle) < 0.15) drive = 0.55;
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
          drive = Math.abs(delta) < 0.9 ? 1 : 0.2;
        }
      }
    }
    g.yaw = Math.atan2(Math.sin(g.yaw), Math.cos(g.yaw));
    const forward = { x: Math.sin(g.yaw), z: -Math.cos(g.yaw) };
    move(p, forward.x * drive, forward.z * drive, dt, p.speed > 0 ? 8.5 : 5.78);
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
  balls(g, dt);
  if (g.winner !== null) return;
  cars(g, dt);
  if (g.winner !== null) return;
  for (let i = g.pickups.length - 1; i >= 0; i--) {
    const item = g.pickups[i];
    for (const p of g.players)
      if (
        p.alive &&
        distance(p, item) <
          (item.kind === "gift" ? (p.magnet > 0 ? 12 : 1.6) : 1.1) &&
        (item.kind !== "trap" || ((item.arm ?? 0) <= 0 && !inGoal(g, p)))
      ) {
        if (item.kind === "gift") {
          p.energy += 2;
          emit(g, "pickup", p, "+2 energy!");
        } else {
          emit(g, "trap", p, "Car trap!");
          hit(g, p, null, "Caught by a car trap");
        }
        g.pickups.splice(i, 1);
        break;
      }
  }
  if (g.time >= s.nextCar && g.cars.length < 7) {
    spawnCar(g);
    s.nextCar += 10;
  }
  if (g.time >= s.nextGift) {
    if (
      g.pickups.length <
      Math.max(3, Math.floor(48 * (g.radius / arenaRadius) ** 2))
    )
      g.pickups.push({
        x: (random(g) * 2 - 1) * (g.radius - 3) * 0.65,
        z: (random(g) * 2 - 1) * (g.radius - 3) * 0.65,
        kind: "gift",
      });
    for (const item of g.pickups)
      Object.assign(item, settle(item.x, item.z, 0.7, g.radius - 2));
    s.nextGift += 3;
  }
  checkWinner(g);
}
/** Advance up to .25 seconds with small collision steps; the UI normally passes 1/60. */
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
