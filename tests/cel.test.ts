import test from "node:test";
import assert from "node:assert/strict";
import * as T from "three";
import { cel, installInk } from "../src/cel.ts";
import { makeAthlete } from "../src/athlete.ts";

test("cel preserves the material and compiles independently for repeated light variants", () => {
  for (const material of [
    new T.MeshStandardMaterial(),
    new T.MeshLambertMaterial(),
  ]) {
    const prior = material.customProgramCacheKey();
    assert.equal(cel(material), material);
    const key = material.customProgramCacheKey();
    assert.notEqual(key, prior);
    assert.equal(cel(material).customProgramCacheKey(), key);
    for (let i = 0; i < 2; i++) {
      const shader = {
        vertexShader: "",
        fragmentShader: "#include <lights_fragment_end>",
        uniforms: {},
      };
      material.onBeforeCompile(shader as never, {} as T.WebGLRenderer);
      assert.equal(shader.fragmentShader.match(/float inkBand/g)?.length, 1);
      assert.ok(shader.fragmentShader.includes("reflectedLight.directDiffuse"));
    }
  }
});

test("silhouette follows the existing skeleton with a single extra draw and no shadow", () => {
  const rig = makeAthlete(0, "#ff681f", "#132849");
  const mesh = rig.body.children[0] as T.SkinnedMesh;
  const hull = mesh.getObjectByName("athleteInk") as T.SkinnedMesh;
  assert.ok(hull instanceof T.SkinnedMesh);
  assert.equal(hull.skeleton, mesh.skeleton);
  assert.equal(hull.geometry, mesh.geometry);
  assert.ok(hull.bindMatrix.equals(mesh.bindMatrix));
  assert.equal(hull.castShadow, false);
  assert.equal((hull.material as T.Material).depthWrite, false);
  assert.ok(hull.renderOrder > mesh.renderOrder);
  const count = mesh.children.length;
  installInk(mesh);
  assert.equal(mesh.children.length, count);
});
