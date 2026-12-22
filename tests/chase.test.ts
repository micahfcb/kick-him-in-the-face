import assert from "node:assert/strict";
import test from "node:test";
import { createGame, freeBall, inGoal, step } from "../src/game.ts";
import type { Ball, Game } from "../src/game.ts";

const TICK = 1 / 90;
const hold = { x: 0, z: 0, kick: false, chase: true };
const loose = (x: number, z: number): Ball => ({
  x, z, vx: 0, vz: 0, owner: null, holder: null, hot: false, giant: false,
});
/** The child without a ball in an empty field, facing up the pitch. */
function pitch(...balls: Ball[]): Game {
  const g = createGame(1);
  g.players.slice(1).forEach((p, i) => Object.assign(p, { x: 60 + i * 2, z: -60, freeze: 999, ball: null }));
  Object.assign(g.players[0], { x: 0, z: 20, ball: null });
  g.yaw = 0;
  g.balls = balls;
  g.pickups = [];
  g.cars = [];
  g.goal = null;
  g.goals = [];
  return g;
}
const trap = (x: number, z: number) => ({ x, z, kind: "trap" as const, arm: 0, life: 99 });
const laser = (x: number, z: number, remaining: number) => ({
  x, z, y: 11, tx: x, tz: z, kind: "laser" as const, remaining, duration: 3.2,
});

/** Hold Chase as the app does and report how the run went. */
function run(g: Game, seconds: number, each?: (t: number) => void) {
  const p = g.players[0];
  let turns = 0, last = 0, yaw = g.yaw, t = 0, side = 0;
  for (; t < seconds && p.ball === null && p.alive; t += TICK) {
    step(g, { ...hold, chase: !inGoal(g, p) }, TICK);
    const d = Math.atan2(Math.sin(g.yaw - yaw), Math.cos(g.yaw - yaw)) / TICK;
    yaw = g.yaw;
    // Count changes of turning direction that an eye would notice.
    if (Math.abs(d) > 0.25) {
      if (last && Math.sign(d) !== last) turns++;
      last = Math.sign(d);
    }
    side = Math.max(side, Math.abs(p.x));
    each?.(t);
  }
  return { t, turns, side };
}

test("Chase passes an armed trap in one smooth bend and fetches the ball", () => {
  for (const x of [-0.8, -0.2, 0, 0.3, 0.9]) {
    const g = pitch(loose(0, 0));
    g.pickups = [trap(x, 10)];
    const r = run(g, 6);
    assert.ok(g.players[0].alive, `trap at ${x}`);
    assert.equal(g.players[0].ball, 0, `trap at ${x}`);
    assert.ok(r.turns <= 3, `${r.turns} changes of direction`);
    assert.ok(r.side < 4 && r.t < 4.5, "a short detour");
  }
});

test("without danger Chase runs straight to the nearest ball", () => {
  const g = pitch(loose(0, 0), loose(10, 12));
  g.pickups = [trap(-9, 10)];
  assert.equal(freeBall(g, g.players[0]), g.balls[1]);
  const r = run(g, 5);
  assert.equal(g.players[0].ball, 1);
  assert.ok(r.turns <= 1);
});

test("Chase walks around a row of traps and does not swing between its ends", () => {
  const g = pitch(loose(0, 0));
  g.pickups = [-3, -1.5, 0, 1.5, 3].map((x) => trap(x, 11));
  const r = run(g, 8);
  assert.ok(g.players[0].alive);
  assert.equal(g.players[0].ball, 0);
  assert.ok(r.turns <= 4, `${r.turns} changes of direction`);
});

test("Chase goes around a red vehicle and a red vehicle that comes closer", () => {
  for (const target of [0, 1]) {
    const g = pitch(loose(0, -4));
    // It has already given this runner its warning.
    g.cars = [{ variant: "truck", x: 0, z: 8, dx: 1, dz: 0, warning: 0, target }];
    const p = g.players[0];
    step(g, { ...hold, chase: false }, TICK);
    g.cars[0].warning = 0;
    run(g, 8);
    assert.ok(p.alive, `target ${target}`);
    assert.equal(p.ball, 0, `target ${target}`);
  }
});

