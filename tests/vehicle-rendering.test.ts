import test from "node:test";
import assert from "node:assert/strict";
import * as T from "three";
import { makeVehicle, preserveVehicleSlots } from "../src/vehicles.ts";
import { wreckVisuals } from "../src/wreck.ts";

test("destroying the first or middle car preserves surviving models, paint and warnings", () => {
  const entities = [{ id: 1 }, { id: 2 }, { id: 3 }],
    previous = entities.slice();
  const cars = [
    makeVehicle("sport", 0),
    makeVehicle("truck", 1),
    makeVehicle("van", 2),
  ];
  const warnings = entities.map(() => new T.Group());
  const truck = cars[1]!,
    van = cars[2]!,
    vanWarning = warnings[2]!;
  const scene = new T.Scene();
  scene.add(...cars, ...warnings);
  preserveVehicleSlots(previous, entities.slice(1), cars, warnings);
  assert.equal(cars[0], truck);
  assert.equal(cars[1], van);
  assert.equal(warnings[1], vanWarning);
  assert.equal(cars[0]!.userData.variant, "truck");
  preserveVehicleSlots(previous, [entities[2]!], cars, warnings);
  assert.equal(cars[0], van);
  assert.equal(warnings[0], vanWarning);
  assert.equal(scene.children.length, 2);
});

test("wreck shock waves expand then remove themselves", () => {
  const scene = new T.Scene(),
    fx = wreckVisuals(scene);
  fx.spawn(3, 5);
  assert.equal(scene.children.length, 1);
  const wave = scene.children[0]!.children[0]!;
  fx.draw(0.2, false);
  const scale = wave.scale.x;
  fx.draw(0.2, false);
  assert.ok(wave.scale.x > scale);
  fx.draw(0.5, false);
  assert.equal(scene.children.length, 0);
  fx.dispose();
});
