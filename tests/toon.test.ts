import test from "node:test";
import assert from "node:assert/strict";
import * as T from "three";
import { makeAthlete } from "../src/athlete.ts";
import { Batch, smoothShell } from "../src/scene/batch.ts";
import { inkMaterial, outline, toon, unlit } from "../src/scene/toon.ts";

test("materials with the same shader lines share one program", () => {
  const key = (m: T.Material) => m.customProgramCacheKey();
  assert.equal(
    key(toon({ color: "#ff0000", gloss: 1, glow: "#ffffff" })),
    key(toon({ color: "#00ff00", rim: 0 })),
  );
  assert.equal(key(unlit({ color: "#ff0000", glows: 1 })), key(unlit()));
  const wave = { place: "world.xyz += swayAt(world.xyz, 0.1);" };
  assert.notEqual(key(toon({ hooks: wave })), key(toon()));
  assert.equal(key(toon({ hooks: wave })), key(toon({ hooks: { ...wave } })));
});

test("see-through effects draw once and keep the glow channel clean", () => {
  const marker = unlit({ transparent: true, side: T.DoubleSide });
  assert.ok(marker.forceSinglePass && !marker.depthWrite);
  assert.equal(marker.blendSrcAlpha, T.ZeroFactor);
  assert.equal(unlit({ additive: true, glows: 1 }).blendSrc, T.OneFactor);
});

test("the silhouette follows the skeleton with one extra draw and no shadow", () => {
  const { mesh } = makeAthlete(0, "#ff681f", "#132849");
  const hull = mesh.getObjectByName("ink") as T.SkinnedMesh;
  assert.equal(hull.skeleton, mesh.skeleton);
  assert.equal(hull.geometry, mesh.geometry);
  assert.ok(hull.bindMatrix.equals(mesh.bindMatrix));
  assert.equal(hull.castShadow, false);
  assert.equal((hull.material as T.Material).depthWrite, false);
  assert.ok(hull.renderOrder > mesh.renderOrder);
  assert.equal(outline(mesh), hull, "a second call adds nothing");
});

test("an outlined batch keeps both draws in step, also after it grows", () => {
  const parent = new T.Group();
  const batch = new Batch(parent, new T.BoxGeometry(), toon(), 2, {
    name: "box",
    outline: inkMaterial(),
  });
  const hull = parent.getObjectByName("boxInk") as T.InstancedMesh;
  batch.begin();
  for (let i = 0; i < 5; i++) batch.add(new T.Matrix4());
  batch.end();
  assert.equal(hull.count, 5);
  assert.equal(hull.instanceMatrix, batch.mesh.instanceMatrix);
  batch.begin();
  batch.end();
  assert.equal(hull.visible, false);
});

test("a silhouette shell closes the hard edges of a model", () => {
  const shell = smoothShell(new T.BoxGeometry());
  assert.equal(shell.getAttribute("position").count, 8);
  assert.equal(shell.index!.count, 36);
});