test("Chase waits outside a red circle that covers the ball", () => {
  const g = pitch(loose(0, 6));
  g.shots = [laser(0, 6, 3.2)];
  const p = g.players[0];
  let nearest = Infinity;
  run(g, 3.1, () => (nearest = Math.min(nearest, Math.hypot(p.x, p.z - 6))));
  assert.ok(nearest > 3.8 && nearest < 6, `waits at ${nearest}`);
  assert.equal(p.ball, null);
  run(g, 4);
  assert.ok(p.alive);
  assert.equal(p.ball, 0);
});

test("Chase leaves the red circle in time, also when the ball lies behind", () => {
  for (const z of [0, 40]) {
    const g = pitch(loose(0, z));
    g.shots = [laser(0, 20, 2.2)];
    run(g, 6);
    assert.ok(g.players[0].alive, `ball at ${z}`);
    assert.equal(g.players[0].ball, 0);
  }
});

test("a ball that traps close in is left for a safe one", () => {
  const ring = Array.from({ length: 10 }, (_, i) =>
    trap(3.2 * Math.sin((i * Math.PI) / 5), 8 + 3.2 * Math.cos((i * Math.PI) / 5)));
  const only = pitch(loose(0, 8));
  only.pickups = ring.map((t) => ({ ...t }));
  run(only, 5);
  assert.ok(only.players[0].alive, "a closed ring of traps is never entered");
  const g = pitch(loose(0, 8), loose(9, 13));
  g.pickups = ring;
  run(g, 5);
  assert.equal(g.players[0].ball, 1);
});

test("Chase keeps its ball when two are almost equally near", () => {
  const g = pitch(loose(-6, 8), loose(6, 8));
  const seen = new Set<Ball | undefined>();
  run(g, 5, () => {
    if (g.players[0].ball === null) seen.add(freeBall(g, g.players[0]));
    // The other ball rolls a little closer.
    g.balls[1].x = Math.max(5, g.balls[1].x - 0.01);
  });
  assert.equal(seen.size, 1);
  assert.ok(g.players[0].ball !== null);
});

test("a ball deep in a safe goal is left for another, and the gold path agrees", () => {
  const g = pitch(loose(0, 8), loose(14, 0));
  g.goal = { x: 0, z: 8, remaining: 0 };
  g.goals = [g.goal];
  const p = g.players[0];
  run(g, 7, () => {
    assert.ok(!inGoal(g, p), "stays outside");
    if (p.ball === null) assert.equal(freeBall(g, p), g.balls[1]);
  });
  assert.equal(p.ball, 1);
  assert.equal(g.goal?.remaining, 0, "the clock of the goal has not started");
});

test("Chase reaches into a goal for a ball at its rim, and passes a goal on the way", () => {
  const rim = pitch(loose(0, 12));
  rim.goal = { x: 0, z: 8, remaining: 0 };
  rim.goals = [rim.goal];
  run(rim, 5);
  assert.equal(rim.players[0].ball, 0);
  const behind = pitch(loose(0, -4));
  behind.goal = { x: 0, z: 8, remaining: 0 };
  behind.goals = [behind.goal];
  run(behind, 8);
  assert.equal(behind.players[0].ball, 0);
});

test("Chase does not dodge balls, swings or dangers out of view", () => {
  const plain = pitch(loose(0, 0)),
    busy = pitch(loose(0, 0), { ...loose(20, 10), vx: -0.1, hot: true, owner: 2 });
  Object.assign(busy.players[1], { x: 0, z: 9, windup: 0.5, windupDir: { x: 0, z: 1 } });
  busy.pickups = [trap(0, 34)];
  for (let i = 0; i < 40; i++) {
    step(plain, hold, TICK);
    step(busy, hold, TICK);
  }
  assert.equal(busy.players[0].x, plain.players[0].x);
  assert.equal(busy.players[0].z, plain.players[0].z);
  assert.equal(busy.yaw, plain.yaw);
});

test("Force Field lets Chase run straight, and rivals still take the nearest ball", () => {
  const g = pitch(loose(0, 0));
  g.players[0].armor = 9;
  g.pickups = [trap(0, 10)];
  assert.ok(run(g, 5).side < 0.01);
  const r = pitch(loose(0, 8), loose(9, 13));
  r.goal = { x: 0, z: 8, remaining: 0 };
  r.goals = [r.goal];
  Object.assign(r.players[1], { x: 1, z: 20 });
  assert.equal(freeBall(r, r.players[1]), r.balls[1]);
  Object.assign(r.players[1], { x: -1, z: 20 });
  assert.equal(freeBall(r, r.players[1]), r.balls[0]);
});
