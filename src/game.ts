import { wallDistance, waypoint, slide, settle } from "./navigation.ts";
import { cities } from "./cities.ts";

/** Pure, mutable simulation. Coordinates are x right and z down. */
export type Power = "speed" | "shield" | "triple" | "thunder" | "lightning";
export const powers: { id: Power; cost: number; name: string }[] = [
  { id: "speed", cost: 1, name: "Super Speed" },
  { id: "shield", cost: 2, name: "Bubble Shield" },
  { id: "triple", cost: 3, name: "Triple Kick" },
  { id: "thunder", cost: 4, name: "Giant Thunderball" },
  { id: "lightning", cost: 6, name: "Lightning Strike" },
];
export type Player = {
  id: number;
  name: string;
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
};

export type GameEvent = {
  kind: "kick" | "out" | "steal" | "power" | "trap" | "win" | "pickup";
  x: number;
  z: number;
  text: string;
  player: number;
};

export type Game = {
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

function sight(
  a: { x: number; z: number },
  b: { x: number; z: number },
  padding: number,
): boolean {
  const d = distance(a, b);
  return (
    d < 1e-6 ||
    wallDistance(a.x, a.z, (b.x - a.x) / d, (b.z - a.z) / d, padding) >= d
  );
}
// Route inward before the shrinking ring reaches a wall; slide gently along cover.
function contain(
  p: { x: number; z: number },
  padding: number,
  limit: number,
  dt: number,
) {
  const d = Math.hypot(p.x, p.z);
  if (d > limit - 4) {
    const next = waypoint(p.x, p.z, 0, 0, padding);
    const delta = direction(next.x - p.x, next.z - p.z);
    const travel = Math.min(
      (d > limit ? 12 : 5) * dt,
      Math.max(0, d - (limit - 4)),
    );
    Object.assign(
      p,
      slide(p.x, p.z, p.x + delta.x * travel, p.z + delta.z * travel, padding),
    );
  }
  const inward = settle(p.x, p.z, padding, limit);
  // A closing ring must not teleport an actor through an intervening building.
  // The routed inward push may briefly leave them outside the ring at a corner.
  if (sight(p, inward, padding)) Object.assign(p, inward);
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
      nextCar: 2,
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

function emit(g: Game, kind: GameEvent["kind"], p: Player, text = "") {
  g.events.push({
    kind,
    x: p.x,
    z: p.z,
    player: p.id,
    text: p.id === 0 ? text : "",
  });
}

export function createGame(round = 1, previous?: Game): Game {
  const positions = [
    [0, 22],
    [-3, 10],
    [4, 3],
    [-2, -15],
    [-22, -22],
    [22, -22],
    [24, -2],
    [21, 21],
  ];
  const carried = round > 1 ? previous : undefined;
  const colors = [
    "#ff681f",
    "#0877eb",
    "#ec438c",
    "#8e58d5",
    "#ffd63b",
    "#26b777",
    "#10bfd2",
    "#e74646",
  ];
  const names = [
    "You",
    "Blue",
    "Pink",
    "Purple",
    "Gold",
    "Green",
    "Cyan",
    "Red",
  ];
  const players = positions.map(([x, z], id): Player => ({
    id,
    name: names[id],
    color: colors[id],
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
    round,
    route: carried?.route.slice() ?? [],
    radius: 40,
    yaw: 0,
    time: 0,
    players,
    balls,
    cars: [],
    pickups: [
      {
        x: -3,
        z: 17,
        kind: "gift",
      },
      {
        x: 4,
        z: 11,
        kind: "gift",
      },
      {
        x: -22,
        z: -10,
        kind: "trap",
      },
      {
        x: 17,
        z: 3,
        kind: "trap",
      },
    ],
    events: [],
    winner: null,
    cause: "",
  };
  const s = state(g);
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
    if (!q.alive || q.id === p.id) continue;
    const d = distance(p, q);
    const dir = direction(q.x - p.x, q.z - p.z);
    const dot = dir.x * p.dx + dir.z * p.dz;
    if (
      autoAim &&
      (dot < Math.cos(0.65) ||
        d > 26 ||
        wallDistance(p.x, p.z, dir.x, dir.z, 0.43) < d)
    )
      continue;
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
  if (!p.alive || g.winner !== null || state(g).immunity[p.id] > 0)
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
  emit(g, "out", p, cause);
  checkWinner(g);
  return true;
}

function kick(
  g: Game,
  p: Player,
  dir: {
    x: number;
    z: number;
  },
) {
  if (p.ball === null || p.freeze > 0 || !p.alive) return;
  const index = p.ball,
    b = g.balls[index];
  if (!b || b.holder !== p.id) return;
  const giant = p.armed === "thunder",
    triple = p.armed === "triple";
  p.ball = null;
  p.armed = null;
  const speed = giant ? 19 : 23;
  const launch = (
    ball: Ball,
    d: {
      x: number;
      z: number;
    },
    i: number,
  ) => {
    Object.assign(ball, {
      ...slide(p.x, p.z, p.x + d.x * 1.12, p.z + d.z * 1.12, 0.43),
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

export function usePower(
  g: Game,
  power: Power,
  targets: number[] = [],
): boolean {
  const p = g.players[0],
    spec = powers.find((v) => v.id === power);
  if (!spec || !p?.alive || g.winner !== null || p.energy < spec.cost)
    return false;
  if (power === "lightning") {
    const unique = [...new Set(targets)];
    if (
      !unique.length ||
      unique.length > 2 ||
      unique.some((id) => id === 0 || !g.players[id]?.alive)
    )
      return false;
    p.energy -= spec.cost;
    emit(g, "power", p, "Lightning!");
    for (const id of unique) hit(g, g.players[id], 0, "Struck by lightning");
    return true;
  }
  if ((power === "triple" || power === "thunder") && p.armed !== null)
    return false;
  if (power === "shield" && p.shield) return false;
  p.energy -= spec.cost;
  if (power === "speed") p.speed = 7;
  else if (power === "shield") p.shield = true;
  else p.armed = power;
  emit(
    g,
    "power",
    p,
    power === "speed"
      ? "Super speed!"
      : power === "shield"
        ? "Shield ready!"
        : "Next kick powered!",
  );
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
  Object.assign(
    p,
    slide(
      p.x,
      p.z,
      p.x + dx * scale * dt * speed,
      p.z + dz * scale * dt * speed,
      0.7,
    ),
  );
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
      const route = waypoint(p.x, p.z, q.x, q.z, 0.7);
      const v = direction(route.x - p.x, route.z - p.z);
      const direct = direction(q.x - p.x, q.z - p.z);
      const visible = wallDistance(p.x, p.z, direct.x, direct.z, 0.43) >= d;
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
      const route = waypoint(p.x, p.z, b.x, b.z, 0.7);
      const v = direction(route.x - p.x, route.z - p.z);
      dx = v.x;
      dz = v.z;
    } else {
      dx = Math.sin(g.time * 0.6 + p.id) * 0.55;
      dz = Math.cos(g.time * 0.5 + p.id) * 0.55;
    }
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
    3.1 + (p.id % 3) * 0.15 + (clamp(g.round, 1, 3) - 1) * 0.15,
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
  // Enter on an avenue, never on a building footprint.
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

function cars(g: Game, dt: number) {
  for (let i = 0; i < g.cars.length; i++) {
    const c = g.cars[i];
    if (c.warning > 0) {
      c.warning = Math.max(0, c.warning - dt);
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
    const route = waypoint(c.x, c.z, p.x, p.z, 1.25);
    const v = direction(route.x - c.x, route.z - c.z);
    // Steering tightens with time; actual contact, never a timer, eliminates players.
    const delta = Math.atan2(c.dx * v.z - c.dz * v.x, c.dx * v.x + c.dz * v.z);
    const turn = clamp(
      delta,
      -dt * (g.time > 52 ? 6 : 1.8),
      dt * (g.time > 52 ? 6 : 1.8),
    );
    const forward = {
      x: c.dx * Math.cos(turn) - c.dz * Math.sin(turn),
      z: c.dx * Math.sin(turn) + c.dz * Math.cos(turn),
    };
    c.dx = forward.x;
    c.dz = forward.z;
    const level = clamp(g.round, 1, 3) - 1;
    const speed =
      (1.8 +
        level * 0.2 +
        Math.min(
          8.4,
          Math.max(0, g.time - (16 - level * 3)) * (0.2 + level * 0.025),
        )) *
      Math.min(1, Math.max(0.2, distance(c, route) / 3)) *
      Math.max(0.2, c.dx * v.x + c.dz * v.z);
    const safeHeading =
      wallDistance(c.x, c.z, c.dx, c.dz, 1.25) > speed * dt + 0.08;
    const travel = safeHeading ? { x: c.dx, z: c.dz } : v;
    Object.assign(
      c,
      slide(
        c.x,
        c.z,
        c.x + travel.x * speed * dt,
        c.z + travel.z * speed * dt,
        1.25,
      ),
    );
    contain(c, 1.25, g.radius + 8, dt);
    for (const q of g.players)
      if (q.alive && distance(c, q) < 1.23 && sight(c, q, 0.05)) {
        const shield = q.shield;
        hit(g, q, null, "Caught by a chasing car");
        if (shield) {
          c.warning = 1.3;
          const away = direction(c.x - q.x, c.z - q.z);
          Object.assign(
            c,
            slide(c.x, c.z, c.x + away.x * 2, c.z + away.z * 2, 1.25),
          );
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
      Object.assign(b, slide(p.x, p.z, b.x, b.z, 0.43));
      const radial = Math.hypot(b.x, b.z);
      if (radial > g.radius - 0.43) {
        b.x *= (g.radius - 0.43) / radial;
        b.z *= (g.radius - 0.43) / radial;
      }
      Object.assign(b, slide(p.x, p.z, b.x, b.z, 0.43));
      continue;
    }
    const speed = Math.hypot(b.vx, b.vz);
    const travel = speed * dt;
    const wall =
      speed > 0.001
        ? wallDistance(b.x, b.z, b.vx / speed, b.vz / speed, 0.43)
        : Infinity;
    if (wall <= travel) {
      const length = Math.max(0, wall - 0.01);
      b.x += (b.vx / speed) * length;
      b.z += (b.vz / speed) * length;
      const testX = slide(b.x, b.z, b.x + b.vx * dt, b.z, 0.43);
      const testZ = slide(b.x, b.z, b.x, b.z + b.vz * dt, 0.43);
      if (Math.abs(testX.x - b.x) < Math.abs(b.vx * dt) * 0.5) b.vx *= -0.45;
      if (Math.abs(testZ.z - b.z) < Math.abs(b.vz * dt) * 0.5) b.vz *= -0.45;
      b.hot = false;
    } else {
      b.x += b.vx * dt;
      b.z += b.vz * dt;
    }
    Object.assign(b, settle(b.x, b.z, 0.43));
    const drag = Math.exp(-dt * (b.hot ? 0.48 : 3.8));
    b.vx *= drag;
    b.vz *= drag;
    const edge = g.radius - 0.43;
    const radial = Math.hypot(b.x, b.z);
    if (radial > edge) {
      const nx = b.x / radial,
        nz = b.z / radial;
      Object.assign(b, slide(b.x, b.z, nx * edge, nz * edge, 0.43));
      const outward = b.vx * nx + b.vz * nz;
      if (outward > 0) {
        b.vx -= 1.5 * outward * nx;
        b.vz -= 1.5 * outward * nz;
      }
      b.hot = false;
    }
    if (!b.hot) contain(b, 0.43, g.radius - 0.43, dt);
    if (s.ages[index] > (b.giant ? 3 : 1.6) || Math.hypot(b.vx, b.vz) < 5)
      b.hot = false;
    if (!b.hot) b.giant = false;
    for (const p of g.players) {
      if (!p.alive) continue;
      const d = distance(b, p);
      if (
        b.hot &&
        b.owner !== p.id &&
        d < (b.giant ? 1.5 : 0.99) &&
        sight(b, p, 0.05)
      ) {
        const shield = p.shield;
        hit(
          g,
          p,
          b.owner,
          b.giant ? "Hit by a giant thunderball" : "Hit by a kicked ball",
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
        Math.hypot(b.vx, b.vz) < 5 &&
        sight(p, b, 0.05)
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
  const shrink = clamp((g.time - 5) / 31, 0, 1);
  g.radius = 40 - 33 * (shrink * shrink * (3 - 2 * shrink));
  const s = state(g);
  for (const p of g.players) {
    p.speed = Math.max(0, p.speed - dt);
    p.freeze = Math.max(0, p.freeze - dt);
    s.immunity[p.id] = Math.max(0, s.immunity[p.id] - dt);
    if (!p.alive) continue;
    if (p.id > 0) {
      bot(g, p, dt);
      continue;
    }
    const steer = clamp(Number.isFinite(input.x) ? input.x : 0, -1, 1);
    const throttle = -clamp(Number.isFinite(input.z) ? input.z : 0, -1, 1);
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
          const route = waypoint(p.x, p.z, b.x, b.z, 0.7);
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
    move(p, forward.x * drive, forward.z * drive, dt, p.speed > 0 ? 10 : 6.8);
    // Backing up keeps the body, camera and next kick facing forwards.
    p.dx = forward.x;
    p.dz = forward.z;
    if (input.kick) kick(g, p, aim(g));
  }
  for (const p of g.players) if (p.alive) contain(p, 0.7, g.radius - 0.85, dt);
  for (const item of g.pickups) contain(item, 0.7, g.radius - 2, dt);
  balls(g, dt);
  if (g.winner !== null) return;
  cars(g, dt);
  if (g.winner !== null) return;
  for (let i = g.pickups.length - 1; i >= 0; i--) {
    const item = g.pickups[i];
    for (const p of g.players)
      if (p.alive && distance(p, item) < 1.1) {
        if (item.kind === "gift") {
          p.energy += 2;
          emit(g, "pickup", p, "+2 energy!");
        } else {
          p.freeze = 1.1;
          emit(g, "trap", p, "Sticky trap!");
        }
        g.pickups.splice(i, 1);
        break;
      }
  }
  if (g.time >= s.nextCar && g.cars.length < 7) {
    spawnCar(g);
    s.nextCar += 9;
  }
  if (g.time >= s.nextGift) {
    if (g.pickups.length < 6)
      g.pickups.push({
        x: (random(g) * 2 - 1) * (g.radius - 3) * 0.65,
        z: (random(g) * 2 - 1) * (g.radius - 3) * 0.65,
        kind: random(g) > 0.22 ? "gift" : "trap",
      });
    for (const item of g.pickups)
      Object.assign(item, settle(item.x, item.z, 0.7, g.radius - 2));
    s.nextGift += 8;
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
