import test from "node:test";
import assert from "node:assert/strict";
import { wheelArc, wheelInput } from "../src/wheel.ts";
import { inverseTurn } from "../src/orientation.ts";

test("held wheel runs straight, turns both ways, and reverses upside down", () => {
  assert.deepEqual(wheelInput(0), { x: 0, z: -1 });
  assert.deepEqual(wheelInput(Math.PI), { x: 0, z: 1 });
  assert.deepEqual(wheelInput(-Math.PI), { x: 0, z: 1 });
  assert.ok(wheelInput(Math.PI / 4).x > 0);
  assert.ok(wheelInput(-Math.PI / 4).x < 0);
  assert.ok(wheelInput(Math.PI / 4).z < 0);
});
test("drag arc crosses atan seam continuously and supports a full revolution", () => {
  assert.ok(Math.abs(wheelArc(3.1, -3.1) - (2 * Math.PI - 6.2)) < 1e-9);
  assert.ok(wheelArc(-3.1, 3.1) < 0);
  assert.deepEqual(wheelInput(2 * Math.PI), { x: 0, z: -1 });
});
test("wheel drag remaps to the same local direction after landscape rotation", () => {
  assert.equal(inverseTurn(0, 10, 90).x, 10);
  assert.equal(Math.abs(inverseTurn(0, 10, 90).y), 0);
  assert.deepEqual(inverseTurn(0, -10, -90), { x: 10, y: 0 });
});
