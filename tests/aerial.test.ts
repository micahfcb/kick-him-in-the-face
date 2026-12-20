import test from "node:test";
import assert from "node:assert/strict";
import * as T from "three";
import { aerialVisuals } from "../src/aerial.ts";
import { createGame, LASER_RADIUS } from "../src/game.ts";
import { ground } from "../src/field.ts";

test("aircraft follow world altitude; traps follow ground-relative altitude", () => {
  const scene = new T.Scene(),
    visuals = aerialVisuals(scene),
    game = createGame();
  game.flights = [{ x: 4, z: -12, y: 17, dx: 1, dz: 0 }];
  game.shots = [
    {
      x: 2,
      z: 6,
      y: 3,
      tx: 9,
      tz: 8,
      kind: "trap",
      remaining: 0.5,
      duration: 1,
    },
  ];
  visuals.draw(game, 0, true);
  assert.equal(scene.children[0]!.position.y, 17);
  assert.equal(scene.getObjectByName("trap")!.position.y, ground(2, 6) + 3);
  assert.equal(scene.getObjectByName("beam")!.visible, false);
  const count = scene.children.length;
  visuals.draw(game, 1, true);
  assert.equal(
    scene.children.length,
    count,
    "steady flight reuses render objects",
  );
  game.flights = [];
  game.shots = [];
  visuals.draw(game, 1, true);
  assert.ok(scene.children.every((child) => !child.visible));
});

test("laser warns at the exact fixed landing radius before switching on", () => {
  const scene = new T.Scene(),
    visuals = aerialVisuals(scene),
    game = createGame();
  game.flights = [];
  game.shots = [
    {
      x: 0,
      z: 0,
      y: 15,
      tx: 5,
      tz: -8,
      kind: "laser",
      remaining: 1,
      duration: 3,
    },
  ];
  visuals.draw(game, 0, true);
  const warning = scene.getObjectByName("warning")!,
    beam = scene.getObjectByName("beam") as T.Mesh<
      T.BufferGeometry,
      T.MeshBasicMaterial
    >;
  assert.equal(warning.position.x, 5);
  assert.equal(warning.position.z, -8);
  assert.equal(warning.scale.x, LASER_RADIUS);
  assert.equal(beam.material.opacity, 0.16);
  game.shots[0]!.remaining = 0.45;
  visuals.draw(game, 0, true);
  assert.equal(beam.material.opacity, 0.78);
  assert.equal(beam.scale.x, 1);
});
