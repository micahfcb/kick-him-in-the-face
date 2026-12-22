import test from "node:test";
import assert from "node:assert/strict";
import * as T from "three";
import { athleteShadows, contactMaterial } from "../src/ground-contact.ts";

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
  ink.name = "ink";
  skin.add(ink);
  body.add(skin);
  const marker = new T.Mesh();
  const shield = new T.Mesh();
  root.add(body, marker, shield);
  for (const nearby of [true, false, true]) {
    athleteShadows(body, nearby);
    assert.equal(skin.castShadow, nearby);
    for (const overlay of [ink, marker, shield])
      assert.equal(overlay.castShadow, false);
  }
});
