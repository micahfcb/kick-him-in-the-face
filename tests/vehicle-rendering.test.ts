import test from "node:test";
import assert from "node:assert/strict";
import * as T from "three";
import { car, count, stage } from "./scene-stage.ts";
import { wreckVisuals } from "../src/wreck.ts";

test("a wreck shows at once, ends within 1.5 s and leaves nothing behind", () => {
  const { scene, particles, draw, batch } = stage();
  const wrecks = wreckVisuals(particles);
  draw();
  const models = count(scene);
  for (let i = 0; i < 40; i++) {
    wrecks.spawn(i, 50);
    draw();
    assert.ok(batch("spikes").count > 0);
  }
  for (let i = 0; i < 90; i++) draw();
  assert.equal(particles.fx.size, 0);
  assert.equal(batch("spikes").count, 0);
  assert.equal(count(scene), models, "effects never add models");
});

test("three states, three looks: amber waits, red hunts, ice stands in a block", () => {
  const { game, draw, batch } = stage();
  const c = car(0, 50, "sport");
  c.warning = 2;
  game.cars.push(c);
  draw();
  const alarm = () => Math.floor(batch("sport").geometry.getAttribute("instanceValue").array[0]! / 65536);
  assert.equal(alarm(), 0);
  c.warning = 0;
  for (let i = 0; i < 60; i++) draw();
  assert.ok(alarm() > 95, `${alarm()}`);
  assert.equal(batch("iceBlocks").count, 0);
  game.ice = 3;
  draw();
  assert.equal(alarm(), 200);
  assert.equal(batch("iceBlocks").count, 1);
});

test("the body and its silhouette always hold the same copies", () => {
  const { game, draw, batch } = stage();
  game.cars.push(car(0, 50, "truck"), car(5, 50, "truck"));
  draw();
  const a = new T.Matrix4(),
    b = new T.Matrix4();
  assert.equal(batch("truck").count, 2);
  for (let i = 0; i < 2; i++) {
    batch("truck").getMatrixAt(i, a);
    batch("truckInk").getMatrixAt(i, b);
    assert.deepEqual(a.elements, b.elements);
  }
});

test("a vehicle between the viewer and the player loses its sign, not its danger ring", () => {
  const { game, draw, batch, view } = stage();
  const hero = game.players[0]!;
  draw();
  const eye = view.camera.position;
  const c = car((hero.x + eye.x) / 2, (hero.z + eye.z) / 2, "truck");
  draw();
  const signs = batch("signs").count,
    rings = batch("hoops").count;
  game.cars.push(c);
  draw();
  assert.equal(batch("signs").count, signs);
  assert.ok(batch("hoops").count > rings);
  Object.assign(c, { x: hero.x, z: hero.z - 12 });
  draw();
  assert.equal(batch("signs").count, signs + 1);
});
