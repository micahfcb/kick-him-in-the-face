import test from "node:test";
import assert from "node:assert/strict";
import * as T from "three";
import { aerialVisuals, BURN } from "../src/aerial.ts";
import { ground } from "../src/field.ts";
import { createGame, LASER_RADIUS } from "../src/game.ts";
import { actionKit } from "../src/scene/action-kit.ts";

function sky() {
  const scene = new T.Scene(),
    visuals = aerialVisuals(scene),
    game = createGame(),
    m = new T.Matrix4();
  const mesh = (name: string) => scene.getObjectByName(name) as T.InstancedMesh;
  return {
    game,
    mesh,
    draw(elapsed = 0, reduce = true) {
      visuals.draw(game, elapsed, reduce);
      actionKit(scene).flush();
    },
    at(name: string, i = 0) {
      mesh(name).getMatrixAt(i, m);
      return new T.Vector3().setFromMatrixPosition(m);
    },
    /** Radius of every ring around a point. */
    rings(x: number, z: number) {
      const found: number[] = [];
      for (let i = 0; i < mesh("hoops").count; i++) {
        mesh("hoops").getMatrixAt(i, m);
        if (m.elements[12] === x && m.elements[14] === z) found.push(m.elements[0]!);
      }
      return found;
    },
  };
}

test("aircraft follow world altitude; traps follow ground-relative altitude", () => {
  const { game, draw, at, mesh } = sky();
  game.flights = [{ x: 4, z: -12, y: 17, dx: 1, dz: 0 }];
  game.shots = [{ x: 2, z: 6, y: 3, tx: 9, tz: 8, kind: "trap", remaining: 0.5, duration: 1 }];
  draw();
  assert.equal(at("plane").y, 17);
  assert.ok(Math.abs(at("bomb").y - ground(2, 6) - 3) < 0.5);
  game.flights = [];
  game.shots = [];
  draw(1);
  assert.equal(mesh("plane").count + mesh("bomb").count + mesh("lights").count, 0);
});

test("the laser marks its exact circle, and a second ring closes in on it as a clock", () => {
  const { game, draw, rings, mesh } = sky();
  const shot = { x: 0, z: 0, y: 15, tx: 5, tz: -8, kind: "laser" as const, remaining: 3, duration: 3 };
  game.shots = [shot];
  let last = Infinity;
  for (const remaining of [3, 2, 1, BURN + 0.01]) {
    shot.remaining = remaining;
    draw();
    const [circle, , clock] = rings(5, -8);
    assert.ok(Math.abs(circle! - LASER_RADIUS) < 1e-5);
    assert.ok(clock! < last && clock! >= LASER_RADIUS);
    last = clock!;
  }
  assert.ok(last - LASER_RADIUS < 0.1);
  const lights = mesh("lights").count;
  shot.remaining = BURN;
  draw();
  assert.ok(mesh("lights").count < lights && mesh("cards").count > 0, "calm: a plain red ray without light");
  draw(0, false);
  assert.ok(mesh("lights").count > lights, "the ray itself is brighter than its warning");
});
