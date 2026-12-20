import test from "node:test";
import assert from "node:assert/strict";
import * as T from "three";
import { makeGift } from "../src/gift.ts";

test("gift keeps wrapping and raised bow after batching mixed source geometries", () => {
  const gift = makeGift(0);
  const ribbon = gift.children.find(
    (child) =>
      child instanceof T.Mesh &&
      (child.material as T.MeshStandardMaterial).color.getHexString() ===
        "efd596",
  ) as T.Mesh;
  assert.ok(ribbon, "the bow and wrapping ribbon survive geometry merging");
  ribbon.geometry.computeBoundingBox();
  assert.ok(
    ribbon.geometry.boundingBox!.max.y > 0.95,
    "the bow sits above the parcel lid",
  );
  const shadow = gift.getObjectByName("giftShadow") as T.Mesh;
  assert.equal(shadow.castShadow, false);
  assert.equal((shadow.material as T.MeshBasicMaterial).depthWrite, false);
  assert.ok(
    gift.children.length <= 4,
    "many gifts fit within the mobile draw budget",
  );
});
