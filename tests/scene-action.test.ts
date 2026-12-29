import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as T from "three";
import { createGame, type Car, type Game, type Pickup } from "../src/game.ts";
import { rigValue } from "../src/scene/vehicle-rig.ts";
import { showView, SLOW_TIME } from "../src/scene/action-show.ts";
import { COLUMNS, POWER_IDS, POWER_SHEET, ROWS, SIZE } from "../src/scene/action-icons.ts";
import { ATLAS, cell, loadPowerSheet, powerAt } from "../src/scene/action-atlas.ts";
import { powerCrop } from "../src/power-art.ts";
import { powerMenu } from "../src/ui/powerText.ts";
import { followCamera } from "../src/scene/camera.ts";
import type { Frame } from "../src/scene/frame.ts";
import { moodFor } from "../src/scene/mood.ts";
import { STEPS } from "../src/scene/quality.ts";
import { shadowMaterials } from "../src/scene/shadows.ts";
import { car, count, stage } from "./scene-stage.ts";

test("a busy round adds no models after the first frame", () => {
  const { scene, game, draw, cars } = stage();
  game.cars.push(car(0, 50, "sport"), car(6, 50, "truck"), car(-6, 50, "van"));
  draw();
  const before = count(scene);
  for (let i = 0; i < 300; i++) {
    const p = game.players[1 + (i % 15)]!;
    p.x = (i % 9) * 4 - 16;
    p.z = 40 + (i % 5) * 5;
    p.grow = i % 3 ? 1 : 0;
    p.alive = i % 40 < 30;
    if (i % 20 === 0) {
      game.cars.shift();
      game.cars.push(car(i % 7, 45, (["sport", "van"] as const)[i % 2]));
      game.pickups.push({ x: i % 13, z: 55, kind: "gift" });
    }
    draw();
  }
  assert.equal(count(scene), before);
  assert.equal(cars.rigs.size, game.cars.length);
});

test("a wrecked car leaves the model, paint and sign of the others alone", () => {
  const { game, draw, cars } = stage();
  const [first, truck, van] = [
    car(0, 50, "sport"),
    car(6, 50, "truck"),
    car(-6, 50, "van"),
  ];
  game.cars.push(first!, truck!, van!);
  draw();
  const look = (c: Car) => {
    const rig = cars.rigs.get(c)!;
    return [rig, rig.variant, rig.paint.getHexString(), rig.x];
  };
  const before = [look(truck!), look(van!)];
  game.cars.splice(0, 1);
  draw();
  assert.deepEqual([look(truck!), look(van!)], before);
  game.cars.splice(0, 1);
  draw();
  assert.deepEqual(look(van!), before[1]);
  assert.equal(cars.rigs.size, 1);
});

test("collecting a present never turns or moves the others", () => {
  const { game, draw, batch } = stage();
  const gift = (x: number, z: number): Pickup => ({ x, z, kind: "gift" });
  const [a, b, c] = [gift(-3, 56), gift(3, 55), gift(0, 52)];
  const matrices = () => {
    const mesh = batch("gift"),
      m = new T.Matrix4(),
      found = new Map<string, number[]>();
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, m);
      found.set(
        `${m.elements[12]!.toFixed(2)},${m.elements[14]!.toFixed(2)}`,
        m.elements.slice(),
      );
    }
    return found;
  };
  game.pickups = [a!, b!, c!];
  draw();
  const before = matrices();
  assert.equal(before.size, 3);
  game.pickups.shift();
  draw();
  const after = matrices();
  assert.equal(after.size, 2);
  for (const [key, matrix] of after) assert.deepEqual(matrix, before.get(key));
});

test("bursts never hold more than 96 particles", () => {
  const { particles, draw, batch } = stage();
  for (let i = 0; i < 50; i++) particles.burst(0, 60, "#ffffff", 24);
  draw(0.001);
  assert.equal(batch("particles").count, 96);
  for (let i = 0; i < 60; i++) draw(0.05);
  assert.equal(batch("particles").count, 0);
});

test("a turn reaches the view within a tenth of a second", () => {
  const game = createGame();
  const view = followCamera();
  view.resize(1280, 800);
  const hero = game.players[0]!,
    look = new T.Vector3();
  const lag = () => {
    view.camera.getWorldDirection(look);
    const facing = Math.atan2(look.x, -look.z);
    return Math.abs(game.yaw - facing);
  };
  view.update(game, hero, 1 / 60, false, 1280, 800);
  const rest = lag();
  // The sharpest manual turn, held for one second.
  for (let i = 0; i < 60; i++) {
    game.yaw += 1.5 / 60;
    view.update(game, hero, 1 / 60, false, 1280, 800);
  }
  assert.ok(lag() - rest < T.MathUtils.degToRad(3), `${lag() - rest} rad behind`);
  for (let i = 0; i < 6; i++)
    view.update(game, hero, 1 / 60, false, 1280, 800);
  assert.ok(lag() - rest < T.MathUtils.degToRad(0.2));
});

