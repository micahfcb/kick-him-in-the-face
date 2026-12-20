import test from "node:test";
import assert from "node:assert/strict";
import {
  createGame,
  step,
  usePowerFor,
  powers,
  powerBlock,
} from "../src/game.ts";
import type { Difficulty, Game, Input } from "../src/game.ts";
const idle: Input = { x: 0, z: 0, kick: false, chase: false };
function advance(g: Game, seconds: number) {
  for (let n = 0; n < seconds * 60 && g.winner === null; n++)
    step(g, idle, 1 / 60);
}
function seeded(level: Difficulty, seed = 1, round = 1, previous?: Game) {
  const original = Math.random;
  try {
    Math.random = () =>
      ((Math.imul(seed, 2654435761) >>> 0) + 0.1) / 0xffffffff;
    return createGame(round, previous, 0, level);
  } finally {
    Math.random = original;
  }
}
function duel(level: Difficulty) {
  const g = seeded(level);
  g.goal = null;
  g.goals = [];
  g.pickups = [];
  for (const p of g.players.slice(2)) p.alive = false;
  Object.assign(g.players[0], { x: 30, z: 0, armor: 1000 });
  Object.assign(g.players[1], { x: 0, z: 0 });
  return g;
}

test("difficulty defaults to easy, persists through the cup and resets on a fresh cup", () => {
  assert.equal(createGame().difficulty, "easy");
  const first = seeded("hard");
  first.players[3].score = 7;
  first.players[3].energy = 4;
  const second = createGame(2, first);
  const third = createGame(3, second);
  assert.equal(second.difficulty, "hard");
  assert.equal(third.difficulty, "hard");
  assert.equal(third.players[3].score, 7);
  assert.equal(third.players[3].energy, 0);
  assert.equal(createGame(1, third).difficulty, "easy");
  assert.equal(third.players.length, 16);
});

test("every rival pays the same energy for powers and never spends score", () => {
  for (let actor = 0; actor < 16; actor++) {
    const g = seeded("easy");
    const p = g.players[actor];
    p.energy = 2;
    p.score = 5;
    assert.equal(usePowerFor(g, actor, "shield"), true);
    assert.equal(p.energy, 0);
    assert.equal(p.score, 5);
    assert.equal(p.shield, true);
    assert.equal(usePowerFor(g, actor, "speed"), false);
    const event = g.events.at(-1)!;
    assert.equal(event.player, actor);
    assert.equal(event.source, actor);
    assert.equal(event.power, "shield");
  }
});

test("rival recall reclaims only its own loose ball and never another holder's", () => {
  const g = seeded("easy"),
    p = g.players[3];
  p.energy = 10;
  p.ball = null;
  g.balls[3].holder = null;
  assert.equal(usePowerFor(g, 3, "recall"), true);
  assert.equal(p.ball, 3);
  assert.equal(g.balls[3].holder, 3);
  assert.equal(g.balls[3].owner, 3);
  assert.equal(g.balls[0].holder, 0);
  p.ball = null;
  g.balls[3].holder = 4;
  g.players[4].ball = 3;
  assert.equal(usePowerFor(g, 3, "recall"), true);
  assert.notEqual(p.ball, 3);
  assert.equal(g.balls[3].holder, 4);
});

test("rival protections absorb hits with the same no-reward rules", () => {
  for (const power of ["shield", "armor"] as const) {
    const g = duel("hard"),
      p = g.players[1];
    p.energy = 8;
    p.freeze = 100;
    assert.equal(usePowerFor(g, 1, power), true);
    Object.assign(g.balls[0], {
      x: p.x,
      z: p.z,
      vx: 15,
      vz: 0,
      holder: null,
      owner: 0,
      hot: true,
    });
    g.players[0].ball = null;
    step(g, idle, 0.02);
    assert.equal(p.alive, true);
    assert.equal(g.players[0].score, 0);
    assert.equal(g.players[0].energy, 0);
    if (power === "shield") {
      assert.equal(p.shield, false);
      assert.equal(
        g.events.filter((e) => e.kind === "power" && !e.power).length,
        1,
      );
    }
  }
});

test("rivals cannot buy remote lightning, stun or slow motion", () => {
  const g = seeded("hard");
  g.players[1].energy = 100;
  for (const power of ["lightning", "pulse", "slow"] as const) {
    assert.match(powerBlock(g, power, 1), /Player-only/);
    assert.equal(usePowerFor(g, 1, power, [0]), false);
  }
  assert.equal(g.players[1].energy, 100);
  assert.equal(g.players[0].freeze, 0);
});

