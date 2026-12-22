import * as T from "three";
import { framing } from "../src/framing.ts";
import { ground } from "../src/field.ts";
import { settle } from "../src/navigation.ts";
import test from "node:test";
import assert from "node:assert/strict";
import {
  createGame,
  step,
  usePower,
  aim,
  kickRange,
  powers,
  powerBlock,
  inGoal,
  GOAL_RADIUS,
  goalAt,
  LASER_RADIUS,
} from "../src/game.ts";
import { cities, teams } from "../src/cities.ts";
import type { Game, Input } from "../src/game.ts";
const idle: Input = { x: 0, z: 0, kick: false, chase: false };
function advance(g: Game, seconds: number, input = idle) {
  for (let i = 0; i < Math.ceil(seconds * 60) && g.winner === null; i++)
    step(g, input, 1 / 60);
}
function clearBalls(g: Game) {
  g.balls.forEach((b, i) =>
    Object.assign(b, {
      x: -30,
      z: -20,
      vx: 0,
      vz: 0,
      holder: null,
      owner: null,
      hot: false,
    }),
  );
  g.players.forEach((p) => (p.ball = null));
}
function duel(): Game {
  const g = createGame();
  for (let i = 2; i < g.players.length; i++) {
    g.players[i].alive = false;
    g.players[i].ball = null;
    g.balls[i].holder = null;
    g.balls[i].x = -30;
    g.balls[i].z = -20;
  }
  Object.assign(g.players[0], { x: 0, z: 7 });
  Object.assign(g.players[1], { x: 0, z: 0, freeze: 100 });
  return g;
}
test("massive opening keeps rivals away and gives a safe gift ahead", () => {
  const g = createGame(1, undefined, 1),
    p = g.players[0];
  assert.equal(g.radius, 106);
  assert.ok(g.goal!.z < p.z);
  assert.ok(Math.hypot(g.goal!.x - p.x, g.goal!.z - p.z) < 90);
  assert.ok(
    g.players
      .slice(1)
      .every((q) => Math.hypot(q.x - g.goal!.x, q.z - g.goal!.z) > 30),
  );
  assert.deepEqual([p.x, p.z, p.dx, p.dz], [0, 66, 0, -1]);
  assert.equal(p.team, 1);
  assert.equal(p.name, teams[1].name);
  assert.equal(p.color, teams[1].color);
  assert.equal(new Set(g.players.map((p) => p.team)).size, 16);
  assert.ok(
    g.players.slice(1).every((q) => Math.hypot(q.x - p.x, q.z - p.z) > 40),
  );
  assert.ok(
    g.pickups.some((q) => q.kind === "gift" && q.x === 1.4 && q.z === 58),
  );
  assert.ok(g.pickups.length > 20);
  for (const q of g.players) assert.equal(g.balls[q.id].holder, q.id);
  g.players.slice(1).forEach((q) => (q.freeze = 100));
  step(g, { ...idle, kick: true }, 0.01);
  advance(g, 2);
  assert.equal(g.players.filter((q) => q.alive).length, 16);
  assert.equal(g.players[0].score, 0);
});
test("cup route samples three distinct valid city indices and stays fixed for three rounds", () => {
  const routes = new Set<string>();
  for (let n = 0; n < 20; n++) {
    const g = createGame();
    routes.add(g.route.join(","));
    assert.equal(g.route.length, 3);
    assert.equal(new Set(g.route).size, 3);
    assert.ok(
      g.route.every(
        (id) => Number.isInteger(id) && id >= 0 && id < cities.length,
      ),
    );
    const next = createGame(2, g);
    assert.deepEqual(next.route, g.route);
    assert.notEqual(next.route, g.route);
    assert.deepEqual(createGame(3, next).route, g.route);
  }
  assert.ok(routes.size > 1);
});
test("new rounds carry scores and reset energy, while a replay resets the cup", () => {
  const previous = createGame();
  Object.assign(previous.players[0], { score: 3, energy: 8, shield: true });
  const g = createGame(2, previous);
  assert.equal(g.players[0].score, 3);
  assert.equal(g.players[0].energy, 0);
  assert.equal(g.players[0].shield, false);
  assert.equal(g.radius, 106);
  assert.equal(g.yaw, 0);
  const replay = createGame(1, previous);
  assert.equal(replay.players[0].score, 0);
  assert.equal(replay.players[0].energy, 0);
});
test("up moves forward; turning follows yaw; reversing preserves forward facing and aim", () => {
  const g = createGame();
  step(g, { ...idle, z: -1 }, 0.1);
  assert.ok(g.players[0].z < 66);
  assert.equal(g.players[0].x, 0);
  step(g, { ...idle, x: 1, z: -1 }, 0.25);
  assert.ok(g.yaw > 0 && g.yaw < 0.46);
  assert.ok(g.players[0].x > 0);
  clearBalls(g);
  g.players.slice(1).forEach((p) => (p.freeze = 100));
  g.players.slice(1).forEach((p) => {
    p.x = -30;
    p.z = 30;
  });
  const p = g.players[0],
    before = { x: p.x, z: p.z },
    yaw = g.yaw;
  step(g, { ...idle, z: 1 }, 0.1);
  assert.ok(Math.abs(g.yaw - yaw) < 1e-9);
  assert.ok(p.x < before.x);
  assert.ok(p.z > before.z);
  assert.ok(Math.abs(p.dx - Math.sin(yaw)) < 1e-9);
  assert.ok(Math.abs(p.dz + Math.cos(yaw)) < 1e-9);
  assert.ok(Math.abs(aim(g).x - Math.sin(yaw)) < 1e-9);
});
test("horizontal input turns and moves gently, and frozen input cannot turn the camera", () => {
  const g = createGame();
  step(g, { ...idle, x: -1 }, 0.2);
  assert.ok(g.yaw < 0);
  assert.ok(g.players[0].z < 66);
  const yaw = g.yaw;
  g.players[0].freeze = 2;
  step(g, { ...idle, x: 1 }, 0.2);
  assert.ok(Math.abs(g.yaw - yaw) < 1e-9);
});
test("chase smoothly turns toward and physically retrieves a free ball", () => {
  const g = createGame();
  clearBalls(g);
  Object.assign(g.balls[0], { x: 4, z: 64 });
  step(g, { ...idle, chase: true }, 1 / 60);
  assert.ok(g.yaw > 0 && g.yaw < 0.05);
  assert.equal(g.players[0].ball, null);
  advance(g, 2, { ...idle, chase: true });
  assert.equal(g.players[0].ball, 0);
});
/** A ball ahead and to the right, so a chase turns right and a thumb can pull left. */
function chaseRight() {
  const g = createGame();
  clearBalls(g);
  Object.assign(g.balls[0], { x: 5, z: 66 });
  return g;
}
test("a thumb resting on the pad does not stop or bend a chase", () => {
  const free = chaseRight();
  const resting = chaseRight();
  for (let i = 0; i < 20; i++) {
    step(free, { ...idle, chase: true }, 1 / 60);
    step(resting, { ...idle, x: -0.3, z: -0.3, chase: true }, 1 / 60);
  }
  assert.ok(free.yaw > 0);
  assert.equal(resting.yaw, free.yaw);
});
test("Chase takes over from a thumb that is already running", () => {
  const g = chaseRight();
  const run = { ...idle, x: -0.6, z: -0.8 };
  step(g, run, 1 / 60);
  const yaw = g.yaw;
  for (let i = 0; i < 20; i++) step(g, { ...run, chase: true }, 1 / 60);
  assert.ok(g.yaw > yaw);
});
test("a fresh firm push overrides chase until the button is held again", () => {
  const g = chaseRight();
  const push = { ...idle, x: -1, chase: true };
  for (let i = 0; i < 5; i++) step(g, { ...idle, chase: true }, 1 / 60);
  let yaw = g.yaw;
  for (let i = 0; i < 10; i++) {
    step(g, push, 1 / 60);
    assert.ok(g.yaw < yaw);
    yaw = g.yaw;
  }
  step(g, { ...push, chase: false }, 1 / 60);
  yaw = g.yaw;
  for (let i = 0; i < 20; i++) step(g, push, 1 / 60);
  assert.ok(g.yaw > yaw);
});
test("aim assists only within a visible forward cone", () => {
  const g = duel();
  Object.assign(g.players[1], { x: 8, z: 7 });
  assert.deepEqual(aim(g), { x: 0, z: -1 });
  Object.assign(g.players[1], { x: 2, z: 0 });
  assert.ok(aim(g).x > 0);
});
test("a physical kicked ball eliminates in one hit and awards score and energy", () => {
  const g = duel();
  step(g, { ...idle, kick: true }, 1 / 60);
  assert.equal(g.players[0].ball, null);
  assert.equal(g.balls[0].hot, true);
  assert.equal(g.players[1].alive, true);
  advance(g, 0.5);
  assert.equal(g.players[1].alive, false);
  assert.equal(g.players[1].outBy, "ball");
  assert.equal(g.winner, 0);
  assert.equal(g.players[0].score, 4);
  assert.equal(g.players[0].energy, 1);
  assert.ok(g.events.some((e) => e.player === 0 && e.text.includes("+1")));
});
test("stealing preserves score and energy for the previous owner", () => {
  for (const available of [0, 3]) {
    const g = createGame();
    clearBalls(g);
    g.pickups = [];
    Object.assign(g.players[1], {
      score: available,
      energy: available,
      freeze: 100,
    });
    Object.assign(g.balls[0], { x: 0, z: 66, owner: 1 });
    step(g, idle, 0.01);
    assert.equal(g.players[0].ball, 0);
    assert.equal(g.players[1].score, available);
    assert.equal(g.players[1].energy, available);
    advance(g, 0.2);
    assert.equal(g.players[1].energy, available);
  }
});
test("eliminated holders leave neutral recoverable balls", () => {
  const g = createGame();
  g.players[0].energy = 6;
  usePower(g, "lightning", [1]);
  assert.equal(g.players[1].ball, null);
  assert.equal(g.balls[1].holder, null);
  assert.equal(g.balls[1].owner, null);
});
test("shield absorbs one ball hit without awarding a knockout", () => {
  const g = duel();
  g.players[1].shield = true;
  step(g, { ...idle, kick: true }, 0.01);
  advance(g, 0.5);
  assert.equal(g.players[1].alive, true);
  assert.equal(g.players[1].shield, false);
  assert.equal(g.players[0].score, 0);
});
test("powers spend energy without spending score and cannot overwrite an armed shot", () => {
  const g = createGame();
  g.players[0].energy = 20;
  g.players[0].score = 3;
  assert.equal(usePower(g, "shield"), true);
  assert.equal(usePower(g, "shield"), false);
  assert.equal(usePower(g, "speed"), true);
  assert.ok(g.players[0].speed > 0);
  assert.equal(usePower(g, "triple"), true);
  assert.equal(usePower(g, "thunder"), false);
  assert.equal(g.players[0].energy, 14);
  assert.equal(g.players[0].score, 3);
  assert.deepEqual(
    powers.map((p) => p.cost),
    [4, 2, 4, 3, 1, 2, 3, 3, 4, 1, 2, 3, 4, 6, 2, 4, 3, 2, 3, 3],
  );
});
test("triple creates three shots and thunder pierces rivals", () => {
  const g = createGame();
  g.players[0].energy = 3;
  usePower(g, "triple");
  step(g, { ...idle, kick: true }, 0.01);
  assert.equal(g.balls.filter((b) => b.hot && b.owner === 0).length, 3);
  assert.equal(g.players[0].armed, null);
  const big = createGame();
  big.players[0].energy = 4;
  big.players
    .slice(1)
    .forEach((p) => Object.assign(p, { x: -30, z: 0, freeze: 100 }));
  Object.assign(big.players[1], { x: 0, z: 62 });
  Object.assign(big.players[2], { x: 0, z: 58 });
  usePower(big, "thunder");
  step(big, { ...idle, kick: true }, 0.01);
  advance(big, 0.8);
  assert.equal(big.players[1].alive, false);
  assert.equal(big.players[2].alive, false);
});
test("lightning requires valid targets and affects exactly the chosen two", () => {
  const g = createGame();
  g.players[0].energy = 6;
  for (const ids of [[], [0], [999], [1, 2, 3]])
    assert.equal(usePower(g, "lightning", ids), false);
  assert.equal(g.players[0].energy, 6);
  assert.equal(usePower(g, "lightning", [2, 6]), true);
  assert.equal(g.players[2].alive, false);
  assert.equal(g.players[6].alive, false);
  assert.equal(g.players[1].alive, true);
  assert.equal(g.players[0].score, 2);
  assert.equal(g.players[0].energy, 2);
});
test("gifts use contact and armed traps eliminate on contact", () => {
  const g = createGame();
  g.pickups = [{ x: 0, z: 66, kind: "gift" }];
  step(g, idle, 0.01);
  assert.equal(g.players[0].energy, 2);
  g.pickups = [{ x: 0, z: 66, kind: "trap" }];
  step(g, idle, 0.01);
  assert.equal(g.players[0].alive, false);
  assert.equal(g.players[0].outBy, "trap");
  assert.match(g.cause, /car trap/);
});
test("radius waits twenty seconds and reaches seven at 95s; live objects remain inside", () => {
  const g = createGame();
  clearBalls(g);
  g.players.forEach((p) => (p.freeze = 100));
  // Disable shelters and moving hazards to observe the full boundary schedule.
  g.goal = null;
  g.players.forEach((p) => (p.armor = 200));
  for (let i = 0; i < 7; i++)
    g.cars.push({ x: 0, z: 0, dx: 1, dz: 0, target: 1, warning: 200 });
  advance(g, 20);
  assert.ok(Math.abs(g.radius - 106) < 1e-6);
  advance(g, 37.5);
  assert.ok(Math.abs(g.radius - 56.5) < 0.05);
  advance(g, 38);
  assert.equal(g.radius, 7);
  for (const p of g.players.filter((p) => p.alive))
    assert.ok(Math.hypot(p.x, p.z) <= g.radius - 0.84);
  for (const b of g.balls) assert.ok(Math.hypot(b.x, b.z) <= g.radius);
  for (const p of g.pickups) assert.ok(Math.hypot(p.x, p.z) <= g.radius - 1.99);
});
test("balls bounce inward against the circular edge and cool for recovery", () => {
  const g = createGame();
  clearBalls(g);
  Object.assign(g.balls[0], { x: 105.5, z: 0, vx: 20, hot: true, owner: 0 });
  step(g, idle, 0.1);
  assert.ok(Math.hypot(g.balls[0].x, g.balls[0].z) <= 105.57);
  assert.equal(g.balls[0].hot, false);
  assert.ok(g.balls[0].vx < 0);
});
test("cars warn early, enter from outside the field, then physically pursue", () => {
  const g = createGame();
  advance(g, 14.1);
  assert.equal(g.cars.length, 1);
  assert.ok(g.cars[0].warning > 2);
  assert.ok(Math.hypot(g.cars[0].x, g.cars[0].z) > g.radius);
  const d = duel();
  d.time = 30;
  d.cars = [{ x: -3, z: 0, dx: -1, dz: 0, warning: 0, target: 1 }];
  advance(d, 2.4);
  assert.ok(Math.abs(d.cars[0].dz) > 0.3);
  advance(d, 10);
  assert.equal(d.players[1].alive, false);
  assert.equal(d.winner, 0);
});
test("completed rounds stop and invalid dt cannot jump a round", () => {
  const g = duel();
  g.players[0].energy = 6;
  usePower(g, "lightning", [1]);
  const score = g.players[0].score;
  advance(g, 10);
  assert.equal(g.time, 0);
  assert.equal(g.players[0].score, score);
  assert.equal(usePower(g, "speed"), false);
  const fresh = createGame();
  step(fresh, idle, NaN);
  step(fresh, idle, -1);
  assert.equal(fresh.time, 0);
  step(fresh, idle, 100);
  assert.ok(fresh.time < 0.251);
});
test("all three rounds converge physically and preserve the cup route", () => {
  const savedRandom = Math.random;
  for (let run = 0; run < 8; run++) {
    let previous: Game | undefined;
    for (let round = 1; round <= 3; round++) {
      const seed = Math.imul(run * 3 + round, 2654435761) >>> 0;
      let g: Game;
      try {
        // Only game creation reads Math.random; simulation uses its own seeded RNG.
        Math.random = () => (seed + 0.1) / 0xffffffff;
        g = createGame(round, previous);
      } finally {
        Math.random = savedRandom;
      }
      advance(g, 150);
      const context = `seed ${seed}, round ${round}, time ${g.time}`;
      assert.notEqual(g.winner, null, `${context}: stalled`);
      assert.equal(g.players.filter((p) => p.alive).length, 1, context);
      const outs = g.events.filter((event) => event.kind === "out");
      assert.equal(outs.length, 15, context);
      assert.equal(
        new Set(outs.map((event) => event.player)).size,
        15,
        context,
      );
      assert.ok(!outs.some((event) => event.player === g.winner), context);
      assert.deepEqual(
        g.events
          .filter((event) => event.kind === "win")
          .map((event) => event.player),
        [g.winner],
        context,
      );
      assert.ok(g.time > 8, context);
      assert.ok(g.radius < 106, context);
      assert.ok(g.players[g.winner!].score >= 3, context);
      if (previous) assert.deepEqual(g.route, previous.route, context);
      previous = g;
    }
  }
});

