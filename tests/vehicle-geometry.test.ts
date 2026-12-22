import test from "node:test";
import assert from "node:assert/strict";
import * as T from "three";
import { makeAircraft, makeVehicle, WHEEL_RADIUS } from "../src/vehicles.ts";
import { PART } from "../src/scene/action-model.ts";

const kinds = (g: T.BufferGeometry) => {
  const finish = g.getAttribute("finish");
  return Array.from({ length: finish.count }, (_, i) => finish.getY(i));
};

test("vehicles are one model with four round wheels, eyes and brows", () => {
  for (const variant of ["sport", "truck", "van"] as const) {
    const g = makeVehicle(variant),
      kind = kinds(g),
      position = g.getAttribute("position"),
      axle = g.getAttribute("axle");
    assert.ok(g.index!.count / 3 < 7000, `${variant} has ${g.index!.count / 3} triangles`);
    for (const part of ["brow", "eye", "beacon"] as const) assert.ok(kind.includes(PART[part]), `${variant} ${part}`);
    const axles = new Set<string>();
    let low = Infinity,
      wide = 0;
    kind.forEach((k, i) => {
      if (k !== PART.wheel) return;
      axles.add(`${Math.sign(position.getX(i))} ${axle.getY(i).toFixed(2)}`);
      low = Math.min(low, position.getY(i));
      wide = Math.max(wide, Math.hypot(position.getY(i) - axle.getX(i), position.getZ(i) - axle.getY(i)));
    });
    assert.equal(axles.size, 4, variant);
    // The tire that rolls in the shader is the tire that is drawn, on the grass.
    assert.ok(Math.abs(wide - WHEEL_RADIUS[variant]) < 0.08, `${variant} ${wide}`);
    assert.ok(Math.abs(low) < 0.08, `${variant} stands at ${low}`);
  }
});

test("the light and the visible side of every face of the plane agree", () => {
  const g = makeAircraft(),
    position = g.getAttribute("position"),
    normal = g.getAttribute("normal"),
    index = g.index!;
  assert.ok(kinds(g).includes(PART.propeller));
  const corner = [0, 1, 2].map(() => new T.Vector3()),
    light = new T.Vector3(),
    n = new T.Vector3(),
    face = new T.Vector3();
  let wrong = 0;
  for (let i = 0; i < index.count; i += 3) {
    light.set(0, 0, 0);
    corner.forEach((c, k) => {
      c.fromBufferAttribute(position, index.getX(i + k));
      light.add(n.fromBufferAttribute(normal, index.getX(i + k)));
      assert.ok(Math.abs(n.length() - 1) < 0.01);
    });
    face.crossVectors(corner[1]!.sub(corner[0]!), corner[2]!.sub(corner[0]!));
    if (face.dot(light) < -1e-6) wrong++;
  }
  assert.ok(wrong < index.count / 300, `${wrong} faces show their inside`);
});
