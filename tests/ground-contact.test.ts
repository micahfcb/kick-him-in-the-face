import test from "node:test";
import assert from "node:assert/strict";
import * as T from "three";
import { athleteShadows, contactMaterial, contactShadow, placeContact } from "../src/ground-contact.ts";
import { ground } from "../src/field.ts";

test("contact stays on hills at Tiny, normal and Giant sizes", () => {
  const material = contactMaterial();
  const mesh = contactShadow(material);
  const root = new T.Group();
  root.add(mesh);
  for (const scale of [0.65, 1, 1.65]) {
    for (const [x, z] of [[0, 0], [11, 43], [-8, -31], [28, 72]]) {
      root.position.set(x!, ground(x!, z!), z!);
      placeContact(mesh, x!, z!, scale);
      root.updateMatrixWorld(true);
      const positions = mesh.geometry.getAttribute("position");
      const v = new T.Vector3();
      for (let i = 0; i < positions.count; i++) {
        v.fromBufferAttribute(positions, i).applyMatrix4(mesh.matrixWorld);
        assert.ok(Math.abs(v.y - ground(v.x, v.z) - 0.035) < 0.00001);
      }
    }
  }
  assert.equal(mesh.geometry.getAttribute("position").count, 9);
  assert.equal(mesh.castShadow, false);
  assert.equal(mesh.receiveShadow, false);
});

test("contact texture fades to zero before its border without a hard disc edge", () => {
  const material = contactMaterial();
  const map = material.map!;
  const { data, width, height } = map.image as { data: Uint8Array; width: number; height: number };
  const alpha = (x: number, y: number) => data[(y * width + x) * 4 + 3]!;
  for (let x = 0; x < width; x++) {
    assert.equal(alpha(x, 0), 0);
    assert.equal(alpha(x, height - 1), 0);
    assert.equal(alpha(0, x), 0);
    assert.equal(alpha(width - 1, x), 0);
  }
  assert.ok(alpha(16, 16) > 240);
  for (let x = 16; x < width - 1; x++)
    assert.ok(alpha(x, 16) >= alpha(x + 1, 16));
  assert.equal(material.depthWrite, false);
  assert.ok(material.opacity < 0.3);
});

test("proximity toggles only physical athlete shadows, excluding the outline", () => {
  const root = new T.Group();
  const body = new T.Group();
  const skin = new T.Mesh();
  const ink = new T.Mesh();
  ink.name = "athleteInk";
  skin.add(ink);
  body.add(skin);
  const marker = new T.Mesh();
  const shield = new T.Mesh();
  const contact = contactShadow(contactMaterial());
  root.add(body, marker, shield, contact);
  for (const nearby of [true, false, true]) {
    athleteShadows(body, nearby);
    assert.equal(skin.castShadow, nearby);
    for (const overlay of [ink, marker, shield, contact])
      assert.equal(overlay.castShadow, false);
  }
});