test("unaffordable powers do not consume anything and lightning respects shield immunity", () => {
  const fresh = createGame();
  for (const power of powers)
    assert.equal(usePower(fresh, power.id, [1]), false);
  assert.equal(fresh.players[0].energy, 0);
  const g = duel();
  g.players[0].energy = 18;
  g.players[1].shield = true;
  assert.equal(usePower(g, "lightning", [1]), true);
  assert.equal(g.players[1].alive, true);
  assert.equal(g.players[1].shield, false);
  assert.equal(usePower(g, "lightning", [1]), true);
  assert.equal(g.players[1].alive, true);
  advance(g, 1.3);
  assert.equal(usePower(g, "lightning", [1]), true);
  assert.equal(g.winner, 0);
  assert.equal(g.players[0].score, 4);
  assert.equal(g.players[0].energy, 1);
});
test("cars eliminate the user on contact and record a useful cause", () => {
  const g = duel();
  g.cars = [{ x: -2, z: 7, dx: 1, dz: 0, warning: 0.3, target: 0 }];
  advance(g, 0.2);
  assert.equal(g.players[0].alive, true);
  assert.ok(g.cars[0].x < -2, "amber rolls back from the runner it touches");
  advance(g, 4);
  assert.equal(g.players[0].alive, false);
  assert.equal(g.players[0].outBy, "car");
  assert.match(g.cause, /car/);
  assert.equal(g.winner, 1);
  assert.equal(g.players[1].score, 3);
});
test("a missed shot cools in the open field for physical recovery", () => {
  const g = createGame();
  g.players
    .slice(1)
    .forEach((p) => Object.assign(p, { x: -30, z: 0, freeze: 100 }));
  step(g, { ...idle, kick: true }, 0.01);
  assert.equal(g.balls[0].hot, true);
  advance(g, 1.8);
  assert.equal(g.balls[0].hot, false);
  assert.equal(g.balls[0].holder, null);
});

