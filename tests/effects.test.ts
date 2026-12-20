import test from "node:test";
import assert from "node:assert/strict";
import { reactionPose } from "../src/comedy.ts";

test("all reactions finish and remain finite without changing physics", () => {
  for (const kind of ["ball", "trap", "car", "plane"] as const) {
    const end = reactionPose(2, kind);
    assert.equal(end.t, 1);
    assert.equal(end.scale, 0);
    for (let age = 0; age <= 1.5; age += 0.03)
      assert.ok(Object.values(reactionPose(age, kind)).every(Number.isFinite));
  }
});
test("reduced motion removes spins, cartwheels and high launches", () => {
  for (const kind of ["ball", "trap", "car", "plane"] as const) {
    const pose = reactionPose(0.6, kind, true);
    assert.equal(pose.roll + pose.pitch + pose.spin, 0);
    assert.ok(pose.height <= 0.25);
  }
});

test("hazards have distinct physical reactions", () => {
  const ball = reactionPose(0.4, "ball");
  const trap = reactionPose(0.4, "trap");
  const car = reactionPose(0.4, "car");
  assert.ok(ball.roll > 1 && Math.abs(ball.pitch) < 0.4);
  assert.ok(trap.pitch < -1 && Math.abs(trap.roll) < 0.3);
  assert.ok(car.pitch > 1 && car.height > ball.height);
  assert.ok(
    reactionPose(1.2, "plane").height > reactionPose(0.6, "plane").height,
  );
});
