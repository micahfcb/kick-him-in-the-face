import test from "node:test";
import assert from "node:assert/strict";
import * as T from "three";
import { createEnvironment } from "../src/environment.ts";
import { arenaRadius, ground } from "../src/field.ts";

test("all 24 fields use exact rolling ground and keep every architecture piece outside play", () => {
  for (let city = 0; city < 24; city++) {
    const env = createEnvironment(city);
    const positions = env.terrain.geometry.getAttribute("position");
    for (let i = 0; i < positions.count; i += 37)
      assert.ok(
        Math.abs(
          positions.getY(i) - ground(positions.getX(i), positions.getZ(i)),
        ) < 0.00001,
      );
    assert.equal(env.scenery.castShadow, false);
    assert.equal(
      env.group.children.length,
      3,
      "one turf mesh, markings, and perimeter batch",
    );
    env.group.updateMatrixWorld(true);
    const matrix = new T.Matrix4(),
      position = new T.Vector3(),
      scale = new T.Vector3(),
      rotation = new T.Quaternion();
    for (let i = 0; i < env.scenery.count; i++) {
      env.scenery.getMatrixAt(i, matrix);
      matrix.premultiply(env.scenery.matrixWorld);
      matrix.decompose(position, rotation, scale);
      assert.ok(
        Math.hypot(position.x, position.z) - Math.hypot(scale.x, scale.z) / 2 >
          arenaRadius + 23,
        `city${city} piece${i} lies beyond the follow camera`,
      );
    }
    const markings = env.group.children[1] as T.Mesh;
    const paint = markings.geometry.getAttribute("position");
    for (let i = 0; i < paint.count; i += 29)
      assert.ok(
        Math.abs(paint.getY(i) - ground(paint.getX(i), paint.getZ(i)) - 0.035) <
          0.00001,
      );
    env.dispose();
    assert.equal(env.group.children.length, 0);
  }
});