test("recall, magnet, ice, ghost and pulse have real effects and shared blocking reasons", () => {
  const g = createGame();
  const p = g.players[0];
  p.energy = 100;
  assert.match(powerBlock(g, "recall"), /have a ball/);
  step(g, { ...idle, kick: true }, 0.01);
  assert.equal(powerBlock(g, "recall"), "");
  assert.equal(usePower(g, "recall"), true);
  assert.equal(g.balls[p.ball!].holder, 0);
  assert.equal(usePower(g, "magnet"), true);
  assert.match(powerBlock(g, "magnet"), /active/);
  g.pickups = [{ x: 0, z: 58, kind: "gift" }];
  const energy = p.energy;
  step(g, idle, 0.01);
  assert.equal(p.energy, energy + 2);
  assert.equal(usePower(g, "ice"), true);
  g.cars = [{ x: 0, z: 66, dx: 0, dz: -1, warning: 0, target: 0 }];
  const car = { ...g.cars[0] };
  advance(g, 1);
  assert.equal(p.alive, true);
  assert.deepEqual(g.cars[0], car);
  g.ice = 0;
  assert.equal(usePower(g, "ghost"), true);
  advance(g, 2.1);
  assert.equal(p.alive, true);
  assert.ok(p.ghost > 7);
  assert.match(powerBlock(g, "pulse"), /No rivals/);
  Object.assign(g.players[1], { x: 0, z: 46 });
  assert.equal(usePower(g, "pulse"), true);
  assert.equal(g.players[1].freeze, 4);
  assert.equal(g.players[2].freeze, 0);
});
test("a nearby approaching car remains harmless through its local warning", () => {
  const g = duel();
  g.cars = [{ x: 0, z: 7, dx: 0, dz: -1, target: 0, warning: 0 }];
  step(g, idle, 0.01);
  assert.ok(g.cars[0].warning > 1.7);
  assert.equal(g.players[0].alive, true);
  advance(g, 1.6);
  assert.equal(g.players[0].alive, true);
  advance(g, 3);
  assert.equal(g.players[0].alive, false);
  assert.ok(
    g.events.some(
      (e) => e.kind === "out" && e.source === -1 && e.text.includes("car"),
    ),
  );
});
test("team rosters persist independently of host cities and spectating does not alter play", () => {
  const original = Math.random;
  const make = () => {
    try {
      Math.random = () => 0.3721;
      return createGame(1, undefined, 19);
    } finally {
      Math.random = original;
    }
  };
  const a = make(),
    b = make();
  b.watch = 5;
  advance(a, 10);
  advance(b, 10);
  assert.deepEqual(a.players, b.players);
  assert.deepEqual(a.balls, b.balls);
  const next = createGame(2, a);
  assert.deepEqual(
    next.players.map((p) => p.team),
    a.players.map((p) => p.team),
  );
  assert.equal(next.watch, 0);
  assert.equal(next.ice, 0);
});

