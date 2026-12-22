import assert from "node:assert/strict";
import test from "node:test";
import { createGame, step } from "../src/game.ts";
import type { Car, Game } from "../src/game.ts";
import { BODY, vehicleGap } from "../src/game/vehicle-body.ts";
import { makeVehicle } from "../src/vehicles.ts";

const TICK = 1 / 90;
const idle = { x: 0, z: 0, kick: false, chase: false };
const variants = ["sport", "truck", "van"] as const;
/** A red vehicle at the center that drives north, and the child beside it. */
function meet(variant: Car["variant"], x: number, z: number, warning = 0): Game {
  const g = createGame(1);
  g.players.slice(1).forEach((p, i) => Object.assign(p, { x: 60 + i * 2, z: -60, freeze: 999 }));
  Object.assign(g.players[0], { x: 50, z: 50 });
  g.pickups = [];
  g.goal = null;
  g.goals = [];
  g.cars = [{ variant, x: 0, z: 0, dx: 0, dz: -1, warning, target: 1 }];
  if (warning === 0) {
    // Use up the first warning for a runner who comes near.
    Object.assign(g.players[0], { x: 8, z: 0 });
    step(g, idle, TICK);
    Object.assign(g.cars[0], { x: 0, z: 0, dx: 0, dz: -1, warning: 0 });
  }
  Object.assign(g.players[0], { x, z });
  return g;
}

test("the body that counts is just inside the picture of each vehicle", () => {
  for (const v of variants) {
    const model = makeVehicle(v);
    model.computeBoundingBox();
    const { min, max } = model.boundingBox!;
    assert.ok(Math.abs(BODY[v].length - Math.min(-min.z, max.z)) < 0.1, `${v} length`);
    assert.ok(Math.abs(BODY[v].width - max.x) < 0.05, `${v} width`);
  }
});

test("a red vehicle hits with its nose, tail and side, and a near miss is a miss", () => {
  for (const v of variants) {
    const { length, width } = BODY[v];
    const out = (x: number, z: number) => {
      const g = meet(v, x, z);
      step(g, idle, TICK);
      return !g.players[0].alive;
    };
    assert.ok(out(0, -length - 0.15), `${v} nose`);
    assert.ok(out(0, length + 0.15), `${v} tail`);
    assert.ok(out(width + 0.15, 0), `${v} side`);
    assert.ok(!out(0, -length - 0.4), `${v} just past the nose`);
    assert.ok(!out(width + 0.4, 0), `${v} just past the side`);
    assert.ok(!out(width + 0.1, -length - 0.1), `${v} past the corner`);
  }
});

test("an amber vehicle rolls back and is clear of the runner before it turns red", () => {
  for (const v of variants)
    for (const [x, z] of [[0, -2], [0, 2], [1.2, 0], [0, 0], [0.5, -1]]) {
      const g = meet(v, x, z, 0.2),
        car = g.cars[0],
        p = g.players[0];
      let t = 0;
      while (car.warning > 0 && t < 5) {
        step(g, idle, TICK);
        t += TICK;
        assert.ok(p.alive, `${v} at ${x}, ${z}`);
      }
      assert.equal(car.warning, 0, "it does turn red");
      assert.ok(vehicleGap(car, p) >= 1.15, `${v} leaves room: ${vehicleGap(car, p)}`);
      for (let i = 0; i < 27; i++) step(g, idle, TICK);
      assert.ok(p.alive, "time to react after it turns red");
    }
});

test("a vehicle that thaws against a runner warns again", () => {
  const g = meet("truck", 0, -2);
  g.ice = 0.1;
  for (let i = 0; i < 20; i++) step(g, idle, TICK);
  assert.ok(g.players[0].alive);
  assert.ok(g.cars[0].warning > 0);
});

test("size, shield, Giant and Ghost work with the longer body", () => {
  const giant = meet("van", 0, -BODY.van.length - 0.5);
  giant.players[0].grow = 5;
  step(giant, idle, TICK);
  assert.ok(giant.players[0].alive);
  assert.equal(giant.players[0].grow, 0, "a bigger body is touched and Giant absorbs it");
  const tiny = meet("van", 0, -BODY.van.length - 0.15);
  tiny.players[0].shrink = 5;
  step(tiny, idle, TICK);
  assert.ok(tiny.players[0].alive, "a small body slips by");
  const shield = meet("truck", 0, -2);
  shield.players[0].shield = true;
  step(shield, idle, TICK);
  assert.ok(shield.players[0].alive && !shield.players[0].shield && shield.cars[0].warning > 0);
  const ghost = meet("truck", 0, 0);
  ghost.players[0].ghost = 5;
  step(ghost, idle, TICK);
  assert.ok(ghost.players[0].alive);
});