test("rivals take gift detours, earn energy and buy powers without losing score", () => {
  const g = duel("easy"),
    p = g.players[1];
  g.pickups = [{ x: 3, z: 3, kind: "gift" }];
  advance(g, 1.5);
  assert.equal(
    g.pickups.some((item) => item.kind === "gift" && item.x === 3),
    false,
  );
  assert.equal(p.energy, 2);
  assert.equal(p.score, 0);
  // Easy banks the gift during its opening grace period, then spends it.
  g.time = 12;
  advance(g, 1);
  assert.ok(g.events.some((e) => e.player === 1 && e.power));
  assert.equal(p.score, 0);
  assert.ok(p.energy < 2);
});

test("difficulty increases pursuit and shooting cadence without changing player speed", () => {
  const moves: number[] = [],
    kicks: number[] = [];
  for (const level of ["easy", "medium", "hard"] as const) {
    const g = duel(level);
    const start = { ...g.players[1] };
    step(g, { ...idle, z: -1 }, 0.25);
    moves.push(Math.hypot(g.players[1].x - start.x, g.players[1].z - start.z));
    assert.equal(g.players[0].speed, 0);
    Object.assign(g.players[0], { x: 0, z: 10 });
    for (let n = 0; n < 60 * 60; n++) {
      g.pickups = [];
      g.cars = [];
      g.shots = [];
      // Resupply between shots to measure reaction/cadence without retrieval noise.
      if (g.players[1].ball === null) {
        g.players[1].ball = 1;
        Object.assign(g.balls[1], {
          holder: 1,
          owner: 1,
          hot: false,
          vx: 0,
          vz: 0,
        });
      }
      step(g, idle, 1 / 60);
    }
    kicks.push(
      g.events.filter((e) => e.kind === "kick" && e.player === 1).length,
    );
  }
  assert.ok(moves[0] < moves[1] && moves[1] < moves[2], `${moves}`);
  assert.ok(kicks[0] < kicks[1] && kicks[1] <= kicks[2], `${kicks}`);
});

test("hard cups end physically across seeded three-round simulations with varied purchases", () => {
  const bought = new Set<string>();
  for (let seed = 1; seed <= 4; seed++) {
    let previous: Game | undefined;
    for (let round = 1; round <= 3; round++) {
      const g = seeded("hard", seed * 7 + round, round, previous);
      advance(g, 180);
      assert.notEqual(
        g.winner,
        null,
        `seed ${seed}, round ${round}, t=${g.time}`,
      );
      assert.equal(g.players.filter((p) => p.alive).length, 1);
      for (const e of g.events)
        if (e.power && e.player > 0) {
          bought.add(e.power);
          assert.ok(powers.some((p) => p.id === e.power));
          assert.ok(!["lightning", "pulse", "slow"].includes(e.power));
        }
      assert.ok(
        g.players.every(
          (p) => Number.isFinite(p.x) && Number.isFinite(p.z) && p.energy >= 0,
        ),
      );
      previous = g;
    }
  }
  assert.ok(bought.size >= 5, [...bought].join(","));
});

test("a rival knockout earns score and energy through the shared physical hit path", () => {
  const g = duel("easy");
  g.players[2].alive = true;
  g.players[2].freeze = 100;
  Object.assign(g.players[2], { x: -40, z: -40 });
  Object.assign(g.players[0], { x: 0, z: 10, armor: 0 });
  g.players[1].freeze = 100;
  g.players[1].ball = null;
  Object.assign(g.balls[1], {
    x: 0,
    z: 9.7,
    holder: null,
    owner: 1,
    hot: true,
    vx: 0,
    vz: 15,
  });
  step(g, idle, 0.04);
  assert.equal(g.players[0].alive, false);
  assert.equal(g.players[1].score, 1);
  assert.equal(g.players[1].energy, 1);
});

test("rivals leave their own flying shots in play instead of recalling them", () => {
  const g = duel("easy"),
    p = g.players[1];
  p.ball = null;
  p.energy = 1;
  Object.assign(g.balls[1], {
    x: 0,
    z: -50,
    holder: null,
    owner: 1,
    hot: true,
    giant: true,
    vx: 16.15,
    vz: 0,
  });
  advance(g, 1.95);
  assert.equal(g.balls[1].hot, true);
  assert.equal(p.ball, null);
  assert.equal(
    g.events.some((e) => e.player === 1 && e.power === "recall"),
    false,
  );
  assert.equal(p.energy, 1);
});