test("an idle player gets time to learn and forward movement must approach rivals", () => {
  for (let seed = 1; seed <= 8; seed++) {
    const original = Math.random;
    let g: Game;
    try {
      Math.random = () => seed / 10;
      g = createGame();
    } finally {
      Math.random = original;
    }
    assert.ok(g.players.slice(1).every((p) => p.x !== 0));
    advance(g, 6);
    assert.equal(g.players[0].alive, true);
    assert.equal(g.cars.length, 0);
    assert.equal(g.radius, 106);
  }
});

function quietGoal() {
  const g = createGame();
  clearBalls(g);
  g.players.forEach((p) => (p.freeze = 200));
  g.cars = Array.from({ length: 7 }, () => ({
    x: 0,
    z: 0,
    dx: 1,
    dz: 0,
    target: 1,
    warning: 200,
  }));
  return g;
}
test("open ground projection permits movement across former buildings", () => {
  assert.deepEqual(settle(11, 11, 0.7), { x: 11, z: 11 });
  const g = quietGoal();
  Object.assign(g.players[0], { x: 0, z: 11, freeze: 0 });
  g.yaw = Math.PI / 2;
  advance(g, 4, { ...idle, z: -1 });
  assert.ok(g.players[0].x > 22);
  assert.ok(Math.abs(g.players[0].z - 11) < 0.01);
});
test("primary shelter protects on entry, counts a shared 11 seconds, then moves to the other edge", () => {
  const g = quietGoal(),
    p = g.players[0],
    old = { ...g.goal! };
  assert.equal(g.goal!.remaining, 0);
  assert.equal(GOAL_RADIUS, 5);
  Object.assign(p, { x: old.x, z: old.z });
  assert.equal(inGoal(g, p), true);
  p.energy = 30;
  // The protection is already effective before the first simulation tick.
  Object.assign(g.players[1], { x: old.x + 1, z: old.z });
  assert.equal(usePower(g, "lightning", [1]), false);
  step(g, idle, 1 / 90);
  assert.equal(g.goal!.remaining, 11);
  advance(g, 5);
  assert.ok(Math.abs(g.goal!.remaining - 6) < 0.001);
  const before = g.goal!.remaining;
  Object.assign(g.players[2], { x: old.x, z: old.z });
  step(g, idle, 1 / 90);
  assert.ok(g.goal!.remaining < before);
  advance(g, 5.95);
  assert.equal(g.goal!.x, old.x);
  advance(g, 0.06);
  assert.ok(g.goal!.x * old.x + g.goal!.z * old.z < 0);
  assert.equal(g.goal!.remaining, 0);
  assert.equal(inGoal(g, p), false);
});
test("shelter blocks kicks, balls, lightning, car traps and car contact", () => {
  const g = quietGoal(),
    p = g.players[0];
  Object.assign(p, {
    x: g.goal!.x,
    z: g.goal!.z,
    freeze: 0,
    energy: 30,
    ball: 0,
    shield: true,
  });
  Object.assign(g.balls[0], { holder: 0, owner: 0 });
  step(g, { ...idle, kick: true }, 0.1);
  assert.equal(p.ball, 0);
  // Lightning can be used from outside, but cannot target a protected rival.
  Object.assign(g.players[1], { x: g.goal!.x + 1, z: g.goal!.z });
  p.x = 0;
  p.z = 0;
  assert.equal(usePower(g, "lightning", [1]), false);
  Object.assign(p, { x: g.goal!.x, z: g.goal!.z });
  g.cars[0] = { x: p.x, z: p.z, dx: 0, dz: -1, target: 0, warning: 0 };
  g.pickups = [{ x: p.x, z: p.z, kind: "trap", arm: 0 }];
  Object.assign(g.balls[1], {
    x: p.x,
    z: p.z,
    vx: 0,
    vz: 6,
    hot: true,
    owner: 1,
    holder: null,
  });
  advance(g, 2.2);
  assert.equal(p.alive, true);
  assert.equal(p.shield, true);
  assert.equal(p.freeze, 0);
});
test("auto running stops in the goal while manual steering and manual running can leave", () => {
  const g = quietGoal(),
    p = g.players[0];
  Object.assign(p, { x: g.goal!.x, z: g.goal!.z, freeze: 0 });
  const old = { x: p.x, z: p.z };
  advance(g, 1, { ...idle, auto: true, z: -1 });
  assert.deepEqual({ x: p.x, z: p.z }, old);
  advance(g, 0.5, { ...idle, auto: true, x: 0.6, z: -1 });
  assert.ok(Math.hypot(p.x - old.x, p.z - old.z) > 2);
  advance(g, 1, { ...idle, z: -1 });
  assert.equal(inGoal(g, p), false);
});
test("occupied goal holds position and the ring; the small endgame retires shelter", () => {
  const g = quietGoal(),
    p = g.players[0];
  Object.assign(p, { x: g.goal!.x, z: g.goal!.z });
  step(g, idle, 0.01);
  const goal = { ...g.goal! };
  g.time = 80;
  advance(g, 3);
  assert.equal(g.goal!.x, goal.x);
  assert.equal(g.goal!.z, goal.z);
  assert.ok(Math.hypot(p.x, p.z) + GOAL_RADIUS < g.radius);
  advance(g, 8.1);
  advance(g, 30);
  assert.equal(g.goal, null);
});
test("cars launch traps that fly, blink harmlessly after landing and expire", () => {
  const g = quietGoal();
  assert.ok(g.pickups.every((p) => p.kind === "gift"));
  g.cars = [{ x: -20, z: 0, dx: 1, dz: 0, warning: 0, target: 1 }];
  Object.assign(g.players[1], { x: 20, z: 0 });
  advance(g, 3.2);
  assert.ok(g.shots.some((s) => s.kind === "trap" && s.y > 0));
  assert.ok(!g.pickups.some((p) => p.kind === "trap"));
  advance(g, 1);
  const trap = g.pickups.find((p) => p.kind === "trap");
  assert.ok(trap);
  assert.ok(trap.arm! > 1);
  assert.ok(trap.life! > 15);
  const p = g.players[0];
  Object.assign(p, { x: trap.x, z: trap.z });
  step(g, idle, 0.1);
  assert.equal(p.alive, true);
  advance(g, 1.4);
  assert.equal(p.alive, false);
  const fresh = quietGoal();
  fresh.pickups = [{ x: 0, z: 0, kind: "trap", arm: 1, life: 0.2 }];
  advance(fresh, 0.3);
  assert.equal(fresh.pickups.length, 0);
});
test("warning and frozen cars never drop traps, and drops avoid players and shelter", () => {
  const g = quietGoal();
  g.pickups = [];
  advance(g, 5);
  assert.equal(g.pickups.filter((p) => p.kind === "trap").length, 0);
  g.cars = [{ x: -20, z: 0, dx: 1, dz: 0, warning: 0, target: 1 }];
  g.ice = 7;
  advance(g, 5);
  assert.equal(g.pickups.filter((p) => p.kind === "trap").length, 0);
});

