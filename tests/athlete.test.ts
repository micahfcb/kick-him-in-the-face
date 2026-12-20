import test from "node:test";
import assert from "node:assert/strict";
import { Box3, SkinnedMesh, Vector3 } from "three";
import { makeAthlete } from "../src/athlete.ts";

function player(id = 0) {
  const rig = makeAthlete(id, "#ff681f", "#132849");
  const mesh = rig.body.children[0];
  assert.ok(mesh instanceof SkinnedMesh);
  rig.body.updateMatrixWorld(true);
  return { ...rig, mesh };
}

test("each player has one draw, normalized joint weights and a grounded stance", () => {
  for (let id = 0; id < 8; id++) {
    const { body, mesh } = player(id);
    assert.equal(body.children.length, 1);
    const bounds = new Box3().setFromObject(body, true);
    assert.ok(Math.abs(bounds.min.y) < 0.032, String(bounds.min.y));
    assert.ok(bounds.max.y > 2.15 && bounds.max.y < 2.4);
    const { position, skinIndex, skinWeight } = mesh.geometry.attributes;
    for (const a of Object.values(mesh.geometry.attributes)) {
      assert.ok(
        Array.from((a as { array: Float32Array }).array).every(Number.isFinite),
      );
    }
    const blended = new Set<string>();
    for (let i = 0; i < position.count; i++) {
      const w = skinWeight.getY(i);
      assert.ok(Math.abs(skinWeight.getX(i) + w - 1) < 0.0001);
      if (w > 0 && w < 1)
        blended.add(mesh.skeleton.bones[skinIndex.getY(i)].name);
    }
    for (const name of ["Elbow", "Knee", "Ankle", "Shoulder"])
      assert.ok(blended.has(name), name);
  }
});

test("the supporting foot stays planted through a kick at any point in the stride", () => {
  const { body, mesh, animate } = player();
  const { position } = mesh.geometry.attributes;
  const v = new Vector3();
  for (const backwards of [true, false])
    for (let k = 0; k < 24; k++) {
      animate((k * Math.PI) / 12, true, 1, backwards);
      body.updateMatrixWorld(true);
      const support = new Box3(),
        strike = new Box3();
      for (let i = 0; i < position.count; i++) {
        if (position.getY(i) > 0.15) continue;
        mesh.getVertexPosition(i, v);
        (position.getX(i) < 0 ? support : strike).expandByPoint(v);
      }
      assert.ok(Math.abs(support.min.y) < 0.025, String(support.min.y));
      assert.ok(strike.min.z < -0.93);
      assert.ok(strike.min.y > 0.45);
    }
});