test("the camera lives without reduced motion and stays still with it", () => {
  const shot = (reduce: boolean) => {
    const game = createGame(),
      view = followCamera(),
      hero = game.players[0]!;
    view.resize(1280, 800);
    view.update(game, hero, 1 / 60, reduce, 1280, 800);
    const rest = view.camera.position.clone(),
      facing = view.camera.getWorldDirection(new T.Vector3());
    game.events.push({ kind: "out", x: 0, z: 50, player: 3, source: 0, text: "" });
    view.update(game, hero, 1 / 60, reduce, 1280, 800);
    game.events.length = 0;
    const moved = view.camera.position.distanceTo(rest),
      turned = view.camera.getWorldDirection(new T.Vector3()).angleTo(facing);
    for (let i = 0; i < 60; i++) view.update(game, hero, 1 / 60, reduce, 1280, 800);
    return { moved, turned, back: view.camera.position.distanceTo(rest), fov: view.camera.fov };
  };
  const live = shot(false);
  assert.ok(live.moved > 0.1 && live.moved < 0.8, `${live.moved}`);
  assert.ok(live.turned < 0.002, "a punch never turns the view");
  assert.ok(live.back < 1e-6);
  assert.equal(live.fov, 55);
  const calm = shot(true);
  assert.equal(calm.moved, 0);
  assert.equal(calm.back, 0);
});

/** The show with players that only remember where they stand. */
function theatre(reduce = false) {
  const { scene, particles } = stage(),
    game = createGame(),
    camera = new T.PerspectiveCamera(55, 1.6, 0.1, 360),
    show = showView(scene, particles, shadowMaterials());
  const stood = new Map<number, { x: number; y: number; z: number; act: string }>();
  const actors = game.players.map((p) => ({
    stand: (x: number, y: number, z: number) => stood.set(p.id, { x, y, z, act: "" }),
    act: (name: string) => (stood.get(p.id)!.act = name),
    grip: (out: T.Vector3) => out.set(0, 5, 0),
  }));
  const frame = {
    game, dt: 1 / 60, elapsed: 0, reduce, hero: game.players[0]!, camera, frustum: new T.Frustum(),
    width: 1280, height: 800, detail: STEPS[0]!, mood: moodFor(0), show: null,
  } as Frame;
  const draw = () => {
    show.begin(frame);
    show.draw(frame, actors as unknown as Parameters<typeof show.draw>[1]);
    particles.draw(frame);
    game.events.length = 0;
  };
  return { scene, game, frame, show, stood, draw, camera };
}
const out = (game: Game, player: number, source: number) =>
  game.events.push({ kind: "out", x: 0, z: 0, player, source, text: "" });

test("a great hit slows the match for at most 0.4 s of real time, once per chain", () => {
  const { game, show, draw, frame } = theatre();
  assert.ok(SLOW_TIME <= 0.4);
  draw();
  out(game, 4, 3);
  draw();
  assert.equal(show.tempo(), 1, "a hit by a rival does not slow the match");
  let slow = 0;
  // Six knockouts within 1.8 seconds.
  for (let i = 0; i < 110; i++) {
    if (i % 18 === 0) out(game, 1 + i / 18, 0);
    draw();
    assert.ok(show.tempo() >= 0.2);
    if (show.tempo() < 1) slow += frame.dt;
  }
  assert.ok(slow > 0.2 && slow <= 0.4, `${slow} s`);
});

test("the podium holds the best three, and a child that lost is still there", () => {
  for (const reduce of [false, true]) {
    const { game, frame, stood, draw, scene, camera } = theatre(reduce);
    game.players.forEach((p) => (p.score = p.id * 10));
    game.winner = 15;
    frame.show = { cup: true, age: 3 };
    draw();
    const height = (id: number) => stood.get(id)!.y;
    assert.ok(height(15) > height(14) && height(14) > height(13));
    assert.equal(stood.get(15)!.act, "trophy");
    assert.ok(["clap", "cheer"].includes(stood.get(0)!.act));
    assert.ok(scene.getObjectByName("trophy")!.visible);
    // Paper falls behind everybody on stage, never before a face.
    const paper = scene.getObjectByName("confetti") as T.InstancedMesh,
      rear = Math.min(...[...stood.values()].map((at) => at.z));
    for (let i = 0; i < paper.count; i++) assert.ok(paper.instanceMatrix.array[i * 16 + 14]! < rear);
    // The winner stands in the middle of the free left part.
    const p = new T.Vector3(stood.get(15)!.x, height(15) + 1, game.players[15]!.z);
    camera.updateMatrixWorld();
    p.project(camera);
    assert.ok(p.x < -0.2 && p.x > -0.9, `x ${p.x}`);
    assert.ok(Math.abs(p.y) < 0.7, `y ${p.y}`);
    frame.show = null;
    draw();
    assert.ok(!scene.getObjectByName("trophy")!.visible && !scene.getObjectByName("confetti")!.visible);
    assert.ok(!camera.view?.enabled);
  }
});

