import test from "node:test";
import assert from "node:assert/strict";
import { createGame, step } from "../src/game.ts";
import { advanceGait, gait } from "../src/gait.ts";
import { runDemand } from "../src/motion.ts";

function run(x: number, z: number, hz: number, edge = false) {
  const game = createGame(),
    p = game.players[0];
  if (edge) p.z = Math.sign(z) * (game.radius - 0.85);
  const path: number[] = [];
  for (let frame = 0; frame < hz * 2; frame++) {
    const { x: oldX, z: oldZ } = p;
    step(game, { x, z, chase: false, kick: false }, 1 / hz);
    path.push(Math.hypot(p.x - oldX, p.z - oldZ));
    assert.ok(Math.hypot(p.x, p.z) <= game.radius - 0.84999);
  }
  return { game, p, path, distance: path.reduce((sum, v) => sum + v, 0) };
}
test("tiny thumb movement on either side of horizontal cannot cause a speed jump", () => {
  for (const z of [-0.15, 0.15]) {
    const a = run(1, z - 0.001, 60),
      b = run(1, z + 0.001, 60);
    assert.ok(Math.abs(a.distance - b.distance) < 0.06);
    assert.ok(a.distance > 1.6 && b.distance > 1.6);
  }
  // Wheel speed crosses zero once on the way from upright to full reverse.
  let previous = 1;
  for (let deg = 0; deg <= 180; deg++) {
    const rad = (deg * Math.PI) / 180;
    const demand = runDemand(Math.sin(rad), Math.cos(rad));
    assert.ok(demand <= previous + 0.001, `speed rose at ${deg} degrees`);
    previous = demand;
  }
  assert.equal(previous, -1);
});
test("holding forward or reverse into the boundary follows the edge instead of running in place", () => {
  for (const z of [-1, 1]) {
    const { distance, path } = run(0, z, 60, true);
    assert.ok(distance > 8);
    assert.ok(path.slice(30).every((d) => d > 0.05));
  }
});
test("motion advances at 30, 60 and 120 Hz, without alternate repeated positions", () => {
  const rounds = [30, 60, 120].map((hz) => run(0, -1, hz));
  for (const { path, distance } of rounds) {
    assert.ok(path.slice(4).every((d) => d > 0));
    assert.ok(Math.abs(distance - rounds[1].distance) < 0.02);
  }
  const { game, p } = rounds[1];
  const start = p.z;
  for (let i = 0; i < 6; i++)
    step(game, { x: 0, z: 0, kick: false, chase: false }, 1 / 60);
  assert.equal(p.moving, false);
  assert.ok(start - p.z < 0.16);
});
test("animation is distance-based and ignores suspends, idle frames and warp", () => {
  const phases = [30, 60, 120].map((hz) => {
    const pose = gait(0);
    advanceGait(pose, 0, 0, 0, -1, 0, false);
    for (let i = 0; i < hz; i++)
      advanceGait(pose, 0, -5.78 / hz, 0, -1, 1 / hz, true);
    const before = pose.phase;
    advanceGait(pose, 0, 0, 0, -1, 0, true);
    advanceGait(pose, 89, -20, 0, -1, 1 / hz, true);
    advanceGait(pose, 0, 0.05, 0, -1, 1 / hz, false);
    assert.equal(before, pose.phase);
    return before;
  });
  assert.ok(Math.max(...phases) - Math.min(...phases) < 1e-6);
});

test("reversing retraces the stride without reflecting phase or snapping body lean", () => {
  for (let k = 0; k < 64; k++) {
    const pose = gait(k * Math.PI / 32);
    pose.initialized = true;
    pose.strength = 1;
    const before = pose.phase;
    advanceGait(pose, 0, 0.00578, 0, -1, 0.001, true);
    const change = Math.atan2(Math.sin(pose.phase - before), Math.cos(pose.phase - before));
    assert.ok(change < 0 && change > -0.02, `phase jumped by ${change}`);
    assert.ok(pose.direction > 0.95, "body lean should ease through a reversal");
    assert.ok(pose.reverse);
    assert.equal(pose.travel, 0.00578);
  }
});

test("dribble travel stops immediately on idle, freeze, pause and warp", () => {
  const pose = gait(0);
  pose.initialized = true;
  advanceGait(pose, 0, -0.1, 0, -1, 1 / 60, true);
  assert.ok(pose.travel > 0);
  for (const [distance, dt, moving] of [
    [0, 1 / 60, false],
    [0.02, 1 / 60, false],
    [0.1, 0, true],
    [99, 1 / 60, true],
  ] as const) {
    advanceGait(pose, 0, distance, 0, -1, dt, moving);
    assert.equal(pose.travel, 0);
  }
});
