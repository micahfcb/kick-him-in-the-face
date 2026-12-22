import test from "node:test";
import assert from "node:assert/strict";
import { createMatchInput, KICK_BUFFER } from "../src/loop/input.ts";

test("a kick tapped and released between two frames still reaches the next step", () => {
  const input = createMatchInput();
  assert.equal(input.pressKick(1), true);
  input.releasePointer(1);
  assert.equal(input.held(), false);
  assert.equal(input.read(null, true).kick, true);
  assert.equal(input.read(null, true).kick, true, "waits until a step takes it");
  input.dropKick();
  assert.equal(input.read(null, true).kick, false);
});

test("releasing any pointer frees the control that finger held", () => {
  const input = createMatchInput();
  input.pressPad(1, { x: 1, z: 0 });
  input.pressKick(2);
  assert.equal(input.pressKick(3), false, "a second finger does not take over");
  assert.equal(input.pressPad(3, { x: 0, z: 1 }), false);
  input.releasePointer(3);
  assert.equal(input.held(), true);
  assert.equal(input.read(null, true).x, 1);
  // The window sends this even when the button was disabled under the finger.
  input.releasePointer(2);
  assert.equal(input.held(), false);
  assert.equal(input.pressKick(4), true);
  input.releasePointer(1);
  assert.deepEqual([input.read(null, true).x, input.read(null, true).z], [0, 0]);
});

test("keys win over the pad, diagonals are normalized and repeats do not kick", () => {
  const input = createMatchInput();
  input.pressPad(1, { x: -1, z: 0 });
  input.pressKey("w", false);
  input.pressKey("d", false);
  const both = input.read(null, true);
  assert.ok(Math.abs(Math.hypot(both.x, both.z) - 1) < 1e-9);
  assert.ok(both.x > 0 && both.z < 0);
  assert.equal(input.pressKey(" ", true), true, "a stale repeat is swallowed");
  assert.equal(input.read(null, true).kick, false);
  input.pressKey(" ", false);
  assert.deepEqual(
    [input.read(null, true).kick, input.read(null, true).chase],
    [true, true],
  );
  assert.equal(input.read(null, false).chase, false, "no chase in a safe goal");
  assert.equal(input.pressKey("q", false), false);
});

test("tilt runs forward until a manual input or a chase takes over", () => {
  const input = createMatchInput();
  assert.deepEqual(input.read(0.4, true), {
    kick: false,
    chase: false,
    auto: true,
    x: 0.4,
    z: -1,
  });
  input.turnWheel({ x: 0, z: 1 }, true);
  assert.equal(input.read(0.4, true).auto, false);
  input.turnWheel({ x: 0, z: 0 }, false);
  input.pressKick(1);
  assert.equal(input.read(0.4, true).auto, false);
});

test("a reset releases everything and tells the controls", () => {
  const input = createMatchInput();
  let calls = 0;
  const thumb: number[] = [];
  input.subscribe(() => calls++);
  input.followDirection(({ x }) => thumb.push(x));
  input.pressPad(1, { x: 1, z: 0 });
  input.pressKick(2);
  input.pressKey("a", false);
  const before = input.resets();
  input.reset();
  assert.equal(input.held(), false);
  assert.equal(input.resets(), before + 1);
  assert.deepEqual(input.read(null, true), {
    kick: false,
    chase: false,
    auto: false,
    x: 0,
    z: 0,
  });
  assert.deepEqual(thumb, [0, 1, 0]);
  assert.equal(calls, 2);
});

test("an early kick waits KICK_BUFFER for the ball, then it is forgotten", () => {
  const input = createMatchInput();
  const wait = (seconds: number) => {
    input.waitForBall(0.016); // The frame of the press.
    for (let t = 0; t < seconds - 1e-9; t += 0.01) input.waitForBall(0.01);
    return input.read(null, true).kick;
  };
  input.pressKick(1);
  assert.equal(wait(KICK_BUFFER - 0.01), true);
  assert.equal(wait(0.03), false);
  input.releasePointer(1);
  input.pressKick(1);
  assert.equal(input.read(null, true).kick, true, "a new press starts again");
  input.reset();
  assert.equal(input.read(null, true).kick, false, "a menu clears it");
});