test("the opening gift is beside the aim line but collected by a forward runner", () => {
  const g = quietGoal();
  const p = g.players[0];
  p.freeze = 0;
  g.pickups = [{ x: 1.4, z: 58, kind: "gift" }];
  advance(g, 1.5, { ...idle, z: -1 });
  assert.equal(p.x, 0);
  assert.equal(p.energy, 2);
  assert.equal(g.pickups.length, 0);
});

test("pulse and lightning readiness ignore protected rivals and cannot attack from shelter", () => {
  const g = quietGoal(),
    p = g.players[0];
  p.energy = 100;
  g.players.slice(2).forEach((q) => (q.alive = false));
  const q = g.players[1];
  Object.assign(q, { x: g.goal!.x, z: g.goal!.z });
  Object.assign(p, { x: q.x - 15, z: q.z });
  assert.match(powerBlock(g, "pulse"), /No rivals/);
  assert.match(powerBlock(g, "lightning"), /No exposed/);
  assert.equal(usePower(g, "pulse"), false);
  assert.equal(usePower(g, "lightning", [1]), false);
  Object.assign(p, { x: q.x, z: q.z });
  assert.match(powerBlock(g, "pulse"), /Leave the goal/);
  assert.match(powerBlock(g, "lightning"), /Leave the goal/);
  Object.assign(p, { x: 0, z: 0 });
  Object.assign(q, { x: 0, z: 10 });
  assert.equal(powerBlock(g, "pulse"), "");
  assert.equal(powerBlock(g, "lightning"), "");
});
test("ring catches up smoothly after safe-goal expiry without yanking players", () => {
  const g = quietGoal(),
    p = g.players[0];
  Object.assign(p, { x: g.goal!.x, z: g.goal!.z });
  step(g, idle, 1 / 60);
  g.time = 45;
  let previousRadius = g.radius,
    previous = { x: p.x, z: p.z };
  for (let n = 0; n < 18 * 60; n++) {
    step(g, idle, 1 / 60);
    assert.ok(previousRadius - g.radius <= 4 / 60 + 1e-7);
    assert.ok(Math.hypot(p.x - previous.x, p.z - previous.z) < 0.1);
    previousRadius = g.radius;
    previous = { x: p.x, z: p.z };
  }
  assert.ok(g.radius < 95);
  advance(g, 60);
  assert.equal(g.radius, 7);
  assert.equal(g.goal, null);
});

