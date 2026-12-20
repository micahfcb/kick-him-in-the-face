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

test("running clears the ground and preserves finite joint poses at every speed", () => {
  const { body, mesh, animate } = player();
  for (const backwards of [false, true]) {
    for (const intensity of [0, 0.2, 0.5, 1]) {
      let airborne = false;
      for (let i = 0; i < 64; i++) {
        animate((i * Math.PI) / 32, true, 0, backwards, intensity);
        body.updateMatrixWorld(true);
        const bounds = new Box3().setFromObject(body, true);
        assert.ok(bounds.min.y > -0.035, `boot below pitch: ${bounds.min.y}`);
        airborne ||= bounds.min.y > 0.025;
        for (const bone of mesh.skeleton.bones)
          assert.ok(bone.matrixWorld.elements.every(Number.isFinite));
      }
      if (intensity === 1)
        assert.ok(airborne, "a running stride has a flight phase");
    }
  }
});

test("athletic tailoring keeps shoulders narrow and preserves external placement", () => {
  const { body, mesh, animate } = player();
  const positions = mesh.geometry.attributes.position;
  let shoulderWidth = 0;
  for (let i = 0; i < positions.count; i++) {
    if (positions.getY(i) > 1.6 && positions.getY(i) < 1.75)
      shoulderWidth = Math.max(shoulderWidth, Math.abs(positions.getX(i)) * 2);
  }
  assert.ok(
    shoulderWidth > 0.53 && shoulderWidth < 0.66,
    String(shoulderWidth),
  );
  body.position.set(3, 4, 5);
  body.rotation.set(0.1, 2, 0.2);
  animate(2.3, true, 0.7, true, 0.45);
  assert.deepEqual(body.position.toArray(), [3, 4, 5]);
  assert.deepEqual(body.rotation.toArray(), [0.1, 2, 0.2, "YXZ"]);
});

test("a direction change preserves each ankle and blends the torso without a pose jump", async () => {
  const { gait, advanceGait } = await import("../src/motion.ts");
  const { body, mesh, animate } = player();
  const ankleBones = mesh.skeleton.bones.filter((bone) => bone.name === "Ankle");
  const before = ankleBones.map(() => new Vector3());
  const after = new Vector3();
  for (let k = 0; k < 128; k++) {
    const pose = gait(k * Math.PI / 64);
    pose.initialized = true;
    pose.strength = 1;
    animate(pose.phase, true, 0, pose.direction, pose.strength);
    body.updateMatrixWorld(true);
    ankleBones.forEach((bone, i) => bone.getWorldPosition(before[i]));
    advanceGait(pose, 0, 0.00578, 0, -1, 0.001, true);
    animate(pose.phase, true, 0, pose.direction, pose.strength);
    body.updateMatrixWorld(true);
    ankleBones.forEach((bone, i) => {
      bone.getWorldPosition(after);
      assert.ok(after.distanceTo(before[i]) < 0.01, `ankle jumped ${after.distanceTo(before[i])}`);
    });
  }
});
