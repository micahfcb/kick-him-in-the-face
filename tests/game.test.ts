import { blocked, wallDistance, waypoint, slide } from "../src/navigation.ts";
import test from "node:test";
import assert from "node:assert/strict";
import { createGame, step, usePower, aim, powers } from "../src/game.ts";
import { cities } from "../src/cities.ts";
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
  for (let i = 2; i < 8; i++) {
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
test("large field opening has distinct held balls, two visible rivals, and gifts ahead", () => {
  const g = createGame(),
    p = g.players[0];
  assert.equal(g.radius, 40);
  assert.equal(g.yaw, 0);
  assert.equal(g.time, 0);
  assert.equal(g.winner, null);
  assert.deepEqual(
    [p.name, p.color, p.x, p.z, p.dx, p.dz],
    ["You", "#ff681f", 0, 22, 0, -1],
  );
  assert.equal(g.players.length, 8);
  assert.ok(
    g.players.filter((q) => q.id && q.z < p.z && Math.abs(q.x) < 12).length >=
      2,
  );
  assert.ok(
    g.pickups.filter((q) => q.kind === "gift" && q.z < p.z).length >= 2,
  );
  for (const p of g.players) {
    assert.equal(g.balls[p.id].holder, p.id);
    assert.ok(Math.hypot(p.x, p.z) < 40);
  }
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
test("new rounds carry scores and energy, while a replay resets the cup", () => {
  const previous = createGame();
  Object.assign(previous.players[0], { score: 3, energy: 8, shield: true });
  const g = createGame(2, previous);
  assert.equal(g.players[0].score, 3);
  assert.equal(g.players[0].energy, 8);
  assert.equal(g.players[0].shield, false);
  assert.equal(g.radius, 40);
  assert.equal(g.yaw, 0);
  const replay = createGame(1, previous);
  assert.equal(replay.players[0].score, 0);
  assert.equal(replay.players[0].energy, 0);
});
test("up moves forward; turning follows yaw; reversing preserves forward facing and aim", () => {
  const g = createGame();
  step(g, { ...idle, z: -1 }, 0.1);
  assert.ok(g.players[0].z < 22);
  assert.equal(g.players[0].x, 0);
  step(g, { ...idle, x: 1, z: -1 }, 0.25);
  assert.ok(g.yaw > 0 && g.yaw < 0.4);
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
  assert.ok(g.players[0].z < 22);
  const yaw = g.yaw;
  g.players[0].freeze = 2;
  step(g, { ...idle, x: 1 }, 0.2);
  assert.ok(Math.abs(g.yaw - yaw) < 1e-9);
});
test("chase smoothly turns toward and physically retrieves a free ball", () => {
  const g = createGame();
  clearBalls(g);
  Object.assign(g.balls[0], { x: 4, z: 20 });
  step(g, { ...idle, chase: true }, 1 / 60);
  assert.ok(g.yaw > 0 && g.yaw < 0.05);
  assert.equal(g.players[0].ball, null);
  advance(g, 2, { ...idle, chase: true });
  assert.equal(g.players[0].ball, 0);
});
test("manual input overrides chase", () => {
  const g = createGame();
  clearBalls(g);
  Object.assign(g.balls[0], { x: 5, z: 22 });
  step(g, { ...idle, x: -1, chase: true }, 0.1);
  assert.ok(g.yaw < 0);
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
  assert.equal(g.winner, 0);
  assert.equal(g.players[0].score, 4);
  assert.equal(g.players[0].energy, 1);
  assert.ok(g.events.some((e) => e.player === 0 && e.text.includes("+1")));
});
test("stealing loses one available score and energy, once, floored at zero", () => {
  for (const available of [0, 3]) {
    const g = createGame();
    clearBalls(g);
    Object.assign(g.players[1], {
      score: available,
      energy: available,
      freeze: 100,
    });
    Object.assign(g.balls[0], { x: 0, z: 22, owner: 1 });
    step(g, idle, 0.01);
    assert.equal(g.players[0].ball, 0);
    assert.equal(g.players[1].score, Math.max(0, available - 1));
    assert.equal(g.players[1].energy, Math.max(0, available - 1));
    advance(g, 0.2);
    assert.equal(g.players[1].energy, Math.max(0, available - 1));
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
    [1, 2, 3, 4, 6],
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
  Object.assign(big.players[1], { x: 0, z: 18 });
  Object.assign(big.players[2], { x: 0, z: 14 });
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
test("gifts use contact and traps freeze without eliminating", () => {
  const g = createGame();
  g.pickups = [{ x: 0, z: 22, kind: "gift" }];
  step(g, idle, 0.01);
  assert.equal(g.players[0].energy, 2);
  g.pickups = [{ x: 0, z: 22, kind: "trap" }];
  step(g, idle, 0.01);
  assert.ok(g.players[0].freeze > 0);
  assert.equal(g.players[0].alive, true);
});
test("radius stays open at first and smoothly reaches seven; all field objects remain inside", () => {
  const g = createGame();
  clearBalls(g);
  g.players.forEach((p) => (p.freeze = 100));
  // Disable moving hazards to observe the full boundary schedule.
  for (let i = 0; i < 7; i++)
    g.cars.push({ x: 0, z: 0, dx: 1, dz: 0, target: 1, warning: 100 });
  advance(g, 5);
  assert.ok(Math.abs(g.radius - 40) < 1e-6);
  advance(g, 15.5);
  assert.ok(Math.abs(g.radius - 23.5) < 0.05);
  advance(g, 16);
  assert.equal(g.radius, 7);
  for (const p of g.players) assert.ok(Math.hypot(p.x, p.z) <= g.radius - 0.84);
  for (const b of g.balls) assert.ok(Math.hypot(b.x, b.z) <= g.radius);
  for (const p of g.pickups) assert.ok(Math.hypot(p.x, p.z) <= g.radius - 1.99);
});
test("balls bounce inward against the circular edge and cool for recovery", () => {
  const g = createGame();
  clearBalls(g);
  Object.assign(g.balls[0], { x: 39.5, z: 0, vx: 20, hot: true, owner: 0 });
  step(g, idle, 0.1);
  assert.ok(Math.hypot(g.balls[0].x, g.balls[0].z) <= 39.57);
  assert.equal(g.balls[0].hot, false);
  assert.ok(g.balls[0].vx < 0);
});
test("cars warn early, enter from outside the field, then physically pursue", () => {
  const g = createGame();
  advance(g, 2.1);
  assert.equal(g.cars.length, 1);
  assert.ok(g.cars[0].warning > 2);
  assert.ok(Math.hypot(g.cars[0].x, g.cars[0].z) > g.radius);
  const d = duel();
  d.time = 30;
  d.cars = [{ x: -3, z: 0, dx: -1, dz: 0, warning: 0, target: 1 }];
  advance(d, 0.5);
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
      assert.equal(outs.length, 7, context);
      assert.equal(new Set(outs.map((event) => event.player)).size, 7, context);
      assert.ok(!outs.some((event) => event.player === g.winner), context);
      assert.deepEqual(
        g.events
          .filter((event) => event.kind === "win")
          .map((event) => event.player),
        [g.winner],
        context,
      );
      assert.ok(g.time > 8, context);
      assert.ok(g.radius < 40, context);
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
  assert.equal(g.cars[0].x, -2);
  advance(g, 2);
  assert.equal(g.players[0].alive, false);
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

test("opening rivals fit the center view and allow time to learn before firing", () => {
  const g = createGame();
  assert.deepEqual([g.players[1].x, g.players[1].z], [-3, 10]);
  assert.deepEqual([g.players[2].x, g.players[2].z], [4, 3]);
  advance(g, 4.5);
  assert.equal(g.players[0].alive, true);
  assert.equal(g.players[1].alive, true);
  assert.equal(g.players[2].alive, true);
  assert.equal(
    g.events.some((e) => e.kind === "kick"),
    false,
  );
  advance(g, 4);
  assert.ok(
    g.events.some(
      (e) => e.kind === "kick" && (e.player === 1 || e.player === 2),
    ),
  );
});

test("the first visible rival is within reach of a normal opening kick", () => {
  const g = createGame();
  g.players.slice(1).forEach((p) => (p.freeze = 100));
  assert.ok(aim(g).x < 0);
  step(g, { ...idle, kick: true }, 0.01);
  advance(g, 1);
  assert.equal(g.players[1].alive, false);
  assert.equal(g.players[0].score, 1);
  assert.equal(g.players[0].energy, 1);
});

test("shared wall rays and waypoints route around real cover without crossing it", () => {
  assert.ok(Math.abs(wallDistance(0, 11, 1, 0, 0.43) - 5.57) < 1e-6);
  assert.equal(wallDistance(0, 0, 0, -1, 0.7), Infinity);
  let p = { x: 0, z: 11 };
  const target = { x: 22, z: 11 };
  for (
    let i = 0;
    i < 1200 && Math.hypot(p.x - target.x, p.z - target.z) > 0.1;
    i++
  ) {
    const next = waypoint(p.x, p.z, target.x, target.z, 0.7);
    const d = Math.hypot(next.x - p.x, next.z - p.z),
      speed = Math.min(d, 6 / 60);
    p = slide(
      p.x,
      p.z,
      p.x + ((next.x - p.x) / d) * speed,
      p.z + ((next.z - p.z) / d) * speed,
      0.7,
    );
    assert.equal(blocked(p.x, p.z, 0.7), false);
  }
  assert.ok(Math.hypot(p.x - target.x, p.z - target.z) < 0.11);
});
test("all spawns and pickups clear shared footprints, and human movement stops at cover", () => {
  const g = createGame();
  for (const p of [...g.players, ...g.pickups])
    assert.equal(blocked(p.x, p.z, 0.7), false);
  for (const b of g.balls) assert.equal(blocked(b.x, b.z, 0.43), false);
  Object.assign(g.players[0], { x: 0, z: 11 });
  g.yaw = Math.PI / 2;
  g.players.slice(1).forEach((p) => (p.freeze = 100));
  advance(g, 1, { ...idle, z: -1 });
  assert.ok(g.players[0].x <= 5.3);
  assert.equal(blocked(g.players[0].x, g.players[0].z, 0.7), false);
});
test("cover stops aim assistance, kicked balls bounce cool, and rivals behind walls survive", () => {
  const g = createGame();
  Object.assign(g.players[0], { x: 0, z: 11, dx: 1, dz: 0 });
  g.yaw = Math.PI / 2;
  Object.assign(g.players[1], { x: 22, z: 12, freeze: 100 });
  g.players
    .slice(2)
    .forEach((p) => Object.assign(p, { x: -22, z: -22, freeze: 100 }));
  assert.ok(Math.abs(aim(g).z) < 1e-6);
  step(g, { ...idle, kick: true }, 0.01);
  advance(g, 0.4);
  assert.equal(g.balls[0].hot, false);
  assert.ok(g.balls[0].vx < 0);
  assert.equal(g.players[1].alive, true);
  assert.equal(blocked(g.balls[0].x, g.balls[0].z, 0.43), false);
});
test("chase retrieves around a building instead of repeatedly running into its wall", () => {
  const g = createGame();
  clearBalls(g);
  Object.assign(g.players[0], { x: 0, z: 11 });
  g.players
    .slice(1)
    .forEach((p) => Object.assign(p, { x: -22, z: -22, freeze: 100 }));
  Object.assign(g.balls[0], { x: 22, z: 11 });
  // This checks a real multi-corner chase before shrink pressure reaches this street.
  for (let i = 0; i < 600 && g.players[0].ball === null; i++) {
    step(g, { ...idle, chase: true }, 1 / 60);
    assert.equal(blocked(g.players[0].x, g.players[0].z, 0.7), false);
  }
  assert.equal(g.players[0].ball, 0);
});
test("cars route through avenues and every live object remains outside cover while the ring closes", () => {
  for (let run = 0; run < 3; run++) {
    const g = createGame(run + 1);
    for (let n = 0; n < 9000 && g.winner === null; n++) {
      step(g, idle, 1 / 60);
      if (n % 15 === 0) {
        for (const p of g.players.filter((p) => p.alive))
          assert.equal(blocked(p.x, p.z, 0.7), false);
        for (const c of g.cars) assert.equal(blocked(c.x, c.z, 1.25), false);
        for (const b of g.balls) assert.equal(blocked(b.x, b.z, 0.43), false);
        for (const p of g.pickups) assert.equal(blocked(p.x, p.z, 0.7), false);
      }
    }
    assert.notEqual(g.winner, null);
  }
});

test("shrinking cover pressure routes actors inward without teleporting through buildings", () => {
  const g = createGame();
  clearBalls(g);
  Object.assign(g.players[0], { x: 17, z: 11 });
  g.time = 20;
  g.players.forEach((p) => (p.freeze = 100));
  for (let i = 0; i < 7; i++)
    g.cars.push({ x: 0, z: -44, dx: 0, dz: 1, target: 1, warning: 100 });
  let previous = { x: 17, z: 11 };
  for (let n = 0; n < 1200; n++) {
    step(g, idle, 1 / 60);
    const p = g.players[0];
    assert.ok(Math.hypot(p.x - previous.x, p.z - previous.z) < 0.5);
    const d = Math.hypot(p.x - previous.x, p.z - previous.z);
    if (d > 0.0001)
      assert.ok(
        wallDistance(
          previous.x,
          previous.z,
          (p.x - previous.x) / d,
          (p.z - previous.z) / d,
          0.7,
        ) >=
          d - 1e-5,
      );
    previous = { x: p.x, z: p.z };
  }
  assert.ok(Math.hypot(g.players[0].x, g.players[0].z) < 6.2);
});