test("normal rounds show several launched traps by 45 seconds", () => {
  for (let seed = 1; seed <= 12; seed++) {
    const saved = Math.random;
    let g: Game;
    try {
      Math.random = () =>
        ((Math.imul(seed, 2654435761) >>> 0) + 0.1) / 0xffffffff;
      g = createGame(((seed - 1) % 3) + 1);
    } finally {
      Math.random = saved;
    }
    let firstTrap: number | null = null;
    const drops = new Set();
    for (let n = 0; n < 45 * 60 && g.winner === null; n++) {
      step(g, idle, 1 / 60);
      for (const item of g.pickups)
        if (item.kind === "trap") {
          drops.add(item);
          firstTrap ??= g.time;
        }
    }
    assert.ok(
      firstTrap !== null && firstTrap < 36,
      `seed ${seed}: first trap ${firstTrap}`,
    );
    assert.ok(drops.size >= 3, `seed ${seed}: only ${drops.size} traps by45s`);
    assert.ok(g.time >= 35, `seed ${seed}: round ended too early at ${g.time}`);
  }
});

test("aim guide ends where regular and giant shots cool on an open pitch", () => {
  for (const giant of [false, true]) {
    const g = createGame();
    g.players
      .slice(1)
      .forEach((p) => Object.assign(p, { x: -30, z: 0, freeze: 100 }));
    g.players[0].armed = giant ? "thunder" : null;
    const start = g.players[0].z;
    step(g, { ...idle, kick: true }, 1 / 60);
    for (let i = 0; i < 200 && g.balls[0].hot; i++) step(g, idle, 1 / 60);
    assert.ok(!g.balls[0].hot);
    assert.ok(Math.abs(start - g.balls[0].z - kickRange(giant)) < 0.2);
  }
});

test("three safe goals use independent timers and protect each shelter", () => {
  const g = quietGoal();
  assert.equal(g.goals.length, 3);
  for (const goal of g.goals) {
    const p = g.players[0];
    Object.assign(p, { x: goal.x, z: goal.z, energy: 50, armor: 0 });
    assert.equal(goalAt(g, p), goal);
    assert.equal(inGoal(g, p), true);
    assert.equal(usePower(g, "pulse"), false);
    g.pickups.push({ x: p.x, z: p.z, kind: "trap", arm: 0 });
    g.shots.push({
      x: p.x,
      z: p.z,
      y: 15,
      tx: p.x,
      tz: p.z,
      kind: "laser",
      remaining: 0.3,
      duration: 3.2,
    });
    step(g, idle, 0.01);
    assert.ok(p.alive);
    assert.ok(goal.remaining > 10.9);
  }
  assert.ok(g.goals[0].remaining < g.goals[2].remaining);
  assert.equal(g.goal, g.goals[0]);
});

test("extra goals taper in the endgame after honoring an active timer", () => {
  const g = quietGoal();
  const secondary = g.goals[1];
  Object.assign(g.players[0], { x: secondary.x, z: secondary.z });
  step(g, idle, 0.01);
  g.time = 65;
  advance(g, 1);
  assert.ok(g.goals.includes(secondary));
  assert.equal(g.goals.length, 2);
  advance(g, 11);
  assert.equal(g.goals.length, 1);
  g.time = 81;
  step(g, idle, 0.01);
  assert.equal(g.goal, null);
  assert.deepEqual(g.goals, []);
});

test("Trap Sweep clears both landed and inbound traps while preserving laser warnings and gifts", () => {
  const g = quietGoal();
  const p = g.players[0];
  p.energy = 10;
  assert.match(powerBlock({ ...g, pickups: [] }, "clear"), /No traps/);
  g.pickups = [
    { x: 0, z: 0, kind: "trap" },
    { x: 2, z: 2, kind: "gift" },
  ];
  g.shots = [
    { x: 0, z: 0, y: 5, tx: 4, tz: 4, kind: "trap", remaining: 1, duration: 2 },
    {
      x: 0,
      z: 0,
      y: 15,
      tx: 30,
      tz: 30,
      kind: "laser",
      remaining: 2,
      duration: 3.2,
    },
  ];
  assert.ok(usePower(g, "clear"));
  assert.equal(p.energy, 8);
  assert.deepEqual(
    g.pickups.map((item) => item.kind),
    ["gift"],
  );
  assert.deepEqual(
    g.shots.map((shot) => shot.kind),
    ["laser"],
  );
});

test("Force Field protects from traps, balls, car contact, lightning and lasers for eight seconds", () => {
  const g = quietGoal();
  const p = g.players[0];
  p.energy = 20;
  assert.ok(usePower(g, "armor"));
  assert.equal(p.armor, 8);
  assert.match(powerBlock(g, "armor"), /active/);
  p.shield = true;
  g.pickups = [{ x: p.x, z: p.z, kind: "trap" }];
  g.shots = [
    {
      x: p.x,
      z: p.z,
      y: 15,
      tx: p.x,
      tz: p.z,
      kind: "laser",
      remaining: 0.4,
      duration: 3.2,
    },
  ];
  Object.assign(g.balls[1], {
    x: p.x,
    z: p.z,
    vx: 0,
    vz: 7,
    hot: true,
    owner: 1,
    holder: null,
  });
  g.cars[0] = { x: p.x, z: p.z, dx: 0, dz: -1, target: 0, warning: 0 };
  advance(g, 2.2);
  assert.ok(p.alive);
  assert.ok(p.shield);
  assert.ok(!p.lifted);
  assert.equal(p.outBy, undefined);
  assert.ok(p.armor > 5.7);
  g.cars = [];
  advance(g, 5.9);
  assert.equal(p.armor, 0);
  p.shield = false;
  g.pickups = [{ x: p.x, z: p.z, kind: "trap" }];
  step(g, idle, 0.01);
  assert.equal(p.alive, false);
  const q = duel();
  q.players[0].energy = 6;
  q.players[1].armor = 8;
  assert.ok(usePower(q, "lightning", [1]));
  assert.ok(q.players[1].alive);
  assert.equal(q.players[0].score, 0);
});

test("Safe Warp chooses the nearest unused shelter and starts its shared timer", () => {
  const g = quietGoal();
  const p = g.players[0];
  p.energy = 20;
  const nearest = g.goals
    .slice()
    .sort(
      (a, b) =>
        Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z),
    )[0];
  assert.ok(usePower(g, "warp"));
  assert.equal(goalAt(g, p), nearest);
  assert.equal(nearest.remaining, 11);
  assert.equal(p.energy, 17);
  for (const goal of g.goals) goal.remaining = 5;
  assert.equal(usePower(g, "warp"), false);
  assert.match(powerBlock(g, "warp"), /No fresh/);
});

