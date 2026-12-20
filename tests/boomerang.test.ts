import test from "node:test";
import assert from "node:assert/strict";
import { createGame, step, usePower, powerBlock, powers } from "../src/game.ts";
import type { Game } from "../src/game.ts";
const idle = { x: 0, z: 0, kick: false, chase: false };
function setup() {
  const g = createGame();
  g.pickups = [];
  g.cars = [];
  g.goal = null;
  g.goals = [];
  for (const p of g.players)
    Object.assign(p, { x: 45, z: 30, freeze: 100, ball: null, energy: 20 });
  Object.assign(g.players[0], { x: 0, z: 0, dx: 0, dz: -1, freeze: 0, ball: 0 });
  g.balls = [{ x: 0, z: 0, vx: 0, vz: 0, owner: 0, holder: 0, hot: false, giant: false }];
  return g;
}
function advance(g: Game, seconds: number) {
  for (let t = 0; t < seconds; t += 0.01) step(g, idle, 0.01);
}
function launch(g: Game) {
  assert.equal(usePower(g, "boomerang"), true);
  step(g, { ...idle, kick: true }, 0.01);
}
test("twenty powers have a cost-three Boomerang with ball and armed checks", () => {
  const g = setup(), p = g.players[0];
  assert.equal(powers.length, 20);
  assert.equal(new Set(powers.map(p => p.id)).size, 20);
  assert.equal(powers.find(p => p.id === "boomerang")?.cost, 3);
  p.energy = 2;
  assert.equal(usePower(g, "boomerang"), false);
  p.energy = 20;
  p.ball = null;
  assert.equal(powerBlock(g, "boomerang"), "Get a ball first");
  p.ball = 0;
  assert.equal(usePower(g, "boomerang"), true);
  assert.equal(p.energy, 17);
  assert.equal(p.armed, "boomerang");
  for (const id of ["boomerang", "triple", "thunder"] as const)
    assert.equal(powerBlock(g, id), "Kick your powered ball first");
});
test("outbound kick matches a normal kick then visibly homes to its moving owner", () => {
  const g = setup(), normal = setup();
  launch(g);
  step(normal, { ...idle, kick: true }, 0.01);
  advance(g, 0.5); advance(normal, 0.5);
  assert.equal(g.balls[0].z, normal.balls[0].z);
  assert.equal(g.balls[0].vz, normal.balls[0].vz);
  assert.equal(g.balls[0].hot, true);
  advance(g, 0.6);
  const b = g.balls[0];
  assert.equal(b.hot, false);
  assert.equal(b.holder, null);
  assert.ok(b.vz > 0);
  const before = { x: b.x, z: b.z };
  g.players[0].x = 5;
  step(g, idle, 0.01);
  assert.ok(b.vx > 0);
  assert.ok(Math.hypot(b.x - before.x, b.z - before.z) <= 0.321);
  advance(g, 1);
  assert.equal(g.players[0].ball, 0);
  assert.equal(b.holder, 0);
  assert.equal(g.balls.length, 1);
});
test("impact starts a harmless return without another KO or energy charge", () => {
  const g = setup(), p = g.players[0], target = g.players[1], bystander = g.players[2];
  Object.assign(target, { x: 0, z: -7 });
  launch(g);
  advance(g, 0.45);
  assert.equal(target.alive, false);
  assert.equal(g.balls[0].hot, false);
  Object.assign(bystander, { x: 0, z: -3 });
  const energy = p.energy, score = p.score;
  advance(g, 0.6);
  assert.equal(bystander.alive, true);
  assert.equal(p.energy, energy);
  assert.equal(p.score, score);
  assert.equal(p.ball, 0);
});
test("return never takes a held ball or replaces a second ball", () => {
  for (const stolen of [false, true]) {
    const g = setup(); launch(g); advance(g, 0.3);
    if (stolen) {
      g.balls[0].holder = 1;
      g.balls[0].owner = 1;
      g.balls[0].hot = false;
      g.players[1].ball = 0;
    } else {
      g.balls.push({ ...g.balls[0], x: 0, z: 0, holder: 0, owner: 0, hot: false });
      g.players[0].ball = 1;
    }
    advance(g, 2);
    assert.equal(g.players[0].ball, stolen ? null : 1);
    assert.equal(g.balls[0].holder, stolen ? 1 : null);
  }
});
test("recall replaces the in-flight ball safely and later kicks stay normal", () => {
  const g = setup(); launch(g); advance(g, 0.3);
  const old = g.balls[0];
  assert.equal(usePower(g, "recall"), true);
  assert.notEqual(g.balls[0], old);
  assert.equal(g.balls.length, 1);
  step(g, { ...idle, kick: true }, 0.01);
  advance(g, 2);
  assert.equal(g.players[0].ball, null);
  assert.equal(g.balls[0].holder, null);
});
test("owner KO cancels return, and next round starts without flying balls", () => {
  const g = setup(); launch(g); advance(g, 0.3);
  g.players[0].alive = false;
  advance(g, 1.5);
  assert.equal(g.players[0].ball, null);
  assert.equal(g.balls[0].hot, false);
  assert.equal(g.balls[0].holder, null);
  const next = createGame(2, g);
  assert.equal(next.players[0].armed, null);
  next.players[0].energy = 3;
  assert.equal(powerBlock(next, "boomerang"), "");
});
test("safe goals block the outbound attack and permit a harmless catch", () => {
  const g = setup();
  Object.assign(g.players[1], { x: 0, z: -7 });
  g.goal = { x: 0, z: -7, remaining: 10 };
  g.goals = [g.goal];
  launch(g); advance(g, 0.8);
  assert.equal(g.players[1].alive, true);
  assert.equal(g.players[0].ball, 0);
  const safe = setup();
  launch(safe); advance(safe, 1.1);
  safe.goal = { x: 0, z: 0, remaining: 10 };
  safe.goals = [safe.goal];
  advance(safe, 1);
  assert.equal(safe.players[0].ball, 0);
  assert.equal(usePower(safe, "boomerang"), true);
  step(safe, { ...idle, kick: true }, 0.01);
  assert.equal(safe.players[0].ball, 0);
  assert.equal(safe.players[0].armed, "boomerang");
});
test("a returning ball cannot be intercepted, harm cars, or extend beyond five seconds", () => {
  const g = setup(); launch(g); advance(g, 1.1);
  const b = g.balls[0], rival = g.players[1];
  Object.assign(rival, { x: b.x, z: b.z, freeze: 0, energy: 0 });
  g.cars.push({ x: b.x, z: b.z, dx: 0, dz: 0, warning: 10, target: 1 });
  step(g, idle, 0.01);
  assert.equal(rival.alive, true);
  assert.equal(rival.ball, null);
  assert.equal(g.cars.length, 1);
  // Keep moving the ball far away to exercise the bounded cancellation path.
  while (g.time < 5.2) {
    b.x = 40;
    b.z = 40;
    step(g, idle, 0.01);
  }
  assert.equal(g.players[0].ball, null);
  assert.equal(b.holder, null);
  assert.equal(b.hot, false);
  assert.equal(b.vx, 0);
  assert.equal(b.vz, 0);
  assert.equal(powerBlock(g, "boomerang"), "Get a ball first");
});
test("finishing the round stops the return and a shield still absorbs the outbound hit", () => {
  const g = setup();
  Object.assign(g.players[1], { x: 0, z: -7, shield: true });
  launch(g); advance(g, 0.5);
  assert.equal(g.players[1].alive, true);
  assert.equal(g.players[1].shield, false);
  assert.equal(g.players[0].energy, 17);
  const position = { x: g.balls[0].x, z: g.balls[0].z };
  g.winner = 0;
  advance(g, 2);
  assert.deepEqual({ x: g.balls[0].x, z: g.balls[0].z }, position);
});