test("champions with equal scores share the top step, and each holds a cup", () => {
  const { game, frame, stood, draw, scene } = theatre();
  const cups = () => (scene.getObjectByName("trophy") as T.InstancedMesh).count;
  game.winner = 0;
  frame.show = { cup: true, age: 3 };
  game.players.forEach((p) => (p.score = [90, 40, 90][p.id] ?? 10));
  draw();
  assert.equal(stood.get(0)!.y, stood.get(2)!.y);
  assert.ok(stood.get(1)!.y < stood.get(0)!.y);
  assert.deepEqual([0, 1, 2].map((id) => stood.get(id)!.act), ["trophy", "wave", "trophy"]);
  assert.equal(cups(), 2);
  // A shared second place gets no cup, but the same step.
  game.players.forEach((p) => (p.score = [90, 40, 40][p.id] ?? 10));
  draw();
  assert.equal(stood.get(1)!.y, stood.get(2)!.y);
  assert.equal(cups(), 1);
});

test("the child and the winner stay inside the free area of both result layouts", () => {
  for (const [width, height, free] of [[1280, 800, 514], [1024, 600, 406]] as const)
    for (const cup of [true, false]) {
      const { game, frame, stood, draw, camera } = theatre();
      game.players.forEach((p) => (p.score = p.id * 10));
      game.winner = 15;
      Object.assign(frame, { width, height });
      camera.aspect = width / height;
      for (let age = 1.5; age < 24; age += 0.5) {
        frame.show = { cup, age };
        frame.elapsed = age;
        camera.position.set(0, 9, 80);
        draw();
        camera.updateMatrixWorld();
        for (const id of [0, 15]) {
          const at = stood.get(id)!;
          // Half an arm span to each side, and from the feet to the trophy.
          for (const [dx, dy] of [[-0.6, 1.6], [0.6, 1.6], [0, 0], [0, cup && id ? 3.6 : 2.5]] as const) {
            const p = new T.Vector3(at.x + dx, at.y + dy, at.z).project(camera);
            const px = ((p.x + 1) / 2) * width;
            assert.ok(px > 4 && px < free, `${width} ${cup} player ${id} at ${age}: x ${px}`);
            assert.ok(Math.abs(p.y) < 0.99, `${width} ${cup} player ${id} at ${age}: y ${p.y}`);
          }
        }
      }
    }
});

test("a stalled decode or missing power sheet cannot hold kickoff", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const image = { decode: () => new Promise<void>(() => {}) } as HTMLImageElement;
  const ready = loadPowerSheet(image);
  assert.equal(image.src, POWER_SHEET);
  image.onload!(new Event("load"));
  t.mock.timers.tick(100);
  assert.equal(await ready, image);

  const missing = loadPowerSheet(image);
  image.onerror!(new Event("error"));
  assert.equal(await missing, null);

  const stalled = loadPowerSheet(image);
  t.mock.timers.tick(4000);
  assert.equal(await stalled, null);
});

test("the power pictures on the pitch are the ones from the menu", () => {
  assert.deepEqual(POWER_IDS, powerMenu.map((power) => power.id));
  assert.equal(new Set(POWER_IDS).size, 20);
  assert.ok(ATLAS.used <= ATLAS.rows * ATLAS.columns);
  const sheet = readFileSync(new URL(POWER_SHEET));
  assert.ok(sheet.length <= 120_000);
  // Extended WebP stores width and height minus one as little-endian 24-bit integers.
  assert.equal(sheet.toString("ascii", 8, 16), "WEBPVP8X");
  assert.equal(sheet.readUIntLE(24, 3) + 1, SIZE * COLUMNS);
  assert.equal(sheet.readUIntLE(27, 3) + 1, SIZE * ROWS);
  powerMenu.forEach(({ id }, i) => {
    const menu = powerCrop(id);
    assert.deepEqual(menu, [(i % 5) * SIZE, Math.floor(i / 5) * SIZE, SIZE, SIZE], id);
    assert.deepEqual(powerAt(cell(`power-${id}`)), menu, id);
  });
});

test("the state of a vehicle survives its packing into one number", () => {
  const value = rigValue(0.5, 0.1, 1);
  assert.equal(value, Math.fround(value), "exact in the 32-bit attribute");
  assert.equal(Math.floor(value / 65536), 100);
  assert.equal(Math.floor(rigValue(0, 0, 2) / 65536), 200);
});
