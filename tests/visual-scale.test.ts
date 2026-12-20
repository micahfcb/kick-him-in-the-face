import test from "node:test";
import assert from "node:assert/strict";
import {
  BALL_RADIUS,
  BALL_MODEL_RADIUS,
  ballRenderScale,
} from "../src/visual-scale.ts";

test("normal football is proportioned to the athlete; giant power stays large", () => {
  assert.ok((BALL_RADIUS * 2) / 2.246 < 0.18);
  assert.ok((BALL_RADIUS * 2) / 2.246 > 0.17);
  assert.equal(BALL_MODEL_RADIUS * ballRenderScale(false), BALL_RADIUS);
  assert.ok(BALL_MODEL_RADIUS * ballRenderScale(true) > BALL_RADIUS * 2.5);
});
