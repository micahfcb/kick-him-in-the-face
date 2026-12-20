import test from "node:test";
import assert from "node:assert/strict";
import * as T from "three";
import { conformRing } from "../src/field-surface.ts";
import { ground } from "../src/field.ts";

test("moving rings remain above rolling turf after rotation and horizontal scaling", () => {
  const parent = new T.Group();
  const ring = new T.Mesh(new T.RingGeometry(4.8, 5, 40));
  ring.rotation.x = -Math.PI / 2;
  parent.add(ring);
  for (const [x, z, base, scale, yaw] of [
    [11, 43, 0, 1, 0],
    [-8, -31, 1.1, 1.25, 0.6],
    [28, 72, -0.3, 0.9, -1],
  ]) {
    parent.position.set(x!, base!, z!);
    parent.rotation.y = yaw!;
    ring.scale.set(scale!, scale!, 1);
    ring.position.y = 0.065;
    conformRing(ring, x!, z!, scale!, base!, yaw!);
    parent.updateMatrixWorld(true);
    const points = ring.geometry.getAttribute("position"),
      v = new T.Vector3();
    for (let i = 0; i < points.count; i++) {
      v.fromBufferAttribute(points, i).applyMatrix4(ring.matrixWorld);
      assert.ok(Math.abs(v.y - ground(v.x, v.z) - 0.065) < 0.00001);
    }
  }
});