test("Gift Rush requires a real trip, recharge and movement, and cannot combine with magnet", () => {
  // This seed tries to replenish an ordinary gift inside the second rush gift.
  const saved = Math.random;
  let g: Game;
  try {
    Math.random = () => 45 / 2500;
    g = quietGoal();
  } finally {
    Math.random = saved;
  }
  const p = g.players[0];
  p.energy = 20;
  g.pickups = [];
  assert.ok(usePower(g, "refill"));
  assert.equal(p.energy, 18);
  assert.equal(g.pickups.length, 2);
  assert.ok(
    g.pickups.every((item) => Math.hypot(item.x - p.x, item.z - p.z) >= 16),
  );
  assert.match(powerBlock(g, "refill"), /recharging/);
  assert.equal(usePower(g, "magnet"), false);
  advance(g, 18.1);
  assert.equal(p.energy, 18);
  assert.match(powerBlock(g, "refill"), /Move 14m/);
  const gifts = g.pickups.filter(
    (item) => item.kind === "gift" && item.life !== undefined,
  );
  assert.equal(gifts.length, 2);
  for (const gift of gifts) {
    Object.assign(p, { x: gift.x, z: gift.z });
    step(g, idle, 0.01);
  }
  assert.equal(p.energy, 22);
  assert.ok(usePower(g, "magnet"));
  assert.equal(usePower(g, "refill"), false);
  p.magnet = 0;
  assert.ok(usePower(g, "refill"));
  g.radius = 20;
  assert.match(powerBlock(g, "refill"), /too small/);
});

test("Slow Motion slows bots, cars, aircraft and enemy balls while the user keeps normal speed", () => {
  const make = () => {
    const saved = Math.random;
    try {
      Math.random = () => 0.3721;
      return createGame();
    } finally {
      Math.random = saved;
    }
  };
  const normal = make(),
    slow = make();
  for (const g of [normal, slow]) {
    g.players[0].energy = 20;
    g.flights.push({ x: -60, z: -50, y: 15, dx: 1, dz: 0 });
    clearBalls(g);
    Object.assign(g.balls[1], {
      x: -20,
      z: -30,
      vx: 10,
      vz: 0,
      hot: true,
      owner: 1,
    });
    g.cars.push({ x: -90, z: -20, dx: 1, dz: 0, warning: 0, target: 1 });
  }
  const start = { ...normal.players[1] };
  assert.ok(usePower(slow, "slow"));
  assert.equal(slow.slow, 7);
  advance(normal, 0.5, { ...idle, z: -1 });
  advance(slow, 0.5, { ...idle, z: -1 });
  assert.equal(normal.players[0].z, slow.players[0].z);
  assert.ok(
    Math.hypot(slow.players[1].x - start.x, slow.players[1].z - start.z) <
      Math.hypot(normal.players[1].x - start.x, normal.players[1].z - start.z),
  );
  assert.ok(slow.cars[0].x < normal.cars[0].x);
  assert.ok(slow.flights[0].x < normal.flights[0].x);
  assert.ok(slow.balls[1].x < normal.balls[1].x);
  assert.ok(Math.abs(slow.slow - 6.5) < 1e-7);
});

test("laser warns for a dodgeable interval, then beams up only players still in its fixed zone", () => {
  for (const dodge of [false, true]) {
    const g = quietGoal(),
      p = g.players[0];
    p.freeze = 0;
    g.shots = [
      {
        x: p.x + 20,
        z: p.z,
        y: 15,
        tx: p.x,
        tz: p.z,
        kind: "laser",
        remaining: 3.2,
        duration: 3.2,
      },
    ];
    advance(g, 2);
    assert.ok(p.alive);
    advance(g, 1.4, dodge ? { ...idle, z: -1 } : idle);
    assert.equal(p.alive, dodge);
    assert.equal(!!p.lifted, !dodge);
    assert.equal(p.outBy, dodge ? undefined : "plane");
    if (!dodge) assert.match(g.cause, /airplane laser/);
  }
  assert.ok(LASER_RADIUS < 4);
});

test("airplanes arrive early, launch traps, show laser warnings and leave the field", () => {
  const g = quietGoal();
  advance(g, 8.1);
  assert.equal(g.flights.length, 1);
  const plane = g.flights[0];
  assert.equal(plane.y, 11);
  advance(g, 2);
  assert.ok(plane.x > g.players[0].x - 30);
  assert.ok(g.shots.some((shot) => shot.kind === "trap"));
  const laser = g.shots.find((shot) => shot.kind === "laser");
  assert.ok(laser && laser.remaining > 2.7);
  assert.ok(
    !g.players.some(
      (p) =>
        inGoal(g, p) &&
        Math.hypot(p.x - laser.tx, p.z - laser.tz) < LASER_RADIUS,
    ),
  );
  advance(g, 8);
  assert.ok(!g.flights.includes(plane));
  assert.ok(g.pickups.some((item) => item.kind === "trap"));
});

test("the denser gifts and varied vehicles remain plentiful and do not alter spectating", () => {
  const saved = Math.random;
  const make = () => {
    try {
      Math.random = () => 0.437;
      return createGame();
    } finally {
      Math.random = saved;
    }
  };
  const a = make(),
    b = make();
  assert.ok(a.pickups.length >= 65 && a.pickups.length <= 100);
  b.watch = 5;
  const spawned = new Set<(typeof a.cars)[number]>();
  for (let n = 0; n < 36 * 60; n++) {
    step(a, idle, 1 / 60);
    step(b, idle, 1 / 60);
    for (const car of a.cars) spawned.add(car);
  }
  assert.deepEqual(a.players, b.players);
  assert.deepEqual(a.flights, b.flights);
  assert.deepEqual(a.shots, b.shots);
  assert.deepEqual(a.cars, b.cars);
  assert.deepEqual(
    [...spawned].map((car) => car.variant),
    ["sport", "truck", "van"],
  );
});

test("airplanes cross the phone view along the current facing and stay visible to a forward runner", () => {
  for (const [width, height] of [
    [932, 430],
    [844, 390],
    [568, 320],
    [960, 600],
  ]) {
    for (const yaw of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
      const g = quietGoal(),
        p = g.players[0];
      g.yaw = yaw;
      p.freeze = 0;
      g.players.forEach((p) => (p.armor = 100));
      g.time = 7.99;
      step(g, idle, 0.02);
      const plane = g.flights[0];
      assert.ok(plane);
      const forward = { x: Math.sin(yaw), z: -Math.cos(yaw) };
      assert.ok(
        Math.abs(
          (plane.x - p.x) * forward.x + (plane.z - p.z) * forward.z - 38,
        ) < 0.1,
      );
      const view = framing(width, height),
        camera = new T.PerspectiveCamera(view.fov, width / height, 0.1, 360);
      let firstVisible: number | undefined,
        afterFour = false;
      for (let tick = 0; tick < 7 * 60; tick++) {
        step(g, { ...idle, z: -1 }, 1 / 60);
        const y = ground(p.x, p.z);
        camera.position.set(
          p.x - forward.x * view.behind - forward.z * 1.65,
          y + view.eye,
          p.z - forward.z * view.behind + forward.x * 1.65,
        );
        camera.lookAt(
          p.x + forward.x * view.ahead - forward.z * 1.65,
          y + view.target,
          p.z + forward.z * view.ahead + forward.x * 1.65,
        );
        camera.updateMatrixWorld();
        const projected = new T.Vector3(plane.x, plane.y, plane.z).project(
          camera,
        );
        const visible =
          Math.abs(projected.x) < 0.96 &&
          Math.abs(projected.y) < 0.94 &&
          Math.abs(projected.z) < 1;
        if (visible) firstVisible ??= tick / 60;
        if (firstVisible !== undefined && tick / 60 >= firstVisible + 4) {
          afterFour = visible;
          break;
        }
      }
      assert.ok(
        firstVisible !== undefined && afterFour,
        `${width}x${height}, yaw ${yaw}: plane left view before four seconds`,
      );
    }
  }
});

function vehicleShot(giant = false) {
  const g = quietGoal();
  g.players[0].armor = 100;
  g.ice = 100;
  g.pickups = [];
  Object.assign(g.balls[0], {
    x: 0,
    z: 66,
    vx: 0,
    vz: -22,
    owner: 0,
    holder: null,
    hot: true,
    giant,
  });
  g.cars = [{ x: 0, z: 62, dx: 0, dz: 1, warning: 0, target: 0 }];
  return g;
}

test("hot balls destroy amber, active and frozen ground vehicles and award exactly one point and energy", () => {
  for (const state of ["amber", "active", "frozen"]) {
    const g = vehicleShot();
    if (state !== "frozen") g.ice = 0;
    if (state === "amber") g.cars[0].warning = 100;
    g.flights = [{ x: 0, z: 62, y: 11, dx: 1, dz: 0 }];
    advance(g, 0.3);
    assert.equal(g.cars.length, 0, state);
    assert.equal(g.players[0].score, 1, state);
    assert.equal(g.players[0].energy, 1, state);
    assert.equal(g.balls[0].hot, false, state);
    assert.equal(g.balls[0].holder, null, state);
    assert.equal(g.flights.length, 1, state);
    const events = g.events.filter((event) => event.kind === "wreck");
    assert.equal(events.length, 1, state);
    assert.equal(events[0].player, 0);
    assert.match(events[0].text, /Vehicle smashed/);
    advance(g, 0.5);
    assert.equal(g.players[0].score, 1, state);
  }
});

test("a cool ball cannot wreck a vehicle and thunderballs pierce multiple vehicles", () => {
  const cool = vehicleShot();
  cool.balls[0].hot = false;
  advance(cool, 1);
  assert.equal(cool.cars.length, 1);
  assert.equal(cool.players[0].score, 0);
  const giant = vehicleShot(true);
  giant.cars.push({ x: 0, z: 57, dx: 0, dz: 1, warning: 100, target: 0 });
  advance(giant, 0.6);
  assert.equal(giant.cars.length, 0);
  assert.equal(giant.players[0].score, 2);
  assert.equal(giant.players[0].energy, 2);
  assert.ok(giant.balls[0].hot && giant.balls[0].giant);
});

test("ball contacts resolve the nearer player or vehicle first", () => {
  for (const vehicleFirst of [false, true]) {
    const g = vehicleShot();
    g.cars[0].z = vehicleFirst ? 62 : 58;
    Object.assign(g.players[1], { x: 0, z: vehicleFirst ? 58 : 62 });
    advance(g, 0.5);
    assert.equal(g.cars.length, vehicleFirst ? 0 : 1);
    assert.equal(g.players[1].alive, vehicleFirst);
    assert.equal(g.players[0].score, 1);
  }
});

test("vehicle aim assistance uses the forward cone and keeps clean player shots", () => {
  const g = vehicleShot(),
    p = g.players[0];
  Object.assign(g.players[1], { x: 0, z: 46 });
  g.cars[0].x = 3;
  g.cars[0].z = 56;
  assert.deepEqual(
    aim(g),
    { x: 0, z: -1 },
    "off-angle car must not take a clean rival shot",
  );
  Object.assign(g.players[1], { x: 2, z: 46 });
  g.cars[0].x = 0.2;
  assert.ok(
    aim(g).x > 0 && aim(g).x < 0.03,
    "nearer car in line gets assistance",
  );
  Object.assign(g.players[1], { x: 0, z: 62 });
  g.cars[0].x = 0;
  g.cars[0].z = 50;
  assert.deepEqual(aim(g), { x: 0, z: -1 });
  p.dx = 1;
  p.dz = 0;
  g.yaw = Math.PI / 2;
  assert.deepEqual(
    aim(g),
    { x: 1, z: -Math.cos(Math.PI / 2) },
    "out-of-cone car gets no assistance",
  );
});

test("the first aircraft pass does not put a guaranteed trap on a straight runner", () => {
  const g = quietGoal();
  g.players[0].freeze = 0;
  advance(g, 20, { ...idle, z: -1 });
  assert.ok(g.players[0].alive, g.cause);
});

test("wrecked vehicles do not trigger a backlog of missed spawns", () => {
  const g = quietGoal();
  g.players.forEach((p) => (p.armor = 200));
  advance(g, 75);
  assert.equal(g.cars.length, 7);
  g.cars.pop();
  advance(g, 0.1);
  assert.equal(g.cars.length, 6);
  advance(g, 9);
  assert.equal(g.cars.length, 7);
});
